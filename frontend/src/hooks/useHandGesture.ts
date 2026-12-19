import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GESTURE_META,
  HandGestureEngine,
  drawHandSkeleton,
  type GestureEvent,
  type HandDelegateMode,
  type HandGestureKind,
  type HandLandmarkPoint,
  type PendingPoseState,
} from '../services/handGestureEngine';

export type HandGestureStatus =
  | 'idle'
  | 'loading'
  | 'active'
  | 'fallback'
  | 'error';

export interface UseHandGestureOptions {
  /** 是否开启手势识别 */
  enabled: boolean;
  /** 识别到真实或模拟手势时的回调 */
  onGesture?: (event: GestureEvent) => void;
  /** 触发冷却时间（毫秒），默认 900 */
  cooldownMs?: number;
  /** 静态手势连续确认帧数，默认 6 */
  staticHoldFrames?: number;
  /** 前置摄像头镜像预览，默认 true */
  mirrorPreview?: boolean;
  /** 是否自动在 canvasRef 上绘制 21 关键点骨架，默认 true */
  drawSkeleton?: boolean;
  /** 是否将 landmarks 同步到 React state（默认 false，避免无消费方时高频重渲染） */
  syncLandmarks?: boolean;
}

export interface UseHandGestureReturn {
  status: HandGestureStatus;
  delegate: HandDelegateMode | null;
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  handDetected: boolean;
  landmarks: HandLandmarkPoint[] | null;
  lastGesture: GestureEvent | null;
  confidence: number;
  pendingPose: PendingPoseState | null;
  fps: number;
  errorMessage: string | null;
  isSimulatedMode: boolean;
  loadingPercent: number;
  loadingLabel: string;
  cameraReady: boolean;
  triggerSimulatedGesture: (kind: HandGestureKind) => void;
  retryCamera: () => void;
  switchToSimulated: () => void;
}

const CAMERA_TIMEOUT_MS = 8_000;
const VIDEO_METADATA_TIMEOUT_MS = 2_500;
const MIN_INFER_INTERVAL_MS = 55; // ~18 FPS 限频，兼顾流畅度与移动端功耗
const MODEL_SLOW_FALLBACK_MSG =
  '网络加载较慢，已先开启模拟手势（点重试可再次加载真实模型）';

function stopStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // 忽略关闭轨道异常
    }
  }
}

async function acquireCameraWithTimeout(
  isCancelled: () => boolean
): Promise<MediaStream> {
  const requestStream = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
    } catch (firstErr) {
      if (
        firstErr &&
        typeof firstErr === 'object' &&
        'name' in firstErr &&
        [
          'NotAllowedError',
          'PermissionDeniedError',
          'NotFoundError',
          'DevicesNotFoundError',
        ].includes(String((firstErr as { name?: string }).name))
      ) {
        throw firstErr;
      }
      // 降级基础视频约束再尝试一次
      return await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }
  };

  return await new Promise<MediaStream>((resolve, reject) => {
    let settled = false;
    const timerId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('CAMERA_TIMEOUT'));
    }, CAMERA_TIMEOUT_MS);

    requestStream().then(
      (stream) => {
        window.clearTimeout(timerId);
        if (settled || isCancelled()) {
          stopStreamTracks(stream);
          if (!settled) {
            settled = true;
            reject(new Error('CAMERA_CANCELLED'));
          }
          return;
        }
        settled = true;
        resolve(stream);
      },
      (err) => {
        window.clearTimeout(timerId);
        if (settled) return;
        settled = true;
        reject(err);
      }
    );
  });
}

async function ensureVideoPlaying(
  videoEl: HTMLVideoElement,
  isCancelled: () => boolean
): Promise<boolean> {
  try {
    await videoEl.play();
    if (videoEl.readyState >= 2) return true;
  } catch {
    // 移动端浏览器在 metadata 加载前可能拒绝 play()，下面监听 loadedmetadata 重试
  }

  if (isCancelled()) return false;

  await new Promise<void>((resolve) => {
    if (videoEl.readyState >= 2) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timerId);
      videoEl.removeEventListener('loadedmetadata', onReady);
      videoEl.removeEventListener('canplay', onReady);
      resolve();
    };
    const onReady = () => finish();
    const timerId = window.setTimeout(finish, VIDEO_METADATA_TIMEOUT_MS);
    videoEl.addEventListener('loadedmetadata', onReady, { once: true });
    videoEl.addEventListener('canplay', onReady, { once: true });
  });

  if (isCancelled()) return false;

  if (videoEl.paused) {
    try {
      await videoEl.play();
    } catch {
      return videoEl.readyState >= 2;
    }
  }
  return !isCancelled();
}

function classifyMediaError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return '当前非 HTTPS / 本地安全环境，已自动切换模拟演示模式';
  }
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: string }).name);
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return '未授予摄像头权限，已切换无摄像头模拟演示模式';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return '未检测到可用摄像头，已切换无摄像头模拟演示模式';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '摄像头正被其他应用占用，已切换模拟演示模式';
    }
    if (name === 'OverconstrainedError') {
      return '摄像头分辨率不匹配，已切换模拟演示模式';
    }
  }
  return '摄像头或视觉模型初始化受限，已无缝切入模拟演示模式';
}

