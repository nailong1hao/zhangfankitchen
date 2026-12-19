import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ToastMessage } from '../types';

interface ToastActionsContextValue {
  showToast: (text: string, type?: ToastMessage['type']) => void;
}

const ToastStateContext = createContext<ToastMessage[] | null>(null);
const ToastActionsContext = createContext<ToastActionsContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    const timerId = window.setTimeout(() => {
      timersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
    timersRef.current.set(id, timerId);
  }, []);

  const actions = useMemo<ToastActionsContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastActionsContext.Provider value={actions}>
      <ToastStateContext.Provider value={toasts}>{children}</ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
};

export function useToast(): { toasts: ToastMessage[]; showToast: ToastActionsContextValue['showToast'] } {
  const toasts = useContext(ToastStateContext);
  const actions = useContext(ToastActionsContext);
  if (toasts === null || actions === null) {
    throw new Error('useToast 必须在 ToastProvider 内部调用');
  }
  return { toasts, showToast: actions.showToast };
}

export function useToastActions(): ToastActionsContextValue {
  const actions = useContext(ToastActionsContext);
  if (actions === null) {
    throw new Error('useToastActions 必须在 ToastProvider 内部调用');
  }
  return actions;
}
