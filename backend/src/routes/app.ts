import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { getDb, getSanitizedDatabaseFileBytes, runTx, type SqlDb } from '../db/database.js';
import {
  buildSyncSharedState,
  DEFAULT_PRIVACY_PREFS,
  getDbStatsForUser,
  hydrateUserState,
  inferIngredientMeta,
  mapCommunityPostRow,
  normalizeCheckInMood,
  normalizePrivacyPrefs,
  pushNotificationToUser,
  readAllRecipes,
  readFavoritesAndLikes,
  readLikedCreativeIds,
  readLikedSeasonalIds,
  readUserChatMessages,
  readUserDirectMessages,
  readUserFollowedAuthorIds,
  readUserFridgeItems,
  readUserProfile,
  readUserThemePrefs,
  safeJsonParse,
  VALID_THEME_IDS,
  VALID_UI_STYLE_IDS,
  writeUserProfile,
} from '../db/repository.js';
import { resetUserPersonalData, seedStarterDirectMessages, WELCOME_CHAT_MESSAGE } from '../db/seed.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { generateAssistantReply } from '../services/aiAssistant.js';
import {
  moderateCommentContent,
  moderatePostContent,
} from '../services/contentModeration.js';
import { formatChinaDateTime, formatChinaTimeHHMM } from '../utils/timeFormat.js';
import type {
  CartItem,
  Challenge,
  ChallengeStatus,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CookingPersona,
  CreativeCategory,
  CreativeItem,
  DailyMealPlan,
  DietGoal,
  DirectMessage,
  DraftItem,
  FavoriteCategory,
  FitnessGoalType,
  FoodArtKind,
  FridgeItem,
  HomeFilterTag,
  Ingredient,
  IngredientCategory,
  MarketItem,
  MoodTagItem,
  OrderItem,
  PostComment,
  RestaurantSpot,
  SaltLevel,
  SeasonalComment,
  SeasonalDish,
  ShowcaseItem,
  SpiceLevel,
  ThemeId,
  UiStyleId,
  UserProfile,
} from '../types.js';

export const appRouter = Router();

appRouter.use(requireAuth);

const assistantRateLimit = createRateLimiter({
  bucket: 'assistant-chat',
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  message: 'AI 小厨请求过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const dbExportRateLimit = createRateLimiter({
  bucket: 'db-export',
  windowMs: 5 * 60 * 1000,
  maxRequests: 10,
  message: '数据库导出过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const postCreateRateLimit = createRateLimiter({
  bucket: 'posts-create',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: '发布社区动态过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const postCommentRateLimit = createRateLimiter({
  bucket: 'posts-comment',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: '发表评论过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const creativeCreateRateLimit = createRateLimiter({
  bucket: 'creatives-create',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: '发布创意配方过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const seasonalCreateRateLimit = createRateLimiter({
  bucket: 'seasonal-create',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: '发布时令风味过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

const dbResetRateLimit = createRateLimiter({
  bucket: 'db-reset',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: '重置操作过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'unknown',
});

let dbExportInFlight = false;

// 单用户数据量上限，防止恶意刷写撑爆内存库
const MAX_FRIDGE_ITEMS_PER_USER = 300;
const MAX_CHECK_INS_PER_USER = 2000;
const MAX_DRAFTS_PER_USER = 200;
const MAX_POSTS_PER_USER = 1000;
const MAX_CREATIVES_PER_USER = 1000;
const MAX_SEASONAL_DISHES_PER_USER = 1000;
const MAX_CHALLENGES_PER_USER = 1000;
const MAX_RESTAURANTS_PER_USER = 1000;
const MAX_DIRECT_MESSAGES_PER_USER = 2000;
// 单条帖子 / 时令风味的评论数上限（评论以 JSON 整体存储在一行内）
const MAX_COMMENTS_PER_ITEM = 500;

function countUserRows(
  db: SqlDb,
  table: 'fridge_items' | 'check_ins' | 'drafts' | 'direct_messages',
  userId: string
): number {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE user_id = ?;`).get(userId);
  return Number(row?.c ?? 0);
}

function countCreatedByRows(
  db: SqlDb,
  table: 'creatives' | 'seasonal_dishes' | 'challenges' | 'restaurants',
  userId: string
): number {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE created_by_user_id = ?;`).get(userId);
  return Number(row?.c ?? 0);
}

const VALID_PERSONAS = new Set<CookingPersona>(['novice', 'mom', 'homecook', 'fitness', 'occasional']);
const VALID_SPICE_LEVELS = new Set<SpiceLevel>(['不辣', '微辣', '中辣', '特辣', '爆辣']);
const VALID_SALT_LEVELS = new Set<SaltLevel>(['清淡', '适中', '浓郁']);
const VALID_DIET_GOALS = new Set<DietGoal>(['正常均衡', '减脂轻食', '增肌高蛋白', '重口解馋']);
const VALID_INGREDIENT_CATEGORIES = new Set<IngredientCategory>([
  '鲜蔬',
  '水果',
  '肉蛋',
  '水产',
  '主食',
  '调料',
]);
const VALID_CREATIVE_CATEGORIES = new Set<CreativeCategory>(['drink', 'dessert', 'dish']);
const VALID_FITNESS_GOALS = new Set<FitnessGoalType>(['fat-loss', 'muscle-gain', 'maintain']);
const VALID_FAVORITE_CATEGORIES = new Set<string>([
  'notes',
  'recipes',
  'challenges',
  'mealPlans',
  'seasonal',
]);

// 服务端权威市集商品目录白名单，防止客户端伪造商品或篡改单价
const MARKET_CATALOG_ITEMS: Record<string, MarketItem> = {
  'mk-1': {
    id: 'mk-1',
    name: '迁西现剥油栗仁（免剥即炖 500g）',
    seller: '燕山果农直供',
    category: '特色食材',
    price: 26.8,
    originalPrice: 34.0,
    sales: 1820,
    description: '当季新鲜去壳真空锁鲜，做板栗烧鸡粉糯香甜不费手',
    art: 'chestnut-chicken',
    badge: '秋日热销',
  },
  'mk-2': {
    id: 'mk-2',
    name: '手作金秋糖桂花酱（零添加 260g）',
    seller: '桂香小馆手作',
    category: '手工酱料',
    price: 19.9,
    originalPrice: 28.0,
    sales: 2430,
    description: '满罐金桂花瓣配冰糖慢熬，泡拿铁、煮酒酿圆子都绝香',
    art: 'osmanthus-latte',
    badge: '复购王',
  },
  'mk-3': {
    id: 'mk-3',
    name: '低卡油醋汁 + 研磨黑胡椒海盐组',
    seller: '轻食实验室',
    category: '手工酱料',
    price: 29.9,
    originalPrice: 39.9,
    sales: 1560,
    description: '健身随性派必备组合，0 蔗糖清爽提鲜，沙拉煎肉百搭',
    art: 'shrimp-salad',
    badge: '健身推荐',
  },
  'mk-4': {
    id: 'mk-4',
    name: '《新手 30 天不翻车快手菜谱电子手账》',
    seller: '厨房新手阿糯',
    category: '创新食谱',
    price: 9.9,
    originalPrice: 19.9,
    sales: 940,
    description: '含 30 道瓷勺定量图解食谱与采购清单，彻底告别“少许盐”',
    art: 'tomato-egg',
    badge: '达人共创',
  },
};

const MAX_IMAGE_DATA_URL_LENGTH = 5 * 1024 * 1024;
const ALLOWED_IMAGE_DATA_URL_RE = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const ALLOWED_IMAGE_HTTPS_OR_RELATIVE_URL_RE = /^(?:https:\/\/[^\s<>"']+|\/(?![/\\])[^\s<>"']*)$/i;
const ALLOWED_HTTP_OR_RELATIVE_URL_RE = /^(?:https?:\/\/[^\s<>"']+|\/(?![/\\])[^\s<>"']*)$/i;

function sanitizeImageUrl(
  raw: unknown
): { ok: true; value?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== 'string') {
    return { ok: false, error: '图片地址格式无效' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (/^(?:blob:|javascript:|vbscript:|file:|data:image\/svg|data:text\/)/i.test(trimmed)) {
    return { ok: false, error: '不支持该类型的图片地址（请上传图片或使用有效链接）' };
  }
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) {
      return { ok: false, error: '图片体积过大，请压缩后重新上传' };
    }
    if (!ALLOWED_IMAGE_DATA_URL_RE.test(trimmed)) {
      return { ok: false, error: '仅支持 JPG/PNG/WebP/GIF 格式图片' };
    }
    return { ok: true, value: trimmed };
  }
  if (trimmed.length > 2048 || !ALLOWED_IMAGE_HTTPS_OR_RELATIVE_URL_RE.test(trimmed)) {
    return { ok: false, error: '图片链接仅支持 HTTPS 或站内相对路径' };
  }
  return { ok: true, value: trimmed };
}

function sanitizeVideoUrl(
  raw: unknown
): { ok: true; value?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== 'string') {
    return { ok: false, error: '视频地址格式无效' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (/^(?:blob:|javascript:|vbscript:|file:|data:)/i.test(trimmed)) {
    return { ok: false, error: '不支持本地临时地址或脚本协议，请填写有效的 http(s) 视频链接' };
  }
  if (trimmed.length > 2048 || !ALLOWED_HTTP_OR_RELATIVE_URL_RE.test(trimmed)) {
    return { ok: false, error: '视频链接格式无效' };
  }
  return { ok: true, value: trimmed };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function makeOrderId(): string {
  const tsPart = Date.now().toString().slice(-6);
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ZF${tsPart}-${randPart}`;
}

function parseNaturalList(input: unknown, mode: 'ingredients' | 'steps' = 'ingredients'): string[] {
  if (Array.isArray(input)) {
    return input.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof input !== 'string') return [];
  const raw = input.trim();
  if (!raw) return [];

  if (mode === 'steps') {
    const byLineOrSemi = raw
      .split(/[\r\n;；]+/)
      .map((s) =>
        s.replace(/^\s*(?:第[一二三四五六七八九十\d]+步[：:、.\s]*|\d+[.、)）]\s*)/, '').trim()
      )
      .filter(Boolean);
    if (byLineOrSemi.length > 1) return byLineOrSemi;
    const byNumbered = raw
      .split(/\s*(?=\d+[.、)）])/)
      .map((s) => s.replace(/^\s*\d+[.、)）]\s*/, '').trim())
      .filter(Boolean);
    return byNumbered.length > 0 ? byNumbered : [raw];
  }

  if (/[\r\n,，、;；]/.test(raw)) {
    return raw
      .split(/[\r\n,，、;；]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return tokens;

  const isQuantityOrUnitToken = (tok: string) =>
    /^[\d./半一二三四五六七八九十两]+(?:[gG克mlML毫升个颗瓣根把块盒袋瓶勺小勺大勺瓷勺片张杯碗只条朵串]+)?$/.test(
      tok
    ) ||
    /^(?:个|颗|瓣|根|把|块|盒|袋|瓶|勺|小勺|大勺|瓷勺|片|张|杯|碗|只|条|朵|串|g|ml|克|毫升)$/i.test(
      tok
    );

  const merged: string[] = [];
  for (const tok of tokens) {
    if (merged.length > 0 && isQuantityOrUnitToken(tok)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${tok}`;
    } else {
      merged.push(tok);
    }
  }
  return merged;
}

const DM_PEER_PALETTE = ['#FDF1E8', '#E8EFE3', '#FDEFD9', '#EFE8F3', '#E4F0F2'];

function pickPeerColor(peerName: string): string {
  let hash = 0;
  for (let i = 0; i < peerName.length; i += 1) {
    hash = (hash * 31 + peerName.charCodeAt(i)) >>> 0;
  }
  return DM_PEER_PALETTE[hash % DM_PEER_PALETTE.length];
}

function buildSimulatedPeerReply(peerName: string, content: string): string {
  const q = content.trim();
  if (/食谱|配方|怎么做|做法|步骤|比例|调料|克|勺/.test(q)) {
    return `收到啦！这个配比记得按勺子加克数一起看最稳，做完记得拍张成品照发给我看看呀～`;
  }
  if (/水果|苹果|梨|无花果|草莓|芒果|沙拉/.test(q)) {
    return `哇我也超爱用当季水果入菜！清爽又解腻，回头一起在社区打卡交换灵感～`;
  }
  if (/谢谢|感谢|厉害|棒|好吃|不错/.test(q)) {
    return `嘿嘿不客气呀～饭搭子之间互相种草最开心了，下次有新菜我第一时间喊你！`;
  }
  if (/一起|约|打卡|挑战/.test(q)) {
    return `好呀好呀！我今晚正好也打算下厨，咱们一起发打卡互相点赞～`;
  }
  return `收到你的消息啦～（来自 ${peerName}）今天厨房开火顺利吗？有好点子随时跟我聊呀！`;
}

function sanitizeCartItems(
  rawCart: unknown
): { ok: true; items: CartItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawCart)) {
    return { ok: false, error: '购物车数据格式无效' };
  }
  if (rawCart.length > 50) {
    return { ok: false, error: '购物车商品种类过多' };
  }

  const merged = new Map<string, CartItem>();
  for (const entry of rawCart) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: '购物车包含无效商品条目' };
    }
    const rawEntry = entry as Partial<CartItem>;
    const rawItem = rawEntry.item;
    if (!rawItem || typeof rawItem !== 'object') {
      return { ok: false, error: '购物车商品信息缺失' };
    }
    const itemId = typeof rawItem.id === 'string' ? rawItem.id.trim() : '';
    if (!itemId) {
      return { ok: false, error: '购物车商品缺少有效标识' };
    }

    const catalogItem = MARKET_CATALOG_ITEMS[itemId];
    if (!catalogItem) {
      return { ok: false, error: `商品「${itemId}」不在官方市集目录中` };
    }

    const quantity = Number(rawEntry.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 99) {
      return { ok: false, error: `商品「${catalogItem.name}」数量必须为 1-99 的正整数` };
    }

    const existing = merged.get(itemId);
    if (existing) {
      const combinedQty = existing.quantity + quantity;
      if (combinedQty > 99) {
        return { ok: false, error: `商品「${catalogItem.name}」单次购买数量不能超过 99` };
      }
      existing.quantity = combinedQty;
    } else {
      merged.set(itemId, {
        item: { ...catalogItem },
        quantity,
      });
    }
  }

  return { ok: true, items: Array.from(merged.values()) };
}

