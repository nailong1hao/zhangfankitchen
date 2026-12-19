import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarDays,
  ChevronRight,
  Edit3,
  Flame,
  Globe,
  Heart,
  Lock,
  Mail,
  MapPin,
  Menu,
  Plus,
  Store,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PERSONA_OPTIONS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { MoodBadge, normalizeMoodId } from '../components/common/MoodFaceIcon';
import { MeDrawer, type DrawerSubPanel } from '../components/social/MeDrawer';
import { SettingsModal } from '../components/social/SettingsModal';
import { PublishPostModal } from '../components/social/PublishPostModal';
import { CheckInModal } from '../components/social/CheckInModal';
import { MarketModal } from '../components/social/MarketModal';
import { PostDetailModal } from '../components/social/PostDetailModal';
import type {
  Challenge,
  CheckInRecord,
  CommunityPost,
  DailyMealPlan,
  DraftItem,
  FavoriteCategory,
  FoodArtKind,
  Recipe,
} from '../types';

type MeMainTab = 'works' | 'favorites' | 'likes' | 'checkins';

const SUB_CATEGORIES: Array<{ id: FavoriteCategory; label: string }> = [
  { id: 'notes', label: '笔记' },
  { id: 'recipes', label: '食谱' },
  { id: 'challenges', label: '挑战' },
  { id: 'mealPlans', label: '一日食谱' },
];

const AVATAR_EMOJIS = ['🧑‍🍳', '👩‍🍳', '🐣', '🦊', '🐱', '🌸', '🥑', '🍜'];
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const PRIVATE_POSTS_KEY_PREFIX = 'zhangfan_private_post_ids_v1';

function getPrivatePostsStorageKey(userId?: string | null): string | null {
  const clean = userId?.trim();
  return clean ? `${PRIVATE_POSTS_KEY_PREFIX}:${clean}` : null;
}

