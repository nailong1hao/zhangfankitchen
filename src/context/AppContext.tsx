import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_HOME_FILTER_TAGS,
  DEFAULT_MOOD_TAGS,
  DEFAULT_USER_PROFILE,
  FITNESS_GOAL_META,
  FITNESS_MEAL_POOL,
  inferIngredientCategory,
  INITIAL_CHALLENGES,
  INITIAL_CHECKINS,
  INITIAL_CREATIVES,
  INITIAL_DRAFTS,
  INITIAL_FRIDGE_ITEMS,
  INITIAL_INGREDIENTS,
  INITIAL_MARKET_ITEMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_RECIPES,
  INITIAL_RESTAURANTS,
  INITIAL_SEASONAL_DISHES,
  THEMES,
  UI_STYLES,
} from '../data/mockData';
import { RECIPE_VIDEO_CATALOG } from '../data/videoCatalog';
import {
  bootstrapSqliteData,
  type HydratedAppState,
  readHydratedState,
  seedFullDatabase,
  syncChallengesToDb,
  syncChatMessagesToDb,
  syncCheckInsToDb,
  syncCreativesToDb,
  syncCustomIngredientsToDb,
  syncDraftsToDb,
  syncFavoritesLikesToDb,
  syncFridgeItemsToDb,
  syncHomeFilterTagsToDb,
  syncKvToDb,
  syncMoodTagsToDb,
  syncOrdersToDb,
  syncPostsToDb,
  syncProfileToDb,
  syncRecipeVideosToDb,
  syncRestaurantsToDb,
  syncSeasonalDishesToDb,
  syncThemeAndStyleToDb,
} from '../db/repositories';
import {
  emitSqliteStatus,
  exportDatabaseBytes,
  flushSqliteToIndexedDB,
  getSqliteStatus,
  importDatabaseBytes,
  resetDatabase,
  subscribeSqliteStatus,
} from '../db/sqliteEngine';
import type {
  BadgeItem,
  CartItem,
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CreativeItem,
  DailyMealPlan,
  DraftItem,
  FavoriteBucket,
  FavoriteCategory,
  FitnessGoalType,
  FoodArtKind,
  FridgeItem,
  GestureFeedback,
  GestureMode,
  HomeFilterTag,
  Ingredient,
  IngredientCategory,
  MarketItem,
  MealOption,
  MealSlot,
  MoodTagItem,
  NotificationItem,
  OrderItem,
  Recipe,
  RecipeVideoItem,
  RestaurantSpot,
  RouteView,
  SeasonalDish,
  ShowcaseItem,
  SqliteDbStatus,
  TabId,
  ThemeConfig,
  ThemeId,
  ToastMessage,
  UiStyleId,
  UiStyleMeta,
  UserProfile,
} from '../types';

const STORAGE_PREFIX = 'zhangfan_v1_';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // 忽略隐私模式或配额异常
  }
}

function buildPlan(goal: FitnessGoalType, variantIndex = 0, existingId?: string): DailyMealPlan {
  const pool = FITNESS_MEAL_POOL[goal];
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
    title: FITNESS_GOAL_META[goal].title,
    meals: { breakfast, lunch, snack, dinner },
    totalCalories,
    createdAt: new Date().toLocaleDateString('zh-CN'),
  };
}

function buildInitialMealPlans(): Record<FitnessGoalType, DailyMealPlan> {
  return {
    'fat-loss': buildPlan('fat-loss', 0, 'plan-fat-loss-default'),
    'muscle-gain': buildPlan('muscle-gain', 0, 'plan-muscle-gain-default'),
    maintain: buildPlan('maintain', 0, 'plan-maintain-default'),
  };
}

const DEFAULT_FAVORITES: FavoriteBucket = {
  notes: ['post-1'],
  recipes: ['r-tomato-egg', 'r-chicken-grain-bowl'],
  challenges: ['ch-autumn'],
  mealPlans: ['plan-fat-loss-default'],
};

const DEFAULT_LIKES: FavoriteBucket = {
  notes: ['post-1', 'post-4'],
  recipes: ['r-tomato-egg'],
  challenges: ['ch-autumn'],
  mealPlans: [],
};

const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'msg-welcome',
    role: 'assistant',
    content:
      '嗨！我是你的专属做饭搭子「小厨」👨‍🍳 无论是冰箱余料不知道怎么搭、心情想吃点治愈的，还是怕炒菜油溅、拿不准调料用量，随时问我哦～',
    timestamp: '刚刚',
    recommendedRecipeIds: ['r-tomato-egg', 'r-chicken-grain-bowl'],
  },
];

export interface AppContextValue {
  // 主题与界面风格（4 种风格 × 6 套现代及低饱和冷暖色盘）
  themeId: ThemeId;
  currentTheme: ThemeConfig;
  themes: ThemeConfig[];
  setThemeId: (id: ThemeId) => void;
  uiStyleId: UiStyleId;
  currentUiStyle: UiStyleMeta;
  uiStyles: UiStyleMeta[];
  setUiStyleId: (id: UiStyleId) => void;

  // 路由与导航
  currentRoute: RouteView;
  activeTab: TabId;
  canGoBack: boolean;
  navigate: (route: RouteView) => void;
  replaceRoute: (route: RouteView) => void;
  switchTab: (tab: TabId) => void;
  goBack: () => void;
  isLandscapeMode: boolean;
  setIsLandscapeMode: (v: boolean) => void;

  // 用户画像与引导
  profile: UserProfile;
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboarding: (patch?: Partial<UserProfile>) => void;
  resetOnboarding: () => void;
  toggleFriend: (friendId: string) => void;
  addFriendBySearch: (nicknameOrId: string) => void;
  addShowcaseItem: (item: Omit<ShowcaseItem, 'id'>) => void;

  // 食谱与食材/冰箱
  recipes: Recipe[];
  ingredients: Ingredient[];
  addCustomIngredient: (data: {
    name: string;
    category?: IngredientCategory;
    emoji?: string;
    defaultShelfDays?: number;
    unit?: string;
    nutritionHint?: string;
    relatedRecipeIds?: string[];
  }) => Ingredient;
  fridgeItems: FridgeItem[];
  recentRecipeIds: string[];
  basketNames: string[];
  recipeIngredientFilter: string | null;
  setRecipeIngredientFilter: (ingredientName: string | null) => void;
  openRecipesByIngredient: (ingredientName: string) => void;
  getRecipeById: (id: string) => Recipe | undefined;
  recordRecipeView: (recipeId: string) => void;
  getFridgeMatchForRecipe: (recipe: Recipe) => { matched: string[]; totalMain: number; ratio: number };
  addFridgeItem: (item: Omit<FridgeItem, 'id' | 'addedAt'>) => void;
  updateFridgeItem: (id: string, patch: Partial<FridgeItem>) => void;
  removeFridgeItem: (id: string) => void;
  toggleBasketItem: (name: string) => void;
  setBasketNames: (names: string[]) => void;
  clearBasket: () => void;

  // 首页标签化筛选与心情标签
  moodTags: MoodTagItem[];
  addMoodTag: (label: string, hint?: string) => MoodTagItem | null;
  removeMoodTag: (id: string) => void;
  homeFilterTags: HomeFilterTag[];
  addHomeFilterTag: (label: string) => HomeFilterTag | null;
  removeHomeFilterTag: (id: string) => void;

  // 全局手势控屏状态
  gestureEnabled: boolean;
  setGestureEnabled: (enabled: boolean) => void;
  gestureMode: GestureMode;
  setGestureMode: (mode: GestureMode) => void;
  lastGestureFeedback: GestureFeedback | null;
  reportGestureFeedback: (action: string, label: string) => void;

