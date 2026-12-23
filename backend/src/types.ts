export type ThemeId = 'chef-sage';

export type UiStyleId = 'chef';

export type CookingPersona =
  | 'novice'
  | 'mom'
  | 'homecook'
  | 'fitness'
  | 'occasional';

export type SpiceLevel = '不辣' | '微辣' | '中辣' | '特辣' | '爆辣';
export type SaltLevel = '清淡' | '适中' | '浓郁';
export type DietGoal = '正常均衡' | '减脂轻食' | '增肌高蛋白' | '重口解馋';

export interface FriendItem {
  id: string;
  nickname: string;
  avatar: string;
  personaLabel: string;
  bio: string;
  isAdded: boolean;
}

export type FoodArtKind =
  | 'tomato-egg'
  | 'fried-tomato-egg'
  | 'steamed-fish'
  | 'chicken-grain-bowl'
  | 'oat-egg-plate'
  | 'chestnut-chicken'
  | 'fermented-rice-balls'
  | 'tomato-beef-soup'
  | 'baby-steamed-egg'
  | 'garlic-broccoli'
  | 'hot-sour-potato'
  | 'mango-pomelo-sago'
  | 'osmanthus-latte'
  | 'caramel-pudding'
  | 'pumpkin-soup'
  | 'avocado-toast'
  | 'shrimp-salad'
  | 'warm-noodle';

export interface ShowcaseItem {
  id: string;
  title: string;
  type: '食材' | '创新食谱';
  price: number;
  description: string;
  art: FoodArtKind;
}

export interface PrivacyNotifyPrefs {
  dmAlerts: boolean;
  expiryAlerts: boolean;
  publicNewPosts: boolean;
  allowDmFromAll: boolean;
}

export interface UserProfile {
  onboarded: boolean;
  id: string;
  nickname: string;
  avatarEmoji: string;
  bio: string;
  persona: CookingPersona;
  spiceLevel: SpiceLevel;
  saltLevel: SaltLevel;
  dietGoal: DietGoal;
  dislikes: string[];
  defaultServings: number;
  city: string;
  followingCount: number;
  followersCount: number;
  friendsCount: number;
  friends: FriendItem[];
  showcaseItems: ShowcaseItem[];
  privacyPrefs?: PrivacyNotifyPrefs;
  themeId?: ThemeId;
  uiStyleId?: UiStyleId;
}

export type CookMethod = '炒锅' | '汤锅' | '烤箱' | '免开火';
export type Difficulty = '简单' | '中等' | '进阶';
export type AudienceTag = '新手小白' | '健身减脂' | '宝宝辅食' | '全家共享';
export type FlavorTag = '清淡' | '家常' | '香辣' | '酸甜';
export type MoodType = 'happy' | 'sad' | 'anxious' | 'tired' | 'calm';

export interface RecipeIngredient {
  name: string;
  baseAmount: number;
  unit: string;
  friendlyUnit: string;
  friendlyPerBase: number;
  isSeasoning?: boolean;
  note?: string;
  spoonCount?: number;
  spoonType?: 'tsp' | 'tbsp';
  gramHint?: string;
}

export interface RecipeStep {
  stepNumber: number;
  title: string;
  detail: string;
  brief: string;
  durationSec?: number;
  warning?: string;
  tip?: string;
}

export interface Recipe {
  id: string;
  name: string;
  subtitle: string;
  art: FoodArtKind;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  cookTime: number;
  difficulty: Difficulty;
  cookMethod: CookMethod;
  audience: AudienceTag[];
  flavors: FlavorTag[];
  spiceLevel: SpiceLevel;
  moods: MoodType[];
  baseServings: number;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  likes: number;
  cookedCount: number;
  isSeasonal?: boolean;
  city?: string;
  chefTip: string;
}

export type IngredientCategory = '鲜蔬' | '水果' | '肉蛋' | '水产' | '主食' | '调料';

export interface Ingredient {
  id: string;
  name: string;
  category: IngredientCategory;
  emoji: string;
  defaultShelfDays: number;
  unit: string;
  nutritionHint: string;
  relatedRecipeIds: string[];
  isCustom?: boolean;
}