export function useHandGesture(
  options: UseHandGestureOptions
): UseHandGestureReturn {
  const {
    enabled,
    onGesture,
    cooldownMs = 900,
    staticHoldFrames = 6,
    mirrorPreview = true,
    drawSkeleton = true,
    syncLandmarks = false,
  } = options;

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const engineRef = useRef<HandGestureEngine | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runTokenRef = useRef(0);
  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;
  const mirrorPreviewRef = useRef(mirrorPreview);
  mirrorPreviewRef.current = mirrorPreview;
  const drawSkeletonRef = useRef(drawSkeleton);
  drawSkeletonRef.current = drawSkeleton;
  const syncLandmarksRef = useRef(syncLandmarks);
  syncLandmarksRef.current = syncLandmarks;

  const [status, setStatus] = useState<HandGestureStatus>('idle');
  const [delegate, setDelegate] = useState<HandDelegateMode | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [landmarks, setLandmarks] = useState<HandLandmarkPoint[] | null>(null);
  const [lastGesture, setLastGesture] = useState<GestureEvent | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [pendingPose, setPendingPose] = useState<PendingPoseState | null>(null);
  const [fps, setFps] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadingPercent, setLoadingPercent] = useState(0);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);

  // 动态同步手势参数至已初始化引擎，避免变更选项时重启摄像头
  useEffect(() => {
    engineRef.current?.updateOptions({
      cooldownMs,
      staticHoldFrames,
      mirrorX: mirrorPreview,
    });
  }, [cooldownMs, staticHoldFrames, mirrorPreview]);

  const stopCameraAndLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    stopStreamTracks(streamRef.current);
    streamRef.current = null;

    const videoEl = videoRef.current;
    if (videoEl) {
      try {
        videoEl.pause();
      } catch {
        // 忽略
      }
      videoEl.srcObject = null;
    }

    const canvasEl = canvasRef.current;
    if (canvasEl) {
      const ctx = canvasEl.getContext('2d');
      ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }

    engineRef.current?.reset();
  }, []);

  const triggerSimulatedGesture = useCallback((kind: HandGestureKind) => {
    const event: GestureEvent = {
      kind,
      confidence: 1,
      timestamp: Date.now(),
      isSimulated: true,
      meta: GESTURE_META[kind],
    };
    setLastGesture(event);
    setConfidence(1);
    setPendingPose(null);
    onGestureRef.current?.(event);
  }, []);

  const retryCamera = useCallback(() => {
    setRetrySeed((n) => n + 1);
  }, []);

  const switchToSimulated = useCallback(() => {
    runTokenRef.current += 1;
    stopCameraAndLoop();
    setCameraReady(false);
    setLoadingPercent(0);
    setLoadingLabel('');
    setHandDetected(false);
    setLandmarks(null);
    setPendingPose(null);
    setFps(0);
    setStatus('fallback');
    setErrorMessage('已切换至模拟手势（点重试可再次加载真实模型）');
  }, [stopCameraAndLoop]);

  useEffect(() => {
    const token = ++runTokenRef.current;

    if (!enabled) {
      stopCameraAndLoop();
      setStatus('idle');
      setCameraReady(false);
      setLoadingPercent(0);
      setLoadingLabel('');
      setHandDetected(false);
      setLandmarks(null);
      setPendingPose(null);
      setFps(0);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    let pipelineAborted = false;
    const isStale = () => pipelineAborted || cancelled || runTokenRef.current !== token;

    const abortToFallback = (msg: string) => {
      if (isStale()) return;
      pipelineAborted = true;
      stopCameraAndLoop();
      setCameraReady(false);
      setLoadingPercent(0);
      setLoadingLabel('');
      setStatus('fallback');
      setErrorMessage(msg);
    };

    const startPipeline = async () => {
      stopCameraAndLoop();
      setStatus('loading');
      setCameraReady(false);
      setLoadingPercent(5);
      setLoadingLabel('正在启动摄像头与模型…');
      setErrorMessage(null);
      setHandDetected(false);
      setLandmarks(null);
      setPendingPose(null);

      // 1. 检测浏览器摄像头能力
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        abortToFallback('当前浏览器不支持摄像头接口，已自动进入模拟演示模式');
        return;
      }

      // 2. 初始化引擎实例，并与摄像头申请完全并行启动
      if (!engineRef.current) {
        engineRef.current = new HandGestureEngine({
          cooldownMs,
          staticHoldFrames,
          mirrorX: mirrorPreviewRef.current,
        });
      } else {
        engineRef.current.updateOptions({
          cooldownMs,
          staticHoldFrames,
          mirrorX: mirrorPreviewRef.current,
        });
      }

      const cameraPromise = acquireCameraWithTimeout(isStale).then(
        async (stream) => {
          if (isStale()) {
            stopStreamTracks(stream);
            return false;
          }

          streamRef.current = stream;

          const videoEl = videoRef.current;
          if (videoEl) {
            videoEl.srcObject = stream;
            videoEl.playsInline = true;
            videoEl.muted = true;
            await ensureVideoPlaying(videoEl, isStale);
          }

          if (isStale()) {
            stopCameraAndLoop();
            return false;
          }

          setCameraReady(true);
          return true;
        },
        (mediaErr) => {
          if (mediaErr instanceof Error && mediaErr.message === 'CAMERA_CANCELLED') {
            return false;
          }
          const msg =
            mediaErr instanceof Error && mediaErr.message === 'CAMERA_TIMEOUT'
              ? '摄像头启动超时，已自动切换模拟演示模式'
              : classifyMediaError(mediaErr);
          abortToFallback(msg);
          return false;
        }
      );

      const modelPromise = engineRef.current
        .init((info) => {
          if (isStale()) return;
          setLoadingPercent(info.percent);
          setLoadingLabel(info.label);
        })
        .catch(() => {
          abortToFallback(MODEL_SLOW_FALLBACK_MSG);
          return null;
        });

      const [cameraOk, usedDelegate] = await Promise.all([
        cameraPromise,
        modelPromise,
      ]);

      if (!cameraOk || !usedDelegate || isStale()) {
        return;
      }

      setDelegate(usedDelegate);
      setLoadingPercent(100);
      setLoadingLabel('手势引擎已就绪');
      setStatus('active');

      // 4. 启动限频（~18 FPS）+ 视频帧去重的实时推理循环
      let frameCount = 0;
      let fpsWindowStart = performance.now();
      let lastInferAt = 0;
      let lastVideoTime = -1;
      let prevDetected = false;
      let prevPendingKey = '';
      let lastLandmarksSyncAt = 0;

      const tick = (nowMs: number) => {
        if (cancelled || runTokenRef.current !== token) return;

        const video = videoRef.current;
        const engine = engineRef.current;

        if (
          video &&
          engine &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          nowMs - lastInferAt >= MIN_INFER_INTERVAL_MS
        ) {
          const curTime = video.currentTime;
          const isDuplicateFrame = curTime > 0 && curTime === lastVideoTime;
          if (!isDuplicateFrame) {
            lastInferAt = nowMs;
            if (curTime > 0) lastVideoTime = curTime;

            const detection = engine.detectForVideo(video, nowMs);

            // 实时绘制 21 关键点与骨骼连线（不触发 React 重渲染）
            if (drawSkeletonRef.current && canvasRef.current) {
              const canvas = canvasRef.current;
              const targetW = video.videoWidth || 320;
              const targetH = video.videoHeight || 240;
              if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
              }
              const ctx = canvas.getContext('2d');
              if (ctx) {
                drawHandSkeleton(ctx, detection.landmarks, targetW, targetH, {
                  mirrorX: mirrorPreviewRef.current,
                  glow: false,
                });
              }
            }

            if (detection.handDetected !== prevDetected) {
              prevDetected = detection.handDetected;
              setHandDetected(detection.handDetected);
              if (!detection.handDetected && syncLandmarksRef.current) {
                setLandmarks(null);
              }
            }

            if (
              syncLandmarksRef.current &&
              detection.landmarks &&
              nowMs - lastLandmarksSyncAt > 120
            ) {
              lastLandmarksSyncAt = nowMs;
              setLandmarks(detection.landmarks);
            }

            const pendingKey = detection.pendingPose
              ? `${detection.pendingPose.kind}:${Math.round(
                  detection.pendingPose.progress * 5
                )}`
              : '';
            if (pendingKey !== prevPendingKey) {
              prevPendingKey = pendingKey;
              setPendingPose(detection.pendingPose);
            }

            if (detection.triggeredGesture) {
              setLastGesture(detection.triggeredGesture);
              setConfidence(detection.triggeredGesture.confidence);
              onGestureRef.current?.(detection.triggeredGesture);
            }

            frameCount += 1;
            if (nowMs - fpsWindowStart >= 800) {
              const computedFps = Math.round(
                (frameCount * 1000) / (nowMs - fpsWindowStart)
              );
              setFps(computedFps);
              frameCount = 0;
              fpsWindowStart = nowMs;
            }
          }
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    };

    void startPipeline().catch(() => {
      if (!cancelled && runTokenRef.current === token) {
        stopCameraAndLoop();
        setStatus('error');
        setErrorMessage('手势模块遇到异常，可使用下方模拟手势继续体验');
      }
    });

    return () => {
      cancelled = true;
      stopCameraAndLoop();
    };
    // cooldownMs / staticHoldFrames / mirrorPreview 通过轻量 effect 动态同步，不重启摄像头
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, retrySeed, stopCameraAndLoop]);

  // 组件卸载时彻底释放 MediaPipe 底层资源
  useEffect(() => {
    return () => {
      stopCameraAndLoop();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [stopCameraAndLoop]);

  return {
    status,
    delegate,
    videoRef,
    canvasRef,
    handDetected,
    landmarks,
    lastGesture,
    confidence,
    pendingPose,
    fps,
    errorMessage,
    isSimulatedMode: status === 'fallback' || status === 'error',
    loadingPercent,
    loadingLabel,
    cameraReady,
    triggerSimulatedGesture,
    retryCamera,
    switchToSimulated,
  };
}