function getUserOrThrow(req: AuthenticatedRequest): { id: string; username: string } {
  if (!req.user) {
    throw new Error('Missing authenticated user');
  }
  return req.user;
}

// ============================================================
// Bootstrap
// ============================================================
appRouter.get('/bootstrap', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const state = hydrateUserState(getDb(), user.id);
  res.json(state);
});

appRouter.get('/sync', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const state = buildSyncSharedState(getDb(), user.id);
  res.json(state);
});

// ============================================================
// Profile & Social Friends & Showcase
// ============================================================
appRouter.patch('/profile', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawPatch =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  const safePatch: Partial<UserProfile> = {};
  if (typeof rawPatch.onboarded === 'boolean') {
    safePatch.onboarded = rawPatch.onboarded;
  }
  if (typeof rawPatch.nickname === 'string') {
    const trimmed = rawPatch.nickname.trim();
    if (trimmed) safePatch.nickname = trimmed.slice(0, 16);
  }
  if (typeof rawPatch.avatarEmoji === 'string') {
    const trimmed = rawPatch.avatarEmoji.trim();
    if (trimmed) safePatch.avatarEmoji = trimmed.slice(0, 16);
  }
  if (typeof rawPatch.bio === 'string') {
    safePatch.bio = rawPatch.bio.trim().slice(0, 300);
  }
  if (typeof rawPatch.persona === 'string' && VALID_PERSONAS.has(rawPatch.persona as CookingPersona)) {
    safePatch.persona = rawPatch.persona as CookingPersona;
  }
  if (
    typeof rawPatch.spiceLevel === 'string' &&
    VALID_SPICE_LEVELS.has(rawPatch.spiceLevel as SpiceLevel)
  ) {
    safePatch.spiceLevel = rawPatch.spiceLevel as SpiceLevel;
  }
  if (
    typeof rawPatch.saltLevel === 'string' &&
    VALID_SALT_LEVELS.has(rawPatch.saltLevel as SaltLevel)
  ) {
    safePatch.saltLevel = rawPatch.saltLevel as SaltLevel;
  }
  if (
    typeof rawPatch.dietGoal === 'string' &&
    VALID_DIET_GOALS.has(rawPatch.dietGoal as DietGoal)
  ) {
    safePatch.dietGoal = rawPatch.dietGoal as DietGoal;
  }
  if (Array.isArray(rawPatch.dislikes)) {
    safePatch.dislikes = Array.from(
      new Set(
        rawPatch.dislikes
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim().slice(0, 30))
          .filter(Boolean)
      )
    ).slice(0, 30);
  }
  if (typeof rawPatch.defaultServings === 'number' && Number.isFinite(rawPatch.defaultServings)) {
    safePatch.defaultServings = Math.max(1, Math.min(12, Math.round(rawPatch.defaultServings)));
  }
  if (typeof rawPatch.city === 'string') {
    const trimmed = rawPatch.city.trim();
    if (trimmed) safePatch.city = trimmed.slice(0, 40);
  }
  let privacyPrefsPatch: Record<string, unknown> | undefined;
  if (rawPatch.privacyPrefs !== undefined) {
    if (
      !rawPatch.privacyPrefs ||
      typeof rawPatch.privacyPrefs !== 'object' ||
      Array.isArray(rawPatch.privacyPrefs)
    ) {
      res.status(400).json({ error: 'privacyPrefs 必须为 JSON 对象' });
      return;
    }
    privacyPrefsPatch = rawPatch.privacyPrefs as Record<string, unknown>;
  }

  const themePrefsPatch: { themeId?: ThemeId; uiStyleId?: UiStyleId } = {};
  if (typeof rawPatch.themeId === 'string' && VALID_THEME_IDS.has(rawPatch.themeId as ThemeId)) {
    themePrefsPatch.themeId = rawPatch.themeId as ThemeId;
  }
  if (
    typeof rawPatch.uiStyleId === 'string' &&
    VALID_UI_STYLE_IDS.has(rawPatch.uiStyleId as UiStyleId)
  ) {
    themePrefsPatch.uiStyleId = rawPatch.uiStyleId as UiStyleId;
  }

  const result = runTx((db) => {
    const current = readUserProfile(db, user.id);
    const mergedPrivacyPrefs = privacyPrefsPatch
      ? normalizePrivacyPrefs({
          ...(current.privacyPrefs ?? DEFAULT_PRIVACY_PREFS),
          ...privacyPrefsPatch,
        })
      : current.privacyPrefs;
    const next: UserProfile = {
      ...current,
      ...safePatch,
      ...(mergedPrivacyPrefs ? { privacyPrefs: mergedPrivacyPrefs } : {}),
      id: current.id,
      followingCount: current.followingCount,
      followersCount: current.followersCount,
      friendsCount: current.friends.filter((f) => f.isAdded).length,
      friends: current.friends,
      showcaseItems: current.showcaseItems,
    };
    writeUserProfile(db, user.id, next, themePrefsPatch);
    const prefs = readUserThemePrefs();
    return {
      profile: next,
      ...(prefs.themeId ? { themeId: prefs.themeId } : {}),
      ...(prefs.uiStyleId ? { uiStyleId: prefs.uiStyleId } : {}),
    };
  });

  res.json(result);
});

appRouter.post('/profile/friends/toggle', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const friendId = typeof req.body?.friendId === 'string' ? req.body.friendId : '';
  if (!friendId) {
    res.status(400).json({ error: '缺少 friendId' });
    return;
  }

  const updated = runTx((db) => {
    const current = readUserProfile(db, user.id);
    const friends = current.friends.map((f) =>
      f.id === friendId ? { ...f, isAdded: !f.isAdded } : f
    );
    const next: UserProfile = {
      ...current,
      friends,
      friendsCount: friends.filter((f) => f.isAdded).length,
    };
    writeUserProfile(db, user.id, next);
    return next;
  });

  res.json({ profile: updated });
});

appRouter.post('/profile/friends/add', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const keyword = typeof req.body?.keyword === 'string' ? req.body.keyword.trim().slice(0, 40) : '';
  if (!keyword) {
    res.status(400).json({ error: '请输入好友昵称或 ID' });
    return;
  }

  const outcome = runTx((db) => {
    const current = readUserProfile(db, user.id);
    const exists = current.friends.find(
      (f) => f.nickname === keyword || f.id.toLowerCase() === keyword.toLowerCase()
    );
    if (!exists && current.friends.length >= 200) {
      return { error: '好友列表已达上限（200 人）' };
    }
    let friends = current.friends;
    if (exists) {
      friends = current.friends.map((f) => (f.id === exists.id ? { ...f, isAdded: true } : f));
    } else {
      friends = [
        {
          id: makeId('frd'),
          nickname: keyword,
          avatar: '🍽️',
          personaLabel: '掌饭饭搭子',
          bio: '很高兴认识你，一起交换拿手好菜！',
          isAdded: true,
        },
        ...current.friends,
      ];
    }
    const next: UserProfile = {
      ...current,
      friends,
      friendsCount: friends.filter((f) => f.isAdded).length,
    };
    writeUserProfile(db, user.id, next);
    return { profile: next };
  });

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }
  res.json({ profile: outcome.profile });
});

appRouter.post('/profile/showcase', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
  if (!title) {
    res.status(400).json({ error: '请填写橱窗商品名称' });
    return;
  }

  const parsedPrice = Number(body.price ?? 0);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 99999) {
    res.status(400).json({ error: '商品价格必须为有效的非负数字' });
    return;
  }

  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';
  const type = body.type === '食材' ? '食材' : '创新食谱';
  const art = (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind;

  const result = runTx((db) => {
    const current = readUserProfile(db, user.id);
    if (current.showcaseItems.length >= 100) {
      return { error: '橱窗商品已达上限（100 件）' };
    }
    const item: ShowcaseItem = {
      id: makeId('sc'),
      title,
      type,
      price: Number(parsedPrice.toFixed(2)),
      description,
      art,
    };
    const next: UserProfile = {
      ...current,
      showcaseItems: [item, ...current.showcaseItems],
    };
    writeUserProfile(db, user.id, next);
    return { profile: next, item };
  });

  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// ============================================================
// Ingredients & Fridge & Basket & Recent Recipes
// ============================================================
appRouter.post('/ingredients/custom', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 40) : '';
  if (!rawName) {
    res.status(400).json({ error: '请输入食材名称' });
    return;
  }

  const inferred = inferIngredientMeta(rawName);
  const category =
    typeof req.body?.category === 'string' &&
    VALID_INGREDIENT_CATEGORIES.has(req.body.category as IngredientCategory)
      ? (req.body.category as IngredientCategory)
      : inferred.category;

  const rawShelfDays =
    req.body?.defaultShelfDays !== undefined
      ? Number(req.body.defaultShelfDays)
      : inferred.defaultShelfDays;
  if (!Number.isFinite(rawShelfDays) || rawShelfDays < 1 || rawShelfDays > 3650) {
    res.status(400).json({ error: '默认保质期必须为 1-3650 天的有效数字' });
    return;
  }
  const defaultShelfDays = Math.round(rawShelfDays);

  const ingredient = runTx((db) => {
    const existing = db
      .prepare(
        'SELECT * FROM ingredients WHERE (user_id IS NULL OR user_id = ?) AND name = ? LIMIT 1;'
      )
      .get(user.id, rawName) as Record<string, unknown> | undefined;

    if (existing) {
      return {
        id: String(existing.id),
        name: String(existing.name),
        category: String(existing.category) as Ingredient['category'],
        emoji: String(existing.emoji),
        defaultShelfDays: Number(existing.default_shelf_days ?? 5),
        unit: String(existing.unit ?? '份'),
        nutritionHint: String(existing.nutrition_hint ?? ''),
        relatedRecipeIds: safeJsonParse<string[]>(existing.related_recipe_ids_json, []),
        isCustom: Number(existing.is_custom ?? 0) === 1,
      } satisfies Ingredient;
    }

    const created: Ingredient = {
      id: makeId('ing-custom'),
      name: rawName,
      category,
      emoji:
        (typeof req.body?.emoji === 'string' && req.body.emoji.trim().slice(0, 16)) || inferred.emoji,
      defaultShelfDays,
      unit: (typeof req.body?.unit === 'string' && req.body.unit.trim().slice(0, 16)) || '份',
      nutritionHint:
        (typeof req.body?.nutritionHint === 'string' && req.body.nutritionHint.trim().slice(0, 200)) ||
        '自定义食材，灵活搭配家常好味',
      relatedRecipeIds: Array.isArray(req.body?.relatedRecipeIds)
        ? (req.body.relatedRecipeIds as unknown[])
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 20)
        : [],
      isCustom: true,
    };

    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM ingredients WHERE user_id = ?;')
      .get(user.id) as { m: number };

    db.prepare(
      `INSERT INTO ingredients (
        id, user_id, name, category, emoji, default_shelf_days, unit,
        nutrition_hint, related_recipe_ids_json, is_custom, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?);`
    ).run(
      created.id,
      user.id,
      created.name,
      created.category,
      created.emoji,
      created.defaultShelfDays,
      created.unit,
      created.nutritionHint,
      JSON.stringify(created.relatedRecipeIds),
      Number(minRow?.m ?? 0) - 1
    );

    return created;
  });

  res.status(201).json({ ingredient });
});

