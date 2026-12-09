import type { Database, SqlValue } from 'sql.js';
import {
  DEFAULT_HOME_FILTER_TAGS,
  DEFAULT_MOOD_TAGS,
  DEFAULT_USER_PROFILE,
  INITIAL_CHALLENGES,
  INITIAL_CHECKINS,
  INITIAL_CREATIVES,
  INITIAL_DRAFTS,
  INITIAL_FRIDGE_ITEMS,
  INITIAL_INGREDIENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_RECIPES,
  INITIAL_RESTAURANTS,
  INITIAL_SEASONAL_DISHES,
  THEMES,
  UI_STYLES,
} from '../data/mockData';
import { RECIPE_VIDEO_CATALOG } from '../data/videoCatalog';
import type {
  CartItem,
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CookMethod,
  CreativeCategory,
  CreativeItem,
  DailyMealPlan,
  Difficulty,
  DietGoal,
  DraftItem,
  FavoriteBucket,
  FavoriteCategory,
  FitnessGoalType,
  FoodArtKind,
  FridgeItem,
  HomeFilterGroup,
  HomeFilterRouteTarget,
  HomeFilterTag,
  Ingredient,
  IngredientCategory,
  MoodTagItem,
  MoodType,
  NotificationItem,
  OrderItem,
  Recipe,
  RecipeIngredient,
  RecipeStep,
  RecipeVideoItem,
  RecipeVideoKind,
  RestaurantSpot,
  SaltLevel,
  SeasonalDish,
  SeasonType,
  SpiceLevel,
  ThemeId,
  UiStyleId,
  UserProfile,
} from '../types';
import {
  emitSqliteStatus,
  flushSqliteToIndexedDB,
  initSqliteEngine,
  isSqliteReady,
  queryAll,
  runTransaction,
  setSqliteMigrationFlag,
} from './sqliteEngine';

export const LEGACY_STORAGE_PREFIX = 'zhangfan_v1_';