export interface FridgeItem {
  id: string;
  ingredientId?: string;
  name: string;
  category: IngredientCategory;
  emoji: string;
  quantity?: string;
  remainingDays: number;
  inputType: 'fresh' | 'seasoning';
  productionDate?: string;
  shelfLifeDays?: number;
  addedAt: string;
}

export interface MoodTagItem {
  id: string;
  label: string;
  hint: string;
  keywords: string[];
  moodKey?: MoodType;
  isCustom?: boolean;
}

export type HomeFilterGroup = 'audience' | 'scene' | 'flavor' | 'custom';
export type HomeFilterRouteTarget = 'fitness-plan' | 'creative' | 'seasonal';

export interface HomeFilterTag {
  id: string;
  label: string;
  group: HomeFilterGroup;
  keywords: string[];
  routeTarget?: HomeFilterRouteTarget;
  isCustom?: boolean;
}

export type FitnessGoalType = 'fat-loss' | 'muscle-gain' | 'maintain';
export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export interface MealOption {
  id: string;
  slot: MealSlot;
  name: string;
  description: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  tags: string[];
  art: FoodArtKind;
  recipeId: string;
}

export interface DailyMealPlan {
  id: string;
  goal: FitnessGoalType;
  title: string;
  meals: Record<MealSlot, MealOption>;
  totalCalories: number;
  createdAt: string;
}

export type ChallengeStatus = 'active' | 'offline';

export interface Challenge {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  rules: string;
  isOfficial: boolean;
  author: string;
  participants: number;
  likes: number;
  prizes: string[];
  joined: boolean;
  art: FoodArtKind;
  tag: string;
  endDate: string;
  status?: ChallengeStatus;
  pushedAt?: string;
  pushCount?: number;
}

export type CreativeCategory = 'drink' | 'dessert' | 'dish';

export interface CreativeItem {
  id: string;
  category: CreativeCategory;
  subCategory?: string;
  title: string;
  author: string;
  authorAvatar: string;
  summary: string;
  ingredients: string[];
  steps: string[];
  art: FoodArtKind;
  isPaid: boolean;
  price?: number;
  unlocked?: boolean;
  likes: number;
  learners: number;
  tags: string[];
  recipeId?: string;
  coverUrl?: string;
  videoUrl?: string;
}

export type SeasonType = '春' | '夏' | '秋' | '冬';

export interface SeasonalComment {
  id: string;
  author: string;
  avatar: string;
  content: string;
  createdAt: string;
}

export interface SeasonalDish {
  id: string;
  city: string;
  season: string;
  seasonKey?: SeasonType;
  name: string;
  description: string;
  isOfficial: boolean;
  author?: string;
  art: FoodArtKind;
  imageUrl?: string;
  recipeId?: string;
  tags: string[];
  likes: number;
  comments?: SeasonalComment[];
}

export interface RestaurantSpot {
  id: string;
  dishId: string;
  name: string;
  distance: string;
  rating: number;
  pricePerPerson: number;
  address: string;
  highlight: string;
  recommendedBy?: string;
}

export type ModerationStatus = 'approved' | 'pending' | 'rejected';

export type ModerationSource = 'ai' | 'admin' | 'seed' | 'fallback';

export type ModerationRiskLevel = 'low' | 'medium' | 'high';