appRouter.post('/fridge', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : '';
  if (!name) {
    res.status(400).json({ error: '缺少食材名称' });
    return;
  }

  const inferred = inferIngredientMeta(name);
  const category =
    typeof body.category === 'string' && VALID_INGREDIENT_CATEGORIES.has(body.category as IngredientCategory)
      ? (body.category as IngredientCategory)
      : inferred.category;
  const remainingDaysNum =
    body.remainingDays !== undefined && body.remainingDays !== null
      ? Number(body.remainingDays)
      : inferred.defaultShelfDays;
  if (!Number.isFinite(remainingDaysNum) || remainingDaysNum < -365 || remainingDaysNum > 3650) {
    res.status(400).json({ error: '剩余天数无效' });
    return;
  }

  let shelfLifeDays: number | undefined;
  if (body.shelfLifeDays !== undefined && body.shelfLifeDays !== null && body.shelfLifeDays !== '') {
    const parsed = Number(body.shelfLifeDays);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
      res.status(400).json({ error: '保质期天数无效' });
      return;
    }
    shelfLifeDays = Math.round(parsed);
  }

  const quantityStr = typeof body.quantity === 'string' ? body.quantity.trim().slice(0, 40) : '';
  const item: FridgeItem = {
    id: makeId('fr'),
    ingredientId:
      typeof body.ingredientId === 'string' && body.ingredientId.trim()
        ? body.ingredientId.trim().slice(0, 80)
        : undefined,
    name,
    category,
    emoji:
      (typeof body.emoji === 'string' && body.emoji.trim().slice(0, 16)) || inferred.emoji,
    quantity: quantityStr || undefined,
    remainingDays: Math.round(remainingDaysNum),
    inputType: body.inputType === 'seasoning' ? 'seasoning' : 'fresh',
    productionDate:
      typeof body.productionDate === 'string' && body.productionDate.trim()
        ? body.productionDate.trim().slice(0, 32)
        : undefined,
    shelfLifeDays,
    addedAt:
      typeof body.addedAt === 'string' && body.addedAt.trim()
        ? body.addedAt.trim().slice(0, 32)
        : '刚刚',
  };

  const fridgeOutcome = runTx((db) => {
    if (countUserRows(db, 'fridge_items', user.id) >= MAX_FRIDGE_ITEMS_PER_USER) {
      return { error: `冰箱食材已达上限（${MAX_FRIDGE_ITEMS_PER_USER} 件），请先清理后再添加` };
    }
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM fridge_items WHERE user_id = ?;')
      .get(user.id) as { m: number };

    db.prepare(
      `INSERT INTO fridge_items (
        id, user_id, ingredient_id, name, category, emoji, quantity,
        remaining_days, input_type, production_date, shelf_life_days, added_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      item.id,
      user.id,
      item.ingredientId ?? null,
      item.name,
      item.category,
      item.emoji,
      item.quantity ?? null,
      item.remainingDays,
      item.inputType,
      item.productionDate ?? null,
      item.shelfLifeDays ?? null,
      item.addedAt,
      Number(minRow?.m ?? 0) - 1
    );
    return { ok: true as const };
  });

  if ('error' in fridgeOutcome) {
    res.status(400).json({ error: fridgeOutcome.error });
    return;
  }
  res.status(201).json({ item });
});

appRouter.patch('/fridge/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const patch = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string' || !patch.name.trim()) {
      res.status(400).json({ error: '食材名称不能为空' });
      return;
    }
  }
  if (
    patch.category !== undefined &&
    (typeof patch.category !== 'string' ||
      !VALID_INGREDIENT_CATEGORIES.has(patch.category as IngredientCategory))
  ) {
    res.status(400).json({ error: '食材分类无效' });
    return;
  }
  if (patch.remainingDays !== undefined) {
    const num = Number(patch.remainingDays);
    if (!Number.isFinite(num) || num < -365 || num > 3650) {
      res.status(400).json({ error: '剩余天数无效' });
      return;
    }
  }
  if (patch.shelfLifeDays !== undefined && patch.shelfLifeDays !== null) {
    const num = Number(patch.shelfLifeDays);
    if (!Number.isFinite(num) || num < 1 || num > 3650) {
      res.status(400).json({ error: '保质期天数无效' });
      return;
    }
  }

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM fridge_items WHERE user_id = ? AND id = ? LIMIT 1;')
      .get(user.id, id) as Record<string, unknown> | undefined;
    if (!row) return null;

    // 显式支持传入 null 清空可选字段（quantity / productionDate / shelfLifeDays / ingredientId）
    const nextIngredientId =
      patch.ingredientId === null
        ? undefined
        : typeof patch.ingredientId === 'string'
          ? patch.ingredientId.trim().slice(0, 80) || undefined
          : row.ingredient_id
            ? String(row.ingredient_id)
            : undefined;

    const nextQuantity =
      patch.quantity === null
        ? undefined
        : typeof patch.quantity === 'string'
          ? patch.quantity.trim().slice(0, 40) || undefined
          : row.quantity
            ? String(row.quantity)
            : undefined;

    const nextProductionDate =
      patch.productionDate === null
        ? undefined
        : typeof patch.productionDate === 'string'
          ? patch.productionDate.trim().slice(0, 32) || undefined
          : row.production_date
            ? String(row.production_date)
            : undefined;

    const nextShelfLifeDays =
      patch.shelfLifeDays === null
        ? undefined
        : patch.shelfLifeDays !== undefined
          ? Math.round(Number(patch.shelfLifeDays))
          : row.shelf_life_days !== null && row.shelf_life_days !== undefined
            ? Number(row.shelf_life_days)
            : undefined;

    const nextInputType: 'fresh' | 'seasoning' =
      patch.inputType !== undefined
        ? patch.inputType === 'seasoning'
          ? 'seasoning'
          : 'fresh'
        : String(row.input_type) === 'seasoning'
          ? 'seasoning'
          : 'fresh';

    const next: FridgeItem = {
      id: String(row.id),
      ingredientId: nextIngredientId,
      name:
        typeof patch.name === 'string' ? patch.name.trim().slice(0, 40) : String(row.name),
      category: (patch.category ?? row.category) as FridgeItem['category'],
      emoji:
        typeof patch.emoji === 'string' && patch.emoji.trim()
          ? patch.emoji.trim().slice(0, 16)
          : String(row.emoji),
      quantity: nextQuantity,
      remainingDays:
        patch.remainingDays !== undefined
          ? Math.round(Number(patch.remainingDays))
          : Number(row.remaining_days),
      inputType: nextInputType,
      productionDate: nextProductionDate,
      shelfLifeDays: nextShelfLifeDays,
      addedAt:
        typeof patch.addedAt === 'string' && patch.addedAt.trim()
          ? patch.addedAt.trim().slice(0, 32)
          : String(row.added_at),
    };

    db.prepare(
      `UPDATE fridge_items SET
        ingredient_id = ?, name = ?, category = ?, emoji = ?, quantity = ?,
        remaining_days = ?, input_type = ?, production_date = ?, shelf_life_days = ?, added_at = ?
       WHERE user_id = ? AND id = ?;`
    ).run(
      next.ingredientId ?? null,
      next.name,
      next.category,
      next.emoji,
      next.quantity ?? null,
      next.remainingDays,
      next.inputType,
      next.productionDate ?? null,
      next.shelfLifeDays ?? null,
      next.addedAt,
      user.id,
      id
    );
    return next;
  });

  if (!updated) {
    res.status(404).json({ error: '未找到该冰箱食材' });
    return;
  }
  res.json({ item: updated });
});

appRouter.delete('/fridge/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const changes = runTx(
    (db) => db.prepare('DELETE FROM fridge_items WHERE user_id = ? AND id = ?;').run(user.id, id).changes
  );
  if (changes === 0) {
    res.status(404).json({ error: '该冰箱食材不存在' });
    return;
  }
  res.json({ ok: true, id });
});

const MAX_BASKET_NAMES = 100;
const MAX_BASKET_NAME_LENGTH = 40;

appRouter.put('/basket', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawNames = req.body?.names;
  if (rawNames !== undefined && !Array.isArray(rawNames)) {
    res.status(400).json({ error: '菜篮数据格式无效' });
    return;
  }
  const names = Array.isArray(rawNames)
    ? Array.from(new Set((rawNames as unknown[]).map((x) => String(x).trim()).filter(Boolean)))
    : [];
  if (names.length > MAX_BASKET_NAMES) {
    res.status(400).json({ error: `菜篮最多保存 ${MAX_BASKET_NAMES} 种食材` });
    return;
  }
  if (names.some((name) => name.length > MAX_BASKET_NAME_LENGTH)) {
    res.status(400).json({ error: `食材名称不能超过 ${MAX_BASKET_NAME_LENGTH} 个字符` });
    return;
  }

  runTx((db) => {
    db.prepare('DELETE FROM user_basket_items WHERE user_id = ?;').run(user.id);
    const stmt = db.prepare(
      'INSERT INTO user_basket_items (user_id, name, sort_order) VALUES (?, ?, ?);'
    );
    names.forEach((name, idx) => stmt.run(user.id, name, idx));
  });

  res.json({ basketNames: names });
});

appRouter.put('/recent-recipes', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const ids = Array.isArray(req.body?.ids)
    ? Array.from(new Set((req.body.ids as unknown[]).map((x) => String(x).trim()).filter(Boolean))).slice(
        0,
        15
      )
    : [];

  runTx((db) => {
    db.prepare('DELETE FROM user_recent_recipes WHERE user_id = ?;').run(user.id);
    const stmt = db.prepare(
      'INSERT INTO user_recent_recipes (user_id, recipe_id, sort_order) VALUES (?, ?, ?);'
    );
    ids.forEach((rid, idx) => stmt.run(user.id, rid, idx));
  });

  res.json({ recentRecipeIds: ids });
});

// ============================================================
// Mood Tags & Home Filter Tags
// ============================================================
appRouter.post('/mood-tags', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 30) : '';
  if (!label) {
    res.status(400).json({ error: '标签名不能为空' });
    return;
  }

  const keywords = Array.isArray(req.body?.keywords)
    ? (req.body.keywords as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 20))
        .filter(Boolean)
        .slice(0, 12)
    : [label];

  const created = runTx((db) => {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM mood_tags WHERE user_id = ?;')
      .get(user.id) as { m: number };
    const tag: MoodTagItem = {
      id: makeId('mood-custom'),
      label,
      hint:
        (typeof req.body?.hint === 'string' && req.body.hint.trim().slice(0, 120)) ||
        `按「${label}」此刻状态，为你挑选合拍的家常治愈菜`,
      keywords: keywords.length > 0 ? keywords : [label],
      moodKey: typeof req.body?.moodKey === 'string' ? (req.body.moodKey as MoodTagItem['moodKey']) : undefined,
      isCustom: true,
    };
    db.prepare(
      `INSERT INTO mood_tags (
        id, user_id, label, hint, keywords_json, mood_key, is_custom, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?);`
    ).run(
      tag.id,
      user.id,
      tag.label,
      tag.hint,
      JSON.stringify(tag.keywords),
      tag.moodKey ?? null,
      Number(maxRow?.m ?? -1) + 1
    );
    return tag;
  });

  res.status(201).json({ tag: created });
});

appRouter.delete('/mood-tags/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const changes = runTx(
    (db) => db.prepare('DELETE FROM mood_tags WHERE user_id = ? AND id = ?;').run(user.id, id).changes
  );
  if (changes === 0) {
    res.status(404).json({ error: '该心情标签不存在' });
    return;
  }
  res.json({ ok: true, id });
});

appRouter.post('/filter-tags', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 30) : '';
  if (!label) {
    res.status(400).json({ error: '标签名不能为空' });
    return;
  }

  const keywords = Array.isArray(req.body?.keywords)
    ? (req.body.keywords as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 20))
        .filter(Boolean)
        .slice(0, 12)
    : [label];

  const validGroups = new Set(['audience', 'scene', 'flavor', 'custom']);
  const group =
    typeof req.body?.group === 'string' && validGroups.has(req.body.group)
      ? (req.body.group as HomeFilterTag['group'])
      : 'custom';

  const created = runTx((db) => {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM home_filter_tags WHERE user_id = ?;')
      .get(user.id) as { m: number };
    const tag: HomeFilterTag = {
      id: makeId('hf-custom'),
      label,
      group,
      keywords: keywords.length > 0 ? keywords : [label],
      routeTarget:
        req.body?.routeTarget === 'fitness-plan' ||
        req.body?.routeTarget === 'creative' ||
        req.body?.routeTarget === 'seasonal'
          ? req.body.routeTarget
          : undefined,
      isCustom: true,
    };
    db.prepare(
      `INSERT INTO home_filter_tags (
        id, user_id, label, group_name, keywords_json, route_target, is_custom, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?);`
    ).run(
      tag.id,
      user.id,
      tag.label,
      tag.group,
      JSON.stringify(tag.keywords),
      tag.routeTarget ?? null,
      Number(maxRow?.m ?? -1) + 1
    );
    return tag;
  });

  res.status(201).json({ tag: created });
});

appRouter.delete('/filter-tags/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const changes = runTx(
    (db) =>
      db.prepare('DELETE FROM home_filter_tags WHERE user_id = ? AND id = ?;').run(user.id, id).changes
  );
  if (changes === 0) {
    res.status(404).json({ error: '该筛选标签不存在' });
    return;
  }
  res.json({ ok: true, id });
});

// ============================================================
// Meal Plans
// ============================================================
function isValidMealPlan(plan: unknown): plan is DailyMealPlan {
  if (!plan || typeof plan !== 'object') return false;
  const p = plan as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.goal === 'string' &&
    VALID_FITNESS_GOALS.has(p.goal as FitnessGoalType) &&
    typeof p.title === 'string' &&
    p.title.trim().length > 0 &&
    Boolean(p.meals && typeof p.meals === 'object') &&
    typeof p.totalCalories === 'number' &&
    Number.isFinite(p.totalCalories) &&
    typeof p.createdAt === 'string'
  );
}

appRouter.put('/meal-plans', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawActive = req.body?.activeMealPlans;
  const rawSaved = req.body?.savedMealPlanRecords;

  if (
    (rawActive !== undefined && (!rawActive || typeof rawActive !== 'object' || Array.isArray(rawActive))) ||
    (rawSaved !== undefined && (!rawSaved || typeof rawSaved !== 'object' || Array.isArray(rawSaved)))
  ) {
    res.status(400).json({ error: '食谱方案数据格式无效' });
    return;
  }

  const activeMealPlans = (rawActive ?? {}) as Record<FitnessGoalType, DailyMealPlan>;
  const savedMealPlanRecords = (rawSaved ?? {}) as Record<string, DailyMealPlan>;

  const activeIds = new Set<string>();
  const savedIds = new Set<string>();
  const merged = new Map<string, DailyMealPlan>();

  for (const [key, p] of Object.entries(savedMealPlanRecords)) {
    if (!isValidMealPlan(p)) {
      res.status(400).json({ error: `收藏的食谱方案（${key}）字段不完整` });
      return;
    }
    savedIds.add(p.id);
    merged.set(p.id, p);
  }
  for (const [goalKey, p] of Object.entries(activeMealPlans)) {
    if (!isValidMealPlan(p)) {
      res.status(400).json({ error: `当前食谱方案（${goalKey}）字段不完整` });
      return;
    }
    activeIds.add(p.id);
    merged.set(p.id, p);
  }

  runTx((db) => {
    db.prepare('DELETE FROM meal_plans WHERE user_id = ?;').run(user.id);
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO meal_plans (
        user_id, plan_id, goal, title, meals_json, total_calories, created_at, is_active, is_saved, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    const now = new Date().toISOString();
    for (const plan of merged.values()) {
      stmt.run(
        user.id,
        plan.id,
        plan.goal,
        plan.title.trim().slice(0, 80),
        JSON.stringify(plan.meals),
        Math.round(plan.totalCalories),
        plan.createdAt.slice(0, 40),
        activeIds.has(plan.id) ? 1 : 0,
        savedIds.has(plan.id) ? 1 : 0,
        now
      );
    }
  });

  res.json({ activeMealPlans, savedMealPlanRecords });
});

// ============================================================
// Check-ins
// ============================================================
appRouter.post('/check-ins', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const recipeId = typeof body.recipeId === 'string' ? body.recipeId.trim().slice(0, 80) : '';
  const recipeName = typeof body.recipeName === 'string' ? body.recipeName.trim().slice(0, 80) : '';
  if (!recipeId || !recipeName) {
    res.status(400).json({ error: '缺少食谱信息' });
    return;
  }

  const imageCheck = sanitizeImageUrl(body.imageUrl);
  if (!imageCheck.ok) {
    res.status(400).json({ error: imageCheck.error });
    return;
  }

  const mood = normalizeCheckInMood({
    moodId: body.moodId,
    moodLabel: body.moodLabel,
    moodEmoji: body.moodEmoji,
  });

  const checkIn: CheckInRecord = {
    id: makeId('chk'),
    recipeId,
    recipeName,
    art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind,
    imageUrl: imageCheck.value,
    note: typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '',
    moodEmoji: mood.moodEmoji,
    moodId: mood.moodId,
    moodLabel: mood.moodLabel,
    createdAt:
      typeof body.createdAt === 'string' && body.createdAt.trim()
        ? body.createdAt.trim().slice(0, 40)
        : '刚刚',
  };

  const checkInOutcome = runTx((db) => {
    if (countUserRows(db, 'check_ins', user.id) >= MAX_CHECK_INS_PER_USER) {
      return { error: `打卡记录已达上限（${MAX_CHECK_INS_PER_USER} 条）` };
    }
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM check_ins WHERE user_id = ?;')
      .get(user.id) as { m: number };
    db.prepare(
      `INSERT INTO check_ins (
        id, user_id, recipe_id, recipe_name, art, image_url, note, mood_emoji, mood_id, mood_label, created_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      checkIn.id,
      user.id,
      checkIn.recipeId,
      checkIn.recipeName,
      checkIn.art,
      checkIn.imageUrl ?? null,
      checkIn.note,
      checkIn.moodEmoji,
      checkIn.moodId ?? null,
      checkIn.moodLabel ?? null,
      checkIn.createdAt,
      Number(minRow?.m ?? 0) - 1
    );
    return { ok: true as const };
  });

  if ('error' in checkInOutcome) {
    res.status(400).json({ error: checkInOutcome.error });
    return;
  }
  res.status(201).json({ checkIn });
});

