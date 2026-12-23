export type ModerationStatus = 'approved' | 'pending' | 'rejected';
export type ModerationSource = 'ai' | 'admin' | 'seed' | 'fallback';
export type ModerationRiskLevel = 'low' | 'medium' | 'high';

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

export interface OverviewResponse {
  stats: {
    totalUsers: number;
    bannedUsers: number;
    totalPosts: number;
    approvedPosts: number;
    pendingPosts: number;
    rejectedPosts: number;
    aiModeratedPosts: number;
    totalComments: number;
    pendingComments: number;
    rejectedComments: number;
    totalChallenges: number;
    activeChallenges: number;
    officialChallenges: number;
    totalChallengeParticipants: number;
    totalCreatives: number;
    totalSeasonalDishes: number;
    totalRecipes: number;
    totalAnnouncements: number;
  };
  system: {
    engine: string;
    dbSizeBytes: number;
    lastSyncedAt: string;
    aiConfigured: boolean;
    aiModerationModel: string;
    nodeVersion: string;
    uptimeSec: number;
  };
  recentAuditLogs: AdminAuditLog[];
}

export interface AdminComment {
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

export interface AdminPost {
  id: string;
  author: string;
  authorId: string;
  authorAvatar: string;
  city: string;
  title: string;
  content: string;
  art: string;
  imageUrl?: string;
  tags: string[];
  recipeId?: string;
  challengeId?: string;
  likes: number;
  comments: AdminComment[];
  createdAt: string;
  encouragementBadge?: string;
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

export interface ModerationSummary {
  status: ModerationStatus;
  riskLevel: ModerationRiskLevel;
  score: number;
  categories: string[];
  reason: string;
  source: ModerationSource;
  model: string;
}

export interface AdminChallenge {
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
  joined?: boolean;
  art: string;
  tag: string;
  endDate: string;
  status?: 'active' | 'offline';
  pushedAt?: string;
  pushCount?: number;
  postCount?: number;
}

export interface AdminMember {
  id: string;
  username: string;
  nickname: string;
  avatarEmoji: string;
  city: string;
  persona: string;
  dietGoal: string;
  onboarded: boolean;
  isBanned: boolean;
  banReason: string;
  postCount: number;
  checkinCount: number;
  fridgeCount: number;
  createdAt: string;
  isDemo: boolean;
}

export interface AdminCreative {
  id: string;
  category: string;
  subCategory?: string;
  title: string;
  author: string;
  authorAvatar: string;
  summary: string;
  art: string;
  isPaid: boolean;
  price?: number;
  likes: number;
  learners: number;
  tags: string[];
  coverUrl?: string;
  videoUrl?: string;
}

export interface AdminSeasonalDish {
  id: string;
  city: string;
  season: string;
  seasonKey?: string;
  name: string;
  description: string;
  isOfficial: boolean;
  author?: string;
  art: string;
  imageUrl?: string;
  tags: string[];
  likes: number;
  commentCount: number;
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
