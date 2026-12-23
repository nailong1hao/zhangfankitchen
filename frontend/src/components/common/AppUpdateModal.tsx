import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { buildApiUrl } from '../../api/client';
import {
  checkForAndroidApkUpdate,
  formatFileSize,
  getNativeUpdaterPlugin,
  isAndroidNativeShell,
  OPEN_APK_UPDATE_MODAL_EVENT,
  type AndroidReleaseInfo,
  type DownloadProgressEvent,
  type NativeAppInfo,
} from '../../services/appUpdater';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

const DISMISSED_VERSION_KEY = 'zhangfan_apk_update_dismissed_code';

type UpdatePhase =
  | 'ready'
  | 'downloading'
  | 'installing'
  | 'permission_required'
  | 'error';

export const AppUpdateModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [localInfo, setLocalInfo] = useState<NativeAppInfo | null>(null);
  const [remoteInfo, setRemoteInfo] = useState<AndroidReleaseInfo | null>(null);
  const [phase, setPhase] = useState<UpdatePhase>('ready');
  const [progress, setProgress] = useState<DownloadProgressEvent>({
    percent: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const listenerHandleRef = useRef<{ remove: () => Promise<void> } | null>(null);
  const mountedRef = useRef(true);

  const cleanupListener = useCallback(async () => {
    const handle = listenerHandleRef.current;
    listenerHandleRef.current = null;
    if (handle) {
      try {
        await handle.remove();
      } catch {
        // 忽略移除监听异常
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void cleanupListener();
    };
  }, [cleanupListener]);

  // Android Capacitor 壳启动时静默检测 APK 新版本
  useEffect(() => {
    if (!isAndroidNativeShell()) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkForAndroidApkUpdate()
        .then((res) => {
          if (cancelled || !mountedRef.current || !res.hasUpdate) return;
          if (!res.remoteInfo.forceUpdate) {
            try {
              const dismissed = Number(
                window.sessionStorage.getItem(DISMISSED_VERSION_KEY) || 0
              );
              if (dismissed === res.remoteInfo.versionCode) return;
            } catch {
              // ignore storage error
            }
          }
          setLocalInfo(res.localInfo);
          setRemoteInfo(res.remoteInfo);
          setPhase('ready');
          setErrorMsg(null);
          setOpen(true);
        })
        .catch(() => {
          // 启动静默检测失败不打扰用户
        });
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // 支持从设置页按需呼起同一更新弹窗
  useEffect(() => {
    const onManualOpen = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          localInfo?: NativeAppInfo | null;
          remoteInfo?: AndroidReleaseInfo | null;
        }>
      ).detail;
      if (detail?.remoteInfo) {
        setLocalInfo(detail.localInfo ?? null);
        setRemoteInfo(detail.remoteInfo);
        setPhase('ready');
        setErrorMsg(null);
        setProgress({ percent: 0, bytesDownloaded: 0, totalBytes: 0 });
        setOpen(true);
      }
    };
    window.addEventListener(OPEN_APK_UPDATE_MODAL_EVENT, onManualOpen);
    return () => {
      window.removeEventListener(OPEN_APK_UPDATE_MODAL_EVENT, onManualOpen);
    };
  }, []);

  const canDismiss = Boolean(
    !remoteInfo?.forceUpdate && phase !== 'downloading'
  );

  const handleDismiss = useCallback(() => {
    if (!canDismiss) return;
    if (remoteInfo?.versionCode) {
      try {
        window.sessionStorage.setItem(
          DISMISSED_VERSION_KEY,
          String(remoteInfo.versionCode)
        );
      } catch {
        // ignore
      }
    }
    void cleanupListener();
    setOpen(false);
  }, [canDismiss, cleanupListener, remoteInfo?.versionCode]);

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open,
    onClose: handleDismiss,
    disableEscapeClose: !canDismiss,
  });

  const handleStartDownload = async () => {
    if (!remoteInfo) return;
    const plugin = getNativeUpdaterPlugin();
    if (!plugin) {
      const targetUrl = /^https?:\/\//i.test(remoteInfo.downloadUrl)
        ? remoteInfo.downloadUrl
        : buildApiUrl(remoteInfo.downloadUrl);
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setPhase('downloading');
    setErrorMsg(null);
    setProgress({
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: remoteInfo.sizeBytes,
    });

    await cleanupListener();

    try {
      if (typeof plugin.addListener === 'function') {
        listenerHandleRef.current = await plugin.addListener(
          'downloadProgress',
          (ev) => {
            if (!mountedRef.current) return;
            setProgress({
              percent: Math.max(0, Math.min(100, Math.round(ev.percent || 0))),
              bytesDownloaded: Number(ev.bytesDownloaded) || 0,
              totalBytes: Number(ev.totalBytes) || remoteInfo.sizeBytes,
            });
          }
        );
      }

      const result = await plugin.downloadAndInstall({
        url: remoteInfo.downloadUrl,
        sha256: remoteInfo.sha256 || undefined,
        versionName: remoteInfo.versionName || undefined,
      });

      if (!mountedRef.current) return;

      if (result?.status === 'permission_required') {
        setPhase('permission_required');
      } else {
        setProgress((prev) => ({ ...prev, percent: 100 }));
        setPhase('installing');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setPhase('error');
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : '安装包下载或校验失败，请检查网络后重试'
      );
    } finally {
      await cleanupListener();
    }
  };

  if (!open || !remoteInfo) return null;

  const sizeLabel = formatFileSize(progress.totalBytes || remoteInfo.sizeBytes);
  const downloadedLabel = formatFileSize(progress.bytesDownloaded);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#42483F]/45 backdrop-blur-[2px] animate-zf-fade"
      onClick={canDismiss ? handleDismiss : undefined}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="zf-apk-update-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[356px] bg-[#FAFAF6] rounded-[26px] border border-[#E8EFE3] shadow-2xl p-5 space-y-4 animate-zf-pop outline-none overscroll-contain"
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-11 h-11 rounded-[16px] bg-[#E8EFE3] border border-[#91A982]/30 text-[#526A46] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3
                id="zf-apk-update-title"
                className="text-[16px] font-bold text-[#42483F] leading-snug"
              >
                发现新版本
              </h3>
            </div>
          </div>

          {canDismiss && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="关闭更新提示"
              className="w-8 h-8 rounded-full bg-white border border-[#E8EFE3] text-[#5B6356] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 版本信息卡 */}
        <div className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] space-y-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#616A5D]">版本升级</span>
            <span className="zf-num font-bold text-[#42483F]">
              {localInfo ? `版本 ${localInfo.versionName}` : '当前版本'} →{' '}
              <span className="text-[#526A46]">版本 {remoteInfo.versionName}</span>
            </span>
          </div>
          {sizeLabel && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#616A5D]">安装包大小</span>
              <span className="zf-num font-semibold text-[#42483F]">{sizeLabel}</span>
            </div>
          )}
          {remoteInfo.sha256 && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#526A46]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>已开启安装包安全校验</span>
            </div>
          )}
          {remoteInfo.releaseNotes && (
            <div className="pt-2 border-t border-[#E8EFE3] text-[12px] leading-relaxed text-[#5B6356] whitespace-pre-line">
              {remoteInfo.releaseNotes}
            </div>
          )}
        </div>

        {/* 下载进度条 */}
        {phase === 'downloading' && (
          <div className="bg-white rounded-[16px] p-3 border border-[#E8EFE3] space-y-2">
            <div className="flex items-center justify-between text-[11.5px] font-semibold">
              <span className="text-[#42483F]">正在安全下载安装包…</span>
              <span className="zf-num text-[#526A46]">{progress.percent}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E8EFE3] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5B7350] transition-all duration-150"
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
            {downloadedLabel && (
              <div className="zf-num text-[10.5px] text-[#616A5D] text-right">
                {downloadedLabel}
                {sizeLabel ? ` / ${sizeLabel}` : ''}
              </div>
            )}
          </div>
        )}

        {/* 未知来源权限引导 */}
        {phase === 'permission_required' && (
          <div className="rounded-[16px] bg-[#FDF1E8] border border-[#E99A68]/45 p-3 space-y-1.5 text-[12px] text-[#9A4A20]">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>请允许「安装未知应用」权限</span>
            </div>
            <p className="text-[11.5px] leading-relaxed">
              系统设置页已打开，请开启「允许来自此来源的应用」后返回本页，点击下方按钮继续完成安装。
            </p>
          </div>
        )}

        {/* 已拉起安装器 */}
        {phase === 'installing' && (
          <div className="rounded-[16px] bg-[#E8EFE3] border border-[#91A982]/40 p-3 flex items-center gap-2 text-[12px] font-semibold text-[#526A46]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>安装包校验通过，已拉起系统安装界面。</span>
          </div>
        )}

        {/* 下载失败提示 */}
        {phase === 'error' && errorMsg && (
          <div className="rounded-[16px] bg-[#FCECE8] border border-[#C04832]/30 p-3 flex items-start gap-2 text-[12px] text-[#A83822]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {/* 底部操作按钮 */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={phase === 'downloading'}
            onClick={() => void handleStartDownload()}
            className="w-full py-3 rounded-full bg-[#5B7350] hover:bg-[#4B6141] active:scale-[0.99] text-white text-[13.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-[0_6px_18px_rgba(91,115,80,0.28)] transition-all"
          >
            {phase === 'downloading' ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>下载中 ({progress.percent}%)…</span>
              </>
            ) : phase === 'permission_required' ? (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>我已开启权限，继续安装</span>
              </>
            ) : phase === 'error' ? (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>重新下载安装</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>立即下载安装</span>
              </>
            )}
          </button>

          {canDismiss && (
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12.5px] font-semibold cursor-pointer transition-colors"
            >
              稍后再说
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
