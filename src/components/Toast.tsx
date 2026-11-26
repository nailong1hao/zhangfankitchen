import React from 'react';
import { Check, Info, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-[90%] max-w-[330px]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-zf-pop flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium tracking-wide"
          style={{
            backgroundColor:
              toast.type === 'warning' ? 'var(--danger)' : 'var(--surface-contrast)',
            color: 'var(--surface-contrast-text)',
            border: '1px solid rgba(255,255,255,0.14)',
            borderRadius: 'var(--r-btn)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          {toast.type === 'success' ? (
            <Check className="w-3.5 h-3.5 shrink-0 opacity-90" strokeWidth={2.2} />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
          ) : (
            <Info className="w-3.5 h-3.5 shrink-0 opacity-85" strokeWidth={2} />
          )}
          <span className="leading-snug">{toast.text}</span>
        </div>
      ))}
    </div>
  );
};
