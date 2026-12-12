import React, { useMemo } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Flame,
  Heart,
  Plus,
  Refrigerator,
  ShoppingBasket,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FoodArt } from '../FoodArt';
import type { IngredientCategory } from '../../types';

interface IngredientRecipeModalProps {
  ingredientName: string;
  emoji?: string;
  category?: IngredientCategory;
  nutritionHint?: string;
  onClose: () => void;
}

export const IngredientRecipeModal: React.FC<IngredientRecipeModalProps> = ({
  ingredientName,
  emoji,
  category,
  nutritionHint,
  onClose,
}) => {
  const {
    ingredients,
    recipes,
    fridgeItems,
    basketNames,
    toggleBasketItem,
    addFridgeItem,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    getFridgeMatchForRecipe,
    navigate,
    switchTab,
    setRecipeIngredientFilter,
    openRecipesByIngredient,
    showToast,
  } = useApp();

  const catalogItem = useMemo(
    () =>
      ingredients.find(
        (i) => i.name === ingredientName || i.name.includes(ingredientName) || ingredientName.includes(i.name)
      ),
    [ingredients, ingredientName]
  );

  const fridgeEntry = useMemo(
    () =>
      fridgeItems.find(
        (f) => f.name === ingredientName || f.name.includes(ingredientName) || ingredientName.includes(f.name)
      ),
    [fridgeItems, ingredientName]
  );

  const relatedRecipes = useMemo(() => {
    const idSet = new Set(catalogItem?.relatedRecipeIds ?? []);
    return recipes.filter(
      (r) =>
        idSet.has(r.id) ||
        r.ingredients.some(
          (ing) => ing.name.includes(ingredientName) || ingredientName.includes(ing.name)
        )
    );
  }, [catalogItem, ingredientName, recipes]);

  const inBasket = basketNames.includes(ingredientName);
  const displayEmoji = emoji ?? catalogItem?.emoji ?? '🥗';
  const displayCategory = category ?? catalogItem?.category ?? '鲜蔬';
  const displayHint = nutritionHint ?? catalogItem?.nutritionHint ?? '家常百搭好食材，营养新鲜';

  const handleQuickAddFridge = () => {
    if (fridgeEntry) {
      const daysLabel =
        fridgeEntry.remainingDays <= 0 ? '今日到期' : `预计保鲜 ${fridgeEntry.remainingDays} 天`;
      showToast(`冰箱已有「${fridgeEntry.name}」（${daysLabel}）`, 'info');
      return;
    }
    const defaultDays = catalogItem?.defaultShelfDays ?? 7;
    addFridgeItem({
      ingredientId: catalogItem?.id,
      name: ingredientName,
      category: displayCategory,
      emoji: displayEmoji,
      remainingDays: displayCategory === '调料' ? defaultDays : Math.min(30, Math.max(1, defaultDays)),
      inputType: displayCategory === '调料' ? 'seasoning' : 'fresh',
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
      style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
      onClick={onClose}
    >
      <div
        className="zf-modal w-full max-h-[82%] flex flex-col animate-zf-pop overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-page)',
          borderBottom: 'none',
          borderLeft: 'none',
          borderRight: 'none',
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部拖拽指示条 */}
        <div
          className="shrink-0 flex justify-center pt-2.5 pb-1"
          style={{ backgroundColor: 'var(--bg-card)' }}
        >
          <span
            aria-hidden="true"
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {/* 头部信息 */}
        <div
          className="shrink-0 px-4 pt-1.5 pb-3.5 border-b"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 flex items-center justify-center text-2xl shrink-0"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  border: 'var(--border-w) solid var(--border)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                {displayEmoji}
              </div>
              <div className="min-w-0">
                <div className="zf-eyebrow">QUICK RECIPE MATCH</div>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <h3 className="zf-display text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {ingredientName}
                  </h3>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      color: 'var(--brand-strong)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    {displayCategory}
                  </span>
                  {fridgeEntry && (
                    <span
                      className="text-[10px] font-semibold px-1.5 py-0.5 shrink-0"
                      style={{
                        backgroundColor: 'var(--success-soft)',
                        color: 'var(--success)',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      冰箱已有
                    </span>
                  )}
                </div>
                <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                  {displayHint}
                </p>
                {fridgeEntry && (
                  <p
                    className="zf-num text-[11px] mt-0.5 font-medium"
                    style={{ color: fridgeEntry.remainingDays <= 2 ? 'var(--danger)' : 'var(--success)' }}
                  >
                    {fridgeEntry.remainingDays <= 0
                      ? '冰箱已有 · 今日到期，建议优先烹饪'
                      : fridgeEntry.remainingDays <= 2
                        ? `冰箱已有 · 剩余 ${fridgeEntry.remainingDays} 天 · 建议优先消耗`
                        : `冰箱已有 · 预计保鲜 ${fridgeEntry.remainingDays} 天`}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 快捷动作：清晰区分「菜篮子（做菜待选）」与「我的食材（冰箱已有）」 */}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                toggleBasketItem(ingredientName);
                showToast(
                  inBasket ? `已将「${ingredientName}」移出菜篮子` : `已将「${ingredientName}」加入菜篮子`,
                  'success'
                );
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs cursor-pointer ${
                inBasket ? 'zf-btn-primary' : 'zf-btn-secondary'
              }`}
            >
              {inBasket ? <Check className="w-3.5 h-3.5" /> : <ShoppingBasket className="w-3.5 h-3.5" />}
              {inBasket ? '已在菜篮子 · 移出' : '加入菜篮子'}
            </button>
            <button
              type="button"
              onClick={handleQuickAddFridge}
              className="zf-btn-secondary flex items-center justify-center gap-1.5 py-2 px-3 text-xs cursor-pointer"
              style={{ color: fridgeEntry ? 'var(--success)' : 'var(--text-primary)' }}
            >
              {fridgeEntry ? <Refrigerator className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {fridgeEntry ? '冰箱已有' : '加入我的食材'}
            </button>
          </div>
        </div>

        {/* 对应食谱列表 */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 no-scrollbar">
          <div className="flex items-center justify-between pb-1 border-b" style={{ borderColor: 'var(--border)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              可用「{ingredientName}」做的推荐菜谱
            </span>
            <span className="zf-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              共 {relatedRecipes.length} 道
            </span>
          </div>

          {relatedRecipes.length === 0 ? (
            <div className="zf-card p-6 text-center space-y-3">
              <div className="text-2xl" aria-hidden="true">
                {displayEmoji}
              </div>
              <div className="space-y-1">
                <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  暂未找到包含「{ingredientName}」的内置菜谱
                </div>
                <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  可以把「{ingredientName}」先加入菜篮子自由搭配，或让小厨 AI 助手为你现场定制一道菜。
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate({
                      name: 'assistant',
                      initialPrompt: `家里有${ingredientName}，请帮我推荐一道简单好吃的家常做法！`,
                    });
                  }}
                  className="zf-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  问小厨 AI 怎么做
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setRecipeIngredientFilter(null);
                    switchTab('recipes');
                  }}
                  className="zf-btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  浏览全部食谱
                </button>
              </div>
            </div>
          ) : (
            relatedRecipes.map((recipe) => {
              const liked = isLiked('recipes', recipe.id);
              const faved = isFavorited('recipes', recipe.id);
              const match = getFridgeMatchForRecipe(recipe);

              return (
                <div
                  key={recipe.id}
                  onClick={() => {
                    onClose();
                    navigate({ name: 'recipe-learn', recipeId: recipe.id });
                  }}
                  className="zf-card zf-modern-hover p-2.5 flex items-center gap-3 cursor-pointer"
                >
                  <FoodArt kind={recipe.art} className="w-20 h-20 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="zf-display text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {recipe.name}
                      </h4>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label="点赞食谱"
                          onClick={() => toggleLike('recipes', recipe.id)}
                          className="w-7 h-7 flex items-center justify-center cursor-pointer"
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
                          aria-label="收藏食谱"
                          onClick={() => toggleFavorite('recipes', recipe.id)}
                          className="w-7 h-7 flex items-center justify-center cursor-pointer"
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
                    <div className="zf-num flex items-center flex-wrap gap-2 mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3" /> {recipe.cookTime}m
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="w-3 h-3" /> {recipe.calories} kcal
                      </span>
                      <span
                        className="px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: 'var(--success-soft)',
                          color: 'var(--success)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        冰箱已有 {match.matched.length}/{match.totalMain}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 底部查看全部 */}
        <div
          className="shrink-0 px-4 py-3 border-t pb-safe"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              if (relatedRecipes.length === 0) {
                setRecipeIngredientFilter(null);
                switchTab('recipes');
              } else {
                openRecipesByIngredient(ingredientName);
              }
            }}
            className="zf-btn-secondary w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            {relatedRecipes.length === 0
              ? '浏览全部内置食谱'
              : `查看「${ingredientName}」能做的全部食谱`}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
