import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  Download,
  ExternalLink,
  FileText,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Loader2,
  AlertCircle,
  BookOpen,
  ScrollText,
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

// Configure PDF.js worker
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", window.location.href).href;
}

interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  title: string;
  downloadFilename: string;
}

// Subcomponent to render a single PDF page to a canvas
interface PageItemProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  fitWidth: boolean;
  containerWidth: number;
  onVisible?: (pageNumber: number) => void;
}

const PdfPageCanvas: React.FC<PageItemProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  fitWidth,
  containerWidth,
  onVisible,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const [pageLoading, setPageLoading] = useState(true);

  // IntersectionObserver to detect which page is visible during continuous scroll
  useEffect(() => {
    if (!onVisible || !containerRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.4) {
            onVisible(pageNumber);
          }
        });
      },
      { threshold: [0.1, 0.4, 0.8] }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [onVisible, pageNumber]);

  useEffect(() => {
    let isCancelled = false;

    const renderPage = async () => {
      if (!canvasRef.current || !pdfDoc) return;
      setPageLoading(true);

      // Cancel previous render task if still running
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }

      try {
        const page: PDFPageProxy = await pdfDoc.getPage(pageNumber);
        if (isCancelled || !canvasRef.current) return;

        // Determine actual rendering scale
        let effectiveScale = scale;
        const unscaledViewport = page.getViewport({ scale: 1 });

        if (fitWidth && containerWidth > 0) {
          // Fit page to available width with padding
          const targetWidth = Math.max(containerWidth - 64, 300);
          effectiveScale = targetWidth / unscaledViewport.width;
        }

        // Use pixel ratio for retina/high-DPI crisp text rendering
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: effectiveScale * dpr });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const renderContext = {
          canvas: canvas,
          canvasContext: ctx,
          viewport: viewport,
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        if (!isCancelled) {
          setPageLoading(false);
        }
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException" && !isCancelled) {
          console.error(`Error rendering PDF page ${pageNumber}:`, err);
          setPageLoading(false);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, fitWidth, containerWidth]);

  return (
    <div
      ref={containerRef}
      className="flex flex-col items-center my-3 relative select-none"
    >
      <div className="relative shadow-2xl rounded-sm overflow-hidden bg-white border border-stone-600/40">
        <canvas ref={canvasRef} className="block" />
        {pageLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-900/20 backdrop-blur-[1px]">
            <Loader2 className="animate-spin text-[#647B6E]" size={28} />
          </div>
        )}
      </div>
      <div className="mt-2 text-stone-400 text-xs font-mono select-none">
        第 {pageNumber} 页
      </div>
    </div>
  );
};

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  isOpen,
  onClose,
  pdfUrl,
  title,
  downloadFilename,
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");
  const [scale, setScale] = useState<number>(1.1);
  const [fitWidth, setFitWidth] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"single" | "continuous">("single");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [containerWidth, setContainerWidth] = useState<number>(800);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Measure container dimensions for responsive zoom and fitWidth
  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateWidth();
    const resizeObserver = new ResizeObserver(updateWidth);
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, [isOpen]);

  // Load PDF Document when opened or when URL changes
  useEffect(() => {
    if (!isOpen || !pdfUrl) {
      setPdfDoc(null);
      return;
    }

    let isCancelled = false;
    let loadingTask: any = null;

    setLoading(true);
    setErrorMessage(null);
    setCurrentPage(1);
    setPageInput("1");

    const loadPdf = async () => {
      try {
        loadingTask = pdfjsLib.getDocument({
          url: new URL(pdfUrl, window.location.href).href,
          cMapUrl: new URL("cmaps/", window.location.href).href,
          cMapPacked: true,
          standardFontDataUrl: new URL("standard_fonts/", window.location.href).href,
        });

        const doc = await loadingTask.promise;
        if (!isCancelled) {
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setLoading(false);
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.error("PDF loading error:", err);
          setErrorMessage("PDF 文档加载失败，请检查网络或点击右上方「新窗口打开」。");
          setLoading(false);
        }
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
      if (loadingTask) {
        try {
          loadingTask.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen, pdfUrl]);

  // Update input text when currentPage changes
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Navigation handlers
  const scrollToContinuousPage = useCallback((targetPage: number) => {
    const el = pageRefs.current[targetPage];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handlePrevPage = useCallback(() => {
    setCurrentPage((prev) => {
      const next = Math.max(prev - 1, 1);
      if (viewMode === "continuous") {
        scrollToContinuousPage(next);
      }
      return next;
    });
  }, [viewMode, scrollToContinuousPage]);

  const handleNextPage = useCallback(() => {
    setCurrentPage((prev) => {
      const next = Math.min(prev + 1, numPages);
      if (viewMode === "continuous") {
        scrollToContinuousPage(next);
      }
      return next;
    });
  }, [numPages, viewMode, scrollToContinuousPage]);

  const handlePageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPageInput(e.target.value);
  };

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pageNum = parseInt(pageInput, 10);
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= numPages) {
      setCurrentPage(pageNum);
      if (viewMode === "continuous") {
        scrollToContinuousPage(pageNum);
      }
    } else {
      setPageInput(String(currentPage));
    }
  };

  // Zoom handlers
  const handleZoomIn = () => {
    setFitWidth(false);
    setScale((prev) => Math.min(Number((prev + 0.15).toFixed(2)), 2.5));
  };

  const handleZoomOut = () => {
    setFitWidth(false);
    setScale((prev) => Math.max(Number((prev - 0.15).toFixed(2)), 0.5));
  };

  const handleResetZoom = () => {
    setFitWidth(false);
    setScale(1.0);
  };

  const handleToggleFitWidth = () => {
    setFitWidth((prev) => !prev);
  };

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid intercepting if focus is in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        handlePrevPage();
      } else if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        handleNextPage();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        handleResetZoom();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, handlePrevPage, handleNextPage]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-[#24272c] w-full max-w-6xl h-[94vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden border border-stone-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* PDF Viewer Header Toolbar */}
        <div className="bg-[#1b1e22] text-stone-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 shrink-0">
          {/* Left: Stage Title */}
          <div className="flex items-center gap-2.5 min-w-0 max-w-[280px] sm:max-w-xs md:max-w-md">
            <span className="p-1.5 rounded-lg bg-[#647B6E] text-white shrink-0">
              <FileText size={16} />
            </span>
            <span
              id="pdf-modal-title"
              className="text-xs sm:text-sm font-medium truncate text-white"
              title={title}
            >
              {title}
            </span>
          </div>

          {/* Center: Pagination & Zoom Controls */}
          {numPages > 0 && (
            <div className="flex items-center gap-1 sm:gap-2 text-stone-300 text-xs">
              {/* Pagination Controls */}
              <div className="flex items-center bg-stone-800/90 rounded-lg p-0.5 border border-stone-700/60">
                <button
                  onClick={handlePrevPage}
                  disabled={currentPage <= 1}
                  className="p-1 rounded hover:bg-stone-700 disabled:opacity-30 disabled:hover:bg-transparent text-stone-200 transition-colors"
                  title="上一页 (←)"
                  aria-label="上一页"
                >
                  <ChevronLeft size={16} />
                </button>

                <form onSubmit={handlePageInputSubmit} className="flex items-center px-1.5">
                  <span className="text-stone-400 mr-1 hidden sm:inline">第</span>
                  <input
                    type="text"
                    value={pageInput}
                    onChange={handlePageInputChange}
                    onBlur={handlePageInputSubmit}
                    className="w-8 text-center bg-stone-900 border border-stone-600 rounded px-0.5 py-0.5 text-xs text-white font-mono focus:outline-none focus:border-[#647B6E]"
                    aria-label="当前页码"
                  />
                  <span className="text-stone-400 ml-1">/ {numPages} 页</span>
                </form>

                <button
                  onClick={handleNextPage}
                  disabled={currentPage >= numPages}
                  className="p-1 rounded hover:bg-stone-700 disabled:opacity-30 disabled:hover:bg-transparent text-stone-200 transition-colors"
                  title="下一页 (→)"
                  aria-label="下一页"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center bg-stone-800/90 rounded-lg p-0.5 border border-stone-700/60">
                <button
                  onClick={handleZoomOut}
                  className="p-1 rounded hover:bg-stone-700 text-stone-200 transition-colors"
                  title="缩小 (-)"
                  aria-label="缩小"
                >
                  <ZoomOut size={15} />
                </button>

                <button
                  onClick={handleResetZoom}
                  className="px-1.5 py-0.5 text-[11px] font-mono text-stone-300 hover:text-white hover:bg-stone-700 rounded transition-colors"
                  title="重置缩放 (0)"
                >
                  {fitWidth ? "适宽" : `${Math.round(scale * 100)}%`}
                </button>

                <button
                  onClick={handleZoomIn}
                  className="p-1 rounded hover:bg-stone-700 text-stone-200 transition-colors"
                  title="放大 (+)"
                  aria-label="放大"
                >
                  <ZoomIn size={15} />
                </button>

                <button
                  onClick={handleToggleFitWidth}
                  className={`p-1 rounded transition-colors ${
                    fitWidth
                      ? "bg-[#647B6E] text-white"
                      : "hover:bg-stone-700 text-stone-300"
                  }`}
                  title="适应宽度"
                  aria-label="适应宽度"
                >
                  <Maximize2 size={13} />
                </button>
              </div>

              {/* View Mode Toggle (Single vs Continuous) */}
              <div className="hidden md:flex items-center bg-stone-800/90 rounded-lg p-0.5 border border-stone-700/60">
                <button
                  onClick={() => setViewMode("single")}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
                    viewMode === "single"
                      ? "bg-[#647B6E] text-white"
                      : "text-stone-300 hover:bg-stone-700"
                  }`}
                  title="单页翻页模式"
                >
                  <BookOpen size={12} />
                  <span>单页</span>
                </button>
                <button
                  onClick={() => setViewMode("continuous")}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
                    viewMode === "continuous"
                      ? "bg-[#647B6E] text-white"
                      : "text-stone-300 hover:bg-stone-700"
                  }`}
                  title="全页连续滚动模式"
                >
                  <ScrollText size={12} />
                  <span>连续</span>
                </button>
              </div>
            </div>
          )}

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Open in new tab */}
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-medium transition-colors flex items-center gap-1.5 border border-stone-700"
              title="新窗口打开"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">新窗口打开</span>
            </a>

            {/* Direct Download button */}
            <a
              href={pdfUrl}
              download={downloadFilename}
              className="px-2.5 sm:px-3 py-1 rounded-lg bg-[#647B6E] hover:bg-[#52665b] text-white text-xs font-medium transition-colors flex items-center gap-1.5 shadow-sm"
              title="下载 PDF 文件"
            >
              <Download size={13} />
              <span>下载 PDF</span>
            </a>

            {/* Close button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-red-500/80 text-stone-300 hover:text-white ml-0.5 sm:ml-1 transition-colors"
              title="关闭预览 (Esc)"
              aria-label="关闭预览"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* PDF Viewer Body */}
        <div
          ref={containerRef}
          className="flex-1 w-full h-full bg-[#2a2d32] relative overflow-auto custom-scrollbar"
        >
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-stone-300">
              <Loader2 className="animate-spin text-[#647B6E]" size={36} />
              <p className="text-sm">正在加载 PDF 文档...</p>
            </div>
          )}

          {errorMessage && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <AlertCircle className="text-amber-400 mb-3" size={40} />
              <p className="text-stone-200 text-sm max-w-md mb-4">{errorMessage}</p>
              <div className="flex items-center gap-3">
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-[#647B6E] hover:bg-[#52665b] text-white text-xs rounded-lg font-medium transition-colors flex items-center gap-1.5"
                >
                  <ExternalLink size={14} />
                  在新窗口打开查看
                </a>
                <a
                  href={pdfUrl}
                  download={downloadFilename}
                  className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs rounded-lg font-medium transition-colors flex items-center gap-1.5 border border-stone-700"
                >
                  <Download size={14} />
                  直接下载
                </a>
              </div>
            </div>
          )}

          {!loading && !errorMessage && pdfDoc && numPages > 0 && (
            <div className="min-h-full w-full flex flex-col items-center justify-start p-4 sm:p-6">
              {viewMode === "single" ? (
                // Single Page Mode
                <div className="flex flex-col items-center">
                  <PdfPageCanvas
                    key={`page-${currentPage}`}
                    pdfDoc={pdfDoc}
                    pageNumber={currentPage}
                    scale={scale}
                    fitWidth={fitWidth}
                    containerWidth={containerWidth}
                  />

                  {/* Bottom quick page navigation indicator */}
                  <div className="flex items-center gap-3 mt-4 text-stone-400 text-xs">
                    <button
                      onClick={handlePrevPage}
                      disabled={currentPage <= 1}
                      className="px-3 py-1 rounded bg-stone-800/80 hover:bg-stone-700 disabled:opacity-30 disabled:hover:bg-stone-800/80 text-stone-200 transition-colors"
                    >
                      上一页
                    </button>
                    <span>
                      {currentPage} / {numPages}
                    </span>
                    <button
                      onClick={handleNextPage}
                      disabled={currentPage >= numPages}
                      className="px-3 py-1 rounded bg-stone-800/80 hover:bg-stone-700 disabled:opacity-30 disabled:hover:bg-stone-800/80 text-stone-200 transition-colors"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              ) : (
                // Continuous Scroll Mode
                <div className="flex flex-col items-center w-full">
                  {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
                    <div
                      key={`page-${pageNum}`}
                      ref={(el) => {
                        pageRefs.current[pageNum] = el;
                      }}
                      className="w-full flex justify-center scroll-mt-4"
                    >
                      <PdfPageCanvas
                        pdfDoc={pdfDoc}
                        pageNumber={pageNum}
                        scale={scale}
                        fitWidth={fitWidth}
                        containerWidth={containerWidth}
                        onVisible={(p) => setCurrentPage(p)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
