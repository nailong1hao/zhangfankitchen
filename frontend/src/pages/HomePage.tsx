import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  Clock,
  CloudSun,
  Dumbbell,
  Flame,
  Hand,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MOOD_OPTIONS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import {
  MoodFaceIcon,
  getMoodVisualMeta,
} from '../components/common/MoodFaceIcon';
import type { FitnessGoalType, MoodType, Recipe, RouteView } from '../types';

const CITY_WEATHER_MAP: Record<
  string,
  { weather: string; temp: string; seasonNote: string; icon: 'sun' | 'cloud' }
> = {
  北京: { weather: '晴', temp: '18°C', seasonNote: '秋高气爽', icon: 'sun' },
  上海: { weather: '多云', temp: '21°C', seasonNote: '微凉舒适', icon: 'cloud' },
  杭州: { weather: '秋爽', temp: '20°C', seasonNote: '满城桂香', icon: 'sun' },
  成都: { weather: '微风', temp: '19°C', seasonNote: '温润宜人', icon: 'cloud' },
  广州: { weather: '晴朗', temp: '25°C', seasonNote: '清爽微暖', icon: 'sun' },
  深圳: { weather: '暖晴', temp: '26°C', seasonNote: '阳光明媚', icon: 'sun' },
  南京: { weather: '晴', temp: '19°C', seasonNote: '梧桐秋意', icon: 'sun' },
  重庆: { weather: '阴转晴', temp: '20°C', seasonNote: '烟火巴渝', icon: 'cloud' },
  西安: { weather: '晴', temp: '17°C', seasonNote: '古都微凉', icon: 'sun' },
  武汉: { weather: '多云', temp: '20°C', seasonNote: '江城爽朗', icon: 'cloud' },
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return '早安，开启元气一餐';
  if (hour < 14) return '午安，中午吃点好的';
  if (hour < 18) return '下午好，给自己一点温柔补给';
  return '晚上好，认真过好今晚这一餐';
}

interface CarouselSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  bgTone: string;
  gradientFrom: string;
  badgeBg: string;
  badgeText: string;
  ctaBg: string;
  ctaText: string;
  route: RouteView;
}