  // 健身一日食谱
  activeMealPlans: Record<FitnessGoalType, DailyMealPlan>;
  savedMealPlanRecords: Record<string, DailyMealPlan>;
  getMealPlan: (goal: FitnessGoalType, planId?: string) => DailyMealPlan;
  swapSingleMeal: (goal: FitnessGoalType, slot: MealSlot) => void;
  regenerateDailyMealPlan: (goal: FitnessGoalType) => DailyMealPlan;

  // 挑战 / 创意 / 时令
  challenges: Challenge[];
  toggleJoinChallenge: (id: string) => void;
  addChallenge: (data: {
    title: string;
    subtitle: string;
    description: string;
    rules: string;
    prizes: string[];
    art?: FoodArtKind;
  }) => void;
  creatives: CreativeItem[];
  unlockCreative: (id: string) => void;
  addCreative: (data: Omit<CreativeItem, 'id' | 'likes' | 'learners' | 'author' | 'authorAvatar'>) => void;
  seasonalDishes: SeasonalDish[];
  addSeasonalDish: (data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>) => void;
  addSeasonalDishComment: (dishId: string, content: string) => void;
  restaurants: RestaurantSpot[];
  addRestaurant: (data: Omit<RestaurantSpot, 'id'>) => void;

  // 社区 / 通知 / 市集 / 订单 / 草稿
  posts: CommunityPost[];
  addPost: (data: {
    title: string;
    content: string;
    tags: string[];
    art: FoodArtKind;
    imageUrl?: string;
    recipeId?: string;
    challengeId?: string;
  }) => void;
  addPostComment: (postId: string, content: string) => void;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markAllNotificationsRead: () => void;
  marketItems: MarketItem[];
  cart: CartItem[];
  addToCart: (item: MarketItem) => void;
  updateCartQty: (itemId: string, delta: number) => void;
  removeFromCart: (itemId: string) => void;
  checkoutCart: () => OrderItem | null;
  orders: OrderItem[];
  drafts: DraftItem[];
  saveDraft: (data: Omit<DraftItem, 'id' | 'savedAt'>) => void;
  deleteDraft: (id: string) => void;

  // 收藏与点赞（4 大分类：notes / recipes / challenges / mealPlans）
  favorites: FavoriteBucket;
  likes: FavoriteBucket;
  isFavorited: (category: FavoriteCategory, id: string) => boolean;
  toggleFavorite: (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => void;
  isLiked: (category: FavoriteCategory, id: string) => boolean;
  toggleLike: (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => void;

  // 打卡与勋章
  checkIns: CheckInRecord[];
  addCheckIn: (data: {
    recipeId: string;
    recipeName: string;
    art: FoodArtKind;
    imageUrl?: string;
    note: string;
    moodEmoji?: string;
  }) => void;
  badges: BadgeItem[];

  // 小厨助手
  chatMessages: ChatMessage[];
  appendChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => ChatMessage;
  clearChat: () => void;
  buildOfflineAssistantReply: (userText: string) => { content: string; recommendedRecipeIds: string[] };

  // Toast 与缓存
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  clearLocalCache: () => void;

  // 端侧真 SQLite 数据库（sql.js WASM + IndexedDB）
  sqliteStatus: SqliteDbStatus;
  recipeVideos: RecipeVideoItem[];
  getVideosForRecipe: (recipeId: string) => RecipeVideoItem[];
  exportSqliteDatabase: () => void;
  importSqliteDatabase: (file: File) => Promise<void>;
  refreshSqliteStats: () => void;
  resetSqliteDatabase: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeId, setThemeIdState] = useState<ThemeId>(() => {
    const saved = readStorage<string>('theme_v2', 'modern-glass-light');
    return THEMES.some((t) => t.id === saved) ? (saved as ThemeId) : 'modern-glass-light';
  });
  const [uiStyleId, setUiStyleIdState] = useState<UiStyleId>(() => {
    const saved = readStorage<string>('style_v2', 'modern');
    return UI_STYLES.some((s) => s.id === saved) ? (saved as UiStyleId) : 'modern';
  });
  const [profile, setProfile] = useState<UserProfile>(() =>
    readStorage<UserProfile>('profile', DEFAULT_USER_PROFILE)
  );
  const [routeStack, setRouteStack] = useState<RouteView[]>(() => {
    const savedProfile = readStorage<UserProfile>('profile', DEFAULT_USER_PROFILE);
    return savedProfile.onboarded ? [{ name: 'tab', tab: 'home' }] : [{ name: 'onboarding' }];
  });
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);

  const [recipes, setRecipes] = useState<Recipe[]>(INITIAL_RECIPES);
  const [recipeVideos, setRecipeVideos] = useState<RecipeVideoItem[]>(RECIPE_VIDEO_CATALOG);
  const [customIngredients, setCustomIngredients] = useState<Ingredient[]>(() =>
    readStorage<Ingredient[]>('custom_ingredients', [])
  );
  const ingredients = useMemo<Ingredient[]>(() => {
    const builtInNames = new Set(INITIAL_INGREDIENTS.map((item) => item.name));
    const uniqueCustom = customIngredients.filter((item) => !builtInNames.has(item.name));
    return [...uniqueCustom, ...INITIAL_INGREDIENTS];
  }, [customIngredients]);
  const [fridgeItems, setFridgeItems] = useState<FridgeItem[]>(() =>
    readStorage<FridgeItem[]>('fridge', INITIAL_FRIDGE_ITEMS)
  );
  const [recentRecipeIds, setRecentRecipeIds] = useState<string[]>(() =>
    readStorage<string[]>('recent_recipes', ['r-tomato-egg', 'r-chicken-grain-bowl'])
  );
  const [basketNames, setBasketNamesState] = useState<string[]>(() =>
    readStorage<string[]>('basket', ['番茄', '鸡蛋'])
  );
  const [recipeIngredientFilter, setRecipeIngredientFilter] = useState<string | null>(null);

  const [moodTags, setMoodTags] = useState<MoodTagItem[]>(() =>
    readStorage<MoodTagItem[]>('mood_tags', DEFAULT_MOOD_TAGS)
  );
  const [homeFilterTags, setHomeFilterTags] = useState<HomeFilterTag[]>(() =>
    readStorage<HomeFilterTag[]>('home_filter_tags', DEFAULT_HOME_FILTER_TAGS)
  );

  const [gestureEnabled, setGestureEnabledState] = useState<boolean>(false);
  const [gestureMode, setGestureModeState] = useState<GestureMode>('global');
  const [lastGestureFeedback, setLastGestureFeedback] = useState<GestureFeedback | null>(null);

  const [activeMealPlans, setActiveMealPlans] = useState<Record<FitnessGoalType, DailyMealPlan>>(
    () => readStorage<Record<FitnessGoalType, DailyMealPlan>>('meal_plans', buildInitialMealPlans())
  );
  const [savedMealPlanRecords, setSavedMealPlanRecords] = useState<Record<string, DailyMealPlan>>(
    () => {
      const defaults = buildInitialMealPlans();
      return readStorage<Record<string, DailyMealPlan>>('saved_meal_plans', {
        [defaults['fat-loss'].id]: defaults['fat-loss'],
      });
    }
  );

