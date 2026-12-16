import React, { useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';
import type { GestureEvent } from '../services/handGestureEngine';
import type { TabId } from '../types';
import { BottomNav } from './BottomNav';
import { FloatingChef } from './FloatingChef';
import { ToastContainer } from './Toast';
import { GestureControlOverlay } from './gesture/GestureControlOverlay';

interface AppShellProps {
  children: React.ReactNode;
}

const TAB_ORDER: readonly TabId[] = ['ingredients', 'recipes', 'home', 'community', 'me'];
const TAB_LABELS: Record<TabId, string> = {
  ingredients: '食材',
  recipes: '食谱',
  home: '首页',
  community: '社区',
  me: '我的',
};
const UNSAFE_FIST_WORDS = ['删除', '清空', '重置', '退出', '关闭', '取消', '移除'];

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
    reportGestureFeedback,
    showToast,
  } = useApp();

  const frameRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const showBottomNav = Boolean(authUser) && !authLoading && currentRoute.name === 'tab';
  const showGlobalGesture =
    Boolean(authUser) &&
    !authLoading &&
    gestureEnabled &&
    currentRoute.name !== 'recipe-learn' &&
    currentRoute.name !== 'onboarding';

  const handleGlobalScroll = useCallback((dir: 'up' | 'down') => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    const delta = dir === 'down' ? 320 : -320;
    const allEls = Array.from(mainEl.querySelectorAll<HTMLElement>('*'));

    const isVisible = (el: HTMLElement): boolean => {
      if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 40 && rect.height > 40;
    };

    const scrollableExplicit = allEls.filter((el) => {
      if (el.scrollHeight <= el.clientHeight + 20) return false;
      if (!isVisible(el)) return false;
      const ovY = getComputedStyle(el).overflowY;
      return ovY === 'auto' || ovY === 'scroll' || ovY === 'overlay';
    });

    const target =
      scrollableExplicit.sort((a, b) => b.clientHeight - a.clientHeight)[0] ??
      allEls.find((el) => el.scrollHeight > el.clientHeight + 20 && isVisible(el)) ??
      (mainEl.scrollHeight > mainEl.clientHeight + 20 ? mainEl : null);

    if (target) {
      target.scrollBy({ top: delta, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: delta, behavior: 'smooth' });
    }
  }, []);

  const handleGlobalBack = useCallback(() => {
    if (canGoBack) {
      goBack();
    } else {
      showToast('已在顶层页面', 'info');
    }
  }, [canGoBack, goBack, showToast]);

  const handleGlobalTabDelta = useCallback(
    (delta: 1 | -1) => {
      if (currentRoute.name !== 'tab') {
        showToast('返回主菜单后可挥手切换底部导航', 'info');
        return;
      }
      const idx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = (idx + delta + TAB_ORDER.length) % TAB_ORDER.length;
      const nextTab = TAB_ORDER[nextIdx];
      switchTab(nextTab);
      showToast(`已切换至「${TAB_LABELS[nextTab]}」`, 'info');
    },
    [activeTab, currentRoute.name, showToast, switchTab]
  );

  const handleGestureAction = useCallback(
    (event: GestureEvent) => {
      reportGestureFeedback(event.kind, event.meta.globalActionLabel);

      if (event.kind === 'fist') {
        const mainEl = mainRef.current;
        if (!mainEl) return;

        const mainRect = mainEl.getBoundingClientRect();
        const centerY = mainRect.top + mainRect.height * 0.5;
        const centerX = mainRect.left + mainRect.width * 0.5;

        const candidates = Array.from(
          mainEl.querySelectorAll<HTMLElement>(
            '[data-gesture-target="primary"], article.zf-card, button.zf-btn-primary, button.zf-card'
          )
        ).filter((el) => {
          if ((el as HTMLButtonElement).disabled) return false;
          const rect = el.getBoundingClientRect();
          if (rect.width < 48 || rect.height < 28) return false;
          if (rect.bottom < mainRect.top + 24 || rect.top > mainRect.bottom - 24) return false;
          const text = (el.textContent ?? '').trim();
          if (UNSAFE_FIST_WORDS.some((w) => text.includes(w))) return false;
          return true;
        });

        if (candidates.length > 0) {
          const picked = candidates.sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const da = Math.hypot(
              ra.left + ra.width / 2 - centerX,
              ra.top + ra.height / 2 - centerY
            );
            const db = Math.hypot(
              rb.left + rb.width / 2 - centerX,
              rb.top + rb.height / 2 - centerY
            );
            return da - db;
          })[0];

          const prevOutline = picked.style.outline;
          const prevOutlineOffset = picked.style.outlineOffset;
          picked.style.outline = '2px solid var(--brand)';
          picked.style.outlineOffset = '2px';
          window.setTimeout(() => {
            picked.style.outline = prevOutline;
            picked.style.outlineOffset = prevOutlineOffset;
          }, 550);

          const label = (picked.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);
          picked.click();
          showToast(label ? `握拳确认：${label}` : '握拳确认：已触发当前焦点项', 'success');
        } else {
          showToast('握拳确认已识别', 'info');
        }
      }
    },
    [reportGestureFeedback, showToast]
  );

  // 桌面宽屏预览采用 zhangfan-chef 同款 #EEF2EB 柔绿底舞台 + #FAFAF6 奶油移动画框；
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
          className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {children}
        </main>
        {showBottomNav && <BottomNav />}
        <FloatingChef containerRef={frameRef} />
        {showGlobalGesture && (
          <GestureControlOverlay
            enabled={showGlobalGesture}
            mode="global"
            onClose={() => setGestureEnabled(false)}
            onGestureAction={handleGestureAction}
            onGlobalScroll={handleGlobalScroll}
            onGlobalBack={handleGlobalBack}
            onGlobalTabDelta={handleGlobalTabDelta}
          />
        )}
        <ToastContainer />
      </div>
    </div>
  );
};
