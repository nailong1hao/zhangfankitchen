import React, { useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  CalendarCheck,
  ChevronRight,
  Edit3,
  Flame,
  Heart,
  Menu,
  Palette,
  Plus,
  Store,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PERSONA_OPTIONS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { MeDrawer, type DrawerSubPanel } from '../components/social/MeDrawer';
import { SettingsModal } from '../components/social/SettingsModal';
import { PublishPostModal } from '../components/social/PublishPostModal';
import { MarketModal } from '../components/social/MarketModal';
import { PostDetailModal } from '../components/social/PostDetailModal';
import type {
  BadgeItem,
  DailyMealPlan,
  DraftItem,
  FavoriteCategory,
  FoodArtKind,
} from '../types';

type MeMainTab = 'works' | 'favorites' | 'likes' | 'checkins';

const SUB_CATEGORIES: Array<{ id: FavoriteCategory; label: string }> = [
  { id: 'notes', label: '笔记' },
  { id: 'recipes', label: '食谱' },
  { id: 'challenges', label: '挑战' },
  { id: 'mealPlans', label: '一日食谱' },
];

const AVATAR_EMOJIS = ['🧑‍🍳', '👩‍🍳', '🐣', '🦊', '🐱', '🌸', '🥑', '🍜'];

export const MePage: React.FC = () => {
  const {
    profile,
    updateProfile,
    addShowcaseItem,
    currentTheme,
    currentUiStyle,
    badges,
    posts,
    recipes,
    challenges,
    activeMealPlans,
    savedMealPlanRecords,
    favorites,
    likes,
    checkIns,
    addCheckIn,
    cart,
    navigate,
    showToast,
  } = useApp();

  const [mainTab, setMainTab] = useState<MeMainTab>('works');
  const [subCat, setSubCat] = useState<FavoriteCategory>('recipes');

  // 侧边栏与弹窗状态
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSubPanel, setDrawerSubPanel] = useState<DrawerSubPanel>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMode, setSettingsMode] = useState<'personalization' | 'system'>('personalization');
  const [publishOpen, setPublishOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<DraftItem | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  // 编辑主页 / 橱窗 / 勋章详情 / 快速打卡弹窗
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

  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);

  const [quickCheckInOpen, setQuickCheckInOpen] = useState(false);
  const [chkRecipeId, setChkRecipeId] = useState(recipes[0]?.id ?? 'r-tomato-egg');
  const [chkNote, setChkNote] = useState('');
  const [chkMood, setChkMood] = useState('😄');

  const personaMeta = useMemo(
    () => PERSONA_OPTIONS.find((p) => p.id === profile.persona) ?? PERSONA_OPTIONS[0],
    [profile.persona]
  );

  const myWorks = useMemo(() => posts.filter((p) => p.isMine), [posts]);
  const unlockedCount = useMemo(() => badges.filter((b) => b.unlocked).length, [badges]);
  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);

  const findMealPlanById = (id: string): DailyMealPlan | undefined => {
    if (savedMealPlanRecords[id]) return savedMealPlanRecords[id];
    return Object.values(activeMealPlans).find((p) => p.id === id);
  };

  const openEditProfile = () => {
    setEditNickname(profile.nickname);
    setEditBio(profile.bio);
    setEditAvatar(profile.avatarEmoji);
    setEditCity(profile.city);
    setEditProfileOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      nickname: editNickname.trim() || '掌饭小厨友',
      bio: editBio.trim() || '认真吃好每一顿饭。',
      avatarEmoji: editAvatar,
      city: editCity.trim() || '北京',
    });
    showToast('个人主页资料已更新', 'success');
    setEditProfileOpen(false);
  };

  const handleAddShowcase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scTitle.trim()) {
      showToast('请填写橱窗商品或配方名称', 'warning');
      return;
    }
    addShowcaseItem({
      title: scTitle.trim(),
      type: scType,
      price: Math.max(0, Number(scPrice) || 0),
      description: scDesc.trim() || '个人严选推荐，欢迎交流分享。',
      art: scArt,
    });
    setScTitle('');
    setScDesc('');
    setScPrice('9.9');
  };

  const handleQuickCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const rec = recipes.find((r) => r.id === chkRecipeId) ?? recipes[0];
    if (!rec) return;
    addCheckIn({
      recipeId: rec.id,
      recipeName: rec.name,
      art: rec.art,
      note: chkNote.trim() || `今天完成了「${rec.name}」，香气扑鼻。`,
      moodEmoji: chkMood,
    });
    setChkNote('');
    setQuickCheckInOpen(false);
  };

  // 渲染 收藏 / 点赞 二级四分类内容
  const renderBucketList = (bucketType: 'favorites' | 'likes') => {
    const bucket = bucketType === 'favorites' ? favorites : likes;
    const ids = bucket[subCat];

    if (ids.length === 0) {
      const labelMap: Record<FavoriteCategory, string> = {
        notes: '社区笔记',
        recipes: '食谱',
        challenges: '美食挑战',
        mealPlans: '一日食谱',
      };
      return (
        <div className="zf-card p-7 text-center space-y-2.5">
          <div className="zf-eyebrow">EMPTY COLLECTION</div>
          <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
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
            className="px-4 py-1.5 text-[12px] cursor-pointer zf-btn-secondary"
          >
            去逛逛{labelMap[subCat]}
          </button>
        </div>
      );
    }

    if (subCat === 'notes') {
      const list = ids
        .map((id) => posts.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {list.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => setSelectedPostId(post.id)}
              className="zf-card overflow-hidden text-left cursor-pointer"
            >
              <FoodArt kind={post.art} className="w-full h-24" rounded="rounded-none" />
              <div className="p-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="text-[12px] font-bold line-clamp-2 leading-snug zf-display" style={{ color: 'var(--text-primary)' }}>
                  {post.title}
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  <span className="truncate">{post.author}</span>
                  <span>♥ {post.likes}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      );
    }

    if (subCat === 'recipes') {
      const list = ids
        .map((id) => recipes.find((r) => r.id === id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));
      return (
        <div className="space-y-2.5">
          {list.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => navigate({ name: 'recipe-learn', recipeId: r.id })}
              className="w-full zf-card p-3 flex items-center gap-3 text-left cursor-pointer"
            >
              <FoodArt kind={r.art} className="w-16 h-16 shrink-0" />
              <div className="flex-1 min-w-0">
                <h4 className="text-[14px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                  {r.name}
                </h4>
                <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {r.subtitle}
                </p>
                <div className="flex items-center gap-2 mt-1.5 text-[10.5px] font-semibold zf-num" style={{ color: 'var(--brand-strong)' }}>
                  <span>{r.cookTime} 分钟</span>
                  <span>·</span>
                  <span>{r.calories} kcal</span>
                  <span>·</span>
                  <span>{r.difficulty}</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>
          ))}
        </div>
      );
    }

    if (subCat === 'challenges') {
      const list = ids
        .map((id) => challenges.find((c) => c.id === id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      return (
        <div className="space-y-2.5">
          {list.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => navigate({ name: 'challenge' })}
              className="w-full zf-card p-3 flex items-center gap-3 text-left cursor-pointer"
            >
              <FoodArt kind={ch.art} className="w-16 h-16 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="zf-chip px-1.5 py-0.5 text-[10px] font-semibold">
                    {ch.tag}
                  </span>
                  <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                    {ch.endDate}
                  </span>
                </div>
                <h4 className="text-[13.5px] font-bold truncate mt-1 zf-display" style={{ color: 'var(--text-primary)' }}>
                  {ch.title}
                </h4>
                <div className="text-[11px] mt-0.5 zf-num" style={{ color: 'var(--text-muted)' }}>
                  {ch.participants} 人参与 · {ch.joined ? '已报名' : '查看详情'}
                </div>
              </div>
              <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            </button>
          ))}
        </div>
      );
    }

    // mealPlans 一日食谱
    const plans = ids
      .map((id) => findMealPlanById(id))
      .filter((p): p is DailyMealPlan => Boolean(p));

    return (
      <div className="space-y-2.5">
        {plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => navigate({ name: 'fitness-plan', goal: plan.goal, planId: plan.id })}
            className="w-full zf-card p-3.5 text-left space-y-2.5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="zf-chip-active px-2 py-0.5 text-[10.5px] font-semibold">
                  {plan.title}
                </span>
                <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  {plan.createdAt}
                </span>
              </div>
              <span className="text-[12.5px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                {plan.totalCalories} kcal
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
                  className="px-2.5 py-1.5 truncate"
                  style={{
                    backgroundColor: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  <strong style={{ color: 'var(--brand-strong)' }}>{slotLabel} · </strong>
                  {mealName}
                </div>
              ))}
            </div>
            <div
              className="pt-2 border-t flex items-center justify-between text-[11px] font-semibold"
              style={{ borderColor: 'var(--border)', color: 'var(--brand)' }}
            >
              <span>查看完整一日食谱与单餐替换</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* 页面主滚动区 */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
        {/* 顶部纸感个人名片（还原更新稿 1bf06ebf + 极简建筑美学） */}
        <section
          className="pt-safe px-4 pb-4 border-b"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border)',
            borderBottomWidth: 'var(--border-w)',
          }}
        >
          {/* 顶行：外观风格快切标 + 右上角 ≡ 汉堡菜单 */}
          <div className="flex items-center justify-between mb-3.5">
            <button
              type="button"
              onClick={() => {
                setSettingsMode('personalization');
                setSettingsOpen(true);
              }}
              className="px-2.5 py-1 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer zf-chip"
            >
              <Palette className="w-3 h-3" style={{ color: 'var(--brand)' }} />
              <span>
                {currentUiStyle.name} · {currentTheme.name}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerSubPanel(null);
                setDrawerOpen(true);
              }}
              aria-label="打开右侧菜单抽屉"
              className="relative w-9 h-9 flex items-center justify-center cursor-pointer zf-btn-secondary"
            >
              <Menu className="w-[18px] h-[18px]" strokeWidth={1.9} />
              {cartCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 text-[9.5px] font-bold text-white flex items-center justify-center zf-num"
                  style={{ backgroundColor: 'var(--danger)', borderRadius: 'var(--r-chip)' }}
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>

          {/* 头像 + 昵称 + ID + 简介 */}
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={openEditProfile}
              className="w-15 h-15 flex items-center justify-center text-3xl shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-soft)',
                border: 'var(--border-w) solid var(--border-strong)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              {profile.avatarEmoji}
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[18px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                  {profile.nickname}
                </h2>
                <span className="zf-chip px-1.5 py-0.5 text-[10px] font-semibold">
                  {personaMeta.label}
                </span>
              </div>
              <div className="text-[11px] font-mono mt-0.5 zf-num" style={{ color: 'var(--text-muted)' }}>
                ID {profile.id} · {profile.city}
              </div>
              <p className="text-[12px] mt-1.5 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {profile.bio}
              </p>
            </div>
          </div>

          {/* 社交数据与操作按钮（细线分隔） */}
          <div
            className="mt-4 pt-3.5 border-t flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-5">
              <div>
                <div className="text-[15px] font-bold zf-num leading-none" style={{ color: 'var(--text-primary)' }}>
                  {profile.followingCount}
                </div>
                <div className="text-[10.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  关注
                </div>
              </div>
              <div>
                <div className="text-[15px] font-bold zf-num leading-none" style={{ color: 'var(--text-primary)' }}>
                  {profile.followersCount}
                </div>
                <div className="text-[10.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  粉丝
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerSubPanel('friends');
                  setDrawerOpen(true);
                }}
                className="text-left cursor-pointer"
              >
                <div className="text-[15px] font-bold zf-num leading-none" style={{ color: 'var(--brand)' }}>
                  {profile.friendsCount}
                </div>
                <div className="text-[10.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  好友
                </div>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openEditProfile}
                className="px-3 py-1.5 text-[12px] flex items-center gap-1 cursor-pointer zf-btn-secondary"
              >
                <Edit3 className="w-3.5 h-3.5" />
                编辑主页
              </button>
              <button
                type="button"
                onClick={() => setShowcaseOpen(true)}
                className="px-3 py-1.5 text-[12px] flex items-center gap-1 cursor-pointer zf-btn-primary"
              >
                <Store className="w-3.5 h-3.5" />
                橱窗
              </button>
            </div>
          </div>
        </section>

        {/* 大厨勋章墙（编辑风收藏格） */}
        <section className="px-4 pt-3.5">
          <div className="zf-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="zf-eyebrow">CULINARY BADGES</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Award className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                  <h3 className="text-[13.5px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                    大厨成长勋章墙
                  </h3>
                </div>
              </div>
              <span className="zf-chip px-2 py-0.5 text-[11px] font-semibold zf-num">
                {unlockedCount} / {badges.length}
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {badges.map((b, idx) => {
                const ratio = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBadge(b)}
                    className="w-[92px] shrink-0 p-2.5 text-left flex flex-col justify-between gap-1.5 cursor-pointer"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: b.unlocked ? 'var(--brand-soft)' : 'var(--bg-page)',
                      border: `var(--border-w) solid ${b.unlocked ? 'var(--brand)' : 'var(--border)'}`,
                    }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-[9.5px] font-mono zf-num" style={{ color: 'var(--text-muted)' }}>
                        0{idx + 1}
                      </span>
                      <span className={`text-base ${b.unlocked ? '' : 'grayscale opacity-60'}`}>
                        {b.emoji}
                      </span>
                    </div>
                    <div>
                      <div
                        className="text-[11px] font-bold truncate"
                        style={{ color: b.unlocked ? 'var(--brand-strong)' : 'var(--text-secondary)' }}
                      >
                        {b.title}
                      </div>
                      <div className="w-full h-1 mt-1.5 overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
                        <div
                          className="h-full"
                          style={{
                            width: `${ratio}%`,
                            backgroundColor: b.unlocked ? 'var(--brand)' : 'var(--text-muted)',
                          }}
                        />
                      </div>
                      <div className="text-[9.5px] mt-1 zf-num" style={{ color: 'var(--text-muted)' }}>
                        {b.unlocked ? '已点亮' : `${b.progress}/${b.target}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 四大主 Tab：作品 | 收藏 | 点赞 | 打卡（细线下划线） */}
        <div
          className="sticky top-0 z-10 mt-3 px-4 pt-2 border-b backdrop-blur-md"
          style={{
            backgroundColor: 'var(--nav-bg)',
            borderColor: 'var(--border)',
            borderBottomWidth: 'var(--border-w)',
          }}
        >
          <div className="grid grid-cols-4">
            {(
              [
                { id: 'works', label: '作品', count: myWorks.length },
                {
                  id: 'favorites',
                  label: '收藏',
                  count:
                    favorites.notes.length +
                    favorites.recipes.length +
                    favorites.challenges.length +
                    favorites.mealPlans.length,
                },
                {
                  id: 'likes',
                  label: '点赞',
                  count:
                    likes.notes.length +
                    likes.recipes.length +
                    likes.challenges.length +
                    likes.mealPlans.length,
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
                  className="relative pb-2.5 text-[13px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  <span>{t.label}</span>
                  <span className="text-[11px] zf-num opacity-75">{t.count}</span>
                  {active && (
                    <span
                      className="absolute bottom-0 left-3 right-3 h-[2px]"
                      style={{ backgroundColor: 'var(--brand)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 内容区 */}
        <div className="px-4 pt-3.5 space-y-3">
          {/* 1. 作品 Tab */}
          {mainTab === 'works' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold zf-num" style={{ color: 'var(--text-secondary)' }}>
                  我的作品（{myWorks.length}）
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDraft(null);
                    setPublishOpen(true);
                  }}
                  className="px-3 py-1 text-[11.5px] flex items-center gap-1 zf-btn-primary cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  发布作品
                </button>
              </div>

              {myWorks.length === 0 ? (
                <div className="zf-card p-7 text-center space-y-3">
                  <div className="zf-eyebrow">FIRST DISH</div>
                  <div className="space-y-1">
                    <h4 className="text-[15px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                      记录你的第一道拿手菜
                    </h4>
                    <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      无论是家常番茄炒蛋还是周末特调，发布作品即可点亮「温暖分享家」勋章。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDraft(null);
                      setPublishOpen(true);
                    }}
                    className="px-5 py-2 text-[12.5px] zf-btn-primary cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    发布第一篇作品
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {myWorks.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => setSelectedPostId(post.id)}
                      className="zf-card overflow-hidden text-left cursor-pointer"
                    >
                      <FoodArt kind={post.art} className="w-full h-28" rounded="rounded-none" />
                      <div className="p-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
                        <div className="text-[12.5px] font-bold line-clamp-2 leading-snug zf-display" style={{ color: 'var(--text-primary)' }}>
                          {post.title}
                        </div>
                        <div className="flex items-center justify-between mt-1.5 text-[10.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                          <span>{post.createdAt}</span>
                          <span>♥ {post.likes}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* 2 & 3. 收藏 / 点赞（严格二级四分类：笔记 / 食谱 / 挑战 / 一日食谱） */}
          {(mainTab === 'favorites' || mainTab === 'likes') && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {SUB_CATEGORIES.map((cat) => {
                  const active = subCat === cat.id;
                  const count = (mainTab === 'favorites' ? favorites : likes)[cat.id].length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSubCat(cat.id)}
                      className={`px-3 py-1 text-[11.5px] font-semibold shrink-0 cursor-pointer zf-num ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {mainTab === 'favorites' ? (
                        <Bookmark className="w-3 h-3" />
                      ) : (
                        <Heart className="w-3 h-3" />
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

          {/* 4. 打卡时间轴 Tab */}
          {mainTab === 'checkins' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold zf-num" style={{ color: 'var(--text-secondary)' }}>
                  <CalendarCheck className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                  <span>累计下厨打卡 {checkIns.length} 次</span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickCheckInOpen(true)}
                  className="px-3 py-1 text-[11.5px] flex items-center gap-1 zf-btn-primary cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  记一次打卡
                </button>
              </div>

              {checkIns.length === 0 ? (
                <div className="zf-card p-7 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                  还没有做饭打卡记录，完成一道食谱后记得打卡点亮勋章。
                </div>
              ) : (
                <div className="relative pl-5 space-y-3">
                  {/* 左侧极简 1px 时间轴线 */}
                  <span
                    className="absolute left-[6px] top-3 bottom-3 w-[1px]"
                    style={{ backgroundColor: 'var(--border-strong)' }}
                  />
                  {checkIns.map((rec) => (
                    <div key={rec.id} className="relative">
                      <span
                        className="absolute -left-[18px] top-4 w-2.5 h-2.5 border"
                        style={{
                          backgroundColor: 'var(--brand)',
                          borderColor: 'var(--bg-card)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => navigate({ name: 'recipe-learn', recipeId: rec.recipeId })}
                        className="w-full zf-card p-3 flex gap-3 text-left cursor-pointer"
                      >
                        <FoodArt kind={rec.art} className="w-16 h-16 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                              {rec.recipeName}
                            </span>
                            <span className="text-[10px] shrink-0 zf-num" style={{ color: 'var(--text-muted)' }}>
                              {rec.createdAt}
                            </span>
                          </div>
                          <p className="text-[12px] mt-1 leading-relaxed line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {rec.note}
                          </p>
                          <div className="text-[11px] font-semibold mt-1.5" style={{ color: 'var(--brand)' }}>
                            重温食谱 →
                          </div>
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 勋章说明弹窗 */}
      {selectedBadge && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
          onClick={() => setSelectedBadge(null)}
        >
          <div
            className="w-full max-w-[330px] zf-modal p-5 text-center space-y-3 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="w-14 h-14 mx-auto flex items-center justify-center text-3xl"
              style={{
                backgroundColor: selectedBadge.unlocked ? 'var(--brand-soft)' : 'var(--bg-soft)',
                border: 'var(--border-w) solid var(--border-strong)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <span className={selectedBadge.unlocked ? '' : 'grayscale opacity-60'}>{selectedBadge.emoji}</span>
            </div>
            <div>
              <div className="zf-eyebrow">CULINARY HONOR</div>
              <h4 className="text-[16px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {selectedBadge.title}
              </h4>
              <span
                className="inline-block mt-1.5 px-2.5 py-0.5 text-[11px] font-semibold zf-num"
                style={{
                  borderRadius: 'var(--r-chip)',
                  backgroundColor: selectedBadge.unlocked ? 'var(--success-soft)' : 'var(--bg-soft)',
                  color: selectedBadge.unlocked ? 'var(--success)' : 'var(--text-muted)',
                }}
              >
                {selectedBadge.unlocked ? '已点亮' : `进度 ${selectedBadge.progress} / ${selectedBadge.target}`}
              </span>
            </div>
            <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {selectedBadge.description}
            </p>
            <div
              className="px-3 py-2 text-[11.5px]"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-secondary)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              解锁条件：{selectedBadge.requirement}
            </div>
            <button
              type="button"
              onClick={() => setSelectedBadge(null)}
              className="w-full py-2.5 text-[13px] zf-btn-primary cursor-pointer"
            >
              知道了
            </button>
          </div>
        </div>
      )}

      {/* 编辑主页弹窗 */}
      {editProfileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
          onClick={() => setEditProfileOpen(false)}
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full sm:max-w-[390px] zf-modal p-5 space-y-4 animate-zf-pop pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="zf-eyebrow">EDIT PROFILE</div>
                <h3 className="text-[16px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  编辑个人主页
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                选择头像
              </label>
              <div className="flex gap-2 flex-wrap">
                {AVATAR_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEditAvatar(em)}
                    className="w-9 h-9 text-lg flex items-center justify-center cursor-pointer"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: editAvatar === em ? 'var(--brand-soft)' : 'var(--bg-soft)',
                      border: `var(--border-w) solid ${editAvatar === em ? 'var(--brand)' : 'var(--border)'}`,
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  昵称
                </label>
                <input
                  type="text"
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  maxLength={16}
                  className="w-full px-3 py-2 text-[13px] zf-input"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  所在城市
                </label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  maxLength={10}
                  className="w-full px-3 py-2 text-[13px] zf-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                厨房宣言
              </label>
              <textarea
                rows={2}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                maxLength={60}
                className="w-full px-3 py-2 text-[13px] resize-none zf-input"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-[13.5px] zf-btn-primary cursor-pointer"
            >
              保存资料
            </button>
          </form>
        </div>
      )}

      {/* 我的橱窗弹窗 */}
      {showcaseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
          onClick={() => setShowcaseOpen(false)}
        >
          <div
            className="w-full sm:max-w-[404px] max-h-[86vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
            style={{ backgroundColor: 'var(--bg-page)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3.5 border-b flex items-center justify-between shrink-0"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
                borderBottomWidth: 'var(--border-w)',
              }}
            >
              <div>
                <div className="zf-eyebrow">SHOWCASE</div>
                <h3 className="text-[15px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  我的厨房橱窗（{profile.showcaseItems.length}）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowcaseOpen(false)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-safe">
              <div className="space-y-2.5">
                {profile.showcaseItems.map((item) => (
                  <div key={item.id} className="zf-card p-3 flex gap-3">
                    <FoodArt kind={item.art} className="w-16 h-16 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="zf-chip px-1.5 py-0.5 text-[10px] font-semibold">
                          {item.type}
                        </span>
                        <span className="text-[14px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                          ¥{item.price.toFixed(1)}
                        </span>
                      </div>
                      <h4 className="text-[13px] font-bold truncate mt-1 zf-display" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </h4>
                      <p className="text-[11px] line-clamp-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddShowcase} className="zf-card p-4 space-y-3">
                <div className="text-[13px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                  上架新食材或创新食谱
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['创新食谱', '食材'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setScType(tp)}
                      className={`py-1.5 text-[12px] font-semibold justify-center cursor-pointer ${
                        scType === tp ? 'zf-chip-active' : 'zf-chip'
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
                    className="col-span-2 px-3 py-2 text-[12.5px] zf-input"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={scPrice}
                    onChange={(e) => setScPrice(e.target.value)}
                    placeholder="价格"
                    className="px-3 py-2 text-[12.5px] zf-input zf-num"
                  />
                </div>

                <input
                  type="text"
                  value={scDesc}
                  onChange={(e) => setScDesc(e.target.value)}
                  placeholder="一句话亮点说明"
                  className="w-full px-3 py-2 text-[12.5px] zf-input"
                />

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    ['tomato-egg', 'osmanthus-latte', 'caramel-pudding', 'chestnut-chicken', 'shrimp-salad'] as FoodArtKind[]
                  ).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setScArt(k)}
                      className="p-0.5 shrink-0 cursor-pointer"
                      style={{
                        borderRadius: 'var(--r-btn)',
                        border: `var(--border-w) solid ${scArt === k ? 'var(--brand)' : 'var(--border)'}`,
                      }}
                    >
                      <FoodArt kind={k} className="w-12 h-10" />
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 text-[13px] zf-btn-primary cursor-pointer"
                >
                  上架到橱窗
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 快速补卡弹窗 */}
      {quickCheckInOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
          onClick={() => setQuickCheckInOpen(false)}
        >
          <form
            onSubmit={handleQuickCheckIn}
            className="w-full sm:max-w-[390px] zf-modal p-5 space-y-3.5 animate-zf-pop pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="zf-eyebrow">COOKING LOG</div>
                <h3 className="text-[15px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  记录今日下厨打卡
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickCheckInOpen(false)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                今天做了哪道菜？
              </label>
              <select
                value={chkRecipeId}
                onChange={(e) => setChkRecipeId(e.target.value)}
                className="w-full px-3 py-2 text-[13px] zf-input"
              >
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                下厨心情
              </label>
              <div className="flex gap-2">
                {['😄', '😌', '🎉', '😋', '💪'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChkMood(m)}
                    className="w-9 h-9 text-base flex items-center justify-center cursor-pointer"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: chkMood === m ? 'var(--brand-soft)' : 'var(--bg-soft)',
                      border: `var(--border-w) solid ${chkMood === m ? 'var(--brand)' : 'var(--border)'}`,
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                打卡笔记
              </label>
              <textarea
                rows={2}
                value={chkNote}
                onChange={(e) => setChkNote(e.target.value)}
                placeholder="记录今天的味道与心得…"
                className="w-full px-3 py-2 text-[13px] resize-none zf-input"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-[13.5px] zf-btn-primary cursor-pointer"
            >
              完成打卡 · 勋章进度 +1
            </button>
          </form>
        </div>
      )}

      {/* 右侧边栏抽屉 */}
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

      {/* 个性化 / 系统 AI 设置弹窗 */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialMode={settingsMode}
      />

      {/* 发布作品 / 草稿编辑弹窗 */}
      <PublishPostModal
        open={publishOpen}
        onClose={() => {
          setPublishOpen(false);
          setEditingDraft(null);
        }}
        initialDraft={editingDraft}
      />

      {/* 市集弹窗 */}
      <MarketModal open={marketOpen} onClose={() => setMarketOpen(false)} />

      {/* 动态详情弹窗 */}
      <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />
    </div>
  );
};

export default MePage;
