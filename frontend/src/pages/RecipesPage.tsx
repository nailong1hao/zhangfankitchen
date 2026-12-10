import React, { useMemo, useState } from 'react';
import {
  Clock,
  Filter,
  Flame,
  Heart,
  Refrigerator,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import type { AudienceTag, CookMethod, Difficulty, FlavorTag } from '../types';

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
  { id: 'recommend', label: '综合推荐' },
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
    uiStyleId,
    recipes,
    ingredients,
    fridgeItems,
    recentRecipeIds,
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

  const isModern = uiStyleId === 'modern';
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER);
  const [draftFilter, setDraftFilter] = useState<FilterState>(DEFAULT_FILTER);
  const [draftIngredientFilter, setDraftIngredientFilter] = useState<string | null>(null);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  const expiringNames = useMemo(
    () => fridgeItems.filter((i) => i.remainingDays <= 2).map((i) => i.name),
    [fridgeItems]
  );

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
        label: `烹饪方式：${filter.cookMethod}`,
        onRemove: () => setFilter((f) => ({ ...f, cookMethod: 'all' })),
      });
    }
    if (filter.timeLimit !== 'all') {
      const timeLabel = TIME_OPTIONS.find((t) => t.id === filter.timeLimit)?.label ?? `${filter.timeLimit}分钟内`;
      tags.push({
        id: 'timeLimit',
        label: `耗时：${timeLabel}`,
        onRemove: () => setFilter((f) => ({ ...f, timeLimit: 'all' })),
      });
    }
    if (filter.audience !== 'all') {
      tags.push({
        id: 'audience',
        label: `人群：${filter.audience}`,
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
              i.name.includes(targetIngredientFilter) ||
              targetIngredientFilter.includes(i.name)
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
        sorted.sort((a, b) => b.likes - a.likes);
        break;
    }
    return sorted;
  };

  const filteredRecipes = useMemo(
    () => applyFilterToRecipes(filter, searchQuery, recipeIngredientFilter),
    [filter, searchQuery, recipes, ingredients, recentRecipeIds, recipeIngredientFilter]
  );

  const draftPreviewCount = useMemo(
    () => applyFilterToRecipes(draftFilter, searchQuery, draftIngredientFilter).length,
    [draftFilter, searchQuery, recipes, ingredients, recentRecipeIds, draftIngredientFilter]
  );

  // 根据冰箱库存实时计算推荐专区
  const fridgeRecommendations = useMemo(() => {
    return [...recipes]
      .map((recipe) => {
        const match = getFridgeMatchForRecipe(recipe);
        const usesExpiring = match.matched.some((m) =>
          expiringNames.some((exp) => exp.includes(m) || m.includes(exp))
        );
        return { recipe, match, usesExpiring };
      })
      .sort((a, b) => {
        if (b.match.ratio !== a.match.ratio) return b.match.ratio - a.match.ratio;
        if (a.usesExpiring !== b.usesExpiring) return a.usesExpiring ? -1 : 1;
        return b.match.matched.length - a.match.matched.length;
      })
      .slice(0, 5);
  }, [recipes, getFridgeMatchForRecipe, expiringNames]);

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

  const topRecipes = filteredRecipes.slice(0, 4);
  const restRecipes = filteredRecipes.slice(4);

  const renderRecipeCard = (recipe: (typeof recipes)[number]) => {
    const liked = isLiked('recipes', recipe.id);
    const faved = isFavorited('recipes', recipe.id);
    const match = getFridgeMatchForRecipe(recipe);

    return (
      <div
        key={recipe.id}
        onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
        className="zf-card p-2.5 flex gap-3 cursor-pointer"
      >
        <div className="relative w-24 h-24 shrink-0">
          <FoodArt kind={recipe.art} className="w-full h-full" />
          <span
            className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide"
            style={{
              backgroundColor: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            {recipe.cookMethod}
          </span>
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-1.5">
              <h3 className="zf-display text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {recipe.name}
              </h3>
              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  aria-label="点赞"
                  onClick={() => toggleLike('recipes', recipe.id)}
                  className="w-6 h-6 flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: liked ? 'var(--danger-soft)' : 'var(--bg-soft)',
                    color: liked ? 'var(--danger)' : 'var(--text-muted)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  aria-label="收藏"
                  onClick={() => toggleFavorite('recipes', recipe.id)}
                  className="w-6 h-6 flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: faved ? 'var(--accent-soft)' : 'var(--bg-soft)',
                    color: faved ? 'var(--accent)' : 'var(--text-muted)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  <Star className="w-3.5 h-3.5" fill={faved ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
            <p className="text-[11px] line-clamp-1 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {recipe.subtitle}
            </p>
            <div className="flex items-center flex-wrap gap-1 mt-1.5">
              {recipe.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] px-1.5 py-0.5 font-medium"
                  style={{
                    backgroundColor: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {tag}
                </span>
              ))}
              {match.matched.length > 0 && (
                <span
                  className="zf-num text-[10px] px-1.5 py-0.5 font-semibold"
                  style={{
                    backgroundColor: 'var(--success-soft)',
                    color: 'var(--success)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  冰箱已有 {match.matched.length}/{match.totalMain}
                </span>
              )}
            </div>
          </div>

          <div
            className="zf-num flex items-center gap-3 text-[11px] pt-1.5 border-t"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}
          >
            <span className="inline-flex items-center gap-0.5">
              <Clock className="w-3 h-3" /> {recipe.cookTime}m
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Flame className="w-3 h-3" /> {recipe.calories} kcal
            </span>
            <span>{recipe.difficulty}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶栏搜索 + 右侧漏斗多维筛选按钮（3-1） */}
      <header
        className="shrink-0 pt-safe px-4 pb-3 border-b"
        style={
          isModern
            ? {
                backgroundColor: 'var(--glass-bg-strong)',
                backdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                WebkitBackdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                borderColor: 'var(--glass-border, var(--border))',
              }
            : {
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
              }
        }
      >
        <div className="flex items-end justify-between mb-2.5">
          <div>
            <div className="zf-eyebrow">CURATED RECIPES</div>
            <h1 className="zf-display text-lg font-bold tracking-tight mt-0.5" style={{ color: 'var(--text-primary)' }}>
              食谱目录与发现
            </h1>
          </div>
          <span
            className="zf-num text-[11px] font-semibold px-2 py-0.5"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--brand-strong)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            {filteredRecipes.length} 道菜谱
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <Search
              className="w-3.5 h-3.5 absolute left-3 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜菜名、食材或标签，如：番茄、鸡胸、快手…"
              className="zf-input w-full pl-8 pr-8 py-2 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 漏斗筛选按钮 */}
          <button
            type="button"
            onClick={openFilterDrawer}
            aria-label="打开多维筛选"
            className={`relative flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer shrink-0 ${
              activeFilterCount > 0 ? 'zf-btn-primary' : 'zf-btn-secondary'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <span
                className="zf-num min-w-[16px] h-4 px-1 text-[10px] font-bold flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--brand-strong)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* 醒目「已选筛选标签条」：每一项均可点击 × 独立取消，右侧一键清空全部 */}
        {activeFilterTags.length > 0 && (
          <div
            className="mt-2.5 px-2.5 py-2 flex items-center gap-2 border"
            style={{
              backgroundColor: 'var(--bg-soft)',
              borderColor: recipeIngredientFilter ? 'var(--brand)' : 'var(--border-strong)',
              borderRadius: 'var(--r-btn)',
            }}
            aria-label="已选筛选条件"
          >
            <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {activeFilterTags.map((tag) => (
                <span
                  key={tag.id}
                  className="shrink-0 inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[11px] font-semibold"
                  style={
                    tag.isIngredient
                      ? {
                          backgroundColor: 'var(--brand)',
                          color: 'var(--text-on-brand, #FFFFFF)',
                          borderRadius: 'var(--r-chip)',
                        }
                      : {
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand-strong)',
                          border: '1px solid var(--brand)',
                          borderRadius: 'var(--r-chip)',
                        }
                  }
                >
                  <span>{tag.label}</span>
                  <button
                    type="button"
                    onClick={tag.onRemove}
                    aria-label={`取消筛选：${tag.label}`}
                    className="w-4 h-4 inline-flex items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-80"
                    style={
                      tag.isIngredient
                        ? {
                            backgroundColor: 'rgba(255, 255, 255, 0.22)',
                            color: 'var(--text-on-brand, #FFFFFF)',
                          }
                        : {
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--brand-strong)',
                          }
                    }
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={handleResetAll}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              <RotateCcw className="w-3 h-3" /> 清空全部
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
              className={`shrink-0 px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                chip.active ? 'zf-chip-active' : 'zf-chip'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </header>

      {/* 主滚动列表 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-24 space-y-5 no-scrollbar">
        {/* 上部：精选/筛选结果 */}
        <section className="space-y-2.5">
          <div className="flex items-end justify-between pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow">{activeFilterCount > 0 || searchQuery ? 'FILTERED' : 'FEATURED'}</div>
              <h2 className="zf-display text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {activeFilterCount > 0 || searchQuery ? '筛选结果' : '精选人气食谱'}
              </h2>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {SORT_OPTIONS.find((s) => s.id === filter.sort)?.label}
            </span>
          </div>

          {filteredRecipes.length === 0 ? (
            <div className="zf-card p-6 text-center space-y-2">
              <div className="zf-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                暂无完全符合条件的食谱
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                可放宽筛选条件，或前往趣味搭配实验台自由组合
              </p>
              <button
                type="button"
                onClick={handleResetAll}
                className="zf-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer mt-1"
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">{topRecipes.map(renderRecipeCard)}</div>
          )}
        </section>

        {/* 中部高亮专区：根据你冰箱里的食材推荐 */}
        <section
          className="p-3.5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-soft)',
            border: 'var(--border-w) solid var(--border-strong)',
            borderRadius: 'var(--r-card)',
          }}
        >
          <div className="flex items-end justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow flex items-center gap-1">
                <Refrigerator className="w-3 h-3" /> FRIDGE MATCH
              </div>
              <h2 className="zf-display text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                根据你冰箱里的食材推荐
              </h2>
              <p className="zf-num text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                实时匹配你的 {fridgeItems.length} 样库存，优先消耗临期食材
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchTab('ingredients')}
              className="zf-btn-secondary shrink-0 text-[11px] font-semibold px-2.5 py-1 cursor-pointer"
            >
              看冰箱
            </button>
          </div>

          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
            {fridgeRecommendations.map(({ recipe, match, usesExpiring }) => {
              const pct = Math.round(match.ratio * 100);
              return (
                <div
                  key={recipe.id}
                  onClick={() => navigate({ name: 'recipe-learn', recipeId: recipe.id })}
                  className="zf-card shrink-0 w-[196px] p-2.5 flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="relative">
                      <FoodArt kind={recipe.art} className="w-full h-24" />
                      {usesExpiring && (
                        <span
                          className="absolute top-1.5 left-1.5 text-[9px] font-semibold px-1.5 py-0.5"
                          style={{
                            backgroundColor: 'var(--danger)',
                            color: 'var(--text-on-brand, #FFFFFF)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          优先消耗临期
                        </span>
                      )}
                      <span
                        className="zf-num absolute bottom-1.5 right-1.5 text-[10px] font-bold px-1.5 py-0.5"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          color: 'var(--brand-strong)',
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {pct}%
                      </span>
                    </div>

                    <h3 className="zf-display text-xs font-bold mt-2 truncate" style={{ color: 'var(--text-primary)' }}>
                      {recipe.name}
                    </h3>

                    <div className="mt-1.5 space-y-1">
                      <div className="zf-num flex items-center justify-between text-[10px]">
                        <span className="font-semibold" style={{ color: 'var(--success)' }}>
                          冰箱已有 {match.matched.length}/{match.totalMain} 种食材
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>{recipe.cookTime}m</span>
                      </div>
                      <div className="w-full h-[3px] overflow-hidden" style={{ backgroundColor: 'var(--bg-soft)' }}>
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${Math.max(12, pct)}%`,
                            backgroundColor: usesExpiring ? 'var(--brand)' : 'var(--success)',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>
                    {match.matched.length > 0 ? `已有：${match.matched.join(' · ')}` : '家中常备食材可做'}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 下部：更多灵感好菜 */}
        {restRecipes.length > 0 && (
          <section className="space-y-2.5">
            <div className="pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow">MORE INSPIRATION</div>
              <h2 className="zf-display text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                更多灵感好菜
              </h2>
            </div>
            <div className="space-y-2.5">{restRecipes.map(renderRecipeCard)}</div>
          </section>
        )}
      </div>

      {/* 3-2 多维筛选抽屉 */}
      {showFilterDrawer && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setShowFilterDrawer(false)}
        >
          <div
            className="zf-modal w-full max-h-[86%] flex flex-col overflow-hidden animate-zf-pop"
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              borderLeft: 'none',
              borderRight: 'none',
              borderBottom: 'none',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 pt-2 pb-1 flex justify-center">
              <span
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: 'var(--border-strong)' }}
              />
            </div>

            <div
              className="shrink-0 px-4 pb-3 pt-1 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">MULTI-FILTER</div>
                <h3 className="zf-display text-base font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  多维食谱筛选
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFilterDrawer(false)}
                aria-label="关闭筛选抽屉"
                className="w-8 h-8 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 no-scrollbar">
              {/* 外部食材联动筛选状态提示与取消 */}
              {draftIngredientFilter && (
                <div
                  className="px-3 py-2 flex items-center justify-between gap-2 border"
                  style={{
                    backgroundColor: 'var(--brand-soft)',
                    borderColor: 'var(--brand)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold" style={{ color: 'var(--brand-strong)' }}>
                      当前含食材限定：{draftIngredientFilter}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                      可单独取消，或点左下角「重置全部」一并清除
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftIngredientFilter(null)}
                    className="shrink-0 inline-flex items-center gap-0.5 px-2 py-1 text-[10.5px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      color: 'var(--brand-strong)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    <X className="w-3 h-3" /> 取消食材
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    排序依据
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    再次点击可恢复「综合推荐」
                  </span>
                </div>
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
                      className={`py-2 px-3 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.sort === opt.id ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                  烹饪方式
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {COOK_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, cookMethod: d.cookMethod === m ? 'all' : m }))
                      }
                      className={`py-2 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.cookMethod === m ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                  烹饪时间
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {TIME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, timeLimit: d.timeLimit === t.id ? 'all' : t.id }))
                      }
                      className={`zf-num py-2 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.timeLimit === t.id ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                  适用人群
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {AUDIENCES.map((aud) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, audience: d.audience === aud ? 'all' : aud }))
                      }
                      className={`py-2 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.audience === aud ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {aud}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                  制作难度
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, difficulty: d.difficulty === diff ? 'all' : diff }))
                      }
                      className={`py-2 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.difficulty === diff ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
                  风味口感
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {FLAVORS.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() =>
                        setDraftFilter((d) => ({ ...d, flavor: d.flavor === fl ? 'all' : fl }))
                      }
                      className={`py-2 text-xs font-semibold justify-center cursor-pointer ${
                        draftFilter.flavor === fl ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className="shrink-0 px-4 py-3 border-t pb-safe flex items-center gap-2.5"
              style={{ borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setDraftFilter(DEFAULT_FILTER);
                  setDraftIngredientFilter(null);
                }}
                className="zf-btn-secondary px-4 py-2.5 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                title="重置全部筛选条件（含食材筛选与排序）"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{draftIngredientFilter ? '重置全部（含食材）' : '重置全部'}</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmFilter}
                className="zf-btn-primary zf-num flex-1 py-2.5 text-xs font-semibold cursor-pointer"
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
