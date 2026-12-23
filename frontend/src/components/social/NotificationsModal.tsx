import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ open, onClose }) => {
  const { notifications, unreadNotificationCount, markAllNotificationsRead } = useApp();

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open,
    onClose,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#42483F]/30 backdrop-blur-[2px] px-4 pt-16 animate-zf-fade"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="厨房动态提醒"
        tabIndex={-1}
        className="w-full max-w-[390px] bg-[#FAFAF6] rounded-[24px] border border-[#E8EFE3] shadow-xl overflow-hidden animate-zf-pop outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#E8EFE3] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#5B7350] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-[#42483F] leading-tight">厨房动态提醒</h3>
              <p className="text-[11px] text-[#8A9185] zf-num mt-0.5">
                未读 {unreadNotificationCount} 条 · 共 {notifications.length} 条
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead().catch(() => {})}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#5B7350] bg-[#E8EFE3] hover:bg-[#DCE7D5] px-2.5 py-1 rounded-full cursor-pointer transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>全部已读</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] flex items-center justify-center text-[#42483F] cursor-pointer transition-colors"
              aria-label="关闭通知"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[360px] overflow-y-auto no-scrollbar p-3 space-y-2">
          {notifications.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Bell className="w-7 h-7 mx-auto text-[#8A9185] opacity-35" />
              <div className="text-[12.5px] text-[#8A9185]">暂无新的互动与官方通知</div>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-[16px] p-3 border flex items-start gap-2.5 transition-colors ${
                  n.read
                    ? 'bg-white border-[#E8EFE3]'
                    : 'bg-[#E8EFE3]/55 border-[#91A982]/40'
                }`}
              >
                <span className="relative w-8 h-8 rounded-full bg-white border border-[#E8EFE3] flex items-center justify-center text-[15px] shrink-0">
                  {n.avatar}
                  {!n.read && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#C0622D] ring-2 ring-[#FAFAF6]"
                      aria-label="未读"
                    />
                  )}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[12.5px] text-[#42483F] leading-snug break-words">
                    <span className="font-bold">{n.fromUser}</span> {n.action}{' '}
                    <span className="font-semibold text-[#5B7350]">「{n.targetTitle}」</span>
                  </div>
                  <div className="text-[10.5px] text-[#8A9185] mt-1">{n.time}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationsModal;
