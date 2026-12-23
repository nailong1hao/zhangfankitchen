import type {
  AndroidReleaseInfo,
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
  HydratedAppState,
  Ingredient,
  IngredientCategory,
  OrderItem,
  PostComment,
  RestaurantSpot,
  SeasonalComment,
  SeasonalDish,
  ShowcaseItem,
  SqliteDbStatus,
  SyncSharedState,
  UserProfile,
} from '../types';

const API_BASE_URL =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');

export const AUTH_TOKEN_KEY = 'zhangfan_auth_token';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let unauthorizedCallback: (() => void) | null = null;
let accountBannedCallback: ((reason: string) => void) | null = null;

export function setUnauthorizedHandler(cb: (() => void) | null): void {
  unauthorizedCallback = cb;
}

export function setAccountBannedHandler(cb: ((reason: string) => void) | null): void {
  accountBannedCallback = cb;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // 忽略存储受限异常
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // 忽略存储受限异常
  }
}

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

/**
 * 对外导出的接口地址拼接工具：统一复用 VITE_API_BASE_URL 前缀，
 * 供 TTS 音频、视频流等不走 request() 的直连地址使用（APK / 跨域部署时不会落到本地相对路径）。
 */
export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return buildUrl(normalized);
}

async function parseErrorPayload(res: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = (await res.json()) as { error?: string; message?: string; code?: string };
    return {
      message: data.error || data.message || `请求失败 (${res.status})`,
      code: typeof data.code === 'string' ? data.code : undefined,
    };
  } catch {
    return { message: `请求失败 (${res.status})` };
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = options.skipAuth ? null : getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(buildUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && !options.skipAuth) {
    // 仅当本地 token 仍等于本次发起请求时的 token 时才执行清理与登出回调，
    // 避免旧账号在途慢请求返回 401 时误踢刚登录的新账号。
    if (token && getAuthToken() === token) {
      clearAuthToken();
      unauthorizedCallback?.();
    }
    const { message, code } = await parseErrorPayload(res);
    throw new ApiError(401, message, code);
  }

  if (res.status === 403 && !options.skipAuth) {
    const { message, code } = await parseErrorPayload(res);
    if (code === 'ACCOUNT_BANNED') {
      if (token && getAuthToken() === token) {
        clearAuthToken();
        accountBannedCallback?.(message);
      }
    }
    throw new ApiError(403, message, code);
  }

  if (!res.ok) {
    const { message, code } = await parseErrorPayload(res);
    throw new ApiError(res.status, message, code);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  state: HydratedAppState;
}

export interface AssistantChatResponse {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  provider?: string;
  model?: string;
}

export const apiClient = {
  // 认证相关
  register(payload: { username: string; password: string; nickname?: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  login(payload: { username: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  loginDemo(): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/demo', {
      method: 'POST',
      body: {},
      skipAuth: true,
    });
  },

  getMe(): Promise<{ user: AuthUser }> {
    return request<{ user: AuthUser }>('/api/auth/me');
  },

  // 初始化全量状态
  getBootstrap(): Promise<HydratedAppState> {
    return request<HydratedAppState>('/api/bootstrap');
  },

  // 轻量同步共享状态（不重置导航与本地表单）
  getSyncState(): Promise<SyncSharedState> {
    return request<SyncSharedState>('/api/sync');
  },

  // 个人资料与社交
  patchProfile(
    patch: Partial<UserProfile>
  ): Promise<{ profile?: UserProfile; themeId?: string; uiStyleId?: string }> {
    return request<{ profile?: UserProfile; themeId?: string; uiStyleId?: string }>('/api/profile', {
      method: 'PATCH',
      body: patch,
    });
  },

  toggleFriend(friendId: string): Promise<{ profile?: UserProfile }> {
    return request<{ profile?: UserProfile }>('/api/profile/friends/toggle', {
      method: 'POST',
      body: { friendId },
    });
  },

  addFriend(keyword: string): Promise<{ profile?: UserProfile }> {
    return request<{ profile?: UserProfile }>('/api/profile/friends/add', {
      method: 'POST',
      body: { keyword },
    });
  },

  addShowcaseItem(payload: Omit<ShowcaseItem, 'id'> & { id?: string }): Promise<{ item?: ShowcaseItem; profile?: UserProfile }> {
    return request<{ item?: ShowcaseItem; profile?: UserProfile }>('/api/profile/showcase', {
      method: 'POST',
      body: payload,
    });
  },

  // 食材与冰箱
  addCustomIngredient(payload: {
    id?: string;
    name: string;
    category: IngredientCategory;
    emoji: string;
    defaultShelfDays: number;
    unit: string;
    nutritionHint: string;
    relatedRecipeIds: string[];
  }): Promise<{ ingredient?: Ingredient }> {
    return request<{ ingredient?: Ingredient }>('/api/ingredients/custom', {
      method: 'POST',
      body: payload,
    });
  },

  addFridgeItem(payload: Omit<FridgeItem, 'id' | 'addedAt'> & { id?: string; addedAt?: string }): Promise<{ item?: FridgeItem }> {
    return request<{ item?: FridgeItem }>('/api/fridge', {
      method: 'POST',
      body: payload,
    });
  },

  updateFridgeItem(id: string, patch: FridgeItemPatch): Promise<{ item?: FridgeItem }> {
    return request<{ item?: FridgeItem }>(`/api/fridge/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    });
  },

  deleteFridgeItem(id: string): Promise<{ ok?: boolean }> {
    return request<{ ok?: boolean }>(`/api/fridge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  putBasket(names: string[]): Promise<{ basketNames?: string[] }> {
    return request<{ basketNames?: string[] }>('/api/basket', {
      method: 'PUT',
      body: { names },
    });
  },

  putRecentRecipes(ids: string[]): Promise<{ recentRecipeIds?: string[] }> {
    return request<{ recentRecipeIds?: string[] }>('/api/recent-recipes', {
      method: 'PUT',
      body: { ids },
    });
  },

  // 健身食谱计划与打卡
  putMealPlans(payload: {
    activeMealPlans: Record<FitnessGoalType, DailyMealPlan>;
    savedMealPlanRecords: Record<string, DailyMealPlan>;
  }): Promise<{
    activeMealPlans?: Record<FitnessGoalType, DailyMealPlan>;
    savedMealPlanRecords?: Record<string, DailyMealPlan>;
    ok?: boolean;
  }> {
    return request<{
      activeMealPlans?: Record<FitnessGoalType, DailyMealPlan>;
      savedMealPlanRecords?: Record<string, DailyMealPlan>;
      ok?: boolean;
    }>('/api/meal-plans', {
      method: 'PUT',
      body: payload,
    });
  },

  addCheckIn(payload: CheckInRecord): Promise<{ checkIn?: CheckInRecord }> {
    return request<{ checkIn?: CheckInRecord }>('/api/check-ins', {
      method: 'POST',
      body: payload,
    });
  },

  // 收藏与点赞
  toggleFavoriteOrLike(payload: {
    kind: 'favorite' | 'like';
    category: FavoriteCategory | 'seasonal';
    targetId: string;
    extraPlan?: DailyMealPlan;
  }): Promise<{
    active?: boolean;
    kind?: 'favorite' | 'like';
    category?: FavoriteCategory | 'seasonal';
    targetId?: string;
    favorites?: FavoriteBucket;
    likes?: FavoriteBucket;
    likesCount?: number;
    likedSeasonalIds?: string[];
  }> {
    return request<{
      active?: boolean;
      kind?: 'favorite' | 'like';
      category?: FavoriteCategory | 'seasonal';
      targetId?: string;
      favorites?: FavoriteBucket;
      likes?: FavoriteBucket;
      likesCount?: number;
      likedSeasonalIds?: string[];
    }>('/api/favorites/toggle', {
      method: 'POST',
      body: payload,
    });
  },

  // 挑战 / 创意 / 时令 / 店铺
  addChallenge(payload: Challenge): Promise<{ challenge?: Challenge }> {
    return request<{ challenge?: Challenge }>('/api/challenges', {
      method: 'POST',
      body: payload,
    });
  },

  addCreative(
    payload: Omit<CreativeItem, 'ingredients' | 'steps'> & {
      ingredients: string[] | string;
      steps: string[] | string;
    }
  ): Promise<{ creative?: CreativeItem }> {
    return request<{ creative?: CreativeItem }>('/api/creatives', {
      method: 'POST',
      body: payload,
    });
  },

  unlockCreative(id: string): Promise<{ creative?: CreativeItem }> {
    return request<{ creative?: CreativeItem }>(`/api/creatives/${encodeURIComponent(id)}/unlock`, {
      method: 'POST',
      body: {},
    });
  },

  toggleCreativeLike(
    id: string
  ): Promise<{ liked: boolean; likes: number; likedCreativeIds: string[] }> {
    return request<{ liked: boolean; likes: number; likedCreativeIds: string[] }>(
      `/api/creatives/${encodeURIComponent(id)}/like`,
      { method: 'POST', body: {} }
    );
  },

  addSeasonalDish(payload: SeasonalDish): Promise<{ dish?: SeasonalDish }> {
    return request<{ dish?: SeasonalDish }>('/api/seasonal-dishes', {
      method: 'POST',
      body: payload,
    });
  },

  addSeasonalDishComment(dishId: string, content: string): Promise<{ comment?: SeasonalComment }> {
    return request<{ comment?: SeasonalComment }>(`/api/seasonal-dishes/${encodeURIComponent(dishId)}/comments`, {
      method: 'POST',
      body: { content },
    });
  },

  addRestaurant(payload: RestaurantSpot): Promise<{ restaurant?: RestaurantSpot }> {
    return request<{ restaurant?: RestaurantSpot }>('/api/restaurants', {
      method: 'POST',
      body: payload,
    });
  },

  // 社区 / 通知 / 市集 / 草稿
  addPost(payload: {
    id?: string;
    title: string;
    content: string;
    tags: string[];
    art: FoodArtKind;
    imageUrl?: string;
    recipeId?: string;
    challengeId?: string;
    isPrivate?: boolean;
  }): Promise<{
    post?: CommunityPost;
    moderation?: {
      status?: string;
      decision?: string;
      source?: string;
      reason?: string;
      aiScore?: number;
      aiRiskLevel?: string;
      aiModel?: string;
    };
  }> {
    return request<{
      post?: CommunityPost;
      moderation?: {
        status?: string;
        decision?: string;
        source?: string;
        reason?: string;
        aiScore?: number;
        aiRiskLevel?: string;
        aiModel?: string;
      };
    }>('/api/posts', {
      method: 'POST',
      body: payload,
    });
  },

  addPostComment(
    postId: string,
    content: string
  ): Promise<{
    comment?: PostComment;
    post?: CommunityPost;
    moderation?: {
      status?: string;
      decision?: string;
      source?: string;
      reason?: string;
      aiScore?: number;
      aiRiskLevel?: string;
      aiModel?: string;
    };
  }> {
    return request<{
      comment?: PostComment;
      post?: CommunityPost;
      moderation?: {
        status?: string;
        decision?: string;
        source?: string;
        reason?: string;
        aiScore?: number;
        aiRiskLevel?: string;
        aiModel?: string;
      };
    }>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      body: { content },
    });
  },

  updatePostVisibility(
    postId: string,
    isPrivate: boolean
  ): Promise<{ post?: CommunityPost }> {
    return request<{ post?: CommunityPost }>(
      `/api/posts/${encodeURIComponent(postId)}/visibility`,
      { method: 'PATCH', body: { isPrivate } }
    );
  },

  deletePost(postId: string): Promise<{ ok?: boolean }> {
    return request<{ ok?: boolean }>(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
  },

  markAllNotificationsRead(): Promise<{ ok?: boolean }> {
    return request<{ ok?: boolean }>('/api/notifications/read-all', {
      method: 'POST',
      body: {},
    });
  },

  // 私信 (Direct Messages)
  getDirectMessages(): Promise<{
    threads: DirectMessageThread[];
    messages: DirectMessage[];
    totalUnread: number;
  }> {
    return request<{
      threads: DirectMessageThread[];
      messages: DirectMessage[];
      totalUnread: number;
    }>('/api/app/messages');
  },

  sendDirectMessage(payload: {
    peerName: string;
    content: string;
    peerAvatar?: string;
    peerColor?: string;
    autoReply?: boolean;
  }): Promise<{
    message?: DirectMessage;
    reply?: DirectMessage;
    thread?: DirectMessageThread;
    threads?: DirectMessageThread[];
    totalUnread?: number;
  }> {
    return request<{
      message?: DirectMessage;
      reply?: DirectMessage;
      thread?: DirectMessageThread;
      threads?: DirectMessageThread[];
      totalUnread?: number;
    }>('/api/app/messages', {
      method: 'POST',
      body: payload,
    });
  },

  markDirectMessageRead(peerName: string): Promise<{
    ok?: boolean;
    peerName?: string;
    threads?: DirectMessageThread[];
    totalUnread?: number;
  }> {
    return request<{
      ok?: boolean;
      peerName?: string;
      threads?: DirectMessageThread[];
      totalUnread?: number;
    }>('/api/app/messages/read', {
      method: 'POST',
      body: { peerName },
    });
  },

  putCart(cart: CartItem[]): Promise<{ cart?: CartItem[] }> {
    return request<{ cart?: CartItem[] }>('/api/cart', {
      method: 'PUT',
      body: { cart },
    });
  },

  checkoutOrder(cart?: CartItem[]): Promise<{ order?: OrderItem }> {
    return request<{ order?: OrderItem }>('/api/orders/checkout', {
      method: 'POST',
      body: cart ? { cart } : {},
    });
  },

  saveDraft(payload: DraftItem): Promise<{ draft?: DraftItem }> {
    return request<{ draft?: DraftItem }>('/api/drafts', {
      method: 'POST',
      body: payload,
    });
  },

  deleteDraft(id: string): Promise<{ ok?: boolean }> {
    return request<{ ok?: boolean }>(`/api/drafts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // 小厨 AI 助手
  assistantChat(payload: {
    message: string;
    imageLabel?: string;
  }): Promise<AssistantChatResponse> {
    return request<AssistantChatResponse>('/api/assistant/chat', {
      method: 'POST',
      body: payload,
    });
  },

  clearAssistantChat(): Promise<{ chatMessages?: ChatMessage[] }> {
    return request<{ chatMessages?: ChatMessage[] }>('/api/assistant/chat', {
      method: 'DELETE',
    });
  },

  // 原生 Android APK 自动更新查询
  getAndroidRelease(): Promise<AndroidReleaseInfo> {
    return request<AndroidReleaseInfo>('/api/app/android-release', {
      skipAuth: true,
    });
  },

  // 系统数据库状态与导出重置
  getDbStats(): Promise<SqliteDbStatus> {
    return request<SqliteDbStatus>('/api/system/db-stats');
  },

  async exportDbBlob(): Promise<Blob> {
    const token = getAuthToken();
    const res = await fetch(buildUrl('/api/system/db-export'), {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (res.status === 401) {
      if (token && getAuthToken() === token) {
        clearAuthToken();
        unauthorizedCallback?.();
      }
      const { message, code } = await parseErrorPayload(res);
      throw new ApiError(401, message, code);
    }
    if (res.status === 403) {
      const { message, code } = await parseErrorPayload(res);
      if (code === 'ACCOUNT_BANNED' && token && getAuthToken() === token) {
        clearAuthToken();
        accountBannedCallback?.(message);
      }
      throw new ApiError(403, message, code);
    }
    if (!res.ok) {
      const { message, code } = await parseErrorPayload(res);
      throw new ApiError(res.status, message, code);
    }
    return res.blob();
  },

  resetDb(): Promise<{ state: HydratedAppState }> {
    return request<{ state: HydratedAppState }>('/api/system/db-reset', {
      method: 'POST',
      body: {},
    });
  },
};