  const [challenges, setChallenges] = useState<Challenge[]>(() =>
    readStorage<Challenge[]>('challenges', INITIAL_CHALLENGES)
  );
  const [creatives, setCreatives] = useState<CreativeItem[]>(() => {
    const saved = readStorage<CreativeItem[]>('creatives', INITIAL_CREATIVES);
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
  });
  const [seasonalDishes, setSeasonalDishes] = useState<SeasonalDish[]>(() => {
    const saved = readStorage<SeasonalDish[]>('seasonal_dishes', INITIAL_SEASONAL_DISHES);
    const defaultMap = new Map(INITIAL_SEASONAL_DISHES.map((d) => [d.id, d]));
    const savedIds = new Set(saved.map((d) => d.id));
    const normalized = saved.map((d) => {
      const fallback = defaultMap.get(d.id);
      return {
        ...d,
        seasonKey: d.seasonKey ?? fallback?.seasonKey ?? '秋',
        comments: d.comments ?? fallback?.comments ?? [],
      };
    });
    const missingDefaults = INITIAL_SEASONAL_DISHES.filter((d) => !savedIds.has(d.id));
    return [...normalized, ...missingDefaults];
  });
  const [restaurants, setRestaurants] = useState<RestaurantSpot[]>(() =>
    readStorage<RestaurantSpot[]>('restaurants', INITIAL_RESTAURANTS)
  );

