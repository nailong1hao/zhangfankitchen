import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChefHat, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type AssistantForm = 'hat' | 'human';

export interface FloatingChefProps {
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const CHEF_HAT_SRC = '/assets/chef/chef_hat_13dc4ac8.png';
const CHEF_HUMAN_SRC = '/assets/chef/chef_character1_49b4b221.png';
const FORM_STORAGE_KEY = 'zhangfan_floating_chef_form';

// 保持原始透明 PNG 比例并收敛人形占位，减少移动端内容遮挡：
// chef_hat_13dc4ac8.png (~1.10:1), chef_character1_49b4b221.png (~0.702:1)
const HAT_SIZE = { width: 66, height: 60 };
const HUMAN_SIZE = { width: 112, height: 160 };
const TUCKED_SIZE = { width: 44, height: 56 };

const EDGE_MARGIN = 12;
const TOP_SAFE = 56;
const DRAG_THRESHOLD_PX = 6;
const TUCK_SWIPE_PX = 24;
const DOUBLE_TAP_WINDOW_MS = 260;

function readInitialForm(): AssistantForm {
  try {
    const saved = window.sessionStorage.getItem(FORM_STORAGE_KEY);
    if (saved === 'hat' || saved === 'human') return saved;
  } catch {
    // 忽略无痕模式或存储不可用
  }
  return 'hat';
}

function getSizeForForm(form: AssistantForm) {
  return form === 'hat' ? HAT_SIZE : HUMAN_SIZE;
}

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

