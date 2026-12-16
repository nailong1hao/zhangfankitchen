import React, { useMemo, useState } from 'react';
import {
  Clock,
  Filter,
  Flame,
  Heart,
  Refrigerator,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import { MOOD_OPTIONS } from '../data/mockData';
import type { AudienceTag, CookMethod, Difficulty, FlavorTag, Recipe } from '../types';

type SortOption = 'recommend' | 'frequent' | 'fastest' | 'lowestCal';
type TimeLimit = 'all' | '15' | '30' | '60';

interface FilterState {
  sort: SortOption;
  cookMethod: CookMethod | 'all';
  timeLimit: TimeLimit;
  audience: AudienceTag | 'all';
  difficulty: Difficulty | 'all';
  flavor: FlavorTag | 'all';
}

const DEFAULT_FILTER: FilterState = {
  sort: 'recommend',
  cookMethod: 'all',
  timeLimit: 'all',
  audience: 'all',
  difficulty: 'all',
  flavor: 'all',
};

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: 'recommend', label: '猜你喜欢' },
  { id: 'frequent', label: '最近常做' },
  { id: 'fastest', label: '耗时最短' },
  { id: 'lowestCal', label: '热量最低' },
];

const COOK_METHODS: CookMethod[] = ['炒锅', '汤锅', '烤箱', '免开火'];
const TIME_OPTIONS: Array<{ id: Exclude<TimeLimit, 'all'>; label: string }> = [
  { id: '15', label: '15分钟内' },
  { id: '30', label: '30分钟内' },
  { id: '60', label: '1小时内' },
];
const AUDIENCES: AudienceTag[] = ['新手小白', '健身减脂', '宝宝辅食', '全家共享'];
const DIFFICULTIES: Difficulty[] = ['简单', '中等', '进阶'];
const FLAVORS: FlavorTag[] = ['清淡', '家常', '香辣', '酸甜'];

