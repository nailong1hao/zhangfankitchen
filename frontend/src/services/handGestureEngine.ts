import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

/**
 * 支持的 8 类核心隔空手势
 */
export type HandGestureKind =
  | 'open_palm'
  | 'fist'
  | 'swipe_left'
  | 'swipe_right'
  | 'swipe_up'
  | 'swipe_down'
  | 'victory'
  | 'thumb_up';

export type HandDelegateMode = 'GPU' | 'CPU';

export type InitProgressStage = 'wasm' | 'model' | 'warmup';

export interface InitProgressInfo {
  stage: InitProgressStage;
  percent: number;
  label: string;
}

export type InitProgressCallback = (info: InitProgressInfo) => void;

const DEFAULT_WASM_ROOT_PATH = '/mediapipe/wasm';
const DEFAULT_MODEL_ASSET_PATH = '/mediapipe/hand_landmarker.task';
const INIT_TIMEOUT_MS = 25_000;
const FALLBACK_MODEL_BYTES_ESTIMATE = 7_819_105;

let prewarmAssetsPromise: Promise<void> | null = null;

async function prewarmSingleAsset(url: string): Promise<void> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cached = await window.caches.match(url);
      if (cached) return;
    }
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return;
    if (res.body) {
      const reader = res.body.getReader();
      while (true) {
        const { done } = await reader.read();
        if (done) break;
      }
    } else {
      await res.arrayBuffer();
    }
  } catch {
    // 后台静默预热失败时忽略，不阻塞 UI
  }
}

/**
 * 后台空闲时静默预拉 MediaPipe WASM 与模型资产，经 Service Worker 提前写入 Cache Storage
 */
export function prewarmHandGestureAssets(options?: {
  wasmRootPath?: string;
  modelAssetPath?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve();
  }
  if (typeof navigator !== 'undefined') {
    if (navigator.onLine === false) return Promise.resolve();
    const conn = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    if (conn?.saveData) return Promise.resolve();
  }
  if (prewarmAssetsPromise) {
    return prewarmAssetsPromise;
  }

  const wasmRoot = options?.wasmRootPath ?? DEFAULT_WASM_ROOT_PATH;
  const modelPath = options?.modelAssetPath ?? DEFAULT_MODEL_ASSET_PATH;
  const assetUrls = [
    `${wasmRoot}/vision_wasm_internal.js`,
    `${wasmRoot}/vision_wasm_internal.wasm`,
    modelPath,
  ];

  prewarmAssetsPromise = Promise.allSettled(
    assetUrls.map((url) => prewarmSingleAsset(url))
  ).then(() => undefined);

  return prewarmAssetsPromise;
}

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface GestureMeta {
  kind: HandGestureKind;
  name: string;
  shortLabel: string;
  emoji: string;
  cookingActionLabel: string;
  globalActionLabel: string;
  description: string;
}

export const HAND_GESTURE_LIST: readonly HandGestureKind[] = [
  'open_palm',
  'fist',
  'swipe_left',
  'swipe_right',
  'swipe_up',
  'swipe_down',
  'victory',
  'thumb_up',
] as const;

