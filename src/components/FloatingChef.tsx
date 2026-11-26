import React from 'react';
import { useApp } from '../context/AppContext';
import { ChefMascot } from './FoodArt';

export const FloatingChef: React.FC = () => {
  const { currentRoute, navigate } = useApp();

  // 在引导页、小厨助手页、烹饪小游戏页隐藏悬浮入口
  if (
    currentRoute.name === 'onboarding' ||
    currentRoute.name === 'assistant' ||
    currentRoute.name === 'cooking-game'
  ) {
    return null;
  }

  const bottomClass = currentRoute.name === 'tab' ? 'bottom-[70px]' : 'bottom-5';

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
