import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Hand,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  GESTURE_META,
  GLOBAL_HAND_GESTURE_LIST,
  HAND_GESTURE_LIST,
  type GestureEvent,
  type HandGestureKind,
} from '../../services/handGestureEngine';
import { useHandGesture } from '../../hooks/useHandGesture';

export interface GestureControlOverlayProps {
  enabled: boolean;
  mode: 'global' | 'cooking';
  onClose: () => void;
  onGestureAction?: (event: GestureEvent) => void;
  onGlobalScroll?: (dir: 'up' | 'down') => void;
  onGlobalBack?: () => void;
  onGlobalTabDelta?: (delta: 1 | -1) => void;
  /** 初始停靠角落（默认右上，避免与右下小厨悬浮球冲突） */
  defaultDock?: 'top-right' | 'bottom-right';
  className?: string;
}

function fallbackScrollAppFrame(dir: 'up' | 'down'): void {
  if (typeof document === 'undefined') return;
  const delta = dir === 'down' ? 260 : -260;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('.app-frame [class*="overflow-y-auto"]')
  );
  const scrollable =
    candidates.find((el) => el.scrollHeight > el.clientHeight + 20) ??
    document.querySelector<HTMLElement>('.app-frame main');

  if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 10) {
    scrollable.scrollBy({ top: delta, behavior: 'smooth' });
  } else {
    window.scrollBy({ top: delta, behavior: 'smooth' });
  }
}

