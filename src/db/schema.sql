-- 掌饭小厨端侧 SQLite 关系型数据库 Schema（sql.js WASM + IndexedDB 持久化）

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY,
  onboarded INTEGER NOT NULL DEFAULT 0,
  nickname TEXT NOT NULL,
  avatar_emoji TEXT NOT NULL,
  bio TEXT NOT NULL,
  persona TEXT NOT NULL,
  spice_level TEXT NOT NULL,
  salt_level TEXT NOT NULL,
  diet_goal TEXT NOT NULL,
  dislikes_json TEXT NOT NULL,
  default_servings INTEGER NOT NULL DEFAULT 2,
  city TEXT NOT NULL,
  following_count INTEGER NOT NULL DEFAULT 0,
  followers_count INTEGER NOT NULL DEFAULT 0,
  friends_count INTEGER NOT NULL DEFAULT 0,
  friends_json TEXT NOT NULL,
  showcase_items_json TEXT NOT NULL,
  api_base_url TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',
  api_model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  emoji TEXT NOT NULL,
  default_shelf_days INTEGER NOT NULL,
  unit TEXT NOT NULL,
  nutrition_hint TEXT NOT NULL,
  related_recipe_ids_json TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_ingredients_category ON ingredients(category, is_custom, sort_order);
CREATE INDEX IF NOT EXISTS idx_ingredients_name ON ingredients(name);

CREATE TABLE IF NOT EXISTS fridge_items (
  id TEXT PRIMARY KEY,
  ingredient_id TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  emoji TEXT NOT NULL,
  quantity TEXT,
  remaining_days INTEGER NOT NULL,
  input_type TEXT NOT NULL,
  production_date TEXT,
  shelf_life_days INTEGER,
  added_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_fridge_category_days ON fridge_items(category, remaining_days);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  art TEXT NOT NULL,
  calories INTEGER NOT NULL,
  protein REAL NOT NULL,
  carbs REAL NOT NULL,
  fat REAL NOT NULL,
  cook_time INTEGER NOT NULL,
  difficulty TEXT NOT NULL,
  cook_method TEXT NOT NULL,
  audience_json TEXT NOT NULL,
  flavors_json TEXT NOT NULL,
  spice_level TEXT NOT NULL,
  moods_json TEXT NOT NULL,
  base_servings INTEGER NOT NULL,
  tags_json TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  cooked_count INTEGER NOT NULL DEFAULT 0,
  is_seasonal INTEGER NOT NULL DEFAULT 0,
  city TEXT,
  chef_tip TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_recipes_sort ON recipes(sort_order);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  name TEXT NOT NULL,
  base_amount REAL NOT NULL,
  unit TEXT NOT NULL,
  friendly_unit TEXT NOT NULL,
  friendly_per_base REAL NOT NULL,
  is_seasoning INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id, sort_order);

CREATE TABLE IF NOT EXISTS recipe_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id TEXT NOT NULL,
  step_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  brief TEXT NOT NULL,
  duration_sec INTEGER,
  warning TEXT,
  tip TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_recipe_steps_recipe ON recipe_steps(recipe_id, step_number);

CREATE TABLE IF NOT EXISTS recipe_videos (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  url TEXT NOT NULL,
  bvid TEXT,
  source_repo TEXT NOT NULL,
  author TEXT NOT NULL,
  duration_label TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_recipe_videos_recipe ON recipe_videos(recipe_id, kind, sort_order);

CREATE TABLE IF NOT EXISTS mood_tags (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  hint TEXT NOT NULL,
  keywords_json TEXT NOT NULL,
  mood_key TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS home_filter_tags (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  group_name TEXT NOT NULL,
  keywords_json TEXT NOT NULL,
  route_target TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS check_ins (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  recipe_name TEXT NOT NULL,
  art TEXT NOT NULL,
  image_url TEXT,
  note TEXT NOT NULL,
  mood_emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_check_ins_recipe ON check_ins(recipe_id, sort_order);

CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  author TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_avatar TEXT NOT NULL,
  is_followed INTEGER NOT NULL DEFAULT 0,
  city TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  art TEXT NOT NULL,
  image_url TEXT,
  tags_json TEXT NOT NULL,
  recipe_id TEXT,
  challenge_id TEXT,
  likes INTEGER NOT NULL DEFAULT 0,
  comments_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  encouragement_badge TEXT,
  is_mine INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_community_posts_city ON community_posts(city, is_mine, sort_order);

CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  rules TEXT NOT NULL,
  is_official INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL,
  participants INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  prizes_json TEXT NOT NULL,
  joined INTEGER NOT NULL DEFAULT 0,
  art TEXT NOT NULL,
  tag TEXT NOT NULL,
  end_date TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS creatives (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  sub_category TEXT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  author_avatar TEXT NOT NULL,
  summary TEXT NOT NULL,
  ingredients_json TEXT NOT NULL,
  steps_json TEXT NOT NULL,
  art TEXT NOT NULL,
  is_paid INTEGER NOT NULL DEFAULT 0,
  price REAL,
  unlocked INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  learners INTEGER NOT NULL DEFAULT 0,
  tags_json TEXT NOT NULL,
  recipe_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_creatives_category ON creatives(category, sort_order);

CREATE TABLE IF NOT EXISTS seasonal_dishes (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  season TEXT NOT NULL,
  season_key TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_official INTEGER NOT NULL DEFAULT 0,
  author TEXT,
  art TEXT NOT NULL,
  image_url TEXT,
  recipe_id TEXT,
  tags_json TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  comments_json TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_seasonal_dishes_city ON seasonal_dishes(city, season_key, sort_order);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  dish_id TEXT NOT NULL,
  name TEXT NOT NULL,
  distance TEXT NOT NULL,
  rating REAL NOT NULL,
  price_per_person REAL NOT NULL,
  address TEXT NOT NULL,
  highlight TEXT NOT NULL,
  recommended_by TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_restaurants_dish ON restaurants(dish_id, sort_order);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  items_json TEXT NOT NULL,
  total REAL NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  art TEXT NOT NULL,
  image_url TEXT,
  challenge_id TEXT,
  saved_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites_likes (
  kind TEXT NOT NULL,
  category TEXT NOT NULL,
  target_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, category, target_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_likes_lookup ON favorites_likes(kind, category, sort_order);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  recommended_recipe_ids_json TEXT,
  image_label TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kv_store (
  k TEXT PRIMARY KEY,
  v_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
