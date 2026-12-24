import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  FastForward,
  Hand,
  Loader2,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Sparkles,
  Timer,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FoodArtKind, RecipeStep, RecipeVideoItem } from '../../types';
import { getBilibiliEmbedUrl, getBuiltInVideoForRecipe } from '../../data/videoCatalog';
import {
  GESTURE_META,
  HAND_GESTURE_LIST,
  type GestureEvent,
  type HandGestureKind,
} from '../../services/handGestureEngine';
import {
  adjustNativeMediaVolume,
  speakText as speakNativeOrWeb,
  stopSpeaking as stopNativeOrWeb,
} from '../../services/appUpdater';
import { useHandGesture } from '../../hooks/useHandGesture';
import { buildApiUrl } from '../../api/client';

export interface CookingVideoStageProps {
  recipeName: string;
  recipeArt: FoodArtKind | string;
  steps: RecipeStep[];
  currentStepIdx: number;
  isLandscape: boolean;
  onToggleLandscape: () => void;
  onStepChange: (nextIdx: number) => void;
  onAutoCompleteStep?: (stepNumber: number) => void;
  timerSec: number;
  timerRunning: boolean;
  onStartVoiceTimer: () => void;
  onPauseTimer: () => void;
  gestureEnabled: boolean;
  onToggleGesture: () => void;
  /** 可选：手势触发后上报外层 */
  onGestureFeedback?: (action: HandGestureKind, label: string) => void;
  /** 当前菜谱关联的教学视频列表 */
  videos?: RecipeVideoItem[];
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type CueKind = 'gesture' | 'volume';

function createAudioContextSafe(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  try {
    return new Ctx();
  } catch {
    return null;
  }
}

export const CookingVideoStage: React.FC<CookingVideoStageProps> = ({
  recipeName,
  steps,
  currentStepIdx,
  isLandscape,
  onToggleLandscape,
  onStepChange,
  timerSec,
  timerRunning,
  onStartVoiceTimer,
  onPauseTimer,
  gestureEnabled,
  onToggleGesture,
  onGestureFeedback,
  videos = [],
}) => {
  const safeStepIdx = Math.min(Math.max(0, currentStepIdx), Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIdx];

  const orderedVideos = useMemo(() => {
    const mp4Videos = videos.filter((v) => v.kind === 'mp4' && Boolean(v.url));
    const otherVideos = videos.filter((v) => v.kind !== 'mp4');
    return [...mp4Videos, ...otherVideos];
  }, [videos]);

  const [selectedVideoIdx, setSelectedVideoIdx] = useState(0);
  const [mp4FallbackActive, setMp4FallbackActive] = useState(false);
  const [streamFailed, setStreamFailed] = useState(false);

  // 切换菜谱或视频列表变化时重置所选教程索引与回退状态
  useEffect(() => {
    setSelectedVideoIdx(0);
    setMp4FallbackActive(false);
    setStreamFailed(false);
  }, [recipeName, orderedVideos.length]);

  const activeVideo = orderedVideos[selectedVideoIdx] ?? orderedVideos[0] ?? null;
  const resolvedRecipeId = activeVideo?.recipeId || videos[0]?.recipeId || '';
  const builtInFallback = useMemo(
    () => getBuiltInVideoForRecipe(resolvedRecipeId),
    [resolvedRecipeId]
  );

  const isExternalBili = Boolean(activeVideo?.kind === 'bilibili' && activeVideo.bvid);
  const resolveMp4Url = (rawUrl: string): string =>
    rawUrl.startsWith('/') ? buildApiUrl(rawUrl) : rawUrl;

  const activeStreamUrl = useMemo(() => {
    if (!activeVideo) {
      return builtInFallback.url;
    }
    if (activeVideo.kind === 'mp4') {
      if (mp4FallbackActive) {
        return builtInFallback.url;
      }
      return resolveMp4Url(activeVideo.url);
    }
    if (isExternalBili && activeVideo.bvid) {
      return buildApiUrl(`/api/videos/bili/${encodeURIComponent(activeVideo.bvid)}`);
    }
    return builtInFallback.url;
  }, [activeVideo, builtInFallback.url, isExternalBili, mp4FallbackActive]);

  useEffect(() => {
    setMp4FallbackActive(false);
    setStreamFailed(false);
  }, [selectedVideoIdx, activeVideo?.id]);

  useEffect(() => {
    setVideoTime(0);
    setVideoDuration(0);
    setIsPlaying(false);
  }, [activeStreamUrl]);

  const useIframeFallback = Boolean(streamFailed && isExternalBili && activeVideo?.bvid);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const autoOpenedSimRef = useRef(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [volume, setVolume] = useState(80);
  const [mutedBefore, setMutedBefore] = useState(80);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [pipExpanded, setPipExpanded] = useState(true);
  const [showSimStrip, setShowSimStrip] = useState(false);
  const [stageToast, setStageToast] = useState<{
    emoji: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const playAudioCue = useCallback(
    (cue: CueKind, overrideVolume?: number) => {
      const effectiveVol = overrideVolume ?? volume;
      if (effectiveVol <= 0) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = createAudioContextSafe();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;
        const gain = ctx.createGain();
        const peak = Math.min(0.18, (effectiveVol / 100) * 0.14);
        gain.connect(ctx.destination);
        const osc = ctx.createOscillator();
        osc.type = cue === 'volume' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(
          cue === 'volume' ? 440 + effectiveVol * 3 : 660,
          now
        );
        osc.connect(gain);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.12);
      } catch {
        // 忽略受限浏览器音频异常
      }
    },
    [volume]
  );

  const speakCurrentStep = useCallback(() => {
    if (!currentStep) return;
    const warn = currentStep.warning ? `注意，${currentStep.warning}` : '';
    void speakNativeOrWeb(
      `第${currentStep.stepNumber}步，${currentStep.title}。${currentStep.detail}${warn}`,
      {
        rate: 1.0,
        volume: Math.max(0, Math.min(1, volume / 100)),
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      }
    );
  }, [currentStep, volume]);

  const flashStageToast = useCallback(
    (emoji: string, title: string, subtitle: string) => {
      setStageToast({ emoji, title, subtitle });
    },
    []
  );

  useEffect(() => {
    if (!stageToast) return undefined;
    const id = window.setTimeout(() => setStageToast(null), 1700);
    return () => window.clearTimeout(id);
  }, [stageToast]);

  useEffect(() => {
    return () => {
      void stopNativeOrWeb();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // 同步视频音量
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || useIframeFallback) return;
    vid.volume = Math.max(0, Math.min(1, volume / 100));
    vid.muted = volume === 0;
  }, [volume, useIframeFallback, activeStreamUrl]);

  const playVideoSafely = useCallback((): boolean => {
    const vid = videoElRef.current;
    if (!vid || useIframeFallback) return false;
    vid.volume = Math.max(0, Math.min(1, volume / 100));
    vid.muted = volume === 0;
    void vid.play().then(
      () => setIsPlaying(true),
      () => {
        vid.muted = true;
        void vid.play().then(
          () => setIsPlaying(true),
          () => setIsPlaying(false)
        );
      }
    );
    return true;
  }, [useIframeFallback, volume]);

  const pauseVideoSafely = useCallback((): boolean => {
    const vid = videoElRef.current;
    if (!vid || useIframeFallback) return false;
    vid.pause();
    setIsPlaying(false);
    return true;
  }, [useIframeFallback]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      pauseVideoSafely();
    } else {
      playVideoSafely();
    }
  }, [isPlaying, pauseVideoSafely, playVideoSafely]);

  const seekVideoBy = useCallback(
    (deltaSec: number): boolean => {
      const vid = videoElRef.current;
      if (!vid || useIframeFallback) return false;
      const maxDur =
        Number.isFinite(vid.duration) && vid.duration > 0
          ? vid.duration
          : Math.max(vid.currentTime + Math.max(0, deltaSec), 0);
      const target = Math.max(0, Math.min(maxDur, vid.currentTime + deltaSec));
      vid.currentTime = target;
      setVideoTime(target);
      return true;
    },
    [useIframeFallback]
  );

  const adjustVolumeBy = useCallback(
    (deltaVol: number): { ok: boolean; nextVol: number } => {
      const vid = videoElRef.current;
      if (!vid || useIframeFallback) {
        return { ok: false, nextVol: volume };
      }
      const nextVol = Math.max(0, Math.min(100, volume + deltaVol));
      setVolume(nextVol);
      vid.volume = nextVol / 100;
      vid.muted = nextVol === 0;
      void adjustNativeMediaVolume(deltaVol);
      return { ok: true, nextVol };
    },
    [useIframeFallback, volume]
  );

  const toggleMute = () => {
    if (volume > 0) {
      setMutedBefore(volume);
      setVolume(0);
    } else {
      const restored = mutedBefore > 0 ? mutedBefore : 80;
      setVolume(restored);
      playAudioCue('volume', restored);
    }
  };

  // 全屏播放切换：优先走原生 Fullscreen API，并用 CSS fixed 覆盖层兜底（兼容 Android WebView）
  const toggleFullscreen = useCallback(() => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    const el = stageViewportRef.current;
    if (next) {
      if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
        void el.requestFullscreen().catch(() => {});
      }
    } else if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, [isFullscreen]);

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && stageViewportRef.current) {
        // 仅在浏览器刚退出原生全屏时同步退出 CSS 全屏
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        e.stopPropagation();
        setIsFullscreen(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    if (isFullscreen) {
      window.addEventListener('keydown', handleKeyDown, true);
    }
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isFullscreen]);

  // 卸载时若仍处于原生全屏则主动退出
  useEffect(() => {
    return () => {
      if (document.fullscreenElement === stageViewportRef.current) {
        void document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  // 精准 6 大手势映射：100% 直接真控原生教学 <video> + 手机真实媒体音量；不可控外部嵌入源如实提示
  const handleCookingGesture = useCallback(
    (event: GestureEvent) => {
      let feedbackLabel = event.meta.cookingActionLabel;
      const notifyUnsupported = () => {
        feedbackLabel = '当前视频源暂不支持手势控播';
        flashStageToast(
          'ℹ️',
          '当前视频源暂不支持手势控播',
          '切换实拍 MP4 视频即可恢复隔空控播'
        );
        onGestureFeedback?.(event.kind, feedbackLabel);
      };

      switch (event.kind) {
        case 'open_palm': {
          if (!pauseVideoSafely()) {
            notifyUnsupported();
            return;
          }
          playAudioCue('gesture');
          feedbackLabel = '暂停';
          flashStageToast('✋', '五指张开 · 已暂停', '握拳继续播放');
          break;
        }
        case 'closed_fist':
        case 'fist': {
          if (!playVideoSafely()) {
            notifyUnsupported();
            return;
          }
          playAudioCue('gesture');
          feedbackLabel = '继续';
          flashStageToast('✊', '握拳 · 继续播放', recipeName);
          break;
        }
        case 'swipe_right': {
          if (!seekVideoBy(10)) {
            notifyUnsupported();
            return;
          }
          playAudioCue('gesture');
          feedbackLabel = '快进 10 秒';
          flashStageToast('👉', '向右挥手 · 快进 10 秒', '已向前跳转 10 秒');
          break;
        }
        case 'swipe_left': {
          if (!seekVideoBy(-10)) {
            notifyUnsupported();
            return;
          }
          playAudioCue('gesture');
          feedbackLabel = '后退 10 秒';
          flashStageToast('👈', '向左挥手 · 后退 10 秒', '已回退 10 秒');
          break;
        }
        case 'point_up': {
          const { ok, nextVol } = adjustVolumeBy(10);
          if (!ok) {
            notifyUnsupported();
            return;
          }
          playAudioCue('volume', nextVol);
          feedbackLabel = `音量 ${nextVol}%`;
          flashStageToast('👆', '食指上指 · 音量 +10%', `当前音量 ${nextVol}%`);
          break;
        }
        case 'thumb_down': {
          const { ok, nextVol } = adjustVolumeBy(-10);
          if (!ok) {
            notifyUnsupported();
            return;
          }
          playAudioCue('volume', nextVol);
          feedbackLabel = `音量 ${nextVol}%`;
          flashStageToast('👇', '大拇指朝下 · 音量 -10%', `当前音量 ${nextVol}%`);
          break;
        }
        default:
          return;
      }

      onGestureFeedback?.(event.kind, feedbackLabel);
    },
    [
      adjustVolumeBy,
      flashStageToast,
      onGestureFeedback,
      pauseVideoSafely,
      playAudioCue,
      playVideoSafely,
      recipeName,
      seekVideoBy,
    ]
  );

  const {
    status: gestureStatus,
    videoRef: camVideoRef,
    canvasRef: camCanvasRef,
    handDetected,
    pendingPose,
    fps,
    errorMessage,
    isSimulatedMode,
    loadingPercent,
    loadingLabel,
    cameraReady,
    triggerSimulatedGesture,
    retryCamera,
    switchToSimulated,
  } = useHandGesture({
    enabled: gestureEnabled,
    onGesture: handleCookingGesture,
    cooldownMs: 850,
    staticHoldFrames: 6,
    mirrorPreview: true,
    drawSkeleton: true,
  });

  // 仅在首次进入模拟降级模式时自动展开快捷按钮，允许用户随时收起
  useEffect(() => {
    if (gestureEnabled && isSimulatedMode) {
      if (!autoOpenedSimRef.current) {
        autoOpenedSimRef.current = true;
        setShowSimStrip(true);
      }
    } else {
      autoOpenedSimRef.current = false;
    }
  }, [gestureEnabled, isSimulatedMode]);

  const handleProgressScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    if (videoElRef.current && !useIframeFallback) {
      videoElRef.current.currentTime = nextSec;
      setVideoTime(nextSec);
    }
  };

  // 仅当存在 2 条及以上教学视频时显示极简切换胶囊；仅 1 条时完全隐藏，直接展示大视频
  const renderTutorialSwitcher = () => {
    if (orderedVideos.length <= 1) return null;
    return (
      <div className="px-2.5 py-1.5 border-b border-[#E8EFE3] bg-[#FAFAF6] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {orderedVideos.map((vid, idx) => {
          const active = idx === selectedVideoIdx;
          return (
            <button
              key={vid.id}
              type="button"
              onClick={() => setSelectedVideoIdx(idx)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors border ${
                active
                  ? 'bg-[#5B7350] text-white border-[#5B7350]'
                  : 'bg-white text-[#42483F] border-[#E8EFE3] hover:bg-[#E8EFE3]/60'
              }`}
            >
              {vid.kind === 'mp4' ? '实拍' : '教程'} {idx + 1} · {vid.author}
            </button>
          );
        })}
      </div>
    );
  };

  // 6 大隔空手势快捷模拟按钮
  const renderSimulationButtons = (compact: boolean) => (
    <div className={compact ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
      {HAND_GESTURE_LIST.map((kind) => {
        const meta = GESTURE_META[kind];
        return (
          <button
            key={kind}
            type="button"
            onClick={() => triggerSimulatedGesture(kind)}
            className="px-2 py-1.5 rounded-[12px] bg-[#FAFAF6] hover:bg-[#E8EFE3] border border-[#E8EFE3] text-[#42483F] flex items-center justify-center gap-1 text-[10.5px] font-semibold cursor-pointer transition-all active:scale-95"
            title={`${meta.name} → ${meta.cookingActionLabel}`}
          >
            <span className="text-xs leading-none shrink-0">{meta.emoji}</span>
            <span className="truncate">{meta.cookingActionLabel}</span>
          </button>
        );
      })}
    </div>
  );

  // 主视频舞台（宽屏 >=560px 铺满左侧，窄屏保持全宽 16:9；全屏时铺满视口并保留手势与控制栏）
  const renderVideoViewport = () => (
    <div
      ref={stageViewportRef}
      className={`overflow-hidden select-none ${
        isFullscreen
          ? 'fixed inset-0 z-[95] w-screen h-dvh bg-black'
          : isLandscape
            ? 'relative w-full aspect-video min-[560px]:aspect-auto min-[560px]:flex-1 min-[560px]:min-h-0'
            : 'relative w-full aspect-video'
      }`}
      style={{
        backgroundColor: isFullscreen ? '#000000' : '#1E241C',
        borderRadius: isFullscreen ? '0px' : isLandscape ? '16px' : undefined,
      }}
    >
      {/* 主路径：原生 HTML5 实拍 MP4（100% 隔空手势可控，主源异常自动回退内置本地片段） */}
      {!useIframeFallback && activeStreamUrl && (
        <video
          key={activeStreamUrl}
          ref={videoElRef}
          src={activeStreamUrl}
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => {
            setVideoDuration(e.currentTarget.duration || 0);
            e.currentTarget.volume = Math.max(0, Math.min(1, volume / 100));
            e.currentTarget.muted = volume === 0;
          }}
          onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            if (isExternalBili && activeVideo?.bvid) {
              setStreamFailed(true);
            } else if (!mp4FallbackActive && activeStreamUrl !== builtInFallback.url) {
              setMp4FallbackActive(true);
            }
          }}
          onClick={togglePlayPause}
          className={`w-full h-full bg-black cursor-pointer ${
            isLandscape || isFullscreen ? 'object-contain' : 'object-cover'
          }`}
        />
      )}

      {/* 仅当管理员手动配置的外部 B 站视频流加载失败时降级 iframe 兜底 */}
      {useIframeFallback && activeVideo?.bvid && (
        <iframe
          key={activeVideo.bvid}
          src={getBilibiliEmbedUrl(activeVideo.bvid)}
          title={`${recipeName} - ${activeVideo.title}`}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="no-referrer"
          className="w-full h-full border-0 bg-black"
        />
      )}

      {/* 无视频占位 */}
      {!activeStreamUrl && !useIframeFallback && (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-[#1E241C]">
          <Tv className="w-7 h-7 text-[#91A982]" />
          <div className="text-xs font-bold text-white">暂无教学视频</div>
        </div>
      )}

      {/* 未开始播放时的中央大播放按钮 */}
      {!useIframeFallback && activeStreamUrl && !isPlaying && (
        <button
          type="button"
          onClick={playVideoSafely}
          aria-label="播放教学视频"
          className="absolute inset-0 z-[5] flex items-center justify-center bg-black/20 cursor-pointer group"
        >
          <span className="w-14 h-14 rounded-full bg-[#5B7350]/92 group-hover:bg-[#4B6141] text-white flex items-center justify-center shadow-xl border-2 border-white/60 transition-transform group-hover:scale-105">
            <Play className="w-6 h-6 ml-0.5" fill="currentColor" />
          </span>
        </button>
      )}

      {/* 右上角清爽双按钮：隔空手势 + 横竖屏 */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleGesture}
          aria-label={gestureEnabled ? '关闭隔空手势' : '开启隔空手势'}
          className="h-8 px-2.5 text-[10.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: gestureEnabled
              ? 'var(--brand-strong)'
              : 'rgba(15, 23, 42, 0.76)',
            color: '#FFFFFF',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            borderRadius: 'var(--r-chip)',
          }}
        >
          <Hand className="w-3.5 h-3.5 shrink-0" />
          <span>{gestureEnabled ? '手势已开' : '隔空手势'}</span>
        </button>

        {!isFullscreen && (
          <button
            type="button"
            onClick={onToggleLandscape}
            aria-label={isLandscape ? '退出横屏模式' : '切换横屏沉浸观看'}
            title={isLandscape ? '切换竖屏' : '切换横屏'}
            className="w-8 h-8 shrink-0 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.76)',
              color: '#F8FAFC',
              border: '1px solid rgba(255, 255, 255, 0.22)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            {isLandscape ? (
              <Minimize2 className="w-4 h-4 shrink-0" />
            ) : (
              <Maximize2 className="w-4 h-4 shrink-0" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? '退出全屏' : '全屏播放'}
          title={isFullscreen ? '退出全屏' : '全屏'}
          className="w-8 h-8 shrink-0 flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: isFullscreen
              ? 'var(--brand-strong)'
              : 'rgba(15, 23, 42, 0.76)',
            color: '#F8FAFC',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            borderRadius: 'var(--r-btn)',
          }}
        >
          {isFullscreen ? (
            <Minimize className="w-4 h-4 shrink-0" />
          ) : (
            <Maximize className="w-4 h-4 shrink-0" />
          )}
        </button>
      </div>

      {/* 右上角实时 21 关键点骨架画中画（手势开启时展示；下移至 top-12 不与顶栏重叠） */}
      {gestureEnabled && (
        <div
          className="absolute top-12 right-2 z-20 overflow-hidden transition-all"
          style={{
            width: pipExpanded ? (isLandscape ? '124px' : '106px') : 'auto',
            backgroundColor: 'rgba(15, 23, 42, 0.84)',
            border: `1px solid ${
              handDetected
                ? 'rgba(45, 212, 159, 0.8)'
                : 'rgba(148, 163, 184, 0.35)'
            }`,
            borderRadius: '10px',
            backdropFilter: 'blur(8px)',
          }}
        >
          <button
            type="button"
            onClick={() => setPipExpanded((v) => !v)}
            className="w-full px-1.5 py-0.5 flex items-center justify-between gap-1 text-[9px] font-semibold text-slate-100 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1 truncate">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    gestureStatus === 'active'
                      ? handDetected
                        ? '#2DD49F'
                        : '#38BDF8'
                      : '#FB923C',
                }}
              />
              {gestureStatus === 'active'
                ? `${handDetected ? '已识别' : '待命'}${fps > 0 ? ` ${fps}帧` : ''}`
                : gestureStatus === 'loading'
                  ? loadingPercent > 0
                    ? `加载 ${loadingPercent}%`
                    : '加载中'
                  : '模拟手势'}
            </span>
            <Camera className="w-2.5 h-2.5 opacity-80 shrink-0" />
          </button>

          <div
            className={
              pipExpanded
                ? 'relative w-full aspect-[4/3] bg-slate-950'
                : 'sr-only'
            }
          >
            <video
              ref={camVideoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
              style={{
                transform: 'scaleX(-1)',
                opacity:
                  gestureStatus === 'active'
                    ? 0.92
                    : gestureStatus === 'loading' && cameraReady
                      ? 0.9
                      : 0.15,
              }}
            />
            <canvas
              ref={camCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />

            {gestureStatus === 'loading' && cameraReady && (
              <div className="absolute bottom-1 inset-x-1 bg-slate-950/75 backdrop-blur-sm rounded px-1.5 py-1 space-y-0.5">
                <div className="flex items-center justify-between gap-1 text-[8.5px] font-semibold text-slate-100 leading-none">
                  <span className="truncate">
                    {loadingPercent > 0
                      ? `加载 ${loadingPercent}%`
                      : loadingLabel || '加载中'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      switchToSimulated();
                      setShowSimStrip(true);
                    }}
                    className="shrink-0 text-sky-300 underline cursor-pointer"
                  >
                    跳过
                  </button>
                </div>
                <div className="h-1 w-full bg-slate-700/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${Math.max(6, loadingPercent)}%` }}
                  />
                </div>
              </div>
            )}

            {gestureStatus === 'loading' && !cameraReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-1 text-center bg-slate-950/65">
                <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                <span className="text-[8.5px] font-semibold text-slate-200 leading-tight">
                  {loadingPercent > 0 ? `加载 ${loadingPercent}%` : '启动中…'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    switchToSimulated();
                    setShowSimStrip(true);
                  }}
                  className="px-1.5 py-0.5 text-[8px] font-semibold text-sky-200 bg-slate-800/90 rounded cursor-pointer"
                >
                  跳过等待
                </button>
              </div>
            )}

            {isSimulatedMode && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-1 text-center bg-slate-950/80">
                <CameraOff className="w-3.5 h-3.5 text-amber-400" />
                <button
                  type="button"
                  onClick={retryCamera}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[8px] font-semibold text-sky-200 bg-slate-800 rounded cursor-pointer"
                >
                  <RefreshCw className="w-2 h-2" />
                  重试
                </button>
              </div>
            )}

            {pendingPose && (
              <div className="absolute bottom-1 inset-x-1 bg-slate-950/80 rounded px-1 py-0.5">
                <div className="h-1 w-full bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-75"
                    style={{ width: `${Math.round(pendingPose.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 中央手势触发实时提示 */}
      {stageToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4"
        >
          <div
            className="animate-zf-pop px-3.5 py-2 flex items-center gap-2.5 text-left"
            style={{
              backgroundColor: 'rgba(38, 44, 36, 0.92)',
              color: '#FAFAF6',
              border: '1px solid rgba(145, 169, 130, 0.55)',
              borderRadius: '20px',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 12px 30px rgba(38, 44, 36, 0.42)',
            }}
          >
            <span className="text-xl leading-none">{stageToast.emoji}</span>
            <div>
              <div className="text-xs font-bold leading-tight">
                {stageToast.title}
              </div>
              <div className="text-[10px] text-slate-300 mt-0.5">
                {stageToast.subtitle}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 底部清爽播放控制条（进度条 + 后退/播放/快进 + 音量） */}
      {!useIframeFallback && activeStreamUrl && (
        <div
          className="absolute bottom-0 inset-x-0 z-10 px-2.5 pb-2 pt-5 space-y-1.5"
          style={{
            background:
              'linear-gradient(180deg, rgba(30,36,28,0) 0%, rgba(30,36,28,0.75) 45%, rgba(30,36,28,0.95) 100%)',
          }}
        >
          {/* 进度条 */}
          <div className="flex items-center gap-2">
            <span className="zf-num text-[10px] text-slate-200 shrink-0">
              {formatSec(videoTime)}
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                aria-label="教学视频进度"
                min={0}
                max={Math.max(1, videoDuration)}
                step={0.5}
                value={Math.min(videoTime, Math.max(1, videoDuration))}
                onChange={handleProgressScrub}
                className="w-full h-1.5 accent-[#E99A68] cursor-pointer"
              />
            </div>
            <span className="zf-num text-[10px] text-slate-200 shrink-0">
              {formatSec(videoDuration)}
            </span>
          </div>

          {/* 播放/快退/快进/音量行 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => seekVideoBy(-10)}
                aria-label="后退 10 秒"
                className="w-8 h-8 min-[560px]:w-9 min-[560px]:h-9 flex items-center justify-center rounded-lg text-white bg-white/15 cursor-pointer shrink-0"
              >
                <Rewind className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? '暂停播放' : '开始播放'}
                className="w-9 h-8 min-[560px]:w-10 min-[560px]:h-9 flex items-center justify-center rounded-lg text-white cursor-pointer shrink-0"
                style={{ backgroundColor: 'var(--brand-strong)' }}
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekVideoBy(10)}
                aria-label="快进 10 秒"
                className="w-8 h-8 min-[560px]:w-9 min-[560px]:h-9 flex items-center justify-center rounded-lg text-white bg-white/15 cursor-pointer shrink-0"
              >
                <FastForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 min-w-0 shrink">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={volume === 0 ? '取消静音' : '静音'}
                className="w-8 h-8 flex items-center justify-center text-slate-200 cursor-pointer shrink-0 rounded-lg bg-white/12"
              >
                {volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-300" />
                )}
              </button>
              <input
                type="range"
                aria-label="视频音量"
                min={0}
                max={100}
                step={5}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                onMouseUp={() => playAudioCue('volume')}
                onTouchEnd={() => playAudioCue('volume')}
                className="w-12 min-[420px]:w-16 min-[560px]:w-20 h-1 accent-[#91A982] cursor-pointer"
              />
              <span className="zf-num text-[10px] font-semibold text-slate-200 w-7 text-right shrink-0">
                {volume}%
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? '退出全屏' : '全屏播放'}
                title={isFullscreen ? '退出全屏' : '全屏'}
                className="w-8 h-8 flex items-center justify-center text-white bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer shrink-0"
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // 统一单树布局：横竖屏切换保持首子节点树深不变，不卸载摄像头与视频
  return (
    <section
      aria-label={
        isLandscape
          ? `${recipeName} 横屏教学视频播放器`
          : `${recipeName} 教学视频播放器`
      }
      className={
        isLandscape
          ? 'zf-card p-2.5 flex flex-col min-[560px]:flex-row gap-2.5 h-full min-h-0 overflow-hidden'
          : 'zf-card flex flex-col overflow-hidden'
      }
    >
      <div
        className={
          isLandscape
            ? 'w-full shrink-0 min-[560px]:shrink min-[560px]:flex-1 min-w-0 min-[560px]:h-full flex flex-col gap-1.5 overflow-hidden'
            : 'w-full flex flex-col'
        }
      >
        {renderTutorialSwitcher()}
        {renderVideoViewport()}
      </div>

      {isLandscape ? (
        /* 横屏右侧（或窄屏下方）紧致随厨栏：步骤卡 → 计时器 → 6 大手势快捷区 */
        <div className="flex-1 min-h-0 min-[560px]:flex-none min-[560px]:w-[236px] lg:w-[276px] shrink-0 flex flex-col justify-start gap-2.5 overflow-y-auto no-scrollbar">
          {/* 当前步骤提示 */}
          <div
            className="p-2.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-soft)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className="zf-num text-[10px] font-bold px-1.5 py-0.5"
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-strong)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                第 {String(currentStep?.stepNumber ?? 1).padStart(2, '0')}/
                {String(steps.length).padStart(2, '0')} 步
              </span>
              <button
                type="button"
                onClick={speakCurrentStep}
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer"
                style={{ color: 'var(--brand-strong)' }}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {isSpeaking ? '播报中' : '朗读'}
              </button>
            </div>
            <div
              className="text-xs font-bold leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentStep?.title ?? recipeName}
            </div>
            <p
              className="text-[11px] leading-relaxed line-clamp-3"
              style={{ color: 'var(--text-secondary)' }}
            >
              {currentStep?.detail}
            </p>
            {currentStep?.warning && (
              <div
                className="px-2 py-1 text-[10px] font-semibold flex items-start gap-1"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{currentStep.warning}</span>
              </div>
            )}
          </div>

          {/* 语音计时控制条 */}
          <div
            className="px-2.5 py-2 flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" style={{ color: 'var(--brand-strong)' }} />
              <span
                className="zf-num text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatSec(timerSec)}
              </span>
            </div>
            <button
              type="button"
              onClick={timerRunning ? onPauseTimer : onStartVoiceTimer}
              className="px-2.5 py-1.5 text-[10.5px] font-semibold cursor-pointer"
              style={{
                backgroundColor: timerRunning ? 'var(--accent-soft)' : 'var(--brand-strong)',
                color: timerRunning
                  ? 'var(--accent)'
                  : 'var(--text-on-brand, #FFFFFF)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {timerRunning ? '暂停计时' : '语音计时'}
            </button>
          </div>

          {/* 6 大手势快捷模拟区 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span
                className="text-[10.5px] font-semibold inline-flex items-center gap-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Sparkles className="w-3 h-3" style={{ color: 'var(--brand-strong)' }} />
                隔空手势控制
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {gestureEnabled
                  ? gestureStatus === 'active'
                    ? '实时识别中'
                    : gestureStatus === 'loading'
                      ? loadingPercent > 0
                        ? `加载 ${loadingPercent}%`
                        : '加载中'
                      : '模拟模式'
                  : '点按直控'}
              </span>
            </div>
            {renderSimulationButtons(true)}
          </div>
        </div>
      ) : (
        /* 竖屏播放器下方极简区：细步骤进度条；手势状态与 6 枚模拟按钮仅开启手势后按需展示 */
        (steps.length > 1 || gestureEnabled) && (
          <div
            className="px-3 py-2 space-y-2 border-t"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border)',
            }}
          >
            {steps.length > 1 && (
              <div className="flex items-center gap-1" role="tablist" aria-label="步骤切换进度">
                {steps.map((s, idx) => {
                  const isCurrent = idx === safeStepIdx;
                  const isPast = idx < safeStepIdx;
                  return (
                    <button
                      key={s.stepNumber}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => onStepChange(idx)}
                      aria-label={`跳至第 ${s.stepNumber} 步：${s.title}`}
                      className="flex-1 py-2 flex items-center cursor-pointer group"
                    >
                      <span
                        className="h-1.5 w-full rounded-full transition-all block"
                        style={{
                          backgroundColor: isCurrent
                            ? 'var(--brand-strong)'
                            : isPast
                              ? 'var(--brand)'
                              : 'var(--border)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {gestureEnabled && gestureStatus === 'loading' && (
              <div
                className="px-2.5 py-2 text-[10.5px] flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <span className="truncate">
                  {cameraReady
                    ? `摄像头已就绪，${loadingLabel || '正在加载手势'}${loadingPercent > 0 ? ` (${loadingPercent}%)` : ''}`
                    : `${loadingLabel || '正在启动摄像头与手势'}${loadingPercent > 0 ? ` (${loadingPercent}%)` : ''}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    switchToSimulated();
                    setShowSimStrip(true);
                  }}
                  className="shrink-0 font-bold underline cursor-pointer px-1.5 py-0.5"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  跳过等待
                </button>
              </div>
            )}

            {gestureEnabled && isSimulatedMode && errorMessage && (
              <div
                className="px-2.5 py-2 text-[10.5px] flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <span className="truncate">{errorMessage}</span>
                <button
                  type="button"
                  onClick={retryCamera}
                  className="shrink-0 font-bold underline cursor-pointer px-1.5 py-0.5"
                >
                  重试
                </button>
              </div>
            )}

            {gestureEnabled && showSimStrip && (
              <div
                className="pt-2 border-t space-y-1.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between text-[10.5px]">
                  <span style={{ color: 'var(--text-secondary)' }} className="font-semibold">
                    隔空手势快捷控制
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSimStrip(false)}
                    className="text-[10.5px] font-semibold cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    收起
                  </button>
                </div>
                {renderSimulationButtons(false)}
              </div>
            )}
          </div>
        )
      )}
    </section>
  );
};
