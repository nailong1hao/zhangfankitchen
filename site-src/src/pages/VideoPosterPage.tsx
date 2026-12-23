import React, { useState, useRef } from "react";
import { PageBanner } from "../components/PageBanner";
import { Lightbox } from "../components/Lightbox";
import { ZoomIn, Download, Video, Image as ImageIcon } from "lucide-react";

export const VideoPosterPage: React.FC = () => {
  const [videoSrc] = useState("./videos/04-lo-fi-prototyping.mp4");
  const [posterSrc] = useState("./posters/zhangfan-poster.png");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <div className="w-full bg-white flex flex-col items-center min-h-[calc(100vh-120px)]">
      {/* Banner strictly matching Image 4 */}
      <PageBanner title="VIDEO AND POSTER" />

      <main className="w-full max-w-[1440px] mx-auto px-6 sm:px-12 md:px-16 lg:px-24 py-12 sm:py-16 md:py-20 space-y-16 sm:space-y-24">
        {/* Section 1: Concept Video Player Area */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-[#647B6E] text-white rounded-lg">
                <Video size={18} />
              </span>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#222222]">
                  概念视频
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={videoSrc}
                download="掌饭小厨_概念视频.mp4"
                className="px-3.5 py-1.5 bg-[#647B6E] hover:bg-[#52665b] text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Download size={14} />
                <span>下载概念视频</span>
              </a>
            </div>
          </div>

          {/* Real Functional Video Player Frame */}
          <div className="relative w-full aspect-video max-w-4xl mx-auto rounded-2xl overflow-hidden bg-stone-900 shadow-2xl border border-stone-800">
            <video
              ref={videoRef}
              src={videoSrc}
              controls
              preload="metadata"
              className="w-full h-full object-contain"
            />
          </div>
        </section>

        {/* Section 2: Official Poster Showcase Area */}
        <section className="space-y-6 pt-6 border-t border-stone-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-[#EC834A] text-white rounded-lg">
                <ImageIcon size={18} />
              </span>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#222222]">
                  官方设计海报展示
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
                  掌饭小厨人机交互课程汇报长幅信息图解海报，点击可全屏高清放大查看
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setLightboxOpen(true)}
                className="px-4 py-2 bg-[#647B6E] hover:bg-[#52665b] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <ZoomIn size={15} />
                <span>全屏放大海报</span>
              </button>
              <a
                href={posterSrc}
                download="掌饭小厨_长幅展示海报.png"
                className="px-4 py-2 bg-white hover:bg-stone-50 text-[#3d4d44] border border-stone-300 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Download size={15} />
                <span>下载原图</span>
              </a>
            </div>
          </div>

          {/* Poster Showcase Container - Auto Height 1:13 Full Length View */}
          <div className="max-w-3xl mx-auto flex flex-col items-center w-full">
            <div
              onClick={() => setLightboxOpen(true)}
              className="relative cursor-pointer group rounded-2xl border border-stone-200 shadow-xl hover:shadow-2xl transition-all duration-300 bg-stone-50 p-2 sm:p-4 w-full"
            >
              <img
                src={posterSrc}
                alt="掌饭小厨人机交互课程设计长幅展示海报"
                className="w-full h-auto rounded-xl select-none block transition-transform duration-300"
              />

              {/* Hover overlay hint */}
              <div className="absolute top-4 right-4 sm:top-6 sm:right-6 opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-xs sm:text-sm font-medium px-3.5 py-2 rounded-xl backdrop-blur-sm flex items-center gap-2 shadow-lg pointer-events-none">
                <ZoomIn size={16} />
                <span>点击全屏放大海报</span>
              </div>
            </div>

            <p className="text-xs text-stone-400 mt-4 text-center">
              海报规格: 1:13 长幅信息展板比例 · 视觉风格与掌饭小厨温馨自然美学保持统一
            </p>
          </div>
        </section>
      </main>

      {/* Lightbox Modal for Poster Zooming */}
      <Lightbox
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        imageUrl={posterSrc}
        title="掌饭小厨 - 人机交互课程长幅展示海报"
        caption="1:13 完整比例展示，包含产品定位、四大核心功能体系、设计推演与高保真界面展示"
        downloadFilename="掌饭小厨_长幅展示海报.png"
      />
    </div>
  );
};