export interface PostComment {
  id: string;
  author: string;
  authorId?: string;
  avatar: string;
  content: string;
  createdAt: string;
  moderationStatus?: ModerationStatus;
  moderationReason?: string;
  moderationSource?: ModerationSource;
  aiScore?: number;
  aiRiskLevel?: ModerationRiskLevel;
  aiModel?: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface CommunityPost {
  id: string;
  author: string;
  authorId: string;
  authorAvatar: string;
  isFollowed?: boolean;
  city: string;
  title: string;
  content: string;
  art: FoodArtKind;
  imageUrl?: string;
  tags: string[];
  recipeId?: string;
  challengeId?: string;
  likes: number;
  comments: PostComment[];
  createdAt: string;
  encouragementBadge?: string;
  isMine?: boolean;
  moderationStatus?: ModerationStatus;
  moderationReason?: string;
  moderationSource?: ModerationSource;
  aiScore?: number;
  aiRiskLevel?: ModerationRiskLevel;
  aiLabels?: string[];
  aiModel?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  isPinned?: boolean;
  isPrivate?: boolean;
}

export interface NotificationItem {
  id: string;
  fromUser: string;
  avatar: string;
  action: string;
  targetTitle: string;
  time: string;
  read: boolean;
}

export interface MarketItem {
  id: string;
  name: string;
  seller: string;
  category: '特色食材' | '手工酱料' | '创新食谱';
  price: number;
  originalPrice?: number;
  sales: number;
  description: string;
  art: FoodArtKind;
  badge?: string;
}

export interface CartItem {
  item: MarketItem;
  quantity: number;
}

export interface OrderItem {
  id: string;
  items: CartItem[];
  total: number;
  status: '已下单' | '备货中' | '已完成';
  createdAt: string;
}

export interface DraftItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  art: FoodArtKind;
  imageUrl?: string;
  challengeId?: string;
  savedAt: string;
}

export type FavoriteCategory = 'notes' | 'recipes' | 'challenges' | 'mealPlans';

export interface FavoriteBucket {
  notes: string[];
  recipes: string[];
  challenges: string[];
  mealPlans: string[];
}

export interface DirectMessage {
  id: string;
  peerName: string;
  peerAvatar?: string;
  sender: 'me' | 'peer';
  content: string;
  createdAt: string;
  read: boolean;
}

export interface DirectMessageThread {
  peerName: string;
  peerAvatar: string;
  peerColor: string;
  lastMessage: string;
  lastTime: string;
  unreadCount: number;
  messages: DirectMessage[];
}

export interface CheckInRecord {
  id: string;
  recipeId: string;
  recipeName: string;
  art: FoodArtKind;
  imageUrl?: string;
  note: string;
  moodEmoji: string;
  moodId?: string;
  moodLabel?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  recommendedRecipeIds?: string[];
  imageLabel?: string;
}

export type RecipeVideoKind = 'mp4' | 'bilibili';

export interface RecipeVideoItem {
  id: string;
  recipeId: string;
  title: string;
  kind: RecipeVideoKind;
  url: string;
  bvid?: string;
  sourceRepo: string;
  author: string;
  durationLabel: string;
  tags: string[];
}

export interface HydratedAppState {
  themeId?: ThemeId;
  uiStyleId?: UiStyleId;
  profile: UserProfile;
  customIngredients: Ingredient[];
  ingredients: Ingredient[];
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
  likedSeasonalIds: string[];
  likedCreativeIds: string[];
  restaurants: RestaurantSpot[];
  posts: CommunityPost[];
  notifications: NotificationItem[];
  dmThreads?: DirectMessageThread[];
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

export interface SyncSharedState {
  challenges: Challenge[];
  creatives: CreativeItem[];
  seasonalDishes: SeasonalDish[];
  likedSeasonalIds: string[];
  likedCreativeIds: string[];
  restaurants: RestaurantSpot[];
  posts: CommunityPost[];
  notifications: NotificationItem[];
  dmThreads: DirectMessageThread[];
  drafts: DraftItem[];
  favorites: FavoriteBucket;
  likes: FavoriteBucket;
}

export interface AuthUser {
  id: string;
  username: string;
}

export interface AdminUser {
  username: string;
}

export interface AdminAuditLog {
  id: string;
  adminUsername: string;
  action: string;
  targetType: string;
  targetId?: string;
  targetTitle?: string;
  detail: string;
  createdAt: string;
}

export interface SiteAnnouncement {
  id: string;
  title: string;
  content: string;
  kind: 'announcement' | 'challenge_push';
  challengeId?: string;
  recipientCount: number;
  adminUsername: string;
  createdAt: string;
}
