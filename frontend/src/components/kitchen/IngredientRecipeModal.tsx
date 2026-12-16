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
        (i) =>
          i.name === ingredientName ||
          i.name.includes(ingredientName) ||
          ingredientName.includes(i.name)
      ),
    [ingredients, ingredientName]
  );

  const fridgeEntry = useMemo(
    () =>
      fridgeItems.find(
        (f) =>
          f.name === ingredientName ||
          f.name.includes(ingredientName) ||
          ingredientName.includes(f.name)
      ),
    [fridgeItems, ingredientName]
  );

  // 完整匹配全部包含该食材的菜谱（不设 3 道上限，可自由滚动浏览全部）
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
  const isFruit = displayCategory === '水果';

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
      remainingDays:
        displayCategory === '调料' ? defaultDays : Math.min(30, Math.max(1, defaultDays)),
      inputType: displayCategory === '调料' ? 'seasoning' : 'fresh',
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`${ingredientName} 可做菜谱`}
        className="w-full max-h-[84%] flex flex-col animate-zf-pop overflow-hidden bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-[0_-12px_36px_rgba(66,72,63,0.16)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部拖拽指示条 */}
        <div className="shrink-0 flex justify-center pt-2.5 pb-1 bg-white">
          <span aria-hidden="true" className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
        </div>

        {/* 头部信息 */}
        <div className="shrink-0 px-4 pt-1.5 pb-3.5 bg-white border-b border-[#E8EFE3]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-12 h-12 rounded-[16px] flex items-center justify-center text-2xl shrink-0 border ${
                  isFruit
                    ? 'bg-[#FDF1E8] border-[#E99A68]/35'
                    : 'bg-[#E8EFE3]/75 border-[#91A982]/25'
                }`}
              >
                {displayEmoji}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-[16px] font-bold text-[#42483F] truncate">
                    {ingredientName}
                  </h3>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                      isFruit
                        ? 'bg-[#FDF1E8] text-[#C8643B]'
                        : 'bg-[#E8EFE3] text-[#5B7350]'
                    }`}
                  >
                    {displayCategory}
                  </span>
                  {fridgeEntry && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 bg-[#E8EFE3] text-[#5B7350]">
                      冰箱已有
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-[#687063] mt-0.5 line-clamp-1">{displayHint}</p>
                {fridgeEntry && (
                  <p
                    className={`zf-num text-[11px] mt-0.5 font-semibold ${
                      fridgeEntry.remainingDays <= 2 ? 'text-[#C8643B]' : 'text-[#5B7350]'
                    }`}
                  >
                    {fridgeEntry.remainingDays <= 0
                      ? '今日到期 · 建议优先烹饪'
                      : fridgeEntry.remainingDays <= 2
                        ? `剩余 ${fridgeEntry.remainingDays} 天 · 建议优先消耗`
                        : `预计保鲜 ${fridgeEntry.remainingDays} 天`}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="w-8 h-8 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 快捷动作：菜篮子 & 我的食材 */}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                toggleBasketItem(ingredientName);
                showToast(
                  inBasket
                    ? `已将「${ingredientName}」移出菜篮子`
                    : `已将「${ingredientName}」加入菜篮子`,
                  'success'
                );
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                inBasket
                  ? 'bg-[#91A982] text-white shadow-xs'
                  : 'bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F]'
              }`}
            >
              {inBasket ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <ShoppingBasket className="w-3.5 h-3.5 text-[#5B7350]" />
              )}
              <span>{inBasket ? '已在菜篮子 · 移出' : '加入菜篮子'}</span>
            </button>
            <button
              type="button"
              onClick={handleQuickAddFridge}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-[12px] font-semibold border cursor-pointer transition-colors ${
                fridgeEntry
                  ? 'bg-[#FAFAF6] border-[#91A982]/45 text-[#5B7350]'
                  : 'bg-white border-[#E8EFE3] hover:border-[#91A982] text-[#42483F]'
              }`}
            >
              {fridgeEntry ? (
                <Refrigerator className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{fridgeEntry ? '冰箱已有' : '加入我的食材'}</span>
            </button>
          </div>
        </div>

        {/* 对应食谱列表（完整展示全部匹配结果，自由滚动） */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 no-scrollbar">
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E8EFE3]">
            <span className="text-[12.5px] font-bold text-[#42483F]">
              用「{ingredientName}」可以做的菜谱
            </span>
            <span className="zf-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350]">
              可做 {relatedRecipes.length} 道菜
            </span>
          </div>

          {relatedRecipes.length === 0 ? (
            <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-6 text-center space-y-3 shadow-[0_2px_10px_rgba(66,72,63,0.03)]">
              <div className="text-3xl" aria-hidden="true">
                {displayEmoji}
              </div>
              <div className="space-y-1">
                <div className="text-[14px] font-bold text-[#42483F]">
                  暂未找到包含「{ingredientName}」的内置菜谱
                </div>
                <p className="text-[11.5px] text-[#8A9185] leading-relaxed">
                  可以把「{ingredientName}」先加入菜篮子去实验厨房搭配，或直接让小厨 AI 现场定制做法。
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
                  className="px-4 py-2 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>问小厨 AI 怎么做</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setRecipeIngredientFilter(null);
                    switchTab('recipes');
                  }}
                  className="px-4 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
                >
                  逛逛食谱广场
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
                  className="bg-white rounded-[18px] p-2.5 border border-[#E8EFE3] hover:border-[#91A982]/60 flex items-center gap-3 cursor-pointer shadow-[0_2px_8px_rgba(66,72,63,0.03)] transition-all active:scale-[0.99]"
                >
                  <FoodArt kind={recipe.art} className="w-20 h-20 rounded-[12px] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[14px] font-bold text-[#42483F] truncate">
                        {recipe.name}
                      </h4>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="点赞食谱"
                          onClick={() => toggleLike('recipes', recipe.id)}
                          className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            liked ? 'bg-[#FDF0EA] text-[#E99A68]' : 'bg-[#FAFAF6] text-[#8A9185]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          aria-label="收藏食谱"
                          onClick={() => toggleFavorite('recipes', recipe.id)}
                          className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            faved ? 'bg-[#E8EFE3] text-[#5B7350]' : 'bg-[#FAFAF6] text-[#8A9185]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" fill={faved ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#687063] line-clamp-1 mt-0.5">
                      {recipe.subtitle}
                    </p>
                    <div className="zf-num flex items-center flex-wrap gap-2 mt-1.5 text-[11px] text-[#8A9185]">
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3 text-[#91A982]" /> {recipe.cookTime}分钟
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="w-3 h-3 text-[#E99A68]" /> {recipe.calories} kcal
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#E8EFE3] text-[#5B7350]">
                        冰箱已有 {match.matched.length}/{match.totalMain}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 底部跳转食谱广场 */}
        <div className="shrink-0 px-4 py-3 pb-safe bg-white border-t border-[#E8EFE3]">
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
            className="w-full py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <span>
              {relatedRecipes.length === 0
                ? '去食谱广场逛逛'
                : `在食谱广场按「${ingredientName}」筛选（共 ${relatedRecipes.length} 道）`}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