// ============================================================
// Favorites & Likes
// ============================================================
appRouter.post('/favorites/toggle', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const kind = req.body?.kind === 'like' ? 'like' : 'favorite';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
  const extraPlan = req.body?.extraPlan as unknown;

  if (!category || !targetId) {
    res.status(400).json({ error: '缺少 category 或 targetId' });
    return;
  }
  if (!VALID_FAVORITE_CATEGORIES.has(category)) {
    res.status(400).json({ error: '不支持的收藏/点赞分类' });
    return;
  }

  if (category === 'seasonal') {
    if (req.body?.kind === 'favorite') {
      res.status(400).json({ error: '时令风味仅支持点赞操作' });
      return;
    }

    const seasonalResult = runTx((db) => {
      const dishRow = db
        .prepare('SELECT id, likes FROM seasonal_dishes WHERE id = ? LIMIT 1;')
        .get(targetId) as { id: string; likes: number } | undefined;
      if (!dishRow) return null;

      const exists = db
        .prepare(
          "SELECT 1 AS ok FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'seasonal' AND target_id = ? LIMIT 1;"
        )
        .get(user.id, targetId);

      const active = !exists;
      if (exists) {
        db.prepare(
          "DELETE FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'seasonal' AND target_id = ?;"
        ).run(user.id, targetId);
      } else {
        const minRow = db
          .prepare(
            "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'seasonal';"
          )
          .get(user.id) as { m: number };
        db.prepare(
          "INSERT INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'seasonal', ?, ?);"
        ).run(user.id, targetId, Number(minRow?.m ?? 0) - 1);
      }

      const delta = active ? 1 : -1;
      db.prepare('UPDATE seasonal_dishes SET likes = MAX(0, likes + ?) WHERE id = ?;').run(
        delta,
        targetId
      );
      const updatedDish = db
        .prepare('SELECT likes FROM seasonal_dishes WHERE id = ? LIMIT 1;')
        .get(targetId) as { likes: number } | undefined;
      const dishLikes = Math.max(0, Number(updatedDish?.likes ?? 0));
      const { favorites, likes } = readFavoritesAndLikes(db, user.id);
      const likedSeasonalIds = readLikedSeasonalIds(db, user.id);

      return {
        active,
        kind: 'like' as const,
        category: 'seasonal' as const,
        targetId,
        favorites,
        likes,
        likesCount: dishLikes,
        likedSeasonalIds,
      };
    });

    if (!seasonalResult) {
      res.status(404).json({ error: '未找到该时令风味' });
      return;
    }
    res.json(seasonalResult);
    return;
  }

  if (category === 'mealPlans' && extraPlan !== undefined) {
    if (!isValidMealPlan(extraPlan) || extraPlan.id !== targetId) {
      res.status(400).json({ error: '附带的食谱方案无效或与 targetId 不匹配' });
      return;
    }
  }

  const outcome = runTx((db) => {
    const exists = db
      .prepare(
        'SELECT 1 AS ok FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ? AND target_id = ? LIMIT 1;'
      )
      .get(user.id, kind, category, targetId);

    // 新增收藏/点赞时校验目标是否存在且对当前用户可见，避免越权操作待审/驳回帖或下线大赛
    if (!exists) {
      if (category === 'notes') {
        const target = db
          .prepare(
            'SELECT id, author_id, moderation_status, is_private FROM community_posts WHERE id = ? LIMIT 1;'
          )
          .get(targetId) as
          | { id: string; author_id: string; moderation_status?: string; is_private?: number }
          | undefined;
        const modStatus = String(target?.moderation_status ?? 'approved');
        const isPrivate = Number(target?.is_private ?? 0) === 1;
        if (!target || ((modStatus !== 'approved' || isPrivate) && target.author_id !== user.id)) {
          return { notFound: '帖子不存在或尚未公开' as const };
        }
      } else if (category === 'recipes') {
        const target = db.prepare('SELECT id FROM recipes WHERE id = ? LIMIT 1;').get(targetId);
        if (!target) return { notFound: '食谱不存在' as const };
      } else if (category === 'challenges') {
        const target = db
          .prepare("SELECT id FROM challenges WHERE id = ? AND COALESCE(status, 'active') != 'offline' LIMIT 1;")
          .get(targetId);
        if (!target) return { notFound: '挑战赛不存在或已下线' as const };
      }
    }

    const active = !exists;
    if (exists) {
      db.prepare(
        'DELETE FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ? AND target_id = ?;'
      ).run(user.id, kind, category, targetId);

      if (category === 'mealPlans' && kind === 'favorite') {
        db.prepare(
          'UPDATE meal_plans SET is_saved = 0, updated_at = ? WHERE user_id = ? AND plan_id = ?;'
        ).run(new Date().toISOString(), user.id, targetId);
      }
    } else {
      const minRow = db
        .prepare(
          'SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ?;'
        )
        .get(user.id, kind, category) as { m: number };
      db.prepare(
        'INSERT INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, ?, ?, ?, ?);'
      ).run(user.id, kind, category, targetId, Number(minRow?.m ?? 0) - 1);

      if (category === 'mealPlans' && kind === 'favorite') {
        if (isValidMealPlan(extraPlan)) {
          const existingPlan = db
            .prepare('SELECT is_active FROM meal_plans WHERE user_id = ? AND plan_id = ? LIMIT 1;')
            .get(user.id, extraPlan.id) as { is_active: number } | undefined;
          db.prepare(
            `INSERT OR REPLACE INTO meal_plans (
              user_id, plan_id, goal, title, meals_json, total_calories, created_at, is_active, is_saved, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?);`
          ).run(
            user.id,
            extraPlan.id,
            extraPlan.goal,
            extraPlan.title.trim().slice(0, 80),
            JSON.stringify(extraPlan.meals),
            Math.round(extraPlan.totalCalories),
            extraPlan.createdAt.slice(0, 40),
            existingPlan ? Number(existingPlan.is_active ?? 0) : 0,
            new Date().toISOString()
          );
        } else {
          db.prepare(
            'UPDATE meal_plans SET is_saved = 1, updated_at = ? WHERE user_id = ? AND plan_id = ?;'
          ).run(new Date().toISOString(), user.id, targetId);
        }
      }
    }

    let likesCount: number | undefined;
    if (kind === 'like') {
      const delta = active ? 1 : -1;
      if (category === 'notes') {
        db.prepare('UPDATE community_posts SET likes = MAX(0, likes + ?) WHERE id = ?;').run(
          delta,
          targetId
        );
        const row = db
          .prepare('SELECT likes FROM community_posts WHERE id = ? LIMIT 1;')
          .get(targetId) as { likes: number } | undefined;
        if (row) likesCount = Number(row.likes ?? 0);
      } else if (category === 'recipes') {
        db.prepare('UPDATE recipes SET likes = MAX(0, likes + ?) WHERE id = ?;').run(delta, targetId);
        const row = db
          .prepare('SELECT likes FROM recipes WHERE id = ? LIMIT 1;')
          .get(targetId) as { likes: number } | undefined;
        if (row) likesCount = Number(row.likes ?? 0);
      } else if (category === 'challenges') {
        db.prepare('UPDATE challenges SET likes = MAX(0, likes + ?) WHERE id = ?;').run(
          delta,
          targetId
        );
        const row = db
          .prepare('SELECT likes FROM challenges WHERE id = ? LIMIT 1;')
          .get(targetId) as { likes: number } | undefined;
        if (row) likesCount = Number(row.likes ?? 0);
      }
    }

    const { favorites, likes } = readFavoritesAndLikes(db, user.id);
    return {
      payload: {
        active,
        kind,
        category: category as FavoriteCategory,
        targetId,
        favorites,
        likes,
        ...(likesCount !== undefined ? { likesCount } : {}),
      },
    };
  });

  if ('notFound' in outcome) {
    res.status(404).json({ error: outcome.notFound });
    return;
  }

  res.json(outcome.payload);
});

