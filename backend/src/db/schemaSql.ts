export const SCHEMA_SQL = `PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  is_banned INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT NOT NULL DEFAULT '',
  token_version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  emoji TEXT NOT NULL,
  default_shelf_days INTEGER NOT NULL,
  unit TEXT NOT NULL,
  nutrition_hint TEXT NOT NULL,
  related_recipe_ids_json TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ingredients_user ON ingredients(user_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_ingredients_category ON ingredients(category, is_custom, sort_order);
CREATE INDEX IF NOT EXISTS idx_ingredients_name ON ingredients(name);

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
  spoon_count REAL,
  spoon_type TEXT,
  gram_hint TEXT,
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

CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  created_by_user_id TEXT,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  rules TEXT NOT NULL,
  is_official INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL,
  participants INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  prizes_json TEXT NOT NULL,
  art TEXT NOT NULL,
  tag TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  pushed_at TEXT,
  push_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_challenges_sort ON challenges(sort_order);

CREATE TABLE IF NOT EXISTS creatives (
  id TEXT PRIMARY KEY,
  created_by_user_id TEXT,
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
  likes INTEGER NOT NULL DEFAULT 0,
  learners INTEGER NOT NULL DEFAULT 0,
  tags_json TEXT NOT NULL,
  recipe_id TEXT,
  cover_url TEXT,
  video_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_creatives_category ON creatives(category, sort_order);

CREATE TABLE IF NOT EXISTS seasonal_dishes (
  id TEXT PRIMARY KEY,
  created_by_user_id TEXT,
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
  created_by_user_id TEXT,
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
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  moderation_reason TEXT NOT NULL DEFAULT '',
  moderation_source TEXT NOT NULL DEFAULT 'seed',
  ai_score INTEGER,
  ai_risk_level TEXT,
  ai_labels_json TEXT NOT NULL DEFAULT '[]',
  ai_model TEXT,
  reviewed_at TEXT,
  reviewed_by TEXT,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_private INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_community_posts_author ON community_posts(author_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_community_posts_city ON community_posts(city, sort_order);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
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
  api_model TEXT NOT NULL DEFAULT 'GLM-5.3-Flash',
  theme_id TEXT NOT NULL DEFAULT '',
  ui_style_id TEXT NOT NULL DEFAULT '',
  privacy_prefs_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fridge_items (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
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
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fridge_user_days ON fridge_items(user_id, remaining_days, sort_order);

CREATE TABLE IF NOT EXISTS user_recent_recipes (
  user_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, recipe_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_recent_recipes_user ON user_recent_recipes(user_id, sort_order);

CREATE TABLE IF NOT EXISTS user_basket_items (
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, name),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_basket_user ON user_basket_items(user_id, sort_order);

CREATE TABLE IF NOT EXISTS mood_tags (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  hint TEXT NOT NULL,
  keywords_json TEXT NOT NULL,
  mood_key TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_mood_tags_user ON mood_tags(user_id, sort_order);

CREATE TABLE IF NOT EXISTS home_filter_tags (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  group_name TEXT NOT NULL,
  keywords_json TEXT NOT NULL,
  route_target TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_home_filter_tags_user ON home_filter_tags(user_id, sort_order);

CREATE TABLE IF NOT EXISTS meal_plans (
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  goal TEXT NOT NULL,
  title TEXT NOT NULL,
  meals_json TEXT NOT NULL,
  total_calories INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  is_saved INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, plan_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_meal_plans_user ON meal_plans(user_id, is_active, is_saved);

CREATE TABLE IF NOT EXISTS challenge_joins (
  user_id TEXT NOT NULL,
  challenge_id TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (user_id, challenge_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_challenge_joins_user ON challenge_joins(user_id);

CREATE TABLE IF NOT EXISTS creative_unlocks (
  user_id TEXT NOT NULL,
  creative_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, creative_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_creative_unlocks_user ON creative_unlocks(user_id);

CREATE TABLE IF NOT EXISTS check_ins (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  recipe_name TEXT NOT NULL,
  art TEXT NOT NULL,
  image_url TEXT,
  note TEXT NOT NULL,
  mood_emoji TEXT NOT NULL,
  mood_id TEXT,
  mood_label TEXT,
  created_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_check_ins_user ON check_ins(user_id, sort_order);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  items_json TEXT NOT NULL,
  total REAL NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, sort_order);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_json TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items(user_id, sort_order);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  art TEXT NOT NULL,
  image_url TEXT,
  challenge_id TEXT,
  saved_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_drafts_user ON drafts(user_id, sort_order);

CREATE TABLE IF NOT EXISTS favorites_likes (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  category TEXT NOT NULL,
  target_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, kind, category, target_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_favorites_likes_user ON favorites_likes(user_id, kind, category, sort_order);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  recommended_recipe_ids_json TEXT,
  image_label TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages(user_id, sort_order);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  from_user TEXT NOT NULL,
  avatar TEXT NOT NULL,
  action TEXT NOT NULL,
  target_title TEXT NOT NULL,
  time TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, sort_order);

CREATE TABLE IF NOT EXISTS direct_messages (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  peer_name TEXT NOT NULL,
  peer_avatar TEXT NOT NULL DEFAULT '🧑‍🍳',
  peer_color TEXT NOT NULL DEFAULT '#E8EFE3',
  sender TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_direct_messages_user_peer ON direct_messages(user_id, peer_name, sort_order);

CREATE TABLE IF NOT EXISTS user_follows (
  user_id TEXT NOT NULL,
  target_author_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, target_author_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_follows_user ON user_follows(user_id);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_username TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  target_title TEXT,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS site_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'announcement',
  challenge_id TEXT,
  recipient_count INTEGER NOT NULL DEFAULT 0,
  admin_username TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_announcements_created ON site_announcements(created_at DESC);
`;
