/**
 * 掌饭小厨 · Android 原生 APK 自动检测、下载与安装器升级服务
 * 对接后端 GET /api/app/android-release 与 Android Capacitor 插件 ZhangfanUpdater
 */

import { buildApiUrl } from '../api/client';

export interface AndroidReleaseInfo {
  available: boolean;
  versionCode: number;
  versionName: string;
  downloadUrl: string;
  sha256: string;
  sizeBytes: number;
  releaseNotes: string;
  forceUpdate: boolean;
  publishedAt: string;
}

export interface NativeAppInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
}

export interface DownloadProgressEvent {
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
}

export interface ZhangfanUpdaterPlugin {
  getAppInfo: () => Promise<NativeAppInfo>;
  downloadAndInstall: (opts: {
    url: string;
    sha256?: string;
    versionName?: string;
  }) => Promise<{ status: 'installing' | 'permission_required' }>;
  addListener: (
    eventName: 'downloadProgress',
    cb: (e: DownloadProgressEvent) => void
  ) => Promise<{ remove: () => Promise<void> }>;
  setScreenOrientation?: (options: {
    orientation: 'landscape' | 'portrait' | 'auto';
  }) => Promise<{ orientation: string }>;
  speak?: (options: {
    text: string;
    rate?: number;
  }) => Promise<{ ok: boolean }>;
  stopSpeaking?: () => Promise<{ ok: boolean }>;
  adjustMediaVolume?: (opts: {
    deltaPercent: number;
  }) => Promise<{ volumePercent: number }>;
}

export type ZhangfanUpdaterNativePlugin = ZhangfanUpdaterPlugin;

interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    ZhangfanUpdater?: ZhangfanUpdaterPlugin;
  };
}

export const DEFAULT_APK_DOWNLOAD_URL = '/downloads/zhangfan-latest.apk';
export const OPEN_APK_UPDATE_MODAL_EVENT = 'zf-open-apk-update-modal';

function getCapacitorGlobal(): CapacitorGlobalLike | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobalLike }).Capacitor;
  return cap && typeof cap === 'object' ? cap : null;
}

export function getNativeUpdaterPlugin(): ZhangfanUpdaterPlugin | null {
  const cap = getCapacitorGlobal();
  const plugin = cap?.Plugins?.ZhangfanUpdater;
  if (
    plugin &&
    typeof plugin.getAppInfo === 'function' &&
    typeof plugin.downloadAndInstall === 'function'
  ) {
    return plugin;
  }
  return null;
}

export function isAndroidNativeShell(): boolean {
  const cap = getCapacitorGlobal();
  if (!cap) return false;
  if (getNativeUpdaterPlugin()) return true;
  try {
    return Boolean(cap.isNativePlatform?.() && cap.getPlatform?.() === 'android');
  } catch {
    return false;
  }
}

export async function getLocalNativeAppInfo(): Promise<NativeAppInfo | null> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin) return null;
  try {
    const info = await plugin.getAppInfo();
    if (!info || typeof info.versionCode !== 'number') return null;
    return {
      versionCode: Number(info.versionCode) || 0,
      versionName: String(info.versionName || '1.0.0'),
      packageName: String(info.packageName || 'com.zhangfan.kitchen'),
    };
  } catch {
    return null;
  }
}