  const [form, setForm] = useState<AssistantForm>(readInitialForm);
  const [bounds, setBounds] = useState({ width: 393, height: 820 });
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');
  const [isTucked, setIsTucked] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hatImgFailed, setHatImgFailed] = useState(false);
  const [humanImgFailed, setHumanImgFailed] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const formRef = useRef<AssistantForm>(form);
  formRef.current = form;
  const prevFormRef = useRef<AssistantForm>(form);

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

  const clearPendingClick = useCallback(() => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
  }, []);

  // 预加载厨师帽与人形小厨透明 PNG，切换形态时不闪烁
  useEffect(() => {
    const hatImg = new Image();
    hatImg.src = CHEF_HAT_SRC;
    const humanImg = new Image();
    humanImg.src = CHEF_HUMAN_SRC;
  }, []);

  // 持久化当前形态到 sessionStorage，跨页返回仍保留用户选择
  useEffect(() => {
    try {
      window.sessionStorage.setItem(FORM_STORAGE_KEY, form);
    } catch {
      // ignore
    }
  }, [form]);

  // 卸载或隐藏时清理待触发单击定时器与在途拖拽态，避免重现时卡在 cursor-grabbing
  useEffect(() => {
    if (shouldHide) {
      clearPendingClick();
      dragRef.current.active = false;
      dragRef.current.pointerId = null;
      dragRef.current.hasMoved = false;
      setIsDragging(false);
    }
    return () => clearPendingClick();
  }, [shouldHide, clearPendingClick]);

  const clampYForHeight = useCallback(
    (y: number, itemHeight: number, containerHeight: number) => {
      const maxY = Math.max(TOP_SAFE, containerHeight - bottomSafe - itemHeight);
      return Math.min(Math.max(y, TOP_SAFE), maxY);
    },
    [bottomSafe]
  );

  const clampPosForForm = useCallback(
    (
      x: number,
      y: number,
      targetForm: AssistantForm,
      containerBounds: { width: number; height: number }
    ) => {
      const size = getSizeForForm(targetForm);
      const minX = EDGE_MARGIN;
      const maxX = Math.max(EDGE_MARGIN, containerBounds.width - size.width - EDGE_MARGIN);
      return {
        x: Math.min(Math.max(x, minX), maxX),
        y: clampYForHeight(y, size.height, containerBounds.height),
      };
    },
    [clampYForHeight]
  );

  // 监听容器尺寸变化，初始化并保持位置在安全边界内
  useEffect(() => {
    const measure = () => {
      const el = containerRef?.current ?? rootRef.current?.parentElement ?? null;
      const width = el ? el.clientWidth : 393;
      const height = el ? el.clientHeight : 820;
      const activeForm = formRef.current;
      const size = getSizeForForm(activeForm);

      setBounds((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );

      setPosition((prev) => {
        if (!prev) {
          return {
            x: Math.max(EDGE_MARGIN, width - size.width - EDGE_MARGIN),
            y: clampYForHeight(height - bottomSafe - size.height - 8, size.height, height),
          };
        }
        const snappedX =
          dockSide === 'right'
            ? Math.max(EDGE_MARGIN, width - size.width - EDGE_MARGIN)
            : EDGE_MARGIN;
        return {
          x: snappedX,
          y: clampYForHeight(
            prev.y,
            isTucked ? TUCKED_SIZE.height : size.height,
            height
          ),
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
  }, [containerRef, bottomSafe, clampYForHeight, dockSide, isTucked]);

  // 双击在厨师帽 ↔ 人形小厨间变身时，自动贴边居中重算坐标，绝不溢出画框或遮挡底栏
  useEffect(() => {
    if (prevFormRef.current === form) return;
    const prevSize = getSizeForForm(prevFormRef.current);
    const nextSize = getSizeForForm(form);
    prevFormRef.current = form;

    if (isTucked) return;

    setPosition((prev) => {
      if (!prev) return prev;
      const targetX =
        dockSide === 'right'
          ? bounds.width - nextSize.width - EDGE_MARGIN
          : EDGE_MARGIN;
      const deltaY = (prevSize.height - nextSize.height) / 2;
      return clampPosForForm(targetX, prev.y + deltaY, form, bounds);
    });
  }, [form, bounds, dockSide, isTucked, clampPosForForm]);

  const tuckToEdge = useCallback(
    (side: 'right' | 'left', fromY?: number) => {
      clearPendingClick();
      const activeSize = getSizeForForm(formRef.current);
      setDockSide(side);
      setPosition((prev) => {
        const baseY = fromY ?? prev?.y ?? TOP_SAFE;
        const centeredTuckY = baseY + (activeSize.height - TUCKED_SIZE.height) / 2;
        return {
          x:
            side === 'right'
              ? Math.max(EDGE_MARGIN, bounds.width - activeSize.width - EDGE_MARGIN)
              : EDGE_MARGIN,
          y: clampYForHeight(centeredTuckY, TUCKED_SIZE.height, bounds.height),
        };
      });
      setIsTucked(true);
    },
    [bounds, clampYForHeight, clearPendingClick]
  );

  const untuckFromEdge = useCallback(() => {
    clearPendingClick();
    const activeForm = formRef.current;
    const activeSize = getSizeForForm(activeForm);
    setPosition((prev) => {
      const baseY = prev?.y ?? bounds.height - bottomSafe - activeSize.height;
      const restoredY = baseY - (activeSize.height - TUCKED_SIZE.height) / 2;
      const targetX =
        dockSide === 'right'
          ? bounds.width - activeSize.width - EDGE_MARGIN
          : EDGE_MARGIN;
      return clampPosForForm(targetX, restoredY, activeForm, bounds);
    });
    setIsTucked(false);
  }, [bounds, bottomSafe, clampPosForForm, clearPendingClick, dockSide]);

  if (shouldHide) {
    return null;
  }

  const activeSize = getSizeForForm(form);
  const renderWidth = isTucked ? TUCKED_SIZE.width : activeSize.width;
  const renderHeight = isTucked ? TUCKED_SIZE.height : activeSize.height;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!position) return;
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
      clearPendingClick();
    }

    if (!drag.hasMoved) return;

    if (drag.startedTucked) {
      // 贴边状态下支持上下滑动微调，或向屏内划出恢复当前形态
      const pulledInward =
        (dockSide === 'right' && dx < -16) || (dockSide === 'left' && dx > 16);
      if (pulledInward) {
        drag.startedTucked = false;
        const size = getSizeForForm(formRef.current);
        const restoredY = drag.startPosY - (size.height - TUCKED_SIZE.height) / 2;
        const startRestoredX =
          dockSide === 'right'
            ? bounds.width - size.width - EDGE_MARGIN
            : EDGE_MARGIN;
        drag.startPosX = startRestoredX;
        drag.startPosY = restoredY;
        drag.startClientX = e.clientX;
        drag.startClientY = e.clientY;
        setIsTucked(false);
        setPosition(clampPosForForm(startRestoredX, restoredY, formRef.current, bounds));
      } else {
        setPosition((prev) =>
          prev
            ? {
                ...prev,
                y: clampYForHeight(drag.startPosY + dy, TUCKED_SIZE.height, bounds.height),
              }
            : prev
        );
      }
      return;
    }

    // 自由拖拽（厨师帽 / 人形均支持轻微越边手感以触发贴边半隐藏）
    const size = getSizeForForm(formRef.current);
    const rawX = drag.startPosX + dx;
    const minOverX = -size.width * 0.35;
    const maxOverX = bounds.width - size.width * 0.65;
    setPosition({
      x: Math.min(Math.max(rawX, minOverX), maxOverX),
      y: clampYForHeight(drag.startPosY + dy, size.height, bounds.height),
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

    // 贴边状态下的轻点：滑出恢复当前形态（厨师帽或人形）
    if (wasTucked) {
      if (!didMove) {
        untuckFromEdge();
      }
      return;
    }

    // 未拖动：单击打开小厨助手，260ms 内双击在厨师帽 ↔ 人形小厨间切换
    if (!didMove) {
      if (clickTimerRef.current !== null) {
        clearPendingClick();
        setForm((prev) => (prev === 'hat' ? 'human' : 'hat'));
      } else {
        clickTimerRef.current = window.setTimeout(() => {
          clickTimerRef.current = null;
          navigate({ name: 'assistant' });
        }, DOUBLE_TAP_WINDOW_MS);
      }
      return;
    }

    // 拖动结束：判断是否推向屏幕边缘触发贴边半隐藏
    const size = getSizeForForm(formRef.current);
    const currentX = drag.startPosX + dx;
    const currentY = clampYForHeight(drag.startPosY + dy, size.height, bounds.height);
    const centerX = currentX + size.width / 2;
    const nextSide: 'right' | 'left' = centerX >= bounds.width / 2 ? 'right' : 'left';
    const maxNormalX = Math.max(EDGE_MARGIN, bounds.width - size.width - EDGE_MARGIN);

    const pushedOutRight =
      nextSide === 'right' &&
      (currentX > maxNormalX + 12 || (dx > TUCK_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25));
    const pushedOutLeft =
      nextSide === 'left' &&
      (currentX < EDGE_MARGIN - 12 || (dx < -TUCK_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25));

    if (pushedOutRight || pushedOutLeft) {
      tuckToEdge(nextSide, currentY);
      return;
    }

    setDockSide(nextSide);
    setPosition({
      x: nextSide === 'right' ? maxNormalX : EDGE_MARGIN,
      y: currentY,
    });
  };

  const posY =
    position?.y ??
    clampYForHeight(bounds.height - bottomSafe - renderHeight - 8, renderHeight, bounds.height);
  const posX =
    position?.x ?? Math.max(EDGE_MARGIN, bounds.width - renderWidth - EDGE_MARGIN);

  // 贴边半隐藏位置：紧贴左右边缘，仅露出柔和奶油小耳 + 半顶小厨帽
  const tuckedLeft = dockSide === 'right' ? bounds.width - 36 : -8;

  return (
    <div
      ref={rootRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      style={{
        left: `${isTucked ? tuckedLeft : posX}px`,
        top: `${posY}px`,
        width: `${renderWidth}px`,
        height: `${renderHeight}px`,
      }}
      className={`absolute z-30 bg-transparent touch-none select-none ${
        isDragging
          ? 'transition-none scale-[1.03] cursor-grabbing'
          : 'transition-[left,top,width,height,transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-grab'
      }`}
    >
      {isTucked ? (
        <button
          type="button"
          aria-label="小厨助手已贴边隐藏，点击或向内滑动展开"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              untuckFromEdge();
            }
          }}
          className={`w-full h-full flex items-center bg-[#FAFAF6]/95 backdrop-blur-md border border-[#91A982]/35 shadow-[0_6px_18px_rgba(66,72,63,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46] ${
            dockSide === 'right'
              ? 'rounded-l-full justify-start pl-1.5 pr-0'
              : 'rounded-r-full justify-end pr-1.5 pl-0'
          }`}
        >
          {dockSide === 'right' ? (
            <>
              <ChevronLeft className="w-3.5 h-3.5 text-[#526A46] shrink-0" strokeWidth={2.5} />
              {hatImgFailed ? (
                <ChefHat className="w-5 h-5 text-[#526A46] shrink-0" />
              ) : (
                <img
                  src={CHEF_HAT_SRC}
                  alt="小厨助手"
                  draggable={false}
                  onError={() => setHatImgFailed(true)}
                  className="w-6 h-6 object-contain pointer-events-none select-none -ml-0.5 opacity-95"
                />
              )}
            </>
          ) : (
            <>
              {hatImgFailed ? (
                <ChefHat className="w-5 h-5 text-[#526A46] shrink-0" />
              ) : (
                <img
                  src={CHEF_HAT_SRC}
                  alt="小厨助手"
                  draggable={false}
                  onError={() => setHatImgFailed(true)}
                  className="w-6 h-6 object-contain pointer-events-none select-none -mr-0.5 opacity-95"
                />
              )}
              <ChevronRight className="w-3.5 h-3.5 text-[#526A46] shrink-0" strokeWidth={2.5} />
            </>
          )}
        </button>
      ) : form === 'hat' ? (
        <div
          key="hat-form"
          className="animate-zf-pop relative w-full h-full bg-transparent flex items-center justify-center group"
        >
          <button
            type="button"
            aria-label="小厨助手厨师帽形态，单击打开对话，双击变身人形小厨，支持拖动与贴边半隐藏"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                clearPendingClick();
                navigate({ name: 'assistant' });
              }
            }}
            className="w-full h-full bg-transparent flex items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46]"
          >
            {hatImgFailed ? (
              <span className="w-12 h-12 rounded-full bg-[#E8EFE3] border border-[#91A982]/40 text-[#526A46] flex items-center justify-center shadow-sm">
                <ChefHat className="w-6 h-6" />
              </span>
            ) : (
              <img
                src={CHEF_HAT_SRC}
                alt="小厨帽"
                draggable={false}
                onError={() => setHatImgFailed(true)}
                className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_4px_10px_rgba(66,72,63,0.22)] transition-transform duration-200 group-hover:scale-[1.04]"
              />
            )}
          </button>

          {/* 底部轻巧标签 */}
          <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#5B7350] text-white text-[9.5px] font-semibold tracking-wide shadow-xs whitespace-nowrap">
            问小厨
          </span>

          {/* 一键贴边半隐藏微按钮（非嵌套同级按钮，扩大触控热区） */}
          <button
            type="button"
            data-tuck-toggle="true"
            onClick={(e) => {
              e.stopPropagation();
              tuckToEdge(dockSide);
            }}
            title="贴边半隐藏"
            aria-label="将小厨悬浮助手贴边半隐藏"
            className={`absolute -top-2 w-7 h-7 rounded-full bg-white/95 hover:bg-[#E8EFE3] border border-[#91A982]/40 text-[#526A46] flex items-center justify-center shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46] ${
              dockSide === 'right' ? '-right-2' : '-left-2'
            }`}
          >
            {dockSide === 'right' ? (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.5} />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2.5} />
            )}
          </button>
        </div>
      ) : (
        <div
          key="human-form"
          className="animate-zf-pop relative w-full h-full bg-transparent flex items-center justify-center group"
        >
          <button
            type="button"
            aria-label="小厨助手人形形态，单击打开对话，双击切回厨师帽，支持拖动与贴边半隐藏"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                clearPendingClick();
                navigate({ name: 'assistant' });
              }
            }}
            className="w-full h-full bg-transparent flex items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46]"
          >
            {humanImgFailed ? (
              <span className="w-16 h-16 rounded-full bg-[#E8EFE3] border border-[#91A982]/40 text-[#526A46] flex items-center justify-center shadow-md">
                <ChefHat className="w-8 h-8" />
              </span>
            ) : (
              <img
                src={CHEF_HUMAN_SRC}
                alt="小厨师"
                draggable={false}
                onError={() => setHumanImgFailed(true)}
                className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_6px_14px_rgba(66,72,63,0.22)] transition-transform duration-200 group-hover:scale-[1.02]"
              />
            )}
          </button>

          {/* 一键贴边半隐藏微按钮（非嵌套同级按钮，扩大触控热区） */}
          <button
            type="button"
            data-tuck-toggle="true"
            onClick={(e) => {
              e.stopPropagation();
              tuckToEdge(dockSide);
            }}
            title="贴边半隐藏"
            aria-label="将人形小厨贴边半隐藏"
            className={`absolute top-1 w-7 h-7 rounded-full bg-white/95 hover:bg-[#E8EFE3] border border-[#91A982]/40 text-[#526A46] flex items-center justify-center shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526A46] ${
              dockSide === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {dockSide === 'right' ? (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.5} />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2.5} />
            )}
          </button>
        </div>
      )}
    </div>
  );
};
