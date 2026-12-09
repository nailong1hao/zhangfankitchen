import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FastForward,
  Film,
  Flame,
  Hand,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Sparkles,
  Timer,
  Tv,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FoodArtKind, RecipeStep, RecipeVideoItem } from '../../types';
import { getBilibiliEmbedUrl } from '../../data/videoCatalog';
import {
  GESTURE_META,
  HAND_GESTURE_LIST,
  type GestureEvent,
  type HandGestureKind,
} from '../../services/handGestureEngine';
import { useHandGesture } from '../../hooks/useHandGesture';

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
  /** 可选：手势触发后上报外层（如同步到 AppContext.reportGestureFeedback） */
  onGestureFeedback?: (action: HandGestureKind, label: string) => void;
  /** 可选：当前菜谱关联的教学视频列表（来自 SQLite `recipe_videos` 或静态目录兜底） */
  videos?: RecipeVideoItem[];
}

export type VideoSourceMode = 'builtin-mp4' | 'bilibili' | 'canvas' | 'local-mp4';

type CookingSceneType = 'wok' | 'simmer' | 'steam' | 'prep';
type HeatLevel = 'high' | 'medium' | 'low' | 'off';

interface StepVisualProfile {
  scene: CookingSceneType;
  heat: HeatLevel;
  heatLabel: string;
  actionLabel: string;
}

