import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import type {
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CreativeItem,
  DailyMealPlan,
  DraftItem,
  FavoriteBucket,
  FitnessGoalType,
  FridgeItem,
  HomeFilterTag,
  Ingredient,
  MealOption,
  MealSlot,
  MoodTagItem,
  NotificationItem,
  Recipe,
  RecipeVideoItem,
  RestaurantSpot,
  SeasonalDish,
  UserProfile,
} from '../types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface SeedCatalog {
  DEFAULT_USER_PROFILE: UserProfile;
  DEFAULT_MOOD_TAGS: MoodTagItem[];
  DEFAULT_HOME_FILTER_TAGS: HomeFilterTag[];
  FITNESS_GOAL_META: Record<FitnessGoalType, { title: string }>;
  FITNESS_MEAL_POOL: Record<FitnessGoalType, Record<MealSlot, MealOption[]>>;
  INITIAL_INGREDIENTS: Ingredient[];
  INITIAL_RECIPES: Recipe[];
  RECIPE_VIDEO_CATALOG: RecipeVideoItem[];
  INITIAL_FRIDGE_ITEMS: FridgeItem[];
  INITIAL_CHALLENGES: Challenge[];
  INITIAL_CREATIVES: CreativeItem[];
  INITIAL_SEASONAL_DISHES: SeasonalDish[];
  INITIAL_RESTAURANTS: RestaurantSpot[];
  INITIAL_POSTS: CommunityPost[];
  INITIAL_NOTIFICATIONS: NotificationItem[];
  INITIAL_DRAFTS: DraftItem[];
  INITIAL_CHECKINS: CheckInRecord[];
}

let cachedCatalog: SeedCatalog | null = null;

