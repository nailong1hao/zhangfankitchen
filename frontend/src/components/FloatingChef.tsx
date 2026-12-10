import React from 'react';
import { useApp } from '../context/AppContext';
import { ChefMascot } from './FoodArt';

export const FloatingChef: React.FC = () => {
  const {
    authUser,
    authLoading,
    currentRoute,
    activeTab,
    navigate,
    uiStyleId,
    isLandscapeMode,
    gestureEnabled,
  } = useApp();

  // 在未登录、引导页、小厨助手页、烹饪小游戏页、食谱跟做页、横屏或隔空手势开启时自动隐藏，杜绝与烹饪栏/手势画中画冲突
  if (
    !authUser ||
    authLoading ||
    currentRoute.name === 'onboarding' ||
    currentRoute.name === 'assistant' ||
    currentRoute.name === 'cooking-game' ||
    currentRoute.name === 'recipe-learn' ||
    isLandscapeMode ||
    gestureEnabled
  ) {
    return null;
  }

  const isModern = uiStyleId === 'modern';
  const isIngredientsTab = currentRoute.name === 'tab' && activeTab === 'ingredients';

  if (isModern) {
    const modernBottomClass = isIngredientsTab
      ? 'bottom-[148px]'
      : currentRoute.name === 'tab'
        ? 'bottom-[86px]'
        : 'bottom-6';

    return (
      <button
        type="button"
        onClick={() => navigate({ name: 'assistant' })}
        aria-label="打开小厨 AI 助手"
        className={`zf-glass-float absolute right-3.5 ${modernBottomClass} z-30 flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full transition-all duration-200 ease-out hover:-translate-y-0.5 active:scale-95 cursor-pointer`}
        style={{
          backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
          color: 'var(--text-primary)',
          backdropFilter: 'blur(18px) saturate(180%)',
          WebkitBackdropFilter: 'blur(18px) saturate(180%)',
          border: '1px solid var(--glass-border, var(--border-strong))',
          boxShadow:
            'var(--nav-float-shadow, var(--shadow-float)), 0 0 0 0.5px var(--glass-border, rgba(255, 255, 255, 0.25)), inset 0 1px 0 var(--glass-highlight, rgba(255, 255, 255, 0.4))',
        }}
      >
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--brand-soft)',
          }}
        >
          <ChefMascot mood="happy" size={22} />
        </span>
        <span className="text-[12px] font-semibold tracking-[0.02em] leading-none">
          小厨
        </span>
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{
            backgroundColor: 'var(--brand)',
            boxShadow: '0 0 6px var(--brand-glow-color, var(--brand))',
          }}
        />
      </button>
    );
  }

  const bottomClass = isIngredientsTab
    ? 'bottom-[136px]'
    : currentRoute.name === 'tab'
      ? 'bottom-[70px]'
      : 'bottom-5';

  return (
    <button
      type="button"
      onClick={() => navigate({ name: 'assistant' })}
      aria-label="打开小厨 AI 助手"
      className={`absolute right-3.5 ${bottomClass} z-30 flex items-center gap-1.5 pl-1.5 pr-2.5 py-1.5 transition-transform active:translate-y-[1px] cursor-pointer`}
      style={{
        backgroundColor: 'var(--bg-card)',
        color: 'var(--text-primary)',
        border: 'var(--border-w) solid var(--border-strong)',
        borderRadius: 'var(--r-btn)',
        boxShadow: 'var(--shadow-float)',
      }}
    >
      <ChefMascot mood="happy" size={24} />
      <span className="text-[11px] font-semibold tracking-[0.06em] leading-none">
        小厨
      </span>
    </button>
  );
};
