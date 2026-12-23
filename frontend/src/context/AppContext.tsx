import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ApiError,
  apiClient,
  clearAuthToken,
  getAuthToken,
  setAccountBannedHandler,
  setAuthToken,
  setUnauthorizedHandler,
} from '../api/client';
import { useToastActions } from './ToastContext';
import {
  DEFAULT_USER_PROFILE,
  FITNESS_GOAL_META,
  FITNESS_MEAL_POOL,
  inferIngredientCategory,
  INITIAL_CHALLENGES,
  INITIAL_CREATIVES,
  INITIAL_INGREDIENTS,
  INITIAL_MARKET_ITEMS,
  INITIAL_RECIPES,
  INITIAL_RESTAURANTS,
  INITIAL_SEASONAL_DISHES,
  MOOD_OPTIONS,
  parseNaturalList,
} from '../data/mockData';
import { RECIPE_VIDEO_CATALOG } from '../data/videoCatalog';
import type {
  AuthUser,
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
  FridgeItemPatch,
  GestureFeedback,
  GestureMode,
  HydratedAppState,
  Ingredient,
  IngredientCategory,
  MarketItem,
  MealOption,
  MealSlot,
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
  ToastMessage,
  UserProfile,
} from '../types';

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
const EMPTY_TOASTS: ToastMessage[] = [];
const RECENT_CITIES_KEY_PREFIX = 'zhangfan_recent_cities_v1';

type SyncSliceKey =
  | 'challenges'
  | 'creatives'
  | 'seasonalDishes'
  | 'restaurants'
  | 'posts'
  | 'notifications'
  | 'dmThreads'
  | 'drafts'
  | 'favorites'
  | 'likes'
  | 'likedSeasonalIds'
  | 'likedCreativeIds';

function createSyncCounterMap(): Record<SyncSliceKey, number> {
  return {
    challenges: 0,
    creatives: 0,
    seasonalDishes: 0,
    restaurants: 0,
    posts: 0,
    notifications: 0,
    dmThreads: 0,
    drafts: 0,
    favorites: 0,
    likes: 0,
    likedSeasonalIds: 0,
    likedCreativeIds: 0,
  };
}

function isSliceEqual<T>(a: T, b: T): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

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
  const fallback =
    MOOD_OPTIONS.find((m) => m.id === (input.fallbackMoodId ?? 'happy')) ?? MOOD_OPTIONS[0];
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

function createEmptyBucket(): FavoriteBucket {
  return { notes: [], recipes: [], challenges: [], mealPlans: [] };
}

