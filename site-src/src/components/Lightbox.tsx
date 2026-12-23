import React, { useEffect, useState } from "react";
import { X, ZoomIn, ZoomOut, RotateCcw, Download } from "lucide-react";

interface LightboxProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  title: string;
  caption?: string;
  downloadFilename?: string;
}

export const Lightbox: React.FC<LightboxProps> = ({
  isOpen,
  onClose,
  imageUrl,
  title,
  caption,
  downloadFilename,
}) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setScale(1);
      const prevOverflow = document.body.style.overflow;
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();
      };
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedDownloadName =
    downloadFilename ||
    (title ? (/\.[a-z0-9]{2,5}$/i.test(title) ? title : `${title}.png`) : "download.png");

  const handleZoomIn = () => setScale((s) => Math.min(s + 0.25, 2.5));
  const handleZoomOut = () => setScale((s) => Math.max(s - 0.25, 0.5));
  const handleReset = () => setScale(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar */}
        <div className="w-full flex items-center justify-between pb-3 text-white">
          <div className="flex flex-col">
            <h3 id="lightbox-title" className="text-base sm:text-lg font-medium tracking-wide">
              {title}
            </h3>
            {caption && <p className="text-xs text-white/70">{caption}</p>}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleZoomIn}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="放大"
              aria-label="放大图片"
            >
              <ZoomIn size={18} />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="缩小"
              aria-label="缩小图片"
            >
              <ZoomOut size={18} />
            </button>
            <button
              onClick={handleReset}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="重置比例"
              aria-label="重置图片比例"
            >
              <RotateCcw size={18} />
            </button>
            <a
              href={imageUrl}
              download={resolvedDownloadName}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors inline-flex"
              title="下载原图"
              aria-label="下载原图"
            >
              <Download size={18} />
            </a>
            <button
              onClick={onClose}
              className="p-2 ml-2 rounded-full bg-white/20 hover:bg-red-500/80 text-white transition-colors"
              title="关闭 (Esc)"
              aria-label="关闭预览"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Image Preview Container */}
        <div className="w-full overflow-auto max-h-[82vh] p-2 sm:p-4 rounded-xl bg-stone-900/60 custom-scrollbar">
          <div
            style={{
              width: `${Math.round(scale * 100)}%`,
              transition: "width 0.15s ease-out",
            }}
            className="mx-auto py-2 min-w-[280px]"
          >
            <img
              src={imageUrl}
              alt={title}
              className="w-full h-auto rounded shadow-2xl select-none block"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
