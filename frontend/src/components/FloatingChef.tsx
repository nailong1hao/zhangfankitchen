import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export interface FloatingChefProps {
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const CHEF_HAT_SRC = '/assets/chef/chef_hat_13dc4ac8.png';
const BALL_SIZE = 60;
const EDGE_MARGIN = 12;
const TOP_SAFE = 56;
const DRAG_THRESHOLD_PX = 6;
const TUCK_SWIPE_PX = 24;

export const FloatingChef: React.FC<FloatingChefProps> = ({ containerRef }) => {
  const {
    authUser,
    authLoading,
    currentRoute,
    activeTab,
    navigate,
    isLandscapeMode,
    gestureEnabled,
  } = useApp();

  const shouldHide =
    !authUser ||
    authLoading ||
    currentRoute.name === 'onboarding' ||
    currentRoute.name === 'assistant' ||
    currentRoute.name === 'cooking-game' ||
    currentRoute.name === 'recipe-learn' ||
    isLandscapeMode ||
    gestureEnabled;

  const isIngredientsTab = currentRoute.name === 'tab' && activeTab === 'ingredients';
  const bottomSafe = isIngredientsTab
    ? 148
    : currentRoute.name === 'tab'
      ? 88
      : 28;

  const [bounds, setBounds] = useState({ width: 393, height: 820 });
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');
  const [isTucked, setIsTucked] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    hasMoved: boolean;
    startedTucked: boolean;
  }>({
    active: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startPosX: 0,
    startPosY: 0,
    hasMoved: false,
    startedTucked: false,
  });

  // 预加载厨师帽素材，避免首次渲染闪烁
  useEffect(() => {
    const img = new Image();
    img.src = CHEF_HAT_SRC;
  }, []);

  const clampY = useCallback(
    (y: number, containerHeight: number) => {
      const maxY = Math.max(TOP_SAFE, containerHeight - bottomSafe - BALL_SIZE);
      return Math.min(Math.max(y, TOP_SAFE), maxY);
    },
    [bottomSafe]
  );

  const clampPos = useCallback(
    (x: number, y: number, containerBounds: { width: number; height: number }) => {
      const minX = EDGE_MARGIN;
      const maxX = Math.max(EDGE_MARGIN, containerBounds.width - BALL_SIZE - EDGE_MARGIN);
      return {
        x: Math.min(Math.max(x, minX), maxX),
        y: clampY(y, containerBounds.height),
      };
    },
    [clampY]
  );

  useEffect(() => {
    const measure = () => {
      const el = containerRef?.current ?? rootRef.current?.parentElement ?? null;
      const width = el ? el.clientWidth : 393;
      const height = el ? el.clientHeight : 820;

      setBounds((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
      setPosition((prev) => {
        if (!prev) {
          return {
            x: Math.max(EDGE_MARGIN, width - BALL_SIZE - EDGE_MARGIN),
            y: clampY(height - bottomSafe - BALL_SIZE - 8, height),
          };
        }
        const snappedX =
          dockSide === 'right'
            ? Math.max(EDGE_MARGIN, width - BALL_SIZE - EDGE_MARGIN)
            : EDGE_MARGIN;
        return {
          x: snappedX,
          y: clampY(prev.y, height),
        };
      });
    };

    measure();
    window.addEventListener('resize', measure);
    const targetEl = containerRef?.current ?? rootRef.current?.parentElement ?? null;
    const observer =
      typeof ResizeObserver !== 'undefined' && targetEl ? new ResizeObserver(measure) : null;
    if (observer && targetEl) {
      observer.observe(targetEl);
    }
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [containerRef, bottomSafe, clampY, dockSide]);

  if (shouldHide) {
    return null;
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!position) return;
    // 如果点的是贴边收起小按钮，交给按钮自身处理
    if ((e.target as HTMLElement).closest('[data-tuck-toggle="true"]')) {
      return;
    }
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: position.x,
      startPosY: position.y,
      hasMoved: false,
      startedTucked: isTucked,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;

    if (!drag.hasMoved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      drag.hasMoved = true;
      setIsDragging(true);
    }

    if (!drag.hasMoved) return;

    if (drag.startedTucked) {
      // 贴边状态下允许上下微调，或向屏内划出恢复展开
      const pulledInward =
        (dockSide === 'right' && dx < -16) || (dockSide === 'left' && dx > 16);
      if (pulledInward) {
        drag.startedTucked = false;
        setIsTucked(false);
        const next = clampPos(drag.startPosX + dx, drag.startPosY + dy, bounds);
        setPosition(next);
      } else {
        setPosition((prev) => (prev ? { ...prev, y: clampY(drag.startPosY + dy, bounds.height) } : prev));
      }
      return;
    }

    // 自由拖拽，允许轻微超出边缘以提供贴边半隐藏手感
    const rawX = drag.startPosX + dx;
    const minOverX = -BALL_SIZE * 0.45;
    const maxOverX = bounds.width - BALL_SIZE * 0.55;
    setPosition({
      x: Math.min(Math.max(rawX, minOverX), maxOverX),
      y: clampY(drag.startPosY + dy, bounds.height),
    });
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const didMove = drag.hasMoved;
    const wasTucked = drag.startedTucked;

    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    dragRef.current.hasMoved = false;
    setIsDragging(false);

    if (cancelled) return;

    // 贴边状态下的轻点：直接滑出展开
    if (wasTucked) {
      if (!didMove) {
        setIsTucked(false);
      }
      return;
    }

    // 未拖动：单击打开小厨 AI 助手
    if (!didMove) {
      navigate({ name: 'assistant' });
      return;
    }

    // 拖动结束：判断是否向屏幕边缘滑动以触发贴边半隐藏
    const currentX = drag.startPosX + dx;
    const centerX = currentX + BALL_SIZE / 2;
    const nextSide: 'right' | 'left' = centerX >= bounds.width / 2 ? 'right' : 'left';
    const maxNormalX = Math.max(EDGE_MARGIN, bounds.width - BALL_SIZE - EDGE_MARGIN);

    const pushedOutRight =
      nextSide === 'right' &&
      (currentX > maxNormalX + 10 || (dx > TUCK_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25));
    const pushedOutLeft =
      nextSide === 'left' &&
      (currentX < EDGE_MARGIN - 10 || (dx < -TUCK_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25));

    setDockSide(nextSide);
    setPosition((prev) => {
      if (!prev) return prev;
      return {
        x: nextSide === 'right' ? maxNormalX : EDGE_MARGIN,
        y: clampY(prev.y, bounds.height),
      };
    });

    if (pushedOutRight || pushedOutLeft) {
      setIsTucked(true);
    }
  };

  const posY = position?.y ?? Math.max(TOP_SAFE, bounds.height - bottomSafe - BALL_SIZE - 8);
  const posX = position?.x ?? Math.max(EDGE_MARGIN, bounds.width - BALL_SIZE - EDGE_MARGIN);

  // 贴边半隐藏位置：藏入屏幕侧边约 58%，仅露出一角柔绿奶油小耳与半顶厨师帽
  const tuckedLeft =
    dockSide === 'right' ? bounds.width - 34 : -26;

  return (
    <div
      ref={rootRef}
      role="button"
      tabIndex={0}
      aria-label={
        isTucked
          ? '小厨助手已贴边隐藏，点击或向内滑动展开'
          : '打开小厨 AI 助手，可拖动或向边缘滑动贴边半隐藏'
      }
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (isTucked) {
            setIsTucked(false);
          } else {
            navigate({ name: 'assistant' });
          }
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      style={{
        left: `${isTucked ? tuckedLeft : posX}px`,
        top: `${posY}px`,
        width: `${BALL_SIZE}px`,
        height: `${BALL_SIZE}px`,
      }}
      className={`absolute z-30 touch-none select-none ${
        isDragging
          ? 'transition-none scale-105 cursor-grabbing'
          : 'transition-[left,top,transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-grab'
      }`}
    >
      {isTucked ? (
        <div
          className={`w-full h-full flex items-center bg-[#FAFAF6]/95 backdrop-blur-md border border-[#91A982]/35 shadow-[0_6px_18px_rgba(66,72,63,0.14)] ${
            dockSide === 'right'
              ? 'rounded-l-full justify-start pl-1.5 pr-0'
              : 'rounded-r-full justify-end pr-1.5 pl-0'
          }`}
        >
          {dockSide === 'right' ? (
            <>
              <ChevronLeft className="w-3.5 h-3.5 text-[#6E8760] shrink-0" strokeWidth={2.5} />
              <img
                src={CHEF_HAT_SRC}
                alt="小厨助手"
                draggable={false}
                className="w-7 h-7 object-contain pointer-events-none select-none -ml-0.5 opacity-90"
              />
            </>
          ) : (
            <>
              <img
                src={CHEF_HAT_SRC}
                alt="小厨助手"
                draggable={false}
                className="w-7 h-7 object-contain pointer-events-none select-none -mr-0.5 opacity-90"
              />
              <ChevronRight className="w-3.5 h-3.5 text-[#6E8760] shrink-0" strokeWidth={2.5} />
            </>
          )}
        </div>
      ) : (
        <div className="relative w-full h-full flex items-center justify-center group">
          {/* 奶油柔绿底座圆球 */}
          <div className="w-[56px] h-[56px] rounded-full bg-[#FAFAF6]/95 backdrop-blur-md border border-[#91A982]/30 shadow-[0_8px_22px_rgba(66,72,63,0.16)] flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.04]">
            <img
              src={CHEF_HAT_SRC}
              alt="小厨 AI 助手"
              draggable={false}
              className="w-[44px] h-[44px] object-contain pointer-events-none select-none drop-shadow-[0_3px_6px_rgba(66,72,63,0.18)]"
            />
          </div>

          {/* 底部精致标签 */}
          <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#91A982] text-white text-[9.5px] font-semibold tracking-wide shadow-xs whitespace-nowrap">
            问小厨
          </span>

          {/* 一键贴边半隐藏微按钮（鼠标和触屏都能轻松收起不遮挡内容） */}
          <button
            type="button"
            data-tuck-toggle="true"
            onClick={(e) => {
              e.stopPropagation();
              setIsTucked(true);
            }}
            title="贴边半隐藏"
            aria-label="将小厨悬浮球贴边半隐藏"
            className={`absolute -top-1 w-5 h-5 rounded-full bg-white/95 hover:bg-[#E8EFE3] border border-[#91A982]/35 text-[#6E8760] flex items-center justify-center shadow-xs transition-colors cursor-pointer ${
              dockSide === 'right' ? '-right-1' : '-left-1'
            }`}
          >
            {dockSide === 'right' ? (
              <ChevronRight className="w-3 h-3" strokeWidth={2.5} />
            ) : (
              <ChevronLeft className="w-3 h-3" strokeWidth={2.5} />
            )}
          </button>
        </div>
      )}
    </div>
  );
};
