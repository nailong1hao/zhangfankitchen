import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Star,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SEASONING_PRESETS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { CookwareIllustration, type GameCookware } from '../components/kitchen/CookwareIllustration';
import type { Recipe } from '../types';

export interface CookingGamePageProps {
  initialIngredientNames?: string[];
}

const COOKWARES: Array<{ id: GameCookware; label: string; tip: string }> = [
  { id: '烤箱', label: '烤箱', tip: '低温焗烤 / 甜品' },
  { id: '炒锅', label: '炒锅', tip: '大火快炒 / 爆香' },
  { id: '汤锅', label: '汤锅', tip: '慢炖暖汤 / 清蒸' },
];

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 8;

function clampServings(val: number): number {
  if (!Number.isFinite(val)) return MIN_SERVINGS;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(val)));
}

interface SelectedSeasoning {
  id: string;
  name: string;
  emoji: string;
  label: string;
  amount: string;
  spoons: number;
  spoonType: 'tsp' | 'tbsp';
  gramHint: string;
}

const JAR_PALETTE: Record<string, { cap: string; body: string; ring: string }> = {
  chili: { cap: '#DF9B63', body: '#F7E7D8', ring: '#C98249' },
  salt: { cap: '#A9C283', body: '#EEF3E5', ring: '#88A362' },
  soy: { cap: '#D4A876', body: '#F3E9DB', ring: '#B58958' },
  oyster: { cap: '#9CB787', body: '#E8EFE2', ring: '#7D9968' },
  sugar: { cap: '#ECCF77', body: '#FBF3D7', ring: '#D4B558' },
  pepper: { cap: '#A9B0A4', body: '#EEF0EC', ring: '#8A9285' },
};

