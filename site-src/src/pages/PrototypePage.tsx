import React, { useMemo, useState } from "react";
import { PageBanner } from "../components/PageBanner";
import {
  Download,
  ExternalLink,
  Loader2,
  MonitorPlay,
  RotateCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

const FALLBACK_APP_URL = "https://202.112.195.68:18080/";
const FALLBACK_APK_URL = "https://202.112.195.68:18080/downloads/zhangfan-latest.apk";

const PREVIEW_MODULES = [
  {
    title: "食材库与保质期",
    desc: "临期优先提醒，告别食材浪费",
    icon: "./images/feature_card_1.png",
  },
  {
    title: "情绪反向推菜",
    desc: "按当下心情与现有食材推荐菜谱",
    icon: "./images/feature_card_2.png",
  },
  {
    title: "隔空手势跟学",
    desc: "双手沾油也能挥手控播教学视频",
    icon: "./images/feature_card_3.png",
  },
  {
    title: "AI 陪伴小厨",
    desc: "手把手解答火候与调味份量难题",
    icon: "./images/feature_card_4.png",
  },
];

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
  // 同源 /site/ 直接加载实时 iframe；GitHub Pages 等跨站访问默认展示安全预览卡，点击后才按需内嵌
  const [embedActive, setEmbedActive] = useState(!isExternalHost);
  const [reloadSeed, setReloadSeed] = useState(0);
  const [isLoading, setIsLoading] = useState(!isExternalHost);

  const iframeSrc = useMemo(() => {
    if (reloadSeed === 0) return appUrl;
    const sep = appUrl.includes("?") ? "&" : "?";
    return `${appUrl}${sep}_r=${reloadSeed}`;
  }, [appUrl, reloadSeed]);

  const handleReload = () => {
    setIsLoading(true);
    setReloadSeed((prev) => prev + 1);
  };

  const handleEnableEmbed = () => {
    setIsLoading(true);
    setEmbedActive(true);
  };

  const handleBackToPreview = () => {
    setEmbedActive(false);
    setIsLoading(false);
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
                本原型已接入完整前后端交互、食材管理、反向菜谱推荐、隔空手势教学与 AI 烹饪助手服务，支持在线点按体验或下载 Android 客户端安装试用。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {embedActive && (
                <button
                  type="button"
                  onClick={handleReload}
                  className="px-4 py-2.5 bg-white hover:bg-stone-50 border border-stone-300 text-stone-700 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCw size={14} />
                  <span>刷新应用</span>
                </button>
              )}
              {isExternalHost && embedActive && (
                <button
                  type="button"
                  onClick={handleBackToPreview}
                  className="px-3.5 py-2.5 bg-white hover:bg-stone-50 border border-stone-300 text-stone-600 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                  返回预览
                </button>
              )}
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
                target={isExternalHost ? "_blank" : undefined}
                rel={isExternalHost ? "noreferrer" : undefined}
                className="px-4 py-2.5 bg-[#EC834A] hover:bg-[#d9723b] text-white text-xs sm:text-sm font-medium rounded-lg transition-all shadow-sm flex items-center gap-1.5"
              >
                <Download size={14} />
                <span>下载 Android APK</span>
              </a>
            </div>
          </div>
        </section>

        {/* Centered Interactive Phone Frame */}
        <section className="w-full flex flex-col items-center">
          <div className="w-full max-w-[420px] rounded-[46px] bg-stone-900 p-3 sm:p-3.5 shadow-[0_24px_70px_rgba(36,53,43,0.18)] border-[4px] border-stone-800 relative">
            {/* Top speaker / notch indicator */}
            <div className="w-24 h-5 bg-stone-900 rounded-b-2xl absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center pointer-events-none">
              <div className="w-11 h-1.5 bg-stone-700 rounded-full" />
            </div>

            {/* Viewport */}
            <div className="relative w-full h-[760px] sm:h-[820px] rounded-[34px] overflow-hidden bg-[#FAFAF6]">
              {embedActive ? (
                <>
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
                </>
              ) : (
                <div className="w-full h-full flex flex-col justify-between bg-[#FAFAF6] px-5 pt-11 pb-6 overflow-y-auto">
                  {/* Brand header */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <img
                          src="./images/logo.png"
                          alt="掌饭小厨"
                          className="w-10 h-10 rounded-xl object-contain bg-[#E8EFE3] p-1 border border-[#91A982]/30"
                        />
                        <div>
                          <div className="text-base font-bold text-[#27362d] leading-tight">
                            掌饭小厨
                          </div>
                          <div className="text-[11px] text-[#647B6E]">
                            情绪陪伴型智能厨房应用
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#4E6E58] text-[11px] font-semibold">
                        <ShieldCheck size={12} />
                        实时服务在线
                      </span>
                    </div>

                    {/* Visual preview banner */}
                    <div className="rounded-2xl bg-gradient-to-br from-[#DEE6D6] via-[#EDF2E8] to-[#F9EFE4] border border-[#CEDAC7] p-4 flex items-center justify-between gap-3 overflow-hidden">
                      <div className="space-y-1.5 z-10">
                        <div className="text-sm font-bold text-[#27362d]">
                          今天想吃点什么？
                        </div>
                        <p className="text-[11.5px] text-[#4F6156] leading-relaxed">
                          按冰箱现有食材与当下心情智能推荐菜谱，全流程零焦虑下厨陪伴。
                        </p>
                      </div>
                      <img
                        src="./images/hero_kitchen_mascot.png"
                        alt="掌饭小厨形象预览"
                        className="w-24 h-24 object-contain shrink-0 select-none"
                      />
                    </div>

                    {/* 4 core modules grid */}
                    <div className="grid grid-cols-2 gap-2.5">
                      {PREVIEW_MODULES.map((mod) => (
                        <div
                          key={mod.title}
                          className="rounded-2xl bg-white border border-[#E4ECE0] p-3 flex flex-col gap-2 shadow-[0_2px_8px_rgba(66,72,63,0.04)]"
                        >
                          <img
                            src={mod.icon}
                            alt={mod.title}
                            className="w-10 h-10 object-contain select-none"
                          />
                          <div>
                            <div className="text-xs font-bold text-[#27362d]">{mod.title}</div>
                            <div className="text-[11px] text-[#6C7A70] leading-snug mt-0.5">
                              {mod.desc}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action CTAs inside phone preview */}
                  <div className="pt-4 space-y-2.5">
                    <a
                      href={appUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 px-4 rounded-xl bg-[#647B6E] hover:bg-[#52665b] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <span>新窗口进入实时体验</span>
                      <ExternalLink size={15} />
                    </a>

                    <a
                      href={apkUrl}
                      download="zhangfan-latest.apk"
                      target={isExternalHost ? "_blank" : undefined}
                      rel={isExternalHost ? "noreferrer" : undefined}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#FFF6EE] hover:bg-[#FDECD9] border border-[#EC834A]/35 text-[#B8561F] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Download size={14} />
                      <span>下载 Android 客户端（支持原生手势与语音）</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleEnableEmbed}
                      className="w-full py-2 text-[11.5px] text-[#647B6E] hover:text-[#27362d] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MonitorPlay size={13} />
                      <span>已信任校园服证书？改在当前手机框内直接加载</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <p className="mt-5 text-xs text-stone-400 text-center">
            {embedActive
              ? "提示：当前直接运行掌饭小厨线上应用，支持实时操作、注册登录与 AI 助手对话；如需体验手机端隔空手势也可点击上方下载 Android APK。"
              : "提示：为保持展示站 HTTPS 安全锁状态，跨站浏览默认展示预览界面；点击「新窗口进入实时体验」即可直达学院服务器实时操作。"}
          </p>
          {isExternalHost && embedActive && (
            <p className="mt-2.5 max-w-xl px-4 py-2.5 rounded-xl bg-[#faeedd]/60 border border-[#EC834A]/30 text-xs text-[#6d4628] text-center leading-relaxed">
              跨站访问说明：校园体验服务器采用自签名 HTTPS 证书。若上方手机窗口一直加载中或无法显示，请先点击「新窗口全屏打开」并在浏览器中信任该证书，返回本页点击「刷新应用」即可正常体验。
            </p>
          )}
        </section>
      </main>
    </div>
  );
};
