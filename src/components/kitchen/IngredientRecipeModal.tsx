import React, { useMemo } from 'react';
import {
  ChevronRight,
  Clock,
  Flame,
  Heart,
  Plus,
  Refrigerator,
  ShoppingBasket,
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
    const matched = recipes.filter(
      (r) =>
        idSet.has(r.id) ||
        r.ingredients.some(
          (ing) => ing.name.includes(ingredientName) || ingredientName.includes(ing.name)
        )
    );
    return matched.length > 0 ? matched : recipes.slice(0, 3);
  }, [catalogItem, ingredientName, recipes]);

  const inBasket = basketNames.includes(ingredientName);
  const displayEmoji = emoji ?? catalogItem?.emoji ?? '🥗';
  const displayCategory = category ?? catalogItem?.category ?? '鲜蔬';
  const displayHint = nutritionHint ?? catalogItem?.nutritionHint ?? '家常百搭好食材，营养新鲜';

  const handleQuickAddFridge = () => {
    if (fridgeEntry) {
      showToast(`冰箱里已经有「${fridgeEntry.name}」（剩 ${fridgeEntry.remainingDays} 天）`, 'info');
      return;
    }
    addFridgeItem({
      ingredientId: catalogItem?.id,
      name: ingredientName,
      category: displayCategory,
      emoji: displayEmoji,
      quantity: `1 ${catalogItem?.unit ?? '份'}`,
      remainingDays: catalogItem?.defaultShelfDays ?? 3,
      inputType: displayCategory === '调料' ? 'seasoning' : 'fresh',
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-h-[82%] flex flex-col animate-zf-pop overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-page)',
          borderTop: 'var(--border-w) solid var(--border-strong)',
          borderTopLeftRadius: 'var(--r-modal)',
          borderTopRightRadius: 'var(--r-modal)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部信息 */}
        <div
          className="shrink-0 px-4 pt-3.5 pb-3.5 border-b"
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
                <div className="zf-eyebrow">INGREDIENT PAIRING</div>
                <div className="flex items-center gap-2 mt-0.5">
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
                </div>
                <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                  {displayHint}
                </p>
                {fridgeEntry && (
                  <p
                    className="zf-num text-[11px] mt-0.5 font-medium"
                    style={{ color: fridgeEntry.remainingDays <= 2 ? 'var(--danger)' : 'var(--success)' }}
                  >
                    库存 {fridgeEntry.quantity} · 剩余 {fridgeEntry.remainingDays} 天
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

          {/* 快捷动作 */}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                toggleBasketItem(ingredientName);
                showToast(
                  inBasket ? `已将「${ingredientName}」移出菜篮子` : `已将「${ingredientName}」放进菜篮子`,
                  'success'
                );
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs cursor-pointer ${
                inBasket ? 'zf-btn-primary' : 'zf-btn-secondary'
              }`}
            >
              <ShoppingBasket className="w-3.5 h-3.5" />
              {inBasket ? '已在菜篮子 · 移出' : '放进菜篮子搭配'}
            </button>
            <button
              type="button"
              onClick={handleQuickAddFridge}
              className="zf-btn-secondary flex items-center justify-center gap-1.5 py-2 px-3 text-xs cursor-pointer"
              style={{ color: fridgeEntry ? 'var(--success)' : 'var(--text-primary)' }}
            >
              {fridgeEntry ? <Refrigerator className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {fridgeEntry ? '已在我的冰箱' : '一键存入冰箱'}
            </button>
          </div>
        </div>

        {/* 对应食谱列表 */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 no-scrollbar">
          <div className="flex items-center justify-between pb-1 border-b" style={{ borderColor: 'var(--border)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              可用「{ingredientName}」制作的食谱
            </span>
            <span className="zf-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              共 {relatedRecipes.length} 道
            </span>
          </div>

          {relatedRecipes.map((recipe) => {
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
                className="zf-card p-2.5 flex items-center gap-3 cursor-pointer"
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
                      库存 {match.matched.length}/{match.totalMain}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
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
              openRecipesByIngredient(ingredientName);
            }}
            className="zf-btn-secondary w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            查看「{ingredientName}」能做的全部食谱
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