export const RecipesPage: React.FC = () => {
  const {
    profile,
    selectedMoodId,
    recipes,
    ingredients,
    fridgeItems,
    recentRecipeIds,
    favorites,
    recipeIngredientFilter,
    setRecipeIngredientFilter,
    getFridgeMatchForRecipe,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    navigate,
    switchTab,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [browseTab, setBrowseTab] = useState<'curated' | 'fridge'>('curated');
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER);
  const [draftFilter, setDraftFilter] = useState<FilterState>(DEFAULT_FILTER);
  const [draftIngredientFilter, setDraftIngredientFilter] = useState<string | null>(null);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  const activeMoodMeta = useMemo(
    () => MOOD_OPTIONS.find((m) => m.id === selectedMoodId) ?? MOOD_OPTIONS[0],
    [selectedMoodId]
  );

  const expiringNames = useMemo(
    () => fridgeItems.filter((i) => i.remainingDays <= 2).map((i) => i.name),
    [fridgeItems]
  );

  // 为每道菜谱计算个性化推荐得分与推荐理由（综合心情、饮食目标、辣度偏好、历史常做、冰箱库存、忌口避让）
  const personalizedMetaMap = useMemo(() => {
    const map = new Map<string, { score: number; reason: string }>();

    recipes.forEach((r) => {
      let score = Math.min(25, r.likes / 120);
      const reasons: string[] = [];

      // 忌口降权
      const hitsDislike = profile.dislikes.some((dis) =>
        r.ingredients.some((ing) => ing.name.includes(dis)) || r.name.includes(dis)
      );
      if (hitsDislike) {
        score -= 40;
      }

      // 今日心情匹配
      if (r.moods.includes(selectedMoodId)) {
        score += 24;
        reasons.push(`贴合「${activeMoodMeta.label}」心情`);
      }

      // 饮食目标与人群画像
      if (profile.dietGoal === '减脂轻食' && (r.audience.includes('健身减脂') || r.calories <= 320)) {
        score += 18;
        reasons.push('契合减脂轻食');
      } else if (profile.dietGoal === '增肌高蛋白' && r.protein >= 22) {
        score += 18;
        reasons.push('高蛋白增肌优选');
      } else if (profile.dietGoal === '重口解馋' && (r.flavors.includes('香辣') || r.spiceLevel !== '不辣')) {
        score += 16;
        reasons.push('香辣过瘾解馋');
      }

      if (profile.persona === 'novice' && r.audience.includes('新手小白')) {
        score += 12;
        if (reasons.length === 0) reasons.push('新手零翻车');
      } else if (profile.persona === 'mom' && r.audience.includes('宝宝辅食')) {
        score += 14;
        if (reasons.length === 0) reasons.push('温和营养辅食');
      }

      // 辣度偏好匹配
      if (profile.spiceLevel === '不辣' && r.spiceLevel === '不辣') {
        score += 6;
      } else if (profile.spiceLevel !== '不辣' && r.spiceLevel === profile.spiceLevel) {
        score += 10;
      }

      // 冰箱现有食材匹配
      const match = getFridgeMatchForRecipe(r);
      if (match.matched.length > 0) {
        score += Math.round(match.ratio * 22);
        const usesExp = match.matched.some((m) =>
          expiringNames.some((exp) => exp.includes(m) || m.includes(exp))
        );
        if (usesExp) {
          score += 14;
          reasons.unshift('优先消耗临期食材');
        } else if (match.ratio >= 0.5) {
          reasons.push(`冰箱已有 ${match.matched.length}/${match.totalMain}`);
        }
      }

      // 历史浏览与收藏加权
      const recentIdx = recentRecipeIds.indexOf(r.id);
      if (recentIdx !== -1) {
        score += Math.max(4, 14 - recentIdx * 2);
        if (reasons.length === 0) reasons.push('最近常做喜爱');
      }
      if (favorites.recipes.includes(r.id)) {
        score += 10;
        if (reasons.length === 0) reasons.push('你的心水收藏');
      }

      map.set(r.id, {
        score,
        reason: reasons[0] ?? `${r.cookTime}分钟 · ${r.difficulty}易上手`,
      });
    });

    return map;
  }, [
    recipes,
    profile,
    selectedMoodId,
    activeMoodMeta.label,
    getFridgeMatchForRecipe,
    expiringNames,
    recentRecipeIds,
    favorites.recipes,
  ]);

  // 顶部「为你推荐 · 每日个性化推荐」精选 5 道
  const dailyPersonalizedPicks = useMemo(() => {
    return [...recipes]
      .map((recipe) => ({
        recipe,
        meta: personalizedMetaMap.get(recipe.id) ?? { score: 0, reason: '人气家常' },
        match: getFridgeMatchForRecipe(recipe),
      }))
      .sort((a, b) => b.meta.score - a.meta.score)
      .slice(0, 5);
  }, [recipes, personalizedMetaMap, getFridgeMatchForRecipe]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (recipeIngredientFilter) count += 1;
    if (filter.sort !== 'recommend') count += 1;
    if (filter.cookMethod !== 'all') count += 1;
    if (filter.timeLimit !== 'all') count += 1;
    if (filter.audience !== 'all') count += 1;
    if (filter.difficulty !== 'all') count += 1;
    if (filter.flavor !== 'all') count += 1;
    return count;
  }, [filter, recipeIngredientFilter]);

  const activeFilterTags = useMemo(() => {
    const tags: Array<{
      id: string;
      label: string;
      isIngredient?: boolean;
      onRemove: () => void;
    }> = [];

    if (recipeIngredientFilter) {
      tags.push({
        id: 'ingredient',
        label: `含食材：${recipeIngredientFilter}`,
        isIngredient: true,
        onRemove: () => setRecipeIngredientFilter(null),
      });
    }
    if (filter.cookMethod !== 'all') {
      tags.push({
        id: 'cookMethod',
        label: `方式：${filter.cookMethod}`,
        onRemove: () => setFilter((f) => ({ ...f, cookMethod: 'all' })),
      });
    }
    if (filter.timeLimit !== 'all') {
      const timeLabel =
        TIME_OPTIONS.find((t) => t.id === filter.timeLimit)?.label ?? `${filter.timeLimit}分钟内`;
      tags.push({
        id: 'timeLimit',
        label: timeLabel,
        onRemove: () => setFilter((f) => ({ ...f, timeLimit: 'all' })),
      });
    }
    if (filter.audience !== 'all') {
      tags.push({
        id: 'audience',
        label: filter.audience,
        onRemove: () => setFilter((f) => ({ ...f, audience: 'all' })),
      });
    }
    if (filter.difficulty !== 'all') {
      tags.push({
        id: 'difficulty',
        label: `难度：${filter.difficulty}`,
        onRemove: () => setFilter((f) => ({ ...f, difficulty: 'all' })),
      });
    }
    if (filter.flavor !== 'all') {
      tags.push({
        id: 'flavor',
        label: `口味：${filter.flavor}`,
        onRemove: () => setFilter((f) => ({ ...f, flavor: 'all' })),
      });
    }
    if (filter.sort !== 'recommend') {
      const sortLabel = SORT_OPTIONS.find((s) => s.id === filter.sort)?.label ?? filter.sort;
      tags.push({
        id: 'sort',
        label: `排序：${sortLabel}`,
        onRemove: () => setFilter((f) => ({ ...f, sort: 'recommend' })),
      });
    }
    return tags;
  }, [filter, recipeIngredientFilter, setRecipeIngredientFilter]);

  const getIngredientMatchedIdSet = (ingredientName: string | null) => {
    if (!ingredientName) return null;
    const cat = ingredients.find(
      (i) =>
        i.name === ingredientName ||
        i.name.includes(ingredientName) ||
        ingredientName.includes(i.name)
    );
    return new Set(cat?.relatedRecipeIds ?? []);
  };

  const applyFilterToRecipes = (
    targetFilter: FilterState,
    queryText: string,
    targetIngredientFilter: string | null
  ) => {
    const q = queryText.trim().toLowerCase();
    const matchedIds = getIngredientMatchedIdSet(targetIngredientFilter);
    const list = recipes.filter((r) => {
      if (targetIngredientFilter) {
        const matchByIng =
          (matchedIds?.has(r.id) ?? false) ||
          r.ingredients.some(
            (i) =>
              i.name.includes(targetIngredientFilter) || targetIngredientFilter.includes(i.name)
          );
        if (!matchByIng) return false;
      }
      if (q) {
        const hit =
          r.name.toLowerCase().includes(q) ||
          r.subtitle.toLowerCase().includes(q) ||
          r.tags.some((t) => t.toLowerCase().includes(q)) ||
          r.ingredients.some((i) => i.name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (targetFilter.cookMethod !== 'all' && r.cookMethod !== targetFilter.cookMethod) {
        return false;
      }
      if (targetFilter.timeLimit !== 'all' && r.cookTime > Number(targetFilter.timeLimit)) {
        return false;
      }
      if (targetFilter.audience !== 'all' && !r.audience.includes(targetFilter.audience)) {
        return false;
      }
      if (targetFilter.difficulty !== 'all' && r.difficulty !== targetFilter.difficulty) {
        return false;
      }
      if (targetFilter.flavor !== 'all' && !r.flavors.includes(targetFilter.flavor)) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (targetFilter.sort) {
      case 'frequent':
        sorted.sort((a, b) => {
          const idxA = recentRecipeIds.indexOf(a.id);
          const idxB = recentRecipeIds.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return b.cookedCount - a.cookedCount;
        });
        break;
      case 'fastest':
        sorted.sort((a, b) => a.cookTime - b.cookTime);
        break;
      case 'lowestCal':
        sorted.sort((a, b) => a.calories - b.calories);
        break;
      case 'recommend':
      default:
        // 默认按个性化相关度排序（猜你喜欢）
        sorted.sort((a, b) => {
          const sa = personalizedMetaMap.get(a.id)?.score ?? 0;
          const sb = personalizedMetaMap.get(b.id)?.score ?? 0;
          if (sb !== sa) return sb - sa;
          return b.likes - a.likes;
        });
        break;
    }
    return sorted;
  };

  const filteredRecipes = useMemo(
    () => applyFilterToRecipes(filter, searchQuery, recipeIngredientFilter),
    [filter, searchQuery, recipes, ingredients, recentRecipeIds, recipeIngredientFilter, personalizedMetaMap]
  );

  const draftPreviewCount = useMemo(
    () => applyFilterToRecipes(draftFilter, searchQuery, draftIngredientFilter).length,
    [draftFilter, searchQuery, recipes, ingredients, recentRecipeIds, draftIngredientFilter, personalizedMetaMap]
  );

  // 根据冰箱库存实时计算推荐专区
  const fridgeRecommendations = useMemo(() => {
    return [...filteredRecipes]
      .map((recipe) => {
        const match = getFridgeMatchForRecipe(recipe);
        const usesExpiring = match.matched.some((m) =>
          expiringNames.some((exp) => exp.includes(m) || m.includes(exp))
        );
        return { recipe, match, usesExpiring };
      })
      .filter((entry) => entry.match.matched.length > 0)
      .sort((a, b) => {
        if (b.match.ratio !== a.match.ratio) return b.match.ratio - a.match.ratio;
        if (a.usesExpiring !== b.usesExpiring) return a.usesExpiring ? -1 : 1;
        return b.match.matched.length - a.match.matched.length;
      });
  }, [filteredRecipes, getFridgeMatchForRecipe, expiringNames]);

  const openFilterDrawer = () => {
    setDraftFilter(filter);
    setDraftIngredientFilter(recipeIngredientFilter);
    setShowFilterDrawer(true);
  };

  const handleConfirmFilter = () => {
    setFilter(draftFilter);
    setRecipeIngredientFilter(draftIngredientFilter);
    setShowFilterDrawer(false);
  };

  const handleResetAll = () => {
    setFilter(DEFAULT_FILTER);
    setDraftFilter(DEFAULT_FILTER);
    setDraftIngredientFilter(null);
    setSearchQuery('');
    setRecipeIngredientFilter(null);
  };

  const hasQueryOrFilter = activeFilterCount > 0 || searchQuery.trim().length > 0;

  const renderRecipeCard = (recipe: Recipe) => {
    const liked = isLiked('recipes', recipe.id);
    const faved = isFavorited('recipes', recipe.id);
    const match = getFridgeMatchForRecipe(recipe);
    const meta = personalizedMetaMap.get(recipe.id);

    return (
      <div
        key={recipe.id}
        onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
        className="bg-white rounded-[20px] p-2.5 border border-[#E8EFE3] hover:border-[#91A982]/60 shadow-[0_2px_10px_rgba(66,72,63,0.035)] flex gap-3 cursor-pointer transition-all active:scale-[0.99]"
      >
        <div className="relative w-24 h-24 shrink-0 rounded-[14px] overflow-hidden">
          <FoodArt kind={recipe.art} className="w-full h-full" />
          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#42483F]/75 backdrop-blur-xs text-white text-[9.5px] font-semibold">
            {recipe.cookMethod}
          </span>
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-1.5">
              <h3 className="text-[14.5px] font-bold text-[#42483F] truncate">{recipe.name}</h3>
              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  aria-label="点赞"
                  onClick={() => toggleLike('recipes', recipe.id)}
                  className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    liked ? 'bg-[#FDF0EA] text-[#E99A68]' : 'bg-[#FAFAF6] text-[#8A9185]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  aria-label="收藏"
                  onClick={() => toggleFavorite('recipes', recipe.id)}
                  className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    faved ? 'bg-[#E8EFE3] text-[#5B7350]' : 'bg-[#FAFAF6] text-[#8A9185]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" fill={faved ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
            <p className="text-[11.5px] text-[#687063] line-clamp-1 mt-0.5">{recipe.subtitle}</p>
            <div className="flex items-center flex-wrap gap-1 mt-1.5">
              {meta?.reason && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#A45D41] font-semibold">
                  {meta.reason}
                </span>
              )}
              {match.matched.length > 0 && (
                <span className="zf-num text-[10px] px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] font-semibold">
                  冰箱已有 {match.matched.length}/{match.totalMain}
                </span>
              )}
            </div>
          </div>

          <div className="zf-num flex items-center gap-3 text-[11px] text-[#8A9185] pt-1.5 mt-1 border-t border-[#F2F5EF]">
            <span className="inline-flex items-center gap-0.5">
              <Clock className="w-3 h-3 text-[#91A982]" /> {recipe.cookTime}分钟
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Flame className="w-3 h-3 text-[#E99A68]" /> {recipe.calories} kcal
            </span>
            <span>{recipe.difficulty}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
      {/* 顶部标题 + 搜索 + 漏斗多维筛选 */}
      <header className="shrink-0 pt-safe px-4 pb-3 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3]">
        <div className="flex items-end justify-between mb-2.5">
          <div>
            <h1 className="text-[20px] font-bold text-[#42483F] leading-tight">食谱广场</h1>
            <p className="text-[11px] text-[#8A9185] mt-0.5">
              结合你的口味偏好、今日心情与冰箱库存为你精选
            </p>
          </div>
          <span className="zf-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350]">
            {filteredRecipes.length} 道菜谱
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-[#8A9185] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜菜名、食材或标签，如：番茄、雪梨、减脂…"
              className="w-full bg-white border border-[#E8EFE3] rounded-full pl-9 pr-8 py-2 text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none focus:border-[#91A982]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[#5C6657] flex items-center justify-center absolute right-2.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={openFilterDrawer}
            aria-label="打开多维筛选"
            className={`relative w-10 h-10 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              activeFilterCount > 0
                ? 'bg-[#91A982] border-[#91A982] text-white shadow-xs'
                : 'bg-white border-[#E8EFE3] text-[#42483F] hover:bg-[#E8EFE3]/60'
            }`}
          >
            <Filter className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="zf-num absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E99A68] text-white text-[10px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* 已选筛选标签条 */}
        {activeFilterTags.length > 0 && (
          <div
            className="mt-2.5 flex items-center gap-1.5 flex-wrap"
            aria-label="已选筛选条件"
          >
            {activeFilterTags.map((tag) => (
              <span
                key={tag.id}
                className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  tag.isIngredient
                    ? 'bg-[#91A982] text-white'
                    : 'bg-[#E8EFE3] text-[#5B7350]'
                }`}
              >
                <span>{tag.label}</span>
                <button
                  type="button"
                  onClick={tag.onRemove}
                  aria-label={`取消筛选：${tag.label}`}
                  className="w-4 h-4 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={handleResetAll}
              className="text-[11px] font-bold text-[#C8643B] inline-flex items-center gap-0.5 ml-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>清空全部</span>
            </button>
          </div>
        )}

        {/* 快捷场景标签 */}
        <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto no-scrollbar">
          {[
            {
              label: '15分钟快手',
              active: filter.timeLimit === '15',
              toggle: () =>
                setFilter((f) => ({ ...f, timeLimit: f.timeLimit === '15' ? 'all' : '15' })),
            },
            {
              label: '新手零翻车',
              active: filter.audience === '新手小白',
              toggle: () =>
                setFilter((f) => ({
                  ...f,
                  audience: f.audience === '新手小白' ? 'all' : '新手小白',
                })),
            },
            {
              label: '健身减脂',
              active: filter.audience === '健身减脂',
              toggle: () =>
                setFilter((f) => ({
                  ...f,
                  audience: f.audience === '健身减脂' ? 'all' : '健身减脂',
                })),
            },
            {
              label: '宝宝辅食',
              active: filter.audience === '宝宝辅食',
              toggle: () =>
                setFilter((f) => ({
                  ...f,
                  audience: f.audience === '宝宝辅食' ? 'all' : '宝宝辅食',
                })),
            },
            {
              label: '免开火',
              active: filter.cookMethod === '免开火',
              toggle: () =>
                setFilter((f) => ({
                  ...f,
                  cookMethod: f.cookMethod === '免开火' ? 'all' : '免开火',
                })),
            },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.toggle}
              className={`shrink-0 px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors ${
                chip.active
                  ? 'bg-[#42483F] text-white'
                  : 'bg-[#E8EFE3]/85 text-[#5C6657] hover:bg-[#DCE7D5]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </header>

      {/* 主滚动列表 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-24 space-y-4 no-scrollbar">
        {/* 顶部核心专区：为你推荐 · 每日个性化推荐 */}
        {!hasQueryOrFilter && (
          <section className="rounded-[22px] p-3.5 bg-gradient-to-br from-[#EEF4EA] via-[#FAFAF6] to-[#FDF1E8] border border-[#91A982]/25 space-y-3 shadow-[0_3px_14px_rgba(66,72,63,0.04)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#5B7350]">
                  <Sparkles className="w-3.5 h-3.5 text-[#E99A68]" />
                  <span>为你推荐 · 每日个性化推荐</span>
                </div>
                <h2 className="text-[15.5px] font-bold text-[#42483F] mt-0.5">
                  根据「{activeMoodMeta.label}」与{profile.dietGoal}定制
                </h2>
              </div>
              <span className="text-[10.5px] px-2.5 py-0.5 rounded-full bg-white text-[#A45D41] border border-[#E99A68]/30 font-semibold shrink-0">
                每日焕新
              </span>
            </div>

            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
              {dailyPersonalizedPicks.map(({ recipe, meta, match }) => {
                const liked = isLiked('recipes', recipe.id);
                return (
                  <div
                    key={recipe.id}
                    onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                    className="shrink-0 w-[184px] bg-white rounded-[18px] p-2 border border-[#E8EFE3] hover:border-[#91A982]/70 flex flex-col justify-between gap-2 cursor-pointer shadow-[0_2px_10px_rgba(66,72,63,0.04)] transition-all active:scale-[0.98]"
                  >
                    <div>
                      <div className="relative rounded-[13px] overflow-hidden">
                        <FoodArt kind={recipe.art} className="w-full h-24" />
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#42483F]/78 backdrop-blur-xs text-white text-[9.5px] font-semibold max-w-[156px] truncate">
                          {meta.reason}
                        </span>
                      </div>

                      <h3 className="text-[13px] font-bold text-[#42483F] mt-2 truncate">
                        {recipe.name}
                      </h3>
                      <p className="text-[10.5px] text-[#8A9185] truncate mt-0.5">
                        {recipe.cookTime}分钟 · {recipe.difficulty} · {recipe.calories} kcal
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-[#F4F7F1]">
                      <span className="zf-num text-[10px] font-semibold text-[#5B7350]">
                        {match.matched.length > 0
                          ? `冰箱已有 ${match.matched.length}/${match.totalMain}`
                          : `${recipe.cookMethod}推荐`}
                      </span>
                      <button
                        type="button"
                        aria-label={`点赞 ${recipe.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike('recipes', recipe.id);
                        }}
                        className={`inline-flex items-center gap-0.5 text-[10.5px] cursor-pointer ${
                          liked ? 'text-[#E99A68] font-semibold' : 'text-[#8A9185]'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 双标签页切换：猜你喜欢·精选菜谱库 | 根据已有食材推荐 */}
        <div
          className="bg-[#E8EFE3]/85 rounded-2xl p-1 grid grid-cols-2 gap-1"
          role="tablist"
          aria-label="菜谱分类视图"
        >
          <button
            type="button"
            role="tab"
            aria-selected={browseTab === 'curated'}
            onClick={() => setBrowseTab('curated')}
            className={`py-2 px-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              browseTab === 'curated'
                ? 'bg-white text-[#42483F] shadow-xs'
                : 'text-[#687063] hover:text-[#42483F]'
            }`}
          >
            <Flame
              className={`w-3.5 h-3.5 ${browseTab === 'curated' ? 'text-[#E99A68]' : 'text-[#8A9185]'}`}
            />
            <span>{hasQueryOrFilter ? '筛选结果' : '精选菜谱库'}</span>
            <span className="zf-num text-[10.5px] text-[#8A9185]">({filteredRecipes.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={browseTab === 'fridge'}
            onClick={() => setBrowseTab('fridge')}
            className={`py-2 px-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              browseTab === 'fridge'
                ? 'bg-white text-[#42483F] shadow-xs'
                : 'text-[#687063] hover:text-[#42483F]'
            }`}
          >
            <Refrigerator
              className={`w-3.5 h-3.5 ${browseTab === 'fridge' ? 'text-[#6E8760]' : 'text-[#8A9185]'}`}
            />
            <span>按冰箱库存推荐</span>
            <span className="zf-num text-[10.5px] text-[#8A9185]">
              ({fridgeRecommendations.length})
            </span>
          </button>
        </div>

        {/* 视图一：精选菜谱库（猜你喜欢个性排序） */}
        {browseTab === 'curated' ? (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#42483F]">
                {hasQueryOrFilter ? '精准筛选结果' : '猜你喜欢 · 精选菜谱库'}
              </h2>
              <span className="text-[11px] text-[#8A9185]">
                {SORT_OPTIONS.find((s) => s.id === filter.sort)?.label} · 共 {filteredRecipes.length} 道
              </span>
            </div>

            {filteredRecipes.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-6 text-center space-y-2.5">
                <div className="text-[14px] font-bold text-[#42483F]">暂无完全符合条件的菜谱</div>
                <p className="text-xs text-[#8A9185]">
                  可以放宽筛选条件，或前往趣味烹饪实验台自由搭配
                </p>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="px-4 py-2 rounded-full bg-[#91A982] text-white text-xs font-semibold cursor-pointer mt-1"
                >
                  重置全部筛选
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">{filteredRecipes.map(renderRecipeCard)}</div>
            )}
          </section>
        ) : (
          /* 视图二：根据你冰箱里的食材推荐 */
          <section className="space-y-3">
            <div className="rounded-[18px] bg-[#E8EFE3]/70 border border-[#91A982]/25 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#42483F]">
                  实时匹配你的 {fridgeItems.length} 样冰箱库存
                </div>
                <p className="text-[11px] text-[#5C6657] mt-0.5 truncate">
                  {expiringNames.length > 0
                    ? `优先帮你消耗临期食材：${expiringNames.slice(0, 3).join('、')}`
                    : '按现有食材匹配度从高到低推荐'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchTab('ingredients')}
                className="shrink-0 px-3 py-1.5 rounded-full bg-white text-[#5B7350] border border-[#91A982]/35 text-[11px] font-bold cursor-pointer"
              >
                看冰箱
              </button>
            </div>

            {fridgeRecommendations.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-6 text-center space-y-2.5">
                <p className="text-[12.5px] text-[#8A9185]">
                  {hasQueryOrFilter
                    ? '当前筛选条件下暂无冰箱库存匹配的菜谱'
                    : '冰箱里暂无匹配菜谱的食材，去「食材」页录入一些鲜蔬、水果或肉蛋吧'}
                </p>
                <button
                  type="button"
                  onClick={() => (hasQueryOrFilter ? handleResetAll() : switchTab('ingredients'))}
                  className="px-4 py-2 rounded-full bg-[#91A982] text-white text-xs font-semibold cursor-pointer"
                >
                  {hasQueryOrFilter ? '重置全部筛选' : '去录入冰箱食材'}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {fridgeRecommendations.map(({ recipe, match, usesExpiring }) => {
                  const pct = Math.round(match.ratio * 100);
                  return (
                    <div
                      key={recipe.id}
                      onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                      className="bg-white rounded-[20px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 flex items-center gap-3 cursor-pointer shadow-[0_2px_10px_rgba(66,72,63,0.035)]"
                    >
                      <div className="relative w-22 h-22 shrink-0 rounded-[14px] overflow-hidden">
                        <FoodArt kind={recipe.art} className="w-full h-full" />
                        {usesExpiring && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-[#D96B52] text-white text-[9px] font-bold">
                            优先耗临期
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[14px] font-bold text-[#42483F] truncate">
                            {recipe.name}
                          </h3>
                          <span className="zf-num text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] shrink-0">
                            匹配 {pct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#E8EFE3] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(14, pct)}%`,
                              backgroundColor: usesExpiring ? '#E99A68' : '#91A982',
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-[#687063] truncate">
                          冰箱已有：{match.matched.join(' · ')}（{match.matched.length}/{match.totalMain}）
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* 多维筛选抽屉 */}
      {showFilterDrawer && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
          onClick={() => setShowFilterDrawer(false)}
        >
          <div
            className="w-full max-h-[86%] flex flex-col overflow-hidden animate-zf-pop bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 pt-2.5 pb-1 flex justify-center bg-white">
              <span className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
            </div>

            <div className="shrink-0 px-4 pb-3 pt-1 bg-white border-b border-[#E8EFE3] flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-bold text-[#42483F]">多维菜谱筛选</h3>
                <p className="text-[11px] text-[#8A9185]">按烹饪方式、时间、人群与口味精准筛菜</p>
              </div>
              <button
                type="button"
                onClick={() => setShowFilterDrawer(false)}
                aria-label="关闭筛选抽屉"
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 no-scrollbar">
              {draftIngredientFilter && (
                <div className="px-3 py-2 rounded-[14px] bg-[#E8EFE3] border border-[#91A982]/45 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold text-[#42483F]">
                      当前含食材限定：{draftIngredientFilter}
                    </div>
                    <div className="text-[10px] text-[#5C6657]">
                      可单独取消，或点左下角「重置全部」一并清除
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftIngredientFilter(null)}
                    className="shrink-0 inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-white text-[#5B7350] text-[10.5px] font-bold cursor-pointer"
                  >
                    <X className="w-3 h-3" /> 取消
                  </button>
                </div>
              )}

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">排序依据</div>
                <div className="grid grid-cols-2 gap-2">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({
                          ...d,
                          sort: d.sort === opt.id && opt.id !== 'recommend' ? 'recommend' : opt.id,
                        }))
                      }
                      className={`py-2 px-3 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.sort === opt.id
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">烹饪方式</div>
                <div className="grid grid-cols-4 gap-2">
                  {COOK_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, cookMethod: d.cookMethod === m ? 'all' : m }))
                      }
                      className={`py-2 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.cookMethod === m
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">烹饪时间</div>
                <div className="grid grid-cols-3 gap-2">
                  {TIME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, timeLimit: d.timeLimit === t.id ? 'all' : t.id }))
                      }
                      className={`zf-num py-2 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.timeLimit === t.id
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">适用人群</div>
                <div className="grid grid-cols-2 gap-2">
                  {AUDIENCES.map((aud) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, audience: d.audience === aud ? 'all' : aud }))
                      }
                      className={`py-2 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.audience === aud
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {aud}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">制作难度</div>
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, difficulty: d.difficulty === diff ? 'all' : diff }))
                      }
                      className={`py-2 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.difficulty === diff
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#42483F] mb-2">风味口感</div>
                <div className="grid grid-cols-4 gap-2">
                  {FLAVORS.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, flavor: d.flavor === fl ? 'all' : fl }))
                      }
                      className={`py-2 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${
                        draftFilter.flavor === fl
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 px-4 py-3 pb-safe bg-white border-t border-[#E8EFE3] flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDraftFilter(DEFAULT_FILTER);
                  setDraftIngredientFilter(null);
                }}
                className="px-4 py-2.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmFilter}
                className="zf-num flex-1 py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                确定（查看 {draftPreviewCount} 道菜谱）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecipesPage;
