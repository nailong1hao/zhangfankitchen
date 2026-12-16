import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient, clearAuthToken, getAuthToken, setAuthToken, setUnauthorizedHandler } from '../api/client';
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
  INITIAL_DM_THREADS,
  INITIAL_DRAFTS,
  INITIAL_FRIDGE_ITEMS,
  INITIAL_INGREDIENTS,
  INITIAL_MARKET_ITEMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_RECIPES,
  INITIAL_RESTAURANTS,
  INITIAL_SEASONAL_DISHES,
  MOOD_OPTIONS,
  parseNaturalList,
  THEMES,
  UI_STYLES,
} from '../data/mockData';
import { RECIPE_VIDEO_CATALOG } from '../data/videoCatalog';
import type {
  AuthUser,
  BadgeItem,
  CartItem,
  Challenge,
  ChatMessage,
  CheckInRecord,
  CommunityPost,
  CreativeItem,
  DailyMealPlan,
  DirectMessage,
  DirectMessageThread,
  DraftItem,
  FavoriteBucket,
  FavoriteCategory,
  FitnessGoalType,
  FoodArtKind,
  FridgeItem,
  GestureFeedback,
  GestureMode,
  HomeFilterTag,
  HydratedAppState,
  Ingredient,
  IngredientCategory,
  MarketItem,
  MealOption,
  MealSlot,
  MoodTagItem,
  MoodType,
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

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

const DM_PEER_PALETTE = ['#FDF1E8', '#E8EFE3', '#FDEFD9', '#EFE8F3', '#E4F0F2'];

function pickDmPeerColor(peerName: string): string {
  let hash = 0;
  for (let i = 0; i < peerName.length; i += 1) {
    hash = (hash * 31 + peerName.charCodeAt(i)) >>> 0;
  }
  return DM_PEER_PALETTE[hash % DM_PEER_PALETTE.length];
}

function resolveCheckInMood(input: {
  moodId?: string;
  moodLabel?: string;
  moodEmoji?: string;
  fallbackMoodId?: MoodType;
}): { moodId: string; moodLabel: string; moodEmoji: string } {
  const aliasMap: Record<string, MoodType> = {
    happy: 'happy',
    calm: 'calm',
    tired: 'tired',
    sad: 'sad',
    down: 'sad',
    anxious: 'anxious',
    irritable: 'anxious',
  };
  const rawId = input.moodId?.trim().toLowerCase();
  if (rawId === 'excited') {
    return {
      moodId: 'excited',
      moodLabel: input.moodLabel?.trim() || '超满足',
      moodEmoji: input.moodEmoji?.trim() || '🎉',
    };
  }
  if (rawId && aliasMap[rawId]) {
    const found = MOOD_OPTIONS.find((m) => m.id === aliasMap[rawId]);
    return {
      moodId: aliasMap[rawId],
      moodLabel: input.moodLabel?.trim() || found?.label || '开心',
      moodEmoji: input.moodEmoji?.trim() || found?.emoji || '😄',
    };
  }
  if (input.moodEmoji?.trim()) {
    const byEmoji = MOOD_OPTIONS.find((m) => m.emoji === input.moodEmoji?.trim());
    if (byEmoji) {
      return {
        moodId: rawId || byEmoji.id,
        moodLabel: input.moodLabel?.trim() || byEmoji.label,
        moodEmoji: input.moodEmoji.trim(),
      };
    }
  }
  const fallback = MOOD_OPTIONS.find((m) => m.id === (input.fallbackMoodId ?? 'happy')) ?? MOOD_OPTIONS[0];
  return {
    moodId: rawId || fallback.id,
    moodLabel: input.moodLabel?.trim() || fallback.label,
    moodEmoji: input.moodEmoji?.trim() || fallback.emoji,
  };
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

const INITIAL_DB_STATUS: SqliteDbStatus = {
  ready: false,
  engine: 'loading',
  dbSizeBytes: 0,
  lastSyncedAt: '',
  persistedOnServer: true,
  tables: [],
};

export interface AppContextValue {
  // 认证与多用户状态
  authUser: AuthUser | null;
  authLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, nickname?: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;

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
  selectedMoodId: MoodType;
  setSelectedMoodId: (moodId: MoodType) => void;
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
  addCreative: (
    data: Omit<
      CreativeItem,
      'id' | 'likes' | 'learners' | 'author' | 'authorAvatar' | 'ingredients' | 'steps'
    > & {
      ingredients: string[] | string;
      steps: string[] | string;
    }
  ) => void;
  seasonalDishes: SeasonalDish[];
  addSeasonalDish: (data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>) => void;
  addSeasonalDishComment: (dishId: string, content: string) => void;
  isSeasonalDishLiked: (dishId: string) => boolean;
  toggleSeasonalDishLike: (dishId: string) => void;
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
  deletePost: (postId: string) => void;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markAllNotificationsRead: () => void;

  // 私信 (Direct Messages)
  dmThreads: DirectMessageThread[];
  unreadDmCount: number;
  activeDmPeer: string | null;
  setActiveDmPeer: (peerName: string | null) => void;
  refreshDirectMessages: () => Promise<void>;
  sendDirectMessage: (peerName: string, content: string, peerAvatar?: string) => Promise<void>;
  markDmRead: (peerName: string) => void;
  openDmWith: (peerName: string, peerAvatar?: string) => void;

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
    moodId?: string;
    moodLabel?: string;
  }) => void;
  badges: BadgeItem[];

  // 小厨助手
  chatMessages: ChatMessage[];
  sendAssistantMessage: (message: string, imageLabel?: string) => Promise<void>;
  appendChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => ChatMessage;
  clearChat: () => Promise<void>;
  buildOfflineAssistantReply: (userText: string) => { content: string; recommendedRecipeIds: string[] };

  // Toast 与缓存
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  clearLocalCache: () => void;

  // 后端 SQLite 数据库（node:sqlite）
  sqliteStatus: SqliteDbStatus;
  recipeVideos: RecipeVideoItem[];
  getVideosForRecipe: (recipeId: string) => RecipeVideoItem[];
  exportSqliteDatabase: () => Promise<void>;
  refreshSqliteStats: () => Promise<void>;
  resetSqliteDatabase: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getAuthToken()));

  // 统一采用掌饭奶油鼠尾草主题，保留 setter 签名以兼容历史调用
  const themeId: ThemeId = 'chef-sage';
  const uiStyleId: UiStyleId = 'chef';

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [routeStack, setRouteStack] = useState<RouteView[]>([{ name: 'tab', tab: 'home' }]);
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);

  const [recipes, setRecipes] = useState<Recipe[]>(INITIAL_RECIPES);
  const [recipeVideos, setRecipeVideos] = useState<RecipeVideoItem[]>(RECIPE_VIDEO_CATALOG);
  const [baseIngredients, setBaseIngredients] = useState<Ingredient[]>(INITIAL_INGREDIENTS);
  const [customIngredients, setCustomIngredients] = useState<Ingredient[]>([]);

  const ingredients = useMemo<Ingredient[]>(() => {
    const builtInNames = new Set(baseIngredients.map((item) => item.name));
    const uniqueCustom = customIngredients.filter((item) => !builtInNames.has(item.name));
    return [...uniqueCustom, ...baseIngredients];
  }, [baseIngredients, customIngredients]);

  const [fridgeItems, setFridgeItems] = useState<FridgeItem[]>(INITIAL_FRIDGE_ITEMS);
  const [recentRecipeIds, setRecentRecipeIds] = useState<string[]>(['r-tomato-egg', 'r-chicken-grain-bowl']);
  const [basketNames, setBasketNamesState] = useState<string[]>(['番茄', '鸡蛋']);
  const [recipeIngredientFilter, setRecipeIngredientFilter] = useState<string | null>(null);

  const [selectedMoodId, setSelectedMoodId] = useState<MoodType>('happy');
  const [moodTags, setMoodTags] = useState<MoodTagItem[]>(DEFAULT_MOOD_TAGS);
  const [homeFilterTags, setHomeFilterTags] = useState<HomeFilterTag[]>(DEFAULT_HOME_FILTER_TAGS);

  const [gestureEnabled, setGestureEnabledState] = useState<boolean>(false);
  const [gestureMode, setGestureModeState] = useState<GestureMode>('global');
  const [lastGestureFeedback, setLastGestureFeedback] = useState<GestureFeedback | null>(null);

  const [activeMealPlans, setActiveMealPlans] = useState<Record<FitnessGoalType, DailyMealPlan>>(() =>
    buildInitialMealPlans()
  );
  const [savedMealPlanRecords, setSavedMealPlanRecords] = useState<Record<string, DailyMealPlan>>(() => {
    const defaults = buildInitialMealPlans();
    return { [defaults['fat-loss'].id]: defaults['fat-loss'] };
  });

  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);
  const [creatives, setCreatives] = useState<CreativeItem[]>(INITIAL_CREATIVES);
  const [seasonalDishes, setSeasonalDishes] = useState<SeasonalDish[]>(INITIAL_SEASONAL_DISHES);
  const [restaurants, setRestaurants] = useState<RestaurantSpot[]>(INITIAL_RESTAURANTS);
  const [posts, setPosts] = useState<CommunityPost[]>(INITIAL_POSTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [dmThreads, setDmThreads] = useState<DirectMessageThread[]>(INITIAL_DM_THREADS);
  const [activeDmPeer, setActiveDmPeer] = useState<string | null>(null);
  const [marketItems] = useState<MarketItem[]>(INITIAL_MARKET_ITEMS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>(INITIAL_DRAFTS);
  const [favorites, setFavorites] = useState<FavoriteBucket>(DEFAULT_FAVORITES);
  const [likes, setLikes] = useState<FavoriteBucket>(DEFAULT_LIKES);
  const [likedSeasonalIds, setLikedSeasonalIds] = useState<string[]>([]);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>(INITIAL_CHECKINS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [sqliteStatus, setSqliteStatus] = useState<SqliteDbStatus>(INITIAL_DB_STATUS);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
  }, []);

  const applyHydratedState = useCallback((next: HydratedAppState) => {
    setProfile(next.profile ?? DEFAULT_USER_PROFILE);
    setCustomIngredients(next.customIngredients ?? []);
    if (next.ingredients && next.ingredients.length > 0) {
      setBaseIngredients(next.ingredients.filter((i) => !i.isCustom));
    }
    setFridgeItems(next.fridgeItems ?? []);
    setRecentRecipeIds(next.recentRecipeIds ?? []);
    setBasketNamesState(next.basketNames ?? []);
    setMoodTags(next.moodTags && next.moodTags.length > 0 ? next.moodTags : DEFAULT_MOOD_TAGS);
    setHomeFilterTags(
      next.homeFilterTags && next.homeFilterTags.length > 0 ? next.homeFilterTags : DEFAULT_HOME_FILTER_TAGS
    );
    const defaultPlans = buildInitialMealPlans();
    setActiveMealPlans(next.activeMealPlans ?? defaultPlans);
    setSavedMealPlanRecords(next.savedMealPlanRecords ?? {});
    setChallenges(next.challenges ?? INITIAL_CHALLENGES);
    setCreatives(next.creatives ?? INITIAL_CREATIVES);
    setSeasonalDishes(next.seasonalDishes ?? INITIAL_SEASONAL_DISHES);
    setRestaurants(next.restaurants ?? INITIAL_RESTAURANTS);
    setPosts(next.posts ?? []);
    setNotifications(next.notifications ?? []);
    setDmThreads(next.dmThreads && next.dmThreads.length > 0 ? next.dmThreads : INITIAL_DM_THREADS);
    setActiveDmPeer(null);
    setCart(next.cart ?? []);
    setOrders(next.orders ?? []);
    setDrafts(next.drafts ?? []);
    setFavorites(next.favorites ?? { notes: [], recipes: [], challenges: [], mealPlans: [] });
    setLikes(next.likes ?? { notes: [], recipes: [], challenges: [], mealPlans: [] });
    setLikedSeasonalIds(next.likedSeasonalIds ?? []);
    setCheckIns(next.checkIns ?? []);
    setChatMessages(next.chatMessages && next.chatMessages.length > 0 ? next.chatMessages : INITIAL_CHAT);
    if (next.recipes && next.recipes.length > 0) {
      setRecipes(next.recipes);
    }
    if (next.recipeVideos && next.recipeVideos.length > 0) {
      setRecipeVideos(next.recipeVideos);
    }
    setRecipeIngredientFilter(null);
    setIsLandscapeMode(false);
    setRouteStack(next.profile?.onboarded ? [{ name: 'tab', tab: 'home' }] : [{ name: 'onboarding' }]);
  }, []);

  const refreshSqliteStats = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const stats = await apiClient.getDbStats();
      setSqliteStatus({
        ...stats,
        engine: stats.engine ?? 'node:sqlite',
        persistedOnServer: stats.persistedOnServer ?? true,
      });
    } catch (err) {
      setSqliteStatus((prev) => ({
        ...prev,
        ready: false,
        engine: 'error',
        errorMessage: err instanceof Error ? err.message : '无法获取后端数据库状态',
      }));
    }
  }, []);

  const authUserRef = useRef<AuthUser | null>(null);
  authUserRef.current = authUser;

  // 注册全局 401 自动登出回调
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (authUserRef.current) {
        setAuthUser(null);
        setSqliteStatus(INITIAL_DB_STATUS);
        showToast('登录凭证已失效，请重新登录', 'warning');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [showToast]);

  // 首次启动时检查本地 JWT Token 并水合用户数据
  useEffect(() => {
    let cancelled = false;
    const token = getAuthToken();
    if (!token) {
      setAuthLoading(false);
      return () => {
        cancelled = true;
      };
    }

    Promise.all([apiClient.getMe(), apiClient.getBootstrap()])
      .then(([meRes, state]) => {
        if (cancelled) return;
        setAuthUser(meRes.user);
        applyHydratedState(state);
        void refreshSqliteStats();
      })
      .catch(() => {
        if (cancelled) return;
        clearAuthToken();
        setAuthUser(null);
      })
      .finally(() => {
        if (!cancelled) {
          setAuthLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyHydratedState, refreshSqliteStats]);

  const finishAuthSuccess = useCallback(
    (token: string, user: AuthUser, state: HydratedAppState, toastText: string) => {
      setAuthToken(token);
      setAuthUser(user);
      applyHydratedState(state);
      void refreshSqliteStats();
      showToast(toastText, 'success');
    },
    [applyHydratedState, refreshSqliteStats, showToast]
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await apiClient.login({ username, password });
      finishAuthSuccess(res.token, res.user, res.state, `欢迎回来，${res.state.profile.nickname}！`);
    },
    [finishAuthSuccess]
  );

  const register = useCallback(
    async (username: string, password: string, nickname?: string) => {
      const res = await apiClient.register({ username, password, nickname });
      finishAuthSuccess(res.token, res.user, res.state, '账号创建成功，欢迎开启专属厨房！');
    },
    [finishAuthSuccess]
  );

  const loginDemo = useCallback(async () => {
    const res = await apiClient.loginDemo();
    finishAuthSuccess(res.token, res.user, res.state, `已一键登录演示账号 (${res.user.username})`);
  }, [finishAuthSuccess]);

  const logout = useCallback(() => {
    clearAuthToken();
    setAuthUser(null);
    setLikedSeasonalIds([]);
    setDmThreads(INITIAL_DM_THREADS);
    setActiveDmPeer(null);
    setGestureEnabledState(false);
    setIsLandscapeMode(false);
    setSqliteStatus(INITIAL_DB_STATUS);
    setRouteStack([{ name: 'tab', tab: 'home' }]);
    showToast('已退出登录', 'info');
  }, [showToast]);

  const currentTheme = useMemo(
    () => THEMES.find((t) => t.id === themeId) ?? THEMES[0],
    [themeId]
  );

  const currentUiStyle = useMemo(
    () => UI_STYLES.find((s) => s.id === uiStyleId) ?? UI_STYLES[0],
    [uiStyleId]
  );

  // 同步 HTML 统一奶油鼠尾草主题属性与状态栏颜色
  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.dataset.style = uiStyleId;
    document.documentElement.dataset.colorScheme = 'light';
    document.documentElement.style.colorScheme = 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', currentTheme.themeColor);
    }
    writeStorage('theme_v2', themeId);
    writeStorage('style_v2', uiStyleId);
  }, [themeId, uiStyleId, currentTheme]);

  // 保留主题与风格 setter 签名作为安全空操作，确保旧调用方不报错
  const setThemeId = useCallback((_id: ThemeId) => {
    // 主题已统一为掌饭奶油鼠尾草色系
  }, []);

  const setUiStyleId = useCallback((_id: UiStyleId) => {
    // 界面风格已统一为掌饭柔暖风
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

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      const prevProfile = profile;
      setProfile((prev) => ({ ...prev, ...patch }));
      void apiClient
        .patchProfile(patch)
        .then((res) => {
          if (res.profile) setProfile(res.profile);
        })
        .catch((err) => {
          setProfile(prevProfile);
          showToast(getApiErrorMessage(err, '资料保存失败，已恢复原设置'), 'warning');
        });
    },
    [profile, showToast]
  );

  const completeOnboarding = useCallback(
    (patch?: Partial<UserProfile>) => {
      const prevProfile = profile;
      const prevRouteStack = routeStack;
      const nextPatch: Partial<UserProfile> = {
        ...patch,
        themeId,
        uiStyleId,
        onboarded: true,
      };
      setProfile((prev) => ({ ...prev, ...nextPatch }));
      setRouteStack([{ name: 'tab', tab: 'home' }]);
      void apiClient
        .patchProfile(nextPatch)
        .then((res) => {
          if (res.profile) setProfile(res.profile);
          showToast('专属厨房已就绪，开始今日美味吧！', 'success');
        })
        .catch((err) => {
          setProfile(prevProfile);
          setRouteStack(prevRouteStack);
          showToast(getApiErrorMessage(err, '引导信息同步失败，请稍后重试'), 'warning');
        });
    },
    [profile, routeStack, showToast, themeId, uiStyleId]
  );

  const resetOnboarding = useCallback(() => {
    const prevProfile = profile;
    const prevRouteStack = routeStack;
    setProfile((prev) => ({ ...prev, onboarded: false }));
    setRouteStack([{ name: 'onboarding' }]);
    void apiClient
      .patchProfile({ onboarded: false })
      .then((res) => {
        if (res.profile) setProfile(res.profile);
      })
      .catch((err) => {
        setProfile(prevProfile);
        setRouteStack(prevRouteStack);
        showToast(getApiErrorMessage(err, '重置引导状态失败，请稍后重试'), 'warning');
      });
  }, [profile, routeStack, showToast]);

  const toggleFriend = useCallback(
    (friendId: string) => {
      const prevProfile = profile;
      setProfile((prev) => {
        const friends = prev.friends.map((f) =>
          f.id === friendId ? { ...f, isAdded: !f.isAdded } : f
        );
        const friendsCount = friends.filter((f) => f.isAdded).length;
        return { ...prev, friends, friendsCount };
      });
      void apiClient
        .toggleFriend(friendId)
        .then((res) => {
          if (res.profile) setProfile(res.profile);
          showToast('好友状态已更新', 'success');
        })
        .catch((err) => {
          setProfile(prevProfile);
          showToast(getApiErrorMessage(err, '好友状态更新失败，请重试'), 'warning');
        });
    },
    [profile, showToast]
  );

  const addFriendBySearch = useCallback(
    (nicknameOrId: string) => {
      const clean = nicknameOrId.trim();
      if (!clean) return;
      const prevProfile = profile;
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
          id: makeClientId('frd'),
          nickname: clean,
          avatar: '🍽️',
          personaLabel: '掌饭饭搭子',
          bio: '很高兴认识你，一起交换拿手好菜！',
          isAdded: true,
        };
        const friends = [newFriend, ...prev.friends];
        return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
      });
      void apiClient
        .addFriend(clean)
        .then((res) => {
          if (res.profile) setProfile(res.profile);
          showToast(`已添加「${clean}」为饭搭子好友`, 'success');
        })
        .catch((err) => {
          setProfile(prevProfile);
          showToast(getApiErrorMessage(err, `添加好友「${clean}」失败，请重试`), 'warning');
        });
    },
    [profile, showToast]
  );

  const addShowcaseItem = useCallback(
    (item: Omit<ShowcaseItem, 'id'>) => {
      const prevProfile = profile;
      const tempId = makeClientId('sc');
      setProfile((prev) => ({
        ...prev,
        showcaseItems: [{ ...item, id: tempId }, ...prev.showcaseItems],
      }));
      void apiClient
        .addShowcaseItem({ ...item, id: tempId })
        .then((res) => {
          if (res.profile) {
            setProfile(res.profile);
          } else if (res.item && res.item.id !== tempId) {
            setProfile((prev) => ({
              ...prev,
              showcaseItems: prev.showcaseItems.map((s) => (s.id === tempId ? res.item! : s)),
            }));
          }
          showToast('已上架到我的橱窗', 'success');
        })
        .catch((err) => {
          setProfile(prevProfile);
          showToast(getApiErrorMessage(err, '上架橱窗失败，请稍后重试'), 'warning');
        });
    },
    [profile, showToast]
  );

  const getRecipeById = useCallback(
    (id: string) => recipes.find((r) => r.id === id),
    [recipes]
  );

  const recentRecipeIdsRef = useRef(recentRecipeIds);
  recentRecipeIdsRef.current = recentRecipeIds;

  const recordRecipeView = useCallback((recipeId: string) => {
    const prevRecent = recentRecipeIdsRef.current;
    if (prevRecent[0] === recipeId) return;
    const next = [recipeId, ...prevRecent.filter((id) => id !== recipeId)].slice(0, 15);
    recentRecipeIdsRef.current = next;
    setRecentRecipeIds(next);
    void apiClient.putRecentRecipes(next).catch(() => {
      recentRecipeIdsRef.current = prevRecent;
      setRecentRecipeIds(prevRecent);
    });
  }, []);

  const getFridgeMatchForRecipe = useCallback(
    (recipe: Recipe) => {
      const mainIngredients = recipe.ingredients.filter((i) => !i.isSeasoning);
      const fridgeNames = fridgeItems.map((f) => f.name);
      const matched = mainIngredients
        .filter((ing) =>
          fridgeNames.some((fn) => fn.includes(ing.name) || ing.name.includes(fn))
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
      const prevCustom = customIngredients;
      const inferred = inferIngredientCategory(cleanName);
      const created: Ingredient = {
        id: makeClientId('ing-custom'),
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
      void apiClient
        .addCustomIngredient(created)
        .then((res) => {
          if (res.ingredient && res.ingredient.id !== created.id) {
            setCustomIngredients((prev) =>
              prev.map((i) => (i.id === created.id ? res.ingredient! : i))
            );
          }
          showToast(`已将「${created.name}」收录进食材大全`, 'success');
        })
        .catch((err) => {
          setCustomIngredients(prevCustom);
          showToast(getApiErrorMessage(err, `收录食材「${created.name}」失败，请重试`), 'warning');
        });
      return created;
    },
    [customIngredients, ingredients, showToast]
  );

  const addFridgeItem = useCallback(
    (item: Omit<FridgeItem, 'id' | 'addedAt'>) => {
      const prevFridge = fridgeItems;
      const created: FridgeItem = {
        ...item,
        quantity: item.quantity?.trim() ?? '',
        id: makeClientId('fr'),
        addedAt: '刚刚',
      };
      setFridgeItems((prev) => [created, ...prev]);
      void apiClient
        .addFridgeItem(created)
        .then((res) => {
          if (res.item && res.item.id !== created.id) {
            setFridgeItems((prev) => prev.map((it) => (it.id === created.id ? res.item! : it)));
          }
          showToast(`已将「${item.name}」放进冰箱`, 'success');
        })
        .catch((err) => {
          setFridgeItems(prevFridge);
          showToast(getApiErrorMessage(err, `添加食材「${item.name}」失败，请重试`), 'warning');
        });
    },
    [fridgeItems, showToast]
  );

  const updateFridgeItem = useCallback(
    (id: string, patch: Partial<FridgeItem>) => {
      const prevFridge = fridgeItems;
      setFridgeItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
      void apiClient
        .updateFridgeItem(id, patch)
        .then((res) => {
          if (res.item) {
            setFridgeItems((prev) => prev.map((it) => (it.id === id ? res.item! : it)));
          }
          showToast('食材保质期已更新', 'success');
        })
        .catch((err) => {
          setFridgeItems(prevFridge);
          showToast(getApiErrorMessage(err, '更新食材失败，已恢复原状态'), 'warning');
        });
    },
    [fridgeItems, showToast]
  );

  const removeFridgeItem = useCallback(
    (id: string) => {
      const prevFridge = fridgeItems;
      setFridgeItems((prev) => prev.filter((it) => it.id !== id));
      void apiClient
        .deleteFridgeItem(id)
        .then(() => {
          showToast('已从冰箱移除该食材', 'info');
        })
        .catch((err) => {
          setFridgeItems(prevFridge);
          showToast(getApiErrorMessage(err, '移除食材失败，已恢复'), 'warning');
        });
    },
    [fridgeItems, showToast]
  );

  const addMoodTag = useCallback(
    (label: string, hint?: string): MoodTagItem | null => {
      const cleanLabel = label.trim();
      if (!cleanLabel) return null;
      if (moodTags.some((t) => t.label === cleanLabel)) {
        showToast(`心情标签「${cleanLabel}」已存在`, 'info');
        return null;
      }
      const prevMoods = moodTags;
      const created: MoodTagItem = {
        id: makeClientId('mood-custom'),
        label: cleanLabel,
        hint: hint?.trim() || `按「${cleanLabel}」此刻状态，为你挑选合拍的家常治愈菜`,
        keywords: [cleanLabel],
        isCustom: true,
      };
      setMoodTags((prev) => [...prev, created]);
      void apiClient
        .addMoodTag(created)
        .then((res) => {
          if (res.tag && res.tag.id !== created.id) {
            setMoodTags((prev) => prev.map((t) => (t.id === created.id ? res.tag! : t)));
          }
          showToast(`已添加心情标签「${cleanLabel}」`, 'success');
        })
        .catch((err) => {
          setMoodTags(prevMoods);
          showToast(getApiErrorMessage(err, `添加心情标签「${cleanLabel}」失败`), 'warning');
        });
      return created;
    },
    [moodTags, showToast]
  );

  const removeMoodTag = useCallback(
    (id: string) => {
      const prevMoods = moodTags;
      setMoodTags((prev) => prev.filter((t) => t.id !== id));
      void apiClient
        .deleteMoodTag(id)
        .then(() => {
          showToast('已移除该心情标签', 'info');
        })
        .catch((err) => {
          setMoodTags(prevMoods);
          showToast(getApiErrorMessage(err, '移除心情标签失败，已恢复'), 'warning');
        });
    },
    [moodTags, showToast]
  );

  const addHomeFilterTag = useCallback(
    (label: string): HomeFilterTag | null => {
      const cleanLabel = label.trim();
      if (!cleanLabel) return null;
      if (homeFilterTags.some((t) => t.label === cleanLabel)) {
        showToast(`筛选标签「${cleanLabel}」已存在`, 'info');
        return null;
      }
      const prevTags = homeFilterTags;
      const created: HomeFilterTag = {
        id: makeClientId('hf-custom'),
        label: cleanLabel,
        group: 'custom',
        keywords: [cleanLabel],
        isCustom: true,
      };
      setHomeFilterTags((prev) => [...prev, created]);
      void apiClient
        .addFilterTag(created)
        .then((res) => {
          if (res.tag && res.tag.id !== created.id) {
            setHomeFilterTags((prev) => prev.map((t) => (t.id === created.id ? res.tag! : t)));
          }
          showToast(`已添加首页标签「${cleanLabel}」`, 'success');
        })
        .catch((err) => {
          setHomeFilterTags(prevTags);
          showToast(getApiErrorMessage(err, `添加筛选标签「${cleanLabel}」失败`), 'warning');
        });
      return created;
    },
    [homeFilterTags, showToast]
  );

  const removeHomeFilterTag = useCallback(
    (id: string) => {
      const prevTags = homeFilterTags;
      setHomeFilterTags((prev) => prev.filter((t) => t.id !== id));
      void apiClient
        .deleteFilterTag(id)
        .then(() => {
          showToast('已移除该筛选标签', 'info');
        })
        .catch((err) => {
          setHomeFilterTags(prevTags);
          showToast(getApiErrorMessage(err, '移除筛选标签失败，已恢复'), 'warning');
        });
    },
    [homeFilterTags, showToast]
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

  const toggleBasketItem = useCallback(
    (name: string) => {
      const prevBasket = basketNames;
      const next = prevBasket.includes(name)
        ? prevBasket.filter((n) => n !== name)
        : [...prevBasket, name];
      setBasketNamesState(next);
      void apiClient.putBasket(next).catch((err) => {
        setBasketNamesState(prevBasket);
        showToast(getApiErrorMessage(err, '菜篮子同步失败，已恢复'), 'warning');
      });
    },
    [basketNames, showToast]
  );

  const setBasketNames = useCallback(
    (names: string[]) => {
      const prevBasket = basketNames;
      const next = Array.from(new Set(names));
      setBasketNamesState(next);
      void apiClient.putBasket(next).catch((err) => {
        setBasketNamesState(prevBasket);
        showToast(getApiErrorMessage(err, '菜篮子同步失败，已恢复'), 'warning');
      });
    },
    [basketNames, showToast]
  );

  const clearBasket = useCallback(() => {
    const prevBasket = basketNames;
    setBasketNamesState([]);
    void apiClient.putBasket([]).catch((err) => {
      setBasketNamesState(prevBasket);
      showToast(getApiErrorMessage(err, '清空菜篮子失败，已恢复'), 'warning');
    });
  }, [basketNames, showToast]);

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
      const prevActive = activeMealPlans;
      const curr = prevActive[goal];
      const pool = FITNESS_MEAL_POOL[goal][slot];
      const idx = pool.findIndex((opt) => opt.id === curr.meals[slot].id);
      const nextOption = pool[(idx + 1) % pool.length];
      const nextMeals = { ...curr.meals, [slot]: nextOption };
      const totalCalories =
        nextMeals.breakfast.calories +
        nextMeals.lunch.calories +
        nextMeals.snack.calories +
        nextMeals.dinner.calories;
      const nextActive = {
        ...prevActive,
        [goal]: {
          ...curr,
          meals: nextMeals,
          totalCalories,
        },
      };
      setActiveMealPlans(nextActive);
      void apiClient
        .putMealPlans({ activeMealPlans: nextActive, savedMealPlanRecords })
        .then(() => {
          showToast('已为你换好本餐搭配', 'success');
        })
        .catch((err) => {
          setActiveMealPlans(prevActive);
          showToast(getApiErrorMessage(err, '更换餐食保存失败，已恢复'), 'warning');
        });
    },
    [activeMealPlans, savedMealPlanRecords, showToast]
  );

  const regenerateDailyMealPlan = useCallback(
    (goal: FitnessGoalType) => {
      const prevActive = activeMealPlans;
      const seed = Math.floor(Math.random() * 10) + 1;
      const current = prevActive[goal];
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
        id: makeClientId(`plan-${goal}`),
        goal,
        title: FITNESS_GOAL_META[goal].title,
        meals: { breakfast, lunch, snack, dinner },
        totalCalories: breakfast.calories + lunch.calories + snack.calories + dinner.calories,
        createdAt: new Date().toLocaleDateString('zh-CN'),
      };
      const nextActive = { ...prevActive, [goal]: nextPlan };
      setActiveMealPlans(nextActive);
      void apiClient
        .putMealPlans({ activeMealPlans: nextActive, savedMealPlanRecords })
        .then(() => {
          showToast('已为你重新生成一套营养一日食谱！', 'success');
        })
        .catch((err) => {
          setActiveMealPlans(prevActive);
          showToast(getApiErrorMessage(err, '重新生成食谱同步失败，已恢复'), 'warning');
        });
      return nextPlan;
    },
    [activeMealPlans, savedMealPlanRecords, showToast]
  );

  const toggleJoinChallenge = useCallback(
    (id: string) => {
      const prevChallenges = challenges;
      const target = prevChallenges.find((ch) => ch.id === id);
      if (!target) return;
      const nextJoined = !target.joined;
      setChallenges((prev) =>
        prev.map((ch) =>
          ch.id === id
            ? {
                ...ch,
                joined: nextJoined,
                participants: Math.max(0, ch.participants + (nextJoined ? 1 : -1)),
              }
            : ch
        )
      );
      void apiClient
        .joinChallenge(id)
        .then((res) => {
          const updated = res.challenge;
          if (updated) {
            setChallenges((prev) =>
              prev.map((ch) =>
                ch.id === id
                  ? {
                      ...ch,
                      joined: updated.joined,
                      participants: updated.participants,
                    }
                  : ch
              )
            );
          }
          const joinedNow = updated ? updated.joined : nextJoined;
          showToast(joinedNow ? `已参加「${target.title}」` : '已退出该挑战', 'success');
        })
        .catch((err) => {
          setChallenges(prevChallenges);
          showToast(getApiErrorMessage(err, '挑战状态更新失败，已恢复'), 'warning');
        });
    },
    [challenges, showToast]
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
      const prevChallenges = challenges;
      const created: Challenge = {
        id: makeClientId('ch'),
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
      void apiClient
        .addChallenge(created)
        .then((res) => {
          if (res.challenge && res.challenge.id !== created.id) {
            setChallenges((prev) => prev.map((c) => (c.id === created.id ? res.challenge! : c)));
          }
          showToast('挑战发布成功，快邀请饭搭子来玩吧！', 'success');
        })
        .catch((err) => {
          setChallenges(prevChallenges);
          showToast(getApiErrorMessage(err, '发布挑战失败，请稍后重试'), 'warning');
        });
    },
    [challenges, profile.nickname, showToast]
  );

  const unlockCreative = useCallback(
    (id: string) => {
      const prevCreatives = creatives;
      const target = prevCreatives.find((item) => item.id === id);
      if (!target) return;
      if (!target.isPaid || target.unlocked) {
        showToast('该配方已解锁，可直接学习', 'info');
        return;
      }
      setCreatives((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, unlocked: true, learners: item.learners + 1 } : item
        )
      );
      void apiClient
        .unlockCreative(id)
        .then((res) => {
          if (res.creative) {
            setCreatives((prev) =>
              prev.map((item) => (item.id === id ? res.creative! : item))
            );
          }
          showToast('已解锁该创意配方，立即开练！', 'success');
        })
        .catch((err) => {
          setCreatives(prevCreatives);
          showToast(getApiErrorMessage(err, '解锁创意配方失败，请重试'), 'warning');
        });
    },
    [creatives, showToast]
  );

  const addCreative = useCallback(
    (
      data: Omit<
        CreativeItem,
        'id' | 'likes' | 'learners' | 'author' | 'authorAvatar' | 'ingredients' | 'steps'
      > & {
        ingredients: string[] | string;
        steps: string[] | string;
      }
    ) => {
      const prevCreatives = creatives;
      const parsedIngredients = parseNaturalList(data.ingredients, 'ingredients');
      const parsedSteps = parseNaturalList(data.steps, 'steps');
      const created: CreativeItem = {
        ...data,
        ingredients: parsedIngredients,
        steps: parsedSteps,
        videoUrl: data.videoUrl?.trim() || undefined,
        id: makeClientId('cr'),
        author: profile.nickname,
        authorAvatar: profile.avatarEmoji,
        likes: 1,
        learners: 1,
        unlocked: true,
      };
      setCreatives((prev) => [created, ...prev]);
      void apiClient
        .addCreative(created)
        .then((res) => {
          if (res.creative && res.creative.id !== created.id) {
            setCreatives((prev) => prev.map((c) => (c.id === created.id ? res.creative! : c)));
          }
          showToast('自创作品已发布到创意广场！', 'success');
        })
        .catch((err) => {
          setCreatives(prevCreatives);
          showToast(getApiErrorMessage(err, '发布创意作品失败，请重试'), 'warning');
        });
    },
    [creatives, profile.avatarEmoji, profile.nickname, showToast]
  );

  const addSeasonalDish = useCallback(
    (data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>) => {
      const prevDishes = seasonalDishes;
      const created: SeasonalDish = {
        ...data,
        id: makeClientId('sd'),
        isOfficial: false,
        author: profile.nickname,
        likes: 1,
        comments: [],
      };
      setSeasonalDishes((prev) => [created, ...prev]);
      void apiClient
        .addSeasonalDish(created)
        .then((res) => {
          if (res.dish && res.dish.id !== created.id) {
            setSeasonalDishes((prev) => prev.map((d) => (d.id === created.id ? res.dish! : d)));
          }
          showToast(`已推荐时令美食「${created.name}」！`, 'success');
        })
        .catch((err) => {
          setSeasonalDishes(prevDishes);
          showToast(getApiErrorMessage(err, `推荐时令美食「${created.name}」失败`), 'warning');
        });
    },
    [profile.nickname, seasonalDishes, showToast]
  );

  const addSeasonalDishComment = useCallback(
    (dishId: string, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      const prevDishes = seasonalDishes;
      const tempId = makeClientId('sc');
      setSeasonalDishes((prev) =>
        prev.map((dish) =>
          dish.id === dishId
            ? {
                ...dish,
                comments: [
                  ...(dish.comments ?? []),
                  {
                    id: tempId,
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
      void apiClient
        .addSeasonalDishComment(dishId, clean)
        .then((res) => {
          if (res.comment) {
            setSeasonalDishes((prev) =>
              prev.map((dish) =>
                dish.id === dishId
                  ? {
                      ...dish,
                      comments: (dish.comments ?? []).map((c) =>
                        c.id === tempId ? res.comment! : c
                      ),
                    }
                  : dish
              )
            );
          }
          showToast('风评已发布', 'success');
        })
        .catch((err) => {
          setSeasonalDishes(prevDishes);
          showToast(getApiErrorMessage(err, '风评发布失败，请重试'), 'warning');
        });
    },
    [profile.avatarEmoji, profile.nickname, seasonalDishes, showToast]
  );

  const isSeasonalDishLiked = useCallback(
    (dishId: string) => likedSeasonalIds.includes(dishId),
    [likedSeasonalIds]
  );

  const toggleSeasonalDishLike = useCallback(
    (dishId: string) => {
      const prevLiked = likedSeasonalIds;
      const prevDishes = seasonalDishes;
      const exists = prevLiked.includes(dishId);
      setLikedSeasonalIds(
        exists ? prevLiked.filter((id) => id !== dishId) : [dishId, ...prevLiked]
      );
      setSeasonalDishes((prev) =>
        prev.map((dish) =>
          dish.id === dishId
            ? { ...dish, likes: Math.max(0, dish.likes + (exists ? -1 : 1)) }
            : dish
        )
      );
      void apiClient
        .toggleFavoriteOrLike({
          kind: 'like',
          category: 'seasonal',
          targetId: dishId,
        })
        .then((res) => {
          if (typeof res.active === 'boolean') {
            setLikedSeasonalIds((prev) => {
              const has = prev.includes(dishId);
              if (res.active && !has) return [dishId, ...prev];
              if (!res.active && has) return prev.filter((id) => id !== dishId);
              return prev;
            });
          }
          const serverLikes = res.likesCount;
          if (typeof serverLikes === 'number') {
            setSeasonalDishes((prev) =>
              prev.map((dish) => (dish.id === dishId ? { ...dish, likes: serverLikes } : dish))
            );
          }
        })
        .catch((err) => {
          setLikedSeasonalIds(prevLiked);
          setSeasonalDishes(prevDishes);
          showToast(getApiErrorMessage(err, '时令点赞同步失败，请稍后重试'), 'warning');
        });
    },
    [likedSeasonalIds, seasonalDishes, showToast]
  );

  const addRestaurant = useCallback(
    (data: Omit<RestaurantSpot, 'id'>) => {
      const prevRestaurants = restaurants;
      const created: RestaurantSpot = { ...data, id: makeClientId('rest') };
      setRestaurants((prev) => [created, ...prev]);
      void apiClient
        .addRestaurant(created)
        .then((res) => {
          if (res.restaurant && res.restaurant.id !== created.id) {
            setRestaurants((prev) =>
              prev.map((r) => (r.id === created.id ? res.restaurant! : r))
            );
          }
          showToast('感谢分享！你的宝藏店铺已收录', 'success');
        })
        .catch((err) => {
          setRestaurants(prevRestaurants);
          showToast(getApiErrorMessage(err, '推荐店铺保存失败，请重试'), 'warning');
        });
    },
    [restaurants, showToast]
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
      const prevPosts = posts;
      const prevChallenges = challenges;
      const created: CommunityPost = {
        id: makeClientId('post'),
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
      }
      void apiClient
        .addPost({
          id: created.id,
          title: created.title,
          content: created.content,
          tags: created.tags,
          art: created.art,
          imageUrl: created.imageUrl,
          recipeId: created.recipeId,
          challengeId: created.challengeId,
        })
        .then((res) => {
          if (res.post && res.post.id !== created.id) {
            setPosts((prev) => prev.map((p) => (p.id === created.id ? res.post! : p)));
          }
          if (data.challengeId) {
            showToast('参赛帖子发布成功！已自动计入大赛点赞排行', 'success');
          } else {
            showToast('作品发布成功！已同步到社区与我的作品', 'success');
          }
        })
        .catch((err) => {
          setPosts(prevPosts);
          if (data.challengeId) {
            setChallenges(prevChallenges);
          }
          showToast(getApiErrorMessage(err, '作品发布失败，请稍后重试'), 'warning');
        });
    },
    [challenges, posts, profile.avatarEmoji, profile.city, profile.id, profile.nickname, showToast]
  );

  const addPostComment = useCallback(
    (postId: string, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      const prevPosts = posts;
      const tempId = makeClientId('cmt');
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: [
                  ...post.comments,
                  {
                    id: tempId,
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
      void apiClient
        .addPostComment(postId, clean)
        .then((res) => {
          if (res.comment) {
            setPosts((prev) =>
              prev.map((post) =>
                post.id === postId
                  ? {
                      ...post,
                      comments: post.comments.map((c) => (c.id === tempId ? res.comment! : c)),
                    }
                  : post
              )
            );
          }
          showToast('评论已发送，温暖互动 +1', 'success');
        })
        .catch((err) => {
          setPosts(prevPosts);
          showToast(getApiErrorMessage(err, '评论发送失败，请重试'), 'warning');
        });
    },
    [posts, profile.avatarEmoji, profile.nickname, showToast]
  );

  const deletePost = useCallback(
    (postId: string) => {
      const prevPosts = posts;
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      void apiClient
        .deletePost(postId)
        .then(() => {
          showToast('已删除该作品', 'info');
        })
        .catch((err) => {
          setPosts(prevPosts);
          showToast(getApiErrorMessage(err, '删除帖子失败，已恢复'), 'warning');
        });
    },
    [posts, showToast]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllNotificationsRead = useCallback(() => {
    const prevNotifications = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void apiClient.markAllNotificationsRead().catch((err) => {
      setNotifications(prevNotifications);
      showToast(getApiErrorMessage(err, '标记通知已读失败，请重试'), 'warning');
    });
  }, [notifications, showToast]);

  const unreadDmCount = useMemo(
    () => dmThreads.reduce((sum, thread) => sum + thread.unreadCount, 0),
    [dmThreads]
  );

  const refreshDirectMessages = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiClient.getDirectMessages();
      if (Array.isArray(res.threads)) {
        setDmThreads(res.threads);
      }
    } catch {
      // 离线或服务暂不可用时保留本地私信列表
    }
  }, []);

  const markDmRead = useCallback((peerName: string) => {
    const cleanPeer = peerName.trim();
    if (!cleanPeer) return;
    setDmThreads((prev) =>
      prev.map((thread) =>
        thread.peerName === cleanPeer
          ? {
              ...thread,
              unreadCount: 0,
              messages: thread.messages.map((m) => ({ ...m, read: true })),
            }
          : thread
      )
    );
    if (getAuthToken()) {
      void apiClient
        .markDirectMessageRead(cleanPeer)
        .then((res) => {
          if (Array.isArray(res.threads)) {
            setDmThreads(res.threads);
          }
        })
        .catch(() => {
          // 离线兜底保持本地已读状态
        });
    }
  }, []);

  const sendDirectMessage = useCallback(
    async (peerName: string, content: string, peerAvatar?: string) => {
      const cleanPeer = peerName.trim();
      const cleanContent = content.trim();
      if (!cleanPeer || !cleanContent) return;

      const nowLabel = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const existingThread = dmThreads.find((t) => t.peerName === cleanPeer);
      const avatar = peerAvatar?.trim() || existingThread?.peerAvatar || '🧑‍🍳';
      const color = existingThread?.peerColor || pickDmPeerColor(cleanPeer);

      const optimisticMsg: DirectMessage = {
        id: makeClientId('dm'),
        peerName: cleanPeer,
        peerAvatar: avatar,
        sender: 'me',
        content: cleanContent,
        createdAt: nowLabel,
        read: true,
      };

      setDmThreads((prev) => {
        const hit = prev.find((t) => t.peerName === cleanPeer);
        if (hit) {
          const updated: DirectMessageThread = {
            ...hit,
            lastMessage: cleanContent,
            lastTime: nowLabel,
            unreadCount: 0,
            messages: [...hit.messages.map((m) => ({ ...m, read: true })), optimisticMsg],
          };
          return [updated, ...prev.filter((t) => t.peerName !== cleanPeer)];
        }
        const created: DirectMessageThread = {
          peerName: cleanPeer,
          peerAvatar: avatar,
          peerColor: color,
          lastMessage: cleanContent,
          lastTime: nowLabel,
          unreadCount: 0,
          messages: [optimisticMsg],
        };
        return [created, ...prev];
      });

      if (!getAuthToken()) return;

      try {
        const res = await apiClient.sendDirectMessage({
          peerName: cleanPeer,
          content: cleanContent,
          peerAvatar: avatar,
          peerColor: color,
        });
        if (Array.isArray(res.threads)) {
          setDmThreads(res.threads);
        }
      } catch {
        // 离线兜底：保留本地已发送消息，不打断用户演示
        showToast('私信已在本地发出（离线模式）', 'info');
      }
    },
    [dmThreads, showToast]
  );

  const openDmWith = useCallback(
    (peerName: string, peerAvatar?: string) => {
      const cleanPeer = peerName.trim();
      if (!cleanPeer) return;
      setDmThreads((prev) => {
        const exists = prev.find((t) => t.peerName === cleanPeer);
        if (exists) {
          return prev.map((t) =>
            t.peerName === cleanPeer
              ? {
                  ...t,
                  unreadCount: 0,
                  messages: t.messages.map((m) => ({ ...m, read: true })),
                }
              : t
          );
        }
        const created: DirectMessageThread = {
          peerName: cleanPeer,
          peerAvatar: peerAvatar?.trim() || '🧑‍🍳',
          peerColor: pickDmPeerColor(cleanPeer),
          lastMessage: '打个招呼，交换拿手好菜吧～',
          lastTime: '刚刚',
          unreadCount: 0,
          messages: [],
        };
        return [created, ...prev];
      });
      setActiveDmPeer(cleanPeer);
      markDmRead(cleanPeer);
      navigate({ name: 'messages', peerName: cleanPeer });
    },
    [markDmRead, navigate]
  );

  const addToCart = useCallback(
    (item: MarketItem) => {
      const prevCart = cart;
      const exists = prevCart.find((c) => c.item.id === item.id);
      const next = exists
        ? prevCart.map((c) => (c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c))
        : [...prevCart, { item, quantity: 1 }];
      setCart(next);
      void apiClient
        .putCart(next)
        .then(() => {
          showToast(`已将「${item.name.slice(0, 12)}…」加入购物车`, 'success');
        })
        .catch((err) => {
          setCart(prevCart);
          showToast(getApiErrorMessage(err, '加入购物车失败，请重试'), 'warning');
        });
    },
    [cart, showToast]
  );

  const updateCartQty = useCallback(
    (itemId: string, delta: number) => {
      const prevCart = cart;
      const next = prevCart
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0);
      setCart(next);
      void apiClient.putCart(next).catch((err) => {
        setCart(prevCart);
        showToast(getApiErrorMessage(err, '更新购物车数量失败，已恢复'), 'warning');
      });
    },
    [cart, showToast]
  );

  const removeFromCart = useCallback(
    (itemId: string) => {
      const prevCart = cart;
      const next = prevCart.filter((c) => c.item.id !== itemId);
      setCart(next);
      void apiClient.putCart(next).catch((err) => {
        setCart(prevCart);
        showToast(getApiErrorMessage(err, '移除商品失败，已恢复'), 'warning');
      });
    },
    [cart, showToast]
  );

  const checkoutCart = useCallback(() => {
    if (cart.length === 0) return null;
    const prevOrders = orders;
    const prevCart = cart;
    const total = Number(
      cart.reduce((sum, c) => sum + c.item.price * c.quantity, 0).toFixed(2)
    );
    const order: OrderItem = {
      id: `ZF${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      items: cart,
      total,
      status: '已下单',
      createdAt: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
    };
    setOrders((prev) => [order, ...prev]);
    setCart([]);
    void apiClient
      .checkoutOrder(prevCart)
      .then((res) => {
        if (res.order && res.order.id !== order.id) {
          setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order! : o)));
        }
        showToast(`模拟下单成功！合计 ¥${res.order?.total ?? total}`, 'success');
      })
      .catch((err) => {
        setOrders(prevOrders);
        setCart(prevCart);
        showToast(getApiErrorMessage(err, '下单失败，购物车已恢复'), 'warning');
      });
    return order;
  }, [cart, orders, showToast]);

  const saveDraft = useCallback(
    (data: Omit<DraftItem, 'id' | 'savedAt'>) => {
      const prevDrafts = drafts;
      const draft: DraftItem = {
        ...data,
        id: makeClientId('dr'),
        savedAt: '刚刚',
      };
      setDrafts((prev) => [draft, ...prev]);
      void apiClient
        .saveDraft(draft)
        .then((res) => {
          if (res.draft && res.draft.id !== draft.id) {
            setDrafts((prev) => prev.map((d) => (d.id === draft.id ? res.draft! : d)));
          }
          showToast('已保存到我的草稿', 'info');
        })
        .catch((err) => {
          setDrafts(prevDrafts);
          showToast(getApiErrorMessage(err, '保存草稿失败，请重试'), 'warning');
        });
    },
    [drafts, showToast]
  );

  const deleteDraft = useCallback(
    (id: string) => {
      const prevDrafts = drafts;
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      void apiClient.deleteDraft(id).catch((err) => {
        setDrafts(prevDrafts);
        showToast(getApiErrorMessage(err, '删除草稿失败，已恢复'), 'warning');
      });
    },
    [drafts, showToast]
  );

  const isFavorited = useCallback(
    (category: FavoriteCategory, id: string) => favorites[category].includes(id),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => {
      const prevFavorites = favorites;
      const prevSavedPlans = savedMealPlanRecords;
      const exists = prevFavorites[category].includes(id);
      setFavorites((prev) => ({
        ...prev,
        [category]: exists ? prev[category].filter((x) => x !== id) : [id, ...prev[category]],
      }));
      if (category === 'mealPlans') {
        if (!exists) {
          if (extraPlan) {
            setSavedMealPlanRecords((prev) => ({ ...prev, [id]: extraPlan }));
          }
        } else if (!likes.mealPlans.includes(id)) {
          setSavedMealPlanRecords((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }
      }
      void apiClient
        .toggleFavoriteOrLike({
          kind: 'favorite',
          category,
          targetId: id,
          extraPlan,
        })
        .then(() => {
          showToast(exists ? '已取消收藏' : '已加入「我的-收藏」', 'success');
        })
        .catch((err) => {
          setFavorites(prevFavorites);
          setSavedMealPlanRecords(prevSavedPlans);
          showToast(getApiErrorMessage(err, '收藏状态同步失败，已恢复'), 'warning');
        });
    },
    [favorites, likes, savedMealPlanRecords, showToast]
  );

  const isLiked = useCallback(
    (category: FavoriteCategory, id: string) => likes[category].includes(id),
    [likes]
  );

  const toggleLike = useCallback(
    (category: FavoriteCategory, id: string, extraPlan?: DailyMealPlan) => {
      const prevLikes = likes;
      const prevSavedPlans = savedMealPlanRecords;
      const prevPosts = posts;
      const prevChallenges = challenges;
      const exists = prevLikes[category].includes(id);
      setLikes((prev) => ({
        ...prev,
        [category]: exists ? prev[category].filter((x) => x !== id) : [id, ...prev[category]],
      }));
      if (category === 'mealPlans') {
        if (!exists) {
          if (extraPlan) {
            setSavedMealPlanRecords((prev) => ({ ...prev, [id]: extraPlan }));
          }
        } else if (!favorites.mealPlans.includes(id)) {
          setSavedMealPlanRecords((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }
      }
      if (category === 'notes') {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === id ? { ...p, likes: Math.max(0, p.likes + (exists ? -1 : 1)) } : p
          )
        );
      }
      if (category === 'challenges') {
        setChallenges((prev) =>
          prev.map((ch) =>
            ch.id === id ? { ...ch, likes: Math.max(0, ch.likes + (exists ? -1 : 1)) } : ch
          )
        );
      }
      void apiClient
        .toggleFavoriteOrLike({
          kind: 'like',
          category,
          targetId: id,
          extraPlan,
        })
        .then((res) => {
          if (category === 'challenges' && typeof res.likesCount === 'number') {
            setChallenges((prev) =>
              prev.map((ch) => (ch.id === id ? { ...ch, likes: res.likesCount! } : ch))
            );
          }
        })
        .catch((err) => {
          setLikes(prevLikes);
          setSavedMealPlanRecords(prevSavedPlans);
          if (category === 'notes') {
            setPosts(prevPosts);
          }
          if (category === 'challenges') {
            setChallenges(prevChallenges);
          }
          showToast(getApiErrorMessage(err, '点赞同步失败，请稍后重试'), 'warning');
        });
    },
    [challenges, favorites, likes, posts, savedMealPlanRecords, showToast]
  );

  const addCheckIn = useCallback(
    (data: {
      recipeId: string;
      recipeName: string;
      art: FoodArtKind;
      imageUrl?: string;
      note: string;
      moodEmoji?: string;
      moodId?: string;
      moodLabel?: string;
    }) => {
      const prevCheckIns = checkIns;
      const mood = resolveCheckInMood({
        moodId: data.moodId,
        moodLabel: data.moodLabel,
        moodEmoji: data.moodEmoji,
        fallbackMoodId: selectedMoodId,
      });
      const rec: CheckInRecord = {
        id: makeClientId('chk'),
        recipeId: data.recipeId,
        recipeName: data.recipeName,
        art: data.art,
        imageUrl: data.imageUrl,
        note: data.note,
        moodEmoji: mood.moodEmoji,
        moodId: mood.moodId,
        moodLabel: mood.moodLabel,
        createdAt: '刚刚',
      };
      setCheckIns((prev) => [rec, ...prev]);
      void apiClient
        .addCheckIn(rec)
        .then((res) => {
          if (res.checkIn && res.checkIn.id !== rec.id) {
            setCheckIns((prev) => prev.map((c) => (c.id === rec.id ? res.checkIn! : c)));
          }
          showToast(`做饭打卡成功！已记录「${mood.moodLabel}」好心情`, 'success');
        })
        .catch((err) => {
          setCheckIns(prevCheckIns);
          showToast(getApiErrorMessage(err, '打卡保存失败，请稍后重试'), 'warning');
        });
    },
    [checkIns, selectedMoodId, showToast]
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

  const buildOfflineAssistantReply = useCallback(
    (userText: string): { content: string; recommendedRecipeIds: string[] } => {
      const q = userText.trim();
      const fridgeList = fridgeItems.map((i) => i.name);
      const expiring = fridgeItems.filter((i) => i.remainingDays <= 2).map((i) => i.name);
      const dislikeText =
        profile.dislikes.length > 0 ? `已避开你的忌口（${profile.dislikes.join('、')}）` : '';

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

      if (/减脂|减肥|健身|增肌|控卡|蛋白|轻食|晚餐/.test(q)) {
        return {
          content: `明白！按你的「${profile.dietGoal}」目标，晚上吃得轻盈高蛋白最舒服、完全不挨饿。这两道菜都在 350–440 kcal 左右，做法超简单而且绝不像水煮菜那么寡淡，点卡片即可查看按 ${profile.defaultServings} 人份换算好的精准用量！`,
          recommendedRecipeIds: ['r-chicken-grain-bowl', 'r-shrimp-salad'],
        };
      }

      if (/油溅|溅油|翻车|少许|盐|火候|糊锅|怎么切|怎么办/.test(q)) {
        return {
          content: `别怕！新手最容易被「溅油」和「少许盐」劝退，记住小厨 3 条保命口诀：\n1️⃣ 下锅前用厨房纸吸干食材表面水分，油里遇水才会噼啪响；\n2️⃣ 放食材前先把火拧小，贴着锅边轻轻滑入；\n3️⃣ 忘记“少许”这个词！2人份家常炒菜，盐固定放 **半瓷勺（约 3g）**、生抽 **1 瓷勺**，稳稳好吃不咸！\n下面这两道零风险快手菜最适合先练练手：`,
          recommendedRecipeIds: ['r-tomato-egg', 'r-garlic-broccoli'],
        };
      }

      if (/宝宝|辅食|孩子|娃/.test(q)) {
        return {
          content: `带娃辛苦啦！给宝宝做饭讲究嫩滑少盐又省时，这两道 15 分钟内就能出锅，大人小孩都能一起香喷喷地吃：`,
          recommendedRecipeIds: ['r-baby-steamed-egg', 'r-pumpkin-soup'],
        };
      }

      if (/饮品|甜品|奶茶|咖啡|布丁|下午茶/.test(q)) {
        return {
          content: `在家 5 分钟就能复刻咖啡甜品店同款，低糖还省钱！推荐你试试这两款高颜值自制小确幸：`,
          recommendedRecipeIds: ['r-osmanthus-latte', 'r-caramel-pudding'],
        };
      }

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
        content: `收到啦～结合你「${profile.spiceLevel} · ${profile.saltLevel}」的口味${dislikeText ? `（${dislikeText}）` : ''}和${profile.city}清爽时令，今天推荐这两道人气高又不费劲的菜，点开就能跟着语音一步步做哦！`,
        recommendedRecipeIds: ['r-chestnut-chicken', 'r-tomato-egg'],
      };
    },
    [fridgeItems, getFridgeMatchForRecipe, profile, recipes]
  );

  const sendAssistantMessage = useCallback(
    async (rawMessage: string, imageLabel?: string) => {
      const text = rawMessage.trim();
      if (!text) return;

      const tempUserMsg = appendChatMessage({
        role: 'user',
        content: text,
        imageLabel,
      });

      try {
        const res = await apiClient.assistantChat({
          message: text,
          imageLabel,
        });
        setChatMessages((prev) => {
          const replaced = prev.map((m) => (m.id === tempUserMsg.id && res.userMessage ? res.userMessage : m));
          return res.assistantMessage ? [...replaced, res.assistantMessage] : replaced;
        });
      } catch (err) {
        const offline = buildOfflineAssistantReply(text);
        appendChatMessage({
          role: 'assistant',
          content: `（后端小厨路由暂不可达，已切换为本地离线推荐为你解答）\n\n${offline.content}`,
          recommendedRecipeIds: offline.recommendedRecipeIds,
        });
        showToast(err instanceof Error ? err.message : '小厨连接失败，已使用离线兜底回答', 'warning');
      }
    },
    [appendChatMessage, buildOfflineAssistantReply, showToast]
  );

  const clearChat = useCallback(async () => {
    try {
      const res = await apiClient.clearAssistantChat();
      setChatMessages(res.chatMessages && res.chatMessages.length > 0 ? res.chatMessages : INITIAL_CHAT);
    } catch {
      setChatMessages(INITIAL_CHAT);
    }
    showToast('已重置小厨对话记录', 'info');
  }, [showToast]);

  const getVideosForRecipe = useCallback(
    (recipeId: string) => recipeVideos.filter((v) => v.recipeId === recipeId),
    [recipeVideos]
  );

  const exportSqliteDatabase = useCallback(async () => {
    try {
      const blob = await apiClient.exportDbBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zhangfan-kitchen.sqlite';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('已从服务端导出 zhangfan-kitchen.sqlite 数据库文件', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出 SQLite 数据库失败', 'warning');
    }
  }, [showToast]);

  const resetSqliteDatabase = useCallback(async () => {
    try {
      const res = await apiClient.resetDb();
      if (res.state) {
        applyHydratedState(res.state);
      }
      await refreshSqliteStats();
      showToast('当前账号数据已重置为初始种子数据', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '重置账号数据失败，请稍后重试', 'warning');
    }
  }, [applyHydratedState, refreshSqliteStats, showToast]);

  const clearLocalCache = useCallback(() => {
    setGestureEnabledState(false);
    setGestureModeState('global');
    setLastGestureFeedback(null);
    void resetSqliteDatabase();
  }, [resetSqliteDatabase]);

  const value: AppContextValue = {
    authUser,
    authLoading,
    login,
    register,
    loginDemo,
    logout,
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
    selectedMoodId,
    setSelectedMoodId,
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
    isSeasonalDishLiked,
    toggleSeasonalDishLike,
    restaurants,
    addRestaurant,
    posts,
    addPost,
    addPostComment,
    deletePost,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    dmThreads,
    unreadDmCount,
    activeDmPeer,
    setActiveDmPeer,
    refreshDirectMessages,
    sendDirectMessage,
    markDmRead,
    openDmWith,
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
    sendAssistantMessage,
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
