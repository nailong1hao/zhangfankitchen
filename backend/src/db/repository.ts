import crypto from 'node:crypto';
import {
  getDatabaseEngineLabel,
  getDatabaseFileSize,
  getLastSyncedAt,
  type SQLInputValue,
  type SqlDb,
} from './database.js';
import type {
  AudienceTag,
  CartItem,
  Challenge,
  ChallengeStatus,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CookMethod,
  CreativeCategory,
  CreativeItem,
  DailyMealPlan,
  Difficulty,
  DietGoal,
  DirectMessage,
  DirectMessageThread,
  DraftItem,
  FavoriteBucket,
  FavoriteCategory,
  FitnessGoalType,
  FlavorTag,
  FoodArtKind,
  FridgeItem,
  FriendItem,
  HomeFilterGroup,
  HomeFilterRouteTarget,
  HomeFilterTag,
  HydratedAppState,
  Ingredient,
  IngredientCategory,
  MealOption,
  MealSlot,
  ModerationRiskLevel,
  ModerationSource,
  ModerationStatus,
  MoodTagItem,
  MoodType,
  NotificationItem,
  OrderItem,
  PostComment,
  PrivacyNotifyPrefs,
  Recipe,
  RecipeIngredient,
  RecipeStep,
  RecipeVideoItem,
  RecipeVideoKind,
  RestaurantSpot,
  SaltLevel,
  SeasonalComment,
  SeasonalDish,
  SeasonType,
  ShowcaseItem,
  SpiceLevel,
  ThemeId,
  UiStyleId,
  UserProfile,
} from '../types.js';
import { formatChinaDateTime } from '../utils/timeFormat.js';
import { buildInitialMealPlans, getSeedCatalog } from './seed.js';

export const VALID_THEME_IDS = new Set<ThemeId>(['chef-sage']);

export const VALID_UI_STYLE_IDS = new Set<UiStyleId>(['chef']);

const CHECKIN_MOOD_PRESETS: Record<string, { id: string; label: string; emoji: string }> = {
  happy: { id: 'happy', label: '开心', emoji: '😄' },
  calm: { id: 'calm', label: '平静', emoji: '😌' },
  tired: { id: 'tired', label: '疲惫', emoji: '😮‍💨' },
  sad: { id: 'sad', label: '低落', emoji: '🥺' },
  down: { id: 'sad', label: '低落', emoji: '🥺' },
  anxious: { id: 'anxious', label: '烦躁', emoji: '😤' },
  irritable: { id: 'anxious', label: '烦躁', emoji: '😤' },
  excited: { id: 'excited', label: '超满足', emoji: '🎉' },
};

const EMOJI_TO_MOOD_ID: Record<string, string> = {
  '😄': 'happy',
  '😊': 'happy',
  '🥳': 'happy',
  '😌': 'calm',
  '🙂': 'calm',
  '😮‍💨': 'tired',
  '😴': 'tired',
  '🥺': 'sad',
  '😢': 'sad',
  '😤': 'anxious',
  '😫': 'anxious',
  '🎉': 'excited',
  '✨': 'happy',
};

export function normalizeCheckInMood(input: {
  moodId?: unknown;
  moodLabel?: unknown;
  moodEmoji?: unknown;
}): { moodId: string; moodLabel: string; moodEmoji: string } {
  const rawId = typeof input.moodId === 'string' ? input.moodId.trim().toLowerCase() : '';
  const rawLabel = typeof input.moodLabel === 'string' ? input.moodLabel.trim() : '';
  const rawEmoji = typeof input.moodEmoji === 'string' ? input.moodEmoji.trim() : '';

  if (rawId && CHECKIN_MOOD_PRESETS[rawId]) {
    const preset = CHECKIN_MOOD_PRESETS[rawId];
    return {
      moodId: rawId === 'down' ? 'sad' : rawId === 'irritable' ? 'anxious' : rawId,
      moodLabel: rawLabel || preset.label,
      moodEmoji: rawEmoji || preset.emoji,
    };
  }

  if (rawEmoji && EMOJI_TO_MOOD_ID[rawEmoji]) {
    const inferredId = EMOJI_TO_MOOD_ID[rawEmoji];
    const preset = CHECKIN_MOOD_PRESETS[inferredId] ?? CHECKIN_MOOD_PRESETS.happy;
    return {
      moodId: rawId || preset.id,
      moodLabel: rawLabel || preset.label,
      moodEmoji: rawEmoji,
    };
  }

  if (rawLabel) {
    const byLabel = Object.values(CHECKIN_MOOD_PRESETS).find((p) => p.label === rawLabel);
    if (byLabel) {
      return {
        moodId: rawId || byLabel.id,
        moodLabel: rawLabel,
        moodEmoji: rawEmoji || byLabel.emoji,
      };
    }
  }

  return {
    moodId: rawId || 'happy',
    moodLabel: rawLabel || '开心',
    moodEmoji: rawEmoji || '😄',
  };
}

