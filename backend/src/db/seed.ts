import type { SqlDb } from './database.js';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { formatChinaDate } from '../utils/timeFormat.js';
import seedCatalogJson from './seedCatalog.json' with { type: 'json' };
import type {
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CreativeItem,
  DailyMealPlan,
  DirectMessageThread,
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
  INITIAL_DM_THREADS?: DirectMessageThread[];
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
  cachedCatalog = seedCatalogJson as unknown as SeedCatalog;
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
    createdAt: formatChinaDate(),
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

const CURRENT_CATALOG_VERSION = '7';

const FALLBACK_DM_THREADS: DirectMessageThread[] = [
  {
    peerName: '厨房新手阿糯',
    peerAvatar: '🐣',
    peerColor: '#FDF1E8',
    lastMessage: '你放白糖是 1 小勺（约 5g）吗？我昨天试了真的巨下饭！',
    lastTime: '15分钟前',
    unreadCount: 1,
    messages: [
      {
        id: 'dm-seed-1',
        peerName: '厨房新手阿糯',
        peerAvatar: '🐣',
        sender: 'peer',
        content: '嗨！看你也在做番茄炒蛋～你放白糖是 1 小勺（约 5g）吗？我昨天试了真的巨下饭！',
        createdAt: '15分钟前',
        read: false,
      },
    ],
  },
  {
    peerName: '橘子汽水',
    peerAvatar: '🍊',
    peerColor: '#FDEFD9',
    lastMessage: '对对！下次打算再试试秋梨桂花茶，做好拍给你看～',
    lastTime: '42分钟前',
    unreadCount: 1,
    messages: [
      {
        id: 'dm-seed-2',
        peerName: '橘子汽水',
        peerAvatar: '🍊',
        sender: 'peer',
        content: '昨晚试了你收藏的贝贝南瓜烤板栗，出炉满屋子香甜味！',
        createdAt: '1小时前',
        read: true,
      },
      {
        id: 'dm-seed-3',
        peerName: '橘子汽水',
        peerAvatar: '🍊',
        sender: 'me',
        content: '哈哈太棒了，边角烤到微焦最好吃～',
        createdAt: '48分钟前',
        read: true,
      },
      {
        id: 'dm-seed-4',
        peerName: '橘子汽水',
        peerAvatar: '🍊',
        sender: 'peer',
        content: '对对！下次打算再试试秋梨桂花茶，做好拍给你看～',
        createdAt: '42分钟前',
        read: false,
      },
    ],
  },
  {
    peerName: '苏苏烘焙',
    peerAvatar: '🍰',
    peerColor: '#E8EFE3',
    lastMessage: '最近在研究无花果开心果乳酪挞，有空一起打卡呀！',
    lastTime: '昨天',
    unreadCount: 0,
    messages: [
      {
        id: 'dm-seed-5',
        peerName: '苏苏烘焙',
        peerAvatar: '🍰',
        sender: 'peer',
        content: '欢迎交流低糖甜品配方呀～最近在研究无花果开心果乳酪挞，有空一起打卡呀！',
        createdAt: '昨天',
        read: true,
      },
    ],
  },
];

export function seedStarterDirectMessages(db: SqlDb, userId: string): void {
  const existing = db
    .prepare('SELECT COUNT(*) AS c FROM direct_messages WHERE user_id = ?;')
    .get(userId) as { c: number } | undefined;
  if (Number(existing?.c ?? 0) > 0) return;

  const catalog = getSeedCatalog();
  const threads =
    catalog.INITIAL_DM_THREADS && catalog.INITIAL_DM_THREADS.length > 0
      ? catalog.INITIAL_DM_THREADS
      : FALLBACK_DM_THREADS;

  const stmt = db.prepare(
    `INSERT OR REPLACE INTO direct_messages (
      id, user_id, peer_name, peer_avatar, peer_color, sender, content, created_at, read, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
  );

  let order = 0;
  for (const thread of threads) {
    for (const msg of thread.messages) {
      stmt.run(
        msg.id,
        userId,
        thread.peerName,
        thread.peerAvatar,
        thread.peerColor,
        msg.sender,
        msg.content,
        msg.createdAt,
        msg.read ? 1 : 0,
        order++
      );
    }
  }
}

export function seedStarterUserFollows(db: SqlDb, userId: string): void {
  const existing = db
    .prepare('SELECT COUNT(*) AS c FROM user_follows WHERE user_id = ?;')
    .get(userId) as { c: number } | undefined;
  if (Number(existing?.c ?? 0) > 0) return;

  const catalog = getSeedCatalog();
  const stmt = db.prepare(
    'INSERT OR IGNORE INTO user_follows (user_id, target_author_id, created_at) VALUES (?, ?, ?);'
  );
  const now = nowIso();
  for (const post of catalog.INITIAL_POSTS) {
    if (post.isFollowed && post.authorId) {
      stmt.run(userId, post.authorId, now);
    }
  }
}

function syncSystemIngredients(db: SqlDb, catalog: SeedCatalog): void {
  const ingStmt = db.prepare(
    `INSERT INTO ingredients (
      id, user_id, name, category, emoji, default_shelf_days, unit,
      nutrition_hint, related_recipe_ids_json, is_custom, sort_order
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      category = excluded.category,
      emoji = excluded.emoji,
      default_shelf_days = excluded.default_shelf_days,
      unit = excluded.unit,
      nutrition_hint = excluded.nutrition_hint,
      related_recipe_ids_json = excluded.related_recipe_ids_json,
      sort_order = excluded.sort_order
    WHERE ingredients.user_id IS NULL;`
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
}

function syncSystemRecipes(db: SqlDb, catalog: SeedCatalog): void {
  const recipeStmt = db.prepare(
    `INSERT INTO recipes (
      id, name, subtitle, art, calories, protein, carbs, fat,
      cook_time, difficulty, cook_method, audience_json, flavors_json,
      spice_level, moods_json, base_servings, tags_json, likes, cooked_count,
      is_seasonal, city, chef_tip, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      subtitle = excluded.subtitle,
      art = excluded.art,
      calories = excluded.calories,
      protein = excluded.protein,
      carbs = excluded.carbs,
      fat = excluded.fat,
      cook_time = excluded.cook_time,
      difficulty = excluded.difficulty,
      cook_method = excluded.cook_method,
      audience_json = excluded.audience_json,
      flavors_json = excluded.flavors_json,
      spice_level = excluded.spice_level,
      moods_json = excluded.moods_json,
      base_servings = excluded.base_servings,
      tags_json = excluded.tags_json,
      is_seasonal = excluded.is_seasonal,
      city = excluded.city,
      chef_tip = excluded.chef_tip,
      sort_order = excluded.sort_order;`
  );
  const delIngStmt = db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?;');
  const delStepStmt = db.prepare('DELETE FROM recipe_steps WHERE recipe_id = ?;');
  const rIngStmt = db.prepare(
    `INSERT INTO recipe_ingredients (
      recipe_id, sort_order, name, base_amount, unit,
      friendly_unit, friendly_per_base, is_seasoning, note,
      spoon_count, spoon_type, gram_hint
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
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
    delIngStmt.run(recipe.id);
    delStepStmt.run(recipe.id);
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
        ing.note ?? null,
        ing.spoonCount ?? null,
        ing.spoonType ?? null,
        ing.gramHint ?? null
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
}

function syncSystemCreatives(db: SqlDb, catalog: SeedCatalog): void {
  const crStmt = db.prepare(
    `INSERT INTO creatives (
      id, created_by_user_id, category, sub_category, title, author, author_avatar, summary,
      ingredients_json, steps_json, art, is_paid, price,
      likes, learners, tags_json, recipe_id, video_url, sort_order
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      category = excluded.category,
      sub_category = excluded.sub_category,
      title = excluded.title,
      author = excluded.author,
      author_avatar = excluded.author_avatar,
      summary = excluded.summary,
      ingredients_json = excluded.ingredients_json,
      steps_json = excluded.steps_json,
      art = excluded.art,
      is_paid = excluded.is_paid,
      price = excluded.price,
      tags_json = excluded.tags_json,
      recipe_id = excluded.recipe_id,
      video_url = excluded.video_url,
      sort_order = excluded.sort_order
    WHERE creatives.created_by_user_id IS NULL;`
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
      c.videoUrl ?? null,
      idx
    );
  });
}

function syncSystemRecipeVideos(db: SqlDb, catalog: SeedCatalog): void {
  // 清理历史 B 站与旧版通用片段系统种子（保留管理员手动新增的自定义视频）
  db.prepare(
    "DELETE FROM recipe_videos WHERE id LIKE 'vid-bili-%' OR id IN ('vid-mp4-wok-stirfry', 'vid-mp4-simmer-pot', 'vid-mp4-prep-chop');"
  ).run();

  const videoStmt = db.prepare(
    `INSERT INTO recipe_videos (
      id, recipe_id, title, kind, url, bvid, source_repo,
      author, duration_label, tags_json, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      recipe_id = excluded.recipe_id,
      title = excluded.title,
      kind = excluded.kind,
      url = excluded.url,
      bvid = excluded.bvid,
      source_repo = excluded.source_repo,
      author = excluded.author,
      duration_label = excluded.duration_label,
      tags_json = excluded.tags_json,
      sort_order = excluded.sort_order;`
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
}

export function seedCatalogAndDemoIfNeeded(db: SqlDb): boolean {
  const seededRow = db
    .prepare("SELECT value FROM app_meta WHERE key = 'catalog_seeded' LIMIT 1;")
    .get() as { value: string } | undefined;

  if (seededRow?.value === '1') {
    let changed = false;
    const demoExists = db
      .prepare("SELECT id FROM users WHERE username = 'demo' LIMIT 1;")
      .get() as { id: string } | undefined;
    if (!demoExists && config.enableDemoLogin) {
      db.exec('BEGIN IMMEDIATE;');
      try {
        createDemoUser(db);
        db.exec('COMMIT;');
        changed = true;
      } catch (err) {
        try {
          db.exec('ROLLBACK;');
        } catch {
          // ignore
        }
        throw err;
      }
    }

    const versionRow = db
      .prepare("SELECT value FROM app_meta WHERE key = 'catalog_version' LIMIT 1;")
      .get() as { value: string } | undefined;

    if (versionRow?.value !== CURRENT_CATALOG_VERSION) {
      const catalog = getSeedCatalog();
      db.exec('BEGIN IMMEDIATE;');
      try {
        syncSystemIngredients(db, catalog);
        syncSystemRecipes(db, catalog);
        syncSystemCreatives(db, catalog);

        // 同步系统挑战赛文案、规则与奖品（保留参与人数/点赞数与用户自建挑战）
        const updChallengeStmt = db.prepare(
          'UPDATE challenges SET description = ?, rules = ?, prizes_json = ? WHERE id = ? AND created_by_user_id IS NULL;'
        );
        for (const ch of catalog.INITIAL_CHALLENGES) {
          updChallengeStmt.run(ch.description, ch.rules, JSON.stringify(ch.prizes ?? []), ch.id);
        }

        // 同步系统预设餐厅名称等中文文案（保留用户自建餐厅）
        const updRestStmt = db.prepare(
          'UPDATE restaurants SET name = ?, highlight = ? WHERE id = ? AND created_by_user_id IS NULL;'
        );
        for (const r of catalog.INITIAL_RESTAURANTS) {
          updRestStmt.run(r.name, r.highlight, r.id);
        }

        // 同步系统视频目录（补齐全部 16 道菜谱对应教学视频与最新中文标签）
        syncSystemRecipeVideos(db, catalog);

        // 同步系统预设社区帖文案与激励徽章（保留点赞与评论）
        const updPostBadgeStmt = db.prepare(
          'UPDATE community_posts SET content = ?, encouragement_badge = ? WHERE id = ?;'
        );
        for (const p of catalog.INITIAL_POSTS) {
          updPostBadgeStmt.run(p.content, p.encouragementBadge ?? null, p.id);
        }

        // 为已有打卡记录回填心情标识与标签
        db.prepare(
          `UPDATE check_ins
             SET mood_id = CASE mood_emoji
               WHEN '😄' THEN 'happy'
               WHEN '😌' THEN 'calm'
               WHEN '😮‍💨' THEN 'tired'
               WHEN '🥺' THEN 'sad'
               WHEN '😤' THEN 'anxious'
               ELSE 'happy'
             END,
             mood_label = CASE mood_emoji
               WHEN '😄' THEN '开心'
               WHEN '😌' THEN '平静'
               WHEN '😮‍💨' THEN '疲惫'
               WHEN '🥺' THEN '低落'
               WHEN '😤' THEN '烦躁'
               ELSE '开心'
             END
           WHERE mood_id IS NULL OR mood_id = '';`
        ).run();

        // 为所有已有真实用户补齐初始私信会话与默认关注列表
        const users = db
          .prepare("SELECT id FROM users WHERE password_hash != '!locked-npc';")
          .all() as Array<{ id: string }>;
        for (const u of users) {
          seedStarterDirectMessages(db, String(u.id));
          seedStarterUserFollows(db, String(u.id));
        }

        db.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('catalog_version', ?, ?);"
        ).run(CURRENT_CATALOG_VERSION, nowIso());
        db.exec('COMMIT;');
        changed = true;
      } catch (err) {
        try {
          db.exec('ROLLBACK;');
        } catch {
          // ignore
        }
        throw err;
      }
    }

    return changed;
  }

  const catalog = getSeedCatalog();
  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. 系统食材（含新增水果分类，264+）
    syncSystemIngredients(db, catalog);

    // 2. 食谱 + 用料 + 步骤（含调料勺子 + 克数双标注）
    syncSystemRecipes(db, catalog);

    // 3. 视频目录
    syncSystemRecipeVideos(db, catalog);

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
    syncSystemCreatives(db, catalog);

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
    if (config.enableDemoLogin) {
      createDemoUser(db);
    }

    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('catalog_seeded', '1', ?);"
    ).run(nowIso());
    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('catalog_version', ?, ?);"
    ).run(CURRENT_CATALOG_VERSION, nowIso());

    db.exec('COMMIT;');
    return true;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }
}