  const [posts, setPosts] = useState<CommunityPost[]>(() => {
    const saved = readStorage<CommunityPost[]>('posts', INITIAL_POSTS);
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
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    readStorage<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS)
  );
  const [marketItems] = useState<MarketItem[]>(INITIAL_MARKET_ITEMS);
  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>('cart', []));
  const [orders, setOrders] = useState<OrderItem[]>(() => readStorage<OrderItem[]>('orders', []));
  const [drafts, setDrafts] = useState<DraftItem[]>(() =>
    readStorage<DraftItem[]>('drafts', INITIAL_DRAFTS)
  );

  const [favorites, setFavorites] = useState<FavoriteBucket>(() =>
    readStorage<FavoriteBucket>('favorites', DEFAULT_FAVORITES)
  );
  const [likes, setLikes] = useState<FavoriteBucket>(() =>
    readStorage<FavoriteBucket>('likes', DEFAULT_LIKES)
  );
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>(() =>
    readStorage<CheckInRecord[]>('checkins', INITIAL_CHECKINS)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>('chat', INITIAL_CHAT)
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [sqliteStatus, setSqliteStatus] = useState<SqliteDbStatus>(() => getSqliteStatus());
  const [hydrationTick, setHydrationTick] = useState(0);

  const sqliteReadyRef = useRef(false);
  const isHydratingRef = useRef(false);

  const buildDefaultSeedState = useCallback((): HydratedAppState => {
    const initialPlans = buildInitialMealPlans();
    return {
      themeId: 'modern-glass-light',
      uiStyleId: 'modern',
      profile: DEFAULT_USER_PROFILE,
      customIngredients: [],
      fridgeItems: INITIAL_FRIDGE_ITEMS,
      recentRecipeIds: ['r-tomato-egg', 'r-chicken-grain-bowl'],
      basketNames: ['番茄', '鸡蛋'],
      moodTags: DEFAULT_MOOD_TAGS,
      homeFilterTags: DEFAULT_HOME_FILTER_TAGS,
      activeMealPlans: initialPlans,
      savedMealPlanRecords: {
        [initialPlans['fat-loss'].id]: initialPlans['fat-loss'],
      },
      challenges: INITIAL_CHALLENGES,
      creatives: INITIAL_CREATIVES,
      seasonalDishes: INITIAL_SEASONAL_DISHES,
      restaurants: INITIAL_RESTAURANTS,
      posts: INITIAL_POSTS,
      notifications: INITIAL_NOTIFICATIONS,
      cart: [],
      orders: [],
      drafts: INITIAL_DRAFTS,
      favorites: DEFAULT_FAVORITES,
      likes: DEFAULT_LIKES,
      checkIns: INITIAL_CHECKINS,
      chatMessages: INITIAL_CHAT,
      recipes: INITIAL_RECIPES,
      recipeVideos: RECIPE_VIDEO_CATALOG,
    };
  }, []);

  const applyHydratedState = useCallback((next: HydratedAppState) => {
    isHydratingRef.current = true;
    setThemeIdState(next.themeId);
    setUiStyleIdState(next.uiStyleId);
    setProfile(next.profile);
    setCustomIngredients(next.customIngredients);
    setFridgeItems(next.fridgeItems);
    setRecentRecipeIds(next.recentRecipeIds);
    setBasketNamesState(next.basketNames);
    setMoodTags(next.moodTags);
    setHomeFilterTags(next.homeFilterTags);
    setActiveMealPlans(next.activeMealPlans);
    setSavedMealPlanRecords(next.savedMealPlanRecords);
    setChallenges(next.challenges);
    setCreatives(next.creatives);
    setSeasonalDishes(next.seasonalDishes);
    setRestaurants(next.restaurants);
    setPosts(next.posts);
    setNotifications(next.notifications);
    setCart(next.cart);
    setOrders(next.orders);
    setDrafts(next.drafts);
    setFavorites(next.favorites);
    setLikes(next.likes);
    setCheckIns(next.checkIns);
    setChatMessages(next.chatMessages);
    setRecipes(next.recipes);
    setRecipeVideos(next.recipeVideos);
    setRouteStack((prev) => {
      const currentTop = prev[prev.length - 1];
      if (!next.profile.onboarded) {
        return [{ name: 'onboarding' }];
      }
      if (currentTop?.name === 'onboarding') {
        return [{ name: 'tab', tab: 'home' }];
      }
      return prev;
    });
    setHydrationTick((t) => t + 1);
  }, []);

  // 订阅 SQLite 引擎状态变化（体积、同步时间、表行数等）
  useEffect(() => {
    return subscribeSqliteStatus((status) => {
      setSqliteStatus(status);
    });
  }, []);

  // 首屏后异步初始化端侧真 SQLite（sql.js WASM + IndexedDB）并水合状态
  useEffect(() => {
    let cancelled = false;
    const defaults = buildDefaultSeedState();
    bootstrapSqliteData(defaults)
      .then((hydrated) => {
        if (cancelled) return;
        sqliteReadyRef.current = true;
        applyHydratedState(hydrated);
        setSqliteStatus(getSqliteStatus());
      })
      .catch(() => {
        if (cancelled) return;
        setSqliteStatus(getSqliteStatus());
      });
    return () => {
      cancelled = true;
    };
  }, [applyHydratedState, buildDefaultSeedState]);

  const currentTheme = useMemo(
    () => THEMES.find((t) => t.id === themeId) ?? THEMES[0],
    [themeId]
  );

  const currentUiStyle = useMemo(
    () => UI_STYLES.find((s) => s.id === uiStyleId) ?? UI_STYLES[0],
    [uiStyleId]
  );

  // 同步 HTML 主题属性、色彩模式与状态栏颜色
  useEffect(() => {
    const colorScheme = currentTheme.isDark ? 'dark' : 'light';
    document.documentElement.dataset.theme = themeId;
    document.documentElement.dataset.colorScheme = colorScheme;
    document.documentElement.style.colorScheme = colorScheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', currentTheme.themeColor);
    }
    writeStorage('theme_v2', themeId);
    if (sqliteReadyRef.current && !isHydratingRef.current) {
      syncThemeAndStyleToDb(themeId, uiStyleId);
    }
  }, [themeId, uiStyleId, currentTheme]);

  // 同步 HTML 界面风格属性
  useEffect(() => {
    document.documentElement.dataset.style = uiStyleId;
    writeStorage('style_v2', uiStyleId);
  }, [uiStyleId]);

  // 持久化核心业务数据（localStorage 轻量启动缓存 + SQLite 关系表实时落盘）
  useEffect(() => {
    writeStorage('profile', profile);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncProfileToDb(profile);
  }, [profile]);
  useEffect(() => {
    writeStorage('custom_ingredients', customIngredients);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncCustomIngredientsToDb(customIngredients);
  }, [customIngredients]);
  useEffect(() => {
    writeStorage('fridge', fridgeItems);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncFridgeItemsToDb(fridgeItems);
  }, [fridgeItems]);
  useEffect(() => {
    writeStorage('recent_recipes', recentRecipeIds);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('recent_recipe_ids', recentRecipeIds);
  }, [recentRecipeIds]);
  useEffect(() => {
    writeStorage('basket', basketNames);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('basket_names', basketNames);
  }, [basketNames]);
  useEffect(() => {
    writeStorage('mood_tags', moodTags);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncMoodTagsToDb(moodTags);
  }, [moodTags]);
  useEffect(() => {
    writeStorage('home_filter_tags', homeFilterTags);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncHomeFilterTagsToDb(homeFilterTags);
  }, [homeFilterTags]);
  useEffect(() => {
    writeStorage('meal_plans', activeMealPlans);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('active_meal_plans', activeMealPlans);
  }, [activeMealPlans]);
  useEffect(() => {
    writeStorage('saved_meal_plans', savedMealPlanRecords);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('saved_meal_plans', savedMealPlanRecords);
  }, [savedMealPlanRecords]);
  useEffect(() => {
    writeStorage('challenges', challenges);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncChallengesToDb(challenges);
  }, [challenges]);
  useEffect(() => {
    writeStorage('creatives', creatives);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncCreativesToDb(creatives);
  }, [creatives]);
  useEffect(() => {
    writeStorage('seasonal_dishes', seasonalDishes);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncSeasonalDishesToDb(seasonalDishes);
  }, [seasonalDishes]);
  useEffect(() => {
    writeStorage('restaurants', restaurants);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncRestaurantsToDb(restaurants);
  }, [restaurants]);
  useEffect(() => {
    writeStorage('posts', posts);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncPostsToDb(posts);
  }, [posts]);
  useEffect(() => {
    writeStorage('notifications', notifications);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('notifications', notifications);
  }, [notifications]);
  useEffect(() => {
    writeStorage('cart', cart);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncKvToDb('cart', cart);
  }, [cart]);
  useEffect(() => {
    writeStorage('orders', orders);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncOrdersToDb(orders);
  }, [orders]);
  useEffect(() => {
    writeStorage('drafts', drafts);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncDraftsToDb(drafts);
  }, [drafts]);
  useEffect(() => {
    writeStorage('favorites', favorites);
    writeStorage('likes', likes);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncFavoritesLikesToDb(favorites, likes);
  }, [favorites, likes]);
  useEffect(() => {
    writeStorage('checkins', checkIns);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncCheckInsToDb(checkIns);
  }, [checkIns]);
  useEffect(() => {
    writeStorage('chat', chatMessages);
    if (sqliteReadyRef.current && !isHydratingRef.current) syncChatMessagesToDb(chatMessages);
  }, [chatMessages]);
  useEffect(() => {
    if (sqliteReadyRef.current && !isHydratingRef.current) syncRecipeVideosToDb(recipeVideos);
  }, [recipeVideos]);

  // 水合周期结束后解除跳过标记，后续变更全部写入 SQLite
  useEffect(() => {
    if (hydrationTick > 0) {
      isHydratingRef.current = false;
    }
  }, [hydrationTick]);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
  }, []);

  const setUiStyleId = useCallback((id: UiStyleId) => {
    setUiStyleIdState(id);
  }, []);

  const currentRoute = routeStack[routeStack.length - 1] ?? { name: 'tab', tab: 'home' };

  const activeTab: TabId = useMemo(() => {
    for (let i = routeStack.length - 1; i >= 0; i -= 1) {
      const r = routeStack[i];
      if (r.name === 'tab') return r.tab;
    }
    return 'home';
  }, [routeStack]);

  const navigate = useCallback((route: RouteView) => {
    setIsLandscapeMode(false);
    setRouteStack((prev) => [...prev, route]);
  }, []);

  const replaceRoute = useCallback((route: RouteView) => {
    setIsLandscapeMode(false);
    setRouteStack((prev) => [...prev.slice(0, -1), route]);
  }, []);

  const switchTab = useCallback((tab: TabId) => {
    setIsLandscapeMode(false);
    setRouteStack([{ name: 'tab', tab }]);
  }, []);

  const openRecipesByIngredient = useCallback((ingredientName: string) => {
    setIsLandscapeMode(false);
    setRecipeIngredientFilter(ingredientName);
    setRouteStack([{ name: 'tab', tab: 'recipes' }]);
  }, []);

  const goBack = useCallback(() => {
    setIsLandscapeMode(false);
    setRouteStack((prev) => {
      if (prev.length <= 1) return [{ name: 'tab', tab: 'home' }];
      return prev.slice(0, -1);
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const completeOnboarding = useCallback(
    (patch?: Partial<UserProfile>) => {
      setProfile((prev) => ({ ...prev, ...patch, onboarded: true }));
      setRouteStack([{ name: 'tab', tab: 'home' }]);
      showToast('专属厨房已就绪，开始今日美味吧！', 'success');
    },
    [showToast]
  );

  const resetOnboarding = useCallback(() => {
    setProfile((prev) => ({ ...prev, onboarded: false }));
    setRouteStack([{ name: 'onboarding' }]);
  }, []);

  const toggleFriend = useCallback(
    (friendId: string) => {
      setProfile((prev) => {
        const friends = prev.friends.map((f) =>
          f.id === friendId ? { ...f, isAdded: !f.isAdded } : f
        );
        const friendsCount = friends.filter((f) => f.isAdded).length;
        return { ...prev, friends, friendsCount };
      });
      showToast('好友状态已更新', 'success');
    },
    [showToast]
  );

  const addFriendBySearch = useCallback(
    (nicknameOrId: string) => {
      const clean = nicknameOrId.trim();
      if (!clean) return;
      setProfile((prev) => {
        const exists = prev.friends.find(
          (f) => f.nickname === clean || f.id.toLowerCase() === clean.toLowerCase()
        );
        if (exists) {
          const friends = prev.friends.map((f) =>
            f.id === exists.id ? { ...f, isAdded: true } : f
          );
          return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
        }
        const newFriend = {
          id: `frd-${Date.now()}`,
          nickname: clean,
          avatar: '🍽️',
          personaLabel: '掌饭饭搭子',
          bio: '很高兴认识你，一起交换拿手好菜！',
          isAdded: true,
        };
        const friends = [newFriend, ...prev.friends];
        return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
      });
      showToast(`已添加「${clean}」为饭搭子好友`, 'success');
    },
    [showToast]
  );

  const addShowcaseItem = useCallback(
    (item: Omit<ShowcaseItem, 'id'>) => {
      setProfile((prev) => ({
        ...prev,
        showcaseItems: [{ ...item, id: `sc-${Date.now()}` }, ...prev.showcaseItems],
      }));
      showToast('已上架到我的橱窗', 'success');
    },
    [showToast]
  );

  const getRecipeById = useCallback(
    (id: string) => recipes.find((r) => r.id === id),
    [recipes]
  );

  const recordRecipeView = useCallback((recipeId: string) => {
    setRecentRecipeIds((prev) => [recipeId, ...prev.filter((id) => id !== recipeId)].slice(0, 15));
  }, []);

  const getFridgeMatchForRecipe = useCallback(
    (recipe: Recipe) => {
      const mainIngredients = recipe.ingredients.filter((i) => !i.isSeasoning);
      const fridgeNames = fridgeItems.map((f) => f.name);
      const matched = mainIngredients
        .filter((ing) =>
          fridgeNames.some(
            (fn) => fn.includes(ing.name) || ing.name.includes(fn)
          )
        )
        .map((i) => i.name);
      const totalMain = Math.max(1, mainIngredients.length);
      return {
        matched,
        totalMain,
        ratio: matched.length / totalMain,
      };
    },
    [fridgeItems]
  );

  const addCustomIngredient = useCallback(
    (data: {
      name: string;
      category?: IngredientCategory;
      emoji?: string;
      defaultShelfDays?: number;
      unit?: string;
      nutritionHint?: string;
      relatedRecipeIds?: string[];
    }): Ingredient => {
      const cleanName = data.name.trim();
      const existing = ingredients.find((item) => item.name === cleanName);
      if (existing) {
        showToast(`食材大全中已有「${cleanName}」`, 'info');
        return existing;
      }
      const inferred = inferIngredientCategory(cleanName);
      const created: Ingredient = {
        id: `ing-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName || '自定义食材',
        category: data.category ?? inferred.category,
        emoji: data.emoji?.trim() || inferred.emoji,
        defaultShelfDays: data.defaultShelfDays ?? inferred.defaultShelfDays,
        unit: data.unit?.trim() || '份',
        nutritionHint: data.nutritionHint?.trim() || '自定义食材，灵活搭配家常好味',
        relatedRecipeIds: data.relatedRecipeIds ?? [],
        isCustom: true,
      };
      setCustomIngredients((prev) => [created, ...prev]);
      showToast(`已将「${created.name}」收录进食材大全`, 'success');
      return created;
    },
    [ingredients, showToast]
  );

  const addFridgeItem = useCallback(
    (item: Omit<FridgeItem, 'id' | 'addedAt'>) => {
      const created: FridgeItem = {
        ...item,
        quantity: item.quantity?.trim() ?? '',
        id: `fr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        addedAt: '刚刚',
      };
      setFridgeItems((prev) => [created, ...prev]);
      showToast(`已将「${item.name}」放进冰箱`, 'success');
    },
    [showToast]
  );

  const updateFridgeItem = useCallback(
    (id: string, patch: Partial<FridgeItem>) => {
      setFridgeItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
      showToast('食材保质期已更新', 'success');
    },
    [showToast]
  );

  const removeFridgeItem = useCallback(
    (id: string) => {
      setFridgeItems((prev) => prev.filter((it) => it.id !== id));
      showToast('已从冰箱移除该食材', 'info');
    },
    [showToast]
  );

  const addMoodTag = useCallback(
    (label: string, hint?: string): MoodTagItem | null => {
      const cleanLabel = label.trim();
      if (!cleanLabel) return null;
      if (moodTags.some((t) => t.label === cleanLabel)) {
        showToast(`心情标签「${cleanLabel}」已存在`, 'info');
        return null;
      }
      const created: MoodTagItem = {
        id: `mood-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: cleanLabel,
        hint: hint?.trim() || `按「${cleanLabel}」此刻状态，为你挑选合拍的家常治愈菜`,
        keywords: [cleanLabel],
        isCustom: true,
      };
      setMoodTags((prev) => [...prev, created]);
      showToast(`已添加心情标签「${cleanLabel}」`, 'success');
      return created;
    },
    [moodTags, showToast]
  );

  const removeMoodTag = useCallback(
    (id: string) => {
      setMoodTags((prev) => prev.filter((t) => t.id !== id));
      showToast('已移除该心情标签', 'info');
    },
    [showToast]
  );

  const addHomeFilterTag = useCallback(
    (label: string): HomeFilterTag | null => {
      const cleanLabel = label.trim();
      if (!cleanLabel) return null;
      if (homeFilterTags.some((t) => t.label === cleanLabel)) {
        showToast(`筛选标签「${cleanLabel}」已存在`, 'info');
        return null;
      }
      const created: HomeFilterTag = {
        id: `hf-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: cleanLabel,
        group: 'custom',
        keywords: [cleanLabel],
        isCustom: true,
      };
      setHomeFilterTags((prev) => [...prev, created]);
      showToast(`已添加首页标签「${cleanLabel}」`, 'success');
      return created;
    },
    [homeFilterTags, showToast]
  );

  const removeHomeFilterTag = useCallback(
    (id: string) => {
      setHomeFilterTags((prev) => prev.filter((t) => t.id !== id));
      showToast('已移除该筛选标签', 'info');
    },
    [showToast]
  );

  const setGestureEnabled = useCallback((enabled: boolean) => {
    setGestureEnabledState(enabled);
  }, []);

  const setGestureMode = useCallback((mode: GestureMode) => {
    setGestureModeState(mode);
  }, []);

  const reportGestureFeedback = useCallback((action: string, label: string) => {
    setLastGestureFeedback({ action, label, ts: Date.now() });
  }, []);

  const toggleBasketItem = useCallback((name: string) => {
    setBasketNamesState((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  }, []);

  const setBasketNames = useCallback((names: string[]) => {
    setBasketNamesState(Array.from(new Set(names)));
  }, []);

  const clearBasket = useCallback(() => setBasketNamesState([]), []);

  const getMealPlan = useCallback(
    (goal: FitnessGoalType, planId?: string) => {
      if (planId && savedMealPlanRecords[planId]) {
        return savedMealPlanRecords[planId];
      }
      return activeMealPlans[goal];
    },
    [activeMealPlans, savedMealPlanRecords]
  );

  const swapSingleMeal = useCallback(
    (goal: FitnessGoalType, slot: MealSlot) => {
      setActiveMealPlans((prev) => {
        const curr = prev[goal];
        const pool = FITNESS_MEAL_POOL[goal][slot];
        const idx = pool.findIndex((opt) => opt.id === curr.meals[slot].id);
        const nextOption = pool[(idx + 1) % pool.length];
        const nextMeals = { ...curr.meals, [slot]: nextOption };
        const totalCalories =
          nextMeals.breakfast.calories +
          nextMeals.lunch.calories +
          nextMeals.snack.calories +
          nextMeals.dinner.calories;
        return {
          ...prev,
          [goal]: {
            ...curr,
            meals: nextMeals,
            totalCalories,
          },
        };
      });
      showToast('已为你换好本餐搭配', 'success');
    },
    [showToast]
  );

  const regenerateDailyMealPlan = useCallback(
    (goal: FitnessGoalType) => {
      const seed = Math.floor(Math.random() * 10) + 1;
      const current = activeMealPlans[goal];
      const pool = FITNESS_MEAL_POOL[goal];
      const pickDifferent = (slot: MealSlot, offset: number): MealOption => {
        const list = pool[slot];
        const currId = current.meals[slot].id;
        const candidates = list.filter((item) => item.id !== currId);
        const src = candidates.length > 0 ? candidates : list;
        return src[(seed + offset) % src.length];
      };
      const breakfast = pickDifferent('breakfast', 0);
      const lunch = pickDifferent('lunch', 1);
      const snack = pickDifferent('snack', 2);
      const dinner = pickDifferent('dinner', 3);
      const nextPlan: DailyMealPlan = {
        id: `plan-${goal}-${Date.now()}`,
        goal,
        title: FITNESS_GOAL_META[goal].title,
        meals: { breakfast, lunch, snack, dinner },
        totalCalories: breakfast.calories + lunch.calories + snack.calories + dinner.calories,
        createdAt: new Date().toLocaleDateString('zh-CN'),
      };
      setActiveMealPlans((prev) => ({ ...prev, [goal]: nextPlan }));
      showToast('已为你重新生成一套营养一日食谱！', 'success');
      return nextPlan;
    },
    [activeMealPlans, showToast]
  );

  const toggleJoinChallenge = useCallback(
    (id: string) => {
      setChallenges((prev) =>
        prev.map((ch) => {
          if (ch.id !== id) return ch;
          const nextJoined = !ch.joined;
          showToast(nextJoined ? `已参加「${ch.title}」` : '已退出该挑战', 'success');
          return {
            ...ch,
            joined: nextJoined,
            participants: Math.max(0, ch.participants + (nextJoined ? 1 : -1)),
          };
        })
      );
    },
    [showToast]
  );

  const addChallenge = useCallback(
    (data: {
      title: string;
      subtitle: string;
      description: string;
      rules: string;
      prizes: string[];
      art?: FoodArtKind;
    }) => {
      const created: Challenge = {
        id: `ch-${Date.now()}`,
        title: data.title,
        subtitle: data.subtitle || `由 ${profile.nickname} 发起`,
        description: data.description,
        rules: data.rules,
        isOfficial: false,
        author: profile.nickname,
        participants: 1,
        likes: 1,
        prizes: data.prizes.length > 0 ? data.prizes : ['一等奖：掌饭荣誉小厨称号'],
        joined: true,
        art: data.art ?? 'tomato-egg',
        tag: '我发起的',
        endDate: '30天后截止',
      };
      setChallenges((prev) => [created, ...prev]);
      showToast('挑战发布成功，快邀请饭搭子来玩吧！', 'success');
    },
    [profile.nickname, showToast]
  );

  const unlockCreative = useCallback(
    (id: string) => {
      setCreatives((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, unlocked: true, learners: item.learners + 1 } : item
        )
      );
      showToast('已模拟解锁该创意配方，立即开练！', 'success');
    },
    [showToast]
  );

  const addCreative = useCallback(
    (data: Omit<CreativeItem, 'id' | 'likes' | 'learners' | 'author' | 'authorAvatar'>) => {
      const created: CreativeItem = {
        ...data,
        id: `cr-${Date.now()}`,
        author: profile.nickname,
        authorAvatar: profile.avatarEmoji,
        likes: 1,
        learners: 1,
        unlocked: true,
      };
      setCreatives((prev) => [created, ...prev]);
      showToast('自创作品已发布到创意广场！', 'success');
    },
    [profile.avatarEmoji, profile.nickname, showToast]
  );

  const addSeasonalDish = useCallback(
    (data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>) => {
      const created: SeasonalDish = {
        ...data,
        id: `sd-${Date.now()}`,
        isOfficial: false,
        author: profile.nickname,
        likes: 1,
        comments: [],
      };
      setSeasonalDishes((prev) => [created, ...prev]);
      showToast(`已推荐时令美食「${created.name}」！`, 'success');
    },
    [profile.nickname, showToast]
  );

  const addSeasonalDishComment = useCallback(
    (dishId: string, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      setSeasonalDishes((prev) =>
        prev.map((dish) =>
          dish.id === dishId
            ? {
                ...dish,
                comments: [
                  ...(dish.comments ?? []),
                  {
                    id: `sc-${Date.now()}`,
                    author: profile.nickname,
                    avatar: profile.avatarEmoji,
                    content: clean,
                    createdAt: '刚刚',
                  },
                ],
              }
            : dish
        )
      );
      showToast('风评已发布', 'success');
    },
    [profile.avatarEmoji, profile.nickname, showToast]
  );

  const addRestaurant = useCallback(
    (data: Omit<RestaurantSpot, 'id'>) => {
      setRestaurants((prev) => [{ ...data, id: `rest-${Date.now()}` }, ...prev]);
      showToast('感谢分享！你的宝藏店铺已收录', 'success');
    },
    [showToast]
  );

  const addPost = useCallback(
    (data: {
      title: string;
      content: string;
      tags: string[];
      art: FoodArtKind;
      imageUrl?: string;
      recipeId?: string;
      challengeId?: string;
    }) => {
      const created: CommunityPost = {
        id: `post-${Date.now()}`,
        author: profile.nickname,
        authorId: profile.id,
        authorAvatar: profile.avatarEmoji,
        isFollowed: true,
        city: profile.city,
        title: data.title,
        content: data.content,
        art: data.art,
        imageUrl: data.imageUrl,
        tags: data.tags.length > 0 ? data.tags : ['#掌饭打卡'],
        recipeId: data.recipeId,
        challengeId: data.challengeId,
        likes: 1,
        comments: [],
        createdAt: '刚刚',
        encouragementBadge: data.challengeId ? '大赛参赛作品 🏆' : '新鲜出炉 ✨',
        isMine: true,
      };
      setPosts((prev) => [created, ...prev]);
      if (data.challengeId) {
        setChallenges((prev) =>
          prev.map((ch) =>
            ch.id === data.challengeId
              ? {
                  ...ch,
                  joined: true,
                  participants: ch.joined ? ch.participants : ch.participants + 1,
                }
              : ch
          )
        );
        showToast('参赛帖子发布成功！已自动计入大赛点赞排行', 'success');
      } else {
        showToast('作品发布成功！已同步到社区与我的作品', 'success');
      }
    },
    [profile.avatarEmoji, profile.city, profile.id, profile.nickname, showToast]
  );

  const addPostComment = useCallback(
    (postId: string, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: [
                  ...post.comments,
                  {
                    id: `cmt-${Date.now()}`,
                    author: profile.nickname,
                    avatar: profile.avatarEmoji,
                    content: clean,
                    createdAt: '刚刚',
                  },
                ],
              }
            : post
        )
      );
      showToast('评论已发送，温暖互动 +1', 'success');
    },
    [profile.avatarEmoji, profile.nickname, showToast]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const addToCart = useCallback(
    (item: MarketItem) => {
      setCart((prev) => {
        const exists = prev.find((c) => c.item.id === item.id);
        if (exists) {
          return prev.map((c) =>
            c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
          );
        }
        return [...prev, { item, quantity: 1 }];
      });
      showToast(`已将「${item.name.slice(0, 12)}…」加入购物车`, 'success');
    },
    [showToast]
  );

  const updateCartQty = useCallback((itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((itemId: string) => {
    setCart((prev) => prev.filter((c) => c.item.id !== itemId));
  }, []);

  const checkoutCart = useCallback(() => {
    if (cart.length === 0) return null;
    const total = Number(
      cart.reduce((sum, c) => sum + c.item.price * c.quantity, 0).toFixed(2)
    );
    const order: OrderItem = {
      id: `ZF${Date.now().toString().slice(-6)}`,
      items: cart,
      total,
      status: '已下单',
      createdAt: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
    };
    setOrders((prev) => [order, ...prev]);
    setCart([]);
    showToast(`模拟下单成功！合计 ¥${total}`, 'success');
    return order;
  }, [cart, showToast]);

  const saveDraft = useCallback(
    (data: Omit<DraftItem, 'id' | 'savedAt'>) => {
      const draft: DraftItem = {
        ...data,
        id: `dr-${Date.now()}`,
        savedAt: '刚刚',
      };
      setDrafts((prev) => [draft, ...prev]);
      showToast('已保存到我的草稿', 'info');
    },
    [showToast]
  );

  const deleteDraft = useCallback((id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const isFavorited = useCallback(
    (category: FavoriteCategory, id: string) => favorites[category].includes(id),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => {
      const exists = favorites[category].includes(id);
      setFavorites((prev) => ({
        ...prev,
        [category]: exists ? prev[category].filter((x) => x !== id) : [id, ...prev[category]],
      }));
      if (!exists && category === 'mealPlans' && extraPlan) {
        setSavedMealPlanRecords((prev) => ({ ...prev, [extraPlan.id]: extraPlan }));
      }
      showToast(exists ? '已取消收藏' : '已加入「我的-收藏」', 'success');
    },
    [favorites, showToast]
  );

  const isLiked = useCallback(
    (category: FavoriteCategory, id: string) => likes[category].includes(id),
    [likes]
  );

  const toggleLike = useCallback(
    (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => {
      const exists = likes[category].includes(id);
      setLikes((prev) => ({
        ...prev,
        [category]: exists ? prev[category].filter((x) => x !== id) : [id, ...prev[category]],
      }));
      if (!exists && category === 'mealPlans' && extraPlan) {
        setSavedMealPlanRecords((prev) => ({ ...prev, [extraPlan.id]: extraPlan }));
      }
      if (category === 'notes') {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === id ? { ...p, likes: Math.max(0, p.likes + (exists ? -1 : 1)) } : p
          )
        );
      }
    },
    [likes]
  );

  const addCheckIn = useCallback(
    (data: {
      recipeId: string;
      recipeName: string;
      art: FoodArtKind;
      imageUrl?: string;
      note: string;
      moodEmoji?: string;
    }) => {
      const rec: CheckInRecord = {
        id: `chk-${Date.now()}`,
        recipeId: data.recipeId,
        recipeName: data.recipeName,
        art: data.art,
        imageUrl: data.imageUrl,
        note: data.note,
        moodEmoji: data.moodEmoji ?? '🎉',
        createdAt: '刚刚',
      };
      setCheckIns((prev) => [rec, ...prev]);
      showToast('做饭打卡成功！勋章进度 +1', 'success');
    },
    [showToast]
  );

  const badges = useMemo<BadgeItem[]>(() => {
    const myPostsCount = posts.filter((p) => p.isMine).length;
    const totalFavs =
      favorites.notes.length +
      favorites.recipes.length +
      favorites.challenges.length +
      favorites.mealPlans.length;
    return [
      {
        id: 'b-first-fire',
        title: '初试烟火',
        emoji: '🔥',
        description: '完成至少 1 次下厨打卡，迈出勇敢的第一步！',
        requirement: '完成 1 次做饭打卡',
        unlocked: checkIns.length >= 1,
        progress: Math.min(checkIns.length, 1),
        target: 1,
      },
      {
        id: 'b-fridge-keeper',
        title: '冰箱大管家',
        emoji: '🧊',
        description: '细心管理冰箱食材保质期，零浪费生活家！',
        requirement: '冰箱记录达到 5 样食材',
        unlocked: fridgeItems.length >= 5,
        progress: Math.min(fridgeItems.length, 5),
        target: 5,
      },
      {
        id: 'b-warm-sharer',
        title: '温暖分享家',
        emoji: '🌸',
        description: '在社区分享你的做饭小确幸，治愈更多饭搭子',
        requirement: '发布 1 篇社区作品',
        unlocked: myPostsCount >= 1,
        progress: Math.min(myPostsCount, 1),
        target: 1,
      },
      {
        id: 'b-master-3',
        title: '掌饭小当家',
        emoji: '👨‍🍳',
        description: '累计完成 3 次下厨学习打卡，厨艺肉眼可见地进步！',
        requirement: '累计完成 3 次打卡',
        unlocked: checkIns.length >= 3,
        progress: Math.min(checkIns.length, 3),
        target: 3,
      },
      {
        id: 'b-collector',
        title: '灵感收藏家',
        emoji: '⭐',
        description: '珍藏喜爱的食谱、挑战与一日食谱方案',
        requirement: '累计收藏满 5 项内容',
        unlocked: totalFavs >= 5,
        progress: Math.min(totalFavs, 5),
        target: 5,
      },
    ];
  }, [checkIns.length, favorites, fridgeItems.length, posts]);

  const appendChatMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const created: ChatMessage = {
      ...msg,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
    };
    setChatMessages((prev) => [...prev, created]);
    return created;
  }, []);

  const clearChat = useCallback(() => {
    setChatMessages(INITIAL_CHAT);
    showToast('已重置小厨对话记录', 'info');
  }, [showToast]);

  const buildOfflineAssistantReply = useCallback(
    (userText: string): { content: string; recommendedRecipeIds: string[] } => {
      const q = userText.trim();
      const fridgeList = fridgeItems.map((i) => i.name);
      const expiring = fridgeItems.filter((i) => i.remainingDays <= 2).map((i) => i.name);
      const dislikeText =
        profile.dislikes.length > 0 ? `已避开你的忌口（${profile.dislikes.join('、')}）` : '';

      // 1. 冰箱推荐
      if (/冰箱|现有|家里有|快过期|食材/.test(q)) {
        const ranked = [...recipes]
          .map((r) => ({ r, match: getFridgeMatchForRecipe(r) }))
          .sort((a, b) => b.match.ratio - a.match.ratio)
          .slice(0, 2);
        const ids = ranked.map((x) => x.r.id);
        const expHint =
          expiring.length > 0 ? `注意到「${expiring.join('、')}」快到期啦，优先用掉最划算！` : '';
        return {
          content: `翻了翻你的冰箱，现在有 ${fridgeList.slice(0, 6).join('、')}。${expHint}\n结合你平时的「${profile.spiceLevel} · ${profile.saltLevel} · ${profile.defaultServings}人份」口味${dislikeText ? `（${dislikeText}）` : ''}，最推荐这两道马上就能开火的菜：`,
          recommendedRecipeIds: ids,
        };
      }

      // 2. 心情/治愈/低落/累
      if (/低落|难过|emo|开心|烦躁|疲惫|累|心情|安慰/.test(q)) {
        const ids = /烦躁/.test(q)
          ? ['r-fried-tomato-egg', 'r-hot-sour-potato']
          : /疲惫|累/.test(q)
            ? ['r-tomato-egg', 'r-baby-steamed-egg']
            : ['r-fermented-rice-balls', 'r-tomato-beef-soup'];
        return {
          content: `先给你一个大大的拥抱 🫂 不管今天发生了什么，一碗热乎乎的饭菜永远站在你这边。不用折腾复杂步骤，小厨帮你挑了两道超级治愈又零压力的暖心菜，点下面卡片我一步步陪你做～`,
          recommendedRecipeIds: ids,
        };
      }

      // 3. 减脂/增肌/健身/控卡
      if (/减脂|减肥|健身|增肌|控卡|蛋白|轻食|晚餐/.test(q)) {
        return {
          content: `明白！按你的「${profile.dietGoal}」目标，晚上吃得轻盈高蛋白最舒服、完全不挨饿。这两道菜都在 350–440 kcal 左右，做法超简单而且绝不像水煮菜那么寡淡，点卡片即可查看按 ${profile.defaultServings} 人份换算好的精准用量！`,
          recommendedRecipeIds: ['r-chicken-grain-bowl', 'r-shrimp-salad'],
        };
      }

      // 4. 油溅/新手痛点/技巧/调料
      if (/油溅|溅油|翻车|少许|盐|火候|糊锅|怎么切|怎么办/.test(q)) {
        return {
          content: `别怕！新手最容易被「溅油」和「少许盐」劝退，记住小厨 3 条保命口诀：\n1️⃣ 下锅前用厨房纸吸干食材表面水分，油里遇水才会噼啪响；\n2️⃣ 放食材前先把火拧小，贴着锅边轻轻滑入；\n3️⃣ 忘记“少许”这个词！2人份家常炒菜，盐固定放 **半瓷勺（约 3g）**、生抽 **1 瓷勺**，稳稳好吃不咸！\n下面这两道零风险快手菜最适合先练练手：`,
          recommendedRecipeIds: ['r-tomato-egg', 'r-garlic-broccoli'],
        };
      }

      // 5. 宝宝/辅食
      if (/宝宝|辅食|孩子|娃/.test(q)) {
        return {
          content: `带娃辛苦啦！给宝宝做饭讲究嫩滑少盐又省时，这两道 15 分钟内就能出锅，大人小孩都能一起香喷喷地吃：`,
          recommendedRecipeIds: ['r-baby-steamed-egg', 'r-pumpkin-soup'],
        };
      }

      // 6. 饮品/甜品/下午茶
      if (/饮品|甜品|奶茶|咖啡|布丁|下午茶/.test(q)) {
        return {
          content: `在家 5 分钟就能复刻咖啡甜品店同款，低糖还省钱！推荐你试试这两款高颜值自制小确幸：`,
          recommendedRecipeIds: ['r-osmanthus-latte', 'r-caramel-pudding'],
        };
      }

      // 7. 兜底匹配食材或菜名
      const matchedRecipes = recipes.filter(
        (r) =>
          q.includes(r.name) ||
          r.name.includes(q) ||
          r.ingredients.some((i) => q.includes(i.name)) ||
          r.tags.some((t) => q.includes(t))
      );
      if (matchedRecipes.length > 0) {
        return {
          content: `找到和你提到的内容超搭的食谱啦！小厨已经按你常用的 ${profile.defaultServings} 人份和「${profile.spiceLevel}」偏好准备好分步语音教学，点进去直接开工吧～`,
          recommendedRecipeIds: matchedRecipes.slice(0, 2).map((r) => r.id),
        };
      }

      return {
        content: `收到啦～结合你「${profile.spiceLevel} · ${profile.saltLevel}」的口味${dislikeText ? `（${dislikeText}）` : ''}和北京秋日清爽天气，今天推荐这两道人气高又不费劲的菜，点开就能跟着语音一步步做哦！`,
        recommendedRecipeIds: ['r-chestnut-chicken', 'r-tomato-egg'],
      };
    },
    [fridgeItems, getFridgeMatchForRecipe, profile, recipes]
  );

  const getVideosForRecipe = useCallback(
    (recipeId: string) => recipeVideos.filter((v) => v.recipeId === recipeId),
    [recipeVideos]
  );

  const refreshSqliteStats = useCallback(() => {
    setSqliteStatus(emitSqliteStatus());
  }, []);

  const exportSqliteDatabase = useCallback(() => {
    const bytes = exportDatabaseBytes();
    if (!bytes) {
      showToast('SQLite 数据库尚未就绪，请稍后再试', 'warning');
      return;
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/x-sqlite3' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zhangfan-kitchen.sqlite';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出 zhangfan-kitchen.sqlite 数据库文件', 'success');
  }, [showToast]);

  const importSqliteDatabase = useCallback(
    async (file: File) => {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        await importDatabaseBytes(bytes);
        const defaults = buildDefaultSeedState();
        const hydrated = readHydratedState(defaults);
        sqliteReadyRef.current = true;
        applyHydratedState(hydrated);
        setSqliteStatus(getSqliteStatus());
        showToast('已从 .sqlite 文件恢复全部数据', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '导入文件解析失败';
        showToast(`导入 SQLite 失败：${msg}`, 'warning');
      }
    },
    [applyHydratedState, buildDefaultSeedState, showToast]
  );

  const resetSqliteDatabase = useCallback(async () => {
    try {
      const defaults = buildDefaultSeedState();
      await resetDatabase();
      seedFullDatabase(defaults, false);
      await flushSqliteToIndexedDB();
      sqliteReadyRef.current = true;
      const hydrated = readHydratedState(defaults);
      applyHydratedState(hydrated);
      setSqliteStatus(getSqliteStatus());
      showToast('SQLite 数据库已重置为初始种子数据', 'info');
    } catch {
      showToast('重置 SQLite 数据库失败，请稍后重试', 'warning');
    }
  }, [applyHydratedState, buildDefaultSeedState, showToast]);

  const clearLocalCache = useCallback(() => {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith(STORAGE_PREFIX)) {
        localStorage.removeItem(key);
      }
    });
    const defaults = buildDefaultSeedState();
    applyHydratedState(defaults);
    setRecipeIngredientFilter(null);
    setGestureEnabledState(false);
    setGestureModeState('global');
    setLastGestureFeedback(null);
    setRouteStack([{ name: 'onboarding' }]);

    void (async () => {
      try {
        await resetDatabase();
        seedFullDatabase(defaults, false);
        await flushSqliteToIndexedDB();
        sqliteReadyRef.current = true;
        setSqliteStatus(getSqliteStatus());
      } catch {
        // 忽略重置异常
      }
    })();

    showToast('已清空本地缓存并重建 SQLite 种子数据', 'info');
  }, [applyHydratedState, buildDefaultSeedState, showToast]);

  const value: AppContextValue = {
    themeId,
    currentTheme,
    themes: THEMES,
    setThemeId,
    uiStyleId,
    currentUiStyle,
    uiStyles: UI_STYLES,
    setUiStyleId,
    currentRoute,
    activeTab,
    canGoBack: routeStack.length > 1,
    navigate,
    replaceRoute,
    switchTab,
    goBack,
    isLandscapeMode,
    setIsLandscapeMode,
    profile,
    updateProfile,
    completeOnboarding,
    resetOnboarding,
    toggleFriend,
    addFriendBySearch,
    addShowcaseItem,
    recipes,
    ingredients,
    addCustomIngredient,
    fridgeItems,
    recentRecipeIds,
    basketNames,
    recipeIngredientFilter,
    setRecipeIngredientFilter,
    openRecipesByIngredient,
    getRecipeById,
    recordRecipeView,
    getFridgeMatchForRecipe,
    addFridgeItem,
    updateFridgeItem,
    removeFridgeItem,
    toggleBasketItem,
    setBasketNames,
    clearBasket,
    moodTags,
    addMoodTag,
    removeMoodTag,
    homeFilterTags,
    addHomeFilterTag,
    removeHomeFilterTag,
    gestureEnabled,
    setGestureEnabled,
    gestureMode,
    setGestureMode,
    lastGestureFeedback,
    reportGestureFeedback,
    activeMealPlans,
    savedMealPlanRecords,
    getMealPlan,
    swapSingleMeal,
    regenerateDailyMealPlan,
    challenges,
    toggleJoinChallenge,
    addChallenge,
    creatives,
    unlockCreative,
    addCreative,
    seasonalDishes,
    addSeasonalDish,
    addSeasonalDishComment,
    restaurants,
    addRestaurant,
    posts,
    addPost,
    addPostComment,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    marketItems,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    checkoutCart,
    orders,
    drafts,
    saveDraft,
    deleteDraft,
    favorites,
    likes,
    isFavorited,
    toggleFavorite,
    isLiked,
    toggleLike,
    checkIns,
    addCheckIn,
    badges,
    chatMessages,
    appendChatMessage,
    clearChat,
    buildOfflineAssistantReply,
    toasts,
    showToast,
    clearLocalCache,
    sqliteStatus,
    recipeVideos,
    getVideosForRecipe,
    exportSqliteDatabase,
    importSqliteDatabase,
    refreshSqliteStats,
    resetSqliteDatabase,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp 必须在 AppProvider 内部调用');
  }
  return ctx;
}
