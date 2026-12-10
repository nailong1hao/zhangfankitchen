import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSun,
  Dumbbell,
  Hand,
  Leaf,
  MapPin,
  Megaphone,
  MessageCircle,
  Plus,
  RotateCcw,
  Send,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Tag,
  Trophy,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OPERATION_BANNERS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { CheckInModal } from '../components/social/CheckInModal';
import type { HomeFilterTag, MoodTagItem, Recipe } from '../types';

const CITY_WEATHER_LIST: Array<{
  city: string;
  weather: string;
  temp: string;
  seasonNote: string;
  icon: 'sun' | 'cloud';
}> = [
  { city: '北京', weather: '晴', temp: '18°C', seasonNote: '秋高气爽', icon: 'sun' },
  { city: '上海', weather: '多云', temp: '21°C', seasonNote: '微凉舒适', icon: 'cloud' },
  { city: '杭州', weather: '秋爽', temp: '20°C', seasonNote: '满城桂香', icon: 'sun' },
  { city: '成都', weather: '微风', temp: '19°C', seasonNote: '温润宜人', icon: 'cloud' },
  { city: '广州', weather: '晴朗', temp: '25°C', seasonNote: '清爽微暖', icon: 'sun' },
  { city: '深圳', weather: '暖晴', temp: '26°C', seasonNote: '阳光明媚', icon: 'sun' },
];

interface MoodChatMatch {
  recipe: Recipe;
  matchPercent: number;
  badgeText: string;
}

interface MoodChatResult {
  replyText: string;
  items: MoodChatMatch[];
  assistantPrompt: string;
}