function createDemoUser(db: SqlDb): void {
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
  db: SqlDb,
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

  // Starter direct messages (私信) & default follows
  seedStarterDirectMessages(db, userId);
  seedStarterUserFollows(db, userId);

  // Demo extras: check-ins, drafts, challenge joins, favorites/likes
  if (options.isDemo) {
    const chkStmt = db.prepare(
      `INSERT OR REPLACE INTO check_ins (
        id, user_id, recipe_id, recipe_name, art, image_url, note, mood_emoji, mood_id, mood_label, created_at, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
    );
    catalog.INITIAL_CHECKINS.forEach((c, idx) => {
      chkStmt.run(
        c.id,
        userId,
        c.recipeId,
        c.recipeName,
        c.art,
        c.imageUrl ?? null,
        c.note,
        c.moodEmoji,
        c.moodId ?? 'happy',
        c.moodLabel ?? '开心',
        c.createdAt,
        idx
      );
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

export function resetUserPersonalData(db: SqlDb, userId: string, username: string): void {
  // 重置前先回退该用户对公共表的参与/解锁/点赞计数，防止反复重置刷高统计
  const joinedChallenges = db
    .prepare('SELECT challenge_id FROM challenge_joins WHERE user_id = ?;')
    .all(userId) as Array<{ challenge_id: string }>;
  const decChallengeParticipants = db.prepare(
    'UPDATE challenges SET participants = MAX(0, participants - 1) WHERE id = ?;'
  );
  for (const row of joinedChallenges) {
    decChallengeParticipants.run(String(row.challenge_id));
  }

  const unlockedCreatives = db
    .prepare('SELECT creative_id FROM creative_unlocks WHERE user_id = ?;')
    .all(userId) as Array<{ creative_id: string }>;
  const decCreativeLearners = db.prepare(
    'UPDATE creatives SET learners = MAX(0, learners - 1) WHERE id = ?;'
  );
  for (const row of unlockedCreatives) {
    decCreativeLearners.run(String(row.creative_id));
  }

  const likedRows = db
    .prepare("SELECT category, target_id FROM favorites_likes WHERE user_id = ? AND kind = 'like';")
    .all(userId) as Array<{ category: string; target_id: string }>;
  const decPostLikes = db.prepare('UPDATE community_posts SET likes = MAX(0, likes - 1) WHERE id = ?;');
  const decRecipeLikes = db.prepare('UPDATE recipes SET likes = MAX(0, likes - 1) WHERE id = ?;');
  const decChallengeLikes = db.prepare('UPDATE challenges SET likes = MAX(0, likes - 1) WHERE id = ?;');
  const decSeasonalLikes = db.prepare(
    'UPDATE seasonal_dishes SET likes = MAX(0, likes - 1) WHERE id = ?;'
  );
  const decCreativeLikes = db.prepare('UPDATE creatives SET likes = MAX(0, likes - 1) WHERE id = ?;');
  for (const row of likedRows) {
    const cat = String(row.category);
    const tid = String(row.target_id);
    if (cat === 'notes') decPostLikes.run(tid);
    else if (cat === 'recipes') decRecipeLikes.run(tid);
    else if (cat === 'challenges') decChallengeLikes.run(tid);
    else if (cat === 'seasonal') decSeasonalLikes.run(tid);
    else if (cat === 'creatives') decCreativeLikes.run(tid);
  }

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
    'direct_messages',
    'user_follows',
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

  // 演示账号重新种回默认参与/点赞后补回对应计数，保证反复重置幂等不漂移
  if (isDemo) {
    const incChallengeParticipants = db.prepare(
      'UPDATE challenges SET participants = participants + 1 WHERE id = ?;'
    );
    for (const ch of catalog.INITIAL_CHALLENGES.filter((c) => c.joined)) {
      incChallengeParticipants.run(ch.id);
    }
    const incPostLikes = db.prepare('UPDATE community_posts SET likes = likes + 1 WHERE id = ?;');
    const incRecipeLikes = db.prepare('UPDATE recipes SET likes = likes + 1 WHERE id = ?;');
    const incChallengeLikes = db.prepare('UPDATE challenges SET likes = likes + 1 WHERE id = ?;');
    for (const id of DEMO_LIKES.notes) incPostLikes.run(id);
    for (const id of DEMO_LIKES.recipes) incRecipeLikes.run(id);
    for (const id of DEMO_LIKES.challenges) incChallengeLikes.run(id);
  }
}