export async function fetchAndroidReleaseInfo(): Promise<AndroidReleaseInfo> {
  const resp = await fetch(buildApiUrl(`/api/app/android-release?t=${Date.now()}`), {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!resp.ok) {
    throw new Error(`检查安装包版本失败 (HTTP ${resp.status})`);
  }
  const data = (await resp.json()) as Partial<AndroidReleaseInfo>;
  return {
    available: Boolean(data.available),
    versionCode: Number(data.versionCode) || 0,
    versionName: String(data.versionName || ''),
    downloadUrl: String(data.downloadUrl || DEFAULT_APK_DOWNLOAD_URL),
    sha256: String(data.sha256 || ''),
    sizeBytes: Number(data.sizeBytes) || 0,
    releaseNotes: String(data.releaseNotes || ''),
    forceUpdate: Boolean(data.forceUpdate),
    publishedAt: String(data.publishedAt || ''),
  };
}

export interface ApkUpdateCheckResult {
  isNative: boolean;
  localInfo: NativeAppInfo | null;
  remoteInfo: AndroidReleaseInfo;
  hasUpdate: boolean;
}

export async function checkForAndroidApkUpdate(): Promise<ApkUpdateCheckResult> {
  const isNative = isAndroidNativeShell();
  const [localInfo, remoteInfo] = await Promise.all([
    isNative ? getLocalNativeAppInfo() : Promise.resolve(null),
    fetchAndroidReleaseInfo(),
  ]);

  const hasUpdate = Boolean(
    isNative &&
      localInfo &&
      remoteInfo.available &&
      remoteInfo.versionCode > localInfo.versionCode
  );

  return {
    isNative,
    localInfo,
    remoteInfo,
    hasUpdate,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function triggerOpenApkUpdateModal(detail?: {
  localInfo?: NativeAppInfo | null;
  remoteInfo?: AndroidReleaseInfo | null;
}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_APK_UPDATE_MODAL_EVENT, { detail }));
}

export async function setNativeScreenOrientation(
  orientation: 'landscape' | 'portrait' | 'auto'
): Promise<void> {
  if (typeof window === 'undefined') return;

  const plugin = getCapacitorGlobal()?.Plugins?.ZhangfanUpdater;
  if (plugin && typeof plugin.setScreenOrientation === 'function') {
    try {
      await plugin.setScreenOrientation({ orientation });
      return;
    } catch {
      // 忽略原生旋转异常，继续尝试浏览器方向接口
    }
  }

  try {
    const screenOrientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (!screenOrientation) return;
    if (orientation === 'landscape') {
      if (typeof screenOrientation.lock === 'function') {
        await screenOrientation.lock('landscape');
      }
    } else if (orientation === 'portrait') {
      if (typeof screenOrientation.lock === 'function') {
        await screenOrientation.lock('portrait');
      }
    } else if (typeof screenOrientation.unlock === 'function') {
      screenOrientation.unlock();
    }
  } catch {
    // 普通桌面/移动端浏览器不支持方向锁定时静默忽略
  }
}

let activeTtsAudio: HTMLAudioElement | null = null;
let activeTtsSeq = 0;

function stopActiveTtsAudio(): void {
  if (!activeTtsAudio) return;
  const audio = activeTtsAudio;
  activeTtsAudio = null;
  try {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } catch {
    // 忽略停止音频异常
  }
}

/**
 * 将食谱步骤与提示文本清洗为自然顺口的中文口语，适合神经语音播报
 */
export function normalizeSpeechText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/第\s*0+(\d+)\s*步/g, '第$1步')
    .replace(/(\d+(?:\.\d+)?)\s*(?:ml|ML|mL)/g, '$1毫升')
    .replace(/(\d+(?:\.\d+)?)\s*(?:cm|CM)/g, '$1厘米')
    .replace(/(\d+(?:\.\d+)?)\s*(?:kg|KG)/g, '$1千克')
    .replace(/(\d+(?:\.\d+)?)\s*(?:g|G)(?![a-zA-Z])/g, '$1克')
    .replace(/kcal/gi, '千卡')
    .replace(/℃/g, '摄氏度')
    .replace(/[（(]\s*([^）)]*)\s*[）)]/g, '，$1，')
    .replace(/[·•|｜#*_~`]/g, '，')
    .replace(/[✋✊👉👈👆👇✌️👍🎬📺🔥🍳⏱️⚠️]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[，,]{2,}/g, '，')
    .replace(/[。\.]{2,}/g, '。')
    .replace(/^[\s，,。]+|[\s，,]+$/g, '')
    .trim();
}

export async function adjustNativeMediaVolume(
  deltaPercent: number
): Promise<number | null> {
  if (typeof window === 'undefined') return null;
  const plugin = getCapacitorGlobal()?.Plugins?.ZhangfanUpdater;
  if (!plugin || typeof plugin.adjustMediaVolume !== 'function') {
    return null;
  }
  try {
    const res = await plugin.adjustMediaVolume({ deltaPercent });
    return typeof res?.volumePercent === 'number' ? res.volumePercent : null;
  } catch {
    return null;
  }
}

export async function speakText(
  text: string,
  options?: {
    rate?: number;
    volume?: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  const cleanText = normalizeSpeechText(text);
  if (!cleanText || typeof window === 'undefined') {
    options?.onEnd?.();
    return;
  }

  const seq = ++activeTtsSeq;
  stopActiveTtsAudio();

  const rate =
    typeof options?.rate === 'number' && Number.isFinite(options.rate)
      ? Math.max(0.5, Math.min(2.0, options.rate))
      : 1.0;

  // 1. 优先通过后端 /api/tts 播放超自然中文女声 MP3（zh-CN-XiaoxiaoNeural）
  if (typeof Audio !== 'undefined') {
    try {
      const ttsUrl = buildApiUrl(`/api/tts?text=${encodeURIComponent(cleanText)}`);
      const audio = new Audio(ttsUrl);
      audio.preload = 'auto';
      audio.playbackRate = rate;
      if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
        audio.volume = Math.max(0, Math.min(1, options.volume));
      }
      activeTtsAudio = audio;

      const played = await new Promise<boolean>((resolve) => {
        let settled = false;
        // started：play() 已成功开播；endNotified：onEnd 只通知一次
        let started = false;
        let endNotified = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };
        const notifyEnd = () => {
          if (endNotified) return;
          endNotified = true;
          if (seq === activeTtsSeq) {
            options?.onEnd?.();
          }
        };

        audio.onended = () => {
          if (activeTtsAudio === audio) {
            activeTtsAudio = null;
          }
          notifyEnd();
        };

        audio.onerror = () => {
          if (activeTtsAudio === audio) {
            activeTtsAudio = null;
          }
          // 已经开播后中途出错（断网、解码失败）：不会再走降级分支，需补发 onEnd，
          // 否则调用方（如逐步播报）会一直停在「正在朗读」
          if (started) {
            notifyEnd();
          }
          finish(false);
        };

        void audio.play().then(
          () => {
            if (seq !== activeTtsSeq) {
              stopActiveTtsAudio();
              finish(true);
              return;
            }
            started = true;
            options?.onStart?.();
            finish(true);
          },
          () => {
            if (activeTtsAudio === audio) {
              activeTtsAudio = null;
            }
            finish(false);
          }
        );
      });

      if (played) {
        return;
      }
    } catch {
      stopActiveTtsAudio();
    }
  }

  if (seq !== activeTtsSeq) return;

  // 2. 无缝降级至 Android 原生中文 TTS
  const plugin = getCapacitorGlobal()?.Plugins?.ZhangfanUpdater;
  if (plugin && typeof plugin.speak === 'function') {
    try {
      options?.onStart?.();
      const res = await plugin.speak({ text: cleanText, rate });
      if (res?.ok !== false) {
        if (seq === activeTtsSeq) options?.onEnd?.();
        return;
      }
    } catch {
      // 继续回退浏览器语音合成
    }
  }

  if (seq !== activeTtsSeq) return;

  // 3. 回退浏览器 SpeechSynthesis
  if (
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  ) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'zh-CN';
      utter.rate = rate;
      if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
        utter.volume = Math.max(0, Math.min(1, options.volume));
      }
      utter.onstart = () => {
        if (seq === activeTtsSeq) options?.onStart?.();
      };
      utter.onend = () => {
        if (seq === activeTtsSeq) options?.onEnd?.();
      };
      utter.onerror = () => {
        if (seq === activeTtsSeq) options?.onEnd?.();
      };
      options?.onStart?.();
      window.speechSynthesis.speak(utter);
      return;
    } catch {
      // 忽略浏览器语音异常
    }
  }

  if (seq === activeTtsSeq) {
    options?.onEnd?.();
  }
}

export async function stopSpeaking(): Promise<void> {
  if (typeof window === 'undefined') return;

  activeTtsSeq += 1;
  stopActiveTtsAudio();

  const plugin = getCapacitorGlobal()?.Plugins?.ZhangfanUpdater;
  if (plugin && typeof plugin.stopSpeaking === 'function') {
    try {
      await plugin.stopSpeaking();
    } catch {
      // 忽略停止异常
    }
  }

  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // 忽略停止异常
    }
  }
}