export interface HydratedAppState {
  themeId: ThemeId;
  uiStyleId: UiStyleId;
  profile: UserProfile;
  customIngredients: Ingredient[];
  fridgeItems: FridgeItem[];
  recentRecipeIds: string[];
  basketNames: string[];
  moodTags: MoodTagItem[];
  homeFilterTags: HomeFilterTag[];
  activeMealPlans: Record<FitnessGoalType, DailyMealPlan>;
  savedMealPlanRecords: Record<string, DailyMealPlan>;
  challenges: Challenge[];
  creatives: CreativeItem[];
  seasonalDishes: SeasonalDish[];
  restaurants: RestaurantSpot[];
  posts: CommunityPost[];
  notifications: NotificationItem[];
  cart: CartItem[];
  orders: OrderItem[];
  drafts: DraftItem[];
  favorites: FavoriteBucket;
  likes: FavoriteBucket;
  checkIns: CheckInRecord[];
  chatMessages: ChatMessage[];
  recipes: Recipe[];
  recipeVideos: RecipeVideoItem[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function safeJsonParse<T>(raw: SqlValue | undefined, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLegacyStorage<T>(key: string): { exists: boolean; value: T | null } {
  try {
    if (typeof localStorage === 'undefined') return { exists: false, value: null };
    const raw = localStorage.getItem(LEGACY_STORAGE_PREFIX + key);
    if (raw === null) return { exists: false, value: null };
    return { exists: true, value: JSON.parse(raw) as T };
  } catch {
    return { exists: false, value: null };
  }
}

function hasAnyLegacyLocalStorage(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LEGACY_STORAGE_PREFIX)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function normalizeCreatives(saved: CreativeItem[]): CreativeItem[] {
  const defaultMap = new Map(INITIAL_CREATIVES.map((c) => [c.id, c]));
  const savedIds = new Set(saved.map((c) => c.id));
  const normalized = saved.map((item) => {
    const fallback = defaultMap.get(item.id);
    return item.subCategory || !fallback?.subCategory
      ? item
      : { ...item, subCategory: fallback.subCategory };
  });
  const missingDefaults = INITIAL_CREATIVES.filter((c) => !savedIds.has(c.id));
  return [...normalized, ...missingDefaults];
}

function normalizeSeasonalDishes(saved: SeasonalDish[]): SeasonalDish[] {
  const defaultMap = new Map(INITIAL_SEASONAL_DISHES.map((d) => [d.id, d]));
  const savedIds = new Set(saved.map((d) => d.id));
  const normalized = saved.map((d) => {
    const fallback = defaultMap.get(d.id);
    return {
      ...d,
      seasonKey: d.seasonKey ?? fallback?.seasonKey ?? ('秋' as SeasonType),
      comments: d.comments ?? fallback?.comments ?? [],
    };
  });
  const missingDefaults = INITIAL_SEASONAL_DISHES.filter((d) => !savedIds.has(d.id));
  return [...normalized, ...missingDefaults];
}

function normalizePosts(saved: CommunityPost[]): CommunityPost[] {
  const defaultMap = new Map(INITIAL_POSTS.map((p) => [p.id, p]));
  const savedIds = new Set(saved.map((p) => p.id));
  const normalized = saved.map((p) => {
    const fallback = defaultMap.get(p.id);
    return p.challengeId || !fallback?.challengeId
      ? p
      : { ...p, challengeId: fallback.challengeId };
  });
  const missingDefaults = INITIAL_POSTS.filter((p) => !savedIds.has(p.id));
  return [...normalized, ...missingDefaults];
}

function buildMigratedStateFromLegacy(defaults: HydratedAppState): {
  state: HydratedAppState;
  migrated: boolean;
} {
  const migrated = hasAnyLegacyLocalStorage();
  if (!migrated) {
    return { state: defaults, migrated: false };
  }

  const themeRaw = readLegacyStorage<string>('theme_v2');
  const styleRaw = readLegacyStorage<string>('style_v2');
  const profileRaw = readLegacyStorage<UserProfile>('profile');
  const customIngRaw = readLegacyStorage<Ingredient[]>('custom_ingredients');
  const fridgeRaw = readLegacyStorage<FridgeItem[]>('fridge');
  const recentRaw = readLegacyStorage<string[]>('recent_recipes');
  const basketRaw = readLegacyStorage<string[]>('basket');
  const moodRaw = readLegacyStorage<MoodTagItem[]>('mood_tags');
  const homeFilterRaw = readLegacyStorage<HomeFilterTag[]>('home_filter_tags');
  const mealPlansRaw = readLegacyStorage<Record<FitnessGoalType, DailyMealPlan>>('meal_plans');
  const savedPlansRaw = readLegacyStorage<Record<string, DailyMealPlan>>('saved_meal_plans');
  const challengesRaw = readLegacyStorage<Challenge[]>('challenges');
  const creativesRaw = readLegacyStorage<CreativeItem[]>('creatives');
  const seasonalRaw = readLegacyStorage<SeasonalDish[]>('seasonal_dishes');
  const restaurantsRaw = readLegacyStorage<RestaurantSpot[]>('restaurants');
  const postsRaw = readLegacyStorage<CommunityPost[]>('posts');
  const notificationsRaw = readLegacyStorage<NotificationItem[]>('notifications');
  const cartRaw = readLegacyStorage<CartItem[]>('cart');
  const ordersRaw = readLegacyStorage<OrderItem[]>('orders');
  const draftsRaw = readLegacyStorage<DraftItem[]>('drafts');
  const favoritesRaw = readLegacyStorage<FavoriteBucket>('favorites');
  const likesRaw = readLegacyStorage<FavoriteBucket>('likes');
  const checkInsRaw = readLegacyStorage<CheckInRecord[]>('checkins');
  const chatRaw = readLegacyStorage<ChatMessage[]>('chat');

  const themeId =
    themeRaw.value && THEMES.some((t) => t.id === themeRaw.value)
      ? (themeRaw.value as ThemeId)
      : defaults.themeId;
  const uiStyleId =
    styleRaw.value && UI_STYLES.some((s) => s.id === styleRaw.value)
      ? (styleRaw.value as UiStyleId)
      : defaults.uiStyleId;

  return {
    migrated: true,
    state: {
      themeId,
      uiStyleId,
      profile: profileRaw.value ?? defaults.profile,
      customIngredients: customIngRaw.value ?? defaults.customIngredients,
      fridgeItems: fridgeRaw.value ?? defaults.fridgeItems,
      recentRecipeIds: recentRaw.value ?? defaults.recentRecipeIds,
      basketNames: basketRaw.value ?? defaults.basketNames,
      moodTags: moodRaw.value ?? defaults.moodTags,
      homeFilterTags: homeFilterRaw.value ?? defaults.homeFilterTags,
      activeMealPlans: mealPlansRaw.value ?? defaults.activeMealPlans,
      savedMealPlanRecords: savedPlansRaw.value ?? defaults.savedMealPlanRecords,
      challenges: challengesRaw.value ?? defaults.challenges,
      creatives: creativesRaw.value ? normalizeCreatives(creativesRaw.value) : defaults.creatives,
      seasonalDishes: seasonalRaw.value
        ? normalizeSeasonalDishes(seasonalRaw.value)
        : defaults.seasonalDishes,
      restaurants: restaurantsRaw.value ?? defaults.restaurants,
      posts: postsRaw.value ? normalizePosts(postsRaw.value) : defaults.posts,
      notifications: notificationsRaw.value ?? defaults.notifications,
      cart: cartRaw.value ?? defaults.cart,
      orders: ordersRaw.value ?? defaults.orders,
      drafts: draftsRaw.value ?? defaults.drafts,
      favorites: favoritesRaw.value ?? defaults.favorites,
      likes: likesRaw.value ?? defaults.likes,
      checkIns: checkInsRaw.value ?? defaults.checkIns,
      chatMessages: chatRaw.value ?? defaults.chatMessages,
      recipes: defaults.recipes.length > 0 ? defaults.recipes : INITIAL_RECIPES,
      recipeVideos: defaults.recipeVideos.length > 0 ? defaults.recipeVideos : RECIPE_VIDEO_CATALOG,
    },
  };
}

function setAppMetaInTx(db: Database, key: string, value: string): void {
  db.run(
    'INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES (?, ?, ?);',
    [key, value, nowIso()]
  );
}

function writeKvInTx(db: Database, key: string, value: unknown): void {
  db.run(
    'INSERT OR REPLACE INTO kv_store (k, v_json, updated_at) VALUES (?, ?, ?);',
    [key, JSON.stringify(value), nowIso()]
  );
}

function writeUserProfileInTx(db: Database, profile: UserProfile): void {
  db.run('DELETE FROM user_profile;');
  db.run(
    `INSERT INTO user_profile (
      id, onboarded, nickname, avatar_emoji, bio, persona,
      spice_level, salt_level, diet_goal, dislikes_json, default_servings,
      city, following_count, followers_count, friends_count,
      friends_json, showcase_items_json, api_base_url, api_key, api_model, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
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
      profile.apiBaseUrl ?? '',
      profile.apiKey ?? '',
      profile.apiModel ?? 'gpt-4o-mini',
      nowIso(),
    ]
  );
}

function writeIngredientsInTx(
  db: Database,
  builtInIngredients: Ingredient[],
  customIngredients: Ingredient[]
): void {
  db.run('DELETE FROM ingredients;');
  const stmt = db.prepare(
    `INSERT OR REPLACE INTO ingredients (
      id, name, category, emoji, default_shelf_days, unit,
      nutrition_hint, related_recipe_ids_json, is_custom, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    let order = 0;
    const builtInNames = new Set(builtInIngredients.map((item) => item.name));
    for (const item of customIngredients) {
      if (builtInNames.has(item.name)) continue;
      stmt.run([
        item.id,
        item.name,
        item.category,
        item.emoji,
        item.defaultShelfDays,
        item.unit,
        item.nutritionHint,
        JSON.stringify(item.relatedRecipeIds ?? []),
        1,
        order++,
      ]);
    }
    for (const item of builtInIngredients) {
      stmt.run([
        item.id,
        item.name,
        item.category,
        item.emoji,
        item.defaultShelfDays,
        item.unit,
        item.nutritionHint,
        JSON.stringify(item.relatedRecipeIds ?? []),
        0,
        order++,
      ]);
    }
  } finally {
    stmt.free();
  }
}

function writeFridgeItemsInTx(db: Database, items: FridgeItem[]): void {
  db.run('DELETE FROM fridge_items;');
  const stmt = db.prepare(
    `INSERT INTO fridge_items (
      id, ingredient_id, name, category, emoji, quantity,
      remaining_days, input_type, production_date, shelf_life_days, added_at, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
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
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeRecipesInTx(db: Database, recipes: Recipe[]): void {
  db.run('DELETE FROM recipe_steps;');
  db.run('DELETE FROM recipe_ingredients;');
  db.run('DELETE FROM recipes;');

  const recipeStmt = db.prepare(
    `INSERT INTO recipes (
      id, name, subtitle, art, calories, protein, carbs, fat,
      cook_time, difficulty, cook_method, audience_json, flavors_json,
      spice_level, moods_json, base_servings, tags_json, likes, cooked_count,
      is_seasonal, city, chef_tip, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  const ingStmt = db.prepare(
    `INSERT INTO recipe_ingredients (
      recipe_id, sort_order, name, base_amount, unit,
      friendly_unit, friendly_per_base, is_seasoning, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  const stepStmt = db.prepare(
    `INSERT INTO recipe_steps (
      recipe_id, step_number, title, detail, brief, duration_sec, warning, tip
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`
  );

  try {
    recipes.forEach((recipe, rIdx) => {
      recipeStmt.run([
        recipe.id,
        recipe.name,
        recipe.subtitle,
        recipe.art,
        recipe.calories,
        recipe.protein,
        recipe.carbs,
        recipe.fat,
        recipe.cookTime,
        recipe.difficulty,
        recipe.cookMethod,
        JSON.stringify(recipe.audience ?? []),
        JSON.stringify(recipe.flavors ?? []),
        recipe.spiceLevel,
        JSON.stringify(recipe.moods ?? []),
        recipe.baseServings,
        JSON.stringify(recipe.tags ?? []),
        recipe.likes,
        recipe.cookedCount,
        recipe.isSeasonal ? 1 : 0,
        recipe.city ?? null,
        recipe.chefTip,
        rIdx,
      ]);

      recipe.ingredients.forEach((ing, iIdx) => {
        ingStmt.run([
          recipe.id,
          iIdx,
          ing.name,
          ing.baseAmount,
          ing.unit,
          ing.friendlyUnit,
          ing.friendlyPerBase,
          ing.isSeasoning ? 1 : 0,
          ing.note ?? null,
        ]);
      });

      recipe.steps.forEach((step) => {
        stepStmt.run([
          recipe.id,
          step.stepNumber,
          step.title,
          step.detail,
          step.brief,
          step.durationSec ?? null,
          step.warning ?? null,
          step.tip ?? null,
        ]);
      });
    });
  } finally {
    recipeStmt.free();
    ingStmt.free();
    stepStmt.free();
  }
}

function writeRecipeVideosInTx(db: Database, videos: RecipeVideoItem[]): void {
  db.run('DELETE FROM recipe_videos;');
  const stmt = db.prepare(
    `INSERT INTO recipe_videos (
      id, recipe_id, title, kind, url, bvid, source_repo,
      author, duration_label, tags_json, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    videos.forEach((v, idx) => {
      stmt.run([
        v.id,
        v.recipeId,
        v.title,
        v.kind,
        v.url,
        v.bvid ?? null,
        v.sourceRepo,
        v.author,
        v.durationLabel,
        JSON.stringify(v.tags ?? []),
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeMoodTagsInTx(db: Database, tags: MoodTagItem[]): void {
  db.run('DELETE FROM mood_tags;');
  const stmt = db.prepare(
    `INSERT INTO mood_tags (
      id, label, hint, keywords_json, mood_key, is_custom, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    tags.forEach((t, idx) => {
      stmt.run([
        t.id,
        t.label,
        t.hint,
        JSON.stringify(t.keywords ?? []),
        t.moodKey ?? null,
        t.isCustom ? 1 : 0,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeHomeFilterTagsInTx(db: Database, tags: HomeFilterTag[]): void {
  db.run('DELETE FROM home_filter_tags;');
  const stmt = db.prepare(
    `INSERT INTO home_filter_tags (
      id, label, group_name, keywords_json, route_target, is_custom, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    tags.forEach((t, idx) => {
      stmt.run([
        t.id,
        t.label,
        t.group,
        JSON.stringify(t.keywords ?? []),
        t.routeTarget ?? null,
        t.isCustom ? 1 : 0,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeCheckInsInTx(db: Database, items: CheckInRecord[]): void {
  db.run('DELETE FROM check_ins;');
  const stmt = db.prepare(
    `INSERT INTO check_ins (
      id, recipe_id, recipe_name, art, image_url, note, mood_emoji, created_at, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((c, idx) => {
      stmt.run([
        c.id,
        c.recipeId,
        c.recipeName,
        c.art,
        c.imageUrl ?? null,
        c.note,
        c.moodEmoji,
        c.createdAt,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writePostsInTx(db: Database, posts: CommunityPost[]): void {
  db.run('DELETE FROM community_posts;');
  const stmt = db.prepare(
    `INSERT INTO community_posts (
      id, author, author_id, author_avatar, is_followed, city, title, content,
      art, image_url, tags_json, recipe_id, challenge_id, likes, comments_json,
      created_at, encouragement_badge, is_mine, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    posts.forEach((p, idx) => {
      stmt.run([
        p.id,
        p.author,
        p.authorId,
        p.authorAvatar,
        p.isFollowed ? 1 : 0,
        p.city,
        p.title,
        p.content,
        p.art,
        p.imageUrl ?? null,
        JSON.stringify(p.tags ?? []),
        p.recipeId ?? null,
        p.challengeId ?? null,
        p.likes,
        JSON.stringify(p.comments ?? []),
        p.createdAt,
        p.encouragementBadge ?? null,
        p.isMine ? 1 : 0,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeChallengesInTx(db: Database, items: Challenge[]): void {
  db.run('DELETE FROM challenges;');
  const stmt = db.prepare(
    `INSERT INTO challenges (
      id, title, subtitle, description, rules, is_official, author,
      participants, likes, prizes_json, joined, art, tag, end_date, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((ch, idx) => {
      stmt.run([
        ch.id,
        ch.title,
        ch.subtitle,
        ch.description,
        ch.rules,
        ch.isOfficial ? 1 : 0,
        ch.author,
        ch.participants,
        ch.likes,
        JSON.stringify(ch.prizes ?? []),
        ch.joined ? 1 : 0,
        ch.art,
        ch.tag,
        ch.endDate,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeCreativesInTx(db: Database, items: CreativeItem[]): void {
  db.run('DELETE FROM creatives;');
  const stmt = db.prepare(
    `INSERT INTO creatives (
      id, category, sub_category, title, author, author_avatar, summary,
      ingredients_json, steps_json, art, is_paid, price, unlocked,
      likes, learners, tags_json, recipe_id, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
        item.category,
        item.subCategory ?? null,
        item.title,
        item.author,
        item.authorAvatar,
        item.summary,
        JSON.stringify(item.ingredients ?? []),
        JSON.stringify(item.steps ?? []),
        item.art,
        item.isPaid ? 1 : 0,
        item.price ?? null,
        item.unlocked ? 1 : 0,
        item.likes,
        item.learners,
        JSON.stringify(item.tags ?? []),
        item.recipeId ?? null,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeSeasonalDishesInTx(db: Database, items: SeasonalDish[]): void {
  db.run('DELETE FROM seasonal_dishes;');
  const stmt = db.prepare(
    `INSERT INTO seasonal_dishes (
      id, city, season, season_key, name, description, is_official,
      author, art, image_url, recipe_id, tags_json, likes, comments_json, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
        item.city,
        item.season,
        item.seasonKey ?? null,
        item.name,
        item.description,
        item.isOfficial ? 1 : 0,
        item.author ?? null,
        item.art,
        item.imageUrl ?? null,
        item.recipeId ?? null,
        JSON.stringify(item.tags ?? []),
        item.likes,
        JSON.stringify(item.comments ?? []),
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeRestaurantsInTx(db: Database, items: RestaurantSpot[]): void {
  db.run('DELETE FROM restaurants;');
  const stmt = db.prepare(
    `INSERT INTO restaurants (
      id, dish_id, name, distance, rating, price_per_person,
      address, highlight, recommended_by, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
        item.dishId,
        item.name,
        item.distance,
        item.rating,
        item.pricePerPerson,
        item.address,
        item.highlight,
        item.recommendedBy ?? null,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeOrdersInTx(db: Database, items: OrderItem[]): void {
  db.run('DELETE FROM orders;');
  const stmt = db.prepare(
    `INSERT INTO orders (
      id, items_json, total, status, created_at, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
        JSON.stringify(item.items ?? []),
        item.total,
        item.status,
        item.createdAt,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeDraftsInTx(db: Database, items: DraftItem[]): void {
  db.run('DELETE FROM drafts;');
  const stmt = db.prepare(
    `INSERT INTO drafts (
      id, title, content, tags_json, art, image_url, challenge_id, saved_at, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((item, idx) => {
      stmt.run([
        item.id,
        item.title,
        item.content,
        JSON.stringify(item.tags ?? []),
        item.art,
        item.imageUrl ?? null,
        item.challengeId ?? null,
        item.savedAt,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

function writeFavoritesLikesInTx(
  db: Database,
  favorites: FavoriteBucket,
  likes: FavoriteBucket
): void {
  db.run('DELETE FROM favorites_likes;');
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO favorites_likes (
      kind, category, target_id, sort_order
    ) VALUES (?, ?, ?, ?);`
  );
  const categories: FavoriteCategory[] = ['notes', 'recipes', 'challenges', 'mealPlans'];
  try {
    for (const cat of categories) {
      (favorites[cat] ?? []).forEach((targetId, idx) => {
        stmt.run(['favorite', cat, targetId, idx]);
      });
      (likes[cat] ?? []).forEach((targetId, idx) => {
        stmt.run(['like', cat, targetId, idx]);
      });
    }
  } finally {
    stmt.free();
  }
}

function writeChatMessagesInTx(db: Database, items: ChatMessage[]): void {
  db.run('DELETE FROM chat_messages;');
  const stmt = db.prepare(
    `INSERT INTO chat_messages (
      id, role, content, timestamp, recommended_recipe_ids_json, image_label, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?);`
  );
  try {
    items.forEach((msg, idx) => {
      stmt.run([
        msg.id,
        msg.role,
        msg.content,
        msg.timestamp,
        msg.recommendedRecipeIds ? JSON.stringify(msg.recommendedRecipeIds) : null,
        msg.imageLabel ?? null,
        idx,
      ]);
    });
  } finally {
    stmt.free();
  }
}

export function seedFullDatabase(state: HydratedAppState, migrated: boolean): void {
  runTransaction((db) => {
    setAppMetaInTx(db, 'schema_version', '1');
    setAppMetaInTx(db, 'seeded', '1');
    setAppMetaInTx(db, 'migrated_from_local_storage', migrated ? '1' : '0');

    writeUserProfileInTx(db, state.profile);
    writeIngredientsInTx(db, INITIAL_INGREDIENTS, state.customIngredients);
    writeFridgeItemsInTx(db, state.fridgeItems);
    writeRecipesInTx(db, state.recipes.length > 0 ? state.recipes : INITIAL_RECIPES);
    writeRecipeVideosInTx(
      db,
      state.recipeVideos.length > 0 ? state.recipeVideos : RECIPE_VIDEO_CATALOG
    );
    writeMoodTagsInTx(db, state.moodTags);
    writeHomeFilterTagsInTx(db, state.homeFilterTags);
    writeCheckInsInTx(db, state.checkIns);
    writePostsInTx(db, state.posts);
    writeChallengesInTx(db, state.challenges);
    writeCreativesInTx(db, state.creatives);
    writeSeasonalDishesInTx(db, state.seasonalDishes);
    writeRestaurantsInTx(db, state.restaurants);
    writeOrdersInTx(db, state.orders);
    writeDraftsInTx(db, state.drafts);
    writeFavoritesLikesInTx(db, state.favorites, state.likes);
    writeChatMessagesInTx(db, state.chatMessages);

    writeKvInTx(db, 'theme_id', state.themeId);
    writeKvInTx(db, 'ui_style_id', state.uiStyleId);
    writeKvInTx(db, 'recent_recipe_ids', state.recentRecipeIds);
    writeKvInTx(db, 'basket_names', state.basketNames);
    writeKvInTx(db, 'active_meal_plans', state.activeMealPlans);
    writeKvInTx(db, 'saved_meal_plans', state.savedMealPlanRecords);
    writeKvInTx(db, 'notifications', state.notifications);
    writeKvInTx(db, 'cart', state.cart);
  }, false);

  setSqliteMigrationFlag(migrated);
}

function readKvValue<T>(key: string, fallback: T): T {
  const rows = queryAll<{ v_json: string }>('SELECT v_json FROM kv_store WHERE k = ? LIMIT 1;', [
    key,
  ]);
  if (rows.length === 0) return fallback;
  return safeJsonParse<T>(rows[0].v_json, fallback);
}

export function readHydratedState(fallback: HydratedAppState): HydratedAppState {
  // 1. 主题与风格
  const rawTheme = readKvValue<string>('theme_id', fallback.themeId);
  const themeId = THEMES.some((t) => t.id === rawTheme)
    ? (rawTheme as ThemeId)
    : fallback.themeId;

  const rawStyle = readKvValue<string>('ui_style_id', fallback.uiStyleId);
  const uiStyleId = UI_STYLES.some((s) => s.id === rawStyle)
    ? (rawStyle as UiStyleId)
    : fallback.uiStyleId;

  // 2. 用户画像
  const profileRows = queryAll<Record<string, SqlValue>>('SELECT * FROM user_profile LIMIT 1;');
  const pRow = profileRows[0];
  const profile: UserProfile = pRow
    ? {
        id: String(pRow.id ?? DEFAULT_USER_PROFILE.id),
        onboarded: Number(pRow.onboarded ?? 0) === 1,
        nickname: String(pRow.nickname ?? DEFAULT_USER_PROFILE.nickname),
        avatarEmoji: String(pRow.avatar_emoji ?? DEFAULT_USER_PROFILE.avatarEmoji),
        bio: String(pRow.bio ?? DEFAULT_USER_PROFILE.bio),
        persona: String(pRow.persona ?? DEFAULT_USER_PROFILE.persona) as UserProfile['persona'],
        spiceLevel: String(pRow.spice_level ?? DEFAULT_USER_PROFILE.spiceLevel) as SpiceLevel,
        saltLevel: String(pRow.salt_level ?? DEFAULT_USER_PROFILE.saltLevel) as SaltLevel,
        dietGoal: String(pRow.diet_goal ?? DEFAULT_USER_PROFILE.dietGoal) as DietGoal,
        dislikes: safeJsonParse<string[]>(pRow.dislikes_json, DEFAULT_USER_PROFILE.dislikes),
        defaultServings: Number(pRow.default_servings ?? DEFAULT_USER_PROFILE.defaultServings),
        city: String(pRow.city ?? DEFAULT_USER_PROFILE.city),
        followingCount: Number(pRow.following_count ?? 0),
        followersCount: Number(pRow.followers_count ?? 0),
        friendsCount: Number(pRow.friends_count ?? 0),
        friends: safeJsonParse(pRow.friends_json, DEFAULT_USER_PROFILE.friends),
        showcaseItems: safeJsonParse(pRow.showcase_items_json, DEFAULT_USER_PROFILE.showcaseItems),
        apiBaseUrl: String(pRow.api_base_url ?? ''),
        apiKey: String(pRow.api_key ?? ''),
        apiModel: String(pRow.api_model ?? 'gpt-4o-mini'),
      }
    : fallback.profile;

  // 3. 自定义食材
  const customIngRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM ingredients WHERE is_custom = 1 ORDER BY sort_order ASC;'
  );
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

  // 4. 我的冰箱
  const fridgeRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM fridge_items ORDER BY sort_order ASC;'
  );
  const fridgeItems: FridgeItem[] =
    fridgeRows.length > 0 || isSqliteSeededFlag()
      ? fridgeRows.map((row) => ({
          id: String(row.id),
          ingredientId: row.ingredient_id ? String(row.ingredient_id) : undefined,
          name: String(row.name),
          category: String(row.category) as IngredientCategory,
          emoji: String(row.emoji),
          quantity: row.quantity ? String(row.quantity) : undefined,
          remainingDays: Number(row.remaining_days ?? 3),
          inputType: (String(row.input_type ?? 'fresh') === 'seasoning'
            ? 'seasoning'
            : 'fresh') as FridgeItem['inputType'],
          productionDate: row.production_date ? String(row.production_date) : undefined,
          shelfLifeDays:
            row.shelf_life_days !== null && row.shelf_life_days !== undefined
              ? Number(row.shelf_life_days)
              : undefined,
          addedAt: String(row.added_at ?? '刚刚'),
        }))
      : fallback.fridgeItems;

  // 5. 食谱 + 用料 + 步骤
  const recipeRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM recipes ORDER BY sort_order ASC;'
  );
  const recipeIngRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM recipe_ingredients ORDER BY recipe_id ASC, sort_order ASC;'
  );
  const recipeStepRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM recipe_steps ORDER BY recipe_id ASC, step_number ASC;'
  );

  const ingByRecipe = new Map<string, RecipeIngredient[]>();
  for (const row of recipeIngRows) {
    const rid = String(row.recipe_id);
    const list = ingByRecipe.get(rid) ?? [];
    list.push({
      name: String(row.name),
      baseAmount: Number(row.base_amount ?? 0),
      unit: String(row.unit ?? 'g'),
      friendlyUnit: String(row.friendly_unit ?? '份'),
      friendlyPerBase: Number(row.friendly_per_base ?? 1),
      isSeasoning: Number(row.is_seasoning ?? 0) === 1,
      note: row.note ? String(row.note) : undefined,
    });
    ingByRecipe.set(rid, list);
  }

  const stepsByRecipe = new Map<string, RecipeStep[]>();
  for (const row of recipeStepRows) {
    const rid = String(row.recipe_id);
    const list = stepsByRecipe.get(rid) ?? [];
    list.push({
      stepNumber: Number(row.step_number ?? 1),
      title: String(row.title),
      detail: String(row.detail),
      brief: String(row.brief),
      durationSec:
        row.duration_sec !== null && row.duration_sec !== undefined
          ? Number(row.duration_sec)
          : undefined,
      warning: row.warning ? String(row.warning) : undefined,
      tip: row.tip ? String(row.tip) : undefined,
    });
    stepsByRecipe.set(rid, list);
  }

  const recipes: Recipe[] =
    recipeRows.length > 0
      ? recipeRows.map((row) => {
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
            audience: safeJsonParse(row.audience_json, []),
            flavors: safeJsonParse(row.flavors_json, []),
            spiceLevel: String(row.spice_level ?? '不辣') as SpiceLevel,
            moods: safeJsonParse<MoodType[]>(row.moods_json, []),
            baseServings: Number(row.base_servings ?? 2),
            tags: safeJsonParse<string[]>(row.tags_json, []),
            ingredients: ingByRecipe.get(rid) ?? [],
            steps: stepsByRecipe.get(rid) ?? [],
            likes: Number(row.likes ?? 0),
            cookedCount: Number(row.cooked_count ?? 0),
            isSeasonal: Number(row.is_seasonal ?? 0) === 1,
            city: row.city ? String(row.city) : undefined,
            chefTip: String(row.chef_tip ?? ''),
          };
        })
      : INITIAL_RECIPES;

  // 6. 做菜视频
  const videoRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM recipe_videos ORDER BY sort_order ASC;'
  );
  const recipeVideos: RecipeVideoItem[] =
    videoRows.length > 0
      ? videoRows.map((row) => ({
          id: String(row.id),
          recipeId: String(row.recipe_id),
          title: String(row.title),
          kind: (String(row.kind) === 'bilibili' ? 'bilibili' : 'mp4') as RecipeVideoKind,
          url: String(row.url),
          bvid: row.bvid ? String(row.bvid) : undefined,
          sourceRepo: String(row.source_repo ?? ''),
          author: String(row.author ?? ''),
          durationLabel: String(row.duration_label ?? ''),
          tags: safeJsonParse<string[]>(row.tags_json, []),
        }))
      : RECIPE_VIDEO_CATALOG;

  // 7. 心情标签 & 首页筛选标签
  const moodRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM mood_tags ORDER BY sort_order ASC;'
  );
  const moodTags: MoodTagItem[] =
    moodRows.length > 0
      ? moodRows.map((row) => ({
          id: String(row.id),
          label: String(row.label),
          hint: String(row.hint),
          keywords: safeJsonParse<string[]>(row.keywords_json, []),
          moodKey: row.mood_key ? (String(row.mood_key) as MoodType) : undefined,
          isCustom: Number(row.is_custom ?? 0) === 1,
        }))
      : DEFAULT_MOOD_TAGS;

  const homeFilterRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM home_filter_tags ORDER BY sort_order ASC;'
  );
  const homeFilterTags: HomeFilterTag[] =
    homeFilterRows.length > 0
      ? homeFilterRows.map((row) => ({
          id: String(row.id),
          label: String(row.label),
          group: String(row.group_name) as HomeFilterGroup,
          keywords: safeJsonParse<string[]>(row.keywords_json, []),
          routeTarget: row.route_target
            ? (String(row.route_target) as HomeFilterRouteTarget)
            : undefined,
          isCustom: Number(row.is_custom ?? 0) === 1,
        }))
      : DEFAULT_HOME_FILTER_TAGS;

  // 8. 打卡记录
  const checkInRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM check_ins ORDER BY sort_order ASC;'
  );
  const checkIns: CheckInRecord[] =
    checkInRows.length > 0 || isSqliteSeededFlag()
      ? checkInRows.map((row) => ({
          id: String(row.id),
          recipeId: String(row.recipe_id),
          recipeName: String(row.recipe_name),
          art: String(row.art) as FoodArtKind,
          imageUrl: row.image_url ? String(row.image_url) : undefined,
          note: String(row.note),
          moodEmoji: String(row.mood_emoji ?? '🎉'),
          createdAt: String(row.created_at),
        }))
      : INITIAL_CHECKINS;

  // 9. 社区动态
  const postRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM community_posts ORDER BY sort_order ASC;'
  );
  const posts: CommunityPost[] =
    postRows.length > 0
      ? normalizePosts(
          postRows.map((row) => ({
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
            tags: safeJsonParse<string[]>(row.tags_json, []),
            recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
            challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
            likes: Number(row.likes ?? 0),
            comments: safeJsonParse(row.comments_json, []),
            createdAt: String(row.created_at),
            encouragementBadge: row.encouragement_badge
              ? String(row.encouragement_badge)
              : undefined,
            isMine: Number(row.is_mine ?? 0) === 1,
          }))
        )
      : INITIAL_POSTS;

  // 10. 挑战 / 创意 / 时令 / 店铺
  const challengeRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM challenges ORDER BY sort_order ASC;'
  );
  const challenges: Challenge[] =
    challengeRows.length > 0
      ? challengeRows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          subtitle: String(row.subtitle),
          description: String(row.description),
          rules: String(row.rules),
          isOfficial: Number(row.is_official ?? 0) === 1,
          author: String(row.author),
          participants: Number(row.participants ?? 0),
          likes: Number(row.likes ?? 0),
          prizes: safeJsonParse<string[]>(row.prizes_json, []),
          joined: Number(row.joined ?? 0) === 1,
          art: String(row.art) as FoodArtKind,
          tag: String(row.tag),
          endDate: String(row.end_date),
        }))
      : INITIAL_CHALLENGES;

  const creativeRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM creatives ORDER BY sort_order ASC;'
  );
  const creatives: CreativeItem[] =
    creativeRows.length > 0
      ? normalizeCreatives(
          creativeRows.map((row) => ({
            id: String(row.id),
            category: String(row.category) as CreativeCategory,
            subCategory: row.sub_category ? String(row.sub_category) : undefined,
            title: String(row.title),
            author: String(row.author),
            authorAvatar: String(row.author_avatar),
            summary: String(row.summary),
            ingredients: safeJsonParse<string[]>(row.ingredients_json, []),
            steps: safeJsonParse<string[]>(row.steps_json, []),
            art: String(row.art) as FoodArtKind,
            isPaid: Number(row.is_paid ?? 0) === 1,
            price:
              row.price !== null && row.price !== undefined ? Number(row.price) : undefined,
            unlocked: Number(row.unlocked ?? 0) === 1,
            likes: Number(row.likes ?? 0),
            learners: Number(row.learners ?? 0),
            tags: safeJsonParse<string[]>(row.tags_json, []),
            recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
          }))
        )
      : INITIAL_CREATIVES;

  const seasonalRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM seasonal_dishes ORDER BY sort_order ASC;'
  );
  const seasonalDishes: SeasonalDish[] =
    seasonalRows.length > 0
      ? normalizeSeasonalDishes(
          seasonalRows.map((row) => ({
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
            comments: safeJsonParse(row.comments_json, []),
          }))
        )
      : INITIAL_SEASONAL_DISHES;

  const restaurantRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM restaurants ORDER BY sort_order ASC;'
  );
  const restaurants: RestaurantSpot[] =
    restaurantRows.length > 0
      ? restaurantRows.map((row) => ({
          id: String(row.id),
          dishId: String(row.dish_id),
          name: String(row.name),
          distance: String(row.distance),
          rating: Number(row.rating ?? 4.8),
          pricePerPerson: Number(row.price_per_person ?? 45),
          address: String(row.address),
          highlight: String(row.highlight),
          recommendedBy: row.recommended_by ? String(row.recommended_by) : undefined,
        }))
      : INITIAL_RESTAURANTS;

  // 11. 订单与草稿
  const orderRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM orders ORDER BY sort_order ASC;'
  );
  const orders: OrderItem[] = orderRows.map((row) => ({
    id: String(row.id),
    items: safeJsonParse<CartItem[]>(row.items_json, []),
    total: Number(row.total ?? 0),
    status: String(row.status ?? '已下单') as OrderItem['status'],
    createdAt: String(row.created_at),
  }));

  const draftRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM drafts ORDER BY sort_order ASC;'
  );
  const drafts: DraftItem[] =
    draftRows.length > 0 || isSqliteSeededFlag()
      ? draftRows.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          content: String(row.content),
          tags: safeJsonParse<string[]>(row.tags_json, []),
          art: String(row.art) as FoodArtKind,
          imageUrl: row.image_url ? String(row.image_url) : undefined,
          challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
          savedAt: String(row.saved_at),
        }))
      : INITIAL_DRAFTS;

  // 12. 收藏与点赞
  const favLikeRows = queryAll<Record<string, SqlValue>>(
    'SELECT kind, category, target_id FROM favorites_likes ORDER BY sort_order ASC;'
  );
  const favorites: FavoriteBucket = { notes: [], recipes: [], challenges: [], mealPlans: [] };
  const likes: FavoriteBucket = { notes: [], recipes: [], challenges: [], mealPlans: [] };
  for (const row of favLikeRows) {
    const kind = String(row.kind);
    const cat = String(row.category) as FavoriteCategory;
    const tid = String(row.target_id);
    if (kind === 'favorite' && favorites[cat]) {
      favorites[cat].push(tid);
    } else if (kind === 'like' && likes[cat]) {
      likes[cat].push(tid);
    }
  }

  // 13. 小厨对话
  const chatRows = queryAll<Record<string, SqlValue>>(
    'SELECT * FROM chat_messages ORDER BY sort_order ASC;'
  );
  const chatMessages: ChatMessage[] =
    chatRows.length > 0
      ? chatRows.map((row) => ({
          id: String(row.id),
          role: (String(row.role) === 'user' ? 'user' : 'assistant') as ChatMessage['role'],
          content: String(row.content),
          timestamp: String(row.timestamp),
          recommendedRecipeIds: row.recommended_recipe_ids_json
            ? safeJsonParse<string[]>(row.recommended_recipe_ids_json, [])
            : undefined,
          imageLabel: row.image_label ? String(row.image_label) : undefined,
        }))
      : fallback.chatMessages;

  // 14. kv_store 复杂状态
  const recentRecipeIds = readKvValue<string[]>('recent_recipe_ids', fallback.recentRecipeIds);
  const basketNames = readKvValue<string[]>('basket_names', fallback.basketNames);
  const activeMealPlans = readKvValue<Record<FitnessGoalType, DailyMealPlan>>(
    'active_meal_plans',
    fallback.activeMealPlans
  );
  const savedMealPlanRecords = readKvValue<Record<string, DailyMealPlan>>(
    'saved_meal_plans',
    fallback.savedMealPlanRecords
  );
  const notifications = readKvValue<NotificationItem[]>(
    'notifications',
    INITIAL_NOTIFICATIONS
  );
  const cart = readKvValue<CartItem[]>('cart', fallback.cart);

  return {
    themeId,
    uiStyleId,
    profile,
    customIngredients,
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
    restaurants,
    posts,
    notifications,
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

function isSqliteSeededFlag(): boolean {
  const rows = queryAll<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = 'seeded' LIMIT 1;"
  );
  return rows[0]?.value === '1';
}

export async function bootstrapSqliteData(defaults: HydratedAppState): Promise<HydratedAppState> {
  await initSqliteEngine();

  if (!isSqliteSeededFlag()) {
    const { state, migrated } = buildMigratedStateFromLegacy(defaults);
    seedFullDatabase(state, migrated);
    await flushSqliteToIndexedDB();
    return readHydratedState(state);
  }

  // 若已有旧版库但缺少内置种子表（如升级后首次引入 recipe_videos），补充种子
  const videoCountRow = queryAll<{ c: number }>('SELECT COUNT(*) AS c FROM recipe_videos;');
  const recipeCountRow = queryAll<{ c: number }>('SELECT COUNT(*) AS c FROM recipes;');
  const ingCountRow = queryAll<{ c: number }>('SELECT COUNT(*) AS c FROM ingredients;');

  let patched = false;
  if (Number(videoCountRow[0]?.c ?? 0) === 0 && RECIPE_VIDEO_CATALOG.length > 0) {
    runTransaction((db) => {
      writeRecipeVideosInTx(db, RECIPE_VIDEO_CATALOG);
    }, false);
    patched = true;
  }
  if (Number(recipeCountRow[0]?.c ?? 0) === 0) {
    runTransaction((db) => {
      writeRecipesInTx(db, INITIAL_RECIPES);
    }, false);
    patched = true;
  }
  if (Number(ingCountRow[0]?.c ?? 0) === 0) {
    runTransaction((db) => {
      writeIngredientsInTx(db, INITIAL_INGREDIENTS, []);
    }, false);
    patched = true;
  }
  if (patched) {
    await flushSqliteToIndexedDB();
  } else {
    emitSqliteStatus();
  }

  return readHydratedState(defaults);
}

// 增量同步写入方法（仅当 SQLite 已就绪时执行）

export function syncThemeAndStyleToDb(themeId: ThemeId, uiStyleId: UiStyleId): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeKvInTx(db, 'theme_id', themeId);
    writeKvInTx(db, 'ui_style_id', uiStyleId);
  });
}

export function syncProfileToDb(profile: UserProfile): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeUserProfileInTx(db, profile);
  });
}

export function syncCustomIngredientsToDb(customIngredients: Ingredient[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeIngredientsInTx(db, INITIAL_INGREDIENTS, customIngredients);
  });
}

export function syncFridgeItemsToDb(items: FridgeItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeFridgeItemsInTx(db, items);
  });
}

export function syncMoodTagsToDb(tags: MoodTagItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeMoodTagsInTx(db, tags);
  });
}

export function syncHomeFilterTagsToDb(tags: HomeFilterTag[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeHomeFilterTagsInTx(db, tags);
  });
}

export function syncCheckInsToDb(items: CheckInRecord[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeCheckInsInTx(db, items);
  });
}

export function syncPostsToDb(posts: CommunityPost[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writePostsInTx(db, posts);
  });
}

export function syncChallengesToDb(items: Challenge[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeChallengesInTx(db, items);
  });
}

export function syncCreativesToDb(items: CreativeItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeCreativesInTx(db, items);
  });
}

export function syncSeasonalDishesToDb(items: SeasonalDish[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeSeasonalDishesInTx(db, items);
  });
}

export function syncRestaurantsToDb(items: RestaurantSpot[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeRestaurantsInTx(db, items);
  });
}

export function syncOrdersToDb(items: OrderItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeOrdersInTx(db, items);
  });
}

export function syncDraftsToDb(items: DraftItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeDraftsInTx(db, items);
  });
}

export function syncFavoritesLikesToDb(favorites: FavoriteBucket, likes: FavoriteBucket): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeFavoritesLikesInTx(db, favorites, likes);
  });
}

export function syncChatMessagesToDb(items: ChatMessage[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeChatMessagesInTx(db, items);
  });
}

export function syncRecipeVideosToDb(items: RecipeVideoItem[]): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeRecipeVideosInTx(db, items);
  });
}

export function syncKvToDb(key: string, value: unknown): void {
  if (!isSqliteReady()) return;
  runTransaction((db) => {
    writeKvInTx(db, key, value);
  });
}