export const GESTURE_META: Record<HandGestureKind, GestureMeta> = {
  open_palm: {
    kind: 'open_palm',
    name: '五指张开',
    shortLabel: '张掌',
    emoji: '✋',
    cookingActionLabel: '暂停视频',
    globalActionLabel: '暂停 / 停止',
    description: '五指自然舒展面向镜头保持片刻',
  },
  fist: {
    kind: 'fist',
    name: '握拳确认',
    shortLabel: '握拳',
    emoji: '✊',
    cookingActionLabel: '播放 / 继续',
    globalActionLabel: '播放 / 确认',
    description: '五指收拢握拳面向镜头保持片刻',
  },
  swipe_left: {
    kind: 'swipe_left',
    name: '向左挥手',
    shortLabel: '左挥',
    emoji: '👈',
    cookingActionLabel: '下一步骤',
    globalActionLabel: '下一标签页',
    description: '手掌由右向左利落挥动',
  },
  swipe_right: {
    kind: 'swipe_right',
    name: '向右挥手',
    shortLabel: '右挥',
    emoji: '👉',
    cookingActionLabel: '上一步骤',
    globalActionLabel: '返回 / 上一页',
    description: '手掌由左向右利落挥动',
  },
  swipe_up: {
    kind: 'swipe_up',
    name: '向上挥手',
    shortLabel: '上挥',
    emoji: '👆',
    cookingActionLabel: '音量 +15%',
    globalActionLabel: '页面向下滚动',
    description: '手掌由下向上轻快挥动',
  },
  swipe_down: {
    kind: 'swipe_down',
    name: '向下挥手',
    shortLabel: '下挥',
    emoji: '👇',
    cookingActionLabel: '音量 -15%',
    globalActionLabel: '页面向上滚动',
    description: '手掌由上向下轻快挥动',
  },
  victory: {
    kind: 'victory',
    name: '比耶手势',
    shortLabel: '比耶',
    emoji: '✌️',
    cookingActionLabel: '快进 10 秒',
    globalActionLabel: '快进 / 语音计时',
    description: '伸出食指与中指呈 V 字保持片刻',
  },
  thumb_up: {
    kind: 'thumb_up',
    name: '竖大拇指',
    shortLabel: '点赞',
    emoji: '👍',
    cookingActionLabel: '启动语音计时',
    globalActionLabel: '确认 / 语音计时',
    description: '其余四指收拢、大拇指朝上保持片刻',
  },
};

export interface GestureEvent {
  kind: HandGestureKind;
  confidence: number;
  timestamp: number;
  isSimulated: boolean;
  meta: GestureMeta;
}

export interface PendingPoseState {
  kind: HandGestureKind;
  progress: number; // 0 ~ 1
}

export interface FrameDetectionResult {
  handDetected: boolean;
  landmarks: HandLandmarkPoint[] | null;
  handedness: string | null;
  triggeredGesture: GestureEvent | null;
  pendingPose: PendingPoseState | null;
  cooldownRemainingMs: number;
}

export interface HandGestureEngineOptions {
  /** MediaPipe WASM 目录路径，默认 /mediapipe/wasm */
  wasmRootPath?: string;
  /** Hand Landmarker .task 模型路径，默认 /mediapipe/hand_landmarker.task */
  modelAssetPath?: string;
  /** 静态手势连续确认帧数（防抖），默认 6 */
  staticHoldFrames?: number;
  /** 触发后冷却时间（毫秒，防重触），默认 900 */
  cooldownMs?: number;
  /** 前置摄像头是否镜像修正左右滑动方向，默认 true */
  mirrorX?: boolean;
  /** 滑动轨迹有效时间窗口（毫秒），默认 420 */
  swipeWindowMs?: number;
}

export interface DrawHandSkeletonOptions {
  mirrorX?: boolean;
  lineColor?: string;
  jointColor?: string;
  tipColor?: string;
  wristColor?: string;
  lineWidth?: number;
  pointRadius?: number;
  glow?: boolean;
}

/**
 * MediaPipe 21 个手部关键点标准骨骼连接表
 */
export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // 大拇指
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // 食指
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // 中指
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // 无名指
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // 小指
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

interface TrajectorySample {
  x: number;
  y: number;
  palmSize: number;
  t: number;
}

interface StaticClassification {
  kind: HandGestureKind;
  confidence: number;
}

