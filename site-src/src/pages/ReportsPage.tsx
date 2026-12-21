import React, { useState } from "react";
import { PageBanner } from "../components/PageBanner";
import { PdfViewerModal } from "../components/PdfViewerModal";
import { VideoModal } from "../components/VideoModal";
import { SEVEN_STAGE_REPORTS, StageReportItem, StageFile } from "../data/reportsData";
import { FileText, Presentation, Play, Table, Check } from "lucide-react";

export const ReportsPage: React.FC = () => {
  // Modal states for interactive preview
  const [activePdf, setActivePdf] = useState<{
    url: string;
    title: string;
    downloadFilename: string;
  } | null>(null);

  const [activeVideo, setActiveVideo] = useState<{
    url: string;
    title: string;
    downloadFilename: string;
  } | null>(null);

  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  // Trigger file download with clean filename
  const triggerDownload = (url: string, filename: string, label: string) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setDownloadToast(`已开始下载 ${label}: ${filename}`);
    setTimeout(() => {
      setDownloadToast(null);
    }, 3000);
  };

  const handleFileClick = (file: StageFile, stage: StageReportItem) => {
    const fullTitle = `阶段 ${stage.stageNumber}: ${stage.zhTitle} (${stage.enTitle})`;

    if (file.type === "pdf") {
      // Open PDF viewer modal for real document preview
      setActivePdf({
        url: file.url,
        title: fullTitle,
        downloadFilename: file.downloadFilename,
      });
    } else if (file.type === "video") {
      // Open video player modal for real video playback
      setActiveVideo({
        url: file.url,
        title: fullTitle,
        downloadFilename: file.downloadFilename,
      });
    } else {
      // PPT or XLSX direct download
      triggerDownload(file.url, file.downloadFilename, file.label);
    }
  };

  return (
    <div className="w-full bg-white flex flex-col items-center min-h-[calc(100vh-120px)]">
      {/* 1. 页面主标题「阶段报告」 */}
      <PageBanner title="阶段报告" />

      {/* 2. 七个独立阶段报告方框的极简网格布局 */}
      <main className="w-full max-w-[1440px] mx-auto px-6 sm:px-12 md:px-16 lg:px-20 py-12 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 sm:gap-7 lg:gap-8">
          {SEVEN_STAGE_REPORTS.map((stage) => (
            <div
              key={stage.id}
              className="bg-white border border-[#dce5db] rounded-2xl p-6 sm:p-7 flex flex-col justify-between min-h-[220px] shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:shadow-[0_12px_28px_rgba(100,123,110,0.12)] hover:border-[#647B6E]/40 hover:-translate-y-1 transition-all duration-200"
            >
              {/* 卡片上半部：阶段序号与中英文名称 */}
              <div>
                {/* 3. 阶段序号小型视觉标识 */}
                <div className="flex items-center">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#DEE4D6]/60 text-[#4c5f53] tracking-wider uppercase font-sans">
                    阶段 {stage.stageNumber}
                  </span>
                </div>

                {/* 4. 中文主要名称与英文辅助名称 */}
                <h2 className="text-xl sm:text-[22px] font-bold text-[#24352b] tracking-tight mt-3.5 mb-1">
                  {stage.zhTitle}
                </h2>
                <p className="text-xs sm:text-[13px] text-[#73887b] font-normal tracking-wide">
                  {stage.enTitle}
                </p>
              </div>

              {/* 卡片下半部：对应的真实文件交互按钮 (5. 对应 PDF、PPT、Video 或 XLSX 按钮) */}
              <div className="pt-6 border-t border-[#edf2ec] mt-6 flex flex-wrap items-center gap-2.5">
                {stage.files.map((file) => {
                  if (file.type === "pdf") {
                    return (
                      <button
                        key={file.type}
                        onClick={() => handleFileClick(file, stage)}
                        className="bg-[#647B6E] hover:bg-[#52665b] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#647B6E]/40"
                        title={`在线预览 ${stage.zhTitle} PDF`}
                      >
                        <FileText size={14} />
                        <span>PDF 预览</span>
                      </button>
                    );
                  }

                  if (file.type === "ppt") {
                    return (
                      <button
                        key={file.type}
                        onClick={() => handleFileClick(file, stage)}
                        className="bg-[#EC834A] hover:bg-[#d86f37] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#EC834A]/40"
                        title={`下载 ${stage.zhTitle} PPT`}
                      >
                        <Presentation size={14} />
                        <span>PPT 下载</span>
                      </button>
                    );
                  }

                  if (file.type === "video") {
                    return (
                      <button
                        key={file.type}
                        onClick={() => handleFileClick(file, stage)}
                        className="bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-400"
                        title={`播放 ${stage.zhTitle} 演示视频`}
                      >
                        <Play size={14} />
                        <span>视频演示</span>
                      </button>
                    );
                  }

                  if (file.type === "xlsx") {
                    return (
                      <button
                        key={file.type}
                        onClick={() => handleFileClick(file, stage)}
                        className="bg-[#107c41] hover:bg-[#0c6334] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        title={`下载 ${stage.zhTitle} XLSX 评估表格`}
                      >
                        <Table size={14} />
                        <span>XLSX 下载</span>
                      </button>
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* PDF 真实文档在线预览弹窗 */}
      {activePdf && (
        <PdfViewerModal
          isOpen={!!activePdf}
          onClose={() => setActivePdf(null)}
          pdfUrl={activePdf.url}
          title={activePdf.title}
          downloadFilename={activePdf.downloadFilename}
        />
      )}

      {/* Video 原型演示视频播放弹窗 */}
      {activeVideo && (
        <VideoModal
          isOpen={!!activeVideo}
          onClose={() => setActiveVideo(null)}
          videoUrl={activeVideo.url}
          title={activeVideo.title}
          downloadFilename={activeVideo.downloadFilename}
        />
      )}

      {/* 下载状态轻提示 Toast */}
      {downloadToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#24352b] text-white px-4 py-3 rounded-xl shadow-lg border border-[#3c5545] flex items-center gap-2.5 text-xs sm:text-sm animate-in slide-in-from-bottom-3 duration-200">
          <Check size={16} className="text-[#EC834A]" />
          <span>{downloadToast}</span>
        </div>
      )}
    </div>
  );
};