export const CookingGamePage: React.FC<CookingGamePageProps> = ({ initialIngredientNames }) => {
  const {
    profile,
    recipes,
    ingredients,
    fridgeItems,
    basketNames,
    isLandscapeMode,
    setIsLandscapeMode,
    goBack,
    navigate,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    showToast,
  } = useApp();

  const cookingTimerRef = useRef<number | null>(null);

  // 退出页面时清理烹饪定时器并恢复竖屏画框
  useEffect(() => {
    return () => {
      if (cookingTimerRef.current !== null) {
        window.clearTimeout(cookingTimerRef.current);
        cookingTimerRef.current = null;
      }
      setIsLandscapeMode(false);
    };
  }, [setIsLandscapeMode]);

  // 可选食材（合并菜篮子、冰箱与常用基础食材）
  const availableIngredients = useMemo(() => {
    const map = new Map<string, { name: string; emoji: string; source: 'basket' | 'fridge' | 'pantry' }>();
    const findEmoji = (name: string) =>
      fridgeItems.find((f) => f.name === name)?.emoji ??
      ingredients.find((i) => i.name === name || i.name.includes(name))?.emoji ??
      '🥗';

    (initialIngredientNames ?? basketNames).forEach((name) => {
      map.set(name, { name, emoji: findEmoji(name), source: 'basket' });
    });
    fridgeItems.forEach((f) => {
      if (!map.has(f.name)) {
        map.set(f.name, { name: f.name, emoji: f.emoji, source: 'fridge' });
      }
    });
    ['番茄', '鸡蛋', '鸡胸肉', '西兰花', '土豆', '牛腩', '鲈鱼', '鲜虾仁', '纯牛奶', '贝贝南瓜'].forEach(
      (name) => {
        if (!map.has(name)) {
          map.set(name, { name, emoji: findEmoji(name), source: 'pantry' });
        }
      }
    );
    return Array.from(map.values());
  }, [basketNames, fridgeItems, ingredients, initialIngredientNames]);

  const [inPotNames, setInPotNames] = useState<string[]>(() => {
    const seed =
      initialIngredientNames && initialIngredientNames.length > 0 ? initialIngredientNames : basketNames;
    return seed.slice(0, 4);
  });

  const [cookwareIndex, setCookwareIndex] = useState(1); // 默认 炒锅
  const currentCookware = COOKWARES[cookwareIndex].id;

  const [servings, setServings] = useState<number>(() => clampServings(profile.defaultServings || 2));
  const [servingsDraft, setServingsDraft] = useState<string>(() =>
    String(clampServings(profile.defaultServings || 2))
  );

  // 调料已选状态（默认含 1 小勺食盐）
  const [selectedSeasonings, setSelectedSeasonings] = useState<Record<string, SelectedSeasoning>>({
    salt: {
      id: 'salt',
      name: '食盐',
      emoji: '🧂',
      label: '适中',
      amount: '1小勺（约3g）',
      spoons: 1,
      spoonType: 'tsp',
      gramHint: '约3g',
    },
  });

  // 调料用量设定弹窗 + 自定义勺数数字输入
  const [activeSeasoningId, setActiveSeasoningId] = useState<string | null>(null);
  const [customSpoonInput, setCustomSpoonInput] = useState('1');
  const activeSeasoning = useMemo(
    () => SEASONING_PRESETS.find((s) => s.id === activeSeasoningId) ?? null,
    [activeSeasoningId]
  );

  // 烹饪动效与结果弹窗
  const [isCooking, setIsCooking] = useState(false);
  const [cookingHint, setCookingHint] = useState('');
  const [resultData, setResultData] = useState<{
    recipe: Recipe;
    matchScore: number;
    matchedIngredients: string[];
    alternatives: Recipe[];
  } | null>(null);

  // 通过 ref 持有最新烹饪输入，避免 setTimeout 回调读到旧闭包
  const inPotNamesRef = useRef(inPotNames);
  inPotNamesRef.current = inPotNames;
  const selectedSeasoningsRef = useRef(selectedSeasonings);
  selectedSeasoningsRef.current = selectedSeasonings;
  const currentCookwareRef = useRef(currentCookware);
  currentCookwareRef.current = currentCookware;
  const recipesRef = useRef(recipes);
  recipesRef.current = recipes;

  const droppedItems = useMemo(
    () =>
      inPotNames.map((name) => {
        const found = availableIngredients.find((a) => a.name === name);
        return { name, emoji: found?.emoji ?? '🥗' };
      }),
    [availableIngredients, inPotNames]
  );

  const updateServings = (nextVal: number) => {
    const clamped = clampServings(nextVal);
    setServings(clamped);
    setServingsDraft(String(clamped));
  };

  const handleServingsInputChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '').slice(0, 2);
    setServingsDraft(digitsOnly);
    if (!digitsOnly) return;
    const parsed = Number(digitsOnly);
    if (Number.isFinite(parsed) && parsed >= MIN_SERVINGS) {
      const clamped = clampServings(parsed);
      setServings(clamped);
      if (parsed > MAX_SERVINGS) setServingsDraft(String(MAX_SERVINGS));
    }
  };

  const handleServingsInputBlur = () => {
    const parsed = Number(servingsDraft);
    const clamped = Number.isFinite(parsed) && parsed >= MIN_SERVINGS ? clampServings(parsed) : servings;
    setServings(clamped);
    setServingsDraft(String(clamped));
  };

  const togglePotIngredient = (name: string) => {
    if (isCooking) return;
    setInPotNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const cycleCookware = (dir: -1 | 1) => {
    if (isCooking) return;
    setCookwareIndex((idx) => (idx + dir + COOKWARES.length) % COOKWARES.length);
  };

  const openSeasoningModal = (presetId: string) => {
    if (isCooking) return;
    const existing = selectedSeasonings[presetId];
    setCustomSpoonInput(existing ? String(existing.spoons) : '1');
    setActiveSeasoningId(presetId);
  };

  const handleSelectSeasoningOption = (
    preset: (typeof SEASONING_PRESETS)[number],
    opt: (typeof SEASONING_PRESETS)[number]['options'][number]
  ) => {
    if (isCooking) return;
    setSelectedSeasonings((prev) => ({
      ...prev,
      [preset.id]: {
        id: preset.id,
        name: preset.name,
        emoji: preset.emoji,
        label: opt.label,
        amount: opt.amount,
        spoons: opt.spoons,
        spoonType: opt.spoonType,
        gramHint: opt.gramHint,
      },
    }));
    setActiveSeasoningId(null);
    showToast(`已选用 ${preset.name}（${opt.label} · ${opt.amount}）`, 'success');
  };

  const handleApplyCustomSpoon = (preset: (typeof SEASONING_PRESETS)[number]) => {
    if (isCooking) return;
    const parsed = Number(customSpoonInput);
    const safeSpoons = Number.isFinite(parsed) ? Math.min(6, Math.max(0.5, Math.round(parsed * 2) / 2)) : 1;
    const firstOpt = preset.options[0];
    const spoonType = firstOpt?.spoonType ?? 'tsp';
    const isLiquid = /ml/.test(firstOpt?.gramHint ?? '');
    const perSpoonUnit = spoonType === 'tbsp' ? (isLiquid ? 15 : 12) : isLiquid ? 5 : 3;
    const estWeight = Math.round(safeSpoons * perSpoonUnit * 10) / 10;
    const unitLabel = spoonType === 'tbsp' ? '大勺' : '小勺';
    const gramHint = `约${estWeight}${isLiquid ? '毫升' : '克'}`;
    const amount = `${safeSpoons}${unitLabel}（${gramHint}）`;

    setSelectedSeasonings((prev) => ({
      ...prev,
      [preset.id]: {
        id: preset.id,
        name: preset.name,
        emoji: preset.emoji,
        label: `${safeSpoons}${unitLabel}`,
        amount,
        spoons: safeSpoons,
        spoonType,
        gramHint,
      },
    }));
    setActiveSeasoningId(null);
    showToast(`已设定 ${preset.name} · ${amount}`, 'success');
  };

  const handleRemoveSeasoning = (id: string) => {
    if (isCooking) return;
    setSelectedSeasonings((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setActiveSeasoningId(null);
  };

  const handleStartCooking = () => {
    if (isCooking) return;
    if (inPotNames.length === 0) {
      showToast('请先向锅中投入至少 1 样食材', 'warning');
      return;
    }
    if (cookingTimerRef.current !== null) {
      window.clearTimeout(cookingTimerRef.current);
      cookingTimerRef.current = null;
    }
    setIsCooking(true);
    setCookingHint(
      currentCookware === '烤箱'
        ? '烤箱 180℃ 预热烘焙中，正在匹配最佳配方…'
        : currentCookware === '汤锅'
          ? '文火慢炖收香中，正在计算风味配比…'
          : '热锅快炒融合调味中，正在生成专属食谱…'
    );

    cookingTimerRef.current = window.setTimeout(() => {
      cookingTimerRef.current = null;
      const latestInPot = inPotNamesRef.current;
      const latestSeasonings = selectedSeasoningsRef.current;
      const latestCookware = currentCookwareRef.current;
      const latestRecipes = recipesRef.current;
      const scored = latestRecipes
        .map((r) => {
          const matched = r.ingredients
            .filter((ing) => !ing.isSeasoning)
            .filter((ing) => latestInPot.some((p) => ing.name.includes(p) || p.includes(ing.name)))
            .map((i) => i.name);

          let score = 58 + matched.length * 16;
          if (r.cookMethod === latestCookware) score += 12;
          if (latestSeasonings.chili && (r.flavors.includes('香辣') || r.spiceLevel !== '不辣')) {
            score += 6;
          }
          if (latestSeasonings.sugar && r.flavors.includes('酸甜')) {
            score += 6;
          }
          if (latestSeasonings.pepper && r.ingredients.some((i) => i.name.includes('黑胡椒'))) {
            score += 8;
          }
          const clamped = Math.min(99, Math.max(72, score));
          return { recipe: r, matchScore: clamped, matched };
        })
        .sort((a, b) => b.matchScore - a.matchScore);

      const top = scored[0];
      setIsCooking(false);
      if (!top) return;
      setResultData({
        recipe: top.recipe,
        matchScore: top.matchScore,
        matchedIngredients: top.matched,
        alternatives: scored.slice(1, 3).map((s) => s.recipe),
      });
    }, 950);
  };

  const selectedSeasoningList = Object.values(selectedSeasonings);

  // 共享：锅具控制台面板
  const renderCookwareStage = (compact: boolean) => (
    <div
      className={`bg-white rounded-[22px] border border-[#E8EFE3] shadow-[0_3px_14px_rgba(66,72,63,0.04)] ${
        compact ? 'p-2.5' : 'p-3.5'
      } flex flex-col justify-between relative overflow-hidden`}
    >
      {/* 锅具名称与可编辑人数 (1–8人) */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-[#91A982] text-white shrink-0 whitespace-nowrap">
            {currentCookware}
          </span>
          <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} text-[#687063] truncate`}>
            {COOKWARES[cookwareIndex].tip}
          </span>
        </div>

        {/* 用餐人数调节器（支持 -/+ 与直接数字输入 1–8 人） */}
        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] shrink-0 whitespace-nowrap">
          <Users className="w-3 h-3 text-[#6E8760] shrink-0" />
          <button
            type="button"
            aria-label="减少人数"
            disabled={servings <= MIN_SERVINGS}
            onClick={() => updateServings(servings - 1)}
            className="w-5 h-5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 text-[#42483F] flex items-center justify-center cursor-pointer shrink-0"
          >
            <Minus className="w-3 h-3" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            aria-label="用餐人数（1至8人）"
            min={MIN_SERVINGS}
            max={MAX_SERVINGS}
            value={servingsDraft}
            onChange={(e) => handleServingsInputChange(e.target.value)}
            onBlur={handleServingsInputBlur}
            className="zf-num w-6 text-center text-[11.5px] font-bold text-[#42483F] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="text-[10.5px] text-[#687063] -ml-1">人</span>
          <button
            type="button"
            aria-label="增加人数"
            disabled={servings >= MAX_SERVINGS}
            onClick={() => updateServings(servings + 1)}
            className="w-5 h-5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 text-[#42483F] flex items-center justify-center cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 左右轮转 + 软萌黏土厨具插画 */}
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          aria-label="上一个锅具"
          disabled={isCooking}
          onClick={() => cycleCookware(-1)}
          className="w-7 h-7 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 disabled:cursor-not-allowed text-[#42483F] flex items-center justify-center shrink-0 cursor-pointer z-10 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0">
          <CookwareIllustration
            cookware={currentCookware}
            droppedItems={droppedItems}
            isCooking={isCooking}
            onRemoveItem={isCooking ? undefined : togglePotIngredient}
            compact={compact}
          />
        </div>

        <button
          type="button"
          aria-label="下一个锅具"
          disabled={isCooking}
          onClick={() => cycleCookware(1)}
          className="w-7 h-7 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 disabled:cursor-not-allowed text-[#42483F] flex items-center justify-center shrink-0 cursor-pointer z-10 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 3 种常用锅具三选一：烤箱 / 炒锅 / 汤锅 */}
      <div className="grid grid-cols-3 gap-1.5 mt-1 bg-[#E8EFE3]/70 p-1 rounded-full">
        {COOKWARES.map((cw, idx) => {
          const active = idx === cookwareIndex;
          return (
            <button
              key={cw.id}
              type="button"
              disabled={isCooking}
              onClick={() => {
                if (isCooking) return;
                setCookwareIndex(idx);
              }}
              className={`py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                active
                  ? 'bg-white text-[#42483F] shadow-xs'
                  : 'text-[#687063] hover:text-[#42483F]'
              }`}
            >
              {cw.label}
            </button>
          );
        })}
      </div>

      {/* 烹饪中柔和遮罩 */}
      {isCooking && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#FAFAF6]/92 backdrop-blur-sm animate-zf-fade">
          <div className="w-11 h-11 rounded-full bg-[#E99A68] text-white flex items-center justify-center animate-pulse shadow-md">
            <Flame className="w-5 h-5" />
          </div>
          <p className="text-xs font-bold text-[#42483F] px-4 text-center">{cookingHint}</p>
        </div>
      )}
    </div>
  );

  // 共享：食材投料区
  const renderIngredientTray = (compact: boolean) => (
    <div
      className={`bg-white rounded-[22px] border border-[#E8EFE3] shadow-[0_2px_10px_rgba(66,72,63,0.03)] ${
        compact ? 'p-2.5' : 'p-3.5'
      } space-y-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-bold text-[#42483F] truncate">食材投料台</span>
          <span className="zf-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] shrink-0">
            已选 {inPotNames.length}
          </span>
        </div>
        {inPotNames.length > 0 && (
          <button
            type="button"
            disabled={isCooking}
            onClick={() => {
              if (isCooking) return;
              setInPotNames([]);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8A9185] hover:text-[#C8643B] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" /> 清空
          </button>
        )}
      </div>

      <div
        className={`flex flex-wrap gap-2 pt-0.5 ${
          compact ? 'max-h-[92px] overflow-y-auto no-scrollbar' : ''
        }`}
      >
        {availableIngredients.map((item) => {
          const picked = inPotNames.includes(item.name);
          return (
            <div key={item.name} className="relative inline-flex">
              {picked && (
                <button
                  type="button"
                  aria-label={`移除食材 ${item.name}`}
                  title={`移除 ${item.name}`}
                  disabled={isCooking}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePotIngredient(item.name);
                  }}
                  className="absolute -top-1.5 -left-1.5 z-10 w-4 h-4 rounded-full bg-[#D96B52] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-transform active:scale-90 shadow-xs"
                >
                  <X className="w-2.5 h-2.5" strokeWidth={2.8} />
                </button>
              )}
              <button
                type="button"
                disabled={isCooking}
                onClick={() => togglePotIngredient(item.name)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed border transition-all ${
                  picked
                    ? 'bg-[#91A982] text-white border-[#91A982] pl-3 shadow-xs'
                    : 'bg-[#FAFAF6] text-[#42483F] border-[#E8EFE3] hover:border-[#91A982]/60'
                }`}
              >
                <span>{item.emoji}</span>
                <span className="whitespace-nowrap">{item.name}</span>
                {item.source === 'fridge' && !picked && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-[#E8EFE3] text-[#5B7350]">
                    库存
                  </span>
                )}
                {picked && <Check className="w-3 h-3" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  // 共享：奶油木搁板立体调料架
  const renderSeasoningRack = (compact: boolean) => (
    <div
      className={`bg-white rounded-[22px] border border-[#E8EFE3] shadow-[0_2px_10px_rgba(66,72,63,0.03)] ${
        compact ? 'p-2.5' : 'p-3.5'
      } space-y-2.5`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-[#42483F]">
          立体调料架 · 点击设定勺量与克数
        </span>
        <span className="zf-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#A45D41]">
          已选 {selectedSeasoningList.length} 种
        </span>
      </div>

      <div className="space-y-2">
        {[SEASONING_PRESETS.slice(0, 3), SEASONING_PRESETS.slice(3, 6)].map((row, rowIdx) => (
          <div key={rowIdx} className="relative pt-1">
            <div className="grid grid-cols-3 gap-2 px-1 relative z-10 items-end">
              {row.map((preset) => {
                const chosen = selectedSeasonings[preset.id];
                const style = JAR_PALETTE[preset.id] ?? JAR_PALETTE.salt;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isCooking}
                    onClick={() => openSeasoningModal(preset.id)}
                    className="group relative flex flex-col items-center cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus:outline-none"
                  >
                    {chosen && (
                      <span className="absolute -top-1.5 right-1 z-20 px-1.5 h-4 rounded-full bg-[#E99A68] text-white text-[9px] font-bold flex items-center justify-center shadow-xs border border-white">
                        <Check className="w-2.5 h-2.5 mr-0.5" strokeWidth={2.8} />
                        {chosen.label}
                      </span>
                    )}

                    {/* 3D 软萌罐盖 */}
                    <div
                      className={`${
                        compact ? 'w-[56px] h-[9px]' : 'w-[64px] h-[10px]'
                      } rounded-t-[8px] rounded-b-[3px] border-b shadow-[inset_0_2px_2px_rgba(255,255,255,0.45)]`}
                      style={{
                        backgroundColor: style.cap,
                        borderColor: style.ring,
                      }}
                    />

                    {/* 3D 圆柱罐身 */}
                    <div
                      className={`w-full max-w-[78px] ${
                        compact ? 'py-1.5 px-1' : 'py-2 px-1.5'
                      } rounded-b-[12px] border flex flex-col items-center justify-center transition-transform group-hover:scale-[1.03] shadow-[0_3px_6px_rgba(66,72,63,0.08)] ${
                        chosen ? 'ring-2 ring-[#E99A68]/65' : ''
                      }`}
                      style={{
                        backgroundColor: style.body,
                        borderColor: chosen ? '#E99A68' : '#D5D0C4',
                      }}
                    >
                      <div className="w-full rounded-[7px] bg-[#FAF8F2]/92 border border-[#DFD8CA]/80 py-1 px-1 flex flex-col items-center leading-tight">
                        <div className="flex items-center gap-0.5">
                          <span className="text-xs leading-none">{preset.emoji}</span>
                          <span className="text-[11px] font-bold text-[#42483F] whitespace-nowrap">
                            {preset.name}
                          </span>
                        </div>
                        <span className="zf-num text-[9px] font-semibold text-[#A45D41] mt-0.5 truncate max-w-full">
                          {chosen ? chosen.gramHint : '点此调量'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 柔和木质搁板 */}
            <div
              className="mx-0.5 -mt-1 h-[9px] rounded-[5px] border-t border-white/50 border-b-2 shadow-[0_3px_6px_rgba(66,72,63,0.12)]"
              style={{
                background: 'linear-gradient(180deg, #E3C9A5 0%, #CFAF84 100%)',
                borderBottomColor: '#B89467',
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
      {/* 统一二级页顶栏（单一标准 ChevronLeft 返回按钮） */}
      <SubPageHeader
        title="趣味烹饪实验台"
        onBack={goBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setIsLandscapeMode(!isLandscapeMode)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] text-[11px] font-bold cursor-pointer transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{isLandscapeMode ? '竖屏' : '横屏'}</span>
          </button>
        }
      />

      {/* 主体：支持竖屏与横屏两套布局 */}
      {isLandscapeMode ? (
        <div className="flex-1 min-h-0 flex flex-col sm:grid sm:grid-cols-12 gap-2.5 p-2.5 sm:p-3 overflow-y-auto sm:overflow-hidden no-scrollbar">
          <div className="sm:hidden shrink-0 px-3 py-1.5 rounded-[14px] bg-[#E8EFE3] text-[#5B7350] text-[11px] font-medium">
            紧凑工作台已启用 · 横置手机或宽屏下自动展开双栏
          </div>

          <div className="sm:col-span-5 flex flex-col justify-between gap-2 shrink-0 sm:min-h-0">
            <div className="sm:flex-1 sm:min-h-0 flex flex-col justify-center">
              {renderCookwareStage(true)}
            </div>
            <button
              type="button"
              disabled={isCooking}
              onClick={handleStartCooking}
              className="w-full py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0 shadow-sm"
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>{isCooking ? '正在生成搭配…' : `开始烹饪 (${inPotNames.length} 样食材)`}</span>
            </button>
          </div>
          <div className="sm:col-span-7 flex flex-col gap-2 sm:overflow-y-auto no-scrollbar sm:pr-0.5">
            {renderIngredientTray(true)}
            {renderSeasoningRack(true)}
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 no-scrollbar">
            {renderCookwareStage(false)}
            {renderIngredientTray(false)}
            {renderSeasoningRack(false)}
          </div>

          <div className="shrink-0 px-4 py-3 pb-safe bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3]">
            <button
              type="button"
              disabled={isCooking}
              onClick={handleStartCooking}
              className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isCooking ? '美味配比计算中…' : `开始烹饪 · ${servings}人份 ${currentCookware}料理`}
              </span>
            </button>
          </div>
        </>
      )}

      {/* 调味料精准用量弹窗（快捷挡位 + 勺数直接数字调整） */}
      {activeSeasoning && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade bg-[#42483F]/38 backdrop-blur-[2px]"
          onClick={() => setActiveSeasoningId(null)}
        >
          <div
            className="w-full max-w-[360px] bg-[#FAFAF6] rounded-[24px] border border-[#E8EFE3] shadow-2xl p-4 space-y-3 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E8EFE3]">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{activeSeasoning.emoji}</span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-[#42483F]">
                    {activeSeasoning.name} · 勺量与克数
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSeasoningId(null)}
                aria-label="关闭调味弹窗"
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {activeSeasoning.options.map((opt) => {
                const isSelected = selectedSeasonings[activeSeasoning.id]?.label === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={isCooking}
                    onClick={() => handleSelectSeasoningOption(activeSeasoning, opt)}
                    className={`w-full p-3 rounded-[16px] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed border ${
                      isSelected
                        ? 'bg-[#E8EFE3] border-[#91A982]'
                        : 'bg-white border-[#E8EFE3] hover:border-[#91A982]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-bold text-[#42483F]">{opt.label}</span>
                        <span className="zf-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#5B7350] border border-[#E8EFE3]">
                          {opt.amount}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#687063] mt-0.5">{opt.desc}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 shrink-0 text-[#5B7350]" />}
                  </button>
                );
              })}
            </div>

            {/* 自定义勺数输入 */}
            <div className="bg-white rounded-[16px] border border-[#E8EFE3] p-2.5 flex items-center justify-between gap-2">
              <div className="text-[11.5px] font-semibold text-[#42483F]">
                自定义勺数（
                {activeSeasoning.options[0]?.spoonType === 'tbsp'
                  ? /ml/.test(activeSeasoning.options[0]?.gramHint ?? '')
                    ? '大勺 · 1大勺=15毫升'
                    : '大勺 · 1大勺≈12克'
                  : /ml/.test(activeSeasoning.options[0]?.gramHint ?? '')
                    ? '小勺 · 1小勺=5毫升'
                    : '小勺 · 1小勺≈3克'}
                ）
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="6"
                  value={customSpoonInput}
                  onChange={(e) => setCustomSpoonInput(e.target.value)}
                  className="zf-num w-14 px-2 py-1 rounded-lg bg-[#FAFAF6] border border-[#E8EFE3] text-center text-xs font-bold text-[#42483F] focus:outline-none focus:border-[#91A982]"
                />
                <button
                  type="button"
                  disabled={isCooking}
                  onClick={() => handleApplyCustomSpoon(activeSeasoning)}
                  className="px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#829b72] disabled:opacity-55 disabled:cursor-not-allowed text-white text-[11px] font-bold cursor-pointer"
                >
                  应用
                </button>
              </div>
            </div>

            {selectedSeasonings[activeSeasoning.id] && (
              <button
                type="button"
                disabled={isCooking}
                onClick={() => handleRemoveSeasoning(activeSeasoning.id)}
                className="w-full py-2 rounded-full bg-[#FCECE8] text-[#C8643B] disabled:opacity-55 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
              >
                本次不放{activeSeasoning.name}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 专属食谱搭配结果卡片弹窗 */}
      {resultData && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade bg-[#42483F]/42 backdrop-blur-[2px]"
          onClick={() => setResultData(null)}
        >
          <div
            className="w-full max-w-[380px] max-h-[90%] overflow-y-auto no-scrollbar bg-[#FAFAF6] rounded-[26px] border border-[#E8EFE3] shadow-2xl p-4 space-y-3 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E8EFE3]">
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[#8A9185]">
                  推荐搭配
                </div>
                <span className="zf-num text-xs font-bold text-[#5B7350]">
                  风味契合度 {resultData.matchScore}%
                </span>
              </div>
              <button
                type="button"
                onClick={() => setResultData(null)}
                aria-label="关闭结果"
                className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FoodArt kind={resultData.recipe.art} className="w-full h-32 rounded-[16px]" showSteam />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[16px] font-bold text-[#42483F]">{resultData.recipe.name}</h3>
                <p className="text-xs text-[#687063] mt-0.5">{resultData.recipe.subtitle}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="点赞"
                  onClick={() => void toggleLike('recipes', resultData.recipe.id).catch(() => {})}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isLiked('recipes', resultData.recipe.id)
                      ? 'bg-[#FDF0EA] text-[#E99A68]'
                      : 'bg-[#E8EFE3] text-[#5C6657]'
                  }`}
                >
                  <Heart
                    className="w-4 h-4"
                    fill={isLiked('recipes', resultData.recipe.id) ? 'currentColor' : 'none'}
                  />
                </button>
                <button
                  type="button"
                  aria-label="收藏"
                  onClick={() => void toggleFavorite('recipes', resultData.recipe.id).catch(() => {})}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isFavorited('recipes', resultData.recipe.id)
                      ? 'bg-[#91A982] text-white'
                      : 'bg-[#E8EFE3] text-[#5C6657]'
                  }`}
                >
                  <Star
                    className="w-4 h-4"
                    fill={isFavorited('recipes', resultData.recipe.id) ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
            </div>

            {/* 搭配明细表 */}
            <div className="bg-white rounded-[18px] border border-[#E8EFE3] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#E8EFE3]">
                <span className="text-[#687063]">器皿与份量</span>
                <span className="zf-num font-bold text-[#42483F]">
                  {currentCookware} · {servings} 人份 · {resultData.recipe.cookTime} 分钟
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#8A9185] block mb-1">投入食材</span>
                <div className="flex flex-wrap gap-1">
                  {inPotNames.map((n) => (
                    <span
                      key={n}
                      className="px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-semibold"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
              {selectedSeasoningList.length > 0 && (
                <div>
                  <span className="text-[11px] text-[#8A9185] block mb-1">定制调味</span>
                  <div className="flex flex-wrap gap-1">
                    {selectedSeasoningList.map((s) => (
                      <span
                        key={s.id}
                        className="zf-num px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#A45D41] text-[11px] font-semibold"
                      >
                        {s.name} · {s.amount}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResultData(null)}
                className="px-4 py-2.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-bold cursor-pointer"
              >
                再搭一锅
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = resultData.recipe.id;
                  setResultData(null);
                  setIsLandscapeMode(false);
                  navigate({ name: 'recipe-learn', recipeId: targetId, servings });
                }}
                className="flex-1 py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                马上学习这道菜 →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CookingGamePage;