function applyFridgePatchLocally(item: FridgeItem, patch: FridgeItemPatch): FridgeItem {
  const next: FridgeItem = { ...item };
  if (patch.ingredientId !== undefined) {
    next.ingredientId = patch.ingredientId ?? undefined;
  }
  if (patch.name !== undefined) next.name = patch.name;
  if (patch.category !== undefined) next.category = patch.category;
  if (patch.emoji !== undefined) next.emoji = patch.emoji;
  if (patch.quantity !== undefined) {
    next.quantity = patch.quantity === null || patch.quantity === '' ? undefined : patch.quantity;
  }
  if (patch.remainingDays !== undefined) next.remainingDays = patch.remainingDays;
  if (patch.inputType !== undefined) next.inputType = patch.inputType;
  if (patch.productionDate !== undefined) {
    next.productionDate =
      patch.productionDate === null || patch.productionDate === ''
        ? undefined
        : patch.productionDate;
  }
  if (patch.shelfLifeDays !== undefined) {
    next.shelfLifeDays = patch.shelfLifeDays === null ? undefined : patch.shelfLifeDays;
  }
  if (patch.addedAt !== undefined) next.addedAt = patch.addedAt;
  return next;
}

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
  bootstrapError: string | null;
  authNotice: string | null;
  clearAuthNotice: () => void;
  retryBootstrap: () => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, nickname?: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;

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
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
  completeOnboarding: (patch?: Partial<UserProfile>) => Promise<void>;
  resetOnboarding: () => Promise<void>;
  toggleFriend: (friendId: string) => Promise<void>;
  addFriendBySearch: (nicknameOrId: string) => Promise<void>;
  addShowcaseItem: (item: Omit<ShowcaseItem, 'id'>) => Promise<ShowcaseItem>;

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
  }) => Promise<Ingredient>;
  fridgeItems: FridgeItem[];
  recentRecipeIds: string[];
  basketNames: string[];
  recipeIngredientFilter: string | null;
  setRecipeIngredientFilter: (ingredientName: string | null) => void;
  openRecipesByIngredient: (ingredientName: string) => void;
  getRecipeById: (id: string) => Recipe | undefined;
  recordRecipeView: (recipeId: string) => void;
  getFridgeMatchForRecipe: (recipe: Recipe) => {
    matched: string[];
    totalMain: number;
    ratio: number;
  };
  addFridgeItem: (item: Omit<FridgeItem, 'id' | 'addedAt'>) => Promise<FridgeItem>;
  updateFridgeItem: (id: string, patch: FridgeItemPatch) => Promise<FridgeItem>;
  removeFridgeItem: (id: string) => Promise<void>;
  toggleBasketItem: (name: string) => Promise<boolean>;
  clearBasket: () => Promise<void>;

  // 首页心情状态
  selectedMoodId: MoodType;
  setSelectedMoodId: (moodId: MoodType) => void;

  // 全局手势控屏状态
  gestureEnabled: boolean;
  setGestureEnabled: (enabled: boolean) => void;
  setGestureMode: (mode: GestureMode) => void;
  reportGestureFeedback: (action: string, label: string) => void;

  // 健身一日食谱
  activeMealPlans: Record<FitnessGoalType, DailyMealPlan>;
  savedMealPlanRecords: Record<string, DailyMealPlan>;
  getMealPlan: (goal: FitnessGoalType, planId?: string) => DailyMealPlan;
  swapSingleMeal: (goal: FitnessGoalType, slot: MealSlot, sourcePlanId?: string) => Promise<DailyMealPlan>;
  regenerateDailyMealPlan: (goal: FitnessGoalType) => Promise<DailyMealPlan>;

  // 挑战 / 创意 / 时令
  challenges: Challenge[];
  addChallenge: (data: {
    title: string;
    subtitle: string;
    description: string;
    rules: string;
    prizes: string[];
    art?: FoodArtKind;
  }) => Promise<Challenge>;
  creatives: CreativeItem[];
  likedCreativeIds: string[];
  toggleCreativeLike: (id: string) => Promise<void>;
  unlockCreative: (id: string) => Promise<void>;
  addCreative: (
    data: Omit<
      CreativeItem,
      'id' | 'likes' | 'learners' | 'author' | 'authorAvatar' | 'ingredients' | 'steps'
    > & {
      ingredients: string[] | string;
      steps: string[] | string;
    }
  ) => Promise<CreativeItem>;
  seasonalDishes: SeasonalDish[];
  addSeasonalDish: (
    data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>
  ) => Promise<SeasonalDish>;
  addSeasonalDishComment: (dishId: string, content: string) => Promise<void>;
  isSeasonalDishLiked: (dishId: string) => boolean;
  toggleSeasonalDishLike: (dishId: string) => Promise<void>;
  restaurants: RestaurantSpot[];
  addRestaurant: (data: Omit<RestaurantSpot, 'id'>) => Promise<RestaurantSpot>;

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
    isPrivate?: boolean;
  }) => Promise<CommunityPost>;
  addPostComment: (postId: string, content: string) => Promise<void>;
  togglePostVisibility: (postId: string) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  syncSharedState: () => Promise<void>;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markAllNotificationsRead: () => Promise<void>;

  // 私信 (Direct Messages)
  dmThreads: DirectMessageThread[];
  unreadDmCount: number;
  activeDmPeer: string | null;
  setActiveDmPeer: (peerName: string | null) => void;
  refreshDirectMessages: () => Promise<void>;
  sendDirectMessage: (peerName: string, content: string, peerAvatar?: string) => Promise<void>;
  markDmRead: (peerName: string) => Promise<void>;
  openDmWith: (peerName: string, peerAvatar?: string, options?: { skipNavigate?: boolean }) => void;

  marketItems: MarketItem[];
  cart: CartItem[];
  addToCart: (item: MarketItem) => Promise<void>;
  updateCartQty: (itemId: string, delta: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  checkoutCart: () => Promise<OrderItem | null>;
  orders: OrderItem[];
  drafts: DraftItem[];
  saveDraft: (data: Omit<DraftItem, 'id' | 'savedAt'>) => Promise<DraftItem>;
  deleteDraft: (id: string) => Promise<void>;

  // 收藏与点赞（4 大分类：notes / recipes / challenges / mealPlans）
  favorites: FavoriteBucket;
  likes: FavoriteBucket;
  isFavorited: (category: FavoriteCategory, id: string) => boolean;
  toggleFavorite: (
    category: FavoriteCategory,
    id: string,
    extraPlan?: DailyMealPlan
  ) => Promise<void>;
  isLiked: (category: FavoriteCategory, id: string) => boolean;
  toggleLike: (
    category: FavoriteCategory,
    id: string,
    extraPlan?: DailyMealPlan
  ) => Promise<void>;

  // 做饭打卡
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
  }) => Promise<CheckInRecord>;

  // 小厨助手
  chatMessages: ChatMessage[];
  sendAssistantMessage: (message: string, imageLabel?: string) => Promise<void>;
  clearChat: () => Promise<void>;

  // Toast（兼容旧引用，实际订阅请用 ToastContext.useToast）
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;

  // 后端 SQLite 数据库
  sqliteStatus: SqliteDbStatus;
  recipeVideos: RecipeVideoItem[];
  getVideosForRecipe: (recipeId: string) => RecipeVideoItem[];
  exportSqliteDatabase: () => Promise<void>;
  refreshSqliteStats: () => Promise<void>;
  resetSqliteDatabase: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToastActions();

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getAuthToken()));
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [bootstrapAttempt, setBootstrapAttempt] = useState<number>(0);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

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

  const [fridgeItems, setFridgeItems] = useState<FridgeItem[]>([]);
  const [recentRecipeIds, setRecentRecipeIds] = useState<string[]>([]);
  const [basketNames, setBasketNamesState] = useState<string[]>([]);
  const [recipeIngredientFilter, setRecipeIngredientFilter] = useState<string | null>(null);

  const [selectedMoodId, setSelectedMoodId] = useState<MoodType>('happy');

  const [gestureEnabled, setGestureEnabledState] = useState<boolean>(false);
  const gestureModeRef = useRef<GestureMode>('global');
  const lastGestureFeedbackRef = useRef<GestureFeedback | null>(null);

  const [activeMealPlans, setActiveMealPlans] = useState<Record<FitnessGoalType, DailyMealPlan>>(
    () => buildInitialMealPlans()
  );
  const [savedMealPlanRecords, setSavedMealPlanRecords] = useState<Record<string, DailyMealPlan>>(
    {}
  );

  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);
  const [creatives, setCreatives] = useState<CreativeItem[]>(INITIAL_CREATIVES);
  const [seasonalDishes, setSeasonalDishes] = useState<SeasonalDish[]>(INITIAL_SEASONAL_DISHES);
  const [restaurants, setRestaurants] = useState<RestaurantSpot[]>(INITIAL_RESTAURANTS);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dmThreads, setDmThreads] = useState<DirectMessageThread[]>([]);
  const [activeDmPeer, setActiveDmPeer] = useState<string | null>(null);
  const [marketItems] = useState<MarketItem[]>(INITIAL_MARKET_ITEMS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteBucket>(createEmptyBucket);
  const [likes, setLikes] = useState<FavoriteBucket>(createEmptyBucket);
  const [likedSeasonalIds, setLikedSeasonalIds] = useState<string[]>([]);
  const [likedCreativeIds, setLikedCreativeIds] = useState<string[]>([]);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);
  const [sqliteStatus, setSqliteStatus] = useState<SqliteDbStatus>(INITIAL_DB_STATUS);

  // 会话代数：每次登出 / 401 / 切号 / 重置递增，防止旧账号在途请求污染新会话
  const sessionGenRef = useRef<number>(0);

  // 最新值 refs（避免闭包陈旧值 & 支持并发 PUT 串行化）
  const authUserRef = useRef<AuthUser | null>(authUser);
  authUserRef.current = authUser;
  const profileRef = useRef<UserProfile>(profile);
  profileRef.current = profile;
  const routeStackRef = useRef<RouteView[]>(routeStack);
  routeStackRef.current = routeStack;
  const fridgeItemsRef = useRef<FridgeItem[]>(fridgeItems);
  fridgeItemsRef.current = fridgeItems;
  const recentRecipeIdsRef = useRef<string[]>(recentRecipeIds);
  recentRecipeIdsRef.current = recentRecipeIds;
  const basketRef = useRef<string[]>(basketNames);
  basketRef.current = basketNames;
  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;
  const activeMealPlansRef = useRef<Record<FitnessGoalType, DailyMealPlan>>(activeMealPlans);
  activeMealPlansRef.current = activeMealPlans;
  const savedMealPlanRecordsRef = useRef<Record<string, DailyMealPlan>>(savedMealPlanRecords);
  savedMealPlanRecordsRef.current = savedMealPlanRecords;
  const favoritesRef = useRef<FavoriteBucket>(favorites);
  favoritesRef.current = favorites;
  const likesRef = useRef<FavoriteBucket>(likes);
  likesRef.current = likes;
  const likedSeasonalIdsRef = useRef<string[]>(likedSeasonalIds);
  likedSeasonalIdsRef.current = likedSeasonalIds;
  const likedCreativeIdsRef = useRef<string[]>(likedCreativeIds);
  likedCreativeIdsRef.current = likedCreativeIds;
  const syncInFlightRef = useRef<boolean>(false);
  const lastSyncAtRef = useRef<number>(0);
  const dmThreadsRef = useRef<DirectMessageThread[]>(dmThreads);
  dmThreadsRef.current = dmThreads;
  const activeDmPeerRef = useRef<string | null>(activeDmPeer);
  activeDmPeerRef.current = activeDmPeer;
  const postsRef = useRef<CommunityPost[]>(posts);
  postsRef.current = posts;
  const draftsRef = useRef<DraftItem[]>(drafts);
  draftsRef.current = drafts;
  const creativesRef = useRef<CreativeItem[]>(creatives);
  creativesRef.current = creatives;
  const challengesRef = useRef<Challenge[]>(challenges);
  challengesRef.current = challenges;
  const seasonalDishesRef = useRef<SeasonalDish[]>(seasonalDishes);
  seasonalDishesRef.current = seasonalDishes;
  const restaurantsRef = useRef<RestaurantSpot[]>(restaurants);
  restaurantsRef.current = restaurants;
  const notificationsRef = useRef<NotificationItem[]>(notifications);
  notificationsRef.current = notifications;

  // 按同步切片维护修改代次与在途写操作计数：防止 8s 轮询或切屏同步覆盖本地尚未完成的乐观修改
  const syncSliceEpochRef = useRef<Record<SyncSliceKey, number>>(createSyncCounterMap());
  const syncSliceInFlightRef = useRef<Record<SyncSliceKey, number>>(createSyncCounterMap());
  const beginSliceMutation = useCallback((...keys: SyncSliceKey[]) => {
    for (const k of keys) {
      syncSliceEpochRef.current[k] += 1;
      syncSliceInFlightRef.current[k] += 1;
    }
  }, []);
  const endSliceMutation = useCallback((...keys: SyncSliceKey[]) => {
    for (const k of keys) {
      syncSliceInFlightRef.current[k] = Math.max(0, syncSliceInFlightRef.current[k] - 1);
    }
  }, []);

  // 按资源串行队列（解决全量 PUT 并发乱序覆盖问题）
  const serialQueuesRef = useRef<Record<string, Promise<unknown>>>({});
  // 按资源本地乐观修改版本号：仅当响应回来时本地未发生新修改，才允许用服务端回写覆盖本地 ref/state
  const serialVersionRef = useRef<Record<string, number>>({});
  const bumpSerialVersion = useCallback((queueKey: string): number => {
    const next = (serialVersionRef.current[queueKey] ?? 0) + 1;
    serialVersionRef.current[queueKey] = next;
    return next;
  }, []);
  // 在途乐观创建的 tempId -> realId（失败返回 null）映射，供后续编辑/删除/评论/点赞等待真实 ID
  const pendingCreatesRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const registerPendingCreate = useCallback(
    (tempId: string, promise: Promise<string | null>): void => {
      pendingCreatesRef.current.set(tempId, promise);
      void promise.finally(() => {
        if (pendingCreatesRef.current.get(tempId) === promise) {
          pendingCreatesRef.current.delete(tempId);
        }
      });
    },
    []
  );
  const resolvePendingId = useCallback(
    async (id: string): Promise<{ resolvedId: string | null; wasPending: boolean }> => {
      const pending = pendingCreatesRef.current.get(id);
      if (!pending) return { resolvedId: id, wasPending: false };
      const realId = await pending;
      return { resolvedId: realId, wasPending: true };
    },
    []
  );
  const enqueueSerial = useCallback(
    <T,>(queueKey: string, task: () => Promise<T>): Promise<T> => {
      const prev = serialQueuesRef.current[queueKey] ?? Promise.resolve();
      const next = prev.catch(() => undefined).then(task);
      serialQueuesRef.current[queueKey] = next.catch(() => undefined);
      return next;
    },
    []
  );

  // 彻底清空全部用户内存状态（用于登出、401 失效与切换账号）
  const resetAllUserState = useCallback(() => {
    setProfile(DEFAULT_USER_PROFILE);
    setCustomIngredients([]);
    setBaseIngredients(INITIAL_INGREDIENTS);
    setRecipes(INITIAL_RECIPES);
    setRecipeVideos(RECIPE_VIDEO_CATALOG);
    setFridgeItems([]);
    fridgeItemsRef.current = [];
    setRecentRecipeIds([]);
    recentRecipeIdsRef.current = [];
    setBasketNamesState([]);
    basketRef.current = [];
    setRecipeIngredientFilter(null);
    setSelectedMoodId('happy');
    setGestureEnabledState(false);
    setIsLandscapeMode(false);
    const defaultPlans = buildInitialMealPlans();
    setActiveMealPlans(defaultPlans);
    activeMealPlansRef.current = defaultPlans;
    setSavedMealPlanRecords({});
    savedMealPlanRecordsRef.current = {};
    setChallenges(INITIAL_CHALLENGES);
    challengesRef.current = INITIAL_CHALLENGES;
    setCreatives(INITIAL_CREATIVES);
    creativesRef.current = INITIAL_CREATIVES;
    setSeasonalDishes(INITIAL_SEASONAL_DISHES);
    seasonalDishesRef.current = INITIAL_SEASONAL_DISHES;
    setRestaurants(INITIAL_RESTAURANTS);
    restaurantsRef.current = INITIAL_RESTAURANTS;
    setPosts([]);
    postsRef.current = [];
    setNotifications([]);
    notificationsRef.current = [];
    setDmThreads([]);
    dmThreadsRef.current = [];
    setActiveDmPeer(null);
    activeDmPeerRef.current = null;
    setCart([]);
    cartRef.current = [];
    setOrders([]);
    setDrafts([]);
    draftsRef.current = [];
    const emptyFav = createEmptyBucket();
    const emptyLikes = createEmptyBucket();
    setFavorites(emptyFav);
    favoritesRef.current = emptyFav;
    setLikes(emptyLikes);
    likesRef.current = emptyLikes;
    setLikedSeasonalIds([]);
    likedSeasonalIdsRef.current = [];
    setLikedCreativeIds([]);
    likedCreativeIdsRef.current = [];
    setCheckIns([]);
    setChatMessages(INITIAL_CHAT);
    setSqliteStatus(INITIAL_DB_STATUS);
    setRouteStack([{ name: 'tab', tab: 'home' }]);
    serialQueuesRef.current = {};
    serialVersionRef.current = {};
    pendingCreatesRef.current.clear();
    syncSliceEpochRef.current = createSyncCounterMap();
    syncSliceInFlightRef.current = createSyncCounterMap();
  }, []);

  const applyHydratedState = useCallback((next: HydratedAppState) => {
    const nextProfile = next.profile ?? DEFAULT_USER_PROFILE;
    setProfile(nextProfile);
    profileRef.current = nextProfile;

    setCustomIngredients(next.customIngredients ?? []);
    if (next.ingredients && next.ingredients.length > 0) {
      setBaseIngredients(next.ingredients.filter((i) => !i.isCustom));
    } else {
      setBaseIngredients(INITIAL_INGREDIENTS);
    }

    const nextFridge = next.fridgeItems ?? [];
    setFridgeItems(nextFridge);
    fridgeItemsRef.current = nextFridge;

    const nextRecent = next.recentRecipeIds ?? [];
    setRecentRecipeIds(nextRecent);
    recentRecipeIdsRef.current = nextRecent;

    const nextBasket = next.basketNames ?? [];
    setBasketNamesState(nextBasket);
    basketRef.current = nextBasket;

    const defaultPlans = buildInitialMealPlans();
    const nextActivePlans = next.activeMealPlans ?? defaultPlans;
    const nextSavedPlans = next.savedMealPlanRecords ?? {};
    setActiveMealPlans(nextActivePlans);
    activeMealPlansRef.current = nextActivePlans;
    setSavedMealPlanRecords(nextSavedPlans);
    savedMealPlanRecordsRef.current = nextSavedPlans;

    const nextChallenges = next.challenges ?? INITIAL_CHALLENGES;
    setChallenges(nextChallenges);
    challengesRef.current = nextChallenges;

    const nextCreatives = next.creatives ?? INITIAL_CREATIVES;
    setCreatives(nextCreatives);
    creativesRef.current = nextCreatives;

    const nextSeasonal = next.seasonalDishes ?? INITIAL_SEASONAL_DISHES;
    setSeasonalDishes(nextSeasonal);
    seasonalDishesRef.current = nextSeasonal;

    const nextRestaurants = next.restaurants ?? INITIAL_RESTAURANTS;
    setRestaurants(nextRestaurants);
    restaurantsRef.current = nextRestaurants;

    const nextPosts = next.posts ?? [];
    setPosts(nextPosts);
    postsRef.current = nextPosts;

    const nextNotifications = next.notifications ?? [];
    setNotifications(nextNotifications);
    notificationsRef.current = nextNotifications;

    // 不再在服务端返回空数组时误回退 INITIAL_DM_THREADS
    const nextDmThreads = Array.isArray(next.dmThreads) ? next.dmThreads : [];
    setDmThreads(nextDmThreads);
    dmThreadsRef.current = nextDmThreads;
    setActiveDmPeer(null);
    activeDmPeerRef.current = null;

    const nextCart = next.cart ?? [];
    setCart(nextCart);
    cartRef.current = nextCart;

    setOrders(next.orders ?? []);
    const nextDrafts = next.drafts ?? [];
    setDrafts(nextDrafts);
    draftsRef.current = nextDrafts;

    const nextFav = next.favorites ?? createEmptyBucket();
    const nextLikes = next.likes ?? createEmptyBucket();
    setFavorites(nextFav);
    favoritesRef.current = nextFav;
    setLikes(nextLikes);
    likesRef.current = nextLikes;

    const nextLikedSeasonal = next.likedSeasonalIds ?? [];
    setLikedSeasonalIds(nextLikedSeasonal);
    likedSeasonalIdsRef.current = nextLikedSeasonal;

    const nextLikedCreative = next.likedCreativeIds ?? [];
    setLikedCreativeIds(nextLikedCreative);
    likedCreativeIdsRef.current = nextLikedCreative;

    setCheckIns(next.checkIns ?? []);
    setChatMessages(
      next.chatMessages && next.chatMessages.length > 0 ? next.chatMessages : INITIAL_CHAT
    );
    if (next.recipes && next.recipes.length > 0) {
      setRecipes(next.recipes);
    }
    if (next.recipeVideos && next.recipeVideos.length > 0) {
      setRecipeVideos(next.recipeVideos);
    }

    // 重置会话级临时 UI 状态，避免沿用上一账号偏好
    setSelectedMoodId('happy');
    setGestureEnabledState(false);
    setRecipeIngredientFilter(null);
    setIsLandscapeMode(false);
    setBootstrapError(null);
    setRouteStack(nextProfile.onboarded ? [{ name: 'tab', tab: 'home' }] : [{ name: 'onboarding' }]);
  }, []);

  const refreshSqliteStats = useCallback(async () => {
    if (!getAuthToken()) return;
    const gen = sessionGenRef.current;
    try {
      const stats = await apiClient.getDbStats();
      if (gen !== sessionGenRef.current) return;
      setSqliteStatus({
        ...stats,
        engine: stats.engine ?? 'node:sqlite',
        persistedOnServer: stats.persistedOnServer ?? true,
      });
    } catch (err) {
      if (gen !== sessionGenRef.current) return;
      setSqliteStatus((prev) => ({
        ...prev,
        ready: false,
        engine: 'error',
        errorMessage: err instanceof Error ? err.message : '无法获取后端数据库状态',
      }));
    }
  }, []);

  // 注册全局 401 自动登出与 403 封禁自动登出回调（彻底清理全部内存态）
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (authUserRef.current) {
        sessionGenRef.current += 1;
        setAuthUser(null);
        setBootstrapError(null);
        resetAllUserState();
        showToast('登录凭证已失效，请重新登录', 'warning');
      }
    });
    setAccountBannedHandler((reason) => {
      sessionGenRef.current += 1;
      const msg = reason || '该账号已被封禁，请联系管理员';
      setAuthUser(null);
      setBootstrapError(null);
      setAuthNotice(msg);
      resetAllUserState();
      showToast(msg, 'warning');
    });
    return () => {
      setUnauthorizedHandler(null);
      setAccountBannedHandler(null);
    };
  }, [resetAllUserState, showToast]);

  const retryBootstrap = useCallback(() => {
    setBootstrapError(null);
    setAuthLoading(true);
    setBootstrapAttempt((n) => n + 1);
  }, []);

  // 首次启动或重试时检查本地 JWT Token 并水合用户数据
  useEffect(() => {
    let cancelled = false;
    const token = getAuthToken();
    if (!token) {
      setAuthLoading(false);
      setBootstrapError(null);
      return () => {
        cancelled = true;
      };
    }

    const gen = sessionGenRef.current;
    setAuthLoading(true);
    setBootstrapError(null);

    Promise.all([apiClient.getMe(), apiClient.getBootstrap()])
      .then(([meRes, state]) => {
        if (cancelled || gen !== sessionGenRef.current) return;
        setAuthUser(meRes.user);
        applyHydratedState(state);
        void refreshSqliteStats();
      })
      .catch((err) => {
        if (cancelled || gen !== sessionGenRef.current) return;
        // 401 失效或 403 账号封禁销毁本地 JWT 并返回登录页；网络异常/5xx 保留凭证并允许用户重试
        if (
          err instanceof ApiError &&
          (err.status === 401 || (err.status === 403 && err.code === 'ACCOUNT_BANNED'))
        ) {
          clearAuthToken();
          setAuthUser(null);
          resetAllUserState();
          if (err.status === 403 && err.code === 'ACCOUNT_BANNED') {
            setAuthNotice(err.message || '该账号已被封禁，请联系管理员');
          }
          return;
        }
        setBootstrapError(
          getApiErrorMessage(err, '无法连接服务器，请检查网络或稍后重试')
        );
      })
      .finally(() => {
        if (!cancelled && gen === sessionGenRef.current) {
          setAuthLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyHydratedState, bootstrapAttempt, refreshSqliteStats, resetAllUserState]);

  const syncSharedState = useCallback(async () => {
    if (!getAuthToken() || !authUserRef.current) return;
    if (syncInFlightRef.current || pendingCreatesRef.current.size > 0) return;
    const now = Date.now();
    if (now - lastSyncAtRef.current < 400) return;
    lastSyncAtRef.current = now;
    syncInFlightRef.current = true;
    const gen = sessionGenRef.current;
    const startEpochs = { ...syncSliceEpochRef.current };
    const canApply = (key: SyncSliceKey) =>
      syncSliceInFlightRef.current[key] === 0 &&
      syncSliceEpochRef.current[key] === startEpochs[key];

    try {
      const next = await apiClient.getSyncState();
      if (gen !== sessionGenRef.current || pendingCreatesRef.current.size > 0) return;

      if (canApply('challenges') && !isSliceEqual(challengesRef.current, next.challenges)) {
        challengesRef.current = next.challenges;
        setChallenges(next.challenges);
      }
      if (canApply('creatives') && !isSliceEqual(creativesRef.current, next.creatives)) {
        creativesRef.current = next.creatives;
        setCreatives(next.creatives);
      }
      if (
        canApply('seasonalDishes') &&
        !isSliceEqual(seasonalDishesRef.current, next.seasonalDishes)
      ) {
        seasonalDishesRef.current = next.seasonalDishes;
        setSeasonalDishes(next.seasonalDishes);
      }
      if (canApply('restaurants') && !isSliceEqual(restaurantsRef.current, next.restaurants)) {
        restaurantsRef.current = next.restaurants;
        setRestaurants(next.restaurants);
      }
      if (canApply('posts') && !isSliceEqual(postsRef.current, next.posts)) {
        postsRef.current = next.posts;
        setPosts(next.posts);
      }
      if (
        canApply('notifications') &&
        !isSliceEqual(notificationsRef.current, next.notifications)
      ) {
        const prevIds = new Set(notificationsRef.current.map((n) => n.id));
        const newlyArrivedUnread = next.notifications.filter(
          (n) => !n.read && !prevIds.has(n.id)
        );
        notificationsRef.current = next.notifications;
        setNotifications(next.notifications);
        if (
          newlyArrivedUnread.length > 0 &&
          profileRef.current.privacyPrefs?.dmAlerts !== false
        ) {
          const newest = newlyArrivedUnread[0];
          showToast(`${newest.fromUser}：${newest.targetTitle}`, 'info');
        }
      }
      if (Array.isArray(next.dmThreads) && canApply('dmThreads')) {
        const activePeer = activeDmPeerRef.current;
        const serverNames = new Set(next.dmThreads.map((t) => t.peerName));
        const preserved = activePeer
          ? dmThreadsRef.current.find(
              (t) =>
                t.peerName === activePeer &&
                t.messages.length === 0 &&
                !serverNames.has(t.peerName)
            )
          : undefined;
        const mergedDmThreads = preserved ? [preserved, ...next.dmThreads] : next.dmThreads;
        if (!isSliceEqual(dmThreadsRef.current, mergedDmThreads)) {
          dmThreadsRef.current = mergedDmThreads;
          setDmThreads(mergedDmThreads);
        }
      }
      if (canApply('drafts') && !isSliceEqual(draftsRef.current, next.drafts)) {
        draftsRef.current = next.drafts;
        setDrafts(next.drafts);
      }
      if (canApply('favorites') && !isSliceEqual(favoritesRef.current, next.favorites)) {
        favoritesRef.current = next.favorites;
        setFavorites(next.favorites);
      }
      if (canApply('likes') && !isSliceEqual(likesRef.current, next.likes)) {
        likesRef.current = next.likes;
        setLikes(next.likes);
      }
      if (
        canApply('likedSeasonalIds') &&
        !isSliceEqual(likedSeasonalIdsRef.current, next.likedSeasonalIds)
      ) {
        likedSeasonalIdsRef.current = next.likedSeasonalIds;
        setLikedSeasonalIds(next.likedSeasonalIds);
      }
      if (
        canApply('likedCreativeIds') &&
        !isSliceEqual(likedCreativeIdsRef.current, next.likedCreativeIds)
      ) {
        likedCreativeIdsRef.current = next.likedCreativeIds;
        setLikedCreativeIds(next.likedCreativeIds);
      }
    } catch {
      // 401 与 403 ACCOUNT_BANNED 已由全局拦截器处理；其余瞬时网络错误静默跳过，下次自动重试
    } finally {
      syncInFlightRef.current = false;
    }
  }, [showToast]);

  useEffect(() => {
    if (!authUser) return;
    const trigger = () => {
      if (document.visibilityState === 'visible') {
        void syncSharedState();
      }
    };
    const onFocus = () => {
      void syncSharedState();
    };
    const timer = window.setInterval(trigger, 8000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', trigger);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', trigger);
    };
  }, [authUser, syncSharedState]);

  const finishAuthSuccess = useCallback(
    (token: string, user: AuthUser, state: HydratedAppState, toastText: string) => {
      sessionGenRef.current += 1;
      resetAllUserState();
      setAuthNotice(null);
      setAuthToken(token);
      setAuthUser(user);
      applyHydratedState(state);
      void refreshSqliteStats();
      showToast(toastText, 'success');
    },
    [applyHydratedState, refreshSqliteStats, resetAllUserState, showToast]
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
    sessionGenRef.current += 1;
    clearAuthToken();
    setAuthUser(null);
    setBootstrapError(null);
    setAuthNotice(null);
    resetAllUserState();
    showToast('已退出登录', 'info');
  }, [resetAllUserState, showToast]);

  // 同步 HTML 统一奶油鼠尾草主题属性与状态栏颜色
  useEffect(() => {
    document.documentElement.dataset.theme = 'chef-sage';
    document.documentElement.dataset.style = 'chef';
    document.documentElement.dataset.colorScheme = 'light';
    document.documentElement.style.colorScheme = 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', '#FAFAF6');
    }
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
    async (patch: Partial<UserProfile>): Promise<UserProfile> => {
      const gen = sessionGenRef.current;
      const prevFields: Partial<UserProfile> = {};
      (Object.keys(patch) as Array<keyof UserProfile>).forEach((k) => {
        (prevFields as Record<string, unknown>)[k] = profileRef.current[k];
      });
      setProfile((prev) => ({ ...prev, ...patch }));
      try {
        const res = await apiClient.patchProfile(patch);
        if (gen !== sessionGenRef.current) return profileRef.current;
        const nextProfile = res.profile ?? { ...profileRef.current, ...patch };
        setProfile(nextProfile);
        return nextProfile;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setProfile((prev) => ({ ...prev, ...prevFields }));
          showToast(getApiErrorMessage(err, '资料保存失败，已恢复原设置'), 'warning');
        }
        throw err;
      }
    },
    [showToast]
  );

  const completeOnboarding = useCallback(
    async (patch?: Partial<UserProfile>): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevRouteStack = routeStackRef.current;
      const nextPatch: Partial<UserProfile> = {
        ...patch,
        themeId: 'chef-sage',
        uiStyleId: 'chef',
        onboarded: true,
      };
      const prevFields: Partial<UserProfile> = {};
      (Object.keys(nextPatch) as Array<keyof UserProfile>).forEach((k) => {
        (prevFields as Record<string, unknown>)[k] = profileRef.current[k];
      });
      setProfile((prev) => ({ ...prev, ...nextPatch }));
      setRouteStack([{ name: 'tab', tab: 'home' }]);
      try {
        const res = await apiClient.patchProfile(nextPatch);
        if (gen !== sessionGenRef.current) return;
        if (res.profile) setProfile(res.profile);
        showToast('专属厨房已就绪，开始今日美味吧！', 'success');
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setProfile((prev) => ({ ...prev, ...prevFields }));
          setRouteStack(prevRouteStack);
          showToast(getApiErrorMessage(err, '引导信息同步失败，请稍后重试'), 'warning');
        }
        throw err;
      }
    },
    [showToast]
  );

  const resetOnboarding = useCallback(async (): Promise<void> => {
    const gen = sessionGenRef.current;
    const prevOnboarded = profileRef.current.onboarded;
    const prevRouteStack = routeStackRef.current;
    setProfile((prev) => ({ ...prev, onboarded: false }));
    setRouteStack([{ name: 'onboarding' }]);
    try {
      const res = await apiClient.patchProfile({ onboarded: false });
      if (gen !== sessionGenRef.current) return;
      if (res.profile) setProfile(res.profile);
    } catch (err) {
      if (gen === sessionGenRef.current) {
        setProfile((prev) => ({ ...prev, onboarded: prevOnboarded }));
        setRouteStack(prevRouteStack);
        showToast(getApiErrorMessage(err, '重置引导状态失败，请稍后重试'), 'warning');
      }
      throw err;
    }
  }, [showToast]);

  const toggleFriend = useCallback(
    async (friendId: string): Promise<void> => {
      const gen = sessionGenRef.current;
      setProfile((prev) => {
        const friends = prev.friends.map((f) =>
          f.id === friendId ? { ...f, isAdded: !f.isAdded } : f
        );
        return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
      });
      try {
        const res = await apiClient.toggleFriend(friendId);
        if (gen !== sessionGenRef.current) return;
        if (res.profile) {
          setProfile((prev) => ({
            ...prev,
            friends: res.profile!.friends,
            friendsCount: res.profile!.friendsCount,
          }));
        }
        showToast('好友状态已更新', 'success');
      } catch (err) {
        if (gen === sessionGenRef.current) {
          // 局部翻转回滚
          setProfile((prev) => {
            const friends = prev.friends.map((f) =>
              f.id === friendId ? { ...f, isAdded: !f.isAdded } : f
            );
            return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
          });
          showToast(getApiErrorMessage(err, '好友状态更新失败，请重试'), 'warning');
        }
        throw err;
      }
    },
    [showToast]
  );

  const addFriendBySearch = useCallback(
    async (nicknameOrId: string): Promise<void> => {
      const clean = nicknameOrId.trim();
      if (!clean) return;
      const gen = sessionGenRef.current;
      const tempId = makeClientId('frd');
      const existing = profileRef.current.friends.find(
        (f) => f.nickname === clean || f.id.toLowerCase() === clean.toLowerCase()
      );
      const prevAdded = existing?.isAdded ?? false;

      setProfile((prev) => {
        if (existing) {
          const friends = prev.friends.map((f) =>
            f.id === existing.id ? { ...f, isAdded: true } : f
          );
          return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
        }
        const newFriend = {
          id: tempId,
          nickname: clean,
          avatar: '🍽️',
          personaLabel: '掌饭饭搭子',
          bio: '很高兴认识你，一起交换拿手好菜！',
          isAdded: true,
        };
        const friends = [newFriend, ...prev.friends];
        return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
      });

      try {
        const res = await apiClient.addFriend(clean);
        if (gen !== sessionGenRef.current) return;
        if (res.profile) {
          setProfile((prev) => ({
            ...prev,
            friends: res.profile!.friends,
            friendsCount: res.profile!.friendsCount,
          }));
        }
        showToast(`已添加「${clean}」为饭搭子好友`, 'success');
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setProfile((prev) => {
            const friends = existing
              ? prev.friends.map((f) =>
                  f.id === existing.id ? { ...f, isAdded: prevAdded } : f
                )
              : prev.friends.filter((f) => f.id !== tempId);
            return { ...prev, friends, friendsCount: friends.filter((f) => f.isAdded).length };
          });
          showToast(getApiErrorMessage(err, `添加好友「${clean}」失败，请重试`), 'warning');
        }
        throw err;
      }
    },
    [showToast]
  );

  const addShowcaseItem = useCallback(
    async (item: Omit<ShowcaseItem, 'id'>): Promise<ShowcaseItem> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('sc');
      const optimistic: ShowcaseItem = { ...item, id: tempId };
      setProfile((prev) => ({
        ...prev,
        showcaseItems: [optimistic, ...prev.showcaseItems],
      }));
      try {
        const res = await apiClient.addShowcaseItem(item);
        if (gen !== sessionGenRef.current) return res.item ?? optimistic;
        const resolved = res.item ?? optimistic;
        if (res.profile) {
          setProfile((prev) => ({ ...prev, showcaseItems: res.profile!.showcaseItems }));
        } else if (res.item && res.item.id !== tempId) {
          setProfile((prev) => ({
            ...prev,
            showcaseItems: prev.showcaseItems.map((s) => (s.id === tempId ? res.item! : s)),
          }));
        }
        showToast('已上架到我的橱窗', 'success');
        return resolved;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setProfile((prev) => ({
            ...prev,
            showcaseItems: prev.showcaseItems.filter((s) => s.id !== tempId),
          }));
          showToast(getApiErrorMessage(err, '上架橱窗失败，请稍后重试'), 'warning');
        }
        throw err;
      }
    },
    [showToast]
  );

  const getRecipeById = useCallback((id: string) => recipes.find((r) => r.id === id), [recipes]);

  const recordRecipeView = useCallback(
    (recipeId: string) => {
      const gen = sessionGenRef.current;
      const prevRecent = recentRecipeIdsRef.current;
      if (prevRecent[0] === recipeId) return;
      const next = [recipeId, ...prevRecent.filter((id) => id !== recipeId)].slice(0, 15);
      recentRecipeIdsRef.current = next;
      setRecentRecipeIds(next);
      void enqueueSerial('recentRecipes', async () => {
        if (gen !== sessionGenRef.current) return;
        const payload = recentRecipeIdsRef.current;
        try {
          await apiClient.putRecentRecipes(payload);
        } catch {
          // 浏览历史属于非关键指标，保留本地顺序并在下次同步覆盖
        }
      });
    },
    [enqueueSerial]
  );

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
    async (data: {
      name: string;
      category?: IngredientCategory;
      emoji?: string;
      defaultShelfDays?: number;
      unit?: string;
      nutritionHint?: string;
      relatedRecipeIds?: string[];
    }): Promise<Ingredient> => {
      const cleanName = data.name.trim();
      const existing = ingredients.find((item) => item.name === cleanName);
      if (existing) {
        showToast(`食材大全中已有「${cleanName}」`, 'info');
        return existing;
      }
      const gen = sessionGenRef.current;
      const inferred = inferIngredientCategory(cleanName);
      const tempId = makeClientId('ing-custom');
      const created: Ingredient = {
        id: tempId,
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
      try {
        const res = await apiClient.addCustomIngredient(created);
        if (gen !== sessionGenRef.current) return res.ingredient ?? created;
        const resolved = res.ingredient ?? created;
        setCustomIngredients((prev) =>
          prev.map((i) => (i.id === tempId ? resolved : i))
        );
        showToast(`已将「${resolved.name}」收录进食材大全`, 'success');
        return resolved;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setCustomIngredients((prev) => prev.filter((i) => i.id !== tempId));
          showToast(getApiErrorMessage(err, `收录食材「${created.name}」失败，请重试`), 'warning');
        }
        throw err;
      }
    },
    [ingredients, showToast]
  );

  const addFridgeItem = useCallback(
    async (item: Omit<FridgeItem, 'id' | 'addedAt'>): Promise<FridgeItem> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('fr');
      const created: FridgeItem = {
        ...item,
        quantity: item.quantity?.trim() || undefined,
        id: tempId,
        addedAt: '刚刚',
      };
      setFridgeItems((prev) => {
        const next = [created, ...prev];
        fridgeItemsRef.current = next;
        return next;
      });
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addFridgeItem(created);
        const resolved = res.item ?? created;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setFridgeItems((prev) => {
          const next = prev.map((it) => (it.id === tempId ? resolved : it));
          fridgeItemsRef.current = next;
          return next;
        });
        showToast(`已将「${resolved.name}」放进冰箱`, 'success');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setFridgeItems((prev) => {
            const next = prev.filter((it) => it.id !== tempId);
            fridgeItemsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, `添加食材「${item.name}」失败，请重试`), 'warning');
        }
        throw err;
      }
    },
    [registerPendingCreate, showToast]
  );

  const updateFridgeItem = useCallback(
    async (id: string, patch: FridgeItemPatch): Promise<FridgeItem> => {
      const gen = sessionGenRef.current;
      const prevItem = fridgeItemsRef.current.find((it) => it.id === id);
      setFridgeItems((prev) => {
        const next = prev.map((it) => (it.id === id ? applyFridgePatchLocally(it, patch) : it));
        fridgeItemsRef.current = next;
        return next;
      });
      const { resolvedId, wasPending } = await resolvePendingId(id);
      if (gen !== sessionGenRef.current) {
        return prevItem ? applyFridgePatchLocally(prevItem, patch) : ({} as FridgeItem);
      }
      if (wasPending && !resolvedId) {
        return prevItem ? applyFridgePatchLocally(prevItem, patch) : ({} as FridgeItem);
      }
      const targetId = resolvedId ?? id;
      try {
        const res = await apiClient.updateFridgeItem(targetId, patch);
        if (gen !== sessionGenRef.current) {
          return res.item ?? (prevItem ? applyFridgePatchLocally(prevItem, patch) : ({} as FridgeItem));
        }
        const resolved =
          res.item ?? (prevItem ? applyFridgePatchLocally(prevItem, patch) : undefined);
        if (resolved) {
          setFridgeItems((prev) => {
            const next = prev.map((it) =>
              it.id === targetId || it.id === id ? resolved : it
            );
            fridgeItemsRef.current = next;
            return next;
          });
        }
        showToast('食材保质期已更新', 'success');
        if (!resolved) throw new Error('食材更新结果为空');
        return resolved;
      } catch (err) {
        if (gen === sessionGenRef.current && prevItem) {
          const rollbackItem = wasPending ? { ...prevItem, id: targetId } : prevItem;
          setFridgeItems((prev) => {
            const next = prev.map((it) =>
              it.id === targetId || it.id === id ? rollbackItem : it
            );
            fridgeItemsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '更新食材失败，已恢复原状态'), 'warning');
        }
        throw err;
      }
    },
    [resolvePendingId, showToast]
  );

  const removeFridgeItem = useCallback(
    async (id: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevIndex = fridgeItemsRef.current.findIndex((it) => it.id === id);
      const removedItem = prevIndex >= 0 ? fridgeItemsRef.current[prevIndex] : null;
      setFridgeItems((prev) => {
        const next = prev.filter((it) => it.id !== id);
        fridgeItemsRef.current = next;
        return next;
      });
      const { resolvedId, wasPending } = await resolvePendingId(id);
      if (gen !== sessionGenRef.current) return;
      if (wasPending && !resolvedId) return;
      const targetId = resolvedId ?? id;
      try {
        await apiClient.deleteFridgeItem(targetId);
        if (gen !== sessionGenRef.current) return;
        showToast('已从冰箱移除该食材', 'info');
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          if (gen === sessionGenRef.current) {
            showToast('已从冰箱移除该食材', 'info');
          }
          return;
        }
        if (gen === sessionGenRef.current && removedItem) {
          const rollbackItem = wasPending ? { ...removedItem, id: targetId } : removedItem;
          setFridgeItems((prev) => {
            if (prev.some((it) => it.id === targetId || it.id === id)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(Math.max(0, prevIndex), copy.length), 0, rollbackItem);
            fridgeItemsRef.current = copy;
            return copy;
          });
          showToast(getApiErrorMessage(err, '移除食材失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [resolvePendingId, showToast]
  );

  const setGestureEnabled = useCallback((enabled: boolean) => {
    setGestureEnabledState(enabled);
  }, []);

  const setGestureMode = useCallback((mode: GestureMode) => {
    gestureModeRef.current = mode;
  }, []);

  const reportGestureFeedback = useCallback((action: string, label: string) => {
    lastGestureFeedbackRef.current = { action, label, ts: Date.now() };
  }, []);

  const toggleBasketItem = useCallback(
    async (name: string): Promise<boolean> => {
      const gen = sessionGenRef.current;
      const existed = basketRef.current.includes(name);
      const next = existed
        ? basketRef.current.filter((n) => n !== name)
        : [...basketRef.current, name];
      bumpSerialVersion('basket');
      basketRef.current = next;
      setBasketNamesState(next);

      try {
        await enqueueSerial('basket', async () => {
          if (gen !== sessionGenRef.current) return;
          const sentVersion = serialVersionRef.current['basket'] ?? 0;
          const snapshot = [...basketRef.current];
          const res = await apiClient.putBasket(snapshot);
          if (
            gen === sessionGenRef.current &&
            (serialVersionRef.current['basket'] ?? 0) === sentVersion &&
            Array.isArray(res.basketNames)
          ) {
            basketRef.current = res.basketNames;
            setBasketNamesState(res.basketNames);
          }
        });
        return !existed;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('basket');
          setBasketNamesState((prev) => {
            const reverted = existed
              ? prev.includes(name)
                ? prev
                : [...prev, name]
              : prev.filter((n) => n !== name);
            basketRef.current = reverted;
            return reverted;
          });
          showToast(getApiErrorMessage(err, '菜篮子同步失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [bumpSerialVersion, enqueueSerial, showToast]
  );

  const clearBasket = useCallback(async (): Promise<void> => {
    const gen = sessionGenRef.current;
    const prevSnapshot = [...basketRef.current];
    bumpSerialVersion('basket');
    basketRef.current = [];
    setBasketNamesState([]);
    try {
      await enqueueSerial('basket', async () => {
        if (gen !== sessionGenRef.current) return;
        await apiClient.putBasket([]);
      });
    } catch (err) {
      if (gen === sessionGenRef.current) {
        bumpSerialVersion('basket');
        basketRef.current = prevSnapshot;
        setBasketNamesState(prevSnapshot);
        showToast(getApiErrorMessage(err, '清空菜篮子失败，已恢复'), 'warning');
      }
      throw err;
    }
  }, [bumpSerialVersion, enqueueSerial, showToast]);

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
    async (
      goal: FitnessGoalType,
      slot: MealSlot,
      sourcePlanId?: string
    ): Promise<DailyMealPlan> => {
      const gen = sessionGenRef.current;
      const prevActiveGoal = activeMealPlansRef.current[goal];
      const basePlan =
        sourcePlanId && savedMealPlanRecordsRef.current[sourcePlanId]
          ? savedMealPlanRecordsRef.current[sourcePlanId]
          : prevActiveGoal;

      const pool = FITNESS_MEAL_POOL[goal][slot];
      const idx = pool.findIndex((opt) => opt.id === basePlan.meals[slot].id);
      const nextOption = pool[(idx + 1) % pool.length];
      const nextMeals = { ...basePlan.meals, [slot]: nextOption };
      const totalCalories =
        nextMeals.breakfast.calories +
        nextMeals.lunch.calories +
        nextMeals.snack.calories +
        nextMeals.dinner.calories;

      // 若原方案已被收藏/点赞或来自 savedMealPlanRecords，派生新 planId，避免篡改已保存副本
      const isProtectedSaved =
        Boolean(savedMealPlanRecordsRef.current[basePlan.id]) ||
        favoritesRef.current.mealPlans.includes(basePlan.id) ||
        likesRef.current.mealPlans.includes(basePlan.id);

      const nextPlan: DailyMealPlan = {
        ...basePlan,
        id: isProtectedSaved ? makeClientId(`plan-${goal}`) : basePlan.id,
        goal,
        title: FITNESS_GOAL_META[goal].title,
        meals: nextMeals,
        totalCalories,
        createdAt: isProtectedSaved ? new Date().toLocaleDateString('zh-CN') : basePlan.createdAt,
      };

      const nextActive = {
        ...activeMealPlansRef.current,
        [goal]: nextPlan,
      };
      activeMealPlansRef.current = nextActive;
      setActiveMealPlans(nextActive);

      try {
        await enqueueSerial('mealPlans', async () => {
          if (gen !== sessionGenRef.current) return;
          await apiClient.putMealPlans({
            activeMealPlans: activeMealPlansRef.current,
            savedMealPlanRecords: savedMealPlanRecordsRef.current,
          });
        });
        if (gen === sessionGenRef.current) {
          showToast('已为你换好本餐搭配', 'success');
        }
        return nextPlan;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setActiveMealPlans((prev) => {
            const reverted = { ...prev, [goal]: prevActiveGoal };
            activeMealPlansRef.current = reverted;
            return reverted;
          });
          showToast(getApiErrorMessage(err, '更换餐食保存失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [enqueueSerial, showToast]
  );

  const regenerateDailyMealPlan = useCallback(
    async (goal: FitnessGoalType): Promise<DailyMealPlan> => {
      const gen = sessionGenRef.current;
      const prevActiveGoal = activeMealPlansRef.current[goal];
      const seed = Math.floor(Math.random() * 10) + 1;
      const current = prevActiveGoal;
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
      const nextActive = { ...activeMealPlansRef.current, [goal]: nextPlan };
      activeMealPlansRef.current = nextActive;
      setActiveMealPlans(nextActive);
      try {
        await enqueueSerial('mealPlans', async () => {
          if (gen !== sessionGenRef.current) return;
          await apiClient.putMealPlans({
            activeMealPlans: activeMealPlansRef.current,
            savedMealPlanRecords: savedMealPlanRecordsRef.current,
          });
        });
        if (gen === sessionGenRef.current) {
          showToast('已为你重新生成一套营养一日食谱！', 'success');
        }
        return nextPlan;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setActiveMealPlans((prev) => {
            const reverted = { ...prev, [goal]: prevActiveGoal };
            activeMealPlansRef.current = reverted;
            return reverted;
          });
          showToast(getApiErrorMessage(err, '重新生成食谱同步失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [enqueueSerial, showToast]
  );

  const addChallenge = useCallback(
    async (data: {
      title: string;
      subtitle: string;
      description: string;
      rules: string;
      prizes: string[];
      art?: FoodArtKind;
    }): Promise<Challenge> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('ch');
      const created: Challenge = {
        id: tempId,
        title: data.title,
        subtitle: data.subtitle || `由 ${profileRef.current.nickname} 发起`,
        description: data.description,
        rules: data.rules,
        isOfficial: false,
        author: profileRef.current.nickname,
        participants: 1,
        likes: 1,
        prizes: data.prizes.length > 0 ? data.prizes : ['一等奖：掌饭荣誉小厨称号'],
        joined: true,
        art: data.art ?? 'tomato-egg',
        tag: '我发起的',
        endDate: '30天后截止',
      };
      beginSliceMutation('challenges');
      setChallenges((prev) => {
        const next = [created, ...prev];
        challengesRef.current = next;
        return next;
      });
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addChallenge(created);
        const resolved = res.challenge ?? created;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setChallenges((prev) => {
          const next = prev.map((c) => (c.id === tempId ? resolved : c));
          challengesRef.current = next;
          return next;
        });
        showToast('挑战发布成功，快邀请饭搭子来玩吧！', 'success');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setChallenges((prev) => {
            const next = prev.filter((c) => c.id !== tempId);
            challengesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '发布挑战失败，请稍后重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('challenges');
      }
    },
    [beginSliceMutation, endSliceMutation, registerPendingCreate, showToast]
  );

  const unlockCreative = useCallback(
    async (id: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const target = creativesRef.current.find((item) => item.id === id);
      if (!target) return;
      if (!target.isPaid || target.unlocked) {
        showToast('该配方已解锁，可直接学习', 'info');
        return;
      }
      beginSliceMutation('creatives');
      setCreatives((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, unlocked: true, learners: item.learners + 1 } : item
        );
        creativesRef.current = next;
        return next;
      });
      try {
        const { resolvedId, wasPending } = await resolvePendingId(id);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        const targetId = resolvedId ?? id;
        const res = await apiClient.unlockCreative(targetId);
        if (gen !== sessionGenRef.current) return;
        if (res.creative) {
          setCreatives((prev) => {
            const next = prev.map((item) =>
              item.id === targetId || item.id === id
                ? { ...item, ...res.creative!, coverUrl: res.creative!.coverUrl ?? item.coverUrl }
                : item
            );
            creativesRef.current = next;
            return next;
          });
        }
        showToast('已解锁该创意配方，立即开练！', 'success');
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setCreatives((prev) => {
            const next = prev.map((item) =>
              item.id === id
                ? { ...item, unlocked: false, learners: Math.max(0, item.learners - 1) }
                : item
            );
            creativesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '解锁创意配方失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('creatives');
      }
    },
    [beginSliceMutation, endSliceMutation, resolvePendingId, showToast]
  );

  const toggleCreativeLike = useCallback(
    async (id: string) => {
      const gen = sessionGenRef.current;
      let targetId = id;
      if (pendingCreatesRef.current.has(id)) {
        const { resolvedId, wasPending } = await resolvePendingId(id);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetId = resolvedId ?? id;
      }
      const wasLiked = likedCreativeIdsRef.current.includes(targetId);
      const delta = wasLiked ? -1 : 1;
      const opVersion = bumpSerialVersion('creativeLikes');
      beginSliceMutation('creatives', 'likedCreativeIds');

      setLikedCreativeIds((prev) => {
        const next = wasLiked
          ? prev.filter((x) => x !== targetId)
          : prev.includes(targetId)
            ? prev
            : [targetId, ...prev];
        likedCreativeIdsRef.current = next;
        return next;
      });
      setCreatives((prev) => {
        const next = prev.map((item) =>
          item.id === targetId ? { ...item, likes: Math.max(0, item.likes + delta) } : item
        );
        creativesRef.current = next;
        return next;
      });

      try {
        await enqueueSerial('creativeLikes', async () => {
          if (gen !== sessionGenRef.current) return;
          const res = await apiClient.toggleCreativeLike(targetId);
          if (
            gen !== sessionGenRef.current ||
            (serialVersionRef.current['creativeLikes'] ?? 0) !== opVersion
          ) {
            return;
          }
          if (Array.isArray(res.likedCreativeIds)) {
            likedCreativeIdsRef.current = res.likedCreativeIds;
            setLikedCreativeIds(res.likedCreativeIds);
          }
          if (typeof res.likes === 'number') {
            setCreatives((prev) => {
              const next = prev.map((item) =>
                item.id === targetId ? { ...item, likes: res.likes } : item
              );
              creativesRef.current = next;
              return next;
            });
          }
        });
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('creativeLikes');
          setLikedCreativeIds((prev) => {
            const next = wasLiked
              ? prev.includes(targetId)
                ? prev
                : [targetId, ...prev]
              : prev.filter((x) => x !== targetId);
            likedCreativeIdsRef.current = next;
            return next;
          });
          setCreatives((prev) => {
            const next = prev.map((item) =>
              item.id === targetId ? { ...item, likes: Math.max(0, item.likes - delta) } : item
            );
            creativesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '点赞同步失败，请重试'), 'warning');
        }
      } finally {
        endSliceMutation('creatives', 'likedCreativeIds');
      }
    },
    [
      beginSliceMutation,
      bumpSerialVersion,
      endSliceMutation,
      enqueueSerial,
      resolvePendingId,
      showToast,
    ]
  );

  const addCreative = useCallback(
    async (
      data: Omit<
        CreativeItem,
        'id' | 'likes' | 'learners' | 'author' | 'authorAvatar' | 'ingredients' | 'steps'
      > & {
        ingredients: string[] | string;
        steps: string[] | string;
      }
    ): Promise<CreativeItem> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('cr');
      const parsedIngredients = parseNaturalList(data.ingredients, 'ingredients');
      const parsedSteps = parseNaturalList(data.steps, 'steps');
      const rawVideo = data.videoUrl?.trim() || undefined;
      const safeVideoUrl =
        rawVideo && !rawVideo.toLowerCase().startsWith('blob:') ? rawVideo : undefined;

      const created: CreativeItem = {
        ...data,
        ingredients: parsedIngredients,
        steps: parsedSteps,
        videoUrl: safeVideoUrl,
        id: tempId,
        author: profileRef.current.nickname,
        authorAvatar: profileRef.current.avatarEmoji,
        likes: 1,
        learners: 1,
        unlocked: true,
      };
      beginSliceMutation('creatives', 'likedCreativeIds');
      setCreatives((prev) => {
        const next = [created, ...prev];
        creativesRef.current = next;
        return next;
      });
      setLikedCreativeIds((prev) => {
        const next = prev.includes(tempId) ? prev : [tempId, ...prev];
        likedCreativeIdsRef.current = next;
        return next;
      });
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addCreative(created);
        const resolved = res.creative ?? created;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setCreatives((prev) => {
          const next = prev.map((c) => (c.id === tempId ? resolved : c));
          creativesRef.current = next;
          return next;
        });
        setLikedCreativeIds((prev) => {
          const replaced = prev.map((x) => (x === tempId ? resolved.id : x));
          const next = replaced.includes(resolved.id) ? replaced : [resolved.id, ...replaced];
          likedCreativeIdsRef.current = next;
          return next;
        });
        showToast('自创作品已发布到创意广场！', 'success');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setCreatives((prev) => {
            const next = prev.filter((c) => c.id !== tempId);
            creativesRef.current = next;
            return next;
          });
          setLikedCreativeIds((prev) => {
            const next = prev.filter((x) => x !== tempId);
            likedCreativeIdsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '发布创意作品失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('creatives', 'likedCreativeIds');
      }
    },
    [beginSliceMutation, endSliceMutation, registerPendingCreate, showToast]
  );

  const addSeasonalDish = useCallback(
    async (
      data: Omit<SeasonalDish, 'id' | 'likes' | 'isOfficial' | 'author' | 'comments'>
    ): Promise<SeasonalDish> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('sd');
      const created: SeasonalDish = {
        ...data,
        id: tempId,
        isOfficial: false,
        author: profileRef.current.nickname,
        likes: 1,
        comments: [],
      };
      beginSliceMutation('seasonalDishes');
      setSeasonalDishes((prev) => {
        const next = [created, ...prev];
        seasonalDishesRef.current = next;
        return next;
      });
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addSeasonalDish(created);
        const resolved = res.dish ?? created;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setSeasonalDishes((prev) => {
          const next = prev.map((d) => {
            if (d.id !== tempId) return d;
            // 保留创建在途期间本地新增的风评，避免被服务端空评论列表覆盖
            const serverComments = resolved.comments ?? [];
            const localComments = d.comments ?? [];
            const mergedComments =
              localComments.length > 0
                ? [
                    ...serverComments,
                    ...localComments.filter(
                      (lc) => !serverComments.some((rc) => rc.id === lc.id)
                    ),
                  ]
                : serverComments;
            return { ...resolved, comments: mergedComments };
          });
          seasonalDishesRef.current = next;
          return next;
        });
        showToast(`已推荐时令美食「${resolved.name}」！`, 'success');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setSeasonalDishes((prev) => {
            const next = prev.filter((d) => d.id !== tempId);
            seasonalDishesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, `推荐时令美食「${created.name}」失败`), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('seasonalDishes');
      }
    },
    [beginSliceMutation, endSliceMutation, registerPendingCreate, showToast]
  );

  const addSeasonalDishComment = useCallback(
    async (dishId: string, content: string): Promise<void> => {
      const clean = content.trim();
      if (!clean) return;
      const gen = sessionGenRef.current;
      const tempId = makeClientId('sc');
      beginSliceMutation('seasonalDishes');
      setSeasonalDishes((prev) => {
        const next = prev.map((dish) =>
          dish.id === dishId
            ? {
                ...dish,
                comments: [
                  ...(dish.comments ?? []),
                  {
                    id: tempId,
                    author: profileRef.current.nickname,
                    avatar: profileRef.current.avatarEmoji,
                    content: clean,
                    createdAt: '刚刚',
                  },
                ],
              }
            : dish
        );
        seasonalDishesRef.current = next;
        return next;
      });
      let targetDishId = dishId;
      try {
        const { resolvedId, wasPending } = await resolvePendingId(dishId);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetDishId = resolvedId ?? dishId;
        const res = await apiClient.addSeasonalDishComment(targetDishId, clean);
        if (gen !== sessionGenRef.current) return;
        if (res.comment) {
          setSeasonalDishes((prev) => {
            const next = prev.map((dish) =>
              dish.id === targetDishId || dish.id === dishId
                ? {
                    ...dish,
                    comments: (dish.comments ?? []).map((c) =>
                      c.id === tempId ? res.comment! : c
                    ),
                  }
                : dish
            );
            seasonalDishesRef.current = next;
            return next;
          });
        }
        showToast('风评已发布', 'success');
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setSeasonalDishes((prev) => {
            const next = prev.map((dish) =>
              dish.id === targetDishId || dish.id === dishId
                ? {
                    ...dish,
                    comments: (dish.comments ?? []).filter((c) => c.id !== tempId),
                  }
                : dish
            );
            seasonalDishesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '风评发布失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('seasonalDishes');
      }
    },
    [beginSliceMutation, endSliceMutation, resolvePendingId, showToast]
  );

  const isSeasonalDishLiked = useCallback(
    (dishId: string) => likedSeasonalIds.includes(dishId),
    [likedSeasonalIds]
  );

  const toggleSeasonalDishLike = useCallback(
    async (dishId: string): Promise<void> => {
      const gen = sessionGenRef.current;
      let targetDishId = dishId;
      if (pendingCreatesRef.current.has(dishId)) {
        const { resolvedId, wasPending } = await resolvePendingId(dishId);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetDishId = resolvedId ?? dishId;
      }
      const exists = likedSeasonalIdsRef.current.includes(targetDishId);
      const opVersion = bumpSerialVersion('seasonalLikes');
      beginSliceMutation('seasonalDishes', 'likedSeasonalIds');
      setLikedSeasonalIds((prev) => {
        const next = exists ? prev.filter((id) => id !== targetDishId) : [targetDishId, ...prev];
        likedSeasonalIdsRef.current = next;
        return next;
      });
      setSeasonalDishes((prev) => {
        const next = prev.map((dish) =>
          dish.id === targetDishId
            ? { ...dish, likes: Math.max(0, dish.likes + (exists ? -1 : 1)) }
            : dish
        );
        seasonalDishesRef.current = next;
        return next;
      });
      try {
        await enqueueSerial('seasonalLikes', async () => {
          if (gen !== sessionGenRef.current) return;
          const res = await apiClient.toggleFavoriteOrLike({
            kind: 'like',
            category: 'seasonal',
            targetId: targetDishId,
          });
          if (
            gen !== sessionGenRef.current ||
            (serialVersionRef.current['seasonalLikes'] ?? 0) !== opVersion
          ) {
            return;
          }
          if (Array.isArray(res.likedSeasonalIds)) {
            likedSeasonalIdsRef.current = res.likedSeasonalIds;
            setLikedSeasonalIds(res.likedSeasonalIds);
          } else if (typeof res.active === 'boolean') {
            setLikedSeasonalIds((prev) => {
              const has = prev.includes(targetDishId);
              const next =
                res.active && !has
                  ? [targetDishId, ...prev]
                  : !res.active && has
                    ? prev.filter((id) => id !== targetDishId)
                    : prev;
              likedSeasonalIdsRef.current = next;
              return next;
            });
          }
          if (typeof res.likesCount === 'number') {
            setSeasonalDishes((prev) => {
              const next = prev.map((dish) =>
                dish.id === targetDishId ? { ...dish, likes: res.likesCount! } : dish
              );
              seasonalDishesRef.current = next;
              return next;
            });
          }
        });
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('seasonalLikes');
          setLikedSeasonalIds((prev) => {
            const next = exists
              ? prev.includes(targetDishId)
                ? prev
                : [targetDishId, ...prev]
              : prev.filter((id) => id !== targetDishId);
            likedSeasonalIdsRef.current = next;
            return next;
          });
          setSeasonalDishes((prev) => {
            const next = prev.map((dish) =>
              dish.id === targetDishId
                ? { ...dish, likes: Math.max(0, dish.likes + (exists ? 1 : -1)) }
                : dish
            );
            seasonalDishesRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '时令点赞同步失败，请稍后重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('seasonalDishes', 'likedSeasonalIds');
      }
    },
    [
      beginSliceMutation,
      bumpSerialVersion,
      endSliceMutation,
      enqueueSerial,
      resolvePendingId,
      showToast,
    ]
  );

  const addRestaurant = useCallback(
    async (data: Omit<RestaurantSpot, 'id'>): Promise<RestaurantSpot> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('rest');
      const created: RestaurantSpot = { ...data, id: tempId };
      beginSliceMutation('restaurants');
      setRestaurants((prev) => {
        const next = [created, ...prev];
        restaurantsRef.current = next;
        return next;
      });
      try {
        const res = await apiClient.addRestaurant(created);
        if (gen !== sessionGenRef.current) return res.restaurant ?? created;
        const resolved = res.restaurant ?? created;
        setRestaurants((prev) => {
          const next = prev.map((r) => (r.id === tempId ? resolved : r));
          restaurantsRef.current = next;
          return next;
        });
        showToast('感谢分享！你的宝藏店铺已收录', 'success');
        return resolved;
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setRestaurants((prev) => {
            const next = prev.filter((r) => r.id !== tempId);
            restaurantsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '推荐店铺保存失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('restaurants');
      }
    },
    [beginSliceMutation, endSliceMutation, showToast]
  );

  const addPost = useCallback(
    async (data: {
      title: string;
      content: string;
      tags: string[];
      art: FoodArtKind;
      imageUrl?: string;
      recipeId?: string;
      challengeId?: string;
      isPrivate?: boolean;
    }): Promise<CommunityPost> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('post');
      const resolvedIsPrivate =
        typeof data.isPrivate === 'boolean'
          ? data.isPrivate
          : profileRef.current.privacyPrefs?.publicNewPosts === false;
      const created: CommunityPost = {
        id: tempId,
        author: profileRef.current.nickname,
        authorId: profileRef.current.id,
        authorAvatar: profileRef.current.avatarEmoji,
        isFollowed: true,
        city: profileRef.current.city,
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
        isPrivate: resolvedIsPrivate,
      };

      const targetChallenge = data.challengeId
        ? challengesRef.current.find((ch) => ch.id === data.challengeId)
        : undefined;
      const incrementedChallengeId =
        targetChallenge && !targetChallenge.joined && !resolvedIsPrivate
          ? targetChallenge.id
          : null;

      beginSliceMutation('posts', ...(incrementedChallengeId ? (['challenges'] as const) : []));
      setPosts((prev) => {
        const next = [created, ...prev];
        postsRef.current = next;
        return next;
      });
      if (incrementedChallengeId) {
        setChallenges((prev) => {
          const next = prev.map((ch) =>
            ch.id === incrementedChallengeId
              ? {
                  ...ch,
                  joined: true,
                  participants: ch.joined ? ch.participants : ch.participants + 1,
                }
              : ch
          );
          challengesRef.current = next;
          return next;
        });
      }

      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addPost({
          title: created.title,
          content: created.content,
          tags: created.tags,
          art: created.art,
          imageUrl: created.imageUrl,
          recipeId: created.recipeId,
          challengeId: created.challengeId,
          isPrivate: resolvedIsPrivate,
        });
        const resolved = res.post ?? created;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setPosts((prev) => {
          const next = prev.map((p) => {
            if (p.id !== tempId) return p;
            // 保留创建在途期间本地新增的乐观评论，避免被服务端空评论列表覆盖
            const pendingComments = p.comments;
            const mergedComments =
              pendingComments.length > 0
                ? [
                    ...resolved.comments,
                    ...pendingComments.filter(
                      (lc) => !resolved.comments.some((rc) => rc.id === lc.id)
                    ),
                  ]
                : resolved.comments;
            return { ...resolved, comments: mergedComments };
          });
          postsRef.current = next;
          return next;
        });
        const modStatus = resolved.moderationStatus ?? 'approved';
        if (modStatus !== 'approved' && incrementedChallengeId) {
          const rollbackId = incrementedChallengeId;
          setChallenges((prev) => {
            const next = prev.map((ch) =>
              ch.id === rollbackId
                ? {
                    ...ch,
                    joined: false,
                    participants: Math.max(0, ch.participants - 1),
                  }
                : ch
            );
            challengesRef.current = next;
            return next;
          });
        }
        if (modStatus === 'pending') {
          showToast(
            `作品已提交审核（目前仅自己可见）：${resolved.moderationReason || '等待管理员复核'}`,
            'info'
          );
        } else if (modStatus === 'rejected') {
          showToast(
            `AI 自动审查未通过：${resolved.moderationReason || '内容暂不符合社区规范'}`,
            'warning'
          );
        } else if (data.challengeId) {
          showToast('参赛作品已通过 AI 审查并计入大赛排行！', 'success');
        } else {
          showToast('作品已通过 AI 审查并同步到社区！', 'success');
        }
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setPosts((prev) => {
            const next = prev.filter((p) => p.id !== tempId);
            postsRef.current = next;
            return next;
          });
          if (incrementedChallengeId) {
            const rollbackId = incrementedChallengeId;
            setChallenges((prev) => {
              const next = prev.map((ch) =>
                ch.id === rollbackId
                  ? {
                      ...ch,
                      joined: false,
                      participants: Math.max(0, ch.participants - 1),
                    }
                  : ch
              );
              challengesRef.current = next;
              return next;
            });
          }
          showToast(getApiErrorMessage(err, '作品发布失败，请稍后重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('posts', ...(incrementedChallengeId ? (['challenges'] as const) : []));
      }
    },
    [beginSliceMutation, endSliceMutation, registerPendingCreate, showToast]
  );

  const addPostComment = useCallback(
    async (postId: string, content: string): Promise<void> => {
      const clean = content.trim();
      if (!clean) return;
      const gen = sessionGenRef.current;
      const tempId = makeClientId('cmt');
      beginSliceMutation('posts');
      setPosts((prev) => {
        const next = prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: [
                  ...post.comments,
                  {
                    id: tempId,
                    author: profileRef.current.nickname,
                    avatar: profileRef.current.avatarEmoji,
                    content: clean,
                    createdAt: '刚刚',
                  },
                ],
              }
            : post
        );
        postsRef.current = next;
        return next;
      });
      let targetPostId = postId;
      try {
        const { resolvedId, wasPending } = await resolvePendingId(postId);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetPostId = resolvedId ?? postId;
        const res = await apiClient.addPostComment(targetPostId, clean);
        if (gen !== sessionGenRef.current) return;
        if (res.comment) {
          setPosts((prev) => {
            const next = prev.map((post) =>
              post.id === targetPostId || post.id === postId
                ? {
                    ...post,
                    comments: post.comments.map((c) => (c.id === tempId ? res.comment! : c)),
                  }
                : post
            );
            postsRef.current = next;
            return next;
          });
        }
        const commentStatus = res.comment?.moderationStatus ?? 'approved';
        if (commentStatus === 'pending') {
          showToast(
            `评论已提交审核（仅自己可见）：${res.comment?.moderationReason || '等待管理员复核'}`,
            'info'
          );
        } else if (commentStatus === 'rejected') {
          showToast(
            `评论未通过 AI 审查：${res.comment?.moderationReason || '内容暂不符合社区规范'}`,
            'warning'
          );
        } else {
          showToast('评论已通过审查并发送，温暖互动 +1', 'success');
        }
      } catch (err) {
        if (gen === sessionGenRef.current) {
          setPosts((prev) => {
            const next = prev.map((post) =>
              post.id === targetPostId || post.id === postId
                ? { ...post, comments: post.comments.filter((c) => c.id !== tempId) }
                : post
            );
            postsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '评论发送失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('posts');
      }
    },
    [beginSliceMutation, endSliceMutation, resolvePendingId, showToast]
  );

  const togglePostVisibility = useCallback(
    async (postId: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const target = postsRef.current.find((p) => p.id === postId);
      if (!target) return;
      const prevPrivate = Boolean(target.isPrivate);
      const nextPrivate = !prevPrivate;

      beginSliceMutation('posts');
      setPosts((prev) => {
        const next = prev.map((p) => (p.id === postId ? { ...p, isPrivate: nextPrivate } : p));
        postsRef.current = next;
        return next;
      });

      let targetPostId = postId;
      let queueKey = `post-vis:${postId}`;
      let opVersion = 0;
      try {
        const { resolvedId, wasPending } = await resolvePendingId(postId);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetPostId = resolvedId ?? postId;
        queueKey = `post-vis:${targetPostId}`;
        opVersion = bumpSerialVersion(queueKey);

        await enqueueSerial(queueKey, async () => {
          if (gen !== sessionGenRef.current) return;
          const res = await apiClient.updatePostVisibility(targetPostId, nextPrivate);
          if (
            gen !== sessionGenRef.current ||
            (serialVersionRef.current[queueKey] ?? 0) !== opVersion
          ) {
            return;
          }
          const finalPrivate = res.post ? Boolean(res.post.isPrivate) : nextPrivate;
          setPosts((prev) => {
            const next = prev.map((p) =>
              p.id === targetPostId || p.id === postId ? { ...p, isPrivate: finalPrivate } : p
            );
            postsRef.current = next;
            return next;
          });
          showToast(finalPrivate ? '作品已设为仅自己可见' : '作品已恢复为公开可见', 'info');
        });
      } catch (err) {
        if (
          gen === sessionGenRef.current &&
          (opVersion === 0 || (serialVersionRef.current[queueKey] ?? 0) === opVersion)
        ) {
          bumpSerialVersion(queueKey);
          setPosts((prev) => {
            const next = prev.map((p) =>
              p.id === targetPostId || p.id === postId ? { ...p, isPrivate: prevPrivate } : p
            );
            postsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '更新作品可见性失败，请重试'), 'warning');
        }
      } finally {
        endSliceMutation('posts');
      }
    },
    [
      beginSliceMutation,
      bumpSerialVersion,
      endSliceMutation,
      enqueueSerial,
      resolvePendingId,
      showToast,
    ]
  );

  const deletePost = useCallback(
    async (postId: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevIdx = postsRef.current.findIndex((p) => p.id === postId);
      const removedPost = prevIdx >= 0 ? postsRef.current[prevIdx] : null;
      const wasFavorited = favoritesRef.current.notes.includes(postId);
      const wasLiked = likesRef.current.notes.includes(postId);

      beginSliceMutation('posts', 'favorites', 'likes');
      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== postId);
        postsRef.current = next;
        return next;
      });
      if (wasFavorited) {
        setFavorites((prev) => {
          const next = { ...prev, notes: prev.notes.filter((id) => id !== postId) };
          favoritesRef.current = next;
          return next;
        });
      }
      if (wasLiked) {
        setLikes((prev) => {
          const next = { ...prev, notes: prev.notes.filter((id) => id !== postId) };
          likesRef.current = next;
          return next;
        });
      }

      let targetPostId = postId;
      let wasPending = false;
      try {
        const resolved = await resolvePendingId(postId);
        wasPending = resolved.wasPending;
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolved.resolvedId) return;
        targetPostId = resolved.resolvedId ?? postId;

        await apiClient.deletePost(targetPostId);
        if (gen !== sessionGenRef.current) return;
        showToast('已删除该作品', 'info');
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          if (gen === sessionGenRef.current) {
            showToast('已删除该作品', 'info');
          }
          return;
        }
        if (gen === sessionGenRef.current) {
          if (removedPost) {
            const rollbackPost = wasPending ? { ...removedPost, id: targetPostId } : removedPost;
            setPosts((prev) => {
              if (prev.some((p) => p.id === targetPostId || p.id === postId)) return prev;
              const copy = [...prev];
              copy.splice(Math.min(Math.max(0, prevIdx), copy.length), 0, rollbackPost);
              postsRef.current = copy;
              return copy;
            });
          }
          if (wasFavorited) {
            setFavorites((prev) => {
              if (prev.notes.includes(targetPostId)) return prev;
              const next = { ...prev, notes: [targetPostId, ...prev.notes] };
              favoritesRef.current = next;
              return next;
            });
          }
          if (wasLiked) {
            setLikes((prev) => {
              if (prev.notes.includes(targetPostId)) return prev;
              const next = { ...prev, notes: [targetPostId, ...prev.notes] };
              likesRef.current = next;
              return next;
            });
          }
          showToast(getApiErrorMessage(err, '删除帖子失败，已恢复'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('posts', 'favorites', 'likes');
      }
    },
    [beginSliceMutation, endSliceMutation, resolvePendingId, showToast]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllNotificationsRead = useCallback(async (): Promise<void> => {
    const gen = sessionGenRef.current;
    const prevUnreadIds = new Set(
      notificationsRef.current.filter((n) => !n.read).map((n) => n.id)
    );
    beginSliceMutation('notifications');
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      notificationsRef.current = next;
      return next;
    });
    try {
      await apiClient.markAllNotificationsRead();
    } catch (err) {
      if (gen === sessionGenRef.current) {
        setNotifications((prev) => {
          const next = prev.map((n) => (prevUnreadIds.has(n.id) ? { ...n, read: false } : n));
          notificationsRef.current = next;
          return next;
        });
        showToast(getApiErrorMessage(err, '标记通知已读失败，请重试'), 'warning');
      }
      throw err;
    } finally {
      endSliceMutation('notifications');
    }
  }, [beginSliceMutation, endSliceMutation, showToast]);

  const unreadDmCount = useMemo(
    () => dmThreads.reduce((sum, thread) => sum + thread.unreadCount, 0),
    [dmThreads]
  );

  const refreshDirectMessages = useCallback(async () => {
    if (!getAuthToken()) return;
    const gen = sessionGenRef.current;
    try {
      const res = await apiClient.getDirectMessages();
      if (gen !== sessionGenRef.current) return;
      if (Array.isArray(res.threads)) {
        // 合并服务端会话时，保留当前正在打开但尚未发消息的本地临时空会话
        setDmThreads((prev) => {
          const activePeer = activeDmPeerRef.current;
          const serverNames = new Set(res.threads.map((t) => t.peerName));
          const preserved = activePeer
            ? prev.find(
                (t) =>
                  t.peerName === activePeer &&
                  t.messages.length === 0 &&
                  !serverNames.has(t.peerName)
              )
            : undefined;
          const next = preserved ? [preserved, ...res.threads] : res.threads;
          dmThreadsRef.current = next;
          return next;
        });
      }
    } catch (err) {
      if (gen === sessionGenRef.current) {
        showToast(getApiErrorMessage(err, '同步私信列表失败，请稍后重试'), 'warning');
      }
    }
  }, [showToast]);

  const markDmRead = useCallback(
    async (peerName: string): Promise<void> => {
      const cleanPeer = peerName.trim();
      if (!cleanPeer) return;
      const gen = sessionGenRef.current;
      const prevThread = dmThreadsRef.current.find((t) => t.peerName === cleanPeer);

      setDmThreads((prev) => {
        const next = prev.map((thread) =>
          thread.peerName === cleanPeer
            ? {
                ...thread,
                unreadCount: 0,
                messages: thread.messages.map((m) => ({ ...m, read: true })),
              }
            : thread
        );
        dmThreadsRef.current = next;
        return next;
      });

      if (!getAuthToken() || !prevThread || prevThread.messages.length === 0) return;

      beginSliceMutation('dmThreads');
      try {
        const res = await apiClient.markDirectMessageRead(cleanPeer);
        if (gen !== sessionGenRef.current) return;
        if (Array.isArray(res.threads)) {
          setDmThreads((prev) => {
            const activePeer = activeDmPeerRef.current;
            const serverNames = new Set(res.threads!.map((t) => t.peerName));
            const preserved = activePeer
              ? prev.find(
                  (t) =>
                    t.peerName === activePeer &&
                    t.messages.length === 0 &&
                    !serverNames.has(t.peerName)
                )
              : undefined;
            const next = preserved ? [preserved, ...res.threads!] : res.threads!;
            dmThreadsRef.current = next;
            return next;
          });
        }
      } catch (err) {
        if (gen === sessionGenRef.current && prevThread) {
          setDmThreads((prev) => {
            const next = prev.map((t) => (t.peerName === cleanPeer ? prevThread : t));
            dmThreadsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '标记私信已读失败，请重试'), 'warning');
        }
      } finally {
        endSliceMutation('dmThreads');
      }
    },
    [beginSliceMutation, endSliceMutation, showToast]
  );

  const sendDirectMessage = useCallback(
    async (peerName: string, content: string, peerAvatar?: string): Promise<void> => {
      const cleanPeer = peerName.trim();
      const cleanContent = content.trim();
      if (!cleanPeer || !cleanContent) return;

      const gen = sessionGenRef.current;
      const nowLabel = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const existingThread = dmThreadsRef.current.find((t) => t.peerName === cleanPeer);
      const avatar = peerAvatar?.trim() || existingThread?.peerAvatar || '🧑‍🍳';
      const color = existingThread?.peerColor || pickDmPeerColor(cleanPeer);

      const optimisticId = makeClientId('dm');
      const optimisticMsg: DirectMessage = {
        id: optimisticId,
        peerName: cleanPeer,
        peerAvatar: avatar,
        sender: 'me',
        content: cleanContent,
        createdAt: nowLabel,
        read: true,
      };

      beginSliceMutation('dmThreads');
      setDmThreads((prev) => {
        const hit = prev.find((t) => t.peerName === cleanPeer);
        const next = hit
          ? [
              {
                ...hit,
                lastMessage: cleanContent,
                lastTime: nowLabel,
                unreadCount: 0,
                messages: [...hit.messages.map((m) => ({ ...m, read: true })), optimisticMsg],
              },
              ...prev.filter((t) => t.peerName !== cleanPeer),
            ]
          : [
              {
                peerName: cleanPeer,
                peerAvatar: avatar,
                peerColor: color,
                lastMessage: cleanContent,
                lastTime: nowLabel,
                unreadCount: 0,
                messages: [optimisticMsg],
              },
              ...prev,
            ];
        dmThreadsRef.current = next;
        return next;
      });

      try {
        const res = await apiClient.sendDirectMessage({
          peerName: cleanPeer,
          content: cleanContent,
          peerAvatar: avatar,
          peerColor: color,
        });
        if (gen !== sessionGenRef.current) return;
        if (Array.isArray(res.threads)) {
          dmThreadsRef.current = res.threads;
          setDmThreads(res.threads);
        }
      } catch (err) {
        if (gen === sessionGenRef.current) {
          // 回滚本地乐观消息，不再假成功
          setDmThreads((prev) => {
            const next = prev
              .map((t) => {
                if (t.peerName !== cleanPeer) return t;
                const remaining = t.messages.filter((m) => m.id !== optimisticId);
                if (remaining.length === 0 && !existingThread) return null;
                const last = remaining[remaining.length - 1];
                return {
                  ...t,
                  messages: remaining,
                  lastMessage: last?.content ?? existingThread?.lastMessage ?? '',
                  lastTime: last?.createdAt ?? existingThread?.lastTime ?? '刚刚',
                };
              })
              .filter((t): t is DirectMessageThread => Boolean(t));
            dmThreadsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '私信发送失败，请检查网络后重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('dmThreads');
      }
    },
    [beginSliceMutation, endSliceMutation, showToast]
  );

  const openDmWith = useCallback(
    (peerName: string, peerAvatar?: string, options?: { skipNavigate?: boolean }) => {
      const cleanPeer = peerName.trim();
      if (!cleanPeer) return;
      setDmThreads((prev) => {
        const exists = prev.find((t) => t.peerName === cleanPeer);
        const next = exists
          ? prev.map((t) =>
              t.peerName === cleanPeer
                ? {
                    ...t,
                    unreadCount: 0,
                    messages: t.messages.map((m) => ({ ...m, read: true })),
                  }
                : t
            )
          : [
              {
                peerName: cleanPeer,
                peerAvatar: peerAvatar?.trim() || '🧑‍🍳',
                peerColor: pickDmPeerColor(cleanPeer),
                lastMessage: '打个招呼，交换拿手好菜吧～',
                lastTime: '刚刚',
                unreadCount: 0,
                messages: [],
              },
              ...prev,
            ];
        dmThreadsRef.current = next;
        return next;
      });
      setActiveDmPeer(cleanPeer);
      activeDmPeerRef.current = cleanPeer;
      void markDmRead(cleanPeer);

      if (options?.skipNavigate) return;
      const current = routeStackRef.current[routeStackRef.current.length - 1];
      if (current?.name === 'messages') {
        replaceRoute({ name: 'messages', peerName: cleanPeer });
      } else {
        navigate({ name: 'messages', peerName: cleanPeer });
      }
    },
    [markDmRead, navigate, replaceRoute]
  );

  const addToCart = useCallback(
    async (item: MarketItem): Promise<void> => {
      const gen = sessionGenRef.current;
      const exists = cartRef.current.find((c) => c.item.id === item.id);
      const next = exists
        ? cartRef.current.map((c) =>
            c.item.id === item.id ? { ...c, quantity: Math.min(99, c.quantity + 1) } : c
          )
        : [...cartRef.current, { item, quantity: 1 }];
      bumpSerialVersion('cart');
      cartRef.current = next;
      setCart(next);

      try {
        await enqueueSerial('cart', async () => {
          if (gen !== sessionGenRef.current) return;
          const sentVersion = serialVersionRef.current['cart'] ?? 0;
          const snapshot = [...cartRef.current];
          const res = await apiClient.putCart(snapshot);
          if (
            gen === sessionGenRef.current &&
            (serialVersionRef.current['cart'] ?? 0) === sentVersion &&
            Array.isArray(res.cart)
          ) {
            cartRef.current = res.cart;
            setCart(res.cart);
          }
        });
        if (gen === sessionGenRef.current) {
          showToast(`已将「${item.name.slice(0, 12)}…」加入购物车`, 'success');
        }
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('cart');
          setCart((prev) => {
            const reverted = prev
              .map((c) => (c.item.id === item.id ? { ...c, quantity: c.quantity - 1 } : c))
              .filter((c) => c.quantity > 0);
            cartRef.current = reverted;
            return reverted;
          });
          showToast(getApiErrorMessage(err, '加入购物车失败，请重试'), 'warning');
        }
        throw err;
      }
    },
    [bumpSerialVersion, enqueueSerial, showToast]
  );

  const updateCartQty = useCallback(
    async (itemId: string, delta: number): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevEntry = cartRef.current.find((c) => c.item.id === itemId);
      if (!prevEntry) return;
      const next = cartRef.current
        .map((c) =>
          c.item.id === itemId
            ? { ...c, quantity: Math.min(99, c.quantity + delta) }
            : c
        )
        .filter((c) => c.quantity > 0);
      bumpSerialVersion('cart');
      cartRef.current = next;
      setCart(next);

      try {
        await enqueueSerial('cart', async () => {
          if (gen !== sessionGenRef.current) return;
          const sentVersion = serialVersionRef.current['cart'] ?? 0;
          const snapshot = [...cartRef.current];
          const res = await apiClient.putCart(snapshot);
          if (
            gen === sessionGenRef.current &&
            (serialVersionRef.current['cart'] ?? 0) === sentVersion &&
            Array.isArray(res.cart)
          ) {
            cartRef.current = res.cart;
            setCart(res.cart);
          }
        });
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('cart');
          setCart((prev) => {
            const has = prev.some((c) => c.item.id === itemId);
            const reverted = has
              ? prev.map((c) => (c.item.id === itemId ? prevEntry : c))
              : [...prev, prevEntry];
            cartRef.current = reverted;
            return reverted;
          });
          showToast(getApiErrorMessage(err, '更新购物车数量失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [bumpSerialVersion, enqueueSerial, showToast]
  );

  const removeFromCart = useCallback(
    async (itemId: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevIdx = cartRef.current.findIndex((c) => c.item.id === itemId);
      const removed = prevIdx >= 0 ? cartRef.current[prevIdx] : null;
      const next = cartRef.current.filter((c) => c.item.id !== itemId);
      bumpSerialVersion('cart');
      cartRef.current = next;
      setCart(next);

      try {
        await enqueueSerial('cart', async () => {
          if (gen !== sessionGenRef.current) return;
          const sentVersion = serialVersionRef.current['cart'] ?? 0;
          const snapshot = [...cartRef.current];
          const res = await apiClient.putCart(snapshot);
          if (
            gen === sessionGenRef.current &&
            (serialVersionRef.current['cart'] ?? 0) === sentVersion &&
            Array.isArray(res.cart)
          ) {
            cartRef.current = res.cart;
            setCart(res.cart);
          }
        });
      } catch (err) {
        if (gen === sessionGenRef.current && removed) {
          bumpSerialVersion('cart');
          setCart((prev) => {
            if (prev.some((c) => c.item.id === itemId)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(Math.max(0, prevIdx), copy.length), 0, removed);
            cartRef.current = copy;
            return copy;
          });
          showToast(getApiErrorMessage(err, '移除商品失败，已恢复'), 'warning');
        }
        throw err;
      }
    },
    [bumpSerialVersion, enqueueSerial, showToast]
  );

  const checkoutCart = useCallback(async (): Promise<OrderItem | null> => {
    const snapshotCart = cartRef.current.map((entry) => ({
      item: entry.item,
      quantity: entry.quantity,
    }));
    if (snapshotCart.length === 0) return null;
    const gen = sessionGenRef.current;

    try {
      // 等待在途购物车 PUT 同步完成后再结账；在队列内扣减快照数量，防止后续在途加购 PUT 把已下单商品传回服务端
      const checkoutResult = await enqueueSerial('cart', async () => {
        if (gen !== sessionGenRef.current) return null;
        const res = await apiClient.checkoutOrder(snapshotCart);
        if (!res.order) {
          throw new Error('服务端未返回有效订单');
        }
        if (gen !== sessionGenRef.current) {
          return { order: res.order, remaining: [] as CartItem[] };
        }
        const deductedQty = new Map<string, number>();
        for (const entry of snapshotCart) {
          deductedQty.set(entry.item.id, (deductedQty.get(entry.item.id) ?? 0) + entry.quantity);
        }
        const remaining: CartItem[] = [];
        for (const entry of cartRef.current) {
          const toSubtract = deductedQty.get(entry.item.id) ?? 0;
          if (toSubtract <= 0) {
            remaining.push(entry);
          } else if (entry.quantity > toSubtract) {
            remaining.push({ ...entry, quantity: entry.quantity - toSubtract });
            deductedQty.set(entry.item.id, 0);
          } else {
            deductedQty.set(entry.item.id, toSubtract - entry.quantity);
          }
        }
        bumpSerialVersion('cart');
        cartRef.current = remaining;
        setCart(remaining);
        return { order: res.order, remaining };
      });
      if (!checkoutResult) return null;
      const { order, remaining } = checkoutResult;
      if (gen !== sessionGenRef.current) return order;
      setOrders((prev) => [order, ...prev]);

      // 后端结账时会清空整张购物车；若结账在途期间本地仍有新加购商品，立即补一次 PUT 同步回服务端
      if (remaining.length > 0) {
        void enqueueSerial('cart', async () => {
          if (gen !== sessionGenRef.current) return;
          const sentVersion = serialVersionRef.current['cart'] ?? 0;
          const snapshot = [...cartRef.current];
          const syncRes = await apiClient.putCart(snapshot);
          if (
            gen === sessionGenRef.current &&
            (serialVersionRef.current['cart'] ?? 0) === sentVersion &&
            Array.isArray(syncRes.cart)
          ) {
            cartRef.current = syncRes.cart;
            setCart(syncRes.cart);
          }
        }).catch(() => {
          // 补偿同步失败不回滚已生成订单，保留本地剩余商品供下次购物车操作覆盖同步
        });
      }

      showToast(`模拟下单成功！合计 ¥${order.total}`, 'success');
      return order;
    } catch (err) {
      if (gen === sessionGenRef.current) {
        showToast(getApiErrorMessage(err, '下单失败，请稍后重试'), 'warning');
      }
      throw err;
    }
  }, [bumpSerialVersion, enqueueSerial, showToast]);

  const saveDraft = useCallback(
    async (data: Omit<DraftItem, 'id' | 'savedAt'>): Promise<DraftItem> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('dr');
      const draft: DraftItem = {
        ...data,
        id: tempId,
        savedAt: '刚刚',
      };
      beginSliceMutation('drafts');
      setDrafts((prev) => {
        const next = [draft, ...prev];
        draftsRef.current = next;
        return next;
      });
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.saveDraft(draft);
        const resolved = res.draft ?? draft;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setDrafts((prev) => {
          const next = prev.map((d) => (d.id === tempId ? resolved : d));
          draftsRef.current = next;
          return next;
        });
        showToast('已保存到我的草稿', 'info');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setDrafts((prev) => {
            const next = prev.filter((d) => d.id !== tempId);
            draftsRef.current = next;
            return next;
          });
          showToast(getApiErrorMessage(err, '保存草稿失败，请重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('drafts');
      }
    },
    [beginSliceMutation, endSliceMutation, registerPendingCreate, showToast]
  );

  const deleteDraft = useCallback(
    async (id: string): Promise<void> => {
      const gen = sessionGenRef.current;
      const prevIdx = draftsRef.current.findIndex((d) => d.id === id);
      const removed = prevIdx >= 0 ? draftsRef.current[prevIdx] : null;
      beginSliceMutation('drafts');
      setDrafts((prev) => {
        const next = prev.filter((d) => d.id !== id);
        draftsRef.current = next;
        return next;
      });
      let targetId = id;
      let wasPending = false;
      try {
        const resolved = await resolvePendingId(id);
        wasPending = resolved.wasPending;
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolved.resolvedId) return;
        targetId = resolved.resolvedId ?? id;

        await apiClient.deleteDraft(targetId);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return;
        }
        if (gen === sessionGenRef.current && removed) {
          const rollbackDraft = wasPending ? { ...removed, id: targetId } : removed;
          setDrafts((prev) => {
            if (prev.some((d) => d.id === targetId || d.id === id)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(Math.max(0, prevIdx), copy.length), 0, rollbackDraft);
            draftsRef.current = copy;
            return copy;
          });
          showToast(getApiErrorMessage(err, '删除草稿失败，已恢复'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('drafts');
      }
    },
    [beginSliceMutation, endSliceMutation, resolvePendingId, showToast]
  );

  const isFavorited = useCallback(
    (category: FavoriteCategory, id: string) => favorites[category].includes(id),
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (
      category: FavoriteCategory,
      id: string,
      extraPlan?: DailyMealPlan
    ): Promise<void> => {
      const gen = sessionGenRef.current;
      let targetId = id;
      if (pendingCreatesRef.current.has(id)) {
        const { resolvedId, wasPending } = await resolvePendingId(id);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetId = resolvedId ?? id;
      }
      const exists = favoritesRef.current[category].includes(targetId);
      const prevSavedPlan = savedMealPlanRecordsRef.current[targetId];
      const opVersion = bumpSerialVersion('favorites');
      beginSliceMutation('favorites');

      setFavorites((prev) => {
        const next = {
          ...prev,
          [category]: exists
            ? prev[category].filter((x) => x !== targetId)
            : [targetId, ...prev[category]],
        };
        favoritesRef.current = next;
        return next;
      });
      if (category === 'mealPlans') {
        if (!exists && extraPlan) {
          setSavedMealPlanRecords((prev) => {
            const next = { ...prev, [targetId]: extraPlan };
            savedMealPlanRecordsRef.current = next;
            return next;
          });
        } else if (exists && !likesRef.current.mealPlans.includes(targetId)) {
          setSavedMealPlanRecords((prev) => {
            if (!prev[targetId]) return prev;
            const next = { ...prev };
            delete next[targetId];
            savedMealPlanRecordsRef.current = next;
            return next;
          });
        }
      }

      try {
        await enqueueSerial('favorites', async () => {
          if (gen !== sessionGenRef.current) return;
          const res = await apiClient.toggleFavoriteOrLike({
            kind: 'favorite',
            category,
            targetId,
            extraPlan,
          });
          if (
            gen !== sessionGenRef.current ||
            (serialVersionRef.current['favorites'] ?? 0) !== opVersion
          ) {
            return;
          }
          if (res.favorites) {
            favoritesRef.current = res.favorites;
            setFavorites(res.favorites);
          }
        });
        if (gen === sessionGenRef.current) {
          showToast(exists ? '已取消收藏' : '已加入「我的-收藏」', 'success');
        }
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('favorites');
          setFavorites((prev) => {
            const next = {
              ...prev,
              [category]: exists
                ? prev[category].includes(targetId)
                  ? prev[category]
                  : [targetId, ...prev[category]]
                : prev[category].filter((x) => x !== targetId),
            };
            favoritesRef.current = next;
            return next;
          });
          if (category === 'mealPlans') {
            setSavedMealPlanRecords((prev) => {
              const next = { ...prev };
              if (prevSavedPlan) next[targetId] = prevSavedPlan;
              else delete next[targetId];
              savedMealPlanRecordsRef.current = next;
              return next;
            });
          }
          showToast(getApiErrorMessage(err, '收藏状态同步失败，已恢复'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation('favorites');
      }
    },
    [
      beginSliceMutation,
      bumpSerialVersion,
      endSliceMutation,
      enqueueSerial,
      resolvePendingId,
      showToast,
    ]
  );

  const isLiked = useCallback(
    (category: FavoriteCategory, id: string) => likes[category].includes(id),
    [likes]
  );

  const toggleLike = useCallback(
    async (
      category: FavoriteCategory,
      id: string,
      extraPlan?: DailyMealPlan
    ): Promise<void> => {
      const gen = sessionGenRef.current;
      let targetId = id;
      if (pendingCreatesRef.current.has(id)) {
        const { resolvedId, wasPending } = await resolvePendingId(id);
        if (gen !== sessionGenRef.current) return;
        if (wasPending && !resolvedId) return;
        targetId = resolvedId ?? id;
      }
      const exists = likesRef.current[category].includes(targetId);
      const prevSavedPlan = savedMealPlanRecordsRef.current[targetId];
      const delta = exists ? -1 : 1;
      const opVersion = bumpSerialVersion('likes');
      const mutatedSlices: SyncSliceKey[] =
        category === 'notes'
          ? ['likes', 'posts']
          : category === 'challenges'
            ? ['likes', 'challenges']
            : ['likes'];
      beginSliceMutation(...mutatedSlices);

      setLikes((prev) => {
        const next = {
          ...prev,
          [category]: exists
            ? prev[category].filter((x) => x !== targetId)
            : [targetId, ...prev[category]],
        };
        likesRef.current = next;
        return next;
      });
      if (category === 'mealPlans') {
        if (!exists && extraPlan) {
          setSavedMealPlanRecords((prev) => {
            const next = { ...prev, [targetId]: extraPlan };
            savedMealPlanRecordsRef.current = next;
            return next;
          });
        } else if (exists && !favoritesRef.current.mealPlans.includes(targetId)) {
          setSavedMealPlanRecords((prev) => {
            if (!prev[targetId]) return prev;
            const next = { ...prev };
            delete next[targetId];
            savedMealPlanRecordsRef.current = next;
            return next;
          });
        }
      }
      if (category === 'notes') {
        setPosts((prev) => {
          const next = prev.map((p) =>
            p.id === targetId ? { ...p, likes: Math.max(0, p.likes + delta) } : p
          );
          postsRef.current = next;
          return next;
        });
      } else if (category === 'recipes') {
        setRecipes((prev) =>
          prev.map((r) => (r.id === targetId ? { ...r, likes: Math.max(0, r.likes + delta) } : r))
        );
      } else if (category === 'challenges') {
        setChallenges((prev) => {
          const next = prev.map((ch) =>
            ch.id === targetId ? { ...ch, likes: Math.max(0, ch.likes + delta) } : ch
          );
          challengesRef.current = next;
          return next;
        });
      }

      try {
        await enqueueSerial('likes', async () => {
          if (gen !== sessionGenRef.current) return;
          const res = await apiClient.toggleFavoriteOrLike({
            kind: 'like',
            category,
            targetId,
            extraPlan,
          });
          if (
            gen !== sessionGenRef.current ||
            (serialVersionRef.current['likes'] ?? 0) !== opVersion
          ) {
            return;
          }
          if (res.likes) {
            likesRef.current = res.likes;
            setLikes(res.likes);
          }
          if (typeof res.likesCount === 'number') {
            const serverLikes = res.likesCount;
            if (category === 'notes') {
              setPosts((prev) => {
                const next = prev.map((p) =>
                  p.id === targetId ? { ...p, likes: serverLikes } : p
                );
                postsRef.current = next;
                return next;
              });
            } else if (category === 'recipes') {
              setRecipes((prev) =>
                prev.map((r) => (r.id === targetId ? { ...r, likes: serverLikes } : r))
              );
            } else if (category === 'challenges') {
              setChallenges((prev) => {
                const next = prev.map((ch) =>
                  ch.id === targetId ? { ...ch, likes: serverLikes } : ch
                );
                challengesRef.current = next;
                return next;
              });
            }
          }
        });
      } catch (err) {
        if (gen === sessionGenRef.current) {
          bumpSerialVersion('likes');
          setLikes((prev) => {
            const next = {
              ...prev,
              [category]: exists
                ? prev[category].includes(targetId)
                  ? prev[category]
                  : [targetId, ...prev[category]]
                : prev[category].filter((x) => x !== targetId),
            };
            likesRef.current = next;
            return next;
          });
          if (category === 'mealPlans') {
            setSavedMealPlanRecords((prev) => {
              const next = { ...prev };
              if (prevSavedPlan) next[targetId] = prevSavedPlan;
              else delete next[targetId];
              savedMealPlanRecordsRef.current = next;
              return next;
            });
          }
          if (category === 'notes') {
            setPosts((prev) => {
              const next = prev.map((p) =>
                p.id === targetId ? { ...p, likes: Math.max(0, p.likes - delta) } : p
              );
              postsRef.current = next;
              return next;
            });
          } else if (category === 'recipes') {
            setRecipes((prev) =>
              prev.map((r) =>
                r.id === targetId ? { ...r, likes: Math.max(0, r.likes - delta) } : r
              )
            );
          } else if (category === 'challenges') {
            setChallenges((prev) => {
              const next = prev.map((ch) =>
                ch.id === targetId ? { ...ch, likes: Math.max(0, ch.likes - delta) } : ch
              );
              challengesRef.current = next;
              return next;
            });
          }
          showToast(getApiErrorMessage(err, '点赞同步失败，请稍后重试'), 'warning');
        }
        throw err;
      } finally {
        endSliceMutation(...mutatedSlices);
      }
    },
    [
      beginSliceMutation,
      bumpSerialVersion,
      endSliceMutation,
      enqueueSerial,
      resolvePendingId,
      showToast,
    ]
  );

  const addCheckIn = useCallback(
    async (data: {
      recipeId: string;
      recipeName: string;
      art: FoodArtKind;
      imageUrl?: string;
      note: string;
      moodEmoji?: string;
      moodId?: string;
      moodLabel?: string;
    }): Promise<CheckInRecord> => {
      const gen = sessionGenRef.current;
      const tempId = makeClientId('chk');
      const mood = resolveCheckInMood({
        moodId: data.moodId,
        moodLabel: data.moodLabel,
        moodEmoji: data.moodEmoji,
        fallbackMoodId: selectedMoodId,
      });
      const rec: CheckInRecord = {
        id: tempId,
        recipeId: data.recipeId,
        recipeName: data.recipeName,
        art: data.art,
        imageUrl: data.imageUrl,
        note: data.note,
        moodEmoji: mood.moodEmoji,
        moodId: mood.moodId,
        moodLabel: mood.moodLabel,
        createdAt: new Date().toLocaleDateString('zh-CN'),
      };
      setCheckIns((prev) => [rec, ...prev]);
      let resolveCreate!: (realId: string | null) => void;
      const createPromise = new Promise<string | null>((resolve) => {
        resolveCreate = resolve;
      });
      registerPendingCreate(tempId, createPromise);
      try {
        const res = await apiClient.addCheckIn(rec);
        const resolved = res.checkIn ?? rec;
        resolveCreate(resolved.id);
        if (gen !== sessionGenRef.current) return resolved;
        setCheckIns((prev) => prev.map((c) => (c.id === tempId ? resolved : c)));
        showToast(`做饭打卡成功！已记录「${mood.moodLabel}」好心情`, 'success');
        return resolved;
      } catch (err) {
        resolveCreate(null);
        if (gen === sessionGenRef.current) {
          setCheckIns((prev) => prev.filter((c) => c.id !== tempId));
          showToast(getApiErrorMessage(err, '打卡保存失败，请稍后重试'), 'warning');
        }
        throw err;
      }
    },
    [registerPendingCreate, selectedMoodId, showToast]
  );

  // 内部辅助函数（不对外暴露到 Context）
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
          content: `别怕！新手最容易被「溅油」和「少许盐」劝退，记住小厨 3 条保命口诀：\n1️⃣ 下锅前用厨房纸吸干食材表面水分，油里遇水才会噼啪响；\n2️⃣ 放食材前先把火拧小，贴着锅边轻轻滑入；\n3️⃣ 忘记“少许”这个词！2人份家常炒菜，盐固定放 **1 小勺（约 3g）**、生抽 **1 大勺（约 15ml）**，稳稳好吃不咸！\n下面这两道零风险快手菜最适合先练练手：`,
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

      const gen = sessionGenRef.current;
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
        if (gen !== sessionGenRef.current) return;
        setChatMessages((prev) => {
          const replaced = prev.map((m) =>
            m.id === tempUserMsg.id && res.userMessage ? res.userMessage : m
          );
          return res.assistantMessage ? [...replaced, res.assistantMessage] : replaced;
        });
      } catch (err) {
        if (gen !== sessionGenRef.current) return;
        const offline = buildOfflineAssistantReply(text);
        appendChatMessage({
          role: 'assistant',
          content: `（后端小厨路由暂不可达，已切换为本地离线推荐为你解答）\n\n${offline.content}`,
          recommendedRecipeIds: offline.recommendedRecipeIds,
        });
        showToast(
          err instanceof Error ? err.message : '小厨连接失败，已使用离线兜底回答',
          'warning'
        );
      }
    },
    [appendChatMessage, buildOfflineAssistantReply, showToast]
  );

  const clearChat = useCallback(async () => {
    const gen = sessionGenRef.current;
    try {
      const res = await apiClient.clearAssistantChat();
      if (gen !== sessionGenRef.current) return;
      setChatMessages(
        res.chatMessages && res.chatMessages.length > 0 ? res.chatMessages : INITIAL_CHAT
      );
      showToast('已重置小厨对话记录', 'info');
    } catch (err) {
      if (gen === sessionGenRef.current) {
        showToast(getApiErrorMessage(err, '重置小厨对话记录失败，请稍后重试'), 'warning');
      }
      throw err;
    }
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
    const gen = sessionGenRef.current;
    try {
      const res = await apiClient.resetDb();
      if (gen !== sessionGenRef.current) return;
      sessionGenRef.current += 1;
      serialQueuesRef.current = {};
      serialVersionRef.current = {};
      pendingCreatesRef.current.clear();
      syncSliceEpochRef.current = createSyncCounterMap();
      syncSliceInFlightRef.current = createSyncCounterMap();
      const uid = authUserRef.current?.id?.trim();
      if (uid) {
        try {
          localStorage.removeItem(`${RECENT_CITIES_KEY_PREFIX}:${uid}`);
        } catch {
          // 忽略存储不可用异常
        }
      }
      if (res.state) {
        applyHydratedState(res.state);
      }
      await refreshSqliteStats();
      showToast('当前账号数据已重置为初始种子数据', 'info');
    } catch (err) {
      if (gen === sessionGenRef.current) {
        showToast(getApiErrorMessage(err, '重置账号数据失败，请稍后重试'), 'warning');
      }
      throw err;
    }
  }, [applyHydratedState, refreshSqliteStats, showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      authUser,
      authLoading,
      bootstrapError,
      authNotice,
      clearAuthNotice,
      retryBootstrap,
      login,
      register,
      loginDemo,
      logout,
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
      clearBasket,
      selectedMoodId,
      setSelectedMoodId,
      gestureEnabled,
      setGestureEnabled,
      setGestureMode,
      reportGestureFeedback,
      activeMealPlans,
      savedMealPlanRecords,
      getMealPlan,
      swapSingleMeal,
      regenerateDailyMealPlan,
      challenges,
      addChallenge,
      creatives,
      likedCreativeIds,
      toggleCreativeLike,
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
      togglePostVisibility,
      deletePost,
      syncSharedState,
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
      chatMessages,
      sendAssistantMessage,
      clearChat,
      toasts: EMPTY_TOASTS,
      showToast,
      sqliteStatus,
      recipeVideos,
      getVideosForRecipe,
      exportSqliteDatabase,
      refreshSqliteStats,
      resetSqliteDatabase,
    }),
    [
      authUser,
      authLoading,
      bootstrapError,
      authNotice,
      clearAuthNotice,
      retryBootstrap,
      login,
      register,
      loginDemo,
      logout,
      currentRoute,
      activeTab,
      routeStack.length,
      navigate,
      replaceRoute,
      switchTab,
      goBack,
      isLandscapeMode,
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
      openRecipesByIngredient,
      getRecipeById,
      recordRecipeView,
      getFridgeMatchForRecipe,
      addFridgeItem,
      updateFridgeItem,
      removeFridgeItem,
      toggleBasketItem,
      clearBasket,
      selectedMoodId,
      gestureEnabled,
      setGestureEnabled,
      setGestureMode,
      reportGestureFeedback,
      activeMealPlans,
      savedMealPlanRecords,
      getMealPlan,
      swapSingleMeal,
      regenerateDailyMealPlan,
      challenges,
      addChallenge,
      creatives,
      likedCreativeIds,
      toggleCreativeLike,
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
      togglePostVisibility,
      deletePost,
      syncSharedState,
      notifications,
      unreadNotificationCount,
      markAllNotificationsRead,
      dmThreads,
      unreadDmCount,
      activeDmPeer,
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
      chatMessages,
      sendAssistantMessage,
      clearChat,
      showToast,
      sqliteStatus,
      recipeVideos,
      getVideosForRecipe,
      exportSqliteDatabase,
      refreshSqliteStats,
      resetSqliteDatabase,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp 必须在 AppProvider 内部调用');
  }
  return ctx;
}