function inferStepVisualProfile(step: RecipeStep | undefined): StepVisualProfile {
  const text = `${step?.title ?? ''} ${step?.detail ?? ''}`;
  let heat: HeatLevel = 'medium';
  let heatLabel = '中火控温';

  if (/大火|猛火|爆香|爆炒|高油温/.test(text)) {
    heat = 'high';
    heatLabel = '大火爆香';
  } else if (/小火|微火|慢炖|焖|煨/.test(text)) {
    heat = 'low';
    heatLabel = '小火慢焖';
  } else if (
    /切|洗|打蛋|搅匀|腌|拌|准备|装盘|盛出|摆盘|免开火/.test(text) &&
    !/炒|煎|煮|炖|蒸|烧/.test(text)
  ) {
    heat = 'off';
    heatLabel = '备料处理';
  }

  if (/蒸|烤|焖盖/.test(text)) {
    return { scene: 'steam', heat, heatLabel, actionLabel: '蒸汽/恒温焖制' };
  }
  if (/炖|煮|汤|焯|熬|焖/.test(text)) {
    return { scene: 'simmer', heat, heatLabel, actionLabel: '汤锅慢煮收汁' };
  }
  if (/炒|煸|煎|热锅|滑散|翻/.test(text)) {
    return { scene: 'wok', heat, heatLabel, actionLabel: '热锅滑油翻炒' };
  }
  return { scene: 'prep', heat, heatLabel, actionLabel: '备菜调味整理' };
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type CueKind = 'gesture' | 'step' | 'timer' | 'volume';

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
  recipeArt,
  steps,
  currentStepIdx,
  isLandscape,
  onToggleLandscape,
  onStepChange,
  onAutoCompleteStep,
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
  const simDuration = Math.max(15, Math.min(180, currentStep?.durationSec ?? 35));

  const builtinMp4Videos = useMemo(
    () => videos.filter((v) => v.kind === 'mp4'),
    [videos]
  );
  const bilibiliVideos = useMemo(
    () => videos.filter((v) => v.kind === 'bilibili' && Boolean(v.bvid)),
    [videos]
  );

  // 4 模式视频源切换：实拍 MP4（手势全控）/ B站教学（GitHub视频库）/ 分步动画 / 本地 MP4
  const [sourceMode, setSourceMode] = useState<VideoSourceMode>(() =>
    builtinMp4Videos.length > 0 ? 'builtin-mp4' : 'canvas'
  );
  const [selectedMp4Idx, setSelectedMp4Idx] = useState(0);
  const [selectedBiliIdx, setSelectedBiliIdx] = useState(0);

  // 当切换菜谱导致视频列表变化时重置索引，并在必要时纠正不可用模式
  useEffect(() => {
    setSelectedMp4Idx(0);
    setSelectedBiliIdx(0);
    setSourceMode((prev) => {
      if (prev === 'local-mp4') return prev;
      if (builtinMp4Videos.length > 0) return 'builtin-mp4';
      if (bilibiliVideos.length > 0) return 'bilibili';
      return 'canvas';
    });
  }, [recipeName, builtinMp4Videos.length, bilibiliVideos.length]);

  const activeBuiltinMp4 = builtinMp4Videos[selectedMp4Idx] ?? builtinMp4Videos[0] ?? null;
  const activeBiliVideo = bilibiliVideos[selectedBiliIdx] ?? bilibiliVideos[0] ?? null;

  const [isPlaying, setIsPlaying] = useState(true);
  const [simElapsed, setSimElapsed] = useState(0);
  const [volume, setVolume] = useState(80);
  const [mutedBefore, setMutedBefore] = useState(80);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // 真实 <video> 控制（用于「实拍 MP4」与「本地 MP4」两种模式）
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localVideoName, setLocalVideoName] = useState<string | null>(null);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);

  const activeVideoSrc =
    sourceMode === 'builtin-mp4'
      ? activeBuiltinMp4?.url ?? null
      : sourceMode === 'local-mp4'
        ? localVideoUrl
        : null;
  const isNativeVideoMode =
    (sourceMode === 'builtin-mp4' && Boolean(activeBuiltinMp4)) ||
    (sourceMode === 'local-mp4' && Boolean(localVideoUrl));

  // 动态烹饪教学模拟 Canvas
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // 手势状态反馈与画中画展开控制
  const [pipExpanded, setPipExpanded] = useState(true);
  const [showSimStrip, setShowSimStrip] = useState(false);
  const [stageToast, setStageToast] = useState<{
    emoji: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const visualProfile = useMemo(
    () => inferStepVisualProfile(currentStep),
    [currentStep]
  );

  // Web Audio 提示音（与真实音量条 0-100% 联动）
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
        const peak = Math.min(0.22, (effectiveVol / 100) * 0.18);
        gain.connect(ctx.destination);

        const playNote = (
          freq: number,
          startOffset: number,
          dur: number,
          type: OscillatorType = 'sine'
        ) => {
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now + startOffset);
          osc.connect(gain);
          gain.gain.setValueAtTime(0.0001, now + startOffset);
          gain.gain.exponentialRampToValueAtTime(peak, now + startOffset + 0.018);
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + startOffset + dur
          );
          osc.start(now + startOffset);
          osc.stop(now + startOffset + dur + 0.02);
        };

        if (cue === 'volume') {
          playNote(440 + effectiveVol * 3.2, 0, 0.09, 'triangle');
        } else if (cue === 'step') {
          playNote(523.25, 0, 0.11, 'sine');
          playNote(659.25, 0.09, 0.14, 'sine');
        } else if (cue === 'timer') {
          playNote(587.33, 0, 0.12, 'triangle');
          playNote(880, 0.11, 0.2, 'sine');
        } else {
          playNote(698.46, 0, 0.12, 'sine');
        }
      } catch {
        // 忽略受限浏览器音频异常
      }
    },
    [volume]
  );

  // 语音合成朗读（与真实音量条 0-100% 联动）
  const speakText = useCallback(
    (text: string, overrideVolume?: number) => {
      const effectiveVol = overrideVolume ?? volume;
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        if (effectiveVol <= 0) {
          setIsSpeaking(false);
          return;
        }
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = 1.0;
        utter.volume = Math.max(0, Math.min(1, effectiveVol / 100));
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [volume]
  );

  const speakCurrentStep = useCallback(() => {
    if (!currentStep) return;
    const warn = currentStep.warning ? `注意安全：${currentStep.warning}` : '';
    speakText(
      `第 ${currentStep.stepNumber} 步，${currentStep.title}。${currentStep.detail}${warn}`
    );
  }, [currentStep, speakText]);

  const flashStageToast = useCallback(
    (emoji: string, title: string, subtitle: string) => {
      setStageToast({ emoji, title, subtitle });
    },
    []
  );

  useEffect(() => {
    if (!stageToast) return undefined;
    const id = window.setTimeout(() => setStageToast(null), 1900);
    return () => window.clearTimeout(id);
  }, [stageToast]);

  // 切换步骤时重置模拟视频进度
  useEffect(() => {
    setSimElapsed(0);
  }, [safeStepIdx]);

  // 切换视频源时重置时间显示
  useEffect(() => {
    setVideoTime(0);
    setVideoDuration(0);
  }, [activeVideoSrc, sourceMode]);

  // 清理语音与本地 ObjectURL
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // 忽略
        }
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
      }
    };
  }, [localVideoUrl]);

  // 同步真实 <video> 音量（内置实拍 MP4 默认无声轨时保持 muted 以保障自动播放，仍同步 volume 属性）
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !isNativeVideoMode) return;
    vid.volume = Math.max(0, Math.min(1, volume / 100));
    vid.muted = sourceMode === 'builtin-mp4' ? true : volume === 0;
  }, [volume, isNativeVideoMode, sourceMode]);

  // 同步真实 <video> 播放/暂停状态
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !isNativeVideoMode) return;
    if (isPlaying) {
      void vid.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      vid.pause();
    }
  }, [isPlaying, isNativeVideoMode, activeVideoSrc]);

  // 模拟教学视频计时推进（仅在「分步动画」模式下自动步进）
  useEffect(() => {
    if (sourceMode !== 'canvas' || !isPlaying || !currentStep) return undefined;
    const id = window.setInterval(() => {
      setSimElapsed((prev) => {
        const next = prev + 0.25;
        if (next >= simDuration) {
          onAutoCompleteStep?.(currentStep.stepNumber);
          if (safeStepIdx < steps.length - 1) {
            onStepChange(safeStepIdx + 1);
            return 0;
          }
          setIsPlaying(false);
          return simDuration;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [
    sourceMode,
    isPlaying,
    currentStep,
    simDuration,
    safeStepIdx,
    steps.length,
    onAutoCompleteStep,
    onStepChange,
  ]);

  // 高质感 Canvas 动态分步烹饪教学模拟器渲染循环
  useEffect(() => {
    if (sourceMode !== 'canvas') return undefined;
    const canvas = stageCanvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let phase = 0;

    const renderFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(240, rect.width || 360);
      const cssH = Math.max(150, rect.height || 202);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (isPlaying) {
        phase += 0.045;
      }

      // 1. 深邃厨房剧场背景 + 顶部暖色聚光灯
      const bgGrad = ctx.createLinearGradient(0, 0, cssW, cssH);
      bgGrad.addColorStop(0, '#0F172A');
      bgGrad.addColorStop(0.52, '#182338');
      bgGrad.addColorStop(1, '#1E1B24');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cssW, cssH);

      const spotColor =
        visualProfile.heat === 'high'
          ? 'rgba(249, 115, 22, 0.24)'
          : visualProfile.heat === 'medium'
            ? 'rgba(245, 158, 11, 0.19)'
            : visualProfile.heat === 'low'
              ? 'rgba(56, 189, 248, 0.16)'
              : 'rgba(45, 212, 159, 0.15)';
      const spot = ctx.createRadialGradient(
        cssW * 0.5,
        cssH * 0.48,
        12,
        cssW * 0.5,
        cssH * 0.48,
        cssW * 0.48
      );
      spot.addColorStop(0, spotColor);
      spot.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 28; gx < cssW; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, cssH);
        ctx.stroke();
      }
      for (let gy = 28; gy < cssH; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cssW, gy);
        ctx.stroke();
      }

      const cx = cssW * 0.5;
      const vesselY = cssH * 0.56;
      const vesselR = Math.min(cssW * 0.24, cssH * 0.32);

      // 2. 灶火动效（非免开火步骤）
      if (visualProfile.heat !== 'off') {
        const flameCount =
          visualProfile.heat === 'high'
            ? 9
            : visualProfile.heat === 'medium'
              ? 7
              : 5;
        const baseFlameH =
          visualProfile.heat === 'high'
            ? 24
            : visualProfile.heat === 'medium'
              ? 17
              : 11;

        for (let i = 0; i < flameCount; i++) {
          const ratio = (i / (flameCount - 1)) * 2 - 1;
          const fx = cx + ratio * vesselR * 0.72;
          const flicker = isPlaying
            ? Math.sin(phase * 3.4 + i * 1.3) * 4.5 + Math.cos(phase * 2.1 + i) * 2
            : 0;
          const fh = Math.max(6, baseFlameH + flicker - Math.abs(ratio) * 5);
          const fy = vesselY + vesselR * 0.42;

          const fGrad = ctx.createLinearGradient(fx, fy + 8, fx, fy - fh);
          fGrad.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
          fGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.88)');
          fGrad.addColorStop(1, 'rgba(253, 224, 71, 0.15)');

          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.moveTo(fx - 7, fy + 8);
          ctx.quadraticCurveTo(fx - 4, fy - fh * 0.55, fx, fy - fh);
          ctx.quadraticCurveTo(fx + 4, fy - fh * 0.55, fx + 7, fy + 8);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 3. 中央厨具与对应场景动态（翻炒 / 炖煮 / 蒸烤 / 备料）
      if (visualProfile.scene === 'wok') {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + vesselR * 0.86, vesselY - 6);
        ctx.lineTo(cx + vesselR * 1.36, vesselY - 20);
        ctx.stroke();

        const wokGrad = ctx.createLinearGradient(cx, vesselY - 12, cx, vesselY + vesselR * 0.5);
        wokGrad.addColorStop(0, '#334155');
        wokGrad.addColorStop(1, '#0F172A');
        ctx.fillStyle = wokGrad;
        ctx.beginPath();
        ctx.arc(cx, vesselY - 10, vesselR, 0.12 * Math.PI, 0.88 * Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const colors = ['#F97316', '#FACC15', '#4ADE80', '#FB7185', '#FDBA74'];
        for (let i = 0; i < 8; i++) {
          const t = (phase * 1.15 + i * 0.78) % (Math.PI * 2);
          const hop = Math.abs(Math.sin(t)) * (vesselR * 0.55);
          const px = cx + Math.cos(t * 0.9 + i) * (vesselR * 0.58);
          const py = vesselY - 10 - hop;
          ctx.fillStyle = colors[i % colors.length];
          ctx.beginPath();
          ctx.arc(px, py, 3.6 + (i % 2) * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (visualProfile.scene === 'simmer' || visualProfile.scene === 'steam') {
        const potW = vesselR * 1.65;
        const potH = vesselR * 0.88;
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(cx - potW / 2, vesselY - potH * 0.45, potW, potH, [6, 6, 18, 18]);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle =
          visualProfile.scene === 'simmer'
            ? 'rgba(251, 146, 60, 0.45)'
            : 'rgba(125, 211, 252, 0.35)';
        ctx.fillRect(cx - potW / 2 + 5, vesselY - potH * 0.4, potW - 10, 8);

        for (let i = 0; i < 6; i++) {
          const prog = (phase * 0.45 + i * 0.19) % 1;
          const bx = cx + ((i - 2.5) / 3) * (potW * 0.42);
          const by = vesselY - potH * 0.38 - prog * 26;
          ctx.strokeStyle = `rgba(248, 250, 252, ${(1 - prog) * 0.65})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(bx, by, 2.2 + prog * 3.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        const boardW = vesselR * 1.85;
        const boardH = vesselR * 0.72;
        ctx.fillStyle = 'rgba(180, 130, 82, 0.28)';
        ctx.strokeStyle = 'rgba(217, 179, 130, 0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(cx - boardW / 2, vesselY - boardH / 2, boardW, boardH, 10);
        ctx.fill();
        ctx.stroke();

        const pulse = 1 + Math.sin(phase * 1.8) * 0.1;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, vesselY, vesselR * 0.44 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        const prepColors = ['#4ADE80', '#FB7185', '#FBBF24'];
        prepColors.forEach((col, idx) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(
            cx + (idx - 1) * (vesselR * 0.46),
            vesselY + Math.sin(phase * 2 + idx) * 2.5,
            6.5,
            0,
            Math.PI * 2
          );
          ctx.fill();
        });
      }

      // 4. 上升热气曲线
      if (visualProfile.heat !== 'off') {
        for (let s = 0; s < 3; s++) {
          const sx = cx + (s - 1) * (vesselR * 0.45);
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let y = 0; y <= 38; y += 6) {
            const waveX = sx + Math.sin(phase * 2 + y * 0.16 + s) * 6;
            const waveY = vesselY - vesselR * 0.48 - y;
            if (y === 0) ctx.moveTo(waveX, waveY);
            else ctx.lineTo(waveX, waveY);
          }
          ctx.stroke();
        }
      }

      ctx.restore();

      if (isPlaying) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [sourceMode, isPlaying, visualProfile, recipeArt]);

  // 快进 / 后退 N 秒（真控制内置实拍 MP4、本地 MP4 与分步动画模拟器）
  const seekBy = useCallback(
    (deltaSec: number) => {
      if (isNativeVideoMode && videoElRef.current) {
        const vid = videoElRef.current;
        const maxDur = Number.isFinite(vid.duration) ? vid.duration : 0;
        const target = Math.max(
          0,
          Math.min(maxDur || vid.currentTime + deltaSec, vid.currentTime + deltaSec)
        );
        vid.currentTime = target;
        setVideoTime(target);
        return;
      }

      if (sourceMode === 'bilibili') {
        flashStageToast(
          '📺',
          'B 站跨域播放器限制',
          '请切至「实拍 MP4」体验手势快进/暂停，或直接在播放器内拖动进度'
        );
        return;
      }

      setSimElapsed((prev) => {
        const next = prev + deltaSec;
        if (next >= simDuration && currentStep) {
          onAutoCompleteStep?.(currentStep.stepNumber);
          if (safeStepIdx < steps.length - 1) {
            onStepChange(safeStepIdx + 1);
            return 0;
          }
          return simDuration;
        }
        return Math.max(0, next);
      });
    },
    [
      isNativeVideoMode,
      sourceMode,
      flashStageToast,
      simDuration,
      currentStep,
      safeStepIdx,
      steps.length,
      onAutoCompleteStep,
      onStepChange,
    ]
  );

  // 调节音量（0 - 100%）
  const adjustVolume = useCallback(
    (delta: number) => {
      setVolume((prev) => {
        const next = Math.max(0, Math.min(100, prev + delta));
        playAudioCue('volume', next);
        return next;
      });
    },
    [playAudioCue]
  );

  // 烹饪手势完整绑定：张掌暂停 / 握拳播放 / 左挥下一步 / 右挥上一步 / 比耶+10s / 上下挥调音量 / 竖拇指启动语音计时
  const handleCookingGesture = useCallback(
    (event: GestureEvent) => {
      let feedbackLabel = event.meta.cookingActionLabel;

      switch (event.kind) {
        case 'open_palm':
          if (sourceMode === 'bilibili') {
            playAudioCue('gesture');
            feedbackLabel = 'B 站外链页内点按暂停';
            flashStageToast(
              '✋',
              '五指张开 · 跨域播放器提示',
              'B 站播放器受跨域限制，切「实拍 MP4」可手势真暂停'
            );
          } else {
            setIsPlaying(false);
            playAudioCue('gesture');
            feedbackLabel = '已暂停教学视频';
            flashStageToast('✋', '五指张开 · 暂停播放', '握拳即可恢复播放');
          }
          break;
        case 'fist':
          if (sourceMode === 'bilibili') {
            playAudioCue('gesture');
            feedbackLabel = 'B 站外链页内点按播放';
            flashStageToast(
              '✊',
              '握拳确认 · 跨域播放器提示',
              '左右挥手可切换步骤，竖大拇指可开启语音计时'
            );
          } else {
            setIsPlaying(true);
            playAudioCue('gesture');
            feedbackLabel = '已开始/继续播放';
            flashStageToast('✊', '握拳确认 · 继续播放', currentStep?.title ?? recipeName);
          }
          break;
        case 'swipe_left': {
          if (currentStep) {
            onAutoCompleteStep?.(currentStep.stepNumber);
          }
          const nextIdx = Math.min(steps.length - 1, safeStepIdx + 1);
          if (nextIdx !== safeStepIdx) {
            onStepChange(nextIdx);
            playAudioCue('step');
            const nextStep = steps[nextIdx];
            feedbackLabel = `已切换至第 ${nextIdx + 1} 步`;
            flashStageToast(
              '👈',
              `下一步 · 0${nextIdx + 1}`,
              nextStep?.title ?? '进入下一工序'
            );
          } else {
            playAudioCue('gesture');
            feedbackLabel = '已是最后一步';
            flashStageToast('👈', '已是最后一步', '准备装盘出锅吧');
          }
          break;
        }
        case 'swipe_right': {
          const prevIdx = Math.max(0, safeStepIdx - 1);
          if (prevIdx !== safeStepIdx) {
            onStepChange(prevIdx);
            playAudioCue('step');
            const prevStep = steps[prevIdx];
            feedbackLabel = `已返回第 ${prevIdx + 1} 步`;
            flashStageToast(
              '👉',
              `上一步 · 0${prevIdx + 1}`,
              prevStep?.title ?? '回看上一工序'
            );
          } else {
            playAudioCue('gesture');
            feedbackLabel = '已是第一步';
            flashStageToast('👉', '已是第一步', '当前位于起始工序');
          }
          break;
        }
        case 'victory':
          if (sourceMode === 'bilibili') {
            playAudioCue('gesture');
            feedbackLabel = 'B 站外链不支持跨域快进';
            flashStageToast(
              '✌️',
              '比耶手势 · B 站跨域限制',
              '切至「实拍 MP4」可手势真快进 +10 秒'
            );
          } else {
            seekBy(10);
            playAudioCue('gesture');
            feedbackLabel = '快进 10 秒';
            flashStageToast('✌️', '比耶手势 · 快进 10 秒', '已跳过 10 秒进度');
          }
          break;
        case 'swipe_up': {
          const targetVol = Math.min(100, volume + 15);
          setVolume(targetVol);
          playAudioCue('volume', targetVol);
          feedbackLabel = `音量 ${targetVol}%`;
          flashStageToast(
            '👆',
            `音量 +15% → ${targetVol}%`,
            sourceMode === 'bilibili'
              ? '已联动语音播报与系统提示音'
              : '联动语音播报与视频音量'
          );
          break;
        }
        case 'swipe_down': {
          const targetVol = Math.max(0, volume - 15);
          setVolume(targetVol);
          playAudioCue('volume', targetVol);
          feedbackLabel = `音量 ${targetVol}%`;
          flashStageToast(
            '👇',
            `音量 -15% → ${targetVol}%`,
            sourceMode === 'bilibili'
              ? '已联动语音播报与系统提示音'
              : '联动语音播报与视频音量'
          );
          break;
        }
        case 'thumb_up':
          onStartVoiceTimer();
          playAudioCue('timer');
          speakCurrentStep();
          feedbackLabel = '已启动本步语音计时';
          flashStageToast(
            '👍',
            '竖大拇指 · 语音计时启动',
            `倒计时 ${formatSec(timerSec)} · 正在语音播报`
          );
          break;
      }

      onGestureFeedback?.(event.kind, feedbackLabel);
    },
    [
      sourceMode,
      currentStep,
      flashStageToast,
      onAutoCompleteStep,
      onGestureFeedback,
      onStartVoiceTimer,
      onStepChange,
      playAudioCue,
      recipeName,
      safeStepIdx,
      seekBy,
      speakCurrentStep,
      steps,
      timerSec,
      volume,
    ]
  );

  const {
    status: gestureStatus,
    delegate,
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
    cooldownMs: 900,
    staticHoldFrames: 6,
    mirrorPreview: true,
    drawSkeleton: true,
  });

  // 当进入模拟降级模式时自动展开底部模拟手势条
  useEffect(() => {
    if (gestureEnabled && isSimulatedMode) {
      setShowSimStrip(true);
    }
  }, [gestureEnabled, isSimulatedMode]);

  const handleImportMp4 = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
    }
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);
    setLocalVideoName(file.name);
    setSourceMode('local-mp4');
    setVideoTime(0);
    setVideoDuration(0);
    setIsPlaying(true);
    flashStageToast('🎬', '已加载本地教学视频', file.name);
    e.target.value = '';
  };

  const handleModeSelect = (nextMode: VideoSourceMode) => {
    if (nextMode === 'local-mp4') {
      setSourceMode('local-mp4');
      if (!localVideoUrl) {
        fileInputRef.current?.click();
      } else {
        setIsPlaying(true);
      }
      return;
    }
    setSourceMode(nextMode);
    if (nextMode === 'builtin-mp4' || nextMode === 'canvas') {
      setIsPlaying(true);
    }
  };

  const activeElapsed = isNativeVideoMode ? videoTime : simElapsed;
  const activeDuration = isNativeVideoMode
    ? Math.max(1, videoDuration)
    : simDuration;
  const progressPct = Math.min(100, (activeElapsed / activeDuration) * 100);

  const handleProgressScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    if (isNativeVideoMode && videoElRef.current) {
      videoElRef.current.currentTime = nextSec;
      setVideoTime(nextSec);
    } else if (sourceMode === 'canvas') {
      setSimElapsed(nextSec);
    }
  };

  const toggleMute = () => {
    if (volume > 0) {
      setMutedBefore(volume);
      setVolume(0);
    } else {
      const restored = mutedBefore > 0 ? mutedBefore : 75;
      setVolume(restored);
      playAudioCue('volume', restored);
    }
  };

  const modeTabs: Array<{
    id: VideoSourceMode;
    label: string;
    hint: string;
    icon: React.ReactNode;
    available: boolean;
  }> = [
    {
      id: 'builtin-mp4',
      label: '实拍 MP4',
      hint: '内置实拍 MP4 · 手势全控',
      icon: <Video className="w-3 h-3 shrink-0" />,
      available: builtinMp4Videos.length > 0,
    },
    {
      id: 'bilibili',
      label: bilibiliVideos.length > 0 ? `B站教学(${bilibiliVideos.length})` : 'B站教学',
      hint: bilibiliVideos.length > 0 ? `GitHub 精选 ${bilibiliVideos.length} 条` : '站外搜索',
      icon: <Tv className="w-3 h-3 shrink-0" />,
      available: true,
    },
    {
      id: 'canvas',
      label: '分步动画',
      hint: '火候演示 · 分步动画',
      icon: <Flame className="w-3 h-3 shrink-0" />,
      available: true,
    },
    {
      id: 'local-mp4',
      label: localVideoUrl ? '本地 MP4✓' : '本地 MP4',
      hint: localVideoUrl ? '已导入本地视频' : '导入本地 MP4 文件',
      icon: <Upload className="w-3 h-3 shrink-0" />,
      available: true,
    },
  ];

  // 顶部 4 模式切换栏（窄屏竖屏下 4 列等分完整展示不被裁切）
  const renderSourceModeBar = () => (
    <div
      className="px-2 py-2 border-b space-y-1.5"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border)',
      }}
    >
      <div
        className="grid grid-cols-4 gap-1"
        role="tablist"
        aria-label="教学视频源切换"
      >
        {modeTabs.map((tab) => {
          const active = sourceMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.hint}
              disabled={!tab.available}
              onClick={() => handleModeSelect(tab.id)}
              className="px-1.5 py-1 text-[10px] font-semibold inline-flex items-center justify-center gap-1 min-w-0 whitespace-nowrap cursor-pointer transition-all disabled:opacity-40"
              style={{
                backgroundColor: active ? 'var(--brand)' : 'var(--bg-soft)',
                color: active ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-primary)',
                border: `1px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                borderRadius: 'var(--r-chip)',
              }}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* B 站教学模式下的多视频切换与 GitHub 来源标注 */}
      {sourceMode === 'bilibili' && activeBiliVideo && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 truncate max-w-full"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-strong)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              视频来源：GitHub {activeBiliVideo.sourceRepo} · {activeBiliVideo.bvid}
            </span>
            {bilibiliVideos.length > 1 && (
              <div className="flex items-center gap-1">
                {bilibiliVideos.map((bv, idx) => (
                  <button
                    key={bv.id}
                    type="button"
                    onClick={() => setSelectedBiliIdx(idx)}
                    className="px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor:
                        idx === selectedBiliIdx ? 'var(--brand)' : 'var(--bg-soft)',
                      color:
                        idx === selectedBiliIdx
                          ? 'var(--text-on-brand, #FFFFFF)'
                          : 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    教程 {idx + 1} · {bv.author}
                  </button>
                ))}
              </div>
            )}
          </div>
          <a
            href={activeBiliVideo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 underline"
            style={{ color: 'var(--brand)' }}
          >
            <span>在 B 站打开</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      )}

      {/* 实拍 MP4 模式下的视频信息提示 */}
      {sourceMode === 'builtin-mp4' && activeBuiltinMp4 && (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
            🎬 {activeBuiltinMp4.title}（{activeBuiltinMp4.durationLabel} · 循环实拍 · 无音轨静默，音量联动语音播报）
          </span>
          {builtinMp4Videos.length > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              {builtinMp4Videos.map((mv, idx) => (
                <button
                  key={mv.id}
                  type="button"
                  onClick={() => setSelectedMp4Idx(idx)}
                  className="px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      idx === selectedMp4Idx ? 'var(--brand)' : 'var(--bg-soft)',
                    color:
                      idx === selectedMp4Idx
                        ? 'var(--text-on-brand, #FFFFFF)'
                        : 'var(--text-secondary)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  片段 {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  // 主视频舞台（横屏/竖屏共享）
  const renderVideoViewport = () => (
    <div
      className={`relative overflow-hidden select-none ${
        isLandscape ? 'flex-1 min-h-[210px]' : 'w-full aspect-video'
      }`}
      style={{
        backgroundColor: '#0F172A',
        borderRadius: isLandscape ? 'var(--r-media)' : undefined,
      }}
    >
      {/* 隐藏本地视频文件选择器 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleImportMp4}
        className="hidden"
      />

      {/* 模式 A & D：真实 <video>（内置实拍 MP4 或导入本地 MP4，手势 100% 真控） */}
      {isNativeVideoMode && activeVideoSrc && (
        <video
          key={activeVideoSrc}
          ref={videoElRef}
          src={activeVideoSrc}
          loop={sourceMode === 'builtin-mp4'}
          muted={sourceMode === 'builtin-mp4' ? true : volume === 0}
          playsInline
          autoPlay
          onLoadedMetadata={(e) => {
            setVideoDuration(e.currentTarget.duration || 0);
            e.currentTarget.volume = Math.max(0, Math.min(1, volume / 100));
            e.currentTarget.muted =
              sourceMode === 'builtin-mp4' ? true : volume === 0;
          }}
          onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            if (sourceMode !== 'builtin-mp4') setIsPlaying(false);
          }}
          onClick={() => setIsPlaying((p) => !p)}
          className="w-full h-full object-cover bg-black cursor-pointer"
        />
      )}

      {/* 模式 D 未选文件时的上传引导卡 */}
      {sourceMode === 'local-mp4' && !localVideoUrl && (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-4 text-center bg-slate-900">
          <Upload className="w-7 h-7 text-sky-400" />
          <div className="space-y-1">
            <div className="text-xs font-bold text-white">
              导入手机或电脑本地 MP4 教学视频
            </div>
            <div className="text-[10px] text-slate-300">
              导入后支持 MediaPipe 隔空手势真控播放、暂停、快进 ±10 秒与音量
            </div>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            style={{
              backgroundColor: 'var(--brand)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            选择视频文件
          </button>
        </div>
      )}

      {/* 模式 B：B站教学（GitHub zjc17/cook.zhangjc.tech 精选外链播放器） */}
      {sourceMode === 'bilibili' && (
        activeBiliVideo?.bvid ? (
          <iframe
            key={activeBiliVideo.bvid}
            src={getBilibiliEmbedUrl(activeBiliVideo.bvid)}
            title={`${recipeName} - ${activeBiliVideo.title}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="no-referrer"
            className="w-full h-full border-0 bg-black"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-4 text-center bg-slate-900">
            <Tv className="w-7 h-7 text-sky-400" />
            <div className="space-y-1 max-w-[280px]">
              <div className="text-xs font-bold text-white">
                GitHub 精选库暂无「{recipeName}」专属 BV 号
              </div>
              <div className="text-[10px] text-slate-300">
                可切回「实拍 MP4」体验手势全控跟做，或直接去 B 站搜索相关教程
              </div>
            </div>
            <div className="flex items-center gap-2">
              {builtinMp4Videos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSourceMode('builtin-mp4')}
                  className="px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                  style={{
                    backgroundColor: 'var(--brand)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  切到实拍 MP4
                </button>
              )}
              <a
                href={`https://search.bilibili.com/all?keyword=${encodeURIComponent(recipeName)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-[11px] font-semibold text-slate-100 bg-slate-800 border border-slate-600 inline-flex items-center gap-1"
                style={{ borderRadius: 'var(--r-btn)' }}
              >
                <span>B 站搜索</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )
      )}

      {/* 模式 C：内置高质感 Canvas 分步烹饪教学视频模拟器 */}
      {sourceMode === 'canvas' && (
        <canvas
          ref={stageCanvasRef}
          onClick={() => setIsPlaying((p) => !p)}
          className="w-full h-full block cursor-pointer"
        />
      )}

      {/* 顶部悬浮信息条：状态徽标 + 本地 MP4 更换 + 手势与横竖屏按钮 */}
      <div className="absolute top-2 inset-x-2 z-10 flex items-center justify-between gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1.5 min-w-0 pointer-events-auto">
          <span
            className="px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 truncate"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.76)',
              color: '#F8FAFC',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              borderRadius: 'var(--r-chip)',
              backdropFilter: 'blur(8px)',
            }}
          >
            {sourceMode === 'builtin-mp4' && (
              <>
                <Video className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate max-w-[140px]">
                  实拍 MP4 · 手势全控
                </span>
              </>
            )}
            {sourceMode === 'bilibili' && (
              <>
                <Tv className="w-3 h-3 text-sky-400 shrink-0" />
                <span className="truncate max-w-[150px]">
                  {activeBiliVideo?.bvid ?? 'B站教学'}
                </span>
              </>
            )}
            {sourceMode === 'local-mp4' && (
              <>
                <Film className="w-3 h-3 text-sky-400 shrink-0" />
                <span className="truncate max-w-[120px]">
                  {localVideoName ?? '本地 MP4'}
                </span>
              </>
            )}
            {sourceMode === 'canvas' && (
              <>
                <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                <span>
                  {visualProfile.heatLabel} · {visualProfile.actionLabel}
                </span>
              </>
            )}
          </span>

          {sourceMode === 'local-mp4' && localVideoUrl && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'rgba(30, 41, 59, 0.82)',
                color: '#F8FAFC',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              <Upload className="w-2.5 h-2.5" />
              更换视频
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleGesture}
            aria-label={gestureEnabled ? '关闭隔空手势' : '开启隔空手势'}
            className="px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: gestureEnabled
                ? 'var(--brand)'
                : 'rgba(15, 23, 42, 0.72)',
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Hand className="w-3 h-3" />
            <span>{gestureEnabled ? '手势已开' : '隔空手势'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLandscape}
            aria-label={isLandscape ? '退出横屏模式' : '切换横屏沉浸观看'}
            title={isLandscape ? '切换竖屏' : '切换横屏'}
            className="w-7 h-7 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.72)',
              color: '#F8FAFC',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            {isLandscape ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 右上角实时 21 关键点骨架画中画（手势开启时渲染；折叠仍保留 video 节点维持识别） */}
      {gestureEnabled && (
        <div
          className="absolute top-11 right-2 z-20 overflow-hidden transition-all"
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
                ? `${delegate ?? 'AI'} ${fps > 0 ? `${fps}fps` : ''}`
                : gestureStatus === 'loading'
                  ? loadingPercent > 0
                    ? `加载 ${loadingPercent}%`
                    : '模型加载中'
                  : '模拟兜底'}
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
                      ? `加载模型 ${loadingPercent}%`
                      : loadingLabel || '加载模型中'}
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
                  {loadingPercent > 0 ? `加载模型 ${loadingPercent}%` : '启动中…'}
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

      {/* 中央手势触发实时大字提示 */}
      {stageToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4"
        >
          <div
            className="animate-zf-pop px-3.5 py-2 flex items-center gap-2.5 text-left"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.86)',
              color: '#F8FAFC',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              borderRadius: 'var(--r-card)',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 12px 30px rgba(0, 0, 0, 0.45)',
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

      {/* 底部大字步骤字幕 + 风险提醒 + 播放控制条（B站模式下隐藏遮挡层，让出官方播放器控件） */}
      {sourceMode !== 'bilibili' && (
        <div
          className="absolute bottom-0 inset-x-0 z-10 px-2.5 pb-2 pt-6 space-y-1.5"
          style={{
            background:
              'linear-gradient(180deg, rgba(15,23,42,0) 0%, rgba(15,23,42,0.78) 45%, rgba(15,23,42,0.95) 100%)',
          }}
        >
          {!isLandscape && currentStep && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="zf-num px-1.5 py-0.5 text-[10px] font-bold bg-sky-500/25 text-sky-200 rounded">
                    STEP {String(currentStep.stepNumber).padStart(2, '0')}/
                    {String(steps.length).padStart(2, '0')}
                  </span>
                  <span className="text-xs font-bold text-white truncate">
                    {currentStep.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={speakCurrentStep}
                  className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 bg-white/10 rounded cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  {isSpeaking ? '朗读中' : '语音朗读'}
                </button>
              </div>

              <p className="text-[11px] leading-snug text-slate-100/95 line-clamp-2">
                {currentStep.detail}
              </p>

              {currentStep.warning && (
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 bg-red-500/25 border border-red-400/40 rounded">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span className="truncate">{currentStep.warning}</span>
                </div>
              )}
            </div>
          )}

          {/* 进度条 */}
          <div className="flex items-center gap-2">
            <span className="zf-num text-[10px] text-slate-300 shrink-0">
              {formatSec(activeElapsed)}
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                aria-label="教学视频进度"
                min={0}
                max={activeDuration}
                step={0.5}
                value={Math.min(activeElapsed, activeDuration)}
                onChange={handleProgressScrub}
                className="w-full h-1.5 accent-sky-400 cursor-pointer"
              />
            </div>
            <span className="zf-num text-[10px] text-slate-300 shrink-0">
              {formatSec(activeDuration)}
            </span>
          </div>

          {/* 播放/快退/快进/切步/音量控制行 */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onStepChange(Math.max(0, safeStepIdx - 1))}
                disabled={safeStepIdx <= 0}
                aria-label="上一步"
                className="w-7 h-7 flex items-center justify-center rounded text-white bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => seekBy(-10)}
                aria-label="后退 10 秒"
                className="w-7 h-7 flex items-center justify-center rounded text-white bg-white/10 cursor-pointer"
              >
                <Rewind className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? '暂停播放' : '开始播放'}
                className="w-8 h-7 flex items-center justify-center rounded text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                aria-label="快进 10 秒"
                className="w-7 h-7 flex items-center justify-center rounded text-white bg-white/10 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (currentStep) onAutoCompleteStep?.(currentStep.stepNumber);
                  onStepChange(Math.min(steps.length - 1, safeStepIdx + 1));
                }}
                disabled={safeStepIdx >= steps.length - 1}
                aria-label="下一步"
                className="w-7 h-7 flex items-center justify-center rounded text-white bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 真实音量条（0–100% 联动语音与提示音） */}
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={volume === 0 ? '取消静音' : '静音'}
                className="w-6 h-6 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
              >
                {volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                )}
              </button>
              <input
                type="range"
                aria-label="视频与语音音量"
                min={0}
                max={100}
                step={5}
                value={volume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolume(next);
                }}
                onMouseUp={() => playAudioCue('volume')}
                onTouchEnd={() => playAudioCue('volume')}
                className="w-16 sm:w-20 h-1 accent-sky-400 cursor-pointer"
              />
              <span className="zf-num text-[10px] font-semibold text-slate-200 w-7 text-right shrink-0">
                {volume}%
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // 模拟手势兜底快捷按钮组
  const renderSimulationButtons = (compact: boolean) => (
    <div className={compact ? 'grid grid-cols-2 gap-1' : 'grid grid-cols-4 gap-1.5'}>
      {HAND_GESTURE_LIST.map((kind) => {
        const meta = GESTURE_META[kind];
        return (
          <button
            key={kind}
            type="button"
            onClick={() => triggerSimulatedGesture(kind)}
            className="px-1.5 py-1.5 flex items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
            title={`${meta.name} → ${meta.cookingActionLabel}`}
          >
            <span className="text-xs leading-none">{meta.emoji}</span>
            <span className="truncate">
              {compact
                ? meta.cookingActionLabel
                : `${meta.shortLabel}·${meta.cookingActionLabel.slice(0, 4)}`}
            </span>
          </button>
        );
      })}
    </div>
  );

  // 横屏沉浸分栏布局（适配手机横屏 844×390 与桌面横屏画框，零裁切）
  if (isLandscape) {
    return (
      <section
        aria-label={`${recipeName} 横屏烹饪教学播放器`}
        className="zf-card p-2.5 flex flex-row gap-2.5 h-full min-h-[260px] overflow-hidden"
      >
        <div className="flex-1 min-w-0 h-full flex flex-col gap-1.5 overflow-hidden">
          {renderSourceModeBar()}
          {renderVideoViewport()}
        </div>

        {/* 横屏右侧随厨信息 & 语音计时 & 隔空手势兜底栏 */}
        <div className="w-[236px] shrink-0 flex flex-col justify-between gap-2 overflow-y-auto no-scrollbar">
          {/* 当前步骤大字提示 */}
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
                STEP {String(currentStep?.stepNumber ?? 1).padStart(2, '0')}/
                {String(steps.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={speakCurrentStep}
                className="inline-flex items-center gap-1 text-[10px] font-semibold cursor-pointer"
                style={{ color: 'var(--brand)' }}
              >
                <Volume2 className="w-3 h-3" />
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
              <Timer className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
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
              className="px-2.5 py-1 text-[10px] font-semibold cursor-pointer"
              style={{
                backgroundColor: timerRunning ? 'var(--accent-soft)' : 'var(--brand)',
                color: timerRunning
                  ? 'var(--accent)'
                  : 'var(--text-on-brand, #FFFFFF)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {timerRunning ? '暂停计时' : '语音计时'}
            </button>
          </div>

          {/* 模拟兜底快捷区 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span
                className="text-[10px] font-semibold inline-flex items-center gap-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Sparkles className="w-3 h-3" style={{ color: 'var(--brand)' }} />
                手势快捷模拟
              </span>
              <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                {gestureEnabled
                  ? gestureStatus === 'active'
                    ? '实时追踪中'
                    : gestureStatus === 'loading'
                      ? loadingPercent > 0
                        ? `加载 ${loadingPercent}%`
                        : '加载中'
                      : '模拟兜底'
                  : '点击直触'}
              </span>
            </div>
            {renderSimulationButtons(true)}
          </div>
        </div>
      </section>
    );
  }

  // 竖屏标准教学播放器布局
  return (
    <section
      aria-label={`${recipeName} 分步教学视频播放器`}
      className="zf-card overflow-hidden"
    >
      {renderSourceModeBar()}
      {renderVideoViewport()}

      {/* 播放器下方随厨功能条：B站跨域手势提示 + 步进胶囊 + 语音计时 + 隔空手势/模拟兜底开关 */}
      <div
        className="px-3 py-2.5 space-y-2 border-t"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
        }}
      >
        {sourceMode === 'bilibili' && (
          <div
            className="px-2.5 py-1.5 text-[10px] leading-snug flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <span>
              B 站跨域播放器中，隔空手势仍可控制<strong>切步（左右挥）· 语音计时（竖拇指）· 音量提示（上下挥）</strong>；如需手势全控视频进度可切回「实拍 MP4」。
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          {/* 语音计时胶囊与步骤微调 */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={timerRunning ? onPauseTimer : onStartVoiceTimer}
              className="px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: timerRunning
                  ? 'var(--brand)'
                  : 'var(--brand-soft)',
                color: timerRunning
                  ? 'var(--text-on-brand, #FFFFFF)'
                  : 'var(--brand-strong)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              <Timer className="w-3.5 h-3.5" />
              <span className="zf-num">{formatSec(timerSec)}</span>
              <span>{timerRunning ? '暂停' : '语音计时'}</span>
            </button>

            <button
              type="button"
              onClick={() => adjustVolume(15)}
              aria-label="快速调高音量"
              className="px-2 py-1 text-[10px] font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              音量+ ({volume}%)
            </button>

            {sourceMode === 'bilibili' && currentStep && (
              <button
                type="button"
                onClick={speakCurrentStep}
                className="px-2 py-1 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--brand)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                <Volume2 className="w-3 h-3" />
                <span>{isSpeaking ? '朗读中' : '播报本步'}</span>
              </button>
            )}
          </div>

          {/* 模拟手势兜底展开切换 */}
          <button
            type="button"
            onClick={() => setShowSimStrip((v) => !v)}
            className="px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: showSimStrip ? 'var(--brand-soft)' : 'var(--bg-soft)',
              color: showSimStrip ? 'var(--brand-strong)' : 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Sparkles className="w-3 h-3" />
            <span>{showSimStrip ? '收起模拟手势' : '模拟手势兜底'}</span>
          </button>
        </div>

        {/* 进度段指示器（点击快速切步） */}
        {steps.length > 1 && (
          <div className="flex items-center gap-1" role="tablist" aria-label="步骤切换进度">
            {steps.map((s, idx) => {
              const isCurrent = idx === safeStepIdx;
              const isPast = idx < safeStepIdx;
              return (
                <button
                  key={s.stepNumber}
                  type="button"
                  onClick={() => onStepChange(idx)}
                  aria-label={`跳至第 ${s.stepNumber} 步：${s.title}`}
                  className="h-1.5 flex-1 rounded-full cursor-pointer transition-all"
                  style={{
                    backgroundColor: isCurrent
                      ? 'var(--brand)'
                      : isPast
                        ? 'var(--success)'
                        : 'var(--border)',
                  }}
                />
              );
            })}
          </div>
        )}

        {/* 手势模型加载中提示（摄像头已先呈现，支持一键跳过等待进入模拟手势） */}
        {gestureEnabled && gestureStatus === 'loading' && (
          <div
            className="px-2.5 py-1.5 text-[10px] flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <span className="truncate">
              {cameraReady
                ? `摄像头画面已就绪，${loadingLabel || '正在加载手势模型'}${loadingPercent > 0 ? ` (${loadingPercent}%)` : ''}`
                : `${loadingLabel || '正在并行启动摄像头与手势模型'}${loadingPercent > 0 ? ` (${loadingPercent}%)` : ''}`}
            </span>
            <button
              type="button"
              onClick={() => {
                switchToSimulated();
                setShowSimStrip(true);
              }}
              className="shrink-0 font-bold underline cursor-pointer"
              style={{ color: 'var(--brand)' }}
            >
              跳过等待
            </button>
          </div>
        )}

        {/* 手势异常 / 弱光降级提示 */}
        {gestureEnabled && isSimulatedMode && errorMessage && (
          <div
            className="px-2.5 py-1.5 text-[10px] flex items-center justify-between gap-2"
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
              className="shrink-0 font-bold underline cursor-pointer"
            >
              重试
            </button>
          </div>
        )}

        {/* 展开：无摄像头 / 弱光一键模拟手势条 */}
        {showSimStrip && (
          <div
            className="pt-2 border-t space-y-1.5"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between text-[10px]">
              <span style={{ color: 'var(--text-secondary)' }} className="font-semibold">
                隔空手势指令（支持摄像头实时识别 / 无摄像头一键模拟）
              </span>
              <span className="zf-num" style={{ color: 'var(--text-muted)' }}>
                {Math.round(progressPct)}%
              </span>
            </div>
            {renderSimulationButtons(false)}
          </div>
        )}
      </div>
    </section>
  );
};