type Row = Record<string, unknown>;

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function inferIngredientMeta(name: string): {
  category: IngredientCategory;
  emoji: string;
  defaultShelfDays: number;
} {
  const n = name.trim();
  if (/鱼|虾|蟹|贝|蛤|鱿|鳗|三文鱼|鳕|海带|紫菜/.test(n)) {
    return { category: '水产', emoji: '🐟', defaultShelfDays: 2 };
  }
  if (/鸡|牛|猪|羊|肉|排骨|蛋|培根|火腿|香肠|鸭|鹅/.test(n)) {
    return { category: '肉蛋', emoji: /蛋/.test(n) ? '🥚' : '🥩', defaultShelfDays: /蛋/.test(n) ? 14 : 3 };
  }
  if (/米|面|粉|麦|吐司|面包|馒头|饺|年糕|薯|玉米|燕麦|藜麦|豆/.test(n)) {
    return { category: '主食', emoji: '🍚', defaultShelfDays: 30 };
  }
  if (/西瓜|哈密瓜|无花果|牛油果|苹果|雪梨|梨|香蕉|草莓|蓝莓|柠檬|芒果|红柚|蜜柚|柚|橙|青提|葡萄|猕猴桃|水蜜桃|桃|百香果|樱桃|车厘子|凤梨|菠萝|火龙果|山楂|荔枝|龙眼|榴莲|石榴|橘|桔|柑|桑葚|树莓/.test(n)) {
    const emoji = /梨/.test(n)
      ? '🍐'
      : /蕉/.test(n)
        ? '🍌'
        : /草莓/.test(n)
          ? '🍓'
          : /蓝莓|无花果/.test(n)
            ? '🫐'
            : /柠/.test(n)
              ? '🍋'
              : /芒/.test(n)
                ? '🥭'
                : /牛油果/.test(n)
                  ? '🥑'
                  : /桃/.test(n)
                    ? '🍑'
                    : /橙|柚|橘/.test(n)
                      ? '🍊'
                      : '🍎';
    return { category: '水果', emoji, defaultShelfDays: 5 };
  }
  if (/盐|糖|酱|醋|油|椒|蒜|姜|葱|料酒|淀粉|蚝油|生抽|老抽|芝士|奶酪|黄油|蜂蜜|桂花/.test(n)) {
    return { category: '调料', emoji: '🧂', defaultShelfDays: 180 };
  }
  return { category: '鲜蔬', emoji: '🥬', defaultShelfDays: 5 };
}

export const DEFAULT_PRIVACY_PREFS: PrivacyNotifyPrefs = {
  dmAlerts: true,
  expiryAlerts: true,
  publicNewPosts: true,
  allowDmFromAll: true,
};

export function normalizePrivacyPrefs(raw: unknown): PrivacyNotifyPrefs {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    dmAlerts: obj.dmAlerts !== false,
    expiryAlerts: obj.expiryAlerts !== false,
    publicNewPosts: obj.publicNewPosts !== false,
    allowDmFromAll: obj.allowDmFromAll !== false,
  };
}

export function readUserProfile(db: SqlDb, userId: string): UserProfile {
  const catalog = getSeedCatalog();
  const base = catalog.DEFAULT_USER_PROFILE;
  const row = db
    .prepare('SELECT * FROM user_profiles WHERE user_id = ? LIMIT 1;')
    .get(userId) as Row | undefined;

  if (!row) {
    return {
      ...base,
      id: `ZF-${userId.slice(-6).toUpperCase()}`,
      privacyPrefs: { ...DEFAULT_PRIVACY_PREFS },
    };
  }

  return {
    onboarded: Number(row.onboarded ?? 0) === 1,
    id: String(row.profile_id ?? base.id),
    nickname: String(row.nickname ?? base.nickname),
    avatarEmoji: String(row.avatar_emoji ?? base.avatarEmoji),
    bio: String(row.bio ?? base.bio),
    persona: String(row.persona ?? base.persona) as UserProfile['persona'],
    spiceLevel: String(row.spice_level ?? base.spiceLevel) as SpiceLevel,
    saltLevel: String(row.salt_level ?? base.saltLevel) as SaltLevel,
    dietGoal: String(row.diet_goal ?? base.dietGoal) as DietGoal,
    dislikes: safeJsonParse<string[]>(row.dislikes_json, base.dislikes),
    defaultServings: Number(row.default_servings ?? base.defaultServings),
    city: String(row.city ?? base.city),
    followingCount: Number(row.following_count ?? 0),
    followersCount: Number(row.followers_count ?? 0),
    friendsCount: Number(row.friends_count ?? 0),
    friends: safeJsonParse<FriendItem[]>(row.friends_json, base.friends),
    showcaseItems: safeJsonParse<ShowcaseItem[]>(row.showcase_items_json, base.showcaseItems),
    privacyPrefs: normalizePrivacyPrefs(safeJsonParse<unknown>(row.privacy_prefs_json, {})),
  };
}

export function readUserThemePrefs(): { themeId: ThemeId; uiStyleId: UiStyleId } {
  // 统一归一化为单一奶油鼠尾草主题，无需额外数据库查询
  return {
    themeId: 'chef-sage',
    uiStyleId: 'chef',
  };
}

export function readUserFollowedAuthorIds(db: SqlDb, userId: string): Set<string> {
  const rows = db
    .prepare('SELECT target_author_id FROM user_follows WHERE user_id = ?;')
    .all(userId) as Row[];
  return new Set(rows.map((r) => String(r.target_author_id)));
}