// ============================================================
// Challenges
// ============================================================
appRouter.post('/challenges', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
  if (!title) {
    res.status(400).json({ error: '挑战标题不能为空' });
    return;
  }

  const prizes =
    Array.isArray(body.prizes) && body.prizes.length > 0
      ? (body.prizes as unknown[])
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 10)
      : [];

  const challengeOutcome = runTx((db) => {
    if (countCreatedByRows(db, 'challenges', user.id) >= MAX_CHALLENGES_PER_USER) {
      return { error: `发起的挑战已达上限（${MAX_CHALLENGES_PER_USER} 个）` };
    }
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM challenges;')
      .get() as { m: number };
    const created: Challenge = {
      id: makeId('ch'),
      title,
      subtitle:
        (typeof body.subtitle === 'string' && body.subtitle.trim().slice(0, 120)) ||
        `由 ${profile.nickname} 发起`,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '',
      rules: typeof body.rules === 'string' ? body.rules.trim().slice(0, 600) : '',
      isOfficial: false,
      author: profile.nickname,
      participants: 1,
      likes: 1,
      prizes: prizes.length > 0 ? prizes : ['一等奖：掌饭荣誉小厨称号'],
      joined: true,
      art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind,
      tag: '我发起的',
      endDate: '30天后截止',
      status: 'active',
      pushCount: 0,
    };

    db.prepare(
      `INSERT INTO challenges (
        id, created_by_user_id, title, subtitle, description, rules, is_official, author,
        participants, likes, prizes_json, art, tag, end_date, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      created.id,
      user.id,
      created.title,
      created.subtitle,
      created.description,
      created.rules,
      created.author,
      created.participants,
      created.likes,
      JSON.stringify(created.prizes),
      created.art,
      created.tag,
      created.endDate,
      Number(minRow?.m ?? 0) - 1
    );

    db.prepare(
      'INSERT OR REPLACE INTO challenge_joins (user_id, challenge_id, joined_at) VALUES (?, ?, ?);'
    ).run(user.id, created.id, new Date().toISOString());

    // 同步创建者的初始点赞记录，避免后续点赞/取消点赞计数错位
    const minLikeRow = db
      .prepare(
        "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'challenges';"
      )
      .get(user.id) as { m: number };
    db.prepare(
      "INSERT OR IGNORE INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'challenges', ?, ?);"
    ).run(user.id, created.id, Number(minLikeRow?.m ?? 0) - 1);

    return { challenge: created };
  });

  if ('error' in challengeOutcome) {
    res.status(400).json({ error: challengeOutcome.error });
    return;
  }
  res.status(201).json({ challenge: challengeOutcome.challenge });
});

appRouter.post('/challenges/:id/join', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const challenge = runTx((db) => {
    const row = db
      .prepare("SELECT * FROM challenges WHERE id = ? AND COALESCE(status, 'active') != 'offline' LIMIT 1;")
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const existing = db
      .prepare('SELECT 1 FROM challenge_joins WHERE user_id = ? AND challenge_id = ? LIMIT 1;')
      .get(user.id, id);

    const nextJoined = !existing;
    const nextParticipants = Math.max(0, Number(row.participants ?? 0) + (nextJoined ? 1 : -1));

    if (existing) {
      db.prepare('DELETE FROM challenge_joins WHERE user_id = ? AND challenge_id = ?;').run(
        user.id,
        id
      );
    } else {
      db.prepare(
        'INSERT INTO challenge_joins (user_id, challenge_id, joined_at) VALUES (?, ?, ?);'
      ).run(user.id, id, new Date().toISOString());
    }
    db.prepare('UPDATE challenges SET participants = ? WHERE id = ?;').run(nextParticipants, id);

    const rawStatus = String(row.status ?? 'active');
    return {
      id: String(row.id),
      title: String(row.title),
      subtitle: String(row.subtitle),
      description: String(row.description),
      rules: String(row.rules),
      isOfficial: Number(row.is_official ?? 0) === 1,
      author: String(row.author),
      participants: nextParticipants,
      likes: Number(row.likes ?? 0),
      prizes: safeJsonParse<string[]>(row.prizes_json, []),
      joined: nextJoined,
      art: String(row.art) as FoodArtKind,
      tag: String(row.tag),
      endDate: String(row.end_date),
      status: (rawStatus === 'offline' ? 'offline' : 'active') as ChallengeStatus,
      pushedAt: row.pushed_at ? String(row.pushed_at) : undefined,
      pushCount: Number(row.push_count ?? 0),
    } satisfies Challenge;
  });

  if (!challenge) {
    res.status(404).json({ error: '挑战赛不存在' });
    return;
  }
  res.json({ challenge });
});

// ============================================================
// Creatives
// ============================================================
appRouter.post('/creatives', creativeCreateRateLimit, (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
  if (!title) {
    res.status(400).json({ error: '作品标题不能为空' });
    return;
  }

  const videoCheck = sanitizeVideoUrl(body.videoUrl);
  if (!videoCheck.ok) {
    res.status(400).json({ error: videoCheck.error });
    return;
  }

  const coverCheck = sanitizeImageUrl(body.coverUrl);
  if (!coverCheck.ok) {
    res.status(400).json({ error: coverCheck.error });
    return;
  }

  const category =
    typeof body.category === 'string' && VALID_CREATIVE_CATEGORIES.has(body.category as CreativeCategory)
      ? (body.category as CreativeCategory)
      : 'dish';

  const isPaid = Boolean(body.isPaid);
  let price: number | undefined;
  if (isPaid) {
    const parsedPrice = Number(body.price ?? 0);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 9999) {
      res.status(400).json({ error: '付费配方价格必须为有效的非负数字' });
      return;
    }
    price = Number(parsedPrice.toFixed(2));
  }

  const tags = Array.isArray(body.tags)
    ? (body.tags as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const creativeOutcome = runTx((db) => {
    if (countCreatedByRows(db, 'creatives', user.id) >= MAX_CREATIVES_PER_USER) {
      return { error: `发布的创意配方已达上限（${MAX_CREATIVES_PER_USER} 个）` };
    }
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM creatives;')
      .get() as { m: number };
    const parsedIngredients = parseNaturalList(body.ingredients, 'ingredients').slice(0, 40);
    const parsedSteps = parseNaturalList(body.steps, 'steps').slice(0, 40);

    const created: CreativeItem = {
      id: makeId('cr'),
      category,
      subCategory:
        typeof body.subCategory === 'string' && body.subCategory.trim()
          ? body.subCategory.trim().slice(0, 32)
          : undefined,
      title,
      author: profile.nickname,
      authorAvatar: profile.avatarEmoji,
      summary: typeof body.summary === 'string' ? body.summary.trim().slice(0, 400) : '',
      ingredients: parsedIngredients,
      steps: parsedSteps,
      art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind,
      isPaid,
      price,
      unlocked: true,
      likes: 1,
      learners: 1,
      tags,
      recipeId:
        typeof body.recipeId === 'string' && body.recipeId.trim()
          ? body.recipeId.trim().slice(0, 80)
          : undefined,
      ...(coverCheck.value ? { coverUrl: coverCheck.value } : {}),
      ...(videoCheck.value ? { videoUrl: videoCheck.value } : {}),
    };

    db.prepare(
      `INSERT INTO creatives (
        id, created_by_user_id, category, sub_category, title, author, author_avatar, summary,
        ingredients_json, steps_json, art, is_paid, price,
        likes, learners, tags_json, recipe_id, cover_url, video_url, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      created.id,
      user.id,
      created.category,
      created.subCategory ?? null,
      created.title,
      created.author,
      created.authorAvatar,
      created.summary,
      JSON.stringify(created.ingredients),
      JSON.stringify(created.steps),
      created.art,
      created.isPaid ? 1 : 0,
      created.price ?? null,
      created.likes,
      created.learners,
      JSON.stringify(created.tags),
      created.recipeId ?? null,
      created.coverUrl ?? null,
      created.videoUrl ?? null,
      Number(minRow?.m ?? 0) - 1
    );

    db.prepare(
      'INSERT OR REPLACE INTO creative_unlocks (user_id, creative_id, unlocked_at) VALUES (?, ?, ?);'
    ).run(user.id, created.id, new Date().toISOString());

    // 同步创建者的初始点赞记录，避免后续点赞/取消点赞计数错位
    const minLikeRow = db
      .prepare(
        "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'creatives';"
      )
      .get(user.id) as { m: number };
    db.prepare(
      "INSERT OR IGNORE INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'creatives', ?, ?);"
    ).run(user.id, created.id, Number(minLikeRow?.m ?? 0) - 1);

    return { creative: created };
  });

  if ('error' in creativeOutcome) {
    res.status(400).json({ error: creativeOutcome.error });
    return;
  }
  res.status(201).json({ creative: creativeOutcome.creative });
});

appRouter.post('/creatives/:id/like', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const outcome = runTx((db) => {
    const row = db
      .prepare('SELECT id, likes FROM creatives WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; likes: number } | undefined;
    if (!row) return null;

    const existing = db
      .prepare(
        "SELECT 1 AS ok FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'creatives' AND target_id = ? LIMIT 1;"
      )
      .get(user.id, id);

    const liked = !existing;
    if (existing) {
      db.prepare(
        "DELETE FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'creatives' AND target_id = ?;"
      ).run(user.id, id);
    } else {
      const minRow = db
        .prepare(
          "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'creatives';"
        )
        .get(user.id) as { m: number };
      db.prepare(
        "INSERT INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'creatives', ?, ?);"
      ).run(user.id, id, Number(minRow?.m ?? 0) - 1);
    }

    db.prepare('UPDATE creatives SET likes = MAX(0, likes + ?) WHERE id = ?;').run(
      liked ? 1 : -1,
      id
    );
    const refreshed = db
      .prepare('SELECT likes FROM creatives WHERE id = ? LIMIT 1;')
      .get(id) as { likes: number };

    return {
      liked,
      likes: Number(refreshed?.likes ?? 0),
      likedCreativeIds: readLikedCreativeIds(db, user.id),
    };
  });

  if (!outcome) {
    res.status(404).json({ error: '创意配方不存在' });
    return;
  }
  res.json(outcome);
});

