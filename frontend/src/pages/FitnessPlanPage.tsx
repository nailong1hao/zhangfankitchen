import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  Flame,
  Heart,
  Share2,
  Shuffle,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FITNESS_GOAL_META } from '../data/mockData';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { FoodArt } from '../components/FoodArt';
import type { FitnessGoalType, MealSlot } from '../types';

export interface FitnessPlanPageProps {
  goal: FitnessGoalType;
  planId?: string;
}

const MEAL_SLOTS: Array<{
  no: string;
  slot: MealSlot;
  label: string;
  timeHint: string;
  pillBg: string;
  pillText: string;
}> = [
  { no: '01', slot: 'breakfast', label: '早餐', timeHint: '07:30–09:00', pillBg: '#FDF1E8', pillText: '#B86839' },
  { no: '02', slot: 'lunch', label: '午餐', timeHint: '12:00–13:30', pillBg: '#E8EFE3', pillText: '#556B49' },
  { no: '03', slot: 'snack', label: '加餐', timeHint: '15:30–16:30', pillBg: '#F6EED9', pillText: '#8E6D32' },
  { no: '04', slot: 'dinner', label: '晚餐', timeHint: '18:00–19:30', pillBg: '#E9EFEF', pillText: '#4F6C6A' },
];

export const FitnessPlanPage: React.FC<FitnessPlanPageProps> = ({ goal, planId }) => {
  const {
    getMealPlan,
    swapSingleMeal,
    regenerateDailyMealPlan,
    isFavorited,
    toggleFavorite,
    isLiked,
    toggleLike,
    goBack,
    navigate,
    replaceRoute,
    showToast,
  } = useApp();

  const [swappingSlot, setSwappingSlot] = useState<MealSlot | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  const mountedRef = useRef(true);
  const swapTimerRef = useRef<number | null>(null);
  const regenTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (swapTimerRef.current !== null) {
        window.clearTimeout(swapTimerRef.current);
        swapTimerRef.current = null;
      }
      if (regenTimerRef.current !== null) {
        window.clearTimeout(regenTimerRef.current);
        regenTimerRef.current = null;
      }
    };
  }, []);

  const plan = getMealPlan(goal, planId);
  const effectiveGoal = plan.goal;
  const meta = FITNESS_GOAL_META[effectiveGoal];

  const liked = isLiked('mealPlans', plan.id);
  const favorited = isFavorited('mealPlans', plan.id);

  const totals = useMemo(() => {
    const list = MEAL_SLOTS.map((s) => plan.meals[s.slot]);
    const protein = list.reduce((sum, m) => sum + m.protein, 0);
    const carbs = list.reduce((sum, m) => sum + m.carbs, 0);
    const fat = list.reduce((sum, m) => sum + m.fat, 0);
    const totalMacro = Math.max(1, protein + carbs + fat);
    const proteinPct = Math.round((protein / totalMacro) * 100);
    const carbsPct = Math.round((carbs / totalMacro) * 100);
    return {
      protein,
      carbs,
      fat,
      proteinPct,
      carbsPct,
      fatPct: Math.max(5, 100 - proteinPct - carbsPct),
    };
  }, [plan]);

  const handleSwapSlot = async (slot: MealSlot) => {
    if (swappingSlot !== null || regenerating) return;
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    setSwappingSlot(slot);
    try {
      await swapSingleMeal(effectiveGoal, slot, planId);
      if (!mountedRef.current) return;
      if (planId) {
        replaceRoute({ name: 'fitness-plan', goal: effectiveGoal });
      }
    } catch {
      // AppContext 已回滚并给出失败提示，保留当前路由防止状态漂移
    } finally {
      if (mountedRef.current) {
        swapTimerRef.current = window.setTimeout(() => {
          swapTimerRef.current = null;
          if (mountedRef.current) {
            setSwappingSlot(null);
          }
        }, 220);
      }
    }
  };

  const handleRegenerateAll = async () => {
    if (regenerating || swappingSlot !== null) return;
    if (regenTimerRef.current !== null) {
      window.clearTimeout(regenTimerRef.current);
      regenTimerRef.current = null;
    }
    setRegenerating(true);
    try {
      await regenerateDailyMealPlan(effectiveGoal);
      if (!mountedRef.current) return;
      if (planId) {
        replaceRoute({ name: 'fitness-plan', goal: effectiveGoal });
      }
    } catch {
      // AppContext 已回滚并给出失败提示，保留当前路由防止状态漂移
    } finally {
      if (mountedRef.current) {
        regenTimerRef.current = window.setTimeout(() => {
          regenTimerRef.current = null;
          if (mountedRef.current) {
            setRegenerating(false);
          }
        }, 260);
      }
    }
  };

  const handleShare = () => {
    const summary = `【掌饭小厨 · ${plan.title}】共 ${plan.totalCalories} 千卡：早-${plan.meals.breakfast.name} / 午-${plan.meals.lunch.name} / 加-${plan.meals.snack.name} / 晚-${plan.meals.dinner.name}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    showToast('一日食谱清单已复制，快分享给搭子吧', 'success');
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
      {/* 统一二级页顶栏（单一标准返回箭头） */}
      <SubPageHeader
        title={plan.title}
        subtitle={`共 ${plan.totalCalories} 千卡 · ${meta.badge}`}
        onBack={goBack}
        rightSlot={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void toggleLike('mealPlans', plan.id, plan).catch(() => {})}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                liked
                  ? 'bg-[#FCECE8] text-[#D96B52]'
                  : 'bg-[#E8EFE3]/75 hover:bg-[#DCE7D5] text-[#5D6659]'
              }`}
              aria-label="点赞一日食谱"
            >
              <Heart size={15} fill={liked ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={() => void toggleFavorite('mealPlans', plan.id, plan).catch(() => {})}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                favorited
                  ? 'bg-[#FDF1E8] text-[#E99A68]'
                  : 'bg-[#E8EFE3]/75 hover:bg-[#DCE7D5] text-[#5D6659]'
              }`}
              aria-label="收藏一日食谱"
            >
              <Star size={15} fill={favorited ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="w-8 h-8 rounded-full bg-[#E8EFE3]/75 hover:bg-[#DCE7D5] text-[#5D6659] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="分享一日食谱"
            >
              <Share2 size={14} />
            </button>
          </div>
        }
      />

      {/* 主体：营养配比概览 + 4 张餐次卡 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 space-y-3.5">
        {/* 全天热量与三大营养素概览卡 */}
        <section className="zf-card p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDF1E8] text-[#B86839] text-[11px] font-semibold">
                <Flame size={11} />
                目标区间 {meta.targetKcal}
              </span>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="zf-num text-[30px] font-bold leading-none text-[#42483F]">
                  {plan.totalCalories}
                </span>
                <span className="text-[12.5px] font-medium text-[#8A9185]">
                  千卡 / 全天推荐
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#556B49] text-[11px] font-semibold shrink-0">
              单餐支持换菜
            </span>
          </div>

          {/* 柔和圆角三大营养素比例条 */}
          <div className="h-2 rounded-full flex gap-1 overflow-hidden bg-[#EFF3EB] p-0.5">
            <div
              className="h-full rounded-full transition-all duration-300 bg-[#91A982]"
              style={{ width: `${totals.proteinPct}%` }}
            />
            <div
              className="h-full rounded-full transition-all duration-300 bg-[#E99A68]"
              style={{ width: `${totals.carbsPct}%` }}
            />
            <div
              className="h-full rounded-full transition-all duration-300 bg-[#6E8760]"
              style={{ width: `${totals.fatPct}%` }}
            />
          </div>

          {/* 三列柔和营养卡片 */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '蛋白质', value: `${totals.protein}克`, pct: `${totals.proteinPct}%`, dot: '#91A982', bg: '#F2F6EE' },
              { label: '碳水', value: `${totals.carbs}克`, pct: `${totals.carbsPct}%`, dot: '#E99A68', bg: '#FDF4EC' },
              { label: '优质脂肪', value: `${totals.fat}克`, pct: `${totals.fatPct}%`, dot: '#6E8760', bg: '#EEF4EA' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl px-2.5 py-2"
                style={{ backgroundColor: item.bg }}
              >
                <div className="flex items-center gap-1 text-[10.5px] text-[#687063]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.dot }}
                  />
                  <span>{item.label}</span>
                  <span className="zf-num ml-auto text-[#8A9185]">{item.pct}</span>
                </div>
                <div className="text-[15px] font-bold zf-num text-[#42483F] mt-1">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4 张餐次卡：早餐 / 午餐 / 加餐 / 晚餐 */}
        <div className="space-y-3">
          {MEAL_SLOTS.map(({ slot, label, timeHint, pillBg, pillText }) => {
            const meal = plan.meals[slot];
            const isAnimating = swappingSlot === slot || regenerating;
            return (
              <article
                key={slot}
                className={`zf-card p-3.5 transition-opacity duration-200 ${
                  isAnimating ? 'opacity-65' : 'opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#F0F3EC]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[12px] font-bold shrink-0"
                      style={{ backgroundColor: pillBg, color: pillText }}
                    >
                      {label}
                    </span>
                    <span className="text-[12px] font-semibold zf-num text-[#42483F]">
                      约 {meal.calories} 千卡
                    </span>
                    <span className="text-[11px] zf-num text-[#8A9185] hidden min-[370px]:inline">
                      {timeHint}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={swappingSlot !== null || regenerating}
                    onClick={() => void handleSwapSlot(slot)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-50 text-[#556B49] text-[11.5px] font-semibold shrink-0 transition-colors cursor-pointer"
                    aria-label={`更换${label}`}
                  >
                    <ArrowLeftRight size={11} />
                    <span>换菜</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => navigate({ name: 'recipe-learn', recipeId: meal.recipeId })}
                  className="w-full text-left flex items-center gap-3 active:opacity-80 transition-opacity cursor-pointer"
                >
                  <FoodArt
                    kind={meal.art}
                    className="w-24 h-20 shrink-0"
                    rounded="rounded-[16px]"
                    showSteam={slot !== 'snack'}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-bold leading-snug line-clamp-1 text-[#42483F]">
                      {meal.name}
                    </div>
                    <p className="text-[11.5px] mt-0.5 line-clamp-1 text-[#8A9185]">
                      {meal.description}
                    </p>

                    <div className="flex items-center gap-2 mt-2 text-[11px] zf-num text-[#687063]">
                      <span>蛋白 {meal.protein}克</span>
                      <span className="text-[#D4DCCE]">·</span>
                      <span>碳水 {meal.carbs}克</span>
                      <span className="text-[#D4DCCE]">·</span>
                      <span>脂肪 {meal.fat}克</span>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[#F2F5EE]">
                      <div className="flex gap-1 overflow-hidden">
                        {meal.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-full bg-[#F2F6EE] text-[#6E8760] text-[10px] font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11.5px] font-semibold flex items-center shrink-0 text-[#6E8760]">
                        学做法 <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      </div>

      {/* 底部固定栏：「更换一日食谱」 */}
      <footer className="px-4 pt-3 pb-safe shrink-0 bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3]">
        <button
          type="button"
          disabled={regenerating || swappingSlot !== null}
          onClick={() => void handleRegenerateAll()}
          className="zf-btn-primary w-full h-11 rounded-2xl text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
        >
          <Shuffle size={15} />
          {regenerating ? '正在生成新食谱…' : '换一套一日食谱'}
        </button>
      </footer>
    </div>
  );
};

export default FitnessPlanPage;