function dist2D(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function computePalmCenter(lm: HandLandmarkPoint[]): { x: number; y: number } {
  const indices = [0, 5, 9, 13, 17];
  let sx = 0;
  let sy = 0;
  for (const idx of indices) {
    sx += lm[idx].x;
    sy += lm[idx].y;
  }
  return { x: sx / indices.length, y: sy / indices.length };
}

/**
 * 计算单根非拇指手指（食/中/无名/小指）的伸展状态
 * 使用手腕到指尖/近节关节的比例 + 掌指关节到指尖/近节关节的比例，抗旋转缩放
 */
function getFingerState(
  lm: HandLandmarkPoint[],
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number
): 'extended' | 'curled' | 'neutral' {
  const wrist = lm[0];
  const mcp = lm[mcpIdx];
  const pip = lm[pipIdx];
  const dip = lm[dipIdx];
  const tip = lm[tipIdx];

  const wristToPip = dist2D(wrist, pip) + 1e-5;
  const wristToDip = dist2D(wrist, dip);
  const wristToTip = dist2D(wrist, tip);
  const mcpToPip = dist2D(mcp, pip) + 1e-5;
  const mcpToTip = dist2D(mcp, tip);

  const wristRatio = wristToTip / wristToPip;
  const mcpRatio = mcpToTip / mcpToPip;

  // 伸直：指尖明显远于 PIP 与 DIP
  if (wristRatio > 1.16 && mcpRatio > 1.32 && wristToTip > wristToDip * 1.03) {
    return 'extended';
  }
  // 弯曲/握紧：指尖收回接近或小于 PIP/MCP 距离
  if (wristRatio < 1.04 || mcpRatio < 1.08) {
    return 'curled';
  }
  return 'neutral';
}

/**
 * 计算大拇指伸展与竖直朝上状态
 */
function getThumbMetrics(lm: HandLandmarkPoint[], palmSize: number) {
  const thumbMcp = lm[2];
  const thumbIp = lm[3];
  const thumbTip = lm[4];
  const indexMcp = lm[5];
  const pinkyMcp = lm[17];

  const tipToPinky = dist2D(thumbTip, pinkyMcp);
  const ipToPinky = dist2D(thumbIp, pinkyMcp) + 1e-5;
  const tipToIndexMcp = dist2D(thumbTip, indexMcp);
  const tipToMcp = dist2D(thumbTip, thumbMcp);

  const extended =
    tipToPinky > ipToPinky * 1.08 &&
    tipToIndexMcp > palmSize * 0.48 &&
    tipToMcp > palmSize * 0.42;

  // 大拇指明显朝上（图像坐标系 y 向上减小）
  const verticalLift = thumbIp.y - thumbTip.y;
  const aboveIndexMcp = indexMcp.y - thumbTip.y;
  const pointingUp =
    verticalLift > palmSize * 0.14 &&
    aboveIndexMcp > palmSize * 0.14 &&
    Math.abs(thumbTip.x - thumbMcp.x) < palmSize * 0.95;

  return { extended, pointingUp, tipToIndexMcp };
}

/**
 * 对单帧 21 关键点进行静态手势几何分类
 */
export function classifyStaticHandPose(
  lm: HandLandmarkPoint[]
): StaticClassification | null {
  if (!lm || lm.length < 21) return null;

  const palmSize = dist2D(lm[0], lm[9]);
  if (palmSize < 0.045) return null;

  const indexState = getFingerState(lm, 5, 6, 7, 8);
  const middleState = getFingerState(lm, 9, 10, 11, 12);
  const ringState = getFingerState(lm, 13, 14, 15, 16);
  const pinkyState = getFingerState(lm, 17, 18, 19, 20);
  const thumb = getThumbMetrics(lm, palmSize);

  // 1. 竖大拇指：四指收拢 + 大拇指明确向上伸出
  if (
    indexState === 'curled' &&
    middleState === 'curled' &&
    ringState === 'curled' &&
    pinkyState === 'curled' &&
    thumb.pointingUp
  ) {
    return { kind: 'thumb_up', confidence: 0.92 };
  }

  // 2. 握拳：四指收拢 + 大拇指未竖起
  if (
    indexState === 'curled' &&
    middleState === 'curled' &&
    ringState === 'curled' &&
    pinkyState === 'curled' &&
    !thumb.pointingUp
  ) {
    const confidence = thumb.tipToIndexMcp < palmSize * 0.85 ? 0.93 : 0.86;
    return { kind: 'fist', confidence };
  }

  // 3. 比耶 V 字：食指与中指伸直并有夹角，无名指和小指收拢
  if (
    indexState === 'extended' &&
    middleState === 'extended' &&
    ringState === 'curled' &&
    pinkyState === 'curled'
  ) {
    const vSpread = dist2D(lm[8], lm[12]) / palmSize;
    if (vSpread > 0.24) {
      return {
        kind: 'victory',
        confidence: Math.min(0.96, 0.82 + vSpread * 0.2),
      };
    }
  }

  // 4. 五指张开：四指全部伸直，且大拇指伸出或掌面张开度足够
  if (
    indexState === 'extended' &&
    middleState === 'extended' &&
    ringState === 'extended' &&
    pinkyState === 'extended'
  ) {
    const spreadWidth = dist2D(lm[8], lm[20]) / palmSize;
    if (thumb.extended || spreadWidth > 0.58) {
      return {
        kind: 'open_palm',
        confidence: Math.min(0.97, 0.85 + (thumb.extended ? 0.08 : 0.03)),
      };
    }
  }

  return null;
}

/**
 * 在预览 Canvas 上绘制清晰的 21 关键点与骨骼连线
 */
export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: HandLandmarkPoint[] | NormalizedLandmark[] | null | undefined,
  width: number,
  height: number,
  options: DrawHandSkeletonOptions = {}
): void {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || landmarks.length < 21 || width <= 0 || height <= 0) {
    return;
  }

  const {
    mirrorX = true,
    lineColor = '#38BDF8',
    jointColor = '#F8FAFC',
    tipColor = '#F97316',
    wristColor = '#22C55E',
    lineWidth = Math.max(1.8, Math.min(3, width / 110)),
    pointRadius = Math.max(2.2, Math.min(4.2, width / 85)),
    glow = true,
  } = options;

  const toCanvas = (pt: HandLandmarkPoint) => ({
    x: (mirrorX ? 1 - pt.x : pt.x) * width,
    y: pt.y * height,
  });

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. 骨骼连线
  if (glow) {
    ctx.shadowColor = lineColor;
    ctx.shadowBlur = 6;
  }
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = lineWidth;

  ctx.beginPath();
  for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
    const a = toCanvas(landmarks[startIdx]);
    const b = toCanvas(landmarks[endIdx]);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  // 2. 21 个关节点
  ctx.shadowBlur = 0;
  for (let i = 0; i < 21; i++) {
    const pt = toCanvas(landmarks[i]);
    const isTip = FINGERTIP_INDICES.has(i);
    const isWrist = i === 0;
    const r = isTip ? pointRadius * 1.25 : isWrist ? pointRadius * 1.3 : pointRadius;

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? tipColor : isWrist ? wristColor : jointColor;
    ctx.fill();

    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 基于 MediaPipe Hand Landmarker 的实时手势推理与防误触分类引擎
 */
export class HandGestureEngine {
  private landmarker: HandLandmarker | null = null;
  private delegate: HandDelegateMode | null = null;
  private initPromise: Promise<HandDelegateMode> | null = null;
  private progressListeners = new Set<InitProgressCallback>();

  private readonly wasmRootPath: string;
  private readonly modelAssetPath: string;
  private readonly staticHoldFrames: number;
  private readonly cooldownMs: number;
  private readonly mirrorX: boolean;
  private readonly swipeWindowMs: number;

  private trajectory: TrajectorySample[] = [];
  private candidatePose: HandGestureKind | null = null;
  private candidateFrames = 0;
  private lastTriggeredAt = 0;
  private lastVideoTimestamp = -1;

  constructor(options: HandGestureEngineOptions = {}) {
    this.wasmRootPath = options.wasmRootPath ?? DEFAULT_WASM_ROOT_PATH;
    this.modelAssetPath =
      options.modelAssetPath ?? DEFAULT_MODEL_ASSET_PATH;
    this.staticHoldFrames = options.staticHoldFrames ?? 6;
    this.cooldownMs = options.cooldownMs ?? 900;
    this.mirrorX = options.mirrorX ?? true;
    this.swipeWindowMs = options.swipeWindowMs ?? 420;
  }

  public isReady(): boolean {
    return this.landmarker !== null;
  }

  public getDelegate(): HandDelegateMode | null {
    return this.delegate;
  }

  private emitProgress(info: InitProgressInfo): void {
    for (const listener of this.progressListeners) {
      try {
        listener(info);
      } catch {
        // 忽略外部进度回调异常
      }
    }
  }

  private async fetchModelWithProgress(
    signal: AbortSignal,
    onModelPercent: (percent: number) => void
  ): Promise<Uint8Array> {
    const res = await fetch(this.modelAssetPath, {
      signal,
      credentials: 'same-origin',
    });
    if (!res.ok) {
      throw new Error(`手部模型下载失败 (HTTP ${res.status})`);
    }

    const totalHeader = Number(res.headers.get('content-length') || 0);
    if (!res.body) {
      const buf = new Uint8Array(await res.arrayBuffer());
      onModelPercent(100);
      return buf;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    let lastReportedPct = -1;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loaded += value.byteLength;
        const pct =
          totalHeader > 0
            ? Math.min(100, Math.round((loaded / totalHeader) * 100))
            : Math.min(
                95,
                Math.round((loaded / FALLBACK_MODEL_BYTES_ESTIMATE) * 100)
              );
        if (pct !== lastReportedPct && (pct - lastReportedPct >= 2 || pct >= 100)) {
          lastReportedPct = pct;
          onModelPercent(pct);
        }
      }
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    onModelPercent(100);
    return merged;
  }

  /**
   * 初始化 MediaPipe Hand Landmarker（并行拉取 WASM 与模型 + 25s 超时保护 + GPU 优先自动降级 CPU）
   */
  public async init(onProgress?: InitProgressCallback): Promise<HandDelegateMode> {
    if (this.landmarker && this.delegate) {
      onProgress?.({
        stage: 'warmup',
        percent: 100,
        label: '手势引擎已就绪',
      });
      return this.delegate;
    }

    if (onProgress) {
      this.progressListeners.add(onProgress);
    }

    if (this.initPromise) {
      try {
        return await this.initPromise;
      } finally {
        if (onProgress) {
          this.progressListeners.delete(onProgress);
        }
      }
    }

    const controller = new AbortController();
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const runInit = async (): Promise<HandDelegateMode> => {
      let wasmDone = false;
      let modelPct = 0;

      const reportProgress = (
        stageOverride?: InitProgressStage,
        labelOverride?: string
      ) => {
        if (timedOut) return;
        const percent = wasmDone
          ? Math.min(86, 20 + Math.round(modelPct * 0.66))
          : Math.min(80, 5 + Math.round(modelPct * 0.72));
        this.emitProgress({
          stage: stageOverride ?? (modelPct < 100 ? 'model' : 'wasm'),
          percent,
          label:
            labelOverride ??
            (modelPct < 100 ? `加载模型 ${modelPct}%` : '加载视觉引擎组件…'),
        });
      };

      this.emitProgress({
        stage: 'wasm',
        percent: 5,
        label: '并行加载视觉引擎与模型…',
      });

      // 并行拉取 WASM 运行时与 .task 模型字节流
      const visionPromise = FilesetResolver.forVisionTasks(this.wasmRootPath).then(
        (vision) => {
          wasmDone = true;
          reportProgress(
            'wasm',
            modelPct >= 100 ? '引擎与模型就绪…' : `加载模型 ${modelPct}%`
          );
          return vision;
        }
      );

      const modelBufferPromise = this.fetchModelWithProgress(
        controller.signal,
        (pct) => {
          modelPct = pct;
          reportProgress('model', `加载模型 ${pct}%`);
        }
      ).catch((err) => {
        if (timedOut || controller.signal.aborted) {
          throw err;
        }
        // 流式拉取失败时回退交由 MediaPipe 自行按路径加载
        return null;
      });

      const [vision, modelBytes] = await Promise.all([
        visionPromise,
        modelBufferPromise,
      ]);

      if (timedOut) {
        throw new Error('手势模型加载超时（25秒），请检查网络或使用模拟手势');
      }

      this.emitProgress({
        stage: 'warmup',
        percent: 90,
        label: '初始化手势推理图…',
      });

      const commonOptions = {
        runningMode: 'VIDEO' as const,
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.55,
      };

      const createWithDelegate = async (
        delegate: HandDelegateMode,
        useBuffer: boolean
      ) =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions:
            useBuffer && modelBytes
              ? { modelAssetBuffer: new Uint8Array(modelBytes), delegate }
              : { modelAssetPath: this.modelAssetPath, delegate },
          ...commonOptions,
        });

      let created: HandLandmarker | null = null;
      let usedDelegate: HandDelegateMode = 'GPU';

      if (modelBytes) {
        try {
          created = await createWithDelegate('GPU', true);
          usedDelegate = 'GPU';
        } catch {
          try {
            created = await createWithDelegate('CPU', true);
            usedDelegate = 'CPU';
          } catch {
            created = null;
          }
        }
      }

      if (!created) {
        try {
          created = await createWithDelegate('GPU', false);
          usedDelegate = 'GPU';
        } catch {
          created = await createWithDelegate('CPU', false);
          usedDelegate = 'CPU';
        }
      }

      if (timedOut) {
        try {
          created.close();
        } catch {
          // 忽略超时后延迟创建实例的释放异常
        }
        throw new Error('手势模型加载超时（25秒），请检查网络或使用模拟手势');
      }

      this.landmarker = created;
      this.delegate = usedDelegate;
      this.emitProgress({
        stage: 'warmup',
        percent: 100,
        label: '手势引擎已就绪',
      });
      return usedDelegate;
    };

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Error('手势模型加载超时（25秒），请检查网络或使用模拟手势'));
      }, INIT_TIMEOUT_MS);
    });

    this.initPromise = Promise.race([runInit(), timeoutPromise]);

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      if (onProgress) {
        this.progressListeners.delete(onProgress);
      }
    }
  }

  /**
   * 重置轨迹缓存与防抖状态
   */
  public reset(): void {
    this.trajectory = [];
    this.candidatePose = null;
    this.candidateFrames = 0;
    this.lastVideoTimestamp = -1;
  }

  /**
   * 释放底层 WASM / GPU 资源
   */
  public dispose(): void {
    this.reset();
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // 忽略释放过程中的异常
      }
      this.landmarker = null;
    }
    this.delegate = null;
    this.initPromise = null;
  }

  /**
   * 对视频帧进行 21 关键点检测并输出稳定防抖后的手势识别结果
   */
  public detectForVideo(
    video: HTMLVideoElement,
    timestampMs: number
  ): FrameDetectionResult {
    const safeTs =
      timestampMs > this.lastVideoTimestamp
        ? timestampMs
        : this.lastVideoTimestamp + 1;
    this.lastVideoTimestamp = safeTs;

    const cooldownRemainingMs = Math.max(
      0,
      this.cooldownMs - (safeTs - this.lastTriggeredAt)
    );

    if (!this.landmarker || video.readyState < 2 || video.videoWidth === 0) {
      return {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
    }

    let result: HandLandmarkerResult;
    try {
      result = this.landmarker.detectForVideo(video, safeTs);
    } catch {
      return {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
    }

    const rawLandmarks = result.landmarks?.[0];
    if (!rawLandmarks || rawLandmarks.length < 21) {
      // 未检测到手时清空滑动轨迹与静态计数，避免残影误触
      this.trajectory = [];
      this.candidatePose = null;
      this.candidateFrames = 0;
      return {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
    }

    const landmarks: HandLandmarkPoint[] = rawLandmarks.map((pt) => ({
      x: pt.x,
      y: pt.y,
      z: pt.z,
      visibility: pt.visibility,
    }));
    const handedness =
      result.handedness?.[0]?.[0]?.displayName ??
      result.handedness?.[0]?.[0]?.categoryName ??
      null;

    // 1. 记录掌心滑动轨迹
    const center = computePalmCenter(landmarks);
    const palmSize = dist2D(landmarks[0], landmarks[9]);
    this.trajectory.push({ x: center.x, y: center.y, palmSize, t: safeTs });
    const cutoff = safeTs - this.swipeWindowMs;
    while (this.trajectory.length > 0 && this.trajectory[0].t < cutoff) {
      this.trajectory.shift();
    }

    // 冷却期内只追踪骨架，不触发新事件
    if (cooldownRemainingMs > 0) {
      this.candidatePose = null;
      this.candidateFrames = 0;
      return {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
    }

    // 2. 优先检测动态挥手滑动（左/右/上/下）
    const swipeResult = this.detectSwipeGesture();
    if (swipeResult) {
      this.lastTriggeredAt = safeTs;
      this.trajectory = [];
      this.candidatePose = null;
      this.candidateFrames = 0;

      const event: GestureEvent = {
        kind: swipeResult.kind,
        confidence: swipeResult.confidence,
        timestamp: Date.now(),
        isSimulated: false,
        meta: GESTURE_META[swipeResult.kind],
      };

      return {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: event,
        pendingPose: null,
        cooldownRemainingMs: this.cooldownMs,
      };
    }

    // 3. 若手部处于高速移动中，暂缓静态手势确认，降低挥手途中误触静态姿势的概率
    if (this.isMovingFast()) {
      this.candidatePose = null;
      this.candidateFrames = 0;
      return {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs: 0,
      };
    }

    // 4. 静态手势连续帧确认防抖
    const staticPose = classifyStaticHandPose(landmarks);
    if (!staticPose) {
      this.candidatePose = null;
      this.candidateFrames = 0;
      return {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs: 0,
      };
    }

    if (this.candidatePose === staticPose.kind) {
      this.candidateFrames += 1;
    } else {
      this.candidatePose = staticPose.kind;
      this.candidateFrames = 1;
    }

    if (this.candidateFrames >= this.staticHoldFrames) {
      this.lastTriggeredAt = safeTs;
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.trajectory = [];

      const event: GestureEvent = {
        kind: staticPose.kind,
        confidence: staticPose.confidence,
        timestamp: Date.now(),
        isSimulated: false,
        meta: GESTURE_META[staticPose.kind],
      };

      return {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: event,
        pendingPose: null,
        cooldownRemainingMs: this.cooldownMs,
      };
    }

    return {
      handDetected: true,
      landmarks,
      handedness,
      triggeredGesture: null,
      pendingPose: {
        kind: staticPose.kind,
        progress: Math.min(1, this.candidateFrames / this.staticHoldFrames),
      },
      cooldownRemainingMs: 0,
    };
  }

  private isMovingFast(): boolean {
    const len = this.trajectory.length;
    if (len < 3) return false;
    const recent = this.trajectory[len - 1];
    const prev = this.trajectory[Math.max(0, len - 4)];
    const dt = (recent.t - prev.t) / 1000;
    if (dt <= 0.02) return false;
    const displacement = Math.hypot(recent.x - prev.x, recent.y - prev.y);
    return displacement / dt > 0.72;
  }

  private detectSwipeGesture(): StaticClassification | null {
    const samples = this.trajectory;
    if (samples.length < 4) return null;

    const first = samples[0];
    const last = samples[samples.length - 1];
    const dtMs = last.t - first.t;
    if (dtMs < 110 || dtMs > this.swipeWindowMs + 80) return null;

    const avgPalm = (first.palmSize + last.palmSize) * 0.5;
    if (avgPalm < 0.045) return null;

    const rawDx = last.x - first.x;
    const effectiveDx = this.mirrorX ? -rawDx : rawDx;
    const dy = last.y - first.y;

    const absDx = Math.abs(effectiveDx);
    const absDy = Math.abs(dy);
    const netDist = Math.hypot(absDx, absDy);

    // 动态位移阈值：至少 0.16 归一化屏宽，且与手掌尺度成比例
    const threshold = Math.max(0.16, Math.min(0.28, avgPalm * 0.92));
    if (netDist < threshold) return null;

    // 速度门限：避免缓慢移动手部误判为挥手
    const velocity = netDist / (dtMs / 1000);
    if (velocity < 0.44) return null;

    // 路径直线度检验：剔除来回晃动或画圈噪声
    let pathLen = 0;
    for (let i = 1; i < samples.length; i++) {
      pathLen += Math.hypot(
        samples[i].x - samples[i - 1].x,
        samples[i].y - samples[i - 1].y
      );
    }
    const straightness = pathLen > 1e-5 ? netDist / pathLen : 0;
    if (straightness < 0.72) return null;

    // 主轴方向显著性（过滤斜向模糊运动）
    const axisRatio = 1.6;
    const confidence = Math.min(
      0.98,
      0.78 + Math.min(0.12, (netDist - threshold) * 0.6) + (straightness - 0.72) * 0.25
    );

    if (absDx >= threshold && absDx > absDy * axisRatio) {
      return {
        kind: effectiveDx < 0 ? 'swipe_left' : 'swipe_right',
        confidence,
      };
    }

    if (absDy >= threshold && absDy > absDx * axisRatio) {
      return {
        kind: dy < 0 ? 'swipe_up' : 'swipe_down',
        confidence,
      };
    }

    return null;
  }
}

export function createHandGestureEngine(
  options?: HandGestureEngineOptions
): HandGestureEngine {
  return new HandGestureEngine(options);
}