function readPrivatePostIds(userId?: string | null): string[] {
  const key = getPrivatePostsStorageKey(userId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writePrivatePostIds(userId: string | null | undefined, ids: string[]): void {
  const key = getPrivatePostsStorageKey(userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function parseCheckInLocalDate(createdAt: string, now: Date): Date | null {
  const raw = createdAt.trim();
  if (!raw) return null;

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (/刚刚|分钟前|小时前|今天/.test(raw)) {
    return todayMidnight;
  }
  if (/昨天/.test(raw)) {
    return new Date(todayMidnight.getFullYear(), todayMidnight.getMonth(), todayMidnight.getDate() - 1);
  }
  if (/前天/.test(raw)) {
    return new Date(todayMidnight.getFullYear(), todayMidnight.getMonth(), todayMidnight.getDate() - 2);
  }
  const daysAgoMatch = raw.match(/(\d+)\s*天前/);
  if (daysAgoMatch) {
    const daysAgo = Number(daysAgoMatch[1]);
    if (Number.isFinite(daysAgo) && daysAgo >= 0) {
      return new Date(
        todayMidnight.getFullYear(),
        todayMidnight.getMonth(),
        todayMidnight.getDate() - daysAgo
      );
    }
  }

  const fullDateMatch = raw.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (fullDateMatch) {
    const y = Number(fullDateMatch[1]);
    const m = Number(fullDateMatch[2]);
    const d = Number(fullDateMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return new Date(y, m - 1, d);
    }
  }

  const mdMatch = raw.match(/(?:^|\D)(\d{1,2})[-/.月](\d{1,2})(?:日|$|\D)/);
  if (mdMatch) {
    const m = Number(mdMatch[1]);
    const d = Number(mdMatch[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return new Date(now.getFullYear(), m - 1, d);
    }
  }

  const parsedMs = Date.parse(raw);
  if (!Number.isNaN(parsedMs)) {
    const dt = new Date(parsedMs);
    return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  }
  return null;
}

export const MePage: React.FC = () => {
  const {
    authUser,
    profile,
    updateProfile,
    addShowcaseItem,
    posts,
    deletePost,
    recipes,
    challenges,
    activeMealPlans,
    savedMealPlanRecords,
    favorites,
    likes,
    checkIns,
    selectedMoodId,
    unreadDmCount,
    cart,
    navigate,
    showToast,
  } = useApp();

  const [mainTab, setMainTab] = useState<MeMainTab>('works');
  const [subCat, setSubCat] = useState<FavoriteCategory>('recipes');
  const [privatePostIds, setPrivatePostIds] = useState<string[]>(() =>
    readPrivatePostIds(authUser?.id)
  );
  const [pendingDeletePostId, setPendingDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [addingShowcase, setAddingShowcase] = useState(false);

  useEffect(() => {
    setPrivatePostIds(readPrivatePostIds(authUser?.id));
    setPendingDeletePostId(null);
  }, [authUser?.id]);

  // 侧边栏与弹窗状态
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSubPanel, setDrawerSubPanel] = useState<DrawerSubPanel>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMode, setSettingsMode] = useState<'personalization' | 'system'>('personalization');
  const [publishOpen, setPublishOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<DraftItem | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [quickCheckInOpen, setQuickCheckInOpen] = useState(false);

  // 编辑资料 / 橱窗状态
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editNickname, setEditNickname] = useState(profile.nickname);
  const [editBio, setEditBio] = useState(profile.bio);
  const [editAvatar, setEditAvatar] = useState(profile.avatarEmoji);
  const [editCity, setEditCity] = useState(profile.city);

  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [scTitle, setScTitle] = useState('');
  const [scType, setScType] = useState<'食材' | '创新食谱'>('创新食谱');
  const [scPrice, setScPrice] = useState('9.9');
  const [scDesc, setScDesc] = useState('');
  const [scArt, setScArt] = useState<FoodArtKind>('tomato-egg');

  const personaMeta = useMemo(
    () => PERSONA_OPTIONS.find((p) => p.id === profile.persona) ?? PERSONA_OPTIONS[0],
    [profile.persona]
  );

  const myWorks = useMemo(() => posts.filter((p) => p.isMine), [posts]);
  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);

  // 本周打卡日历条：周一到周日 7 天完整展示，按真实打卡日期映射
  const weekCalendarDays = useMemo(() => {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const jsDay = todayMidnight.getDay(); // 0=周日, 1=周一 ... 6=周六
    const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
    const weekMonday = new Date(
      todayMidnight.getFullYear(),
      todayMidnight.getMonth(),
      todayMidnight.getDate() + mondayOffset
    );
    const todaySlotIdx = jsDay === 0 ? 6 : jsDay - 1;
    const fallbackMood = normalizeMoodId(selectedMoodId);

    const dayRecordMap = new Map<number, CheckInRecord>();
    for (const rec of checkIns) {
      const recDate = parseCheckInLocalDate(rec.createdAt, now);
      if (!recDate) continue;
      const diffDays = Math.round((recDate.getTime() - weekMonday.getTime()) / 86400000);
      if (diffDays >= 0 && diffDays <= 6 && !dayRecordMap.has(diffDays)) {
        dayRecordMap.set(diffDays, rec);
      }
    }

    return WEEK_LABELS.map((label, idx) => {
      const matchedRecord = dayRecordMap.get(idx);
      const isToday = idx === todaySlotIdx;
      if (!matchedRecord) {
        return { label, checked: false as const, isToday, mood: fallbackMood };
      }
      const mood = normalizeMoodId(
        matchedRecord.moodId || matchedRecord.moodLabel || matchedRecord.moodEmoji || 'happy'
      );
      return { label, checked: true as const, isToday, mood };
    });
  }, [checkIns, selectedMoodId]);

  const togglePostVisibility = (postId: string) => {
    const exists = privatePostIds.includes(postId);
    const next = exists
      ? privatePostIds.filter((id) => id !== postId)
      : [...privatePostIds, postId];
    setPrivatePostIds(next);
    writePrivatePostIds(authUser?.id, next);
    showToast(exists ? '作品已恢复为公开可见' : '作品已设为仅自己可见', 'info');
  };

  const handleConfirmDeletePost = async (postId: string) => {
    if (deletingPostId) return;
    setDeletingPostId(postId);
    try {
      await deletePost(postId);
      if (privatePostIds.includes(postId)) {
        const next = privatePostIds.filter((id) => id !== postId);
        setPrivatePostIds(next);
        writePrivatePostIds(authUser?.id, next);
      }
      if (selectedPostId === postId) {
        setSelectedPostId(null);
      }
      setPendingDeletePostId(null);
    } catch {
      // AppContext 已提示错误并回滚状态
    } finally {
      setDeletingPostId(null);
    }
  };

  // 先按有效实体解析收藏与点赞，确保角标计数、空态与渲染列表完全一致
  const resolvedFavorites = useMemo(() => {
    const uniqueNotes = Array.from(new Set(favorites.notes));
    const uniqueRecipes = Array.from(new Set(favorites.recipes));
    const uniqueChallenges = Array.from(new Set(favorites.challenges));
    const uniquePlans = Array.from(new Set(favorites.mealPlans));
    return {
      notes: uniqueNotes
        .map((id) => posts.find((p) => p.id === id))
        .filter((p): p is CommunityPost => Boolean(p)),
      recipes: uniqueRecipes
        .map((id) => recipes.find((r) => r.id === id))
        .filter((r): r is Recipe => Boolean(r)),
      challenges: uniqueChallenges
        .map((id) => challenges.find((c) => c.id === id))
        .filter((c): c is Challenge => Boolean(c)),
      mealPlans: uniquePlans
        .map((id) => savedMealPlanRecords[id] ?? Object.values(activeMealPlans).find((p) => p.id === id))
        .filter((p): p is DailyMealPlan => Boolean(p)),
    };
  }, [activeMealPlans, challenges, favorites, posts, recipes, savedMealPlanRecords]);

  const resolvedLikes = useMemo(() => {
    const uniqueNotes = Array.from(new Set(likes.notes));
    const uniqueRecipes = Array.from(new Set(likes.recipes));
    const uniqueChallenges = Array.from(new Set(likes.challenges));
    const uniquePlans = Array.from(new Set(likes.mealPlans));
    return {
      notes: uniqueNotes
        .map((id) => posts.find((p) => p.id === id))
        .filter((p): p is CommunityPost => Boolean(p)),
      recipes: uniqueRecipes
        .map((id) => recipes.find((r) => r.id === id))
        .filter((r): r is Recipe => Boolean(r)),
      challenges: uniqueChallenges
        .map((id) => challenges.find((c) => c.id === id))
        .filter((c): c is Challenge => Boolean(c)),
      mealPlans: uniquePlans
        .map((id) => savedMealPlanRecords[id] ?? Object.values(activeMealPlans).find((p) => p.id === id))
        .filter((p): p is DailyMealPlan => Boolean(p)),
    };
  }, [activeMealPlans, challenges, likes, posts, recipes, savedMealPlanRecords]);

  const openEditProfile = () => {
    setEditNickname(profile.nickname);
    setEditBio(profile.bio);
    setEditAvatar(profile.avatarEmoji);
    setEditCity(profile.city);
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await updateProfile({
        nickname: editNickname.trim().slice(0, 16) || '掌饭小厨友',
        bio: editBio.trim() || '认真吃好每一顿饭。',
        avatarEmoji: editAvatar,
        city: editCity.trim() || '北京',
      });
      showToast('个人资料已更新', 'success');
      setEditProfileOpen(false);
    } catch {
      // AppContext 已提示错误，保留编辑弹窗与用户输入
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddShowcase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingShowcase) return;
    if (!scTitle.trim()) {
      showToast('请填写橱窗商品或配方名称', 'warning');
      return;
    }
    setAddingShowcase(true);
    try {
      await addShowcaseItem({
        title: scTitle.trim(),
        type: scType,
        price: Math.max(0, Number(scPrice) || 0),
        description: scDesc.trim() || '个人严选推荐，欢迎交流分享。',
        art: scArt,
      });
      setScTitle('');
      setScDesc('');
      setScPrice('9.9');
    } catch {
      // AppContext 已提示错误，保留用户输入
    } finally {
      setAddingShowcase(false);
    }
  };

  // 渲染 收藏 / 点赞 二级四分类内容（均基于已过滤的有效实体列表）
  const renderBucketList = (bucketType: 'favorites' | 'likes') => {
    const resolved = bucketType === 'favorites' ? resolvedFavorites : resolvedLikes;
    const currentList = resolved[subCat];

    if (currentList.length === 0) {
      const labelMap: Record<FavoriteCategory, string> = {
        notes: '社区笔记',
        recipes: '食谱',
        challenges: '美食挑战',
        mealPlans: '一日食谱',
      };
      return (
        <div className="bg-white rounded-[20px] p-7 border border-[#E8EFE3] text-center space-y-2.5">
          <p className="text-[12.5px] text-[#8A9185]">
            还没有{bucketType === 'favorites' ? '收藏' : '点赞'}过{labelMap[subCat]}。
          </p>
          <button
            type="button"
            onClick={() => {
              if (subCat === 'notes') navigate({ name: 'tab', tab: 'community' });
              else if (subCat === 'recipes') navigate({ name: 'tab', tab: 'recipes' });
              else if (subCat === 'challenges') navigate({ name: 'challenge' });
              else navigate({ name: 'fitness-plan', goal: 'fat-loss' });
            }}
            className="px-4 py-1.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
          >
            去逛逛{labelMap[subCat]}
          </button>
        </div>
      );
    }

    if (subCat === 'notes') {
      const list = resolved.notes;
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {list.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => setSelectedPostId(post.id)}
              className="bg-white rounded-[18px] overflow-hidden border border-[#E8EFE3] hover:border-[#91A982]/60 text-left cursor-pointer transition-colors"
            >
              {post.imageUrl ? (
                <img src={post.imageUrl} alt={post.title || '厨房作品'} className="w-full h-24 object-cover block" />
              ) : (
                <FoodArt kind={post.art} className="w-full h-24" rounded="rounded-none" />
              )}
              <div className="p-2.5 border-t border-[#E8EFE3]">
                {post.title && (
                  <div className="text-[12px] font-bold text-[#42483F] line-clamp-2 leading-snug mb-1.5">
                    {post.title}
                  </div>
                )}
                <div className="flex items-center justify-between text-[10px] text-[#8A9185] zf-num">
                  <span className="truncate">{post.author}</span>
                  <span className="text-[#E99A68]">♥ {post.likes}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      );
    }

    if (subCat === 'recipes') {
      const list = resolved.recipes;
      return (
        <div className="space-y-2.5">
          {list.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => navigate({ name: 'recipe-learn', recipeId: r.id })}
              className="w-full bg-white rounded-[18px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 flex items-center gap-3 text-left cursor-pointer transition-colors"
            >
              <FoodArt kind={r.art} className="w-16 h-14 rounded-[12px] shrink-0" />
              <div className="flex-1 min-w-0">
                <h4 className="text-[13.5px] font-bold text-[#42483F] truncate">{r.name}</h4>
                <p className="text-[11px] text-[#8A9185] truncate mt-0.5">{r.subtitle}</p>
                <div className="flex items-center gap-1.5 mt-1 text-[10.5px] font-semibold text-[#6E8760] zf-num">
                  <span>{r.cookTime} 分钟</span>
                  <span>·</span>
                  <span>{r.calories} 千卡</span>
                  <span>·</span>
                  <span>{r.difficulty}</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8A9185] shrink-0" />
            </button>
          ))}
        </div>
      );
    }

    if (subCat === 'challenges') {
      const list = resolved.challenges;
      return (
        <div className="space-y-2.5">
          {list.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => navigate({ name: 'challenge' })}
              className="w-full bg-white rounded-[18px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 flex items-center gap-3 text-left cursor-pointer transition-colors"
            >
              <FoodArt kind={ch.art} className="w-16 h-14 rounded-[12px] shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10px] font-semibold">
                    {ch.tag}
                  </span>
                  <span className="text-[10px] text-[#8A9185] zf-num">{ch.endDate}</span>
                </div>
                <h4 className="text-[13.5px] font-bold text-[#42483F] truncate mt-1">
                  {ch.title}
                </h4>
                <div className="text-[11px] text-[#8A9185] mt-0.5 zf-num">
                  {ch.participants} 人参与 · {ch.joined ? '已报名' : '查看详情'}
                </div>
              </div>
              <Trophy className="w-4 h-4 text-[#E99A68] shrink-0" />
            </button>
          ))}
        </div>
      );
    }

    const plans = resolved.mealPlans;

    return (
      <div className="space-y-2.5">
        {plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => navigate({ name: 'fitness-plan', goal: plan.goal, planId: plan.id })}
            className="w-full bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] hover:border-[#91A982]/60 text-left space-y-2.5 cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#91A982] text-white text-[10.5px] font-semibold">
                  {plan.title}
                </span>
                <span className="text-[11px] text-[#8A9185] zf-num">{plan.createdAt}</span>
              </div>
              <span className="text-[12.5px] font-bold text-[#6E8760] zf-num">
                {plan.totalCalories} 千卡
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {(
                [
                  ['早', plan.meals.breakfast.name],
                  ['午', plan.meals.lunch.name],
                  ['加', plan.meals.snack.name],
                  ['晚', plan.meals.dinner.name],
                ] as const
              ).map(([slotLabel, mealName]) => (
                <div
                  key={slotLabel}
                  className="px-2.5 py-1.5 rounded-full bg-[#FAFAF6] text-[#687063] truncate"
                >
                  <strong className="text-[#5B7350]">{slotLabel} · </strong>
                  {mealName}
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#E8EFE3] flex items-center justify-between text-[11px] font-semibold text-[#6E8760]">
              <span>查看完整一日食谱与单餐替换</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAF6]">
      {/* 顶部栏：左侧菜单抽屉 + 城市快捷标 | 右侧：市集（内侧）+ 私信（最外侧/右边缘，带未读红点） */}
      <header className="shrink-0 pt-safe px-4 pb-2 bg-[#FAFAF6] flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setDrawerSubPanel(null);
              setDrawerOpen(true);
            }}
            aria-label="打开侧边菜单"
            className="relative w-9 h-9 rounded-full bg-white hover:bg-[#E8EFE3]/75 border border-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <Menu className="w-[18px] h-[18px]" strokeWidth={2} />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#91A982] text-white text-[9.5px] font-bold flex items-center justify-center zf-num">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate({ name: 'city-picker' })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-[#E8EFE3]/60 border border-[#E8EFE3] text-[12px] font-semibold text-[#42483F] cursor-pointer transition-colors truncate"
          >
            <MapPin className="w-3.5 h-3.5 text-[#E99A68] shrink-0" />
            <span className="truncate">{profile.city}</span>
          </button>
        </div>

        {/* 会议精准顺序：市集在内侧，私信在最右外侧（原市集位置），带未读数角标 */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMarketOpen(true)}
            aria-label="掌饭市集"
            className="relative inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FDF1E8] hover:bg-[#FAE4D8] border border-[#E99A68]/40 text-[#A45D41] text-[12px] font-bold cursor-pointer transition-colors"
          >
            <Store className="w-3.5 h-3.5" />
            <span>市集</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#91A982] text-white text-[9.5px] font-bold flex items-center justify-center zf-num">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate({ name: 'messages' })}
            aria-label="私信"
            className="relative inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-[#E8EFE3]/80 border border-[#E8EFE3] text-[#42483F] text-[12px] font-bold cursor-pointer transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-[#6E8760]" />
            <span>私信</span>
            {unreadDmCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D96B52] text-white text-[9.5px] font-bold flex items-center justify-center border-2 border-[#FAFAF6] zf-num">
                {unreadDmCount > 99 ? '99+' : unreadDmCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* 页面主滚动区 */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pt-1.5 pb-28 space-y-3.5">
        {/* 顶部柔绿奶油个人名片卡（编辑资料与橱窗同行左右对齐） */}
        <section className="bg-[#E8EFE3]/80 rounded-[24px] p-4 border border-[#91A982]/20 space-y-3.5">
          {/* 头像 + 昵称 + 身份 + 简介 */}
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={openEditProfile}
              className="w-15 h-15 rounded-full bg-white/95 border-2 border-white shadow-xs flex items-center justify-center text-3xl shrink-0 cursor-pointer"
            >
              {profile.avatarEmoji}
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[18px] font-bold text-[#42483F] truncate">
                  {profile.nickname}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#5B7350] text-[10px] font-bold">
                  {personaMeta.label}
                </span>
              </div>
              <div className="text-[11px] text-[#687063] mt-0.5 flex items-center gap-1.5 flex-wrap zf-num">
                <span>厨友号 {profile.id}</span>
                <span>·</span>
                <MoodBadge mood={selectedMoodId} size="xs" showLabel />
              </div>
              <p className="text-[12px] text-[#5C6657] mt-1.5 line-clamp-2 leading-relaxed">
                {profile.bio}
              </p>
            </div>
          </div>

          {/* 关注 · 粉丝 · 好友 统计卡 */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <button
              type="button"
              onClick={() => showToast(`已关注 ${profile.followingCount} 位掌饭厨友`, 'info')}
              className="bg-white/90 hover:bg-white rounded-[16px] py-2 cursor-pointer transition-colors"
            >
              <div className="text-[15.5px] font-bold text-[#42483F] zf-num">
                {profile.followingCount}
              </div>
              <div className="text-[10.5px] text-[#8A9185] mt-0.5">关注</div>
            </button>
            <button
              type="button"
              onClick={() => showToast(`已有 ${profile.followersCount} 位粉丝关注了你的厨房`, 'info')}
              className="bg-white/90 hover:bg-white rounded-[16px] py-2 cursor-pointer transition-colors"
            >
              <div className="text-[15.5px] font-bold text-[#42483F] zf-num">
                {profile.followersCount}
              </div>
              <div className="text-[10.5px] text-[#8A9185] mt-0.5">粉丝</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerSubPanel('friends');
                setDrawerOpen(true);
              }}
              className="bg-white/90 hover:bg-white rounded-[16px] py-2 cursor-pointer transition-colors"
            >
              <div className="text-[15.5px] font-bold text-[#6E8760] zf-num inline-flex items-center gap-0.5">
                <span>{profile.friendsCount}</span>
                <ChevronRight className="w-3 h-3" />
              </div>
              <div className="text-[10.5px] text-[#6E8760] font-medium mt-0.5">好友</div>
            </button>
          </div>

          {/* 会议精准对齐：编辑资料 与 橱窗 处于同一水平操作栏，橱窗右侧对齐 */}
          <div className="flex items-center justify-between gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={openEditProfile}
              className="flex-1 h-9 px-3.5 rounded-full bg-white hover:bg-[#FAFAF6] text-[#42483F] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors border border-[#E8EFE3]"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#6E8760]" />
              <span>编辑资料</span>
            </button>
            <button
              type="button"
              onClick={() => setShowcaseOpen(true)}
              className="h-9 px-4 rounded-full bg-[#E99A68] hover:bg-[#DF8C58] text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 shadow-[0_4px_12px_rgba(233,154,104,0.28)]"
            >
              <Store className="w-3.5 h-3.5" />
              <span>我的橱窗</span>
              <span className="text-[10.5px] opacity-90 zf-num">
                ({profile.showcaseItems.length})
              </span>
            </button>
          </div>
        </section>

        {/* 主标签栏：作品 | 收藏 | 点赞 | 打卡 */}
        <div className="bg-white rounded-[18px] p-1 border border-[#E8EFE3] grid grid-cols-4 gap-1 sticky top-0 z-10 shadow-[0_2px_10px_rgba(66,72,63,0.03)]">
          {(
            [
              { id: 'works', label: '作品', count: myWorks.length },
              {
                id: 'favorites',
                label: '收藏',
                count:
                  resolvedFavorites.notes.length +
                  resolvedFavorites.recipes.length +
                  resolvedFavorites.challenges.length +
                  resolvedFavorites.mealPlans.length,
              },
              {
                id: 'likes',
                label: '点赞',
                count:
                  resolvedLikes.notes.length +
                  resolvedLikes.recipes.length +
                  resolvedLikes.challenges.length +
                  resolvedLikes.mealPlans.length,
              },
              { id: 'checkins', label: '打卡', count: checkIns.length },
            ] as Array<{ id: MeMainTab; label: string; count: number }>
          ).map((t) => {
            const active = mainTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMainTab(t.id)}
                className={`py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  active ? 'bg-[#91A982] text-white' : 'text-[#5C6657] hover:bg-[#FAFAF6]'
                }`}
              >
                <span>{t.label}</span>
                <span className="text-[10.5px] opacity-80 zf-num">{t.count}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 内容区 */}
        <div className="space-y-3">
          {/* 1. 作品 Tab（支持公开/私密切换与删除） */}
          {mainTab === 'works' && (
            <>
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[12.5px] font-bold text-[#42483F] zf-num">
                  我的作品（{myWorks.length}）
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDraft(null);
                    setPublishOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>发布作品</span>
                </button>
              </div>

              {myWorks.length === 0 ? (
                <div className="bg-white rounded-[22px] p-8 border border-[#E8EFE3] text-center space-y-3">
                  <div className="space-y-1">
                    <h4 className="text-[15px] font-bold text-[#42483F]">
                      记录你的第一道拿手菜
                    </h4>
                    <p className="text-[12px] text-[#8A9185] leading-relaxed">
                      无论是家常番茄炒蛋还是周末特调，发布作品和厨友一起分享烟火气吧。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDraft(null);
                      setPublishOpen(true);
                    }}
                    className="px-5 py-2 rounded-full bg-[#91A982] text-white text-[12.5px] font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>发布第一篇作品</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {myWorks.map((post) => {
                    const isPrivate = privatePostIds.includes(post.id);
                    return (
                      <article
                        key={post.id}
                        onClick={() => setSelectedPostId(post.id)}
                        className="bg-white rounded-[18px] overflow-hidden border border-[#E8EFE3] hover:border-[#91A982]/60 text-left cursor-pointer transition-colors flex flex-col"
                      >
                        <div className="relative aspect-[4/3] bg-[#E8EFE3]">
                          {post.imageUrl ? (
                            <img
                              src={post.imageUrl}
                              alt={post.title || '厨房作品'}
                              className="w-full h-full object-cover block"
                            />
                          ) : (
                            <FoodArt kind={post.art} className="w-full h-full" rounded="rounded-none" />
                          )}
                          {isPrivate && (
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#42483F]/80 text-white text-[9.5px] font-semibold inline-flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" />
                              <span>私密</span>
                            </span>
                          )}
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                          {post.title && (
                            <div className="text-[12.5px] font-bold text-[#42483F] line-clamp-2 leading-snug">
                              {post.title}
                            </div>
                          )}
                          <div className="flex items-center justify-between pt-1 border-t border-[#E8EFE3] text-[10.5px] text-[#8A9185]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePostVisibility(post.id);
                              }}
                              className="inline-flex items-center gap-0.5 text-[#5B7350] hover:underline cursor-pointer font-medium"
                            >
                              {isPrivate ? (
                                <>
                                  <Globe className="w-3 h-3" />
                                  <span>公开</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span>设私密</span>
                                </>
                              )}
                            </button>
                            <div className="flex items-center gap-1.5">
                              {pendingDeletePostId === post.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingPostId === post.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleConfirmDeletePost(post.id);
                                    }}
                                    className="px-1.5 py-0.5 rounded-full bg-[#D96B52] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    {deletingPostId === post.id ? '删除中' : '确认删'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingPostId === post.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPendingDeletePostId(null);
                                    }}
                                    className="text-[10px] text-[#8A9185] hover:text-[#42483F] cursor-pointer"
                                  >
                                    取消
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="text-[#E99A68] zf-num">♥ {post.likes}</span>
                                  <button
                                    type="button"
                                    aria-label="删除作品"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPendingDeletePostId(post.id);
                                    }}
                                    className="text-[#8A9185] hover:text-[#D96B52] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 2 & 3. 收藏 / 点赞 */}
          {(mainTab === 'favorites' || mainTab === 'likes') && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {SUB_CATEGORIES.map((cat) => {
                  const active = subCat === cat.id;
                  const count = (mainTab === 'favorites' ? resolvedFavorites : resolvedLikes)[cat.id].length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSubCat(cat.id)}
                      className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0 cursor-pointer inline-flex items-center gap-1 zf-num transition-colors ${
                        active
                          ? 'bg-[#E8EFE3] text-[#42483F] border border-[#91A982]'
                          : 'bg-white text-[#8A9185] border border-[#E8EFE3]'
                      }`}
                    >
                      {mainTab === 'favorites' ? (
                        <Bookmark className="w-3 h-3 text-[#6E8760]" />
                      ) : (
                        <Heart className="w-3 h-3 text-[#E99A68]" />
                      )}
                      <span>{cat.label}</span>
                      <span className="opacity-75">({count})</span>
                    </button>
                  );
                })}
              </div>

              {renderBucketList(mainTab)}
            </>
          )}

          {/* 4. 打卡日历与记录 Tab（全部使用用户心情表情图标 MoodBadge 替代纯勾号） */}
          {mainTab === 'checkins' && (
            <div className="space-y-3">
              {/* 本周饮食打卡日历：心情表情取代对勾 */}
              <div className="bg-white rounded-[20px] p-3.5 border border-[#E8EFE3] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[14px] font-bold text-[#42483F]">
                    <CalendarDays className="w-4 h-4 text-[#91A982]" />
                    <span>本周下厨心情日历</span>
                  </div>
                  <span className="text-[11.5px] font-semibold text-[#D88246] zf-num">
                    累计打卡 {checkIns.length} 次
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {weekCalendarDays.map((day) => (
                    <div
                      key={day.label}
                      className={`rounded-[14px] py-2 flex flex-col items-center gap-1.5 ${
                        day.checked ? 'bg-[#E8EFE3]/65 text-[#42483F]' : 'bg-[#FAFAF6] text-[#8A9185]'
                      } ${day.isToday ? 'ring-1 ring-[#91A982]' : ''}`}
                    >
                      <span className="text-[10.5px] font-medium">周{day.label}</span>
                      {day.checked ? (
                        <MoodBadge mood={day.mood} size="xs" />
                      ) : (
                        <span className="w-6 h-6 rounded-full border border-dashed border-[#C9D4C2] block" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 打卡记录头部 */}
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[13.5px] font-bold text-[#42483F]">做饭与心情记录</span>
                <button
                  type="button"
                  onClick={() => setQuickCheckInOpen(true)}
                  className="px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>记一次打卡</span>
                </button>
              </div>

              {checkIns.length === 0 ? (
                <div className="bg-white rounded-[20px] p-7 border border-[#E8EFE3] text-center text-[12.5px] text-[#8A9185]">
                  还没有做饭打卡记录，完成一道食谱后记录下此刻心情吧～
                </div>
              ) : (
                <div className="space-y-2.5">
                  {checkIns.map((rec) => {
                    const moodKey = rec.moodId || rec.moodLabel || rec.moodEmoji || 'happy';
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => navigate({ name: 'recipe-learn', recipeId: rec.recipeId })}
                        className="w-full bg-white rounded-[18px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 flex gap-3 text-left cursor-pointer transition-colors"
                      >
                        {rec.imageUrl ? (
                          <img
                            src={rec.imageUrl}
                            alt={rec.recipeName}
                            className="w-16 h-16 rounded-[14px] shrink-0 object-cover block border border-[#E8EFE3]"
                          />
                        ) : (
                          <FoodArt kind={rec.art} className="w-16 h-16 rounded-[14px] shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-[#42483F] truncate">
                              {rec.recipeName}
                            </span>
                            <span className="text-[10.5px] text-[#8A9185] shrink-0 zf-num">
                              {rec.createdAt}
                            </span>
                          </div>
                          <p className="text-[12px] mt-1 leading-relaxed line-clamp-2 text-[#687063]">
                            {rec.note}
                          </p>
                          <div className="flex items-center justify-between mt-2">
                            <MoodBadge
                              mood={moodKey}
                              label={rec.moodLabel}
                              size="xs"
                              showLabel
                            />
                            <span className="text-[11px] font-semibold text-[#6E8760]">
                              重温食谱 →
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 编辑资料全屏页 */}
      {editProfileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
          onClick={() => setEditProfileOpen(false)}
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <SubPageHeader
              title="编辑个人资料"
              subtitle="自定义头像、昵称与厨房宣言"
              onBack={() => setEditProfileOpen(false)}
            />

            <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
              <div className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2.5">
                <label className="block text-[12.5px] font-bold text-[#42483F]">选择头像</label>
                <div className="flex gap-2 flex-wrap">
                  {AVATAR_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEditAvatar(em)}
                      className={`w-10 h-10 rounded-full text-xl flex items-center justify-center cursor-pointer transition-all border ${
                        editAvatar === em
                          ? 'bg-[#E8EFE3] border-[#91A982] scale-105'
                          : 'bg-[#FAFAF6] border-[#E8EFE3]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[12px] font-bold text-[#42483F] mb-1">昵称</label>
                    <input
                      type="text"
                      value={editNickname}
                      onChange={(e) => setEditNickname(e.target.value)}
                      maxLength={16}
                      className="w-full px-3.5 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#42483F] mb-1">
                      所在城市
                    </label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      maxLength={10}
                      className="w-full px-3.5 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-[#42483F] mb-1">
                    厨房宣言
                  </label>
                  <textarea
                    rows={3}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    maxLength={60}
                    className="w-full px-3.5 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] resize-none outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-4 py-3.5 border-t border-[#E8EFE3] bg-[#FAFAF6] shrink-0 pb-safe">
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[14px] font-bold cursor-pointer shadow-[0_6px_18px_rgba(145,169,130,0.28)] disabled:opacity-60"
              >
                {savingProfile ? '正在保存…' : '保存资料'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 我的橱窗全屏页 */}
      {showcaseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
          onClick={() => setShowcaseOpen(false)}
        >
          <div
            className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <SubPageHeader
              title={`我的厨房橱窗（${profile.showcaseItems.length}）`}
              subtitle="展示严选食材与拿手创新配方"
              onBack={() => setShowcaseOpen(false)}
            />

            <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-safe">
              <div className="space-y-2.5">
                {profile.showcaseItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex gap-3"
                  >
                    <FoodArt kind={item.art} className="w-16 h-16 rounded-[14px] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10px] font-semibold">
                          {item.type}
                        </span>
                        <span className="text-[14.5px] font-bold text-[#D88246] zf-num">
                          ¥{item.price.toFixed(1)}
                        </span>
                      </div>
                      <h4 className="text-[13.5px] font-bold text-[#42483F] truncate mt-1">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-[#8A9185] line-clamp-2 mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddShowcase}
                className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3"
              >
                <div className="text-[13.5px] font-bold text-[#42483F]">
                  上架新食材或创新食谱
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['创新食谱', '食材'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setScType(tp)}
                      className={`py-2 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                        scType === tp
                          ? 'bg-[#91A982] text-white'
                          : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={scTitle}
                    onChange={(e) => setScTitle(e.target.value)}
                    placeholder="名称（如 秘制桂花酱）"
                    className="col-span-2 px-3 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] text-[12.5px] text-[#42483F] outline-none"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={scPrice}
                    onChange={(e) => setScPrice(e.target.value)}
                    placeholder="价格"
                    className="px-3 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] text-[12.5px] text-[#42483F] zf-num outline-none"
                  />
                </div>

                <input
                  type="text"
                  value={scDesc}
                  onChange={(e) => setScDesc(e.target.value)}
                  placeholder="一句话亮点说明"
                  className="w-full px-3 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] text-[12.5px] text-[#42483F] outline-none"
                />

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      'tomato-egg',
                      'osmanthus-latte',
                      'caramel-pudding',
                      'chestnut-chicken',
                      'shrimp-salad',
                    ] as FoodArtKind[]
                  ).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setScArt(k)}
                      className={`p-0.5 rounded-[12px] shrink-0 cursor-pointer border-2 ${
                        scArt === k ? 'border-[#91A982]' : 'border-transparent'
                      }`}
                    >
                      <FoodArt kind={k} className="w-12 h-10 rounded-[10px]" />
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={addingShowcase}
                  className="w-full py-2.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[13px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {addingShowcase ? '正在上架…' : '上架到橱窗'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 共享快速打卡弹窗 */}
      <CheckInModal open={quickCheckInOpen} onClose={() => setQuickCheckInOpen(false)} />

      {/* 侧边栏抽屉 */}
      <MeDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialSubPanel={drawerSubPanel}
        onOpenSettings={(mode) => {
          setSettingsMode(mode);
          setSettingsOpen(true);
        }}
        onEditDraft={(draft) => {
          setEditingDraft(draft);
          setPublishOpen(true);
        }}
        onOpenMarket={() => setMarketOpen(true)}
      />

      {/* 设置全屏页 */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialMode={settingsMode}
      />

      {/* 发布作品 / 草稿编辑全屏页 */}
      <PublishPostModal
        open={publishOpen}
        onClose={() => {
          setPublishOpen(false);
          setEditingDraft(null);
        }}
        initialDraft={editingDraft}
      />

      {/* 市集全屏页 */}
      <MarketModal open={marketOpen} onClose={() => setMarketOpen(false)} />

      {/* 动态详情全屏页 */}
      <PostDetailModal
        postId={selectedPostId}
        onClose={() => setSelectedPostId(null)}
        isPrivate={selectedPostId ? privatePostIds.includes(selectedPostId) : false}
        onToggleVisibility={togglePostVisibility}
      />
    </div>
  );
};

export default MePage;
