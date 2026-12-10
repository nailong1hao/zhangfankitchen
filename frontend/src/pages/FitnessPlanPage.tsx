import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Share2,
  Shuffle,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FITNESS_GOAL_META } from '../data/mockData';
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
}> = [
  { no: '01', slot: 'breakfast', label: '早餐', timeHint: '07:30–09:00' },
  { no: '02', slot: 'lunch', label: '午餐', timeHint: '12:00–13:30' },
  { no: '03', slot: 'snack', label: '加餐', timeHint: '15:30–16:30' },
  { no: '04', slot: 'dinner', label: '晚餐', timeHint: '18:00–19:30' },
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

  const handleSwapSlot = (slot: MealSlot) => {
    setSwappingSlot(slot);
    if (planId) {
      replaceRoute({ name: 'fitness-plan', goal: effectiveGoal });
    }
    swapSingleMeal(effectiveGoal, slot);
    window.setTimeout(() => setSwappingSlot(null), 220);
  };

  const handleRegenerateAll = () => {
    setRegenerating(true);
    regenerateDailyMealPlan(effectiveGoal);
    if (planId) {
      replaceRoute({ name: 'fitness-plan', goal: effectiveGoal });
    }
    window.setTimeout(() => setRegenerating(false), 260);
  };

  const handleShare = () => {
    const summary = `【掌饭小厨 · ${plan.title}】共 ${plan.totalCalories} kcal：早-${plan.meals.breakfast.name} / 午-${plan.meals.lunch.name} / 加-${plan.meals.snack.name} / 晚-${plan.meals.dinner.name}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    showToast('一日食谱清单已复制，快分享给搭子吧', 'success');
  };

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      {/* 顶栏：< 返回 + 动态标题 + 总热量徽章 + 点赞/收藏/分享 */}
      <header
        className="pt-safe px-4 pb-3 shrink-0 border-b"
        style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={goBack}
              className="zf-btn-secondary w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="返回"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="zf-display text-[17px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {plan.title}
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="zf-chip-active px-1.5 py-0.5 text-[10.5px] font-semibold zf-num">
                  <Flame size={10} /> 共 {plan.totalCalories} kcal
                </span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {meta.badge}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleLike('mealPlans', plan.id, plan)}
              className="w-8 h-8 flex items-center justify-center border transition-colors cursor-pointer"
              style={{
                backgroundColor: liked ? 'var(--danger-soft)' : 'var(--bg-card)',
                borderColor: liked ? 'var(--danger)' : 'var(--border-strong)',
                color: liked ? 'var(--danger)' : 'var(--text-secondary)',
                borderRadius: 'var(--r-btn)',
              }}
              aria-label="点赞一日食谱"
            >
              <Heart size={15} fill={liked ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={() => toggleFavorite('mealPlans', plan.id, plan)}
              className="w-8 h-8 flex items-center justify-center border transition-colors cursor-pointer"
              style={{
                backgroundColor: favorited ? 'var(--accent-soft)' : 'var(--bg-card)',
                borderColor: favorited ? 'var(--accent)' : 'var(--border-strong)',
                color: favorited ? 'var(--accent)' : 'var(--text-secondary)',
                borderRadius: 'var(--r-btn)',
              }}
              aria-label="收藏一日食谱"
            >
              <Star size={15} fill={favorited ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              aria-label="分享一日食谱"
            >
              <Share2 size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* 主体：营养数据表 + 4 张餐次卡 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 space-y-3.5">
        {/* 全天营养配比概览卡 */}
        <section className="zf-card p-4 space-y-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <div className="zf-eyebrow">DAILY ENERGY TARGET · {meta.targetKcal}</div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="zf-display zf-num text-[28px] font-bold leading-none" style={{ color: 'var(--brand-strong)' }}>
                  {plan.totalCalories}
                </span>
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  kcal / 全天
                </span>
              </div>
            </div>
            <span className="zf-chip px-2 py-0.5 text-[10px] font-medium">
              单餐支持 ⇄ 替换
            </span>
          </div>

          {/* 3px 极细比例条 */}
          <div className="h-[3px] flex gap-1" style={{ backgroundColor: 'var(--bg-soft)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${totals.proteinPct}%`, backgroundColor: 'var(--brand)' }}
            />
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${totals.carbsPct}%`, backgroundColor: 'var(--accent)' }}
            />
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${totals.fatPct}%`, backgroundColor: 'var(--success)' }}
            />
          </div>

          {/* 等宽营养素细线格 */}
          <div className="grid grid-cols-3 border-t pt-2.5 divide-x" style={{ borderColor: 'var(--border)' }}>
            {[
              { label: '蛋白质', value: `${totals.protein}g`, pct: `${totals.proteinPct}%`, color: 'var(--brand)' },
              { label: '碳水', value: `${totals.carbs}g`, pct: `${totals.carbsPct}%`, color: 'var(--accent)' },
              { label: '优质脂肪', value: `${totals.fat}g`, pct: `${totals.fatPct}%`, color: 'var(--success)' },
            ].map((item) => (
              <div key={item.label} className="px-2 first:pl-0 last:pr-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="w-1.5 h-1.5 shrink-0" style={{ backgroundColor: item.color }} />
                  <span>{item.label}</span>
                  <span className="zf-num ml-auto">{item.pct}</span>
                </div>
                <div className="text-[14px] font-bold zf-num mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4 张餐次卡：01 早餐 / 02 午餐 / 03 加餐 / 04 晚餐 */}
        <div className="space-y-3">
          {MEAL_SLOTS.map(({ no, slot, label, timeHint }) => {
            const meal = plan.meals[slot];
            const isAnimating = swappingSlot === slot || regenerating;
            return (
              <article
                key={slot}
                className={`zf-card p-3.5 transition-opacity duration-200 ${
                  isAnimating ? 'opacity-65' : 'opacity-100'
                }`}
              >
                {/* 餐次顶栏 */}
                <div
                  className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold zf-num" style={{ color: 'var(--brand)' }}>
                      {no}
                    </span>
                    <span className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      {label}
                    </span>
                    <span className="zf-chip px-1.5 py-0.5 text-[10.5px] font-semibold zf-num">
                      约 {meal.calories} kcal
                    </span>
                    <span
                      className="text-[10px] zf-num hidden min-[370px]:inline"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {timeHint}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSwapSlot(slot)}
                    className="zf-btn-secondary flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer"
                    style={{ color: 'var(--brand-strong)' }}
                    aria-label={`更换${label}`}
                  >
                    <ArrowLeftRight size={11} />
                    <span>换菜</span>
                  </button>
                </div>

                {/* 餐次正文：点击直达食谱学习页 */}
                <button
                  type="button"
                  onClick={() => navigate({ name: 'recipe-learn', recipeId: meal.recipeId })}
                  className="w-full text-left flex items-center gap-3 active:opacity-80 transition-opacity cursor-pointer"
                >
                  <FoodArt
                    kind={meal.art}
                    className="w-24 h-20 shrink-0"
                    rounded="rounded-[var(--r-media)]"
                    showSteam={slot !== 'snack'}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-bold leading-snug line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                      {meal.name}
                    </div>
                    <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                      {meal.description}
                    </p>

                    <div className="flex items-center gap-2 mt-2 text-[10.5px] zf-num" style={{ color: 'var(--text-secondary)' }}>
                      <span>蛋白 {meal.protein}g</span>
                      <span style={{ color: 'var(--border-strong)' }}>·</span>
                      <span>碳水 {meal.carbs}g</span>
                      <span style={{ color: 'var(--border-strong)' }}>·</span>
                      <span>脂肪 {meal.fat}g</span>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex gap-1 overflow-hidden">
                        {meal.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="zf-chip px-1.5 py-0.5 text-[9.5px]">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span
                        className="text-[11px] font-semibold flex items-center shrink-0"
                        style={{ color: 'var(--brand-strong)' }}
                      >
                        学做法 <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>

        <p className="text-center text-[11px] pb-2" style={{ color: 'var(--text-muted)' }}>
          点击右上角星标可将本套搭配保存至「我的 · 收藏 · 一日食谱」
        </p>
      </div>

      {/* 底部固定栏：「更换一日食谱」（右侧预留 FloatingChef 浮标安全区） */}
      <footer
        className="pl-4 pr-28 pt-3 pb-safe shrink-0 border-t"
        style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={handleRegenerateAll}
          className="zf-btn-primary w-full h-11 text-[14px] flex items-center justify-center gap-2 cursor-pointer"
        >
          <Shuffle size={15} />
          更换一日食谱
        </button>
      </footer>
    </div>
  );
};

export default FitnessPlanPage;
