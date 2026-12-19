import React from 'react';
import { AlertTriangle, Check, Info } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const ToastContainer: React.FC = () => {
  const { toasts } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 48px)' }}
      className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 w-[90%] max-w-[340px]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isWarning = toast.type === 'warning';

        return (
          <div
            key={toast.id}
            className="animate-zf-pop flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full text-[12.5px] font-medium bg-[#FFFFFF]/96 backdrop-blur-md text-[#42483F] shadow-[0_10px_28px_rgba(66,72,63,0.13)]"
            style={{
              border: isWarning
                ? '1px solid rgba(233, 154, 104, 0.45)'
                : '1px solid rgba(145, 169, 130, 0.28)',
            }}
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isSuccess
                  ? '#E8EFE3'
                  : isWarning
                    ? '#FDF1E8'
                    : '#EFF4EC',
                color: isSuccess
                  ? '#6E8760'
                  : isWarning
                    ? '#D88246'
                    : '#6E8760',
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
};
