import React from 'react';
import { useApp } from '../context/AppContext';
import { BottomNav } from './BottomNav';
import { FloatingChef } from './FloatingChef';
import { ToastContainer } from './Toast';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { currentRoute, isLandscapeMode } = useApp();
  const showBottomNav = currentRoute.name === 'tab';

  // 桌面宽屏预览时呈现克制细线移动端画框；横屏烹饪游戏自动适配手机横屏（如 844x390 零裁切）与桌面宽屏
  const stagePaddingClass = isLandscapeMode ? 'p-0 lg:p-4' : 'sm:p-4';
  const desktopFrameClass = isLandscapeMode
    ? 'sm:max-w-[844px] sm:h-[min(460px,100%)] lg:max-w-[780px] lg:h-[min(480px,92vh)] lg:rounded-[var(--r-frame)] lg:border lg:shadow-xl'
    : 'sm:max-w-[412px] sm:h-[min(860px,94vh)] sm:rounded-[var(--r-frame)] sm:border sm:shadow-xl';

  return (
    <div
      className={`desktop-stage flex items-center justify-center ${stagePaddingClass} h-full w-full overflow-hidden`}
    >
      <div
        className={`app-frame relative flex flex-col w-full h-full ${desktopFrameClass} overflow-hidden transition-all duration-200`}
        style={{ borderColor: 'var(--border-strong)' }}
      >
        <main className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </main>
        {showBottomNav && <BottomNav />}
        <FloatingChef />
        <ToastContainer />
      </div>
    </div>
  );
};
