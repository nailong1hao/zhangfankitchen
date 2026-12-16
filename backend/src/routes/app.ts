import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, getSanitizedDatabaseFileBytes, runTx } from '../db/database.js';
import {
  getDbStatsForUser,
  hydrateUserState,
  inferIngredientMeta,
  normalizeCheckInMood,
  readAllRecipes,
  readFavoritesAndLikes,
  readLikedSeasonalIds,
  readUserChatMessages,
  readUserDirectMessages,
  readUserFridgeItems,
  readUserProfile,
  readUserThemePrefs,
  VALID_THEME_IDS,
  VALID_UI_STYLE_IDS,
  writeUserProfile,
} from '../db/repository.js';
import { resetUserPersonalData, seedStarterDirectMessages, WELCOME_CHAT_MESSAGE } from '../db/seed.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { generateAssistantReply } from '../services/aiAssistant.js';
import { formatChinaDateTime, formatChinaTimeHHMM } from '../utils/timeFormat.js';
import type {
  CartItem,
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CookingPersona,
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

const VALID_PERSONAS = new Set<CookingPersona>(['novice', 'mom', 'homecook', 'fitness', 'occasional']);
const VALID_SPICE_LEVELS = new Set<SpiceLevel>(['不辣', '微辣', '中辣', '特辣', '爆辣']);
const VALID_SALT_LEVELS = new Set<SaltLevel>(['清淡', '适中', '浓郁']);
const VALID_DIET_GOALS = new Set<DietGoal>(['正常均衡', '减脂轻食', '增肌高蛋白', '重口解馋']);
const VALID_FAVORITE_CATEGORIES = new Set<string>([
  'notes',
  'recipes',
  'challenges',
  'mealPlans',
  'seasonal',
]);

// 服务端权威市集商品目录价格，防止客户端篡改单价
const MARKET_CATALOG_PRICES: Record<string, number> = {
  'mk-1': 26.8,
  'mk-2': 19.9,
  'mk-3': 29.9,
  'mk-4': 9.9,
};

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
    const itemName = typeof rawItem.name === 'string' ? rawItem.name.trim() : '';
    if (!itemId || !itemName) {
      return { ok: false, error: '购物车商品缺少有效标识或名称' };
    }

    const quantity = Number(rawEntry.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 99) {
      return { ok: false, error: `商品「${itemName}」数量必须为 1-99 的正整数` };
    }

    const catalogPrice = MARKET_CATALOG_PRICES[itemId];
    const clientPrice = Number(rawItem.price);
    const unitPrice = catalogPrice !== undefined ? catalogPrice : clientPrice;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ok: false, error: `商品「${itemName}」单价无效` };
    }

    const existing = merged.get(itemId);
    if (existing) {
      const combinedQty = existing.quantity + quantity;
      if (combinedQty > 99) {
        return { ok: false, error: `商品「${itemName}」单次购买数量不能超过 99` };
      }
      existing.quantity = combinedQty;
    } else {
      merged.set(itemId, {
        item: {
          ...rawItem,
          id: itemId,
          name: itemName,
          price: Number(unitPrice.toFixed(2)),
        },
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
    if (trimmed) safePatch.nickname = trimmed.slice(0, 40);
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
    const next: UserProfile = {
      ...current,
      ...safePatch,
      id: current.id,
      followingCount: current.followingCount,
      followersCount: current.followersCount,
      friendsCount: current.friends.filter((f) => f.isAdded).length,
      friends: current.friends,
      showcaseItems: current.showcaseItems,
    };
    writeUserProfile(db, user.id, next, themePrefsPatch);
    const prefs = readUserThemePrefs(db, user.id);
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
  const keyword = typeof req.body?.keyword === 'string' ? req.body.keyword.trim() : '';
  if (!keyword) {
    res.status(400).json({ error: '请输入好友昵称或 ID' });
    return;
  }

  const updated = runTx((db) => {
    const current = readUserProfile(db, user.id);
    const exists = current.friends.find(
      (f) => f.nickname === keyword || f.id.toLowerCase() === keyword.toLowerCase()
    );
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
    return next;
  });

  res.json({ profile: updated });
});

appRouter.post('/profile/showcase', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const { title, type, price, description, art } = (req.body ?? {}) as Partial<ShowcaseItem>;
  if (!title?.trim()) {
    res.status(400).json({ error: '请填写橱窗商品名称' });
    return;
  }

  const parsedPrice = Number(price ?? 0);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
    res.status(400).json({ error: '商品价格必须为非负数字' });
    return;
  }

  const result = runTx((db) => {
    const current = readUserProfile(db, user.id);
    const item: ShowcaseItem = {
      id: makeId('sc'),
      title: title.trim(),
      type: type === '食材' ? '食材' : '创新食谱',
      price: Number(parsedPrice.toFixed(2)),
      description: (description ?? '').trim(),
      art: (art ?? 'tomato-egg') as FoodArtKind,
    };
    const next: UserProfile = {
      ...current,
      showcaseItems: [item, ...current.showcaseItems],
    };
    writeUserProfile(db, user.id, next);
    return { profile: next, item };
  });

  res.status(201).json(result);
});