export function writeUserProfile(
  db: SqlDb,
  userId: string,
  profile: UserProfile,
  themePrefs?: { themeId?: ThemeId; uiStyleId?: UiStyleId }
): void {
  const existing = db
    .prepare(
      'SELECT api_base_url, api_key, api_model, theme_id, ui_style_id, privacy_prefs_json FROM user_profiles WHERE user_id = ? LIMIT 1;'
    )
    .get(userId) as Row | undefined;

  const apiBaseUrl = existing?.api_base_url ? String(existing.api_base_url) : '';
  const apiKey = existing?.api_key ? String(existing.api_key) : '';
  const apiModel = existing?.api_model ? String(existing.api_model) : '';
  const themeId =
    themePrefs?.themeId !== undefined
      ? themePrefs.themeId
      : existing?.theme_id
        ? String(existing.theme_id)
        : '';
  const uiStyleId =
    themePrefs?.uiStyleId !== undefined
      ? themePrefs.uiStyleId
      : existing?.ui_style_id
        ? String(existing.ui_style_id)
        : '';
  const privacyPrefs = profile.privacyPrefs
    ? normalizePrivacyPrefs(profile.privacyPrefs)
    : normalizePrivacyPrefs(safeJsonParse<unknown>(existing?.privacy_prefs_json, {}));

  db.prepare(
    `INSERT OR REPLACE INTO user_profiles (
      user_id, profile_id, onboarded, nickname, avatar_emoji, bio, persona,
      spice_level, salt_level, diet_goal, dislikes_json, default_servings,
      city, following_count, followers_count, friends_count,
      friends_json, showcase_items_json, api_base_url, api_key, api_model,
      theme_id, ui_style_id, privacy_prefs_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  ).run(
    userId,
    profile.id,
    profile.onboarded ? 1 : 0,
    profile.nickname,
    profile.avatarEmoji,
    profile.bio,
    profile.persona,
    profile.spiceLevel,
    profile.saltLevel,
    profile.dietGoal,
    JSON.stringify(profile.dislikes ?? []),
    profile.defaultServings,
    profile.city,
    profile.followingCount,
    profile.followersCount,
    profile.friendsCount,
    JSON.stringify(profile.friends ?? []),
    JSON.stringify(profile.showcaseItems ?? []),
    apiBaseUrl,
    apiKey,
    apiModel,
    themeId,
    uiStyleId,
    JSON.stringify(privacyPrefs),
    new Date().toISOString()
  );
}

export function readUserFridgeItems(db: SqlDb, userId: string): FridgeItem[] {
  const rows = db
    .prepare('SELECT * FROM fridge_items WHERE user_id = ? ORDER BY sort_order ASC;')
    .all(userId) as Row[];

  return rows.map((row) => ({
    id: String(row.id),
    ingredientId: row.ingredient_id ? String(row.ingredient_id) : undefined,
    name: String(row.name),
    category: String(row.category) as IngredientCategory,
    emoji: String(row.emoji),
    quantity: row.quantity ? String(row.quantity) : undefined,
    remainingDays: Number(row.remaining_days ?? 3),
    inputType: String(row.input_type ?? 'fresh') === 'seasoning' ? 'seasoning' : 'fresh',
    productionDate: row.production_date ? String(row.production_date) : undefined,
    shelfLifeDays:
      row.shelf_life_days !== null && row.shelf_life_days !== undefined
        ? Number(row.shelf_life_days)
        : undefined,
    addedAt: String(row.added_at ?? '刚刚'),
  }));
}

export function readAllRecipes(db: SqlDb): Recipe[] {
  const recipeRows = db.prepare('SELECT * FROM recipes ORDER BY sort_order ASC;').all() as Row[];
  const ingRows = db
    .prepare('SELECT * FROM recipe_ingredients ORDER BY recipe_id ASC, sort_order ASC;')
    .all() as Row[];
  const stepRows = db
    .prepare('SELECT * FROM recipe_steps ORDER BY recipe_id ASC, step_number ASC;')
    .all() as Row[];

  const ingMap = new Map<string, RecipeIngredient[]>();
  for (const r of ingRows) {
    const rid = String(r.recipe_id);
    const list = ingMap.get(rid) ?? [];
    list.push({
      name: String(r.name),
      baseAmount: Number(r.base_amount ?? 0),
      unit: String(r.unit ?? 'g'),
      friendlyUnit: String(r.friendly_unit ?? '份'),
      friendlyPerBase: Number(r.friendly_per_base ?? 1),
      isSeasoning: Number(r.is_seasoning ?? 0) === 1,
      note: r.note ? String(r.note) : undefined,
      spoonCount:
        r.spoon_count !== null && r.spoon_count !== undefined ? Number(r.spoon_count) : undefined,
      spoonType:
        r.spoon_type === 'tsp' || r.spoon_type === 'tbsp'
          ? (r.spoon_type as 'tsp' | 'tbsp')
          : undefined,
      gramHint: r.gram_hint ? String(r.gram_hint) : undefined,
    });
    ingMap.set(rid, list);
  }

  const stepMap = new Map<string, RecipeStep[]>();
  for (const s of stepRows) {
    const rid = String(s.recipe_id);
    const list = stepMap.get(rid) ?? [];
    list.push({
      stepNumber: Number(s.step_number ?? 1),
      title: String(s.title),
      detail: String(s.detail),
      brief: String(s.brief),
      durationSec:
        s.duration_sec !== null && s.duration_sec !== undefined ? Number(s.duration_sec) : undefined,
      warning: s.warning ? String(s.warning) : undefined,
      tip: s.tip ? String(s.tip) : undefined,
    });
    stepMap.set(rid, list);
  }

  return recipeRows.map((row) => {
    const rid = String(row.id);
    return {
      id: rid,
      name: String(row.name),
      subtitle: String(row.subtitle),
      art: String(row.art) as FoodArtKind,
      calories: Number(row.calories ?? 0),
      protein: Number(row.protein ?? 0),
      carbs: Number(row.carbs ?? 0),
      fat: Number(row.fat ?? 0),
      cookTime: Number(row.cook_time ?? 10),
      difficulty: String(row.difficulty ?? '简单') as Difficulty,
      cookMethod: String(row.cook_method ?? '炒锅') as CookMethod,
      audience: safeJsonParse<AudienceTag[]>(row.audience_json, []),
      flavors: safeJsonParse<FlavorTag[]>(row.flavors_json, []),
      spiceLevel: String(row.spice_level ?? '不辣') as SpiceLevel,
      moods: safeJsonParse<MoodType[]>(row.moods_json, []),
      baseServings: Number(row.base_servings ?? 2),
      tags: safeJsonParse<string[]>(row.tags_json, []),
      ingredients: ingMap.get(rid) ?? [],
      steps: stepMap.get(rid) ?? [],
      likes: Number(row.likes ?? 0),
      cookedCount: Number(row.cooked_count ?? 0),
      isSeasonal: Number(row.is_seasonal ?? 0) === 1,
      city: row.city ? String(row.city) : undefined,
      chefTip: String(row.chef_tip ?? ''),
    };
  });
}

export function readFavoritesAndLikes(
  db: SqlDb,
  userId: string
): { favorites: FavoriteBucket; likes: FavoriteBucket } {
  const rows = db
    .prepare(
      'SELECT kind, category, target_id FROM favorites_likes WHERE user_id = ? ORDER BY sort_order ASC;'
    )
    .all(userId) as Row[];

  const favorites: FavoriteBucket = { notes: [], recipes: [], challenges: [], mealPlans: [] };
  const likes: FavoriteBucket = { notes: [], recipes: [], challenges: [], mealPlans: [] };

  for (const row of rows) {
    const kind = String(row.kind);
    const cat = String(row.category) as FavoriteCategory;
    const tid = String(row.target_id);
    if (kind === 'favorite' && Array.isArray(favorites[cat])) {
      favorites[cat].push(tid);
    } else if (kind === 'like' && Array.isArray(likes[cat])) {
      likes[cat].push(tid);
    }
  }
  return { favorites, likes };
}

export function readLikedSeasonalIds(db: SqlDb, userId: string): string[] {
  const rows = db
    .prepare(
      "SELECT target_id FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'seasonal' ORDER BY sort_order ASC;"
    )
    .all(userId) as Row[];
  return rows.map((r) => String(r.target_id));
}

export function readLikedCreativeIds(db: SqlDb, userId: string): string[] {
  const rows = db
    .prepare(
      "SELECT target_id FROM favorites_likes WHERE user_id = ? AND kind = 'like' AND category = 'creatives' ORDER BY sort_order ASC;"
    )
    .all(userId) as Row[];
  return rows.map((r) => String(r.target_id));
}

export function readUserChatMessages(db: SqlDb, userId: string): ChatMessage[] {
  const rows = db
    .prepare('SELECT * FROM chat_messages WHERE user_id = ? ORDER BY sort_order ASC;')
    .all(userId) as Row[];
  return rows.map((row) => ({
    id: String(row.id),
    role: String(row.role) === 'user' ? 'user' : 'assistant',
    content: String(row.content),
    timestamp: String(row.timestamp),
    recommendedRecipeIds: row.recommended_recipe_ids_json
      ? safeJsonParse<string[]>(row.recommended_recipe_ids_json, [])
      : undefined,
    imageLabel: row.image_label ? String(row.image_label) : undefined,
  }));
}

export function readUserDirectMessages(
  db: SqlDb,
  userId: string
): {
  threads: DirectMessageThread[];
  messages: DirectMessage[];
  totalUnread: number;
} {
  const rows = db
    .prepare('SELECT * FROM direct_messages WHERE user_id = ? ORDER BY sort_order ASC;')
    .all(userId) as Row[];

  const threadMap = new Map<string, DirectMessageThread & { _lastOrder: number }>();
  const allMessages: DirectMessage[] = [];

  for (const row of rows) {
    const peerName = String(row.peer_name);
    const peerAvatar = String(row.peer_avatar ?? '🧑‍🍳');
    const peerColor = String(row.peer_color ?? '#E8EFE3');
    const sender: 'me' | 'peer' = String(row.sender) === 'me' ? 'me' : 'peer';
    const read = Number(row.read ?? 0) === 1;
    const msg: DirectMessage = {
      id: String(row.id),
      peerName,
      peerAvatar,
      sender,
      content: String(row.content),
      createdAt: String(row.created_at),
      read,
    };
    allMessages.push(msg);

    const order = Number(row.sort_order ?? 0);
    let thread = threadMap.get(peerName);
    if (!thread) {
      thread = {
        peerName,
        peerAvatar,
        peerColor,
        lastMessage: msg.content,
        lastTime: msg.createdAt,
        unreadCount: 0,
        messages: [],
        _lastOrder: order,
      };
      threadMap.set(peerName, thread);
    }
    thread.messages.push(msg);
    thread.lastMessage = msg.content;
    thread.lastTime = msg.createdAt;
    if (order >= thread._lastOrder) {
      thread._lastOrder = order;
    }
    if (sender === 'peer' && !read) {
      thread.unreadCount += 1;
    }
  }

  const threads = Array.from(threadMap.values())
    .sort((a, b) => b._lastOrder - a._lastOrder)
    .map(({ _lastOrder: _ignored, ...rest }) => rest);

  const totalUnread = threads.reduce((sum, t) => sum + t.unreadCount, 0);
  return { threads, messages: allMessages, totalUnread };
}

// 登录/引导时下发的社区帖数量上限（帖子可能内嵌 data URL 大图，全量下发会拖慢首屏）
const HYDRATE_POSTS_LIMIT = 200;

export function hydrateUserState(db: SqlDb, userId: string): HydratedAppState {
  const profile = readUserProfile(db, userId);
  const { themeId, uiStyleId } = readUserThemePrefs();

  // Ingredients
  const customIngRows = db
    .prepare('SELECT * FROM ingredients WHERE user_id = ? AND is_custom = 1 ORDER BY sort_order ASC;')
    .all(userId) as Row[];
  const customIngredients: Ingredient[] = customIngRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    category: String(row.category) as IngredientCategory,
    emoji: String(row.emoji),
    defaultShelfDays: Number(row.default_shelf_days ?? 5),
    unit: String(row.unit ?? '份'),
    nutritionHint: String(row.nutrition_hint ?? ''),
    relatedRecipeIds: safeJsonParse<string[]>(row.related_recipe_ids_json, []),
    isCustom: true,
  }));

  const systemIngRows = db
    .prepare('SELECT * FROM ingredients WHERE user_id IS NULL ORDER BY sort_order ASC;')
    .all() as Row[];
  const systemIngredients: Ingredient[] = systemIngRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    category: String(row.category) as IngredientCategory,
    emoji: String(row.emoji),
    defaultShelfDays: Number(row.default_shelf_days ?? 5),
    unit: String(row.unit ?? '份'),
    nutritionHint: String(row.nutrition_hint ?? ''),
    relatedRecipeIds: safeJsonParse<string[]>(row.related_recipe_ids_json, []),
    isCustom: false,
  }));
  const systemNames = new Set(systemIngredients.map((i) => i.name));
  const uniqueCustom = customIngredients.filter((i) => !systemNames.has(i.name));
  const ingredients = [...uniqueCustom, ...systemIngredients];

  // Fridge
  const fridgeItems = readUserFridgeItems(db, userId);

  // Recent recipes & basket
  const recentRecipeIds = (
    db
      .prepare('SELECT recipe_id FROM user_recent_recipes WHERE user_id = ? ORDER BY sort_order ASC;')
      .all(userId) as Row[]
  ).map((r) => String(r.recipe_id));

  const basketNames = (
    db
      .prepare('SELECT name FROM user_basket_items WHERE user_id = ? ORDER BY sort_order ASC;')
      .all(userId) as Row[]
  ).map((r) => String(r.name));

  // Mood tags & Home filter tags
  const moodTags: MoodTagItem[] = (
    db.prepare('SELECT * FROM mood_tags WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => ({
    id: String(row.id),
    label: String(row.label),
    hint: String(row.hint),
    keywords: safeJsonParse<string[]>(row.keywords_json, []),
    moodKey: row.mood_key ? (String(row.mood_key) as MoodType) : undefined,
    isCustom: Number(row.is_custom ?? 0) === 1,
  }));

  const homeFilterTags: HomeFilterTag[] = (
    db
      .prepare('SELECT * FROM home_filter_tags WHERE user_id = ? ORDER BY sort_order ASC;')
      .all(userId) as Row[]
  ).map((row) => ({
    id: String(row.id),
    label: String(row.label),
    group: String(row.group_name) as HomeFilterGroup,
    keywords: safeJsonParse<string[]>(row.keywords_json, []),
    routeTarget: row.route_target ? (String(row.route_target) as HomeFilterRouteTarget) : undefined,
    isCustom: Number(row.is_custom ?? 0) === 1,
  }));

  // Meal plans
  const fallbackPlans = buildInitialMealPlans(userId);
  const activeMealPlans: Record<FitnessGoalType, DailyMealPlan> = { ...fallbackPlans };
  const savedMealPlanRecords: Record<string, DailyMealPlan> = {};

  const planRows = db.prepare('SELECT * FROM meal_plans WHERE user_id = ?;').all(userId) as Row[];
  for (const row of planRows) {
    const goal = String(row.goal) as FitnessGoalType;
    const plan: DailyMealPlan = {
      id: String(row.plan_id),
      goal,
      title: String(row.title),
      meals: safeJsonParse<Record<MealSlot, MealOption>>(
        row.meals_json,
        fallbackPlans[goal]?.meals ?? fallbackPlans['fat-loss'].meals
      ),
      totalCalories: Number(row.total_calories ?? 0),
      createdAt: String(row.created_at),
    };
    if (Number(row.is_active ?? 0) === 1 && (goal === 'fat-loss' || goal === 'muscle-gain' || goal === 'maintain')) {
      activeMealPlans[goal] = plan;
    }
    if (Number(row.is_saved ?? 0) === 1) {
      savedMealPlanRecords[plan.id] = plan;
    }
  }

  // Challenges + joins
  const joinedSet = new Set(
    (
      db.prepare('SELECT challenge_id FROM challenge_joins WHERE user_id = ?;').all(userId) as Row[]
    ).map((r) => String(r.challenge_id))
  );
  const challenges: Challenge[] = (
    db
      .prepare(
        "SELECT * FROM challenges WHERE COALESCE(status, 'active') != 'offline' ORDER BY sort_order ASC;"
      )
      .all() as Row[]
  ).map((row) => {
    const id = String(row.id);
    const rawStatus = String(row.status ?? 'active');
    return {
      id,
      title: String(row.title),
      subtitle: String(row.subtitle),
      description: String(row.description),
      rules: String(row.rules),
      isOfficial: Number(row.is_official ?? 0) === 1,
      author: String(row.author),
      participants: Number(row.participants ?? 0),
      likes: Number(row.likes ?? 0),
      prizes: safeJsonParse<string[]>(row.prizes_json, []),
      joined: joinedSet.has(id),
      art: String(row.art) as FoodArtKind,
      tag: String(row.tag),
      endDate: String(row.end_date),
      status: (rawStatus === 'offline' ? 'offline' : 'active') as ChallengeStatus,
      pushedAt: row.pushed_at ? String(row.pushed_at) : undefined,
      pushCount: Number(row.push_count ?? 0),
    };
  });

  // Creatives + unlocks
  const unlockedSet = new Set(
    (
      db.prepare('SELECT creative_id FROM creative_unlocks WHERE user_id = ?;').all(userId) as Row[]
    ).map((r) => String(r.creative_id))
  );
  const creatives: CreativeItem[] = (
    db.prepare('SELECT * FROM creatives ORDER BY sort_order ASC;').all() as Row[]
  ).map((row) => {
    const id = String(row.id);
    const isPaid = Number(row.is_paid ?? 0) === 1;
    const createdByMe = row.created_by_user_id ? String(row.created_by_user_id) === userId : false;
    const unlocked = !isPaid || unlockedSet.has(id) || createdByMe;
    return {
      id,
      category: String(row.category) as CreativeCategory,
      subCategory: row.sub_category ? String(row.sub_category) : undefined,
      title: String(row.title),
      author: String(row.author),
      authorAvatar: String(row.author_avatar),
      summary: String(row.summary),
      ingredients: unlocked ? safeJsonParse<string[]>(row.ingredients_json, []) : [],
      steps: unlocked ? safeJsonParse<string[]>(row.steps_json, []) : [],
      art: String(row.art) as FoodArtKind,
      isPaid,
      price: row.price !== null && row.price !== undefined ? Number(row.price) : undefined,
      unlocked,
      likes: Number(row.likes ?? 0),
      learners: Number(row.learners ?? 0),
      tags: safeJsonParse<string[]>(row.tags_json, []),
      recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
      coverUrl: row.cover_url ? String(row.cover_url) : undefined,
      videoUrl: unlocked && row.video_url ? String(row.video_url) : undefined,
    };
  });

  // Seasonal dishes & restaurants
  const seasonalDishes: SeasonalDish[] = (
    db.prepare('SELECT * FROM seasonal_dishes ORDER BY sort_order ASC;').all() as Row[]
  ).map((row) => ({
    id: String(row.id),
    city: String(row.city),
    season: String(row.season),
    seasonKey: row.season_key ? (String(row.season_key) as SeasonType) : undefined,
    name: String(row.name),
    description: String(row.description),
    isOfficial: Number(row.is_official ?? 0) === 1,
    author: row.author ? String(row.author) : undefined,
    art: String(row.art) as FoodArtKind,
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
    tags: safeJsonParse<string[]>(row.tags_json, []),
    likes: Number(row.likes ?? 0),
    comments: safeJsonParse<SeasonalComment[]>(row.comments_json, []),
  }));

  const restaurants: RestaurantSpot[] = (
    db.prepare('SELECT * FROM restaurants ORDER BY sort_order ASC;').all() as Row[]
  ).map((row) => ({
    id: String(row.id),
    dishId: String(row.dish_id),
    name: String(row.name),
    distance: String(row.distance),
    rating: Number(row.rating ?? 4.8),
    pricePerPerson: Number(row.price_per_person ?? 45),
    address: String(row.address),
    highlight: String(row.highlight),
    recommendedBy: row.recommended_by ? String(row.recommended_by) : undefined,
  }));

  // Community posts (isFollowed 按用户隔离，且仅向他人展示已通过审核的帖子；作者本人可见自己的待审/驳回帖)
  const followedAuthorIds = readUserFollowedAuthorIds(db, userId);
  const posts: CommunityPost[] = (
    db
      .prepare(
        `SELECT * FROM community_posts
          WHERE (
            id IN (
              SELECT id FROM community_posts
               WHERE COALESCE(moderation_status, 'approved') = 'approved'
                 AND COALESCE(is_private, 0) = 0
               ORDER BY COALESCE(is_pinned, 0) DESC, sort_order ASC
               LIMIT ?
            )
            OR author_id = ?
            OR (
              COALESCE(moderation_status, 'approved') = 'approved'
              AND COALESCE(is_private, 0) = 0
              AND id IN (SELECT target_id FROM favorites_likes WHERE user_id = ? AND category = 'notes')
            )
          )
          ORDER BY COALESCE(is_pinned, 0) DESC, sort_order ASC;`
      )
      .all(HYDRATE_POSTS_LIMIT, userId, userId) as Row[]
  ).map((row) => mapCommunityPostRow(row, userId, followedAuthorIds, false));

  // Notifications
  const notifications: NotificationItem[] = (
    db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => ({
    id: String(row.id),
    fromUser: String(row.from_user),
    avatar: String(row.avatar),
    action: String(row.action),
    targetTitle: String(row.target_title),
    time: String(row.time),
    read: Number(row.read ?? 0) === 1,
  }));

  // Cart & Orders
  const cart: CartItem[] = (
    db.prepare('SELECT * FROM cart_items WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => ({
    item: safeJsonParse(row.item_json, {} as CartItem['item']),
    quantity: Number(row.quantity ?? 1),
  }));

  const orders: OrderItem[] = (
    db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => ({
    id: String(row.id),
    items: safeJsonParse<CartItem[]>(row.items_json, []),
    total: Number(row.total ?? 0),
    status: String(row.status ?? '已下单') as OrderItem['status'],
    createdAt: String(row.created_at),
  }));

  // Drafts
  const drafts: DraftItem[] = (
    db.prepare('SELECT * FROM drafts WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => ({
    id: String(row.id),
    title: String(row.title),
    content: String(row.content),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    art: String(row.art) as FoodArtKind,
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
    savedAt: String(row.saved_at),
  }));

  // Favorites & Likes
  const { favorites, likes } = readFavoritesAndLikes(db, userId);
  const likedSeasonalIds = readLikedSeasonalIds(db, userId);
  const likedCreativeIds = readLikedCreativeIds(db, userId);

  // Check-ins
  const checkIns: CheckInRecord[] = (
    db.prepare('SELECT * FROM check_ins WHERE user_id = ? ORDER BY sort_order ASC;').all(userId) as Row[]
  ).map((row) => {
    const mood = normalizeCheckInMood({
      moodId: row.mood_id,
      moodLabel: row.mood_label,
      moodEmoji: row.mood_emoji,
    });
    return {
      id: String(row.id),
      recipeId: String(row.recipe_id),
      recipeName: String(row.recipe_name),
      art: String(row.art) as FoodArtKind,
      imageUrl: row.image_url ? String(row.image_url) : undefined,
      note: String(row.note),
      moodEmoji: mood.moodEmoji,
      moodId: mood.moodId,
      moodLabel: mood.moodLabel,
      createdAt: String(row.created_at),
    };
  });

  // Direct messages (私信)
  const { threads: dmThreads } = readUserDirectMessages(db, userId);

  // Chat messages
  const chatMessages = readUserChatMessages(db, userId);

  // Recipes & Videos
  const recipes = readAllRecipes(db);
  const recipeVideos: RecipeVideoItem[] = (
    db.prepare('SELECT * FROM recipe_videos ORDER BY sort_order ASC;').all() as Row[]
  ).map((row) => ({
    id: String(row.id),
    recipeId: String(row.recipe_id),
    title: String(row.title),
    kind: String(row.kind) === 'bilibili' ? 'bilibili' : ('mp4' as RecipeVideoKind),
    url: String(row.url),
    bvid: row.bvid ? String(row.bvid) : undefined,
    sourceRepo: String(row.source_repo ?? ''),
    author: String(row.author ?? ''),
    durationLabel: String(row.duration_label ?? ''),
    tags: safeJsonParse<string[]>(row.tags_json, []),
  }));

  return {
    ...(themeId ? { themeId } : {}),
    ...(uiStyleId ? { uiStyleId } : {}),
    profile,
    customIngredients,
    ingredients,
    fridgeItems,
    recentRecipeIds,
    basketNames,
    moodTags,
    homeFilterTags,
    activeMealPlans,
    savedMealPlanRecords,
    challenges,
    creatives,
    seasonalDishes,
    likedSeasonalIds,
    likedCreativeIds,
    restaurants,
    posts,
    notifications,
    dmThreads,
    cart,
    orders,
    drafts,
    favorites,
    likes,
    checkIns,
    chatMessages,
    recipes,
    recipeVideos,
  };
}

export function getDbStatsForUser(db: SqlDb, userId: string) {
  const countQuery = (sql: string, ...params: SQLInputValue[]): number => {
    const row = db.prepare(sql).get(...params) as { c: number } | undefined;
    return Number(row?.c ?? 0);
  };

  const tables = [
    {
      table: 'ingredients',
      label: '食材大全',
      count: countQuery('SELECT COUNT(*) AS c FROM ingredients WHERE user_id IS NULL OR user_id = ?;', userId),
    },
    { table: 'fridge_items', label: '我的食材', count: countQuery('SELECT COUNT(*) AS c FROM fridge_items WHERE user_id = ?;', userId) },
    { table: 'recipes', label: '食谱库', count: countQuery('SELECT COUNT(*) AS c FROM recipes;') },
    { table: 'recipe_ingredients', label: '食谱用料', count: countQuery('SELECT COUNT(*) AS c FROM recipe_ingredients;') },
    { table: 'recipe_steps', label: '烹饪步骤', count: countQuery('SELECT COUNT(*) AS c FROM recipe_steps;') },
    { table: 'recipe_videos', label: '做菜视频', count: countQuery('SELECT COUNT(*) AS c FROM recipe_videos;') },
    { table: 'check_ins', label: '做饭打卡', count: countQuery('SELECT COUNT(*) AS c FROM check_ins WHERE user_id = ?;', userId) },
    { table: 'community_posts', label: '社区动态', count: countQuery('SELECT COUNT(*) AS c FROM community_posts;') },
    { table: 'challenges', label: '厨房挑战', count: countQuery('SELECT COUNT(*) AS c FROM challenges;') },
    { table: 'creatives', label: '创意配方', count: countQuery('SELECT COUNT(*) AS c FROM creatives;') },
    { table: 'seasonal_dishes', label: '时令风味', count: countQuery('SELECT COUNT(*) AS c FROM seasonal_dishes;') },
    { table: 'restaurants', label: '周边好店', count: countQuery('SELECT COUNT(*) AS c FROM restaurants;') },
    { table: 'orders', label: '市集订单', count: countQuery('SELECT COUNT(*) AS c FROM orders WHERE user_id = ?;', userId) },
    { table: 'drafts', label: '笔记草稿', count: countQuery('SELECT COUNT(*) AS c FROM drafts WHERE user_id = ?;', userId) },
    { table: 'favorites_likes', label: '收藏点赞', count: countQuery('SELECT COUNT(*) AS c FROM favorites_likes WHERE user_id = ?;', userId) },
    { table: 'chat_messages', label: '小厨对话', count: countQuery('SELECT COUNT(*) AS c FROM chat_messages WHERE user_id = ?;', userId) },
    { table: 'direct_messages', label: '饭搭子私信', count: countQuery('SELECT COUNT(*) AS c FROM direct_messages WHERE user_id = ?;', userId) },
  ];

  return {
    ready: true,
    engine: getDatabaseEngineLabel(),
    dbSizeBytes: getDatabaseFileSize(),
    lastSyncedAt: getLastSyncedAt(),
    persistedOnServer: true,
    tables,
  };
}

export function normalizeModerationStatus(raw: unknown): ModerationStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'pending' || s === 'rejected' || s === 'approved') return s;
  return 'approved';
}

export function filterVisibleComments(
  comments: PostComment[],
  viewerUserId: string
): PostComment[] {
  return comments.filter((c) => {
    const status = c.moderationStatus ?? 'approved';
    if (status === 'approved') return true;
    return Boolean(c.authorId && c.authorId === viewerUserId);
  });
}

export function mapCommunityPostRow(
  row: Row,
  viewerUserId: string,
  followedAuthorIds: Set<string>,
  includeAllComments = false
): CommunityPost {
  const authorId = String(row.author_id);
  const allComments = safeJsonParse<PostComment[]>(row.comments_json, []);
  const visibleComments = includeAllComments
    ? allComments
    : filterVisibleComments(allComments, viewerUserId);

  const rawSource = String(row.moderation_source ?? '').trim();
  const moderationSource: ModerationSource =
    rawSource === 'ai' || rawSource === 'admin' || rawSource === 'fallback' || rawSource === 'seed'
      ? rawSource
      : 'seed';

  const rawRisk = String(row.ai_risk_level ?? '').trim();
  const aiRiskLevel: ModerationRiskLevel | undefined =
    rawRisk === 'low' || rawRisk === 'medium' || rawRisk === 'high' ? rawRisk : undefined;

  const rawScore = row.ai_score;
  const aiScore =
    rawScore !== null && rawScore !== undefined && Number.isFinite(Number(rawScore))
      ? Number(rawScore)
      : undefined;

  return {
    id: String(row.id),
    author: String(row.author),
    authorId,
    authorAvatar: String(row.author_avatar),
    isFollowed: authorId === viewerUserId || followedAuthorIds.has(authorId),
    city: String(row.city),
    title: String(row.title),
    content: String(row.content),
    art: String(row.art) as FoodArtKind,
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    tags: safeJsonParse<string[]>(row.tags_json, []),
    recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
    challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
    likes: Number(row.likes ?? 0),
    comments: visibleComments,
    createdAt: String(row.created_at),
    encouragementBadge: row.encouragement_badge ? String(row.encouragement_badge) : undefined,
    isMine: authorId === viewerUserId,
    moderationStatus: normalizeModerationStatus(row.moderation_status),
    moderationReason: row.moderation_reason ? String(row.moderation_reason) : undefined,
    moderationSource,
    aiScore,
    aiRiskLevel,
    aiLabels: safeJsonParse<string[]>(row.ai_labels_json, []),
    aiModel: row.ai_model ? String(row.ai_model) : undefined,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    isPinned: Number(row.is_pinned ?? 0) === 1,
    isPrivate: Number(row.is_private ?? 0) === 1,
  };
}

export function buildSyncSharedState(db: SqlDb, userId: string) {
  const full = hydrateUserState(db, userId);
  return {
    challenges: full.challenges,
    creatives: full.creatives,
    seasonalDishes: full.seasonalDishes,
    likedSeasonalIds: full.likedSeasonalIds,
    likedCreativeIds: full.likedCreativeIds,
    restaurants: full.restaurants,
    posts: full.posts,
    notifications: full.notifications,
    drafts: full.drafts,
    favorites: full.favorites,
    likes: full.likes,
  };
}

export function pushNotificationToUser(
  db: SqlDb,
  userId: string,
  payload: {
    fromUser: string;
    avatar: string;
    action: string;
    targetTitle: string;
    time?: string;
  }
): void {
  const userRow = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ? LIMIT 1;')
    .get(userId) as { id: string; password_hash: string } | undefined;
  if (!userRow || userRow.password_hash === '!locked-npc') return;

  const minRow = db
    .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM notifications WHERE user_id = ?;')
    .get(userId) as { m: number };
  const id = `n-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  db.prepare(
    `INSERT INTO notifications (
      id, user_id, from_user, avatar, action, target_title, time, read, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?);`
  ).run(
    id,
    userId,
    payload.fromUser.slice(0, 40),
    payload.avatar.slice(0, 12),
    payload.action.slice(0, 80),
    payload.targetTitle.slice(0, 160),
    payload.time || formatChinaDateTime(),
    Number(minRow?.m ?? 0) - 1
  );
}

export function broadcastNotificationToAllUsers(
  db: SqlDb,
  payload: {
    fromUser: string;
    avatar: string;
    action: string;
    targetTitle: string;
    time?: string;
  }
): number {
  const users = db
    .prepare(
      "SELECT id FROM users WHERE password_hash != '!locked-npc' AND COALESCE(is_banned, 0) = 0;"
    )
    .all() as Array<{ id: string }>;
  const timeStr = payload.time || formatChinaDateTime();
  for (const row of users) {
    pushNotificationToUser(db, String(row.id), { ...payload, time: timeStr });
  }
  return users.length;
}

export function writeAdminAuditLog(
  db: SqlDb,
  entry: {
    adminUsername: string;
    action: string;
    targetType: string;
    targetId?: string;
    targetTitle?: string;
    detail?: string;
  }
): void {
  const id = `audit-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  db.prepare(
    `INSERT INTO admin_audit_logs (
      id, admin_username, action, target_type, target_id, target_title, detail, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`
  ).run(
    id,
    entry.adminUsername,
    entry.action,
    entry.targetType,
    entry.targetId ?? null,
    entry.targetTitle ? entry.targetTitle.slice(0, 120) : null,
    (entry.detail ?? '').slice(0, 500),
    formatChinaDateTime()
  );
}
