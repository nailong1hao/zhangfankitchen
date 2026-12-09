import React, { useEffect, useMemo, useState } from 'react';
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
  Star,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SEASONING_PRESETS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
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

interface SelectedSeasoning {
  id: string;
  name: string;
  emoji: string;
  label: string;
  amount: string;
}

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

  // 退出页面时恢复竖屏画框
  useEffect(() => {
    return () => {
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
    const seed = initialIngredientNames && initialIngredientNames.length > 0 ? initialIngredientNames : basketNames;
    return seed.slice(0, 4);
  });

  const [cookwareIndex, setCookwareIndex] = useState(1); // 默认 炒锅
  const currentCookware = COOKWARES[cookwareIndex].id;

  const [servings, setServings] = useState<number>(() => Math.min(6, Math.max(1, profile.defaultServings || 2)));

  // 调料已选状态
  const [selectedSeasonings, setSelectedSeasonings] = useState<Record<string, SelectedSeasoning>>({
    salt: { id: 'salt', name: '食盐', emoji: '🧂', label: '适中', amount: '1/2 盐勺' },
  });

  // 2-5 调料用量提示弹窗
  const [activeSeasoningId, setActiveSeasoningId] = useState<string | null>(null);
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

  const droppedItems = useMemo(
    () =>
      inPotNames.map((name) => {
        const found = availableIngredients.find((a) => a.name === name);
        return { name, emoji: found?.emoji ?? '🥗' };
      }),
    [availableIngredients, inPotNames]
  );

  const togglePotIngredient = (name: string) => {
    setInPotNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const cycleCookware = (dir: -1 | 1) => {
    setCookwareIndex((idx) => (idx + dir + COOKWARES.length) % COOKWARES.length);
  };

  const handleSelectSeasoningOption = (
    preset: (typeof SEASONING_PRESETS)[number],
    opt: { label: string; amount: string; desc: string }
  ) => {
    setSelectedSeasonings((prev) => ({
      ...prev,
      [preset.id]: {
        id: preset.id,
        name: preset.name,
        emoji: preset.emoji,
        label: opt.label,
        amount: opt.amount,
      },
    }));
    setActiveSeasoningId(null);
    showToast(`已选用 ${preset.name}（${opt.label} · ${opt.amount}）`, 'success');
  };

  const handleRemoveSeasoning = (id: string) => {
    setSelectedSeasonings((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setActiveSeasoningId(null);
  };

  const handleStartCooking = () => {
    if (inPotNames.length === 0) {
      showToast('请先向锅中投入至少 1 样食材', 'warning');
      return;
    }
    setIsCooking(true);
    setCookingHint(
      currentCookware === '烤箱'
        ? '烤箱 180℃ 预热烘焙中，正在匹配最佳配方…'
        : currentCookware === '汤锅'
          ? '文火慢炖收香中，正在计算风味配比…'
          : '热锅快炒融合调味中，正在生成专属食谱…'
    );

    window.setTimeout(() => {
      const scored = recipes
        .map((r) => {
          const matched = r.ingredients
            .filter((ing) => !ing.isSeasoning)
            .filter((ing) => inPotNames.some((p) => ing.name.includes(p) || p.includes(ing.name)))
            .map((i) => i.name);

          let score = 58 + matched.length * 16;
          if (r.cookMethod === currentCookware) score += 12;
          if (selectedSeasonings.chili && (r.flavors.includes('香辣') || r.spiceLevel !== '不辣')) {
            score += 6;
          }
          if (selectedSeasonings.sugar && r.flavors.includes('酸甜')) {
            score += 6;
          }
          if (selectedSeasonings.pepper && r.ingredients.some((i) => i.name.includes('黑胡椒'))) {
            score += 8;
          }
          const clamped = Math.min(99, Math.max(72, score));
          return { recipe: r, matchScore: clamped, matched };
        })
        .sort((a, b) => b.matchScore - a.matchScore);

      const top = scored[0];
      setIsCooking(false);
      setResultData({
        recipe: top.recipe,
        matchScore: top.matchScore,
        matchedIngredients: top.matched,
        alternatives: scored.slice(1, 3).map((s) => s.recipe),
      });
    }, 1100);
  };

  const selectedSeasoningList = Object.values(selectedSeasonings);

  // 共享：锅具控制台面板
  const renderCookwareStage = (compact: boolean) => (
    <div
      className={`zf-card ${compact ? 'p-2' : 'p-3'} flex flex-col justify-between relative overflow-hidden`}
      style={{ backgroundColor: 'var(--bg-card)' }}
    >
      {/* 锅具名称与人数（严格防折行与裁切） */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            className="text-[10px] font-semibold px-2 py-0.5 shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--brand)',
              color: 'var(--text-on-brand, #FFFFFF)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            {currentCookware}
          </span>
          <span
            className={`${compact ? 'text-[10px]' : 'text-[11px]'} truncate`}
            style={{ color: 'var(--text-secondary)' }}
          >
            {COOKWARES[cookwareIndex].tip}
          </span>
        </div>

        {/* 用餐人数调节器 */}
        <div
          className="flex items-center gap-1 px-1.5 py-0.5 shrink-0 whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-page)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-chip)',
          }}
        >
          <Users className="w-3 h-3 shrink-0" style={{ color: 'var(--brand)' }} />
          <button
            type="button"
            aria-label="减少人数"
            onClick={() => setServings((s) => Math.max(1, s - 1))}
            className="w-5 h-5 flex items-center justify-center cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Minus className="w-3 h-3" />
          </button>
          <span
            className="zf-num text-[11px] font-bold min-w-[26px] text-center whitespace-nowrap"
            style={{ color: 'var(--text-primary)' }}
          >
            {servings}人
          </span>
          <button
            type="button"
            aria-label="增加人数"
            onClick={() => setServings((s) => Math.min(6, s + 1))}
            className="w-5 h-5 flex items-center justify-center cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 左右切换 + 极简器皿插画 */}
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          aria-label="上一个锅具"
          onClick={() => cycleCookware(-1)}
          className="zf-btn-secondary w-7 h-7 flex items-center justify-center shrink-0 cursor-pointer z-10"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0">
          <CookwareIllustration
            cookware={currentCookware}
            droppedItems={droppedItems}
            isCooking={isCooking}
            onRemoveItem={togglePotIngredient}
            compact={compact}
          />
        </div>

        <button
          type="button"
          aria-label="下一个锅具"
          onClick={() => cycleCookware(1)}
          className="zf-btn-secondary w-7 h-7 flex items-center justify-center shrink-0 cursor-pointer z-10"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 锅具三选一：烤箱 / 炒锅 / 汤锅 */}
      <div className="grid grid-cols-3 gap-1.5 mt-1">
        {COOKWARES.map((cw, idx) => {
          const active = idx === cookwareIndex;
          return (
            <button
              key={cw.id}
              type="button"
              onClick={() => setCookwareIndex(idx)}
              className={`py-1.5 text-xs font-semibold justify-center cursor-pointer ${
                active ? 'zf-chip-active' : 'zf-chip'
              }`}
            >
              {cw.label}
            </button>
          );
        })}
      </div>

      {/* 烹饪中遮罩 */}
      {isCooking && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 animate-zf-fade"
          style={{
            backgroundColor: 'var(--glass-bg-strong, var(--nav-bg))',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div
            className="w-10 h-10 flex items-center justify-center animate-pulse"
            style={{
              backgroundColor: 'var(--brand)',
              color: 'var(--text-on-brand, #FFFFFF)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <Flame className="w-5 h-5" />
          </div>
          <p className="text-xs font-semibold px-4 text-center" style={{ color: 'var(--brand-strong)' }}>
            {cookingHint}
          </p>
        </div>
      )}
    </div>
  );

  // 共享：食材投料区
  const renderIngredientTray = (compact: boolean) => (
    <div className={`zf-card ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
            食材投料台
          </span>
          <span
            className="zf-num text-[10px] font-semibold px-1.5 py-0.5 shrink-0"
            style={{
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-strong)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            已选 {inPotNames.length}
          </span>
        </div>
        {inPotNames.length > 0 && (
          <button
            type="button"
            onClick={() => setInPotNames([])}
            className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <RotateCcw className="w-3 h-3" /> 清空
          </button>
        )}
      </div>

      <div className={`flex flex-wrap gap-2 pt-1 ${compact ? 'max-h-[92px] overflow-y-auto no-scrollbar' : ''}`}>
        {availableIngredients.map((item) => {
          const picked = inPotNames.includes(item.name);
          return (
            <div key={item.name} className="relative inline-flex">
              {picked && (
                <button
                  type="button"
                  aria-label={`移除食材 ${item.name}`}
                  title={`移除 ${item.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePotIngredient(item.name);
                  }}
                  className="absolute -top-1.5 -left-1.5 z-10 w-4 h-4 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                  style={{
                    backgroundColor: 'var(--danger)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: '9999px',
                  }}
                >
                  <X className="w-2.5 h-2.5" strokeWidth={2.8} />
                </button>
              )}
              <button
                type="button"
                onClick={() => togglePotIngredient(item.name)}
                className={`px-2 py-1 text-xs font-medium cursor-pointer ${
                  picked ? 'zf-chip-active pl-2.5' : 'zf-chip'
                }`}
              >
                <span>{item.emoji}</span>
                <span className="whitespace-nowrap">{item.name}</span>
                {item.source === 'fridge' && !picked && (
                  <span
                    className="text-[9px] px-1"
                    style={{
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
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

  // 共享：调料架（2-5）
  const renderSeasoningRack = (compact: boolean) => (
    <div className={`zf-card ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          调料架 · 单击设定精准用量
        </span>
        <span className="zf-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
          已选 {selectedSeasoningList.length} 种
        </span>
      </div>

      <div className={`grid ${compact ? 'grid-cols-3 sm:grid-cols-6 gap-1.5' : 'grid-cols-3 gap-2'}`}>
        {SEASONING_PRESETS.map((preset) => {
          const chosen = selectedSeasonings[preset.id];
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setActiveSeasoningId(preset.id)}
              className={`relative flex flex-col items-center justify-center transition-colors cursor-pointer min-w-0 ${
                compact ? 'py-1.5 px-1 gap-0.5' : 'py-2.5 px-2 gap-1'
              }`}
              style={{
                backgroundColor: chosen ? 'var(--brand-soft)' : 'var(--bg-page)',
                border: `var(--border-w) solid ${chosen ? 'var(--brand)' : 'var(--border)'}`,
                borderRadius: 'var(--r-btn)',
              }}
            >
              {chosen && (
                <span
                  className="absolute top-1 right-1 w-3.5 h-3.5 flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--brand)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  <Check className="w-2.5 h-2.5" strokeWidth={2.8} />
                </span>
              )}
              <span className={compact ? 'text-base leading-none' : 'text-xl leading-none'}>{preset.emoji}</span>
              <span className="text-[11px] font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                {preset.name}
              </span>
              <span
                className="text-[9px] truncate max-w-full px-1 whitespace-nowrap"
                style={{
                  color: chosen ? 'var(--brand-strong)' : 'var(--text-muted)',
                  backgroundColor: chosen ? 'var(--bg-card)' : 'transparent',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {chosen ? chosen.label : '选择'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶栏 */}
      <header
        className={`shrink-0 pt-safe px-3.5 ${isLandscapeMode ? 'pb-2' : 'pb-2.5'} border-b flex items-center justify-between gap-2`}
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={goBack}
            aria-label="返回"
            className="zf-btn-secondary w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            {!isLandscapeMode && <div className="zf-eyebrow">KITCHEN LAB</div>}
            <h1 className="zf-display text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              趣味烹饪搭配实验台
            </h1>
          </div>
        </div>

        {/* 一键竖屏/横屏切换 */}
        <button
          type="button"
          onClick={() => setIsLandscapeMode(!isLandscapeMode)}
          className="zf-btn-secondary shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--brand-soft)',
            borderColor: 'var(--brand)',
            color: 'var(--brand-strong)',
          }}
        >
          <RotateCw className="w-3.5 h-3.5" />
          {isLandscapeMode ? '切换竖屏' : '切换横屏'}
        </button>
      </header>

      {/* 主体：支持竖屏与横屏两套布局（390x844 与 844x390 均零挤压零裁切） */}
      {isLandscapeMode ? (
        <div className="flex-1 min-h-0 flex flex-col sm:grid sm:grid-cols-12 gap-2.5 p-2.5 sm:p-3 overflow-y-auto sm:overflow-hidden no-scrollbar">
          {/* 窄屏 <640px 横屏保护提示条 */}
          <div
            className="sm:hidden shrink-0 px-3 py-1.5 text-[11px] font-medium flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-soft)',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--r-btn)',
              color: 'var(--text-secondary)',
            }}
          >
            <span>紧凑工作台已启用 · 横置手机或宽屏下自动展开双栏</span>
          </div>

          <div className="sm:col-span-5 flex flex-col justify-between gap-2 shrink-0 sm:min-h-0">
            <div className="sm:flex-1 sm:min-h-0 flex flex-col justify-center">{renderCookwareStage(true)}</div>
            <button
              type="button"
              disabled={isCooking}
              onClick={handleStartCooking}
              className="zf-btn-primary w-full py-2 sm:py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Utensils className="w-3.5 h-3.5" />
              {isCooking ? '正在生成搭配…' : `开始烹饪 (${inPotNames.length} 样食材)`}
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

          <div
            className="shrink-0 px-4 py-3 border-t pb-safe"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              disabled={isCooking}
              onClick={handleStartCooking}
              className="zf-btn-primary w-full py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Utensils className="w-4 h-4" />
              {isCooking ? '美味配比计算中…' : `开始烹饪 · ${servings}人份 ${currentCookware}料理`}
            </button>
          </div>
        </>
      )}

      {/* 2-5 调味料用量提示弹窗 */}
      {activeSeasoning && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.5)' }}
          onClick={() => setActiveSeasoningId(null)}
        >
          <div
            className="zf-modal w-full max-w-[360px] p-4 space-y-3 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <span className="text-xl">{activeSeasoning.emoji}</span>
                <div>
                  <div className="zf-eyebrow">DOSAGE GUIDE</div>
                  <h3 className="zf-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    {activeSeasoning.name} · 精准用量
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSeasoningId(null)}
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

            <div className="space-y-2">
              {activeSeasoning.options.map((opt) => {
                const isSelected = selectedSeasonings[activeSeasoning.id]?.label === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleSelectSeasoningOption(activeSeasoning, opt)}
                    className="w-full p-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--brand-soft)' : 'var(--bg-page)',
                      border: `var(--border-w) solid ${isSelected ? 'var(--brand)' : 'var(--border)'}`,
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                          {opt.label}
                        </span>
                        <span
                          className="zf-num text-[11px] font-semibold px-2 py-0.5"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--brand-strong)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {opt.amount}
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {opt.desc}
                      </p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />}
                  </button>
                );
              })}
            </div>

            {selectedSeasonings[activeSeasoning.id] && (
              <button
                type="button"
                onClick={() => handleRemoveSeasoning(activeSeasoning.id)}
                className="w-full py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  borderRadius: 'var(--r-btn)',
                }}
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
          className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.56)' }}
          onClick={() => setResultData(null)}
        >
          <div
            className="zf-modal w-full max-w-[380px] max-h-[90%] overflow-y-auto no-scrollbar p-4 space-y-3 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="zf-eyebrow">MATCHED RECIPE</div>
                <span className="zf-num text-xs font-bold" style={{ color: 'var(--brand-strong)' }}>
                  风味契合度 {resultData.matchScore}%
                </span>
              </div>
              <button
                type="button"
                onClick={() => setResultData(null)}
                className="w-7 h-7 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FoodArt kind={resultData.recipe.art} className="w-full h-32" showSteam />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="zf-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {resultData.recipe.name}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {resultData.recipe.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="点赞"
                  onClick={() => toggleLike('recipes', resultData.recipe.id)}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: isLiked('recipes', resultData.recipe.id) ? 'var(--danger-soft)' : 'var(--bg-soft)',
                    color: isLiked('recipes', resultData.recipe.id) ? 'var(--danger)' : 'var(--text-muted)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <Heart className="w-4 h-4" fill={isLiked('recipes', resultData.recipe.id) ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  aria-label="收藏"
                  onClick={() => toggleFavorite('recipes', resultData.recipe.id)}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: isFavorited('recipes', resultData.recipe.id) ? 'var(--accent-soft)' : 'var(--bg-soft)',
                    color: isFavorited('recipes', resultData.recipe.id) ? 'var(--accent)' : 'var(--text-muted)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <Star className="w-4 h-4" fill={isFavorited('recipes', resultData.recipe.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>

            {/* 搭配明细表 */}
            <div
              className="p-3 space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-page)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>器皿与份量</span>
                <span className="zf-num font-bold" style={{ color: 'var(--text-primary)' }}>
                  {currentCookware} · {servings} 人份 · {resultData.recipe.cookTime} 分钟
                </span>
              </div>
              <div>
                <span className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                  投入食材
                </span>
                <div className="flex flex-wrap gap-1">
                  {inPotNames.map((n) => (
                    <span
                      key={n}
                      className="px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--success-soft)',
                        color: 'var(--success)',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
              {selectedSeasoningList.length > 0 && (
                <div>
                  <span className="text-[11px] block mb-1" style={{ color: 'var(--text-muted)' }}>
                    定制调味
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedSeasoningList.map((s) => (
                      <span
                        key={s.id}
                        className="zf-num px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand-strong)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {s.name} · {s.label} ({s.amount})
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
                className="zf-btn-secondary px-4 py-2.5 text-xs font-semibold cursor-pointer"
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
                className="zf-btn-primary flex-1 py-2.5 text-xs font-semibold cursor-pointer"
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
