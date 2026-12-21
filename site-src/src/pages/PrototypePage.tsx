import React, { useMemo, useState } from "react";
import { PageBanner } from "../components/PageBanner";
import {
  Download,
  ExternalLink,
  Loader2,
  RotateCw,
  Smartphone,
} from "lucide-react";

const FALLBACK_APP_URL = "https://202.112.195.68:18080/";
const FALLBACK_APK_URL = "https://202.112.195.68:18080/downloads/zhangfan-latest.apk";

function resolveLiveUrls(): {
  appUrl: string;
  apkUrl: string;
  isExternalHost: boolean;
} {
  if (typeof window !== "undefined") {
    const { protocol, pathname } = window.location;
    const isHttp = protocol === "http:" || protocol === "https:";
    const isSameOriginSiteMount =
      isHttp && (pathname === "/site" || pathname.startsWith("/site/"));
    if (isSameOriginSiteMount) {
      return {
        appUrl: "/",
        apkUrl: "/downloads/zhangfan-latest.apk",
        isExternalHost: false,
      };
    }
  }
  return {
    appUrl: FALLBACK_APP_URL,
    apkUrl: FALLBACK_APK_URL,
    isExternalHost: true,
  };
}

export const PrototypePage: React.FC = () => {
  const { appUrl, apkUrl, isExternalHost } = useMemo(() => resolveLiveUrls(), []);
  const [reloadSeed, setReloadSeed] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const iframeSrc = useMemo(() => {
    if (reloadSeed === 0) return appUrl;
    const sep = appUrl.includes("?") ? "&" : "?";
    return `${appUrl}${sep}_r=${reloadSeed}`;
  }, [appUrl, reloadSeed]);

  const handleReload = () => {
    setIsLoading(true);
    setReloadSeed((prev) => prev + 1);
  };

  return (
    <div className="w-full bg-white flex flex-col items-center min-h-[calc(100vh-120px)]">
      <PageBanner title="PROTOTYPE" />

      <main className="w-full max-w-[1100px] mx-auto px-6 sm:px-10 lg:px-14 py-10 sm:py-14 flex flex-col items-center">
        {/* Top info & action bar */}
        <section className="w-full mb-10 p-6 sm:p-7 rounded-2xl bg-gradient-to-r from-[#DDE5D9]/55 via-white to-[#faeedd]/45 border border-[#c9d8c5] shadow-sm">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 bg-[#647B6E] text-white rounded-lg">
                  <Smartphone size={18} />
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-[#27362d]">
                  掌饭小厨 交互原型在线体验
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-stone-600 max-w-2xl leading-relaxed">
                本原型基于 Gemini Antigravity（反重力）协同开发构建，已接入真实前端交互、食材管理、反向菜谱推荐与 AI 烹饪助手服务，可直接在下方真机窗口内点按体验。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleReload}
                className="px-4 py-2.5 bg-white hover:bg-stone-50 border border-stone-300 text-stone-700 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw size={14} />
                <span>刷新应用</span>
              </button>
              <a
                href={appUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 bg-[#647B6E] hover:bg-[#52665b] text-white text-xs sm:text-sm font-medium rounded-lg transition-all shadow-sm flex items-center gap-1.5"
              >
                <span>新窗口全屏打开</span>
                <ExternalLink size={14} />
              </a>
              <a
                href={apkUrl}
                download="zhangfan-latest.apk"
                className="px-4 py-2.5 bg-[#EC834A] hover:bg-[#d9723b] text-white text-xs sm:text-sm font-medium rounded-lg transition-all shadow-sm flex items-center gap-1.5"
              >
                <Download size={14} />
                <span>下载 Android APK</span>
              </a>
            </div>
          </div>
        </section>

        {/* Centered Live Interactive Phone Frame */}
        <section className="w-full flex flex-col items-center">
          <div className="w-full max-w-[420px] rounded-[46px] bg-stone-900 p-3 sm:p-3.5 shadow-[0_24px_70px_rgba(36,53,43,0.18)] border-[4px] border-stone-800 relative">
            {/* Top speaker / notch indicator */}
            <div className="w-24 h-5 bg-stone-900 rounded-b-2xl absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center pointer-events-none">
              <div className="w-11 h-1.5 bg-stone-700 rounded-full" />
            </div>

            {/* Embedded Live Web App Viewport */}
            <div className="relative w-full h-[760px] sm:h-[820px] rounded-[34px] overflow-hidden bg-[#f9f6f0]">
              {isLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#f9f6f0] text-[#54655B]">
                  <Loader2 size={28} className="animate-spin text-[#647B6E]" />
                  <p className="text-xs sm:text-sm font-medium">正在加载掌饭小厨在线体验…</p>
                </div>
              )}
              <iframe
                key={reloadSeed}
                src={iframeSrc}
                title="掌饭小厨在线交互体验"
                onLoad={() => setIsLoading(false)}
                allow="camera; microphone; fullscreen; autoplay; clipboard-write"
                className="w-full h-full border-0 block bg-white"
              />
            </div>
          </div>

          <p className="mt-5 text-xs text-stone-400 text-center">
            提示：当前直接运行掌饭小厨线上应用，支持实时操作、注册登录与 AI 助手对话；如需体验手机端隔空手势也可点击上方下载 Android APK。
          </p>
          {isExternalHost && (
            <p className="mt-2.5 max-w-xl px-4 py-2.5 rounded-xl bg-[#faeedd]/60 border border-[#EC834A]/30 text-xs text-[#6d4628] text-center leading-relaxed">
              跨站访问说明：校园体验服务器采用自签名 HTTPS 证书。若上方手机窗口一直加载中或无法显示，请先点击「新窗口全屏打开」并在浏览器中信任该证书，返回本页点击「刷新应用」即可正常体验。
            </p>
          )}
        </section>
      </main>
    </div>
  );
};
