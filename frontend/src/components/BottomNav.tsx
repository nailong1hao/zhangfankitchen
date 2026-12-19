import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Home,
  MessageCircleMore,
  ShoppingBasket,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: LucideIcon;
}> = [
  { id: 'ingredients', label: '食材', icon: ShoppingBasket },
  { id: 'recipes', label: '食谱', icon: BookOpen },
  { id: 'home', label: '首页', icon: Home },
  { id: 'community', label: '社区', icon: MessageCircleMore },
  { id: 'me', label: '我的', icon: User },
];

const PRIVACY_PREFS_KEY = 'zhangfan_privacy_notify_prefs_v1';

function readNavNotifyPrefs(): { dmAlerts: boolean; expiryAlerts: boolean } {
  try {
    const raw = localStorage.getItem(PRIVACY_PREFS_KEY);
    if (!raw) return { dmAlerts: true, expiryAlerts: true };
    const parsed = JSON.parse(raw) as { dmAlerts?: boolean; expiryAlerts?: boolean };
    return {
      dmAlerts: parsed.dmAlerts !== false,
      expiryAlerts: parsed.expiryAlerts !== false,
    };
  } catch {
    return { dmAlerts: true, expiryAlerts: true };
  }
}

export const BottomNav: React.FC = () => {
  const { activeTab, switchTab, fridgeItems, unreadNotificationCount } = useApp();
  const [notifyPrefs, setNotifyPrefs] = useState(readNavNotifyPrefs);

  useEffect(() => {
    const sync = () => setNotifyPrefs(readNavNotifyPrefs());
    window.addEventListener('zf-privacy-prefs-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('zf-privacy-prefs-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const expiringCount = notifyPrefs.expiryAlerts
    ? fridgeItems.filter((item) => item.remainingDays <= 2).length
    : 0;
  const visibleUnreadCount = notifyPrefs.dmAlerts ? unreadNotificationCount : 0;

  return (
    <nav
      aria-label="底部主导航"
      className="relative shrink-0 z-30 bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3] pb-safe shadow-[0_-4px_20px_rgba(66,72,63,0.04)]"
    >
      <div className="grid grid-cols-5 items-center h-[68px] px-2">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const isHome = id === 'home';

          if (isHome) {
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center justify-center min-h-[48px] cursor-pointer group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46] focus-visible:ring-offset-1 -mt-3"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center border-[3px] border-[#FAFAF6] transition-all duration-200 ${
                    isActive
                      ? 'bg-[#5B7350] text-white shadow-[0_8px_18px_rgba(91,115,80,0.4)] scale-[1.03]'
                      : 'bg-[#E8EFE3] text-[#42483F] shadow-[0_4px_12px_rgba(66,72,63,0.08)] group-hover:bg-[#DCE7D5]'
                  }`}
                >
                  <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.25 : 1.9} />
                </span>
                <span
                  className={`text-[11px] mt-0.5 leading-tight transition-colors ${
                    isActive ? 'font-bold text-[#42483F]' : 'font-medium text-[#616A5D]'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex flex-col items-center justify-center min-h-[48px] cursor-pointer group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46] focus-visible:ring-offset-1"
            >
              <span
                className={`relative w-12 h-8 rounded-full flex items-center justify-center transition-colors duration-200 ${
                  isActive
                    ? 'bg-[#D9E5D1] text-[#42483F]'
                    : 'text-[#5B6356] group-hover:bg-[#E8EFE3]/65'
                }`}
              >
                <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.2 : 1.8} />

                {id === 'ingredients' && expiringCount > 0 && (
                  <span
                    className="absolute top-1 right-2 w-2.5 h-2.5 rounded-full bg-[#C0622D] ring-2 ring-[#FAFAF6]"
                    aria-label={`${expiringCount} 样食材临期`}
                  />
                )}

                {id === 'community' && visibleUnreadCount > 0 && (
                  <span
                    className="zf-num absolute -top-0.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#C0622D] text-white text-[9.5px] font-bold flex items-center justify-center ring-2 ring-[#FAFAF6]"
                    aria-label={`${visibleUnreadCount} 条未读消息`}
                  >
                    {visibleUnreadCount > 99 ? '99+' : visibleUnreadCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] mt-0.5 leading-tight transition-colors ${
                  isActive ? 'font-bold text-[#42483F]' : 'font-normal text-[#616A5D]'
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
