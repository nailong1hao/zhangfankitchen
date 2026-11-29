import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Baby,
  Bell,
  Check,
  ChevronRight,
  Clock,
  CloudRain,
  CloudSun,
  Dumbbell,
  Flame,
  MapPin,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Sun,
  Trophy,
  Wind,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FITNESS_GOAL_META, MOOD_OPTIONS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { CheckInModal } from '../components/social/CheckInModal';
import type { CreativeCategory, FitnessGoalType, MoodType, Recipe } from '../types';

type HeroMode = 'mood' | 'fitness' | 'mom' | 'novice';

const HERO_MODES: Array<{
  id: HeroMode;
  label: string;
  eyebrow: string;
  title: string;
}> = [
  { id: 'mood', label: '今日心情', eyebrow: 'DAILY MOOD CURATION', title: '今日心情食谱' },
  { id: 'fitness', label: '健身食谱', eyebrow: 'FITNESS MEAL PLANNER', title: '科学健身食谱' },
  { id: 'mom', label: '宝妈辅食', eyebrow: 'MOM & BABY KITCHEN', title: '宝妈快手辅食' },
  { id: 'novice', label: '新手快手', eyebrow: 'BEGINNER QUICK MEALS', title: '新手零翻车快手菜' },
];

type MomFilter = 'all' | 'baby' | 'soup' | 'family';
type NoviceFilter = 'all' | 'fast' | 'nofire' | 'easy';

const CITY_WEATHER_LIST: Array<{ city: string; weather: string; temp: string; icon: 'sun' | 'cloud' }> = [
  { city: '北京', weather: '晴', temp: '18°C', icon: 'sun' },
  { city: '上海', weather: '多云', temp: '21°C', icon: 'cloud' },
  { city: '杭州', weather: '秋爽', temp: '20°C', icon: 'sun' },
  { city: '成都', weather: '微风', temp: '19°C', icon: 'cloud' },
  { city: '广州', weather: '晴朗', temp: '25°C', icon: 'sun' },
  { city: '深圳', weather: '暖晴', temp: '26°C', icon: 'sun' },
];

const MOOD_ICONS: Record<MoodType, React.ReactNode> = {
  happy: <Smile size={18} strokeWidth={1.7} />,
  sad: <CloudRain size={18} strokeWidth={1.7} />,
  anxious: <Flame size={18} strokeWidth={1.7} />,
  tired: <Moon size={18} strokeWidth={1.7} />,
  calm: <Wind size={18} strokeWidth={1.7} />,
};

const CREATIVE_ENTRIES: Array<{
  no: string;
  category: CreativeCategory;
  title: string;
  subtitle: string;
  art: 'osmanthus-latte' | 'caramel-pudding' | 'fried-tomato-egg';
  badge: string;
}> = [
  {
    no: '01',
    category: 'drink',
    title: '创意饮品',
    subtitle: '5分钟特调',
    art: 'osmanthus-latte',
    badge: '免开火',
  },
  {
    no: '02',
    category: 'dessert',
    title: '创意甜品',
    subtitle: '手作慢食',
    art: 'caramel-pudding',
    badge: '免烤箱',
  },
  {
    no: '03',
    category: 'dish',
    title: '创意菜肴',
    subtitle: '家常新解',
    art: 'fried-tomato-egg',
    badge: '高人气',
  },
];

const FITNESS_GOALS: FitnessGoalType[] = ['fat-loss', 'muscle-gain', 'maintain'];

