import React from 'react';
import { BookOpen, Compass, Home, Refrigerator, User, type LucideIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: LucideIcon;
}> = [
  { id: 'ingredients', label: '食材', icon: Refrigerator },
  { id: 'recipes', label: '食谱', icon: BookOpen },
  { id: 'home', label: '首页', icon: Home },
  { id: 'community', label: '社区', icon: Compass },
  { id: 'me', label: '我的', icon: User },
];

export const BottomNav: React.FC = () => {
  const { activeTab, switchTab, fridgeItems, unreadNotificationCount } = useApp();
  const expiringCount = fridgeItems.filter((item) => item.remainingDays <= 2).length;

  return (
    <nav
      aria-label="底部主导航"
      className="shrink-0 z-30 pb-safe"
      style={{
        backgroundColor: 'var(--nav-bg)',
        borderTop: 'var(--border-w) solid var(--border)',
      }}
    >
      <div className="grid grid-cols-5 items-stretch h-14 px-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className="relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
              style={{
                color: isActive ? 'var(--brand)' : 'var(--text-muted)',
              }}
            >
              {/* 顶缘 2px 品牌色线性指示条 */}
              <span
                aria-hidden="true"
                className="absolute top-0 left-1/2 -translate-x-1/2 h-[2px] transition-all duration-200"
                style={{
                  width: isActive ? '26px' : '0px',
                  backgroundColor: 'var(--brand)',
                }}
              />
              <div className="relative flex items-center justify-center">
                <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.1 : 1.6} />
                {id === 'ingredients' && expiringCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1 w-1.5 h-1.5"
                    style={{
                      backgroundColor: 'var(--danger)',
                      borderRadius: '1px',
                    }}
                  />
                )}
                {id === 'community' && unreadNotificationCount > 0 && (
                  <span
                    className="zf-num absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-1 text-[9px] font-semibold text-white flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--danger)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    {unreadNotificationCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-none tracking-[0.06em] ${
                  isActive ? 'font-semibold' : 'font-normal'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
