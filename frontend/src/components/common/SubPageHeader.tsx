import React from 'react';
import { ChevronLeft } from 'lucide-react';

export interface SubPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
  className?: string;
}

/**
 * 掌饭小厨统一二级页顶栏
 * 始终使用单一标准返回箭头（ChevronLeft）+ 柔绿奶油圆形按钮，杜绝双箭头或尺寸不统一。
 */
export const SubPageHeader: React.FC<SubPageHeaderProps> = ({
  title,
  subtitle,
  onBack,
  rightSlot,
  className = '',
}) => {
  return (
    <header
      className={`sticky top-0 z-20 shrink-0 pt-safe px-3.5 pb-2.5 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3] flex items-center justify-between gap-2 ${className}`}
    >
      <button
        type="button"
        onClick={onBack}
        className="w-9 h-9 rounded-full bg-[#E8EFE3]/85 hover:bg-[#DCE7D5] active:scale-95 flex items-center justify-center text-[#42483F] transition-all cursor-pointer shrink-0"
        aria-label="返回上一页"
      >
        <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
      </button>

      <div className="flex-1 min-w-0 text-center px-1">
        <h1 className="text-[16.5px] font-bold text-[#42483F] truncate leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[11px] text-[#8A9185] truncate mt-0.5 leading-snug">
            {subtitle}
          </p>
        )}
      </div>

      <div className="min-w-9 flex items-center justify-end gap-1.5 shrink-0">
        {rightSlot}
      </div>
    </header>
  );
};

export default SubPageHeader;