export const HomePage: React.FC = () => {
  const {
    themeId,
    currentTheme,
    themes,
    setThemeId,
    uiStyleId,
    currentUiStyle,
    uiStyles,
    setUiStyleId,
    profile,
    updateProfile,
    recipes,
    fridgeItems,
    challenges,
    seasonalDishes,
    notifications,
    markAllNotificationsRead,
    checkIns,
    navigate,
    switchTab,
    showToast,
  } = useApp();

  // 核心 4 大人群/场景模式状态：今日心情 / 健身食谱 / 宝妈辅食 / 新手快手
  const [heroMode, setHeroMode] = useState<HeroMode>('mood');
  const [selectedMood, setSelectedMood] = useState<MoodType>('happy');
  const [momFilter, setMomFilter] = useState<MomFilter>('all');
  const [noviceFilter, setNoviceFilter] = useState<NoviceFilter>('all');
  const [showCityModal, setShowCityModal] = useState(false);
  const [showAppearancePopover, setShowAppearancePopover] = useState(false);
  const [showTaskCheckInModal, setShowTaskCheckInModal] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  const activeHeroMeta = useMemo(
    () => HERO_MODES.find((m) => m.id === heroMode) ?? HERO_MODES[0],
    [heroMode]
  );

  const cycleNextHeroMode = () => {
    const idx = HERO_MODES.findIndex((m) => m.id === heroMode);
    setHeroMode(HERO_MODES[(idx + 1) % HERO_MODES.length].id);
  };

  const momRecipes = useMemo(() => {
    const base = recipes.filter(
      (r) =>
        r.audience.includes('宝宝辅食') ||
        r.spiceLevel === '不辣' ||
        r.flavors.includes('清淡')
    );
    const filtered = base.filter((r) => {
      if (momFilter === 'baby') return r.audience.includes('宝宝辅食') || r.id === 'r-pumpkin-soup' || r.id === 'r-oat-egg-plate';
      if (momFilter === 'soup') return r.cookMethod === '汤锅' || r.name.includes('汤') || r.name.includes('蒸');
      if (momFilter === 'family') return r.audience.includes('全家共享') && r.cookTime <= 25;
      return true;
    });
    const list = filtered.length > 0 ? filtered : base;
    return list.slice(0, 3);
  }, [momFilter, recipes]);

  const noviceRecipes = useMemo(() => {
    const base = recipes.filter((r) => r.difficulty === '简单' || r.audience.includes('新手小白'));
    const filtered = base.filter((r) => {
      if (noviceFilter === 'fast') return r.cookTime <= 15;
      if (noviceFilter === 'nofire') return r.cookMethod === '免开火';
      if (noviceFilter === 'easy') return r.difficulty === '简单';
      return true;
    });
    const list = filtered.length > 0 ? filtered : base;
    return list.slice(0, 3);
  }, [noviceFilter, recipes]);

  const cityWeather = useMemo(
    () => CITY_WEATHER_LIST.find((c) => c.city === profile.city) ?? CITY_WEATHER_LIST[0],
    [profile.city]
  );

  const activeMoodObj = useMemo(
    () => MOOD_OPTIONS.find((m) => m.id === selectedMood) ?? MOOD_OPTIONS[0],
    [selectedMood]
  );

  const moodRecommendations = useMemo(() => {
    const baseList = activeMoodObj.recipeIds
      .map((id) => recipes.find((r) => r.id === id))
      .filter((r): r is Recipe => Boolean(r));

    return baseList.map((recipe) => {
      let score = 91;
      const reasons: string[] = [];

      const hasDislike = profile.dislikes.some((d) =>
        recipe.ingredients.some((ing) => ing.name.includes(d) || d.includes(ing.name))
      );
      if (!hasDislike && profile.dislikes.length > 0) {
        score += 4;
        reasons.push('已避忌口');
      }

      if (
        recipe.spiceLevel === profile.spiceLevel ||
        (profile.spiceLevel === '微辣' && recipe.spiceLevel === '不辣')
      ) {
        score += 3;
      }

      if (
        (profile.dietGoal === '减脂轻食' && recipe.calories <= 350) ||
        (profile.dietGoal === '增肌高蛋白' && recipe.protein >= 25)
      ) {
        score += 2;
        reasons.push('合你目标');
      }

      if (reasons.length === 0) {
        reasons.push(`${recipe.cookTime}分钟快手`);
      }

      return {
        recipe,
        matchPercent: Math.min(99, score),
        badgeText: reasons[0],
      };
    });
  }, [activeMoodObj, profile.dietGoal, profile.dislikes, profile.spiceLevel, recipes]);

  const featuredChallenge = useMemo(
    () => challenges.find((c) => c.isOfficial) ?? challenges[0],
    [challenges]
  );

  const expiringCount = useMemo(
    () => fridgeItems.filter((item) => item.remainingDays <= 2).length,
    [fridgeItems]
  );

  const latestNotice = useMemo(
    () => notifications.find((n) => !n.read) ?? notifications[0],
    [notifications]
  );

  const handleSelectCity = (city: string) => {
    updateProfile({ city });
    setShowCityModal(false);
    showToast(`已切换城市至「${city}」，同步更新时令指南`, 'success');
  };

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      {/* 顶栏：报头式天气 + IP 城市切换 + 外观快捷切换（3 风格 × 4 色盘） */}
      <header
        className="pt-safe px-4 pb-3 flex items-center justify-between gap-2 border-b relative"
        style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {/* 天气读数 */}
          <div
            className="flex items-center gap-1.5 text-[12px] font-semibold zf-num shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            {cityWeather.icon === 'sun' ? (
              <Sun size={14} strokeWidth={1.8} style={{ color: 'var(--brand)' }} />
            ) : (
              <CloudSun size={14} strokeWidth={1.8} style={{ color: 'var(--brand)' }} />
            )}
            <span>
              {cityWeather.weather} {cityWeather.temp}
            </span>
          </div>

          <span className="h-3.5 w-px shrink-0" style={{ backgroundColor: 'var(--border-strong)' }} />

          {/* IP 城市切换按钮 */}
          <button
            type="button"
            onClick={() => setShowCityModal(true)}
            className="zf-chip px-2 py-1 text-[11px] font-semibold cursor-pointer truncate"
            style={{ color: 'var(--brand-strong)' }}
          >
            <MapPin size={11} strokeWidth={2} />
            <span>IP: {profile.city}</span>
            <ArrowLeftRight size={10} className="opacity-70" />
          </button>
        </div>

        {/* 右侧：界面风格 & 冷暖色盘双维快捷切换触发器 */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowAppearancePopover((v) => !v)}
            className="zf-btn-secondary px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] cursor-pointer"
            aria-label="切换界面风格与主题色盘"
          >
            <span
              className="w-2.5 h-2.5 shrink-0"
              style={{
                backgroundColor: currentTheme.preview.brand,
                borderRadius: 'var(--r-chip)',
              }}
            />
            <span className="font-semibold hidden min-[360px]:inline">
              {currentUiStyle.name.slice(0, 2)}
            </span>
            <SlidersHorizontal size={12} style={{ color: 'var(--text-secondary)' }} />
          </button>

          {/* 3 种界面风格 + 4 套冷暖色盘快捷浮层 */}
          {showAppearancePopover && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowAppearancePopover(false)}
              />
              <div className="zf-modal absolute right-0 top-10 z-40 w-[272px] p-3.5 space-y-3 animate-zf-pop">
                {/* 界面风格 3 选 1 */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      界面风格
                    </span>
                    <span className="zf-eyebrow text-[9px]">{currentUiStyle.enName}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {uiStyles.map((st) => {
                      const active = st.id === uiStyleId;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setUiStyleId(st.id);
                            showToast(`已切换为「${st.name}」`, 'success');
                          }}
                          className={`py-1.5 px-1 text-[11px] font-semibold justify-center cursor-pointer ${
                            active ? 'zf-chip-active' : 'zf-chip'
                          }`}
                        >
                          {st.name.replace('风', '')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 冷暖色盘 4 选 1 */}
                <div className="pt-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      冷暖色盘
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {currentTheme.toneLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {themes.map((t) => {
                      const active = t.id === themeId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setThemeId(t.id);
                            showToast(`已切换至「${t.toneLabel} · ${t.name}」`, 'success');
                          }}
                          className="flex items-center justify-between px-2 py-1.5 text-left transition-colors cursor-pointer border"
                          style={{
                            backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                            borderColor: active ? 'var(--brand)' : 'var(--border)',
                            borderRadius: 'var(--r-btn)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-3 h-3 shrink-0"
                              style={{
                                backgroundColor: t.preview.brand,
                                borderRadius: 'var(--r-chip)',
                              }}
                            />
                            <div className="min-w-0">
                              <div
                                className="text-[11px] font-bold truncate"
                                style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                              >
                                {t.name}
                              </div>
                              <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                                {t.toneLabel}
                              </div>
                            </div>
                          </div>
                          {active && <Check size={12} style={{ color: 'var(--brand)' }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="px-4 pt-4 space-y-5">
        {/* 核心多人群模式卡片：今日心情 / 健身食谱 / 宝妈辅食 / 新手快手 */}
        <section className="zf-card p-4 transition-all duration-200">
          {/* 卡片头部 + 右上角循环切换按钮 */}
          <div className="flex items-start justify-between gap-2 pb-2.5 mb-3 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow mb-0.5">{activeHeroMeta.eyebrow}</div>
              <div className="flex items-center gap-1.5">
                {heroMode === 'fitness' && <Dumbbell size={16} strokeWidth={1.8} style={{ color: 'var(--brand)' }} />}
                {heroMode === 'mom' && <Baby size={16} strokeWidth={1.8} style={{ color: 'var(--brand)' }} />}
                {heroMode === 'novice' && <Sparkles size={16} strokeWidth={1.8} style={{ color: 'var(--brand)' }} />}
                <h1 className="zf-display text-[20px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                  {activeHeroMeta.title}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={cycleNextHeroMode}
              className="zf-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold shrink-0 cursor-pointer"
              style={{ color: 'var(--brand-strong)', borderColor: 'var(--brand)' }}
            >
              <RefreshCw size={12} />
              <span>换人群</span>
            </button>
          </div>

          {/* 4 大人群/场景快捷切换条 */}
          <div className="grid grid-cols-4 gap-1.5 mb-3.5">
            {HERO_MODES.map((m) => {
              const active = heroMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setHeroMode(m.id)}
                  className={`py-1.5 px-1 text-[11px] font-semibold text-center truncate cursor-pointer transition-colors ${
                    active ? 'zf-chip-active' : 'zf-chip'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* 模式 A：今日心情 + 3 列推荐食谱 */}
          {heroMode === 'mood' && (
            <div key="mode-mood" className="animate-zf-pop space-y-3.5">
              {/* 5 个克制线性图标情感选择器 */}
              <div className="grid grid-cols-5 gap-1.5">
                {MOOD_OPTIONS.map((mood) => {
                  const active = selectedMood === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => setSelectedMood(mood.id)}
                      className="flex flex-col items-center justify-center py-2.5 px-1 transition-all duration-150 cursor-pointer border"
                      style={{
                        backgroundColor: active ? 'var(--brand)' : 'var(--bg-soft)',
                        borderColor: active ? 'var(--brand-strong)' : 'var(--border)',
                        borderRadius: 'var(--r-btn)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {MOOD_ICONS[mood.id]}
                      <span className="text-[11px] font-semibold mt-1.5 leading-none">
                        {mood.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 编辑手记式慰藉语 */}
              <div
                className="px-3 py-2 text-[12px] leading-relaxed border-l-2"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--brand)',
                  color: 'var(--text-secondary)',
                  borderRadius: '0 var(--r-chip) var(--r-chip) 0',
                }}
              >
                {activeMoodObj.comfortText}
              </div>

              {/* 心情匹配推荐食谱 3 列画报卡 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    心情匹配推荐
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    适配「{profile.spiceLevel} · {profile.saltLevel}」
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {moodRecommendations.map(({ recipe, matchPercent, badgeText }) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                      className="text-left overflow-hidden transition-opacity active:opacity-80 flex flex-col cursor-pointer border"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--r-media)',
                      }}
                    >
                      <div className="relative">
                        <FoodArt kind={recipe.art} className="w-full h-20" rounded="rounded-none" />
                        <span
                          className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] font-bold zf-num text-white"
                          style={{
                            backgroundColor: 'var(--surface-contrast)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {matchPercent}%
                        </span>
                      </div>
                      <div className="p-2 flex-1 flex flex-col justify-between">
                        <div
                          className="text-[12px] font-bold leading-snug line-clamp-2"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {recipe.name}
                        </div>
                        <div className="mt-1.5 pt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border)' }}>
                          <div
                            className="text-[9.5px] font-semibold truncate"
                            style={{ color: 'var(--brand-strong)' }}
                          >
                            {badgeText}
                          </div>
                          <div
                            className="flex items-center justify-between text-[10px] zf-num"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <span className="flex items-center gap-0.5">
                              <Clock size={9} /> {recipe.cookTime}m
                            </span>
                            <span>{recipe.calories}kcal</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 模式 B：健身食谱（减脂 / 增肌塑形 / 维持 3 张结构化大卡） */}
          {heroMode === 'fitness' && (
            <div key="mode-fitness" className="animate-zf-pop space-y-2.5">
              {FITNESS_GOALS.map((goal, idx) => {
                const meta = FITNESS_GOAL_META[goal];
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => navigate({ name: 'fitness-plan', goal })}
                    className="w-full text-left p-3 flex items-center gap-3 active:opacity-85 transition-opacity cursor-pointer border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <FoodArt
                      kind={meta.art}
                      className="w-20 h-[72px] shrink-0"
                      rounded="rounded-[var(--r-media)]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] zf-num font-bold" style={{ color: 'var(--text-muted)' }}>
                          0{idx + 1}
                        </span>
                        <span className="zf-display text-[16px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          {meta.shortTitle}
                        </span>
                        <span className="zf-chip px-1.5 py-0.5 text-[10px] font-semibold">
                          {meta.badge}
                        </span>
                      </div>
                      <div
                        className="text-[12px] font-semibold mt-1 zf-num"
                        style={{ color: 'var(--brand-strong)' }}
                      >
                        {meta.targetKcal}
                      </div>
                      <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                        {meta.subtitle}
                      </p>
                    </div>
                    <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} className="shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* 模式 C：宝妈辅食（嫩滑少盐 · 大人宝宝同享） */}
          {heroMode === 'mom' && (
            <div key="mode-mom" className="animate-zf-pop space-y-3">
              <div
                className="px-3 py-2 text-[12px] leading-relaxed border-l-2"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--brand)',
                  color: 'var(--text-secondary)',
                  borderRadius: '0 var(--r-chip) var(--r-chip) 0',
                }}
              >
                严选温和少盐、易咀嚼好消化的营养搭配，一份备菜满足宝宝辅食与全家餐桌。
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: '全部优选' },
                    { id: 'baby', label: '嫩滑辅食' },
                    { id: 'soup', label: '营养蒸炖' },
                    { id: 'family', label: '全家快手' },
                  ] as Array<{ id: MomFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMomFilter(item.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                      momFilter === item.id ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {momRecipes.map((recipe) => (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                    className="w-full text-left p-2.5 flex items-center gap-3 active:opacity-85 transition-opacity cursor-pointer border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <FoodArt
                      kind={recipe.art}
                      className="w-16 h-16 shrink-0"
                      rounded="rounded-[var(--r-media)]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="zf-display text-[14.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {recipe.name}
                        </span>
                        <span
                          className="text-[9.5px] font-semibold px-1.5 py-0.5 shrink-0"
                          style={{
                            backgroundColor: 'var(--success-soft)',
                            color: 'var(--success)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          少盐温和
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                        {recipe.subtitle}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-[10.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                        <span className="flex items-center gap-0.5">
                          <Clock size={10} /> {recipe.cookTime} 分钟
                        </span>
                        <span>蛋白 {recipe.protein}g</span>
                        <span>{recipe.cookMethod}</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ color: 'var(--text-muted)' }} className="shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 模式 D：新手快手（15分钟零翻车 · 瓷勺定量） */}
          {heroMode === 'novice' && (
            <div key="mode-novice" className="animate-zf-pop space-y-3">
              <div
                className="px-3 py-2 text-[12px] leading-relaxed border-l-2"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--brand)',
                  color: 'var(--text-secondary)',
                  borderRadius: '0 var(--r-chip) var(--r-chip) 0',
                }}
              >
                全流程不跳步、告别「少许盐」，每道菜均支持按人数自动换算瓷勺用量与语音防油溅提醒。
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: '新手必练' },
                    { id: 'fast', label: '15分钟内' },
                    { id: 'nofire', label: '免开火' },
                    { id: 'easy', label: '零翻车入门' },
                  ] as Array<{ id: NoviceFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNoviceFilter(item.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                      noviceFilter === item.id ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {noviceRecipes.map((recipe) => (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                    className="text-left overflow-hidden transition-opacity active:opacity-80 flex flex-col cursor-pointer border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--r-media)',
                    }}
                  >
                    <div className="relative">
                      <FoodArt kind={recipe.art} className="w-full h-20" rounded="rounded-none" />
                      <span
                        className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] font-bold text-white"
                        style={{
                          backgroundColor: 'var(--brand)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {recipe.difficulty}
                      </span>
                    </div>
                    <div className="p-2 flex-1 flex flex-col justify-between">
                      <div
                        className="text-[12px] font-bold leading-snug line-clamp-2"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {recipe.name}
                      </div>
                      <div className="mt-1.5 pt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border)' }}>
                        <div className="text-[9.5px] font-semibold truncate" style={{ color: 'var(--brand-strong)' }}>
                          {recipe.cookMethod} · 瓷勺定量
                        </div>
                        <div
                          className="flex items-center justify-between text-[10px] zf-num"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span className="flex items-center gap-0.5">
                            <Clock size={9} /> {recipe.cookTime}m
                          </span>
                          <span>{recipe.calories}kcal</span>
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 今日任务 + 秋日美食大赛 */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="zf-eyebrow">DAILY TASK & CONTEST</span>
            <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
              累计打卡 {checkIns.length} 次
            </span>
          </div>

          {/* 今日厨房微任务 */}
          <div className="zf-card p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--r-btn)',
                  color: 'var(--brand-strong)',
                }}
              >
                <Trophy size={16} strokeWidth={1.8} />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  今日厨房小任务
                </div>
                <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                  {expiringCount > 0
                    ? `冰箱有 ${expiringCount} 样临期食材待消耗，优先搭配零浪费`
                    : '尝试一道 15 分钟新手快手菜并完成打卡'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTaskCheckInModal(true)}
              className="zf-btn-primary px-3 py-1.5 text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              去完成
            </button>
          </div>

          {/* 秋日美食大赛横幅 */}
          {featuredChallenge && (
            <button
              type="button"
              onClick={() => navigate({ name: 'challenge' })}
              className="zf-card w-full text-left p-3.5 flex items-center gap-3.5 active:opacity-90 transition-opacity cursor-pointer"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="zf-chip-active px-1.5 py-0.5 text-[9.5px] font-semibold">
                    {featuredChallenge.tag}
                  </span>
                  <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                    {featuredChallenge.endDate}
                  </span>
                </div>
                <div className="zf-display text-[16px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {featuredChallenge.title}
                </div>
                <p className="text-[11px] mt-0.5 line-clamp-1 zf-num" style={{ color: 'var(--text-secondary)' }}>
                  {featuredChallenge.participants.toLocaleString()} 人参与 · 赢定制珐琅炖锅
                </p>
                <div
                  className="inline-flex items-center gap-0.5 mt-2 text-[11px] font-semibold"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  进入挑战广场 <ChevronRight size={13} />
                </div>
              </div>
              <FoodArt
                kind={featuredChallenge.art}
                className="w-24 h-20 shrink-0"
                rounded="rounded-[var(--r-media)]"
                showSteam
              />
            </button>
          )}
        </section>

        {/* 创意灵感工坊（3 入口） */}
        <section className="space-y-2.5">
          <div className="flex items-end justify-between">
            <div>
              <div className="zf-eyebrow">CREATIVE LAB</div>
              <h2 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                创意灵感工坊
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate({ name: 'creative', initialCategory: 'drink' })}
              className="text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer"
              style={{ color: 'var(--brand-strong)' }}
            >
              全部配方 <ChevronRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {CREATIVE_ENTRIES.map((entry) => (
              <button
                key={entry.category}
                type="button"
                onClick={() => navigate({ name: 'creative', initialCategory: entry.category })}
                className="zf-card p-2 text-left flex flex-col active:opacity-85 transition-opacity cursor-pointer"
              >
                <div className="relative">
                  <FoodArt kind={entry.art} className="w-full h-20" rounded="rounded-[var(--r-media)]" />
                  <span
                    className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-semibold border"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    {entry.badge}
                  </span>
                </div>
                <div className="mt-2 pt-1.5 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      {entry.title}
                    </span>
                    <span className="text-[9.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                      {entry.no}
                    </span>
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {entry.subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 时令吃点啥 横卡 */}
        <section>
          <button
            type="button"
            onClick={() => navigate({ name: 'seasonal' })}
            className="zf-card w-full text-left p-3.5 flex items-center gap-3.5 active:opacity-90 transition-opacity cursor-pointer"
          >
            <div className="grid grid-cols-2 gap-1 w-20 h-20 shrink-0">
              {seasonalDishes.slice(0, 4).map((sd) => (
                <FoodArt key={sd.id} kind={sd.art} className="w-full h-full" rounded="rounded-[var(--r-chip)]" />
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="zf-eyebrow" style={{ color: 'var(--brand-strong)' }}>
                  SEASONAL GUIDE
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  自己做 / 去哪吃
                </span>
              </div>
              <div className="zf-display text-[16px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {profile.city}秋日吃点啥
              </div>
              <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                迁西板栗烧鸡、桂花酒酿小圆子等 {seasonalDishes.length} 道时令风味
              </p>
            </div>
            <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} className="shrink-0" />
          </button>
        </section>

        {/* 底部可关闭的好友互动通知条 */}
        {!noticeDismissed && latestNotice && (
          <div className="zf-card px-3.5 py-2.5 flex items-center gap-2.5 animate-zf-pop">
            <button
              type="button"
              onClick={() => {
                markAllNotificationsRead();
                switchTab('community');
              }}
              className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div
                className="w-8 h-8 flex items-center justify-center shrink-0 relative border"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--r-btn)',
                  color: 'var(--brand-strong)',
                }}
              >
                <Bell size={14} strokeWidth={1.8} />
                <span
                  className="absolute -top-1 -right-1 w-2 h-2 rounded-full"
                  style={{ backgroundColor: 'var(--danger)' }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {latestNotice.fromUser}
                  </span>
                  <span className="zf-num" style={{ color: 'var(--text-muted)' }}>
                    {latestNotice.time}
                  </span>
                </div>
                <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {latestNotice.action} {latestNotice.targetTitle}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setNoticeDismissed(true)}
              className="w-7 h-7 flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-muted)',
                borderRadius: 'var(--r-btn)',
              }}
              aria-label="关闭通知条"
            >
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* 城市切换弹层 */}
      {showCityModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4 animate-zf-fade"
          onClick={() => setShowCityModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[360px] p-5 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-3.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="zf-eyebrow">LOCATION</div>
                <h3 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  切换当前所在城市
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCityModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CITY_WEATHER_LIST.map((item) => {
                const active = profile.city === item.city;
                return (
                  <button
                    key={item.city}
                    type="button"
                    onClick={() => handleSelectCity(item.city)}
                    className="p-3 text-left flex items-center justify-between border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                      borderColor: active ? 'var(--brand)' : 'var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <div>
                      <div
                        className="text-[13.5px] font-bold"
                        style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                      >
                        {item.city}
                      </div>
                      <div className="text-[11px] mt-0.5 zf-num" style={{ color: 'var(--text-secondary)' }}>
                        {item.weather} · {item.temp}
                      </div>
                    </div>
                    {active && <Check size={15} style={{ color: 'var(--brand)' }} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* 今日厨房任务打卡弹窗（与个人主页共用） */}
      <CheckInModal
        open={showTaskCheckInModal}
        onClose={() => setShowTaskCheckInModal(false)}
        taskHint={
          expiringCount > 0
            ? `今日任务：优先消耗冰箱中 ${expiringCount} 样临期食材，拍下成品完成打卡！`
            : '今日任务：完成一道家常快手菜并上传食物照片打卡，点亮下厨勋章！'
        }
      />
    </div>
  );
};

export default HomePage;
