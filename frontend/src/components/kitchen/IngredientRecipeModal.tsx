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
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { FoodArt } from '../FoodArt';
import { SubPageHeader } from '../common/SubPageHeader';
import type { IngredientCategory } from '../../types';

interface IngredientRecipeModalProps {
  ingredientName: string;
  emoji?: string;
  category?: IngredientCategory;
  nutritionHint?: string;
  onClose: () => void;
}

/**
 * 食材对应全量可做菜谱全屏详情页（统一 SubPageHeader 单返回箭头，无半屏弹窗感，无 3 道数量上限）
 */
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

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open: true,
    onClose,
  });

  const handleQuickAddFridge = () => {
    if (fridgeEntry) {
      const daysLabel =
        fridgeEntry.remainingDays <= 0 ? '今日到期/已过期' : `预计保鲜 ${fridgeEntry.remainingDays} 天`;
      showToast(`冰箱已有「${fridgeEntry.name}」（${daysLabel}）`, 'info');
      return;
    }
    const defaultDays = catalogItem?.defaultShelfDays ?? 7;
    void addFridgeItem({
      ingredientId: catalogItem?.id,
      name: ingredientName,
      category: displayCategory,
      emoji: displayEmoji,
      remainingDays:
        displayCategory === '调料' ? defaultDays : Math.min(30, Math.max(1, defaultDays)),
      inputType: displayCategory === '调料' ? 'seasoning' : 'fresh',
    }).catch(() => {});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`「${ingredientName}」可做菜谱`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white flex flex-col bg-[#FAFAF6] animate-zf-pop overflow-hidden shadow-2xl outline-none overscroll-contain"
      >
      {/* 统一二级页顶栏（单一标准 ChevronLeft 返回箭头） */}
      <SubPageHeader
        title={`「${ingredientName}」可做菜谱`}
        subtitle={`共匹配 ${relatedRecipes.length} 道菜`}
        onBack={onClose}
      />

      {/* 主滚动内容区 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-6 space-y-3.5 no-scrollbar">
        {/* 顶部食材信息卡与快捷动作 */}
        <section className="bg-white rounded-[22px] border border-[#E8EFE3] p-3.5 shadow-[0_2px_10px_rgba(66,72,63,0.035)] space-y-3">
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
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-[16px] font-bold text-[#42483F] truncate">{ingredientName}</h2>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    isFruit ? 'bg-[#FDF1E8] text-[#C8643B]' : 'bg-[#E8EFE3] text-[#5B7350]'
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
              <p className="text-[11.5px] text-[#687063] mt-0.5 line-clamp-2">{displayHint}</p>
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

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                void toggleBasketItem(ingredientName)
                  .then(() => {
                    showToast(
                      inBasket
                        ? `已将「${ingredientName}」移出菜篮子`
                        : `已将「${ingredientName}」加入菜篮子`,
                      'success'
                    );
                  })
                  .catch(() => {});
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
        </section>

        {/* 全量可做菜谱列表 */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E8EFE3]">
            <span className="text-[13px] font-bold text-[#42483F]">
              用「{ingredientName}」可以做的全部菜谱
            </span>
            <span className="zf-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350]">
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
                  暂未找到包含「{ingredientName}」的菜谱
                </div>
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
                  className="px-4 py-2 rounded-full bg-[#5B7350] hover:bg-[#4B6141] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>问小厨怎么做</span>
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
                          onClick={() => void toggleLike('recipes', recipe.id).catch(() => {})}
                          className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            liked ? 'bg-[#FDF0EA] text-[#E99A68]' : 'bg-[#FAFAF6] text-[#8A9185]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          aria-label="收藏食谱"
                          onClick={() => void toggleFavorite('recipes', recipe.id).catch(() => {})}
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
                        <Flame className="w-3 h-3 text-[#E99A68]" /> {recipe.calories} 千卡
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
        </section>
      </div>

      {/* 底部跳转食谱广场 */}
      <div className="shrink-0 px-4 py-3 pb-safe bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3]">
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