export const GestureControlOverlay: React.FC<GestureControlOverlayProps> = ({
  enabled,
  mode,
  onClose,
  onGestureAction,
  onGlobalScroll,
  onGlobalBack,
  onGlobalTabDelta,
  defaultDock = 'top-right',
  className = '',
}) => {
  const [dock, setDock] = useState<'top-right' | 'bottom-right'>(defaultDock);
  const [collapsed, setCollapsed] = useState(false);
  const [panelTab, setPanelTab] = useState<'none' | 'simulate' | 'guide'>('none');
  const [recentBanner, setRecentBanner] = useState<{
    event: GestureEvent;
    actionText: string;
  } | null>(null);
  const autoOpenedSimRef = useRef(false);

  const visibleGestures =
    mode === 'cooking' ? HAND_GESTURE_LIST : GLOBAL_HAND_GESTURE_LIST;

  const handleGesture = useCallback(
    (event: GestureEvent) => {
      if (mode === 'global' && !GLOBAL_HAND_GESTURE_LIST.includes(event.kind)) {
        // 全局模式下仅对真正生效的 5 项指令给出执行与反馈，避免虚假提示
        return;
      }

      const actionText =
        mode === 'cooking'
          ? event.meta.cookingActionLabel
          : event.meta.globalActionLabel;

      if (mode === 'global') {
        switch (event.kind) {
          case 'swipe_up':
            if (onGlobalScroll) onGlobalScroll('down');
            else fallbackScrollAppFrame('down');
            break;
          case 'swipe_down':
            if (onGlobalScroll) onGlobalScroll('up');
            else fallbackScrollAppFrame('up');
            break;
          case 'swipe_left':
            onGlobalTabDelta?.(1);
            break;
          case 'swipe_right':
            if (onGlobalBack) onGlobalBack();
            else onGlobalTabDelta?.(-1);
            break;
          default:
            break;
        }
      }

      onGestureAction?.(event);
      setRecentBanner({ event, actionText });
    },
    [mode, onGestureAction, onGlobalBack, onGlobalScroll, onGlobalTabDelta]
  );

  const {
    status,
    delegate,
    videoRef,
    canvasRef,
    handDetected,
    pendingPose,
    fps,
    errorMessage,
    isSimulatedMode,
    loadingPercent,
    loadingLabel,
    cameraReady,
    triggerSimulatedGesture,
    retryCamera,
    switchToSimulated,
  } = useHandGesture({
    enabled,
    onGesture: handleGesture,
    cooldownMs: 900,
    staticHoldFrames: 6,
    mirrorPreview: true,
    drawSkeleton: true,
  });

  // 仅在首次进入无摄像头/降级模式时自动展开模拟手势快捷组，允许用户随时手动收起
  useEffect(() => {
    if (isSimulatedMode) {
      if (!autoOpenedSimRef.current) {
        autoOpenedSimRef.current = true;
        setPanelTab((cur) => (cur === 'none' ? 'simulate' : cur));
      }
    } else {
      autoOpenedSimRef.current = false;
    }
  }, [isSimulatedMode]);

  // 触发反馈脉冲条 2 秒后自动淡出
  useEffect(() => {
    if (!recentBanner) return undefined;
    const id = window.setTimeout(() => setRecentBanner(null), 2000);
    return () => window.clearTimeout(id);
  }, [recentBanner]);

  if (!enabled) return null;

  const dockStyle: React.CSSProperties =
    dock === 'top-right'
      ? {
          top: 'calc(env(safe-area-inset-top, 0px) + 56px)',
          right: '12px',
          maxHeight: 'calc(100% - 110px)',
        }
      : {
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)',
          right: '12px',
          maxHeight: 'calc(100% - 110px)',
        };

  const statusMeta = (() => {
    switch (status) {
      case 'loading':
        return {
          label: loadingPercent > 0 ? `加载模型 ${loadingPercent}%` : '启动引擎中',
          dotColor: 'var(--accent)',
          bg: 'var(--accent-soft)',
          textColor: 'var(--accent)',
        };
      case 'active':
        return {
          label: handDetected ? '已识别手部' : '追踪待命',
          dotColor: handDetected ? 'var(--success)' : 'var(--brand)',
          bg: handDetected ? 'var(--success-soft)' : 'var(--brand-soft)',
          textColor: handDetected ? 'var(--success)' : 'var(--brand-strong)',
        };
      case 'fallback':
      case 'error':
        return {
          label: '模拟兜底模式',
          dotColor: 'var(--accent)',
          bg: 'var(--accent-soft)',
          textColor: 'var(--accent)',
        };
      default:
        return {
          label: '未启动',
          dotColor: 'var(--text-muted)',
          bg: 'var(--bg-soft)',
          textColor: 'var(--text-muted)',
        };
    }
  })();

  const handleTogglePanel = (target: 'simulate' | 'guide') => {
    setCollapsed(false);
    setPanelTab((cur) => (cur === target ? 'none' : target));
  };

  return (
    <aside
      aria-label="隔空手势控屏浮层"
      style={dockStyle}
      className={`absolute z-40 flex flex-col items-end gap-2 select-none max-w-[calc(100%-24px)] ${className}`}
    >
      {/* 实时识别触发脉冲提示芯片 */}
      {recentBanner && (
        <div
          role="status"
          aria-live="polite"
          className="animate-zf-pop px-3 py-1.5 flex items-center gap-2 text-xs font-semibold shadow-lg"
          style={{
            backgroundColor: 'var(--brand)',
            color: 'var(--text-on-brand, #FFFFFF)',
            borderRadius: 'var(--r-chip)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <span className="text-sm leading-none">{recentBanner.event.meta.emoji}</span>
          <span>
            {recentBanner.event.meta.name} → {recentBanner.actionText}
          </span>
          <span className="zf-num text-[10px] opacity-85">
            {recentBanner.event.isSimulated
              ? '模拟'
              : `${Math.round(recentBanner.event.confidence * 100)}%`}
          </span>
        </div>
      )}

      {/* 主浮层卡片（折叠时仍保留隐藏 video 节点，维持后台持续追踪不中断） */}
      <div
        className="overflow-y-auto no-scrollbar transition-all duration-200 max-h-full"
        style={{
          width: collapsed ? 'auto' : panelTab !== 'none' ? '268px' : '204px',
          backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
          backdropFilter: 'blur(18px) saturate(175%)',
          WebkitBackdropFilter: 'blur(18px) saturate(175%)',
          border: '1px solid var(--glass-border, var(--border-strong))',
          borderRadius: 'var(--r-card)',
          boxShadow: 'var(--shadow-float)',
          color: 'var(--text-primary)',
        }}
      >
        {/* 顶栏控制条 */}
        <div
          className="px-2.5 py-2 flex items-center justify-between gap-1.5"
          style={{
            borderBottom: collapsed ? 'none' : '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
            title={collapsed ? '展开隔空手势预览' : '折叠隔空手势预览'}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: statusMeta.dotColor,
                boxShadow:
                  status === 'active'
                    ? `0 0 8px ${statusMeta.dotColor}`
                    : 'none',
              }}
            />
            <Hand className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
            <span className="text-[11px] font-bold truncate">
              {collapsed ? '隔空控屏' : mode === 'cooking' ? '烹饪手势' : '全局隔空控屏'}
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {!collapsed && (
              <button
                type="button"
                onClick={() =>
                  setDock((d) => (d === 'top-right' ? 'bottom-right' : 'top-right'))
                }
                aria-label="切换浮层停靠位置"
                title={dock === 'top-right' ? '移至右下角' : '移至右上角'}
                className="w-8 h-8 flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <ArrowDownUp className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? '展开画中画' : '收起画中画'}
              className="w-8 h-8 flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-secondary)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              {collapsed ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭隔空手势控屏"
              className="w-8 h-8 ml-0.5 flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 摄像头 + 21 关键点骨架 Canvas 画中画（折叠时移出视口但不卸载，保证持续识别） */}
        <div
          className={
            collapsed
              ? 'sr-only'
              : 'relative w-full aspect-[4/3] overflow-hidden'
          }
          style={{ backgroundColor: 'var(--bg-input)' }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
            style={{
              transform: 'scaleX(-1)',
              opacity:
                status === 'active'
                  ? 1
                  : status === 'loading' && cameraReady
                    ? 0.9
                    : 0.15,
            }}
          />

          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* 加载中状态：摄像头已就绪时不遮挡画面，仅在底部呈现轻量进度条 */}
          {status === 'loading' && cameraReady && (
            <div
              className="absolute bottom-1.5 inset-x-2 px-2 py-1 space-y-1"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-card) 78%, transparent)',
                backdropFilter: 'blur(8px)',
                borderRadius: 'var(--r-btn)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-none">
                <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                  {loadingLabel || `加载模型 ${loadingPercent}%`}
                </span>
                <span className="zf-num shrink-0" style={{ color: 'var(--brand)' }}>
                  {loadingPercent}%
                </span>
              </div>
              <div
                className="h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-soft)' }}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(6, loadingPercent)}%`,
                    backgroundColor: 'var(--brand)',
                  }}
                />
              </div>
            </div>
          )}

          {/* 摄像头未就绪前的加载占位（可随时跳过等待） */}
          {status === 'loading' && !cameraReady && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-3 text-center"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-card) 82%, transparent)',
              }}
            >
              <Loader2
                className="w-5 h-5 animate-spin"
                style={{ color: 'var(--brand)' }}
              />
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {loadingLabel || '正在启动手部 21 点引擎…'}
              </span>
              {loadingPercent > 0 && (
                <div className="w-28 h-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-soft)' }}>
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${Math.max(6, loadingPercent)}%`,
                      backgroundColor: 'var(--brand)',
                    }}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  switchToSimulated();
                  setCollapsed(false);
                  setPanelTab('simulate');
                }}
                className="mt-0.5 px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-strong)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                跳过等待
              </button>
            </div>
          )}

          {/* 无摄像头 / 弱光兜底占位 */}
          {isSimulatedMode && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-3 text-center"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-card) 92%, transparent)',
              }}
            >
              <CameraOff className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span
                className="text-[10px] leading-snug font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {errorMessage ?? '摄像头未开启，可用下方模拟按钮直接演示'}
              </span>
              <button
                type="button"
                onClick={retryCamera}
                className="mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-strong)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                <RefreshCw className="w-2.5 h-2.5" />
                重试摄像头
              </button>
            </div>
          )}

          {/* 左上角状态芯片 */}
          <div
            className="absolute top-1.5 left-1.5 px-1.5 py-0.5 flex items-center gap-1 text-[9px] font-semibold"
            style={{
              backgroundColor: statusMeta.bg,
              color: statusMeta.textColor,
              borderRadius: 'var(--r-chip)',
              border: '1px solid var(--border)',
            }}
          >
            <Camera className="w-2.5 h-2.5" />
            <span>{statusMeta.label}</span>
          </div>

          {/* 右上角实时帧率 */}
          {status === 'active' && fps > 0 && (
            <span
              className="zf-num absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-semibold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-card) 82%, transparent)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {fps} 帧率
            </span>
          )}

          {/* 静态手势防抖蓄力进度条 */}
          {pendingPose && (
            <div
              className="absolute bottom-1.5 inset-x-2 px-2 py-1"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-card) 88%, transparent)',
                borderRadius: 'var(--r-btn)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between text-[10px] font-semibold mb-1">
                <span>
                  {GESTURE_META[pendingPose.kind].emoji}{' '}
                  {GESTURE_META[pendingPose.kind].name}
                </span>
                <span className="zf-num" style={{ color: 'var(--brand)' }}>
                  {Math.round(pendingPose.progress * 100)}%
                </span>
              </div>
              <div
                className="h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-soft)' }}
              >
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(pendingPose.progress * 100)}%`,
                    backgroundColor: 'var(--brand)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 底部操作切换行（模拟手势兜底 / 跳过等待 / 速查表） */}
        {!collapsed && (
          <div
            className="px-2 py-1.5 flex items-center gap-1.5 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            {status === 'loading' && (
              <button
                type="button"
                onClick={() => {
                  switchToSimulated();
                  setCollapsed(false);
                  setPanelTab('simulate');
                }}
                className="py-1 px-2 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                跳过等待
              </button>
            )}
            <button
              type="button"
              onClick={() => handleTogglePanel('simulate')}
              className="flex-1 py-1 px-2 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  panelTab === 'simulate' ? 'var(--brand)' : 'var(--bg-soft)',
                color:
                  panelTab === 'simulate'
                    ? 'var(--text-on-brand, #FFFFFF)'
                    : 'var(--text-primary)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <Sparkles className="w-3 h-3" />
              模拟兜底
            </button>
            <button
              type="button"
              onClick={() => handleTogglePanel('guide')}
              className="flex-1 py-1 px-2 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  panelTab === 'guide' ? 'var(--brand)' : 'var(--bg-soft)',
                color:
                  panelTab === 'guide'
                    ? 'var(--text-on-brand, #FFFFFF)'
                    : 'var(--text-primary)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <HelpCircle className="w-3 h-3" />
              手势速查
            </button>
          </div>
        )}

        {/* 展开区 1：无摄像头 / 弱光兜底模拟手势快捷按钮组 */}
        {!collapsed && panelTab === 'simulate' && (
          <div
            className="px-2.5 pb-2.5 pt-2 border-t space-y-1.5"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--bg-card)',
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-[10px] font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                无摄像头 / 弱光模拟手势
              </span>
              <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                点击即触发
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleGestures.map((kind: HandGestureKind) => {
                const meta = GESTURE_META[kind];
                const actionLabel =
                  mode === 'cooking'
                    ? meta.cookingActionLabel
                    : meta.globalActionLabel;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => triggerSimulatedGesture(kind)}
                    className="px-2 py-1.5 text-left flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-btn)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="text-sm leading-none shrink-0">
                      {meta.emoji}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10px] font-bold truncate">
                        {meta.shortLabel}
                      </div>
                      <div
                        className="text-[9px] truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {actionLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 展开区 2：8 项手势指令速查表 */}
        {!collapsed && panelTab === 'guide' && (
          <div
            className="px-2.5 pb-2.5 pt-2 border-t space-y-1 max-h-52 overflow-y-auto no-scrollbar"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--bg-card)',
            }}
          >
            <div
              className="text-[10px] font-semibold mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              {mode === 'cooking' ? '烹饪跟做手势指令' : '全站隔空导航手势'}
            </div>
            {visibleGestures.map((kind) => {
              const meta = GESTURE_META[kind];
              return (
                <div
                  key={kind}
                  className="flex items-center justify-between gap-2 py-1 border-b last:border-b-0"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs leading-none shrink-0">
                      {meta.emoji}
                    </span>
                    <span className="text-[10px] font-semibold truncate">
                      {meta.name}
                    </span>
                  </div>
                  <span
                    className="text-[10px] font-semibold shrink-0 px-1.5 py-0.5"
                    style={{
                      backgroundColor: 'var(--brand-soft)',
                      color: 'var(--brand-strong)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    {mode === 'cooking'
                      ? meta.cookingActionLabel
                      : meta.globalActionLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