appRouter.post('/creatives/:id/unlock', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const outcome = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM creatives WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return { status: 404 as const };

    const isPaid = Number(row.is_paid ?? 0) === 1;
    const createdByMe = row.created_by_user_id ? String(row.created_by_user_id) === user.id : false;

    const already = db
      .prepare('SELECT 1 FROM creative_unlocks WHERE user_id = ? AND creative_id = ? LIMIT 1;')
      .get(user.id, id);

    if (isPaid && !createdByMe && !already && !config.allowMockUnlock) {
      return { status: 403 as const };
    }

    let learners = Number(row.learners ?? 0);
    if (!already) {
      db.prepare(
        'INSERT INTO creative_unlocks (user_id, creative_id, unlocked_at) VALUES (?, ?, ?);'
      ).run(user.id, id, new Date().toISOString());
      learners += 1;
      db.prepare('UPDATE creatives SET learners = ? WHERE id = ?;').run(learners, id);
    }

    const creative: CreativeItem = {
      id: String(row.id),
      category: String(row.category) as CreativeItem['category'],
      subCategory: row.sub_category ? String(row.sub_category) : undefined,
      title: String(row.title),
      author: String(row.author),
      authorAvatar: String(row.author_avatar),
      summary: String(row.summary),
      ingredients: safeJsonParse<string[]>(row.ingredients_json, []),
      steps: safeJsonParse<string[]>(row.steps_json, []),
      art: String(row.art) as FoodArtKind,
      isPaid,
      price: row.price !== null && row.price !== undefined ? Number(row.price) : undefined,
      unlocked: true,
      likes: Number(row.likes ?? 0),
      learners,
      tags: safeJsonParse<string[]>(row.tags_json, []),
      recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
      coverUrl: row.cover_url ? String(row.cover_url) : undefined,
      videoUrl: row.video_url ? String(row.video_url) : undefined,
    };
    return { status: 200 as const, creative };
  });

  if (outcome.status === 404) {
    res.status(404).json({ error: '创意配方不存在' });
    return;
  }
  if (outcome.status === 403) {
    res.status(403).json({ error: '当前环境已关闭免支付演示解锁，请完成购买后查看' });
    return;
  }
  res.json({ creative: outcome.creative });
});

// ============================================================
// Seasonal Dishes & Restaurants
// ============================================================
appRouter.post('/seasonal-dishes', seasonalCreateRateLimit, (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  if (!name) {
    res.status(400).json({ error: '菜品名称不能为空' });
    return;
  }

  const imageCheck = sanitizeImageUrl(body.imageUrl);
  if (!imageCheck.ok) {
    res.status(400).json({ error: imageCheck.error });
    return;
  }

  const validSeasonKeys = new Set(['春', '夏', '秋', '冬']);
  const seasonKey =
    typeof body.seasonKey === 'string' && validSeasonKeys.has(body.seasonKey)
      ? (body.seasonKey as SeasonalDish['seasonKey'])
      : undefined;

  const tags = Array.isArray(body.tags)
    ? (body.tags as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const dishOutcome = runTx((db) => {
    if (countCreatedByRows(db, 'seasonal_dishes', user.id) >= MAX_SEASONAL_DISHES_PER_USER) {
      return { error: `发布的时令风味已达上限（${MAX_SEASONAL_DISHES_PER_USER} 道）` };
    }
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM seasonal_dishes;')
      .get() as { m: number };
    const created: SeasonalDish = {
      id: makeId('sd'),
      city:
        typeof body.city === 'string' && body.city.trim()
          ? body.city.trim().slice(0, 40)
          : profile.city,
      season:
        typeof body.season === 'string' && body.season.trim()
          ? body.season.trim().slice(0, 32)
          : '秋日赏味',
      seasonKey,
      name,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '',
      isOfficial: false,
      author: profile.nickname,
      art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'chestnut-chicken') as FoodArtKind,
      imageUrl: imageCheck.value,
      recipeId:
        typeof body.recipeId === 'string' && body.recipeId.trim()
          ? body.recipeId.trim().slice(0, 80)
          : undefined,
      tags,
      likes: 1,
      comments: [],
    };

    db.prepare(
      `INSERT INTO seasonal_dishes (
        id, created_by_user_id, city, season, season_key, name, description, is_official,
        author, art, image_url, recipe_id, tags_json, likes, comments_json, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, '[]', ?);`
    ).run(
      created.id,
      user.id,
      created.city,
      created.season,
      created.seasonKey ?? null,
      created.name,
      created.description,
      created.author ?? null,
      created.art,
      created.imageUrl ?? null,
      created.recipeId ?? null,
      JSON.stringify(created.tags),
      created.likes,
      Number(minRow?.m ?? 0) - 1
    );

    // 同步创建者的初始点赞记录
    const minLikeRow = db
      .prepare(
        "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'seasonal';"
      )
      .get(user.id) as { m: number };
    db.prepare(
      "INSERT OR IGNORE INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'seasonal', ?, ?);"
    ).run(user.id, created.id, Number(minLikeRow?.m ?? 0) - 1);

    return { dish: created };
  });

  if ('error' in dishOutcome) {
    res.status(400).json({ error: dishOutcome.error });
    return;
  }
  res.status(201).json({ dish: dishOutcome.dish });
});

appRouter.post('/seasonal-dishes/:id/comments', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 500) : '';
  if (!content) {
    res.status(400).json({ error: '评论内容不能为空' });
    return;
  }

  const result = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM seasonal_dishes WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const profile = readUserProfile(db, user.id);
    const comments = safeJsonParse<SeasonalComment[]>(row.comments_json, []);
    if (comments.length >= MAX_COMMENTS_PER_ITEM) {
      return { error: `该时令风味的评论已达上限（${MAX_COMMENTS_PER_ITEM} 条）` };
    }
    const comment: SeasonalComment = {
      id: makeId('sc'),
      author: profile.nickname,
      avatar: profile.avatarEmoji,
      content,
      createdAt: '刚刚',
    };
    const nextComments = [...comments, comment];
    db.prepare('UPDATE seasonal_dishes SET comments_json = ? WHERE id = ?;').run(
      JSON.stringify(nextComments),
      id
    );

    const dish: SeasonalDish = {
      id: String(row.id),
      city: String(row.city),
      season: String(row.season),
      seasonKey: row.season_key ? (String(row.season_key) as SeasonalDish['seasonKey']) : undefined,
      name: String(row.name),
      description: String(row.description),
      isOfficial: Number(row.is_official ?? 0) === 1,
      author: row.author ? String(row.author) : undefined,
      art: String(row.art) as FoodArtKind,
      imageUrl: row.image_url ? String(row.image_url) : undefined,
      recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
      tags: safeJsonParse<string[]>(row.tags_json, []),
      likes: Number(row.likes ?? 0),
      comments: nextComments,
    };
    return { dish, comment };
  });

  if (!result) {
    res.status(404).json({ error: '未找到该时令风味' });
    return;
  }
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