// ============================================================
// Ingredients & Fridge & Basket & Recent Recipes
// ============================================================
appRouter.post('/ingredients/custom', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!rawName) {
    res.status(400).json({ error: '请输入食材名称' });
    return;
  }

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
        relatedRecipeIds: JSON.parse(String(existing.related_recipe_ids_json || '[]')) as string[],
        isCustom: Number(existing.is_custom ?? 0) === 1,
      } satisfies Ingredient;
    }

    const inferred = inferIngredientMeta(rawName);
    const created: Ingredient = {
      id: makeId('ing-custom'),
      name: rawName,
      category: req.body?.category ?? inferred.category,
      emoji: (typeof req.body?.emoji === 'string' && req.body.emoji.trim()) || inferred.emoji,
      defaultShelfDays: Number(req.body?.defaultShelfDays ?? inferred.defaultShelfDays),
      unit: (typeof req.body?.unit === 'string' && req.body.unit.trim()) || '份',
      nutritionHint:
        (typeof req.body?.nutritionHint === 'string' && req.body.nutritionHint.trim()) ||
        '自定义食材，灵活搭配家常好味',
      relatedRecipeIds: Array.isArray(req.body?.relatedRecipeIds) ? req.body.relatedRecipeIds : [],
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
  const body = (req.body ?? {}) as Partial<FridgeItem>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: '缺少食材名称' });
    return;
  }

  const inferred = inferIngredientMeta(body.name);
  const item: FridgeItem = {
    id: body.id || makeId('fr'),
    ingredientId: body.ingredientId,
    name: body.name.trim(),
    category: body.category ?? inferred.category,
    emoji: body.emoji?.trim() || inferred.emoji,
    quantity: body.quantity?.trim() ?? '',
    remainingDays: Number(body.remainingDays ?? inferred.defaultShelfDays),
    inputType: body.inputType === 'seasoning' ? 'seasoning' : 'fresh',
    productionDate: body.productionDate,
    shelfLifeDays: body.shelfLifeDays,
    addedAt: body.addedAt || '刚刚',
  };

  runTx((db) => {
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
  });

  res.status(201).json({ item });
});

