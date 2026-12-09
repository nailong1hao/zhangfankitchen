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
  const { activeTab, switchTab, fridgeItems, unreadNotificationCount, uiStyleId } = useApp();
  const expiringCount = fridgeItems.filter((item) => item.remainingDays <= 2).length;
  const isModern = uiStyleId === 'modern';

  if (isModern) {
    return (
      <nav
        aria-label="底部主导航"
        className="shrink-0 z-30 px-3 pt-1.5 pb-safe"
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--bg-page) 0%, transparent) 0%, color-mix(in srgb, var(--bg-page) 86%, transparent) 42%, var(--bg-page) 100%)',
        }}
      >
        <div
          className="zf-glass-nav grid grid-cols-5 items-center h-[58px] px-1.5 rounded-[24px]"
          style={{
            backgroundColor: 'var(--glass-bg-strong, var(--nav-bg))',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            border: '1px solid var(--glass-border, var(--border))',
            boxShadow:
              'var(--nav-float-shadow, var(--shadow-float)), inset 0 1px 0 var(--glass-highlight, rgba(255, 255, 255, 0.35))',
          }}
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                className="relative flex flex-col items-center justify-center h-[46px] rounded-[18px] transition-all duration-200 ease-out cursor-pointer active:scale-95"
                style={{
                  color: isActive ? 'var(--brand)' : 'var(--text-muted)',
                }}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 inset-y-0.5 rounded-[16px] transition-all duration-200"
                    style={{
                      background:
                        'linear-gradient(180deg, color-mix(in srgb, var(--brand) 16%, var(--brand-soft)) 0%, var(--brand-soft) 100%)',
                      boxShadow:
                        '0 2px 10px -2px var(--brand-glow-color, color-mix(in srgb, var(--brand) 28%, transparent)), inset 0 1px 0 var(--glass-highlight, rgba(255, 255, 255, 0.3))',
                    }}
                  />
                )}
                <div
                  className={`relative z-10 flex items-center justify-center transition-transform duration-200 ease-out ${
                    isActive ? '-translate-y-[1px] scale-[1.06]' : ''
                  }`}
                >
                  <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.25 : 1.75} />
                  {id === 'ingredients' && expiringCount > 0 && (
                    <span
                      className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: 'var(--danger)',
                        boxShadow: '0 0 0 2px var(--glass-bg-strong, var(--nav-bg))',
                      }}
                    />
                  )}
                  {id === 'community' && unreadNotificationCount > 0 && (
                    <span
                      className="zf-num absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--danger)',
                        color: 'var(--text-on-brand, #FFFFFF)',
                        boxShadow: '0 0 0 1.5px var(--glass-bg-strong, var(--nav-bg))',
                      }}
                    >
                      {unreadNotificationCount}
                    </span>
                  )}
                </div>
                <span
                  className={`relative z-10 mt-0.5 text-[10px] leading-none tracking-[0.02em] transition-colors ${
                    isActive ? 'font-semibold' : 'font-medium'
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
  }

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
                    className="zf-num absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-1 text-[9px] font-semibold flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--danger)',
                      color: 'var(--text-on-brand, #FFFFFF)',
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
