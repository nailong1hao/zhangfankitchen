import React from 'react';
import { Check, Info, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, uiStyleId } = useApp();

  if (toasts.length === 0) return null;

  const isModern = uiStyleId === 'modern';

  if (isModern) {
    return (
      <div
        className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-[90%] max-w-[340px]"
        role="status"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const isSuccess = toast.type === 'success';
          const isWarning = toast.type === 'warning';

          return (
            <div
              key={toast.id}
              className="zf-glass-float animate-zf-pop flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-[22px] text-[12px] font-medium tracking-[0.01em]"
              style={{
                backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
                color: 'var(--text-primary)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                border: isWarning
                  ? '1px solid color-mix(in srgb, var(--danger) 36%, var(--glass-border, var(--border)))'
                  : '1px solid var(--glass-border, var(--border))',
                boxShadow:
                  'var(--nav-float-shadow, var(--shadow-float)), inset 0 1px 0 var(--glass-border, rgba(255, 255, 255, 0.35))',
              }}
            >
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isSuccess
                    ? 'var(--success-soft)'
                    : isWarning
                      ? 'var(--danger-soft)'
                      : 'var(--brand-soft)',
                  color: isSuccess
                    ? 'var(--success)'
                    : isWarning
                      ? 'var(--danger)'
                      : 'var(--brand)',
                }}
              >
                {isSuccess ? (
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                ) : isWarning ? (
                  <AlertTriangle className="w-3 h-3" strokeWidth={2.2} />
                ) : (
                  <Info className="w-3 h-3" strokeWidth={2.2} />
                )}
              </span>
              <span className="leading-snug">{toast.text}</span>
            </div>
          );
        })}
      </div>
    );
  }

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
