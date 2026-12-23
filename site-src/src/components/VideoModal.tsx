import React, { useEffect } from "react";
import { X, Download, Video as VideoIcon } from "lucide-react";

interface VideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  title: string;
  downloadFilename: string;
}

export const VideoModal: React.FC<VideoModalProps> = ({
  isOpen,
  onClose,
  videoUrl,
  title,
  downloadFilename,
}) => {
  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-[#1e2024] w-full max-w-4xl rounded-2xl flex flex-col shadow-2xl overflow-hidden border border-stone-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Toolbar */}
        <div className="bg-[#16181b] text-stone-200 px-5 py-3.5 flex items-center justify-between border-b border-stone-800">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="p-1.5 rounded-lg bg-[#3b82f6] text-white shrink-0">
              <VideoIcon size={16} />
            </span>
            <span id="video-modal-title" className="text-sm sm:text-base font-medium truncate text-white">
              {title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={videoUrl}
              download={downloadFilename}
              className="px-3.5 py-1.5 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-medium transition-colors flex items-center gap-1.5 shadow-sm"
              title="下载视频"
            >
              <Download size={14} />
              <span>下载视频</span>
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-red-500/80 text-stone-300 hover:text-white ml-1 transition-colors"
              title="关闭预览 (Esc)"
              aria-label="关闭预览"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Video Player */}
        <div className="w-full aspect-video bg-black flex items-center justify-center">
          <video
            controls
            autoPlay
            src={videoUrl}
            className="w-full h-full object-contain"
          >
            您的浏览器不支持视频播放。
          </video>
        </div>
      </div>
    </div>
  );
};
