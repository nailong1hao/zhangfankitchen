import { useEffect, useRef } from 'react';

export interface UseDialogAccessibilityOptions {
  open: boolean;
  onClose?: () => void;
  disableEscapeClose?: boolean;
}

/**
 * 模块级弹窗栈：嵌套弹窗（如设置里再弹确认框）同时打开时，
 * 按一次 Esc 只关闭最上层那一个，而不是全部一起关掉。
 */
const dialogStack: symbol[] = [];
// 同一次按键只允许关闭一个弹窗（防止栈顶关闭后下层弹窗在同一事件内接着响应）
const handledEscapeEvents = new WeakSet<Event>();

function removeFromDialogStack(token: symbol): void {
  const idx = dialogStack.lastIndexOf(token);
  if (idx >= 0) dialogStack.splice(idx, 1);
}

/**
 * 统一弹窗/抽屉无障碍辅助 Hook：
 * - 支持 Escape 键关闭（嵌套时仅最上层响应）
 * - 打开时保存触发焦点并移入弹窗容器
 * - 关闭/卸载时恢复先前聚焦元素
 */
export function useDialogAccessibility<T extends HTMLElement = HTMLDivElement>({
  open,
  onClose,
  disableEscapeClose = false,
}: UseDialogAccessibilityOptions) {
  const containerRef = useRef<T | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    // 打开即入栈，关闭/卸载即出栈
    const token = Symbol('dialog');
    dialogStack.push(token);

    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      previousFocusRef.current = active;
    }

    const focusTimer = window.requestAnimationFrame(() => {
      const el = containerRef.current;
      if (el && !el.contains(document.activeElement)) {
        el.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || handledEscapeEvents.has(e)) return;
      // 只有栈顶（最后打开）的弹窗响应 Esc
      if (dialogStack[dialogStack.length - 1] !== token) return;
      if (!disableEscapeClose && onCloseRef.current) {
        handledEscapeEvents.add(e);
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      removeFromDialogStack(token);
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          // 忽略不可聚焦元素异常
        }
      }
    };
  }, [open, disableEscapeClose]);

  return containerRef;
}