export const HomePage: React.FC = () => {
  const {
    profile,
    recipes,
    fridgeItems,
    recentRecipeIds,
    checkIns,
    getFridgeMatchForRecipe,
    selectedMoodId,
    setSelectedMoodId,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    gestureEnabled,
    setGestureEnabled,
    navigate,
    showToast,
  } = useApp();

  const [carouselIndex, setCarouselIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [showNotifSheet, setShowNotifSheet] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const pointerDraggedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const autoplayTimerRef = useRef<number | null>(null);

  const clearResumeTimer = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  const scheduleCarouselResume = () => {
    clearResumeTimer();
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      setCarouselPaused(false);
    }, 1800);
  };

  useEffect(() => {
    return () => {
      clearResumeTimer();
      if (autoplayTimerRef.current !== null) {
        window.clearInterval(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }
    };
  }, []);

  const cityWeather = useMemo(
    () =>
      CITY_WEATHER_MAP[profile.city] ?? {
        weather: '晴',
        temp: '20°C',
        seasonNote: '时令正好',
        icon: 'sun' as const,
      },
    [profile.city]
  );

  // 3 大核心特色轮播：美食大赛/挑战、今日吃点啥·城市时令、创意厨房
  const carouselSlides = useMemo<CarouselSlide[]>(
    () => [
      {
        id: 'slide-challenge',
        badge: '秋日限定 · 挑战赛',
        title: '美食大赛 & 今日挑战',
        subtitle: '做一道拿手菜打卡参赛，晒出你的烟火味',
        ctaLabel: '立即参与',
        image: '/assets/chef/autumn_food_contest_banner_1796654603146.jpg',
        bgTone: '#EED9C0',
        gradientFrom: '#EED9C0',
        badgeBg: 'rgba(248, 240, 229, 0.92)',
        badgeText: '#8D6540',
        ctaBg: '#E99A68',
        ctaText: '#42483F',
        route: { name: 'challenge' },
      },
      {
        id: 'slide-seasonal',
        badge: `${profile.city} · ${cityWeather.seasonNote}`,
        title: `${profile.city}今日吃点啥`,
        subtitle: '当季时令风味推荐 · 自己下厨或寻同城好店',
        ctaLabel: '看时令推荐',
        image: '/assets/chef/sugar_roasted_chestnuts_1796654605210.jpg',
        bgTone: '#E4ECD9',
        gradientFrom: '#E4ECD9',
        badgeBg: 'rgba(250, 250, 246, 0.92)',
        badgeText: '#5B7350',
        ctaBg: '#91A982',
        ctaText: '#FFFFFF',
        route: { name: 'seasonal' },
      },
      {
        id: 'slide-creative',
        badge: '饮品 · 甜品 · 菜肴',
        title: '创意厨房灵感馆',
        subtitle: '5 分钟特调饮品、免烤甜品与家常新做法',
        ctaLabel: '逛创意厨房',
        image: '/assets/chef/creative_pear_drink_1796654603093.jpg',
        bgTone: '#EFE4D6',
        gradientFrom: '#EFE4D6',
        badgeBg: 'rgba(255, 252, 247, 0.92)',
        badgeText: '#7D5C43',
        ctaBg: '#E99A68',
        ctaText: '#42483F',
        route: { name: 'creative', initialCategory: 'drink' },
      },
    ],
    [cityWeather.seasonNote, profile.city]
  );

  // 自动轮播（每 4 秒切换，悬停、拖拽或手动点击暂停时停止）
  const isCarouselStopped = carouselPaused || manualPaused;
  useEffect(() => {
    if (autoplayTimerRef.current !== null) {
      window.clearInterval(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }
    if (isCarouselStopped || carouselSlides.length <= 1) return;
    autoplayTimerRef.current = window.setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselSlides.length);
    }, 4000);
    return () => {
      if (autoplayTimerRef.current !== null) {
        window.clearInterval(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }
    };
  }, [isCarouselStopped, carouselSlides.length]);

  const activeMoodOption = useMemo(
    () => MOOD_OPTIONS.find((m) => m.id === selectedMoodId) ?? MOOD_OPTIONS[0],
    [selectedMoodId]
  );

  // 当前心情对应的快捷食谱推荐
  const moodQuickRecipe = useMemo<Recipe | null>(() => {
    const preferred = activeMoodOption.recipeIds
      .map((id) => recipes.find((r) => r.id === id))
      .find((r): r is Recipe => Boolean(r));
    if (preferred) return preferred;
    return recipes.find((r) => r.moods.includes(selectedMoodId)) ?? recipes[0] ?? null;
  }, [activeMoodOption, recipes, selectedMoodId]);

  // 个性化每日推荐（综合口味偏好、饮食目标、历史做菜/浏览、冰箱食材与今日心情）
  const personalizedDishes = useMemo(() => {
    const cookedIds = new Set(checkIns.map((c) => c.recipeId));
    const recentSet = new Set(recentRecipeIds);

    const scored = recipes.map((recipe, idx) => {
      let score = 75;
      let reason = `${recipe.cookTime} 分钟快手`;

      if (recipe.moods.includes(selectedMoodId)) {
        score += 12;
        reason = `贴合「${activeMoodOption.label}」心情`;
      }

      const fridgeMatch = getFridgeMatchForRecipe(recipe);
      if (fridgeMatch.matched.length > 0) {
        score += Math.min(14, fridgeMatch.matched.length * 6);
        reason = `冰箱有${fridgeMatch.matched.slice(0, 2).join('、')}`;
      }

      if (
        (profile.dietGoal === '减脂轻食' && recipe.calories <= 360) ||
        (profile.dietGoal === '增肌高蛋白' && recipe.protein >= 24) ||
        (profile.dietGoal === '重口解馋' && recipe.spiceLevel !== '不辣')
      ) {
        score += 10;
        reason = `匹配「${profile.dietGoal}」`;
      }

      if (recipe.spiceLevel === profile.spiceLevel) {
        score += 5;
      }

      if (cookedIds.has(recipe.id)) {
        score += 4;
      } else if (recentSet.has(recipe.id)) {
        score += 3;
      }

      const hasDislike = profile.dislikes.some((d) =>
        recipe.ingredients.some((ing) => ing.name.includes(d) || d.includes(ing.name))
      );
      if (hasDislike) {
        score -= 25;
      }

      const jitter = ((idx * 13 + shuffleSeed * 7) % Math.max(1, recipes.length)) * 1.1;
      return {
        recipe,
        score: score + jitter,
        reason,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, Math.min(9, scored.length));
    const offset = shuffleSeed > 0 ? (shuffleSeed * 3) % Math.max(1, pool.length) : 0;
    const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
    return rotated.slice(0, 3);
  }, [
    activeMoodOption.label,
    checkIns,
    getFridgeMatchForRecipe,
    profile.dietGoal,
    profile.dislikes,
    profile.spiceLevel,
    recentRecipeIds,
    recipes,
    selectedMoodId,
    shuffleSeed,
  ]);

  const handleSelectMood = (moodId: MoodType) => {
    setSelectedMoodId(moodId);
  };

  const handleToggleGesture = () => {
    const next = !gestureEnabled;
    setGestureEnabled(next);
    showToast(next ? '已开启隔空手势控屏' : '已关闭隔空手势控屏', next ? 'success' : 'info');
  };

  const handleBannerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    clearResumeTimer();
    setCarouselPaused(true);
    touchStartXRef.current = e.clientX;
    pointerDraggedRef.current = false;
  };

  const handleBannerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null) return;
    if (Math.abs(e.clientX - touchStartXRef.current) > 12) {
      pointerDraggedRef.current = true;
    }
  };

  const handleBannerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (touchStartXRef.current !== null) {
      const dx = e.clientX - touchStartXRef.current;
      if (Math.abs(dx) >= 36) {
        setCarouselIndex((prev) =>
          dx < 0
            ? (prev + 1) % carouselSlides.length
            : (prev - 1 + carouselSlides.length) % carouselSlides.length
        );
      }
    }
    touchStartXRef.current = null;
    scheduleCarouselResume();
  };

  const handleBannerPointerCancel = () => {
    touchStartXRef.current = null;
    pointerDraggedRef.current = false;
    scheduleCarouselResume();
  };

  const fitnessGoal: FitnessGoalType =
    profile.dietGoal === '增肌高蛋白'
      ? 'muscle-gain'
      : profile.dietGoal === '减脂轻食'
        ? 'fat-loss'
        : 'maintain';

  const currentSlide = carouselSlides[carouselIndex % carouselSlides.length];

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAF6]">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24">
        <div className="px-4 pt-safe space-y-3">
          {/* 1. 顶部栏：品牌问候 + 城市切换胶囊 + 隔空手势状态 + 通知铃铛 */}
          <header className="pt-0.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[20px] font-bold tracking-tight text-[#42483F] leading-tight">
                  掌饭小厨
                </h1>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'city-picker' })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                  aria-label="切换城市"
                >
                  <MapPin className="w-3 h-3 text-[#E99A68] shrink-0" strokeWidth={2.2} />
                  <span className="max-w-[60px] truncate">{profile.city}</span>
                  <span className="text-[#8A9185] font-normal">·</span>
                  {cityWeather.icon === 'sun' ? (
                    <Sun className="w-3 h-3 text-[#D88246] shrink-0" />
                  ) : (
                    <CloudSun className="w-3 h-3 text-[#6E8760] shrink-0" />
                  )}
                  <span className="zf-num text-[10.5px]">{cityWeather.temp}</span>
                </button>
              </div>
              <p className="text-[11.5px] text-[#8A9185] mt-0.5 truncate">{getTimeGreeting()}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleGesture}
                aria-pressed={gestureEnabled}
                aria-label="切换隔空手势控屏"
                title={gestureEnabled ? '隔空手势已开启' : '开启隔空手势'}
                className={`h-8 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-all cursor-pointer ${
                  gestureEnabled
                    ? 'bg-[#91A982] text-white shadow-xs'
                    : 'bg-white border border-[#E8EFE3] text-[#687063] hover:bg-[#E8EFE3]/60'
                }`}
              >
                <Hand className="w-3.5 h-3.5" strokeWidth={2} />
                <span className="hidden min-[360px]:inline">手势</span>
              </button>

              <button
                type="button"
                onClick={() => setShowNotifSheet((v) => !v)}
                className="relative w-8 h-8 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] flex items-center justify-center text-[#42483F] transition-colors cursor-pointer active:scale-95"
                aria-label="消息通知"
              >
                <Bell className="w-4 h-4" strokeWidth={2} />
                {profile.privacyPrefs?.dmAlerts !== false && unreadNotificationCount > 0 && (
                  <span
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E99A68] ring-2 ring-[#E8EFE3]"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </header>

          {/* 2. 今日心情（置顶紧凑展示：手绘表情选择 + 温暖食谱直达） */}
          <section
            aria-label="今日心情"
            className="bg-[#E8EFE3] rounded-[20px] px-3 py-2.5 border border-[#91A982]/15 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[14.5px] font-bold text-[#42483F]">今日心情</h2>
                <span className="text-[10.5px] font-semibold text-[#5B7350] bg-white/80 px-2 py-0.5 rounded-full">
                  {activeMoodOption.label}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {MOOD_OPTIONS.map((mood) => {
                const isSelected = selectedMoodId === mood.id;
                const meta = getMoodVisualMeta(mood.id);
                return (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => handleSelectMood(mood.id)}
                    className="flex flex-col items-center justify-center py-0.5 cursor-pointer group focus:outline-none"
                    aria-pressed={isSelected}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
                        isSelected
                          ? 'scale-105 shadow-sm ring-2 ring-[#91A982] ring-offset-2 ring-offset-[#E8EFE3]'
                          : 'group-hover:scale-105 opacity-90'
                      }`}
                      style={{ backgroundColor: meta.circleBg }}
                    >
                      <MoodFaceIcon mood={mood.id} className="w-5.5 h-5.5" />
                    </div>
                    <span
                      className={`text-[11px] mt-1 transition-colors ${
                        isSelected
                          ? 'font-bold text-[#42483F]'
                          : 'font-medium text-[#687063]'
                      }`}
                    >
                      {mood.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 心情食谱轻推荐条 */}
            {moodQuickRecipe && (
              <div className="bg-white/90 rounded-[14px] px-2.5 py-2 flex items-center justify-between gap-2 border border-white">
                <div className="min-w-0 flex-1 flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-[#A45D41] bg-[#F7EFE8] px-1.5 py-0.5 rounded-md shrink-0">
                    应景推荐
                  </span>
                  <span className="text-[12px] font-bold text-[#42483F] truncate">
                    {moodQuickRecipe.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate({ name: 'recipe-learn', recipeId: moodQuickRecipe.id })
                  }
                  className="px-2.5 py-1 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0 cursor-pointer transition-colors"
                >
                  <span>去学做</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </section>

          {/* 3. 三大特色板块自动轮播（美食大赛/挑战 · 城市时令 · 创意厨房，支持一键暂停/继续） */}
          <section
            aria-label="精选活动与特色板块"
            className="space-y-1.5"
            onMouseEnter={() => {
              clearResumeTimer();
              setCarouselPaused(true);
            }}
            onMouseLeave={() => {
              clearResumeTimer();
              setCarouselPaused(false);
            }}
          >
            <div className="relative rounded-[20px] overflow-hidden h-[142px] shadow-[0_6px_18px_rgba(66,72,63,0.08)] group select-none transition-colors duration-300" style={{ backgroundColor: currentSlide.bgTone }}>
              <div
                onPointerDown={handleBannerPointerDown}
                onPointerMove={handleBannerPointerMove}
                onPointerUp={handleBannerPointerUp}
                onPointerCancel={handleBannerPointerCancel}
                onClick={() => {
                  if (pointerDraggedRef.current) return;
                  navigate(currentSlide.route);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(currentSlide.route);
                  }
                }}
                className="relative w-full h-full cursor-pointer"
              >
                <img
                  key={currentSlide.id}
                  src={currentSlide.image}
                  alt={currentSlide.title}
                  draggable={false}
                  className="absolute right-0 top-0 h-full w-[66%] object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] animate-zf-fade"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(90deg, ${currentSlide.gradientFrom} 0%, ${currentSlide.gradientFrom}F2 44%, transparent 100%)`,
                  }}
                  aria-hidden="true"
                />

                <div className="relative z-10 h-full flex flex-col justify-center items-start px-3.5 py-3 max-w-[66%]">
                  <span
                    className="inline-block text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: currentSlide.badgeBg,
                      color: currentSlide.badgeText,
                    }}
                  >
                    {currentSlide.badge}
                  </span>
                  <h2 className="text-[18.5px] font-bold text-[#42483F] mt-1 leading-tight tracking-tight">
                    {currentSlide.title}
                  </h2>
                  <p className="text-[11px] text-[#5C584F] mt-0.5 line-clamp-2 leading-snug">
                    {currentSlide.subtitle}
                  </p>
                  <span
                    className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold px-3 py-1 rounded-full shadow-xs transition-transform group-hover:translate-x-0.5"
                    style={{
                      backgroundColor: currentSlide.ctaBg,
                      color: currentSlide.ctaText,
                    }}
                  >
                    <span>{currentSlide.ctaLabel}</span>
                    <ArrowRight className="w-3 h-3" strokeWidth={2.3} />
                  </span>
                </div>
              </div>

              {/* 右上角点击暂停/继续轮播按钮（独立兄弟按钮，避免嵌套交互控件） */}
              <button
                type="button"
                onClick={() => setManualPaused((prev) => !prev)}
                aria-pressed={manualPaused}
                aria-label={manualPaused ? '继续自动轮播' : '暂停自动轮播'}
                className="absolute top-2.5 right-2.5 z-20 px-2 py-1 rounded-full bg-[#42483F]/65 hover:bg-[#42483F]/80 text-white text-[10.5px] font-medium backdrop-blur-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                {manualPaused ? (
                  <>
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>已暂停</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-2.5 h-2.5 fill-current" />
                    <span>轮播中</span>
                  </>
                )}
              </button>
            </div>

            {/* 轮播圆点指示器 + 快捷标签切换 */}
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5">
                {carouselSlides.map((slide, idx) => {
                  const active = idx === carouselIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setCarouselIndex(idx)}
                      aria-label={`切换到 ${slide.title}`}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        active ? 'w-5 bg-[#91A982]' : 'w-1.5 bg-[#D4DDD0]'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-1 text-[10.5px]">
                {[
                  { idx: 0, label: '美食大赛' },
                  { idx: 1, label: '时令推荐' },
                  { idx: 2, label: '创意厨房' },
                ].map((tab) => {
                  const active = carouselIndex === tab.idx;
                  return (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={() => setCarouselIndex(tab.idx)}
                      className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8EFE3] text-[#42483F] font-semibold'
                          : 'text-[#8A9185] hover:text-[#42483F]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. 个性化每日推荐（紧凑一屏呈现） */}
          <section aria-label="个性化每日推荐" className="space-y-2 pb-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15.5px] font-bold text-[#42483F] flex items-center gap-1.5 min-w-0 truncate">
                <Sparkles className="w-4 h-4 text-[#E99A68] shrink-0" />
                <span className="truncate">为你精选 · 每日推荐</span>
              </h2>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate({ name: 'fitness-plan', goal: fitnessGoal })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F7EFE8] hover:bg-[#F1E4D8] text-[10.5px] font-semibold text-[#A45D41] cursor-pointer transition-colors"
                >
                  <Dumbbell className="w-3 h-3" />
                  <span>健身食谱</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShuffleSeed((s) => s + 1);
                    showToast('已为你换一批今日精选菜品', 'success');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#E8EFE3] hover:bg-[#E8EFE3]/60 text-[10.5px] font-semibold text-[#5B7350] cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>换一批</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {personalizedDishes.map(({ recipe, reason }) => (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                  className="w-full text-left bg-white rounded-[18px] p-2 border border-[#E8EFE3] hover:border-[#91A982]/60 shadow-[0_2px_10px_rgba(66,72,63,0.04)] flex items-center gap-2.5 cursor-pointer group transition-all"
                >
                  <div className="w-[60px] h-[60px] rounded-[12px] overflow-hidden shrink-0 bg-[#F4F7F1]">
                    <FoodArt
                      kind={recipe.art}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                      rounded="rounded-[12px]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14px] font-bold text-[#42483F] truncate">
                        {recipe.name}
                      </h3>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] truncate max-w-[110px] shrink-0">
                        {reason}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[11px] text-[#687063] zf-num">
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3 text-[#91A982]" />
                        {recipe.cookTime} 分钟
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="w-3 h-3 text-[#E99A68]" />
                        {recipe.calories} 千卡
                      </span>
                      <span className="text-[#8A9185] truncate">{recipe.difficulty}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A4AE9E] shrink-0 mr-0.5 group-hover:translate-x-0.5 transition-transform" />
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* 轻量通知弹层 */}
      {showNotifSheet && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#42483F]/30 backdrop-blur-[2px] px-4 pt-16 animate-zf-fade"
          onClick={() => setShowNotifSheet(false)}
        >
          <div
            className="w-full max-w-[390px] bg-[#FAFAF6] rounded-[24px] border border-[#E8EFE3] shadow-xl overflow-hidden animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E8EFE3] flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-[#42483F]">厨房动态提醒</h3>
                <p className="text-[11px] text-[#8A9185] zf-num">
                  未读 {unreadNotificationCount} 条
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotificationCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllNotificationsRead().catch(() => {})}
                    className="text-[11.5px] font-semibold text-[#5B7350] bg-[#E8EFE3] px-2.5 py-1 rounded-full cursor-pointer"
                  >
                    全部已读
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotifSheet(false)}
                  className="w-7 h-7 rounded-full bg-[#E8EFE3] flex items-center justify-center text-[#42483F] cursor-pointer"
                  aria-label="关闭通知"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[320px] overflow-y-auto no-scrollbar p-3 space-y-2">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-[12.5px] text-[#8A9185]">
                  暂无新的互动通知
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[16px] p-3 border flex items-start gap-2.5 ${
                      n.read
                        ? 'bg-white border-[#E8EFE3]'
                        : 'bg-[#E8EFE3]/55 border-[#91A982]/35'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-full bg-white border border-[#E8EFE3] flex items-center justify-center text-[15px] shrink-0">
                      {n.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] text-[#42483F] leading-snug">
                        <span className="font-bold">{n.fromUser}</span> {n.action}{' '}
                        <span className="font-semibold text-[#5B7350]">「{n.targetTitle}」</span>
                      </div>
                      <div className="text-[10.5px] text-[#8A9185] mt-1">{n.time}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