function recipeMatchesFilterTag(recipe: Recipe, tag: HomeFilterTag): boolean {
  const searchable = [
    recipe.name,
    recipe.subtitle,
    recipe.difficulty,
    recipe.cookMethod,
    recipe.spiceLevel,
    recipe.city ?? '',
    recipe.chefTip,
    ...recipe.tags,
    ...recipe.audience,
    ...recipe.flavors,
    ...recipe.ingredients.map((i) => i.name),
  ]
    .join(' ')
    .toLowerCase();

  if (tag.routeTarget === 'seasonal' && recipe.isSeasonal) {
    return true;
  }

  const terms = Array.from(
    new Set(
      [tag.label, ...tag.keywords]
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  for (const term of terms) {
    if (searchable.includes(term)) return true;
    if ((term.includes('快手') || term.includes('15分钟')) && recipe.cookTime <= 15) return true;
    if ((term.includes('低脂') || term.includes('低卡') || term.includes('控卡')) && recipe.calories <= 320) {
      return true;
    }
    if (term.includes('高蛋白') && recipe.protein >= 24) return true;
  }

  return false;
}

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
    getFridgeMatchForRecipe,
    seasonalDishes,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    checkIns,
    moodTags,
    addMoodTag,
    removeMoodTag,
    homeFilterTags,
    addHomeFilterTag,
    removeHomeFilterTag,
    gestureEnabled,
    setGestureEnabled,
    navigate,
    switchTab,
    showToast,
  } = useApp();

  // 运营活动 Banner 轮播状态
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);

  // 今日心情：标签选择 / 管理 / 新增 / 自由输入聊天式推荐
  const [selectedMoodTagId, setSelectedMoodTagId] = useState<string | null>(
    () => moodTags[0]?.id ?? null
  );
  const [managingMoodTags, setManagingMoodTags] = useState(false);
  const [showAddMoodInput, setShowAddMoodInput] = useState(false);
  const [newMoodLabel, setNewMoodLabel] = useState('');
  const [moodDraftInput, setMoodDraftInput] = useState('');
  const [submittedMoodText, setSubmittedMoodText] = useState('');
  const [surpriseSeed, setSurpriseSeed] = useState(0);
  const [isSurpriseMode, setIsSurpriseMode] = useState(false);

  // 个性化过滤标签栏：单选可取消 / 管理 / 新增
  const [selectedFilterTagId, setSelectedFilterTagId] = useState<string | null>(null);
  const [managingFilterTags, setManagingFilterTags] = useState(false);
  const [showAddFilterInput, setShowAddFilterInput] = useState(false);
  const [newFilterLabel, setNewFilterLabel] = useState('');

  // 顶栏弹层与任务打卡弹窗
  const [showCityModal, setShowCityModal] = useState(false);
  const [showAppearancePopover, setShowAppearancePopover] = useState(false);
  const [showNotificationPopover, setShowNotificationPopover] = useState(false);
  const [showTaskCheckInModal, setShowTaskCheckInModal] = useState(false);

  const isModernStyle = uiStyleId === 'modern';
  const modernThemes = useMemo(() => themes.filter((t) => t.tone === 'modern'), [themes]);
  const classicThemes = useMemo(() => themes.filter((t) => t.tone !== 'modern'), [themes]);

  const cityWeather = useMemo(
    () => CITY_WEATHER_LIST.find((c) => c.city === profile.city) ?? CITY_WEATHER_LIST[0],
    [profile.city]
  );

  // 运营活动 Banner 自动轮播
  useEffect(() => {
    if (OPERATION_BANNERS.length <= 1 || bannerPaused) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % OPERATION_BANNERS.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [bannerPaused]);

  const activeBanner = OPERATION_BANNERS[bannerIndex % OPERATION_BANNERS.length] ?? OPERATION_BANNERS[0];

  const activeMoodTag: MoodTagItem | null = useMemo(
    () => (selectedMoodTagId ? moodTags.find((t) => t.id === selectedMoodTagId) ?? null : null),
    [moodTags, selectedMoodTagId]
  );

  const activeFilterTag: HomeFilterTag | null = useMemo(
    () => (selectedFilterTagId ? homeFilterTags.find((t) => t.id === selectedFilterTagId) ?? null : null),
    [homeFilterTags, selectedFilterTagId]
  );

  const expiringItems = useMemo(
    () => fridgeItems.filter((item) => item.remainingDays <= 2),
    [fridgeItems]
  );
  const expiringCount = expiringItems.length;

  // 今日心情智能聊天推荐引擎：融合用户输入、心情词、城市天气、冰箱食材与个人口味
  const moodChatResult = useMemo<MoodChatResult>(() => {
    const queryText = submittedMoodText.trim();
    const combinedText = `${queryText} ${activeMoodTag?.label ?? ''} ${(activeMoodTag?.keywords ?? []).join(' ')}`.trim();
    const lowerQuery = combinedText.toLowerCase();

    const wantSoupWarm = /(汤|热|暖|雨|冷|降温|胃|低落|难过|委屈|治愈|秋)/.test(lowerQuery);
    const wantQuickEasy = /(累|疲|加班|懒|快|下班|省事|不想动|10分钟|简单)/.test(lowerQuery);
    const wantSpicyCrispy = /(烦|压|辣|脆|炸|重口|下饭|爽|过瘾)/.test(lowerQuery);
    const wantSweetDrink = /(甜|喝|饮|奶茶|拿铁|咖啡|布丁|下午茶|免开火|解馋)/.test(lowerQuery);
    const wantLightFitness = /(减脂|瘦|轻|蛋白|健身|低卡|清淡|沙拉|养生|平静)/.test(lowerQuery);
    const wantCelebrate = /(开心|庆祝|周末|仪式|硬菜|大餐|好吃)/.test(lowerQuery);

    const scored = recipes.map((recipe, idx) => {
      let score = 82;
      const reasons: string[] = [];

      const recipeText = [
        recipe.name,
        recipe.subtitle,
        recipe.cookMethod,
        recipe.difficulty,
        recipe.spiceLevel,
        ...recipe.tags,
        ...recipe.audience,
        ...recipe.flavors,
        ...recipe.ingredients.map((i) => i.name),
      ]
        .join(' ')
        .toLowerCase();

      // 心情枚举与关键词命中
      if (activeMoodTag?.moodKey && recipe.moods.includes(activeMoodTag.moodKey)) {
        score += 10;
      }
      if (activeMoodTag) {
        const kwHits = activeMoodTag.keywords.filter((kw) => recipeText.includes(kw.toLowerCase())).length;
        score += kwHits * 6;
      }

      // 自由输入语句语义匹配
      if (queryText) {
        const tokens = queryText
          .split(/[\s,，。！？、~～]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2);
        let directHit = false;
        for (const tk of tokens) {
          if (recipeText.includes(tk.toLowerCase())) {
            score += 12;
            directHit = true;
          }
        }
        // 单字/核心食材与菜名关键词匹配
        for (const ing of recipe.ingredients) {
          if (ing.name.length >= 2 && queryText.includes(ing.name)) {
            score += 14;
            directHit = true;
          }
        }
        if (directHit) {
          reasons.push('精准命中想吃');
        }
      }

      if (wantSoupWarm && (recipe.cookMethod === '汤锅' || /汤|圆子|暖|蒸/.test(recipe.name))) {
        score += 11;
        reasons.push('暖胃治愈');
      }
      if (wantQuickEasy && recipe.cookTime <= 12) {
        score += 10;
        reasons.push(`${recipe.cookTime}分钟快手`);
      }
      if (wantSpicyCrispy && (recipe.spiceLevel !== '不辣' || /炸|酸辣|土豆丝/.test(recipe.name))) {
        score += 11;
        reasons.push('香脆解压');
      }
      if (wantSweetDrink && (recipe.cookMethod === '免开火' || /布丁|酒酿|拿铁|甘露/.test(recipe.name))) {
        score += 11;
        reasons.push('甜润小确幸');
      }
      if (wantLightFitness && (recipe.calories <= 365 || recipe.protein >= 25)) {
        score += 9;
        reasons.push('轻盈高蛋白');
      }
      if (wantCelebrate && (recipe.likes >= 1500 || /板栗|鲈鱼|杨枝甘露/.test(recipe.name))) {
        score += 9;
        reasons.push('仪式感硬菜');
      }

      // 冰箱已有食材匹配
      const fridgeMatch = getFridgeMatchForRecipe(recipe);
      if (fridgeMatch.matched.length > 0) {
        score += Math.min(12, fridgeMatch.matched.length * 5);
        reasons.unshift(`冰箱有${fridgeMatch.matched.slice(0, 2).join('/')}`);
      }

      // 城市时令与用户画像偏好
      if (recipe.isSeasonal) {
        score += 4;
      }
      const hasDislike = profile.dislikes.some((d) =>
        recipe.ingredients.some((ing) => ing.name.includes(d) || d.includes(ing.name))
      );
      if (hasDislike) {
        score -= 18;
      } else if (profile.dislikes.length > 0) {
        score += 3;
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
        score += 4;
        reasons.push('合你目标');
      }

      // 随便推荐/换一批扰动，确保每次点击有新鲜感
      const tieBreaker = ((idx * 7 + surpriseSeed * 5) % recipes.length) * (isSurpriseMode ? 1.8 : 0.35);

      return {
        recipe,
        rankScore: score + tieBreaker,
        matchPercent: Math.max(82, Math.min(99, Math.round(score))),
        badgeText: reasons[0] ?? `${recipe.cookTime}分钟快手`,
        fridgeMatchedNames: fridgeMatch.matched,
      };
    });

    scored.sort((a, b) => b.rankScore - a.rankScore);

    // 换一批时在头部候选池做偏移，保持 2-4 道高质量推荐
    const pool = scored.slice(0, Math.min(8, scored.length));
    const offset = surpriseSeed > 0 ? (surpriseSeed * 2) % Math.max(1, pool.length - 3) : 0;
    const picked = (isSurpriseMode ? [...pool.slice(offset), ...pool.slice(0, offset)] : scored).slice(0, 4);

    const matchedFridgeSet = Array.from(
      new Set(picked.flatMap((p) => p.fridgeMatchedNames))
    ).slice(0, 3);

    const fridgePhrase =
      matchedFridgeSet.length > 0
        ? `顺手帮你盘了冰箱里的「${matchedFridgeSet.join('、')}」`
        : expiringItems.length > 0
          ? `记得冰箱里的「${expiringItems[0].name}」快临期啦`
          : '都是家里常备食材就能开火的好味';

    const tastePhrase = `避开忌口并贴合你的「${profile.spiceLevel}·${profile.saltLevel}」口味`;

    let replyText = '';
    if (queryText) {
      if (wantSoupWarm) {
        replyText = `听懂啦！${profile.city}今天${cityWeather.weather} ${cityWeather.temp}（${cityWeather.seasonNote}），这会儿最需要一口热乎暖胃的。${fridgePhrase}，${tastePhrase}，先给你挑了这几道温柔好菜：`;
      } else if (wantQuickEasy) {
        replyText = `辛苦啦，今天就别折腾复杂大菜了～结合${profile.city} ${cityWeather.temp}的天气，${fridgePhrase}，挑了 10 分钟左右就能热乎开吃的快手菜给你：`;
      } else if (wantSpicyCrispy) {
        replyText = `明白，来点有锅气、嘎吱爽口的才够解压！${fridgePhrase}，${tastePhrase}，这几道拌饭吃超畅快：`;
      } else if (wantSweetDrink) {
        replyText = `给自己一点甜度补给很应该呀～${profile.city}${cityWeather.weather} ${cityWeather.temp}，挑了几款在家几分钟就能复刻的治愈甜品与特调：`;
      } else {
        replyText = `收到你的想法「${queryText}」啦！结合${profile.city}今天${cityWeather.weather} ${cityWeather.temp}，${fridgePhrase}，${tastePhrase}，这几道很对此刻的胃口：`;
      }
    } else if (isSurpriseMode || !activeMoodTag) {
      replyText = `不用纠结吃什么！看${profile.city}今天${cityWeather.weather} ${cityWeather.temp}，${fridgePhrase}，小厨按你的「${profile.dietGoal}」目标随手搭了这 4 道灵感菜，挑一道开做吧：`;
    } else {
      replyText = `「${activeMoodTag.label}」——${activeMoodTag.hint}。${profile.city}今日${cityWeather.weather} ${cityWeather.temp}，${fridgePhrase}，为你配好了这几道：`;
    }

    const assistantPrompt = queryText
      ? `我现在在${profile.city}（${cityWeather.weather}${cityWeather.temp}），${activeMoodTag ? `心情是「${activeMoodTag.label}」，` : ''}想吃：${queryText}。冰箱里有${fridgeItems.slice(0, 5).map((f) => f.name).join('、') || '常见食材'}，帮我再细化一下搭配和做法吧！`
      : activeMoodTag
        ? `我现在在${profile.city}，今天状态是「${activeMoodTag.label}」，冰箱里有${fridgeItems.slice(0, 5).map((f) => f.name).join('、') || '常见食材'}，按「${profile.spiceLevel}·${profile.dietGoal}」给我推荐一顿合适的餐食吧！`
        : `我在${profile.city}（${cityWeather.weather}${cityWeather.temp}），冰箱里有${fridgeItems.slice(0, 5).map((f) => f.name).join('、') || '常见食材'}，帮我随便出个今晚的菜单吧！`;

    return {
      replyText,
      items: picked.map(({ recipe, matchPercent, badgeText }) => ({
        recipe,
        matchPercent,
        badgeText,
      })),
      assistantPrompt,
    };
  }, [
    activeMoodTag,
    cityWeather.seasonNote,
    cityWeather.temp,
    cityWeather.weather,
    expiringItems,
    fridgeItems,
    getFridgeMatchForRecipe,
    isSurpriseMode,
    profile.city,
    profile.dietGoal,
    profile.dislikes,
    profile.saltLevel,
    profile.spiceLevel,
    recipes,
    submittedMoodText,
    surpriseSeed,
  ]);

  // 个性化标签过滤后的食谱流（严格无静默回退全量）
  const filteredFeedRecipes = useMemo(() => {
    if (!activeFilterTag) return recipes;
    return recipes.filter((recipe) => recipeMatchesFilterTag(recipe, activeFilterTag));
  }, [activeFilterTag, recipes]);

  // 选中带 routeTarget 的过滤标签时的轻量深度专题直达卡片配置
  const routeBridgeCard = useMemo(() => {
    if (!activeFilterTag?.routeTarget) return null;
    if (activeFilterTag.routeTarget === 'fitness-plan') {
      return {
        eyebrow: 'FITNESS MEAL PLANNER',
        title: '科学健身一日食谱规划',
        subtitle: '按减脂 / 增肌 / 维持一键生成三餐与加餐，精准可控卡',
        cta: '查看一日规划',
        icon: <Dumbbell size={16} strokeWidth={1.9} />,
        onClick: () => navigate({ name: 'fitness-plan', goal: 'fat-loss' }),
      };
    }
    if (activeFilterTag.routeTarget === 'creative') {
      return {
        eyebrow: 'CREATIVE LAB',
        title: '进入创意灵感工坊',
        subtitle: '5 分钟免开火特调饮品、手作甜品与家常菜新解合集',
        cta: '逛灵感工坊',
        icon: <Sparkles size={16} strokeWidth={1.9} />,
        onClick: () => navigate({ name: 'creative' }),
      };
    }
    if (activeFilterTag.routeTarget === 'seasonal') {
      return {
        eyebrow: 'SEASONAL GUIDE',
        title: `${profile.city}秋日时令风味指南`,
        subtitle: `板栗烧鸡、桂花酒酿等 ${seasonalDishes.length} 道时令风味 · 自己做 / 去哪吃`,
        cta: '看时令清单',
        icon: <Leaf size={16} strokeWidth={1.9} />,
        onClick: () => navigate({ name: 'seasonal' }),
      };
    }
    return null;
  }, [activeFilterTag, navigate, profile.city, seasonalDishes.length]);

  const handleSelectCity = (city: string) => {
    updateProfile({ city });
    setShowCityModal(false);
    showToast(`已切换城市至「${city}」，同步更新时令与心情推荐`, 'success');
  };

  const handleToggleGesture = () => {
    const next = !gestureEnabled;
    setGestureEnabled(next);
    showToast(next ? '已开启全局隔空手势控屏' : '已关闭隔空手势控屏', next ? 'success' : 'info');
  };

  const handleToggleMoodTag = (tagId: string) => {
    setIsSurpriseMode(false);
    setSelectedMoodTagId((prev) => (prev === tagId ? null : tagId));
  };

  const handleCreateMoodTag = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addMoodTag(newMoodLabel);
    if (created) {
      setSelectedMoodTagId(created.id);
      setIsSurpriseMode(false);
      setNewMoodLabel('');
      setShowAddMoodInput(false);
    }
  };

  const handleDeleteMoodTag = (tagId: string) => {
    if (selectedMoodTagId === tagId) {
      setSelectedMoodTagId(null);
    }
    removeMoodTag(tagId);
  };

  const handleSubmitMoodInput = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = moodDraftInput.trim();
    if (!clean) {
      handleSurpriseRecommend();
      return;
    }
    setSubmittedMoodText(clean);
    setMoodDraftInput('');
    setIsSurpriseMode(false);
  };

  const handleSurpriseRecommend = () => {
    setSubmittedMoodText('');
    setIsSurpriseMode(true);
    setSurpriseSeed((s) => s + 1);
    showToast('小厨已为你换了一批今日灵感推荐', 'success');
  };

  const handleToggleFilterTag = (tagId: string) => {
    setSelectedFilterTagId((prev) => (prev === tagId ? null : tagId));
  };

  const handleCreateFilterTag = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addHomeFilterTag(newFilterLabel);
    if (created) {
      setSelectedFilterTagId(created.id);
      setNewFilterLabel('');
      setShowAddFilterInput(false);
    }
  };

  const handleDeleteFilterTag = (tagId: string) => {
    if (selectedFilterTagId === tagId) {
      setSelectedFilterTagId(null);
    }
    removeHomeFilterTag(tagId);
  };

  return (
    <div
      className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24">
        {/* 顶栏：城市天气 + 隔空手势开关 + 通知铃铛 + 外观快切 */}
        <header
          className={`pt-safe px-3.5 pb-3 flex items-center justify-between gap-1.5 border-b ${
            isModernStyle ? 'sticky top-0 z-20' : 'relative'
          }`}
          style={{
            backgroundColor: isModernStyle ? 'var(--glass-bg-strong, var(--nav-bg))' : 'var(--nav-bg)',
            backdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(175%)' : undefined,
            borderColor: isModernStyle ? 'var(--glass-border, var(--border))' : 'var(--border)',
          }}
        >
          {/* 左侧：天气读数 + IP 城市切换 */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="flex items-center gap-1 text-[11.5px] font-semibold zf-num shrink-0"
              style={{ color: 'var(--text-primary)' }}
            >
              {cityWeather.icon === 'sun' ? (
                <Sun size={13} strokeWidth={1.9} style={{ color: 'var(--brand)' }} />
              ) : (
                <CloudSun size={13} strokeWidth={1.9} style={{ color: 'var(--brand)' }} />
              )}
              <span>
                {cityWeather.weather} {cityWeather.temp}
              </span>
            </div>

            <span className="h-3 w-px shrink-0" style={{ backgroundColor: 'var(--border-strong)' }} />

            <button
              type="button"
              onClick={() => setShowCityModal(true)}
              className="zf-chip px-2 py-1 text-[11px] font-semibold cursor-pointer truncate max-w-[104px]"
              style={{ color: 'var(--brand-strong)' }}
              aria-label="切换当前城市"
            >
              <MapPin size={10.5} strokeWidth={2} className="shrink-0" />
              <span className="truncate">{profile.city}</span>
              <ArrowLeftRight size={9.5} className="opacity-70 shrink-0" />
            </button>
          </div>

          {/* 右侧：隔空手势胶囊开关 + 通知铃铛 + 外观快切 */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 隔空手势一键开关胶囊按钮 */}
            <button
              type="button"
              onClick={handleToggleGesture}
              className={`px-2 py-1.5 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                gestureEnabled ? 'zf-chip-active' : 'zf-btn-secondary'
              }`}
              style={{ borderRadius: '999px' }}
              aria-pressed={gestureEnabled}
              aria-label="开关全局隔空手势控屏"
              title="一键开启/关闭隔空手势控屏"
            >
              <Hand size={12} strokeWidth={2} />
              <span className="hidden min-[380px]:inline">隔空手势</span>
              <span className="inline min-[380px]:hidden">手势</span>
              {gestureEnabled && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--text-on-brand, #FFFFFF)' }}
                />
              )}
            </button>

            {/* 通知铃铛（带未读红点，替代原底部冗余通知条） */}
            <button
              type="button"
              onClick={() => {
                setShowAppearancePopover(false);
                setShowNotificationPopover((v) => !v);
              }}
              className="zf-btn-secondary relative w-8 h-8 flex items-center justify-center cursor-pointer"
              aria-label="查看消息通知"
              aria-expanded={showNotificationPopover}
            >
              <Bell size={13.5} strokeWidth={1.9} style={{ color: 'var(--text-primary)' }} />
              {unreadNotificationCount > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2"
                  style={{
                    backgroundColor: 'var(--danger)',
                    boxShadow: '0 0 0 1.5px var(--bg-card)',
                  }}
                />
              )}
            </button>

            {/* 界面风格 & 主题色盘快捷切换触发器 */}
            <button
              type="button"
              onClick={() => {
                setShowNotificationPopover(false);
                setShowAppearancePopover((v) => !v);
              }}
              className="zf-btn-secondary px-2 py-1.5 flex items-center gap-1.5 text-[11px] cursor-pointer"
              aria-label="切换界面风格与主题色盘"
              aria-expanded={showAppearancePopover}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border"
                style={{
                  backgroundColor: currentTheme.preview.brand,
                  borderColor: currentTheme.preview.border,
                }}
              />
              <span className="font-semibold hidden min-[400px]:inline">
                {currentUiStyle.name.slice(0, 2)}
              </span>
              <SlidersHorizontal size={12} style={{ color: 'var(--text-secondary)' }} />
            </button>
          </div>
        </header>

        <div className="px-4 pt-4 space-y-5">
          {/* 模块 1：独立平台运营活动 Banner 轮播区（与常驻菜单和食谱筛选解耦） */}
          {activeBanner && (
            <section
              className="space-y-2"
              onMouseEnter={() => setBannerPaused(true)}
              onMouseLeave={() => setBannerPaused(false)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Megaphone size={12} style={{ color: 'var(--brand-strong)' }} />
                  <span className="zf-eyebrow">FEATURED CAMPAIGN</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                    {bannerIndex + 1} / {OPERATION_BANNERS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIndex((prev) => (prev - 1 + OPERATION_BANNERS.length) % OPERATION_BANNERS.length)
                    }
                    className="zf-btn-secondary w-6 h-6 flex items-center justify-center cursor-pointer"
                    aria-label="上一条运营活动"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerIndex((prev) => (prev + 1) % OPERATION_BANNERS.length)}
                    className="zf-btn-secondary w-6 h-6 flex items-center justify-center cursor-pointer"
                    aria-label="下一条运营活动"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              </div>

              <button
                key={activeBanner.id}
                type="button"
                onClick={() => navigate(activeBanner.route)}
                className={`zf-card w-full text-left p-3.5 flex items-center gap-3 active:opacity-90 transition-all cursor-pointer animate-zf-fade ${
                  isModernStyle ? 'zf-modern-hover' : ''
                }`}
                style={{
                  borderLeftWidth: '3px',
                  borderLeftColor: activeBanner.accentColor || 'var(--brand)',
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                    <span
                      className="px-2 py-0.5 text-[10px] font-bold tracking-wide"
                      style={{
                        backgroundColor: 'var(--accent-soft, var(--brand-soft))',
                        color: 'var(--accent, var(--brand-strong))',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      {activeBanner.badge}
                    </span>
                    <span
                      className="text-[10px] font-medium zf-num truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {activeBanner.period}
                    </span>
                  </div>
                  <div
                    className="zf-display text-[16px] font-bold leading-snug truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {activeBanner.title}
                  </div>
                  <p
                    className="text-[11.5px] mt-0.5 line-clamp-1 leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {activeBanner.subtitle}
                  </p>
                  <div
                    className="inline-flex items-center gap-0.5 mt-2 text-[11px] font-semibold"
                    style={{ color: 'var(--brand-strong)' }}
                  >
                    <span>{activeBanner.ctaText}</span>
                    <ChevronRight size={13} />
                  </div>
                </div>
                <FoodArt
                  kind={activeBanner.art}
                  className="w-[84px] h-[78px] shrink-0"
                  rounded="rounded-[var(--r-media)]"
                  showSteam
                />
              </button>

              {/* 轮播指示点 */}
              <div className="flex items-center justify-center gap-1.5">
                {OPERATION_BANNERS.map((b, idx) => {
                  const active = idx === bannerIndex;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBannerIndex(idx)}
                      className="h-1.5 transition-all cursor-pointer rounded-full"
                      style={{
                        width: active ? '18px' : '6px',
                        backgroundColor: active ? 'var(--brand)' : 'var(--border-strong)',
                      }}
                      aria-label={`切换到活动：${b.title}`}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* 模块 2：今日心情 · 自由输入 + 聊天式智能推荐 + 可增删心情标签 */}
          <section className="zf-card p-4 space-y-3.5">
            <div
              className="flex items-start justify-between gap-2 pb-2.5 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow mb-0.5">DAILY MOOD &amp; CHEF CHAT</div>
                <h1
                  className="zf-display text-[19px] font-bold leading-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  今天心情怎么样？
                </h1>
              </div>

              <button
                type="button"
                onClick={() => setManagingMoodTags((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                  managingMoodTags ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                {managingMoodTags ? '完成' : '管理心情词'}
              </button>
            </div>

            {/* 可点击（再次点击取消）、可新增、可删除的心情标签流 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {moodTags.map((tag) => {
                  const active = selectedMoodTagId === tag.id;
                  return (
                    <div
                      key={tag.id}
                      className={`inline-flex items-center gap-1 pl-2.5 pr-2 py-1 text-[11.5px] font-semibold transition-all ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleMoodTag(tag.id)}
                        className="cursor-pointer leading-tight"
                        aria-pressed={active}
                      >
                        {tag.label}
                      </button>
                      {(managingMoodTags || tag.isCustom) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMoodTag(tag.id)}
                          className="w-4 h-4 rounded-full flex items-center justify-center cursor-pointer opacity-80 hover:opacity-100"
                          style={{
                            backgroundColor: active
                              ? 'rgba(255, 255, 255, 0.22)'
                              : 'var(--bg-soft)',
                          }}
                          aria-label={`删除心情词 ${tag.label}`}
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowAddMoodInput((v) => !v)}
                  className="zf-chip px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer border-dashed"
                  style={{ color: 'var(--brand-strong)', borderColor: 'var(--brand)' }}
                >
                  <Plus size={12} />
                  <span>新增心情词</span>
                </button>
              </div>

              {/* 行内新增心情词表单 */}
              {showAddMoodInput && (
                <form
                  onSubmit={handleCreateMoodTag}
                  className="flex items-center gap-1.5 pt-1 animate-zf-pop"
                >
                  <input
                    type="text"
                    value={newMoodLabel}
                    onChange={(e) => setNewMoodLabel(e.target.value)}
                    maxLength={12}
                    placeholder="输入心情词，如：下雨发呆 / 加班饿了"
                    className="zf-input flex-1 min-w-0 px-3 py-1.5 text-[12px]"
                  />
                  <button
                    type="submit"
                    className="zf-btn-primary px-3 py-1.5 text-[11.5px] shrink-0 cursor-pointer"
                  >
                    添加
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMoodInput(false);
                      setNewMoodLabel('');
                    }}
                    className="zf-btn-secondary px-2 py-1.5 text-[11.5px] shrink-0 cursor-pointer"
                  >
                    取消
                  </button>
                </form>
              )}
            </div>

            {/* 自由输入一句话 + 帮我随便推荐 */}
            <form onSubmit={handleSubmitMoodInput} className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={moodDraftInput}
                  onChange={(e) => setMoodDraftInput(e.target.value)}
                  placeholder="随便说说此刻心情或想吃啥，如：下雨天好累想喝热汤..."
                  className="zf-input flex-1 min-w-0 px-3 py-2 text-[12px]"
                />
                <button
                  type="submit"
                  className="zf-btn-primary px-3 py-2 text-[12px] flex items-center gap-1 shrink-0 cursor-pointer"
                  aria-label="发送心情获取推荐"
                >
                  <Send size={13} />
                  <span>发送</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--text-muted)' }} className="truncate">
                  已结合 {profile.city}·{cityWeather.weather} / 冰箱 {fridgeItems.length} 样食材 /{' '}
                  {profile.spiceLevel}
                </span>
                <button
                  type="button"
                  onClick={handleSurpriseRecommend}
                  className="inline-flex items-center gap-1 font-semibold shrink-0 cursor-pointer"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  <Shuffle size={11.5} />
                  <span>帮我随便推荐</span>
                </button>
              </div>
            </form>

            {/* 聊天式推荐回复气泡 */}
            <div className="space-y-2.5">
              {submittedMoodText && (
                <div className="flex justify-end animate-zf-pop">
                  <div
                    className="max-w-[85%] px-3 py-2 text-[12px] leading-relaxed flex items-center gap-2"
                    style={{
                      backgroundColor: 'var(--brand)',
                      color: 'var(--text-on-brand, #FFFFFF)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <span>{submittedMoodText}</span>
                    <button
                      type="button"
                      onClick={() => setSubmittedMoodText('')}
                      className="opacity-80 hover:opacity-100 cursor-pointer shrink-0"
                      aria-label="清空刚才输入的心情"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[15px] shrink-0 border"
                  style={{
                    backgroundColor: 'var(--brand-soft)',
                    borderColor: 'var(--border)',
                  }}
                  aria-hidden="true"
                >
                  👨‍🍳
                </div>
                <div
                  className="flex-1 min-w-0 px-3 py-2.5 text-[12px] leading-relaxed border"
                  style={{
                    backgroundColor: 'var(--bg-soft)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold" style={{ color: 'var(--brand-strong)' }}>
                      小厨今日私房建议
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      匹配 {moodChatResult.items.length} 道
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>{moodChatResult.replyText}</p>
                </div>
              </div>

              {/* 匹配出的 2-4 道食谱卡片（2 列自适应，360px 窄屏清晰舒展） */}
              <div className="grid grid-cols-2 gap-2.5">
                {moodChatResult.items.map(({ recipe, matchPercent, badgeText }) => (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                    className={`text-left overflow-hidden transition-all active:opacity-85 flex flex-col cursor-pointer border ${
                      isModernStyle ? 'zf-modern-hover' : ''
                    }`}
                    style={{
                      backgroundColor: isModernStyle
                        ? 'var(--glass-bg, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      borderColor: isModernStyle
                        ? 'var(--glass-border, var(--border))'
                        : 'var(--border)',
                      borderRadius: 'var(--r-media)',
                    }}
                  >
                    <div className="relative">
                      <FoodArt kind={recipe.art} className="w-full h-[86px]" rounded="rounded-none" />
                      <span
                        className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9.5px] font-bold zf-num"
                        style={{
                          backgroundColor: 'var(--surface-contrast)',
                          color: 'var(--surface-contrast-text)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {matchPercent}%契合
                      </span>
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between">
                      <div
                        className="text-[12.5px] font-bold leading-snug line-clamp-1"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {recipe.name}
                      </div>
                      <div
                        className="text-[10px] font-semibold mt-1 truncate"
                        style={{ color: 'var(--brand-strong)' }}
                      >
                        {badgeText}
                      </div>
                      <div
                        className="mt-1.5 pt-1.5 border-t flex items-center justify-between text-[10.5px] zf-num"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                      >
                        <span className="flex items-center gap-0.5">
                          <Clock size={10} /> {recipe.cookTime}分
                        </span>
                        <span>{recipe.calories} kcal</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* 快捷操作：去和小厨深聊 */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleSurpriseRecommend}
                  className="zf-btn-secondary px-3 py-1.5 text-[11.5px] flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle size={12} />
                  <span>换一批推荐</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate({
                      name: 'assistant',
                      initialPrompt: moodChatResult.assistantPrompt,
                    })
                  }
                  className="zf-btn-primary px-3.5 py-1.5 text-[11.5px] flex items-center gap-1 cursor-pointer"
                >
                  <MessageCircle size={12.5} />
                  <span>去和小厨深聊</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </section>

          {/* 模块 3：个性化过滤标签栏 + 轻量专题直达卡 + 2 列精选食谱流 */}
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="zf-eyebrow">PERSONALIZED TAG FEED</div>
                <h2
                  className="zf-display text-[18px] font-bold mt-0.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  精选食谱 · 按标签筛选
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setManagingFilterTags((v) => !v)}
                  className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    managingFilterTags ? 'zf-chip-active' : 'zf-chip'
                  }`}
                >
                  {managingFilterTags ? '完成' : '管理标签'}
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('recipes')}
                  className="text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  <span>全部</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>

            {/* 可点击筛选 / 再次点击取消 / 新增 / 删除的个性化过滤标签栏 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedFilterTagId(null)}
                  className={`px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer ${
                    selectedFilterTagId === null ? 'zf-chip-active' : 'zf-chip'
                  }`}
                  aria-pressed={selectedFilterTagId === null}
                >
                  全部精选
                </button>

                {homeFilterTags.map((tag) => {
                  const active = selectedFilterTagId === tag.id;
                  return (
                    <div
                      key={tag.id}
                      className={`inline-flex items-center gap-1 pl-2.5 pr-2 py-1.5 text-[11.5px] font-semibold transition-all ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleFilterTag(tag.id)}
                        className="cursor-pointer leading-tight flex items-center gap-1"
                        aria-pressed={active}
                      >
                        <span>{tag.label}</span>
                        {tag.routeTarget && !managingFilterTags && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: active
                                ? 'var(--text-on-brand, #FFFFFF)'
                                : 'var(--brand)',
                            }}
                          />
                        )}
                      </button>
                      {(managingFilterTags || tag.isCustom) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFilterTag(tag.id)}
                          className="w-4 h-4 rounded-full flex items-center justify-center cursor-pointer opacity-85 hover:opacity-100"
                          style={{
                            backgroundColor: active
                              ? 'rgba(255, 255, 255, 0.22)'
                              : 'var(--bg-soft)',
                          }}
                          aria-label={`删除标签 ${tag.label}`}
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowAddFilterInput((v) => !v)}
                  className="zf-chip px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer border-dashed"
                  style={{ color: 'var(--brand-strong)', borderColor: 'var(--brand)' }}
                >
                  <Plus size={12} />
                  <span>自定义标签</span>
                </button>
              </div>

              {/* 行内新增自定义过滤标签 */}
              {showAddFilterInput && (
                <form
                  onSubmit={handleCreateFilterTag}
                  className="zf-card p-2.5 flex items-center gap-1.5 animate-zf-pop"
                >
                  <Tag size={13} className="shrink-0 ml-1" style={{ color: 'var(--brand)' }} />
                  <input
                    type="text"
                    value={newFilterLabel}
                    onChange={(e) => setNewFilterLabel(e.target.value)}
                    maxLength={12}
                    placeholder="输入筛选词，如：番茄 / 汤锅 / 高蛋白"
                    className="zf-input flex-1 min-w-0 px-2.5 py-1.5 text-[12px]"
                  />
                  <button
                    type="submit"
                    className="zf-btn-primary px-3 py-1.5 text-[11.5px] shrink-0 cursor-pointer"
                  >
                    新增
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddFilterInput(false);
                      setNewFilterLabel('');
                    }}
                    className="zf-btn-secondary px-2 py-1.5 text-[11.5px] shrink-0 cursor-pointer"
                  >
                    取消
                  </button>
                </form>
              )}

              {/* 当前筛选状态提示条（可一键清除） */}
              {activeFilterTag && (
                <div className="flex items-center justify-between text-[11px] px-0.5">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    当前标签：<strong style={{ color: 'var(--text-primary)' }}>{activeFilterTag.label}</strong> · 共{' '}
                    <span className="zf-num font-semibold">{filteredFeedRecipes.length}</span> 道匹配
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFilterTagId(null)}
                    className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                    style={{ color: 'var(--brand-strong)' }}
                  >
                    <RotateCcw size={11} />
                    <span>取消筛选</span>
                  </button>
                </div>
              )}
            </div>

            {/* 轻量情境直达卡片：选中含 routeTarget 的过滤标签时衔接对应深度专题页 */}
            {routeBridgeCard && (
              <button
                type="button"
                onClick={routeBridgeCard.onClick}
                className={`zf-card w-full text-left p-3 flex items-center gap-3 active:opacity-90 transition-all cursor-pointer animate-zf-pop ${
                  isModernStyle ? 'zf-modern-hover' : ''
                }`}
                style={{
                  borderColor: 'var(--brand)',
                  backgroundColor: isModernStyle ? 'var(--glass-bg, var(--brand-soft))' : 'var(--brand-soft)',
                }}
              >
                <div
                  className="w-9 h-9 flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: 'var(--brand)',
                    borderColor: 'var(--brand-strong)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  {routeBridgeCard.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="zf-eyebrow" style={{ color: 'var(--brand-strong)' }}>
                    {routeBridgeCard.eyebrow}
                  </div>
                  <div
                    className="text-[13.5px] font-bold truncate mt-0.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {routeBridgeCard.title}
                  </div>
                  <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {routeBridgeCard.subtitle}
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-0.5 text-[11px] font-bold shrink-0"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  <span>{routeBridgeCard.cta}</span>
                  <ChevronRight size={14} />
                </span>
              </button>
            )}

            {/* 2 列精选食谱流（无匹配结果时显示清晰空态与「重置筛选」按钮，绝不静默回退全量） */}
            {filteredFeedRecipes.length === 0 ? (
              <div className="zf-card p-6 text-center space-y-3 animate-zf-pop">
                <div
                  className="w-11 h-11 mx-auto flex items-center justify-center border"
                  style={{
                    backgroundColor: 'var(--bg-soft)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--r-btn)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Utensils size={18} />
                </div>
                <div className="space-y-1">
                  <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    暂无匹配「{activeFilterTag?.label}」的食谱
                  </div>
                  <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    试试换一个关键词标签，或重置筛选查看全部精选菜谱。
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFilterTagId(null)}
                    className="zf-btn-primary px-4 py-2 text-[12px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>重置筛选</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('recipes')}
                    className="zf-btn-secondary px-3.5 py-2 text-[12px] cursor-pointer"
                  >
                    逛完整食谱库
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {filteredFeedRecipes.map((recipe) => {
                  const fridgeMatch = getFridgeMatchForRecipe(recipe);
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                      className={`zf-card text-left overflow-hidden flex flex-col active:opacity-85 transition-all cursor-pointer ${
                        isModernStyle ? 'zf-modern-hover' : ''
                      }`}
                    >
                      <div className="relative">
                        <FoodArt kind={recipe.art} className="w-full h-[104px]" rounded="rounded-none" />
                        <span
                          className="absolute top-2 left-2 px-1.5 py-0.5 text-[9.5px] font-bold"
                          style={{
                            backgroundColor:
                              fridgeMatch.matched.length > 0
                                ? 'var(--success)'
                                : 'var(--surface-contrast)',
                            color:
                              fridgeMatch.matched.length > 0
                                ? 'var(--text-on-brand, #FFFFFF)'
                                : 'var(--surface-contrast-text)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {fridgeMatch.matched.length > 0
                            ? `冰箱已有 ${fridgeMatch.matched.length} 样`
                            : recipe.difficulty}
                        </span>
                        <span
                          className="absolute bottom-2 right-2 px-1.5 py-0.5 text-[9.5px] font-semibold border"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border)',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {recipe.cookMethod}
                        </span>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div
                            className="text-[13px] font-bold leading-snug line-clamp-1"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {recipe.name}
                          </div>
                          <p
                            className="text-[10.5px] mt-0.5 line-clamp-1"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {recipe.subtitle}
                          </p>
                        </div>

                        <div
                          className="mt-2 pt-2 border-t flex items-center justify-between text-[10.5px] zf-num"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <span className="flex items-center gap-0.5">
                            <Clock size={10} /> {recipe.cookTime}分钟
                          </span>
                          <span>{recipe.calories} kcal</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 模块 4：今日厨房小任务（支持上传食物照片打卡） */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="zf-eyebrow">DAILY KITCHEN TASK</span>
              <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                累计打卡 {checkIns.length} 次
              </span>
            </div>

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
                      : '尝试一道 15 分钟新手快手菜并拍照完成打卡'}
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
          </section>
        </div>
      </div>

      {/* 通知中心快捷浮层 */}
      {showNotificationPopover && (
        <>
          <div
            className="absolute inset-0 z-40 animate-zf-fade"
            style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
            onClick={() => setShowNotificationPopover(false)}
          />
          <div
            className="zf-modal absolute right-4 top-[calc(max(12px,env(safe-area-inset-top))+48px)] z-50 w-[292px] max-w-[calc(100%-2rem)] p-3.5 space-y-2.5 animate-zf-pop"
            style={
              isModernStyle
                ? {
                    backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
                    backdropFilter: 'blur(24px) saturate(185%)',
                    borderColor: 'var(--glass-border, var(--border-strong))',
                    boxShadow: 'var(--nav-float-shadow, var(--shadow-float))',
                  }
                : {
                    backgroundColor: 'var(--bg-card)',
                    boxShadow: 'var(--shadow-float)',
                  }
            }
          >
            <div
              className="flex items-center justify-between pb-2 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                互动与通知（{notifications.length}）
              </span>
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    markAllNotificationsRead();
                    showToast('已全部标记为已读', 'success');
                  }}
                  className="text-[11px] font-semibold cursor-pointer"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  全部已读
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto no-scrollbar">
              {notifications.length === 0 ? (
                <div className="py-5 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  暂时没有新消息
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      markAllNotificationsRead();
                      setShowNotificationPopover(false);
                      switchTab('community');
                    }}
                    className="w-full text-left p-2 flex items-start gap-2.5 border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: item.read ? 'var(--bg-input)' : 'var(--brand-soft)',
                      borderColor: item.read ? 'var(--border)' : 'var(--brand)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <span className="text-[16px] shrink-0 leading-none mt-0.5">{item.avatar}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {item.fromUser}
                        </span>
                        <span className="text-[10px] zf-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {item.time}
                        </span>
                      </div>
                      <p
                        className="text-[11px] mt-0.5 line-clamp-2 leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.action} {item.targetTitle}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                markAllNotificationsRead();
                setShowNotificationPopover(false);
                switchTab('community');
              }}
              className="zf-btn-secondary w-full py-1.5 text-[11.5px] font-semibold cursor-pointer"
            >
              前往社区查看全部互动
            </button>
          </div>
        </>
      )}

      {/* 4 种界面风格 + 6 套主题色盘快捷浮层 */}
      {showAppearancePopover && (
        <>
          <div
            className="absolute inset-0 z-40 animate-zf-fade"
            style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
            onClick={() => setShowAppearancePopover(false)}
          />
          <div
            className="zf-modal absolute right-4 top-[calc(max(12px,env(safe-area-inset-top))+48px)] z-50 w-[288px] max-w-[calc(100%-2rem)] p-3.5 space-y-3 animate-zf-pop"
            style={
              isModernStyle
                ? {
                    backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
                    backdropFilter: 'blur(24px) saturate(185%)',
                    borderColor: 'var(--glass-border, var(--border-strong))',
                    boxShadow: 'var(--nav-float-shadow, var(--shadow-float))',
                  }
                : {
                    backgroundColor: 'var(--bg-card)',
                    boxShadow: 'var(--shadow-float)',
                  }
            }
          >
            {/* 界面风格 4 选 1（2×2 网格） */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  界面风格（{uiStyles.length}套）
                </span>
                <span className="zf-eyebrow text-[9px] truncate max-w-[130px]">
                  {currentUiStyle.enName}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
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
                      className={`py-1.5 px-2 text-[11px] font-semibold justify-center whitespace-nowrap cursor-pointer ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {st.name.replace('风', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 主题色盘 6 选 1（统一圆角预览色盘） */}
            <div className="pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  主题色盘（{themes.length}套）
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {currentTheme.toneLabel}
                </span>
              </div>

              {modernThemes.length > 0 && (
                <div className="space-y-1">
                  <div
                    className="text-[9.5px] font-semibold tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    现代专属 · 亮 / 暗
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {modernThemes.map((t) => {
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
                              className="w-3.5 h-3.5 shrink-0 flex items-center justify-center border rounded-full"
                              style={{
                                backgroundColor: t.preview.bg,
                                borderColor: t.preview.border,
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full block"
                                style={{ backgroundColor: t.preview.brand }}
                              />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span
                                  className="text-[11px] font-bold truncate"
                                  style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                                >
                                  {t.name}
                                </span>
                                {t.isDark && (
                                  <span
                                    className="text-[8.5px] font-bold px-1 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: 'var(--surface-contrast)',
                                      color: 'var(--surface-contrast-text)',
                                    }}
                                  >
                                    暗
                                  </span>
                                )}
                              </div>
                              <div className="text-[9px] truncate" style={{ color: 'var(--text-muted)' }}>
                                {t.toneLabel}
                              </div>
                            </div>
                          </div>
                          {active && <Check size={12} className="shrink-0" style={{ color: 'var(--brand)' }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div
                  className="text-[9.5px] font-semibold tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  低饱和冷暖
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {classicThemes.map((t) => {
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
                            className="w-3.5 h-3.5 shrink-0 flex items-center justify-center border rounded-full"
                            style={{
                              backgroundColor: t.preview.bg,
                              borderColor: t.preview.border,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full block"
                              style={{ backgroundColor: t.preview.brand }}
                            />
                          </span>
                          <div className="min-w-0">
                            <div
                              className="text-[11px] font-bold truncate"
                              style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                            >
                              {t.name}
                            </div>
                            <div className="text-[9px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {t.toneLabel}
                            </div>
                          </div>
                        </div>
                        {active && <Check size={12} className="shrink-0" style={{ color: 'var(--brand)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 城市切换弹层 */}
      {showCityModal && (
        <div
          className="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-4 animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setShowCityModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[360px] p-5 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between pb-3 mb-3.5 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">LOCATION</div>
                <h3
                  className="zf-display text-[17px] font-bold mt-0.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  切换当前所在城市
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCityModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
                aria-label="关闭城市切换弹窗"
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

      {/* 今日厨房任务打卡弹窗（支持上传菜品照片打卡） */}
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