appRouter.post('/restaurants', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  const dishId = typeof body.dishId === 'string' ? body.dishId.trim().slice(0, 80) : '';
  if (!name || !dishId) {
    res.status(400).json({ error: '缺少店铺名称或关联菜品' });
    return;
  }

  const rating = Number(body.rating ?? 4.8);
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
    res.status(400).json({ error: '评分需在 0-5 之间' });
    return;
  }

  const pricePerPerson = Number(body.pricePerPerson ?? 45);
  if (!Number.isFinite(pricePerPerson) || pricePerPerson < 0 || pricePerPerson > 99999) {
    res.status(400).json({ error: '人均消费必须为有效的非负数字' });
    return;
  }

  const restaurantOutcome = runTx((db) => {
    const dishExists = db
      .prepare('SELECT id FROM seasonal_dishes WHERE id = ? LIMIT 1;')
      .get(dishId);
    if (!dishExists) {
      return { status: 404 as const, error: '关联的时令风味不存在' };
    }
    if (countCreatedByRows(db, 'restaurants', user.id) >= MAX_RESTAURANTS_PER_USER) {
      return { status: 400 as const, error: `推荐的好店已达上限（${MAX_RESTAURANTS_PER_USER} 家）` };
    }
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM restaurants;')
      .get() as { m: number };
    const created: RestaurantSpot = {
      id: makeId('rest'),
      dishId,
      name,
      distance:
        typeof body.distance === 'string' && body.distance.trim()
          ? body.distance.trim().slice(0, 32)
          : '1.0 km',
      rating: Number(rating.toFixed(1)),
      pricePerPerson: Number(pricePerPerson.toFixed(0)),
      address: typeof body.address === 'string' ? body.address.trim().slice(0, 200) : '',
      highlight: typeof body.highlight === 'string' ? body.highlight.trim().slice(0, 200) : '',
      recommendedBy:
        typeof body.recommendedBy === 'string' && body.recommendedBy.trim()
          ? body.recommendedBy.trim().slice(0, 32)
          : profile.nickname,
    };
    db.prepare(
      `INSERT INTO restaurants (
        id, created_by_user_id, dish_id, name, distance, rating, price_per_person,
        address, highlight, recommended_by, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      created.id,
      user.id,
      created.dishId,
      created.name,
      created.distance,
      created.rating,
      created.pricePerPerson,
      created.address,
      created.highlight,
      created.recommendedBy ?? null,
      Number(minRow?.m ?? 0) - 1
    );
    return { status: 201 as const, restaurant: created };
  });

  if ('error' in restaurantOutcome) {
    res.status(restaurantOutcome.status).json({ error: restaurantOutcome.error });
    return;
  }
  res.status(201).json({ restaurant: restaurantOutcome.restaurant });
});

// ============================================================
// Community Posts（先审后发 + Haiku 5.5 自动审查）
// ============================================================
appRouter.post('/posts', postCreateRateLimit, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = getUserOrThrow(req);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 4000) : '';

    const imageCheck = sanitizeImageUrl(body.imageUrl);
    if (!imageCheck.ok) {
      res.status(400).json({ error: imageCheck.error });
      return;
    }
    // 标题与心得改为选填：至少需要配图、标题、心得中的一项
    if (!imageCheck.value && !title && !content) {
      res.status(400).json({ error: '请至少上传一张作品配图，或填写标题/心得' });
      return;
    }

    const tags =
      Array.isArray(body.tags) && body.tags.length > 0
        ? (body.tags as unknown[])
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim().slice(0, 24))
            .filter(Boolean)
            .slice(0, 10)
        : [];
    const finalTags = tags.length > 0 ? tags : ['#掌饭打卡'];

    const challengeId =
      typeof body.challengeId === 'string' && body.challengeId.trim()
        ? body.challengeId.trim().slice(0, 80)
        : undefined;

    const currentProfile = readUserProfile(getDb(), user.id);
    const moderation = await moderatePostContent({
      title,
      content,
      tags: finalTags,
      hasImage: Boolean(imageCheck.value),
      author: currentProfile.nickname,
    });
    const reviewedAt = formatChinaDateTime();
    const reviewedBy =
      moderation.source === 'ai' ? `ai:${moderation.model}` : `system:${moderation.model}`;

    const postOutcome = runTx((db) => {
      const postCountRow = db
        .prepare('SELECT COUNT(*) AS c FROM community_posts WHERE author_id = ?;')
        .get(user.id) as { c: number } | undefined;
      if (Number(postCountRow?.c ?? 0) >= MAX_POSTS_PER_USER) {
        return { error: `发布的作品已达上限（${MAX_POSTS_PER_USER} 篇），请先清理旧作品` };
      }
      const profile = readUserProfile(db, user.id);
      const privacyPrefs = profile.privacyPrefs ?? DEFAULT_PRIVACY_PREFS;
      const isPrivate =
        typeof body.isPrivate === 'boolean' ? body.isPrivate : privacyPrefs.publicNewPosts === false;
      const minRow = db
        .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM community_posts;')
        .get() as { m: number };
      const created: CommunityPost = {
        id: makeId('post'),
        author: profile.nickname,
        authorId: user.id,
        authorAvatar: profile.avatarEmoji,
        isFollowed: true,
        city: profile.city,
        title,
        content,
        art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind,
        imageUrl: imageCheck.value,
        tags: finalTags,
        recipeId:
          typeof body.recipeId === 'string' && body.recipeId.trim()
            ? body.recipeId.trim().slice(0, 80)
            : undefined,
        challengeId,
        likes: 1,
        comments: [],
        createdAt: '刚刚',
        encouragementBadge: challengeId ? '大赛参赛作品 🏆' : '新鲜出炉 ✨',
        isMine: true,
        moderationStatus: moderation.status,
        moderationReason: moderation.reason,
        moderationSource: moderation.source,
        aiScore: moderation.score,
        aiRiskLevel: moderation.riskLevel,
        aiLabels: moderation.categories,
        aiModel: moderation.model,
        reviewedAt,
        reviewedBy,
        isPinned: false,
        isPrivate,
      };

      // is_followed 列保持 0，改由 user_follows 按用户维度隔离计算
      db.prepare(
        `INSERT INTO community_posts (
          id, author, author_id, author_avatar, is_followed, city, title, content,
          art, image_url, tags_json, recipe_id, challenge_id, likes, comments_json,
          created_at, encouragement_badge,
          moderation_status, moderation_reason, moderation_source,
          ai_score, ai_risk_level, ai_labels_json, ai_model, reviewed_at, reviewed_by, is_pinned, is_private,
          sort_order
        ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?);`
      ).run(
        created.id,
        created.author,
        created.authorId,
        created.authorAvatar,
        created.city,
        created.title,
        created.content,
        created.art,
        created.imageUrl ?? null,
        JSON.stringify(created.tags),
        created.recipeId ?? null,
        created.challengeId ?? null,
        created.likes,
        created.createdAt,
        created.encouragementBadge ?? null,
        moderation.status,
        moderation.reason,
        moderation.source,
        moderation.score,
        moderation.riskLevel,
        JSON.stringify(moderation.categories),
        moderation.model,
        reviewedAt,
        reviewedBy,
        isPrivate ? 1 : 0,
        Number(minRow?.m ?? 0) - 1
      );

      // 同步创建者的初始点赞记录
      const minLikeRow = db
        .prepare(
          "SELECT COALESCE(MIN(sort_order), 0) AS m FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'notes';"
        )
        .get(user.id) as { m: number };
      db.prepare(
        "INSERT OR IGNORE INTO favorites_likes (user_id, kind, category, target_id, sort_order) VALUES (?, 'like', 'notes', ?, ?);"
      ).run(user.id, created.id, Number(minLikeRow?.m ?? 0) - 1);

      // 仅当公开且审核通过时计入大赛参赛人数；待审/驳回或私密帖不计入
      if (created.challengeId && moderation.status === 'approved' && !isPrivate) {
        const challengeExists = db
          .prepare("SELECT id FROM challenges WHERE id = ? AND COALESCE(status, 'active') != 'offline' LIMIT 1;")
          .get(created.challengeId);
        if (challengeExists) {
          const joined = db
            .prepare('SELECT 1 FROM challenge_joins WHERE user_id = ? AND challenge_id = ? LIMIT 1;')
            .get(user.id, created.challengeId);
          if (!joined) {
            db.prepare(
              'INSERT INTO challenge_joins (user_id, challenge_id, joined_at) VALUES (?, ?, ?);'
            ).run(user.id, created.challengeId, new Date().toISOString());
            db.prepare('UPDATE challenges SET participants = participants + 1 WHERE id = ?;').run(
              created.challengeId
            );
          }
        }
      }

      if (moderation.status === 'rejected') {
        pushNotificationToUser(db, user.id, {
          fromUser: '掌饭社区审查助手',
          avatar: '🛡️',
          action: 'AI 自动审查未通过你的作品：',
          targetTitle: `${created.title || '新发布作品'}（原因：${moderation.reason}）`,
          time: reviewedAt,
        });
      }

      const { reviewedBy: _rb, ...publicCreated } = created;
      return { post: publicCreated };
    });

    if ('error' in postOutcome) {
      res.status(400).json({ error: postOutcome.error });
      return;
    }

    res.status(201).json({
      post: postOutcome.post,
      moderation: {
        status: moderation.status,
        decision: moderation.decision,
        reason: moderation.reason,
        source: moderation.source,
        aiScore: moderation.score,
        aiRiskLevel: moderation.riskLevel,
        aiModel: moderation.model,
      },
    });
  } catch (err) {
    next(err);
  }
});

appRouter.post('/posts/:id/comments', postCommentRateLimit, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = getUserOrThrow(req);
    const id = String(req.params.id);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 500) : '';
    if (!content) {
      res.status(400).json({ error: '评论内容不能为空' });
      return;
    }

    const existingRow = getDb()
      .prepare(
        'SELECT id, author_id, title, moderation_status, is_private FROM community_posts WHERE id = ? LIMIT 1;'
      )
      .get(id) as
      | { id: string; author_id: string; title: string; moderation_status?: string; is_private?: number }
      | undefined;
    if (!existingRow) {
      res.status(404).json({ error: '帖子不存在' });
      return;
    }
    const postModStatus = String(existingRow.moderation_status ?? 'approved');
    const postIsPrivate = Number(existingRow.is_private ?? 0) === 1;
    if ((postModStatus !== 'approved' || postIsPrivate) && existingRow.author_id !== user.id) {
      res.status(403).json({ error: '该帖子当前尚未公开，暂不可评论' });
      return;
    }

    const currentProfile = readUserProfile(getDb(), user.id);
    const moderation = await moderateCommentContent({
      content,
      postTitle: String(existingRow.title ?? ''),
      author: currentProfile.nickname,
    });
    const reviewedAt = formatChinaDateTime();
    const reviewedBy =
      moderation.source === 'ai' ? `ai:${moderation.model}` : `system:${moderation.model}`;

    const result = runTx((db) => {
      const row = db
        .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
        .get(id) as Record<string, unknown> | undefined;
      if (!row) return null;

      // 异步审查期间帖子状态可能已变更为私密或被驳回，事务内再次校验避免 TOCTOU 越权
      const latestModStatus = String(row.moderation_status ?? 'approved');
      const latestIsPrivate = Number(row.is_private ?? 0) === 1;
      if ((latestModStatus !== 'approved' || latestIsPrivate) && String(row.author_id) !== user.id) {
        return { forbidden: true as const };
      }

      const profile = readUserProfile(db, user.id);
      const followedAuthorIds = readUserFollowedAuthorIds(db, user.id);
      const comments = safeJsonParse<PostComment[]>(row.comments_json, []);
      if (comments.length >= MAX_COMMENTS_PER_ITEM) {
        return { error: `该帖子的评论已达上限（${MAX_COMMENTS_PER_ITEM} 条）` };
      }
      const comment: PostComment = {
        id: makeId('cmt'),
        author: profile.nickname,
        authorId: user.id,
        avatar: profile.avatarEmoji,
        content,
        createdAt: '刚刚',
        moderationStatus: moderation.status,
        moderationReason: moderation.reason,
        moderationSource: moderation.source,
        aiScore: moderation.score,
        aiRiskLevel: moderation.riskLevel,
        aiModel: moderation.model,
        reviewedAt,
        reviewedBy,
      };
      const nextComments = [...comments, comment];
      db.prepare('UPDATE community_posts SET comments_json = ? WHERE id = ?;').run(
        JSON.stringify(nextComments),
        id
      );

      if (moderation.status === 'rejected') {
        pushNotificationToUser(db, user.id, {
          fromUser: '掌饭社区审查助手',
          avatar: '🛡️',
          action: '你的评论未通过 AI 自动审查：',
          targetTitle: `${content.slice(0, 32)}（原因：${moderation.reason}）`,
          time: reviewedAt,
        });
      }

      const updatedRow = { ...row, comments_json: JSON.stringify(nextComments) };
      const post = mapCommunityPostRow(updatedRow, user.id, followedAuthorIds, false);
      const { reviewedBy: _rb, ...publicComment } = comment;

      return {
        post,
        comment: publicComment,
        moderation: {
          status: moderation.status,
          decision: moderation.decision,
          reason: moderation.reason,
          source: moderation.source,
          aiScore: moderation.score,
          aiRiskLevel: moderation.riskLevel,
          aiModel: moderation.model,
        },
      };
    });

    if (!result) {
      res.status(404).json({ error: '帖子不存在' });
      return;
    }
    if ('forbidden' in result) {
      res.status(403).json({ error: '该帖子当前尚未公开，暂不可评论' });
      return;
    }
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

appRouter.patch('/posts/:id/visibility', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  if (typeof req.body?.isPrivate !== 'boolean') {
    res.status(400).json({ error: 'isPrivate 必须为布尔值' });
    return;
  }
  const isPrivate = req.body.isPrivate;

  const outcome = runTx((db) => {
    const row = db
      .prepare('SELECT author_id FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as { author_id: string } | undefined;
    if (!row) return { status: 404 as const };
    if (row.author_id !== user.id) return { status: 403 as const };

    db.prepare('UPDATE community_posts SET is_private = ? WHERE id = ? AND author_id = ?;').run(
      isPrivate ? 1 : 0,
      id,
      user.id
    );
    const refreshed = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    const followedAuthorIds = readUserFollowedAuthorIds(db, user.id);
    return {
      status: 200 as const,
      post: mapCommunityPostRow(refreshed, user.id, followedAuthorIds, false),
    };
  });

  if (outcome.status === 404) {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  if (outcome.status === 403) {
    res.status(403).json({ error: '无权修改他人作品可见性' });
    return;
  }
  res.json({ post: outcome.post });
});

appRouter.delete('/posts/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const outcome = runTx((db) => {
    const row = db
      .prepare('SELECT author_id FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as { author_id: string } | undefined;
    if (!row) return 'not_found';
    if (row.author_id !== user.id) return 'forbidden';
    db.prepare('DELETE FROM community_posts WHERE id = ? AND author_id = ?;').run(id, user.id);
    // 联动清理所有用户对该帖的收藏与点赞脏引用
    db.prepare("DELETE FROM favorites_likes WHERE category = 'notes' AND target_id = ?;").run(id);
    return 'deleted';
  });

  if (outcome === 'not_found') {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  if (outcome === 'forbidden') {
    res.status(403).json({ error: '无权删除他人发布的帖子' });
    return;
  }
  res.json({ ok: true, id });
});

// ============================================================
// Notifications, Cart, Orders, Drafts
// ============================================================
appRouter.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  runTx((db) => {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?;').run(user.id);
  });
  res.json({ ok: true });
});

// ============================================================
// Direct Messages (私信)
// ============================================================
const handleGetDirectMessages = (req: AuthenticatedRequest, res: import('express').Response) => {
  const user = getUserOrThrow(req);
  const db = getDb();
  const countRow = db
    .prepare('SELECT COUNT(*) AS c FROM direct_messages WHERE user_id = ?;')
    .get(user.id) as { c: number } | undefined;
  if (Number(countRow?.c ?? 0) === 0) {
    runTx((txDb) => {
      seedStarterDirectMessages(txDb, user.id);
    });
  }
  const data = readUserDirectMessages(db, user.id);
  res.json(data);
};

const handleSendDirectMessage = (req: AuthenticatedRequest, res: import('express').Response) => {
  const user = getUserOrThrow(req);
  const peerName = typeof req.body?.peerName === 'string' ? req.body.peerName.trim().slice(0, 40) : '';
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const requestedAvatar =
    typeof req.body?.peerAvatar === 'string' && req.body.peerAvatar.trim()
      ? req.body.peerAvatar.trim().slice(0, 16)
      : undefined;
  const requestedColor =
    typeof req.body?.peerColor === 'string' && req.body.peerColor.trim()
      ? req.body.peerColor.trim().slice(0, 32)
      : undefined;
  const shouldAutoReply = req.body?.autoReply !== false;

  if (!peerName || !content) {
    res.status(400).json({ error: '请填写收件人与私信内容' });
    return;
  }

  const outcome = runTx((db) => {
    seedStarterDirectMessages(db, user.id);
    if (countUserRows(db, 'direct_messages', user.id) >= MAX_DIRECT_MESSAGES_PER_USER) {
      return { error: `私信记录已达上限（${MAX_DIRECT_MESSAGES_PER_USER} 条）` };
    }
    const existingPeer = db
      .prepare(
        'SELECT peer_avatar, peer_color FROM direct_messages WHERE user_id = ? AND peer_name = ? LIMIT 1;'
      )
      .get(user.id, peerName) as { peer_avatar?: string; peer_color?: string } | undefined;

    const peerAvatar = requestedAvatar || existingPeer?.peer_avatar || '🧑‍🍳';
    const peerColor = requestedColor || existingPeer?.peer_color || pickPeerColor(peerName);

    // 发送回复时将该会话历史消息标记已读
    db.prepare('UPDATE direct_messages SET read = 1 WHERE user_id = ? AND peer_name = ?;').run(
      user.id,
      peerName
    );

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM direct_messages WHERE user_id = ?;')
      .get(user.id) as { m: number };
    const nextOrder = Number(maxRow?.m ?? -1) + 1;
    const nowTime = formatChinaTimeHHMM();

    const userMsg: DirectMessage = {
      id: makeId('dm'),
      peerName,
      peerAvatar,
      sender: 'me',
      content: content.slice(0, 1000),
      createdAt: nowTime,
      read: true,
    };

    db.prepare(
      `INSERT INTO direct_messages (
        id, user_id, peer_name, peer_avatar, peer_color, sender, content, created_at, read, sort_order
      ) VALUES (?, ?, ?, ?, ?, 'me', ?, ?, 1, ?);`
    ).run(
      userMsg.id,
      user.id,
      peerName,
      peerAvatar,
      peerColor,
      userMsg.content,
      userMsg.createdAt,
      nextOrder
    );

    let reply: DirectMessage | undefined;
    if (shouldAutoReply) {
      reply = {
        id: makeId('dm-reply'),
        peerName,
        peerAvatar,
        sender: 'peer',
        content: buildSimulatedPeerReply(peerName, userMsg.content),
        createdAt: formatChinaTimeHHMM(),
        read: true,
      };
      db.prepare(
        `INSERT INTO direct_messages (
          id, user_id, peer_name, peer_avatar, peer_color, sender, content, created_at, read, sort_order
        ) VALUES (?, ?, ?, ?, ?, 'peer', ?, ?, 1, ?);`
      ).run(
        reply.id,
        user.id,
        peerName,
        peerAvatar,
        peerColor,
        reply.content,
        reply.createdAt,
        nextOrder + 1
      );
    }

    const updated = readUserDirectMessages(db, user.id);
    const thread = updated.threads.find((t) => t.peerName === peerName);
    return {
      message: userMsg,
      ...(reply ? { reply } : {}),
      thread,
      threads: updated.threads,
      totalUnread: updated.totalUnread,
    };
  });

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }
  res.status(201).json(outcome);
};

const handleMarkDirectMessagesRead = (
  req: AuthenticatedRequest,
  res: import('express').Response
) => {
  const user = getUserOrThrow(req);
  const peerName = typeof req.body?.peerName === 'string' ? req.body.peerName.trim() : '';
  if (!peerName) {
    res.status(400).json({ error: '缺少 peerName' });
    return;
  }

  const updated = runTx((db) => {
    db.prepare('UPDATE direct_messages SET read = 1 WHERE user_id = ? AND peer_name = ?;').run(
      user.id,
      peerName
    );
    return readUserDirectMessages(db, user.id);
  });

  res.json({
    ok: true,
    peerName,
    threads: updated.threads,
    totalUnread: updated.totalUnread,
  });
};

appRouter.get('/app/messages', handleGetDirectMessages);
appRouter.get('/messages', handleGetDirectMessages);
appRouter.post('/app/messages', handleSendDirectMessage);
appRouter.post('/messages', handleSendDirectMessage);
appRouter.post('/app/messages/read', handleMarkDirectMessagesRead);
appRouter.post('/messages/read', handleMarkDirectMessagesRead);

appRouter.put('/cart', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawCart = req.body?.cart === undefined ? [] : req.body.cart;
  const validated = sanitizeCartItems(rawCart);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  runTx((db) => {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?;').run(user.id);
    const stmt = db.prepare(
      'INSERT INTO cart_items (user_id, item_id, item_json, quantity, sort_order) VALUES (?, ?, ?, ?, ?);'
    );
    validated.items.forEach((entry, idx) => {
      stmt.run(user.id, entry.item.id, JSON.stringify(entry.item), entry.quantity, idx);
    });
  });

  res.json({ cart: validated.items });
});

appRouter.post('/orders/checkout', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const hasBodyCart = Array.isArray(req.body?.cart) && req.body.cart.length > 0;

  const outcome = runTx((db) => {
    const dbCartRows = db
      .prepare('SELECT item_json, quantity FROM cart_items WHERE user_id = ? ORDER BY sort_order ASC;')
      .all(user.id) as Array<{ item_json: string; quantity: number }>;

    // 兼容前端直接传入 req.body.cart 同步结账；未传时回退读取服务端购物车
    const rawItems: unknown = hasBodyCart
      ? req.body.cart
      : dbCartRows.map((r) => ({
          item: safeJsonParse<CartItem['item']>(r.item_json, {} as CartItem['item']),
          quantity: Number(r.quantity),
        }));

    const validated = sanitizeCartItems(rawItems);
    if (!validated.ok) {
      return { error: validated.error as string };
    }
    const items = validated.items;
    if (items.length === 0) {
      return { error: '购物车为空，无法下单' };
    }

    const total = Number(
      items.reduce((sum, c) => sum + Number(c.item.price) * Number(c.quantity), 0).toFixed(2)
    );
    if (!Number.isFinite(total) || total <= 0) {
      return { error: '订单总价无效，无法下单' };
    }

    const created: OrderItem = {
      id: makeOrderId(),
      items,
      total,
      status: '已下单',
      createdAt: formatChinaDateTime(),
    };

    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM orders WHERE user_id = ?;')
      .get(user.id) as { m: number };

    db.prepare(
      `INSERT INTO orders (id, user_id, items_json, total, status, created_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?);`
    ).run(
      created.id,
      user.id,
      JSON.stringify(created.items),
      created.total,
      created.status,
      created.createdAt,
      Number(minRow?.m ?? 0) - 1
    );

    db.prepare('DELETE FROM cart_items WHERE user_id = ?;').run(user.id);
    return { order: created };
  });

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }
  res.status(201).json({ order: outcome.order });
});

appRouter.post('/drafts', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const imageCheck = sanitizeImageUrl(body.imageUrl);
  if (!imageCheck.ok) {
    res.status(400).json({ error: imageCheck.error });
    return;
  }

  const tags = Array.isArray(body.tags)
    ? (body.tags as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const draft: DraftItem = {
    id: makeId('dr'),
    title: typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '',
    content: typeof body.content === 'string' ? body.content.trim().slice(0, 4000) : '',
    tags,
    art: (typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'tomato-egg') as FoodArtKind,
    imageUrl: imageCheck.value,
    challengeId:
      typeof body.challengeId === 'string' && body.challengeId.trim()
        ? body.challengeId.trim().slice(0, 80)
        : undefined,
    savedAt:
      typeof body.savedAt === 'string' && body.savedAt.trim()
        ? body.savedAt.trim().slice(0, 40)
        : '刚刚',
  };

  const draftOutcome = runTx((db) => {
    if (countUserRows(db, 'drafts', user.id) >= MAX_DRAFTS_PER_USER) {
      return { error: `草稿箱已满（${MAX_DRAFTS_PER_USER} 篇），请先删除旧草稿` };
    }
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM drafts WHERE user_id = ?;')
      .get(user.id) as { m: number };
    db.prepare(
      `INSERT INTO drafts (
        id, user_id, title, content, tags_json, art, image_url, challenge_id, saved_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      draft.id,
      user.id,
      draft.title,
      draft.content,
      JSON.stringify(draft.tags),
      draft.art,
      draft.imageUrl ?? null,
      draft.challengeId ?? null,
      draft.savedAt,
      Number(minRow?.m ?? 0) - 1
    );
    return { ok: true as const };
  });

  if ('error' in draftOutcome) {
    res.status(400).json({ error: draftOutcome.error });
    return;
  }
  res.status(201).json({ draft });
});