appRouter.patch('/fridge/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const patch = (req.body ?? {}) as Partial<FridgeItem>;

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM fridge_items WHERE user_id = ? AND id = ? LIMIT 1;')
      .get(user.id, id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const next: FridgeItem = {
      id: String(row.id),
      ingredientId:
        patch.ingredientId !== undefined
          ? patch.ingredientId
          : row.ingredient_id
            ? String(row.ingredient_id)
            : undefined,
      name: patch.name !== undefined ? patch.name : String(row.name),
      category: (patch.category ?? row.category) as FridgeItem['category'],
      emoji: patch.emoji !== undefined ? patch.emoji : String(row.emoji),
      quantity:
        patch.quantity !== undefined
          ? patch.quantity
          : row.quantity
            ? String(row.quantity)
            : undefined,
      remainingDays:
        patch.remainingDays !== undefined ? Number(patch.remainingDays) : Number(row.remaining_days),
      inputType:
        patch.inputType !== undefined
          ? patch.inputType
          : String(row.input_type) === 'seasoning'
            ? 'seasoning'
            : 'fresh',
      productionDate:
        patch.productionDate !== undefined
          ? patch.productionDate
          : row.production_date
            ? String(row.production_date)
            : undefined,
      shelfLifeDays:
        patch.shelfLifeDays !== undefined
          ? patch.shelfLifeDays
          : row.shelf_life_days !== null && row.shelf_life_days !== undefined
            ? Number(row.shelf_life_days)
            : undefined,
      addedAt: patch.addedAt !== undefined ? patch.addedAt : String(row.added_at),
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
  runTx((db) => {
    db.prepare('DELETE FROM fridge_items WHERE user_id = ? AND id = ?;').run(user.id, id);
  });
  res.json({ ok: true, id });
});

appRouter.put('/basket', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const names = Array.isArray(req.body?.names)
    ? Array.from(new Set((req.body.names as unknown[]).map((x) => String(x).trim()).filter(Boolean)))
    : [];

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
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  if (!label) {
    res.status(400).json({ error: '标签名不能为空' });
    return;
  }

  const created = runTx((db) => {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM mood_tags WHERE user_id = ?;')
      .get(user.id) as { m: number };
    const tag: MoodTagItem = {
      id: req.body?.id || makeId('mood-custom'),
      label,
      hint:
        (typeof req.body?.hint === 'string' && req.body.hint.trim()) ||
        `按「${label}」此刻状态，为你挑选合拍的家常治愈菜`,
      keywords: Array.isArray(req.body?.keywords) ? req.body.keywords : [label],
      moodKey: req.body?.moodKey,
      isCustom: true,
    };
    db.prepare(
      `INSERT OR REPLACE INTO mood_tags (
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
  runTx((db) => {
    db.prepare('DELETE FROM mood_tags WHERE user_id = ? AND id = ?;').run(user.id, id);
  });
  res.json({ ok: true, id });
});

appRouter.post('/filter-tags', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  if (!label) {
    res.status(400).json({ error: '标签名不能为空' });
    return;
  }

  const created = runTx((db) => {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM home_filter_tags WHERE user_id = ?;')
      .get(user.id) as { m: number };
    const tag: HomeFilterTag = {
      id: req.body?.id || makeId('hf-custom'),
      label,
      group: req.body?.group ?? 'custom',
      keywords: Array.isArray(req.body?.keywords) ? req.body.keywords : [label],
      routeTarget: req.body?.routeTarget,
      isCustom: true,
    };
    db.prepare(
      `INSERT OR REPLACE INTO home_filter_tags (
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
  runTx((db) => {
    db.prepare('DELETE FROM home_filter_tags WHERE user_id = ? AND id = ?;').run(user.id, id);
  });
  res.json({ ok: true, id });
});

// ============================================================
// Meal Plans
// ============================================================
appRouter.put('/meal-plans', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const activeMealPlans = (req.body?.activeMealPlans ?? {}) as Record<
    FitnessGoalType,
    DailyMealPlan
  >;
  const savedMealPlanRecords = (req.body?.savedMealPlanRecords ?? {}) as Record<
    string,
    DailyMealPlan
  >;

  runTx((db) => {
    db.prepare('DELETE FROM meal_plans WHERE user_id = ?;').run(user.id);
    const activeIds = new Set(Object.values(activeMealPlans).map((p) => p.id));
    const savedIds = new Set(Object.keys(savedMealPlanRecords));
    const merged = new Map<string, DailyMealPlan>();
    for (const p of Object.values(savedMealPlanRecords)) {
      if (p?.id) merged.set(p.id, p);
    }
    for (const p of Object.values(activeMealPlans)) {
      if (p?.id) merged.set(p.id, p);
    }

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
        plan.title,
        JSON.stringify(plan.meals),
        plan.totalCalories,
        plan.createdAt,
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
  const body = (req.body ?? {}) as Partial<CheckInRecord>;
  if (!body.recipeId || !body.recipeName) {
    res.status(400).json({ error: '缺少食谱信息' });
    return;
  }

  const mood = normalizeCheckInMood({
    moodId: body.moodId,
    moodLabel: body.moodLabel,
    moodEmoji: body.moodEmoji,
  });

  const checkIn: CheckInRecord = {
    id: body.id || makeId('chk'),
    recipeId: body.recipeId,
    recipeName: body.recipeName,
    art: (body.art ?? 'tomato-egg') as FoodArtKind,
    imageUrl: body.imageUrl,
    note: body.note ?? '',
    moodEmoji: mood.moodEmoji,
    moodId: mood.moodId,
    moodLabel: mood.moodLabel,
    createdAt: body.createdAt || '刚刚',
  };

  runTx((db) => {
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
  });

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
  const extraPlan = req.body?.extraPlan as DailyMealPlan | undefined;

  if (!category || !targetId) {
    res.status(400).json({ error: '缺少 category 或 targetId' });
    return;
  }
  if (!VALID_FAVORITE_CATEGORIES.has(category)) {
    res.status(400).json({ error: '不支持的收藏/点赞分类' });
    return;
  }

  if (category === 'seasonal') {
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

  const result = runTx((db) => {
    const exists = db
      .prepare(
        'SELECT 1 AS ok FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ? AND target_id = ? LIMIT 1;'
      )
      .get(user.id, kind, category, targetId);

    const active = !exists;
    if (exists) {
      db.prepare(
        'DELETE FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ? AND target_id = ?;'
      ).run(user.id, kind, category, targetId);

      if (category === 'mealPlans') {
        const otherKind = kind === 'favorite' ? 'like' : 'favorite';
        const stillMarked = db
          .prepare(
            'SELECT 1 AS ok FROM favorites_likes WHERE user_id = ? AND kind = ? AND category = ? AND target_id = ? LIMIT 1;'
          )
          .get(user.id, otherKind, category, targetId);
        if (!stillMarked) {
          db.prepare(
            'UPDATE meal_plans SET is_saved = 0, updated_at = ? WHERE user_id = ? AND plan_id = ?;'
          ).run(new Date().toISOString(), user.id, targetId);
        }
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

      if (category === 'mealPlans' && extraPlan?.id) {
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
          extraPlan.title,
          JSON.stringify(extraPlan.meals),
          extraPlan.totalCalories,
          extraPlan.createdAt,
          existingPlan ? Number(existingPlan.is_active ?? 0) : 0,
          new Date().toISOString()
        );
      } else if (category === 'mealPlans') {
        db.prepare(
          'UPDATE meal_plans SET is_saved = 1, updated_at = ? WHERE user_id = ? AND plan_id = ?;'
        ).run(new Date().toISOString(), user.id, targetId);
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
      active,
      kind,
      category: category as FavoriteCategory,
      targetId,
      favorites,
      likes,
      ...(likesCount !== undefined ? { likesCount } : {}),
    };
  });

  res.json(result);
});

// ============================================================
// Challenges
// ============================================================
appRouter.post('/challenges', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body ?? {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    res.status(400).json({ error: '挑战标题不能为空' });
    return;
  }

  const challenge = runTx((db) => {
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM challenges;')
      .get() as { m: number };
    const created: Challenge = {
      id: body.id || makeId('ch'),
      title,
      subtitle: (typeof body.subtitle === 'string' && body.subtitle.trim()) || `由 ${profile.nickname} 发起`,
      description: typeof body.description === 'string' ? body.description.trim() : '',
      rules: typeof body.rules === 'string' ? body.rules.trim() : '',
      isOfficial: false,
      author: profile.nickname,
      participants: 1,
      likes: 1,
      prizes:
        Array.isArray(body.prizes) && body.prizes.length > 0
          ? body.prizes
          : ['一等奖：掌饭荣誉小厨称号'],
      joined: true,
      art: (body.art ?? 'tomato-egg') as FoodArtKind,
      tag: '我发起的',
      endDate: '30天后截止',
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

    return created;
  });

  res.status(201).json({ challenge });
});

appRouter.post('/challenges/:id/join', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const challenge = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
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
      prizes: JSON.parse(String(row.prizes_json || '[]')) as string[],
      joined: nextJoined,
      art: String(row.art) as FoodArtKind,
      tag: String(row.tag),
      endDate: String(row.end_date),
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
appRouter.post('/creatives', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body ?? {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    res.status(400).json({ error: '作品标题不能为空' });
    return;
  }

  const creative = runTx((db) => {
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM creatives;')
      .get() as { m: number };
    const parsedIngredients = parseNaturalList(body.ingredients, 'ingredients');
    const parsedSteps = parseNaturalList(body.steps, 'steps');
    const videoUrl =
      typeof body.videoUrl === 'string' && body.videoUrl.trim() ? body.videoUrl.trim() : undefined;

    const created: CreativeItem = {
      id: body.id || makeId('cr'),
      category: body.category ?? 'dish',
      subCategory: body.subCategory,
      title,
      author: profile.nickname,
      authorAvatar: profile.avatarEmoji,
      summary: typeof body.summary === 'string' ? body.summary : '',
      ingredients: parsedIngredients,
      steps: parsedSteps,
      art: (body.art ?? 'tomato-egg') as FoodArtKind,
      isPaid: Boolean(body.isPaid),
      price: body.price !== undefined ? Number(body.price) : undefined,
      unlocked: true,
      likes: 1,
      learners: 1,
      tags: Array.isArray(body.tags) ? body.tags : [],
      recipeId: body.recipeId,
      ...(videoUrl ? { videoUrl } : {}),
    };

    db.prepare(
      `INSERT INTO creatives (
        id, created_by_user_id, category, sub_category, title, author, author_avatar, summary,
        ingredients_json, steps_json, art, is_paid, price,
        likes, learners, tags_json, recipe_id, video_url, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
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
      created.videoUrl ?? null,
      Number(minRow?.m ?? 0) - 1
    );

    db.prepare(
      'INSERT OR REPLACE INTO creative_unlocks (user_id, creative_id, unlocked_at) VALUES (?, ?, ?);'
    ).run(user.id, created.id, new Date().toISOString());

    return created;
  });

  res.status(201).json({ creative });
});

appRouter.post('/creatives/:id/unlock', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);

  const creative = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM creatives WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const already = db
      .prepare('SELECT 1 FROM creative_unlocks WHERE user_id = ? AND creative_id = ? LIMIT 1;')
      .get(user.id, id);

    let learners = Number(row.learners ?? 0);
    if (!already) {
      db.prepare(
        'INSERT INTO creative_unlocks (user_id, creative_id, unlocked_at) VALUES (?, ?, ?);'
      ).run(user.id, id, new Date().toISOString());
      learners += 1;
      db.prepare('UPDATE creatives SET learners = ? WHERE id = ?;').run(learners, id);
    }

    return {
      id: String(row.id),
      category: String(row.category) as CreativeItem['category'],
      subCategory: row.sub_category ? String(row.sub_category) : undefined,
      title: String(row.title),
      author: String(row.author),
      authorAvatar: String(row.author_avatar),
      summary: String(row.summary),
      ingredients: JSON.parse(String(row.ingredients_json || '[]')) as string[],
      steps: JSON.parse(String(row.steps_json || '[]')) as string[],
      art: String(row.art) as FoodArtKind,
      isPaid: Number(row.is_paid ?? 0) === 1,
      price: row.price !== null && row.price !== undefined ? Number(row.price) : undefined,
      unlocked: true,
      likes: Number(row.likes ?? 0),
      learners,
      tags: JSON.parse(String(row.tags_json || '[]')) as string[],
      recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
      videoUrl: row.video_url ? String(row.video_url) : undefined,
    } satisfies CreativeItem;
  });

  if (!creative) {
    res.status(404).json({ error: '创意配方不存在' });
    return;
  }
  res.json({ creative });
});

// ============================================================
// Seasonal Dishes & Restaurants
// ============================================================
appRouter.post('/seasonal-dishes', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    res.status(400).json({ error: '菜品名称不能为空' });
    return;
  }

  const dish = runTx((db) => {
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM seasonal_dishes;')
      .get() as { m: number };
    const created: SeasonalDish = {
      id: body.id || makeId('sd'),
      city: typeof body.city === 'string' && body.city.trim() ? body.city.trim() : profile.city,
      season: typeof body.season === 'string' ? body.season : '秋日赏味',
      seasonKey: body.seasonKey,
      name,
      description: typeof body.description === 'string' ? body.description : '',
      isOfficial: false,
      author: profile.nickname,
      art: (body.art ?? 'chestnut-chicken') as FoodArtKind,
      imageUrl: body.imageUrl,
      recipeId: body.recipeId,
      tags: Array.isArray(body.tags) ? body.tags : [],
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

    return created;
  });

  res.status(201).json({ dish });
});

appRouter.post('/seasonal-dishes/:id/comments', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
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
    const comments = JSON.parse(String(row.comments_json || '[]')) as SeasonalComment[];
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
      tags: JSON.parse(String(row.tags_json || '[]')) as string[],
      likes: Number(row.likes ?? 0),
      comments: nextComments,
    };
    return { dish, comment };
  });

  if (!result) {
    res.status(404).json({ error: '未找到该时令风味' });
    return;
  }
  res.status(201).json(result);
});

appRouter.post('/restaurants', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || !body.dishId) {
    res.status(400).json({ error: '缺少店铺名称或关联菜品' });
    return;
  }

  const restaurant = runTx((db) => {
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM restaurants;')
      .get() as { m: number };
    const created: RestaurantSpot = {
      id: body.id || makeId('rest'),
      dishId: String(body.dishId),
      name,
      distance: typeof body.distance === 'string' ? body.distance : '1.0 km',
      rating: Number(body.rating ?? 4.8),
      pricePerPerson: Number(body.pricePerPerson ?? 45),
      address: typeof body.address === 'string' ? body.address : '',
      highlight: typeof body.highlight === 'string' ? body.highlight : '',
      recommendedBy: body.recommendedBy || profile.nickname,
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
    return created;
  });

  res.status(201).json({ restaurant });
});

// ============================================================
// Community Posts
// ============================================================
appRouter.post('/posts', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const body = req.body ?? {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!title || !content) {
    res.status(400).json({ error: '标题和正文不能为空' });
    return;
  }

  const post = runTx((db) => {
    const profile = readUserProfile(db, user.id);
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM community_posts;')
      .get() as { m: number };
    const created: CommunityPost = {
      id: body.id || makeId('post'),
      author: profile.nickname,
      authorId: user.id,
      authorAvatar: profile.avatarEmoji,
      isFollowed: true,
      city: profile.city,
      title,
      content,
      art: (body.art ?? 'tomato-egg') as FoodArtKind,
      imageUrl: body.imageUrl,
      tags: Array.isArray(body.tags) && body.tags.length > 0 ? body.tags : ['#掌饭打卡'],
      recipeId: body.recipeId,
      challengeId: body.challengeId,
      likes: 1,
      comments: [],
      createdAt: '刚刚',
      encouragementBadge: body.challengeId ? '大赛参赛作品 🏆' : '新鲜出炉 ✨',
      isMine: true,
    };

    db.prepare(
      `INSERT INTO community_posts (
        id, author, author_id, author_avatar, is_followed, city, title, content,
        art, image_url, tags_json, recipe_id, challenge_id, likes, comments_json,
        created_at, encouragement_badge, sort_order
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?);`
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
      Number(minRow?.m ?? 0) - 1
    );

    if (created.challengeId) {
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

    return created;
  });

  res.status(201).json({ post });
});

appRouter.post('/posts/:id/comments', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content) {
    res.status(400).json({ error: '评论内容不能为空' });
    return;
  }

  const result = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const profile = readUserProfile(db, user.id);
    const comments = JSON.parse(String(row.comments_json || '[]')) as PostComment[];
    const comment: PostComment = {
      id: makeId('cmt'),
      author: profile.nickname,
      avatar: profile.avatarEmoji,
      content,
      createdAt: '刚刚',
    };
    const nextComments = [...comments, comment];
    db.prepare('UPDATE community_posts SET comments_json = ? WHERE id = ?;').run(
      JSON.stringify(nextComments),
      id
    );

    const post: CommunityPost = {
      id: String(row.id),
      author: String(row.author),
      authorId: String(row.author_id),
      authorAvatar: String(row.author_avatar),
      isFollowed: Number(row.is_followed ?? 0) === 1,
      city: String(row.city),
      title: String(row.title),
      content: String(row.content),
      art: String(row.art) as FoodArtKind,
      imageUrl: row.image_url ? String(row.image_url) : undefined,
      tags: JSON.parse(String(row.tags_json || '[]')) as string[],
      recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
      challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
      likes: Number(row.likes ?? 0),
      comments: nextComments,
      createdAt: String(row.created_at),
      encouragementBadge: row.encouragement_badge ? String(row.encouragement_badge) : undefined,
      isMine: String(row.author_id) === user.id,
    };

    return { post, comment };
  });

  if (!result) {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  res.status(201).json(result);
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
  const data = runTx((db) => {
    seedStarterDirectMessages(db, user.id);
    return readUserDirectMessages(db, user.id);
  });
  res.json(data);
};

const handleSendDirectMessage = (req: AuthenticatedRequest, res: import('express').Response) => {
  const user = getUserOrThrow(req);
  const peerName = typeof req.body?.peerName === 'string' ? req.body.peerName.trim() : '';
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
  const hasBodyCart = req.body?.cart !== undefined;

  const outcome = runTx((db) => {
    const dbCartRows = db
      .prepare('SELECT item_json, quantity FROM cart_items WHERE user_id = ? ORDER BY sort_order ASC;')
      .all(user.id) as Array<{ item_json: string; quantity: number }>;

    const rawItems: unknown =
      dbCartRows.length > 0
        ? dbCartRows.map((r) => ({
            item: JSON.parse(r.item_json) as CartItem['item'],
            quantity: Number(r.quantity),
          }))
        : hasBodyCart
          ? req.body.cart
          : [];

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
  const body = (req.body ?? {}) as Partial<DraftItem>;
  const draft: DraftItem = {
    id: body.id || makeId('dr'),
    title: body.title ?? '',
    content: body.content ?? '',
    tags: Array.isArray(body.tags) ? body.tags : [],
    art: (body.art ?? 'tomato-egg') as FoodArtKind,
    imageUrl: body.imageUrl,
    challengeId: body.challengeId,
    savedAt: body.savedAt || '刚刚',
  };

  runTx((db) => {
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM drafts WHERE user_id = ?;')
      .get(user.id) as { m: number };
    db.prepare(
      `INSERT OR REPLACE INTO drafts (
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
  });

  res.status(201).json({ draft });
});

appRouter.delete('/drafts/:id', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const id = String(req.params.id);
  runTx((db) => {
    db.prepare('DELETE FROM drafts WHERE user_id = ? AND id = ?;').run(user.id, id);
  });
  res.json({ ok: true, id });
});

// ============================================================
// AI Assistant Chat
// ============================================================
appRouter.post('/assistant/chat', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = getUserOrThrow(req);
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const imageLabel =
      typeof req.body?.imageLabel === 'string' && req.body.imageLabel.trim()
        ? req.body.imageLabel.trim()
        : undefined;

    if (!message) {
      res.status(400).json({ error: '消息内容不能为空' });
      return;
    }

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

appRouter.get('/system/db-export', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const bytes = getSanitizedDatabaseFileBytes(user.id);
  res.setHeader('Content-Type', 'application/x-sqlite3');
  res.setHeader('Content-Disposition', 'attachment; filename="zhangfan-kitchen.sqlite"');
  res.setHeader('Content-Length', String(bytes.byteLength));
  res.send(bytes);
});

appRouter.post('/system/db-reset', (req: AuthenticatedRequest, res) => {
  const user = getUserOrThrow(req);
  const state = runTx((db) => {
    resetUserPersonalData(db, user.id, user.username);
    return hydrateUserState(db, user.id);
  });
  res.json({ state });
});
