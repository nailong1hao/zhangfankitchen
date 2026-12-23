import React, { Suspense, lazy, useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { BottomNav } from './BottomNav';
import { FloatingChef } from './FloatingChef';
import { ToastContainer } from './Toast';
import { AppUpdateModal } from './common/AppUpdateModal';
import type { TabId } from '../types';

const GestureControlOverlay = lazy(() =>
  import('./gesture/GestureControlOverlay').then((m) => ({
    default: m.GestureControlOverlay,
  }))
);

const TAB_ORDER: TabId[] = ['ingredients', 'recipes', 'home', 'community', 'me'];

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    authUser,
    authLoading,
    currentRoute,
    activeTab,
    canGoBack,
    goBack,
    switchTab,
    isLandscapeMode,
    gestureEnabled,
    setGestureEnabled,
  } = useApp();

  const frameRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const showBottomNav = Boolean(authUser) && !authLoading && currentRoute.name === 'tab';
  const showGlobalGestureOverlay =
    Boolean(authUser) &&
    !authLoading &&
    gestureEnabled &&
    currentRoute.name !== 'recipe-learn' &&
    currentRoute.name !== 'onboarding';

  const handleGlobalTabDelta = useCallback(
    (delta: 1 | -1) => {
      const idx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = (idx + delta + TAB_ORDER.length) % TAB_ORDER.length;
      switchTab(TAB_ORDER[nextIdx]);
    },
    [activeTab, switchTab]
  );

  // 桌面宽屏预览采用 #EEF2EB 柔绿底舞台 + #FAFAF6 奶油移动画框；
  // 手机 / Capacitor 原生端小屏下自动满屏铺满，横屏模式适配烹饪视频与趣味做菜。
  const stagePaddingClass = isLandscapeMode ? 'p-0 lg:p-5' : 'p-0 sm:p-4';

  const desktopFrameClass = isLandscapeMode
    ? 'pl-safe pr-safe sm:max-w-[844px] sm:h-[min(460px,100%)] lg:max-w-[920px] lg:h-[min(520px,92vh)] lg:rounded-[34px] lg:border-[6px] lg:border-white'
    : 'sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white';

  return (
    <div
      className={`desktop-stage flex items-center justify-center ${stagePaddingClass} h-full w-full overflow-hidden bg-[#EEF2EB]`}
    >
      <div
        ref={frameRef}
        className={`app-frame relative flex flex-col w-full h-full bg-[#FAFAF6] text-[#42483F] ${desktopFrameClass} overflow-hidden transition-[width,height] duration-300 sm:shadow-[0_24px_64px_rgba(66,72,63,0.14)]`}
      >
        <main
          ref={mainRef}
          className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {children}
        </main>
        {showBottomNav && <BottomNav />}
        <FloatingChef containerRef={frameRef} />
        {showGlobalGestureOverlay && (
          <Suspense fallback={null}>
            <GestureControlOverlay
              enabled={showGlobalGestureOverlay}
              mode="global"
              onClose={() => setGestureEnabled(false)}
              onGlobalBack={canGoBack ? goBack : undefined}
              onGlobalTabDelta={handleGlobalTabDelta}
            />
          </Suspense>
        )}
        <AppUpdateModal />
        <ToastContainer />
      </div>
    </div>
  );
};