export function getSeedCatalog(): SeedCatalog {
  if (cachedCatalog) return cachedCatalog;
  const localPath = path.join(__dirname, 'seedCatalog.json');
  const fallbackPath = path.resolve(__dirname, '../../src/db/seedCatalog.json');
  const targetPath = fs.existsSync(localPath) ? localPath : fallbackPath;
  if (!fs.existsSync(targetPath)) {
    throw new Error(`seedCatalog.json not found at ${targetPath}. Run npm run sync-seed first.`);
  }
  const raw = fs.readFileSync(targetPath, 'utf8');
  cachedCatalog = JSON.parse(raw) as SeedCatalog;
  return cachedCatalog;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function buildPlan(
  goal: FitnessGoalType,
  variantIndex = 0,
  existingId?: string
): DailyMealPlan {
  const catalog = getSeedCatalog();
  const pool = catalog.FITNESS_MEAL_POOL[goal];
  const pick = (slot: MealSlot, offset: number): MealOption => {
    const list = pool[slot];
    return list[(variantIndex + offset) % list.length];
  };
  const breakfast = pick('breakfast', 0);
  const lunch = pick('lunch', 1);
  const snack = pick('snack', 2);
  const dinner = pick('dinner', 0);
  const totalCalories = breakfast.calories + lunch.calories + snack.calories + dinner.calories;
  return {
    id: existingId ?? `plan-${goal}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    goal,
    title: catalog.FITNESS_GOAL_META[goal].title,
    meals: { breakfast, lunch, snack, dinner },
    totalCalories,
    createdAt: new Date().toLocaleDateString('zh-CN'),
  };
}

export function buildInitialMealPlans(userId: string): Record<FitnessGoalType, DailyMealPlan> {
  return {
    'fat-loss': buildPlan('fat-loss', 0, `plan-fat-loss-${userId}`),
    'muscle-gain': buildPlan('muscle-gain', 0, `plan-muscle-gain-${userId}`),
    maintain: buildPlan('maintain', 0, `plan-maintain-${userId}`),
  };
}

export const WELCOME_CHAT_MESSAGE: ChatMessage = {
  id: 'msg-welcome',
  role: 'assistant',
  content:
    '嗨！我是你的专属做饭搭子「小厨」👨‍🍳 无论是冰箱余料不知道怎么搭、心情想吃点治愈的，还是怕炒菜油溅、拿不准调料用量，随时问我哦～',
  timestamp: '刚刚',
  recommendedRecipeIds: ['r-tomato-egg', 'r-chicken-grain-bowl'],
};

const DEMO_FAVORITES: FavoriteBucket = {
  notes: ['post-1'],
  recipes: ['r-tomato-egg', 'r-chicken-grain-bowl'],
  challenges: ['ch-autumn'],
  mealPlans: [],
};

const DEMO_LIKES: FavoriteBucket = {
  notes: ['post-1', 'post-4'],
  recipes: ['r-tomato-egg'],
  challenges: ['ch-autumn'],
  mealPlans: [],
};

export function seedCatalogAndDemoIfNeeded(db: DatabaseSync): void {
  const seededRow = db
    .prepare("SELECT value FROM app_meta WHERE key = 'catalog_seeded' LIMIT 1;")
    .get() as { value: string } | undefined;

  if (seededRow?.value === '1') {
    const demoExists = db
      .prepare("SELECT id FROM users WHERE username = 'demo' LIMIT 1;")
      .get() as { id: string } | undefined;
    if (!demoExists) {
      createDemoUser(db);
    }
    return;
  }

  const catalog = getSeedCatalog();
  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. 系统食材（252+）
    const ingStmt = db.prepare(
      `INSERT OR REPLACE INTO ingredients (
        id, user_id, name, category, emoji, default_shelf_days, unit,
        nutrition_hint, related_recipe_ids_json, is_custom, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?);`
    );
    catalog.INITIAL_INGREDIENTS.forEach((item, idx) => {
      ingStmt.run(
        item.id,
        item.name,
        item.category,
        item.emoji,
        item.defaultShelfDays,
        item.unit,
        item.nutritionHint,
        JSON.stringify(item.relatedRecipeIds ?? []),
        idx
      );
    });

    // 2. 食谱 + 用料 + 步骤
    const recipeStmt = db.prepare(
      `INSERT OR REPLACE INTO recipes (
        id, name, subtitle, art, calories, protein, carbs, fat,
        cook_time, difficulty, cook_method, audience_json, flavors_json,
        spice_level, moods_json, base_servings, tags_json, likes, cooked_count,
        is_seasonal, city, chef_tip, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    const rIngStmt = db.prepare(
      `INSERT INTO recipe_ingredients (
        recipe_id, sort_order, name, base_amount, unit,
        friendly_unit, friendly_per_base, is_seasoning, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    const rStepStmt = db.prepare(
      `INSERT INTO recipe_steps (
        recipe_id, step_number, title, detail, brief, duration_sec, warning, tip
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`
    );

    catalog.INITIAL_RECIPES.forEach((recipe, rIdx) => {
      recipeStmt.run(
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
        rIdx
      );
      recipe.ingredients.forEach((ing, iIdx) => {
        rIngStmt.run(
          recipe.id,
          iIdx,
          ing.name,
          ing.baseAmount,
          ing.unit,
          ing.friendlyUnit,
          ing.friendlyPerBase,
          ing.isSeasoning ? 1 : 0,
          ing.note ?? null
        );
      });
      recipe.steps.forEach((step) => {
        rStepStmt.run(
          recipe.id,
          step.stepNumber,
          step.title,
          step.detail,
          step.brief,
          step.durationSec ?? null,
          step.warning ?? null,
          step.tip ?? null
        );
      });
    });

    // 3. 视频目录
    const videoStmt = db.prepare(
      `INSERT OR REPLACE INTO recipe_videos (
        id, recipe_id, title, kind, url, bvid, source_repo,
        author, duration_label, tags_json, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.RECIPE_VIDEO_CATALOG.forEach((v, idx) => {
      videoStmt.run(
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
        idx
      );
    });

    // 4. 挑战赛
    const chStmt = db.prepare(
      `INSERT OR REPLACE INTO challenges (
        id, created_by_user_id, title, subtitle, description, rules, is_official, author,
        participants, likes, prizes_json, art, tag, end_date, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_CHALLENGES.forEach((ch, idx) => {
      chStmt.run(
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
        ch.art,
        ch.tag,
        ch.endDate,
        idx
      );
    });

    // 5. 创意广场
    const crStmt = db.prepare(
      `INSERT OR REPLACE INTO creatives (
        id, created_by_user_id, category, sub_category, title, author, author_avatar, summary,
        ingredients_json, steps_json, art, is_paid, price,
        likes, learners, tags_json, recipe_id, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_CREATIVES.forEach((c, idx) => {
      crStmt.run(
        c.id,
        c.category,
        c.subCategory ?? null,
        c.title,
        c.author,
        c.authorAvatar,
        c.summary,
        JSON.stringify(c.ingredients ?? []),
        JSON.stringify(c.steps ?? []),
        c.art,
        c.isPaid ? 1 : 0,
        c.price ?? null,
        c.likes,
        c.learners,
        JSON.stringify(c.tags ?? []),
        c.recipeId ?? null,
        idx
      );
    });

    // 6. 时令风味与好店
    const sdStmt = db.prepare(
      `INSERT OR REPLACE INTO seasonal_dishes (
        id, created_by_user_id, city, season, season_key, name, description, is_official,
        author, art, image_url, recipe_id, tags_json, likes, comments_json, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_SEASONAL_DISHES.forEach((d, idx) => {
      sdStmt.run(
        d.id,
        d.city,
        d.season,
        d.seasonKey ?? null,
        d.name,
        d.description,
        d.isOfficial ? 1 : 0,
        d.author ?? null,
        d.art,
        d.imageUrl ?? null,
        d.recipeId ?? null,
        JSON.stringify(d.tags ?? []),
        d.likes,
        JSON.stringify(d.comments ?? []),
        idx
      );
    });

    const restStmt = db.prepare(
      `INSERT OR REPLACE INTO restaurants (
        id, created_by_user_id, dish_id, name, distance, rating, price_per_person,
        address, highlight, recommended_by, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_RESTAURANTS.forEach((r, idx) => {
      restStmt.run(
        r.id,
        r.dishId,
        r.name,
        r.distance,
        r.rating,
        r.pricePerPerson,
        r.address,
        r.highlight,
        r.recommendedBy ?? null,
        idx
      );
    });

    // 7. 预置社区达人账号 & 社区帖子
    const npcUserStmt = db.prepare(
      `INSERT OR IGNORE INTO users (id, username, password_hash, created_at)
       VALUES (?, ?, '!locked-npc', ?);`
    );
    const postStmt = db.prepare(
      `INSERT OR REPLACE INTO community_posts (
        id, author, author_id, author_avatar, is_followed, city, title, content,
        art, image_url, tags_json, recipe_id, challenge_id, likes, comments_json,
        created_at, encouragement_badge, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_POSTS.forEach((p, idx) => {
      npcUserStmt.run(p.authorId, `npc_${p.authorId}`, nowIso());
      postStmt.run(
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
        idx
      );
    });

    // 8. 演示账号 demo / 123456 (onboarded: true)
    createDemoUser(db);

    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('catalog_seeded', '1', ?);"
    ).run(nowIso());

    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }
}

function createDemoUser(db: DatabaseSync): void {
  const catalog = getSeedCatalog();
  const demoId = 'user-demo';
  const hash = bcrypt.hashSync('123456', 10);
  db.prepare(
    `INSERT OR IGNORE INTO users (id, username, password_hash, created_at)
     VALUES (?, 'demo', ?, ?);`
  ).run(demoId, hash, nowIso());

  const existingProfile = db
    .prepare('SELECT user_id FROM user_profiles WHERE user_id = ? LIMIT 1;')
    .get(demoId);
  if (!existingProfile) {
    seedUserStarterData(db, demoId, {
      nickname: catalog.DEFAULT_USER_PROFILE.nickname,
      onboarded: true,
      isDemo: true,
    });
  }
}

export function seedUserStarterData(
  db: DatabaseSync,
  userId: string,
  options: { nickname?: string; onboarded?: boolean; isDemo?: boolean } = {}
): void {
  const catalog = getSeedCatalog();
  const baseProfile = catalog.DEFAULT_USER_PROFILE;
  const nickname = options.nickname?.trim() || baseProfile.nickname;
  const onboarded = options.onboarded ? 1 : 0;
  const profileId = options.isDemo ? baseProfile.id : `ZF-${userId.slice(-6).toUpperCase()}`;

  db.prepare(
    `INSERT OR REPLACE INTO user_profiles (
      user_id, profile_id, onboarded, nickname, avatar_emoji, bio, persona,
      spice_level, salt_level, diet_goal, dislikes_json, default_servings,
      city, following_count, followers_count, friends_count,
      friends_json, showcase_items_json, api_base_url, api_key, api_model, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?);`
  ).run(
    userId,
    profileId,
    onboarded,
    nickname,
    baseProfile.avatarEmoji,
    baseProfile.bio,
    baseProfile.persona,
    baseProfile.spiceLevel,
    baseProfile.saltLevel,
    baseProfile.dietGoal,
    JSON.stringify(baseProfile.dislikes ?? []),
    baseProfile.defaultServings,
    baseProfile.city,
    options.isDemo ? baseProfile.followingCount : 0,
    options.isDemo ? baseProfile.followersCount : 0,
    options.isDemo ? baseProfile.friendsCount : 1,
    JSON.stringify(baseProfile.friends ?? []),
    JSON.stringify(options.isDemo ? baseProfile.showcaseItems : []),
    config.aiModel,
    nowIso()
  );

  // Mood tags
  const moodStmt = db.prepare(
    `INSERT OR REPLACE INTO mood_tags (
      id, user_id, label, hint, keywords_json, mood_key, is_custom, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`
  );
  catalog.DEFAULT_MOOD_TAGS.forEach((t, idx) => {
    moodStmt.run(
      t.id,
      userId,
      t.label,
      t.hint,
      JSON.stringify(t.keywords ?? []),
      t.moodKey ?? null,
      t.isCustom ? 1 : 0,
      idx
    );
  });

  // Home filter tags
  const filterStmt = db.prepare(
    `INSERT OR REPLACE INTO home_filter_tags (
      id, user_id, label, group_name, keywords_json, route_target, is_custom, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`
  );
  catalog.DEFAULT_HOME_FILTER_TAGS.forEach((t, idx) => {
    filterStmt.run(
      t.id,
      userId,
      t.label,
      t.group,
      JSON.stringify(t.keywords ?? []),
      t.routeTarget ?? null,
      t.isCustom ? 1 : 0,
      idx
    );
  });

  // Starter fridge items
  const fridgeStmt = db.prepare(
    `INSERT OR REPLACE INTO fridge_items (
      id, user_id, ingredient_id, name, category, emoji, quantity,
      remaining_days, input_type, production_date, shelf_life_days, added_at, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  catalog.INITIAL_FRIDGE_ITEMS.forEach((item, idx) => {
    fridgeStmt.run(
      item.id,
      userId,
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
      idx
    );
  });

  // Recent recipes & basket
  const recentStmt = db.prepare(
    'INSERT OR REPLACE INTO user_recent_recipes (user_id, recipe_id, sort_order) VALUES (?, ?, ?);'
  );
  ['r-tomato-egg', 'r-chicken-grain-bowl'].forEach((rid, idx) => recentStmt.run(userId, rid, idx));

  const basketStmt = db.prepare(
    'INSERT OR REPLACE INTO user_basket_items (user_id, name, sort_order) VALUES (?, ?, ?);'
  );
  ['番茄', '鸡蛋'].forEach((name, idx) => basketStmt.run(userId, name, idx));

  // Starter meal plans
  const plans = buildInitialMealPlans(userId);
  const planStmt = db.prepare(
    `INSERT OR REPLACE INTO meal_plans (
      user_id, plan_id, goal, title, meals_json, total_calories, created_at, is_active, is_saved, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?);`
  );
  (['fat-loss', 'muscle-gain', 'maintain'] as FitnessGoalType[]).forEach((goal) => {
    const p = plans[goal];
    planStmt.run(
      userId,
      p.id,
      p.goal,
      p.title,
      JSON.stringify(p.meals),
      p.totalCalories,
      p.createdAt,
      goal === 'fat-loss' ? 1 : 0,
      nowIso()
    );
  });

  // Welcome chat message
  db.prepare(
    `INSERT OR REPLACE INTO chat_messages (
      id, user_id, role, content, timestamp, recommended_recipe_ids_json, image_label, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, 0);`
  ).run(
    WELCOME_CHAT_MESSAGE.id,
    userId,
    WELCOME_CHAT_MESSAGE.role,
    WELCOME_CHAT_MESSAGE.content,
    WELCOME_CHAT_MESSAGE.timestamp,
    JSON.stringify(WELCOME_CHAT_MESSAGE.recommendedRecipeIds ?? [])
  );

  // Notifications
  const notiStmt = db.prepare(
    `INSERT OR REPLACE INTO notifications (
      id, user_id, from_user, avatar, action, target_title, time, read, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );
  if (options.isDemo) {
    catalog.INITIAL_NOTIFICATIONS.forEach((n, idx) => {
      notiStmt.run(n.id, userId, n.fromUser, n.avatar, n.action, n.targetTitle, n.time, n.read ? 1 : 0, idx);
    });
  } else {
    notiStmt.run(
      'noti-welcome',
      userId,
      '小厨陪伴官',
      '👨‍🍳',
      '欢迎来到掌饭小厨',
      '“记下你的冰箱食材，让小厨陪你开启第一顿美味吧！”',
      '刚刚',
      0,
      0
    );
  }

  // Demo extras: check-ins, drafts, challenge joins, favorites/likes
  if (options.isDemo) {
    const chkStmt = db.prepare(
      `INSERT OR REPLACE INTO check_ins (
        id, user_id, recipe_id, recipe_name, art, image_url, note, mood_emoji, created_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_CHECKINS.forEach((c, idx) => {
      chkStmt.run(c.id, userId, c.recipeId, c.recipeName, c.art, c.imageUrl ?? null, c.note, c.moodEmoji, c.createdAt, idx);
    });

    const draftStmt = db.prepare(
      `INSERT OR REPLACE INTO drafts (
        id, user_id, title, content, tags_json, art, image_url, challenge_id, saved_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_DRAFTS.forEach((d, idx) => {
      draftStmt.run(
        d.id,
        userId,
        d.title,
        d.content,
        JSON.stringify(d.tags ?? []),
        d.art,
        d.imageUrl ?? null,
        d.challengeId ?? null,
        d.savedAt,
        idx
      );
    });

    const joinStmt = db.prepare(
      'INSERT OR REPLACE INTO challenge_joins (user_id, challenge_id, joined_at) VALUES (?, ?, ?);'
    );
    catalog.INITIAL_CHALLENGES.filter((c) => c.joined).forEach((c) => {
      joinStmt.run(userId, c.id, nowIso());
    });

    const favStmt = db.prepare(
      `INSERT OR IGNORE INTO favorites_likes (user_id, kind, category, target_id, sort_order)
       VALUES (?, ?, ?, ?, ?);`
    );
    const demoFavs: FavoriteBucket = {
      ...DEMO_FAVORITES,
      mealPlans: [plans['fat-loss'].id],
    };
    (['notes', 'recipes', 'challenges', 'mealPlans'] as const).forEach((cat) => {
      demoFavs[cat].forEach((tid, idx) => favStmt.run(userId, 'favorite', cat, tid, idx));
      DEMO_LIKES[cat].forEach((tid, idx) => favStmt.run(userId, 'like', cat, tid, idx));
    });
  }
}

export function resetUserPersonalData(db: DatabaseSync, userId: string, username: string): void {
  const userTables = [
    'user_profiles',
    'fridge_items',
    'user_recent_recipes',
    'user_basket_items',
    'mood_tags',
    'home_filter_tags',
    'meal_plans',
    'challenge_joins',
    'creative_unlocks',
    'check_ins',
    'orders',
    'cart_items',
    'drafts',
    'favorites_likes',
    'chat_messages',
    'notifications',
  ];
  for (const tbl of userTables) {
    db.prepare(`DELETE FROM ${tbl} WHERE user_id = ?;`).run(userId);
  }
  db.prepare('DELETE FROM ingredients WHERE user_id = ?;').run(userId);

  const isDemo = username === 'demo';
  const catalog = getSeedCatalog();
  seedUserStarterData(db, userId, {
    nickname: isDemo ? catalog.DEFAULT_USER_PROFILE.nickname : username,
    onboarded: isDemo,
    isDemo,
  });
}