appRouter.delete('/drafts/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const changes = runTx(
    (db) => db.prepare('DELETE FROM drafts WHERE user_id = ? AND id = ?;').run(user.id, id).changes
  );
  if (changes === 0) {
    res.status(404).json({ error: '该草稿不存在' });
    return;
  }
  res.json({ ok: true, id });
});

// ============================================================
// AI Assistant Chat
// ============================================================
appRouter.post('/assistant/chat', assistantRateLimit, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = getUserOrThrow(req);
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const imageLabel =
      typeof req.body?.imageLabel === 'string' && req.body.imageLabel.trim()
        ? req.body.imageLabel.trim().slice(0, 120)
        : undefined;

    if (!rawMessage) {
      res.status(400).json({ error: '消息内容不能为空' });
      return;
    }
    if (rawMessage.length > 2000) {
      res.status(400).json({ error: '单条消息长度不能超过 2000 字' });
      return;
    }
    const message = rawMessage;

    const nowTime = formatChinaTimeHHMM();
    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: message,
      timestamp: nowTime,
      imageLabel,
    };

    const contextData = runTx((db) => {
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM chat_messages WHERE user_id = ?;')
        .get(user.id) as { m: number };
      const nextOrder = Number(maxRow?.m ?? -1) + 1;

      db.prepare(
        `INSERT INTO chat_messages (
          id, user_id, role, content, timestamp, recommended_recipe_ids_json, image_label, sort_order
        ) VALUES (?, ?, 'user', ?, ?, NULL, ?, ?);`
      ).run(
        userMsg.id,
        user.id,
        userMsg.content,
        userMsg.timestamp,
        userMsg.imageLabel ?? null,
        nextOrder
      );

      return {
        profile: readUserProfile(db, user.id),
        fridgeItems: readUserFridgeItems(db, user.id),
        recipes: readAllRecipes(db),
        history: readUserChatMessages(db, user.id).slice(0, -1),
      };
    });

    const aiResult = await generateAssistantReply({
      userMessage: message,
      imageLabel,
      profile: contextData.profile,
      fridgeItems: contextData.fridgeItems,
      recipes: contextData.recipes,
      recentHistory: contextData.history,
    });

    const assistantMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'assistant',
      content: aiResult.content,
      timestamp: formatChinaTimeHHMM(),
      recommendedRecipeIds: aiResult.recommendedRecipeIds,
    };

    runTx((db) => {
      // 若等待 AI 期间用户已清空对话或重置数据，则跳过回写防止幽灵消息残留
      const stillExists = db
        .prepare('SELECT 1 AS ok FROM chat_messages WHERE user_id = ? AND id = ? LIMIT 1;')
        .get(user.id, userMsg.id);
      if (!stillExists) return;

      const maxRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM chat_messages WHERE user_id = ?;')
        .get(user.id) as { m: number };
      db.prepare(
        `INSERT INTO chat_messages (
          id, user_id, role, content, timestamp, recommended_recipe_ids_json, image_label, sort_order
        ) VALUES (?, ?, 'assistant', ?, ?, ?, NULL, ?);`
      ).run(
        assistantMsg.id,
        user.id,
        assistantMsg.content,
        assistantMsg.timestamp,
        JSON.stringify(assistantMsg.recommendedRecipeIds ?? []),
        Number(maxRow?.m ?? -1) + 1
      );
    });

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      provider: aiResult.provider,
      model: aiResult.model,
    });
  } catch (err) {
    next(err);
  }
});

appRouter.delete('/assistant/chat', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const chatMessages = runTx((db) => {
    db.prepare('DELETE FROM chat_messages WHERE user_id = ?;').run(user.id);
    db.prepare(
      `INSERT INTO chat_messages (
        id, user_id, role, content, timestamp, recommended_recipe_ids_json, image_label, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, 0);`
    ).run(
      WELCOME_CHAT_MESSAGE.id,
      user.id,
      WELCOME_CHAT_MESSAGE.role,
      WELCOME_CHAT_MESSAGE.content,
      WELCOME_CHAT_MESSAGE.timestamp,
      JSON.stringify(WELCOME_CHAT_MESSAGE.recommendedRecipeIds ?? [])
    );
    return readUserChatMessages(db, user.id);
  });

  res.json({ chatMessages });
});

// ============================================================
// System DB Stats, Export, Reset
// ============================================================
appRouter.get('/system/db-stats', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const stats = getDbStatsForUser(getDb(), user.id);
  res.json(stats);
});

appRouter.get('/system/db-export', dbExportRateLimit, (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  // 全局互斥：仅覆盖同步克隆 + VACUUM 内存峰值阶段，导出完成后立即释放，避免慢速客户端占锁阻塞他人
  if (dbExportInFlight) {
    res.setHeader('Retry-After', '5');
    res.status(429).json({ error: '已有数据库导出任务正在进行，请稍后再试' });
    return;
  }
  dbExportInFlight = true;
  let bytes: Buffer;
  try {
    bytes = getSanitizedDatabaseFileBytes(user.id);
  } finally {
    dbExportInFlight = false;
  }
  res.setHeader('Content-Type', 'application/x-sqlite3');
  res.setHeader('Content-Disposition', 'attachment; filename="zhangfan-kitchen.sqlite"');
  res.setHeader('Content-Length', String(bytes.byteLength));
  res.send(bytes);
});

appRouter.post('/system/db-reset', dbResetRateLimit, (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const state = runTx((db) => {
    resetUserPersonalData(db, user.id, user.username);
    return hydrateUserState(db, user.id);
  });
  res.json({ state });
});
