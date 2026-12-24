import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

/**
 * 支持的 6 类核心隔空视频控制手势（保留旧枚举值以兼容类型引用）
 */
export type HandGestureKind =
  | 'open_palm'
  | 'closed_fist'
  | 'swipe_right'
  | 'swipe_left'
  | 'point_up'
  | 'thumb_down'
  | 'fist'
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

/** 教学视频精准 6 大隔空手势 */
export const HAND_GESTURE_LIST: readonly HandGestureKind[] = [
  'open_palm',
  'closed_fist',
  'swipe_right',
  'swipe_left',
  'point_up',
  'thumb_down',
] as const;

/** 全局浏览兼容手势列表 */
export const GLOBAL_HAND_GESTURE_LIST: readonly HandGestureKind[] = [
  'closed_fist',
  'swipe_left',
  'swipe_right',
] as const;

export const GESTURE_META: Record<HandGestureKind, GestureMeta> = {
  open_palm: {
    kind: 'open_palm',
    name: '五指张开',
    shortLabel: '张掌',
    emoji: '✋',
    cookingActionLabel: '暂停',
    globalActionLabel: '暂停',
    description: '五指自然舒展面向镜头保持片刻',
  },
  closed_fist: {
    kind: 'closed_fist',
    name: '握拳',
    shortLabel: '握拳',
    emoji: '✊',
    cookingActionLabel: '继续',
    globalActionLabel: '继续',
    description: '五指收拢握拳面向镜头保持片刻',
  },
  swipe_right: {
    kind: 'swipe_right',
    name: '向右挥手',
    shortLabel: '右挥',
    emoji: '👉',
    cookingActionLabel: '快进10秒',
    globalActionLabel: '快进10秒',
    description: '手掌由左向右利落挥动',
  },
  swipe_left: {
    kind: 'swipe_left',
    name: '向左挥手',
    shortLabel: '左挥',
    emoji: '👈',
    cookingActionLabel: '后退10秒',
    globalActionLabel: '后退10秒',
    description: '手掌由右向左利落挥动',
  },
  point_up: {
    kind: 'point_up',
    name: '食指上指',
    shortLabel: '食指上',
    emoji: '👆',
    cookingActionLabel: '音量+10%',
    globalActionLabel: '音量+10%',
    description: '竖起食指朝上、其余四指收拢保持片刻',
  },
  thumb_down: {
    kind: 'thumb_down',
    name: '大拇指朝下',
    shortLabel: '拇指下',
    emoji: '👇',
    cookingActionLabel: '音量-10%',
    globalActionLabel: '音量-10%',
    description: '其余四指收拢、大拇指朝下保持片刻',
  },
  // 以下为历史兼容键，实际识别与 UI 仅使用上方 6 大手势
  fist: {
    kind: 'fist',
    name: '握拳',
    shortLabel: '握拳',
    emoji: '✊',
    cookingActionLabel: '继续',
    globalActionLabel: '继续',
    description: '五指收拢握拳面向镜头保持片刻',
  },
  swipe_up: {
    kind: 'swipe_up',
    name: '食指上指',
    shortLabel: '食指上',
    emoji: '👆',
    cookingActionLabel: '音量+10%',
    globalActionLabel: '音量+10%',
    description: '竖起食指朝上保持片刻',
  },
  swipe_down: {
    kind: 'swipe_down',
    name: '大拇指朝下',
    shortLabel: '拇指下',
    emoji: '👇',
    cookingActionLabel: '音量-10%',
    globalActionLabel: '音量-10%',
    description: '大拇指朝下保持片刻',
  },
  victory: {
    kind: 'victory',
    name: '向右挥手',
    shortLabel: '右挥',
    emoji: '👉',
    cookingActionLabel: '快进10秒',
    globalActionLabel: '快进10秒',
    description: '手掌向右挥动快进10秒',
  },
  thumb_up: {
    kind: 'thumb_up',
    name: '食指上指',
    shortLabel: '食指上',
    emoji: '👆',
    cookingActionLabel: '音量+10%',
    globalActionLabel: '音量+10%',
    description: '竖起食指朝上调高音量',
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
  /** 静态手势连续确认帧数下限（防抖），默认 6 */
  staticHoldFrames?: number;
  /** 静态手势持续确认时长（毫秒，防不同刷新率飘移），默认按 staticHoldFrames 推算约 270ms */
  staticHoldMs?: number;
  /** 触发后冷却时间（毫秒，防重触），默认 900 */
  cooldownMs?: number;
  /** 前置摄像头是否镜像修正左右滑动方向，默认 true */
  mirrorX?: boolean;
  /** 滑动轨迹有效时间窗口（毫秒），默认 520 */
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

interface FingerMetrics {
  state: 'extended' | 'curled' | 'neutral';
  wristRatio: number;
  mcpRatio: number;
}

/**
 * 计算单根非拇指手指（食/中/无名/小指）的伸展度量与状态
 * 使用手腕到指尖/近节关节的比例 + 掌指关节到指尖/近节关节的比例，抗旋转缩放
 */
function getFingerMetrics(
  lm: HandLandmarkPoint[],
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number
): FingerMetrics {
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

  let state: 'extended' | 'curled' | 'neutral' = 'neutral';
  // 伸直：指尖明显远于 PIP 与 DIP
  if (wristRatio > 1.16 && mcpRatio > 1.32 && wristToTip > wristToDip * 1.03) {
    state = 'extended';
  } else if (wristRatio < 1.04 || mcpRatio < 1.08) {
    // 弯曲/握紧：指尖收回接近或小于 PIP/MCP 距离
    state = 'curled';
  }

  return { state, wristRatio, mcpRatio };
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

  // 大拇指明显朝上 / 朝下（图像坐标系 y 向下增大）
  const verticalLift = thumbIp.y - thumbTip.y;
  const aboveIndexMcp = indexMcp.y - thumbTip.y;
  const pointingUp =
    verticalLift > palmSize * 0.14 &&
    aboveIndexMcp > palmSize * 0.14 &&
    Math.abs(thumbTip.x - thumbMcp.x) < palmSize * 0.95;

  const verticalDrop = thumbTip.y - thumbIp.y;
  const belowIndexMcp = thumbTip.y - indexMcp.y;
  const pointingDown =
    verticalDrop > palmSize * 0.12 &&
    belowIndexMcp > palmSize * 0.16 &&
    Math.abs(thumbTip.x - thumbMcp.x) < palmSize * 0.95;

  return { extended, pointingUp, pointingDown, tipToIndexMcp };
}

/**
 * 对单帧 21 关键点进行静态手势几何分类（精准对齐 4 大静态手势：食指上指 / 大拇指朝下 / 握拳 / 五指张开）
 */
export function classifyStaticHandPose(
  lm: HandLandmarkPoint[]
): StaticClassification | null {
  if (!lm || lm.length < 21) return null;

  const palmSize = dist2D(lm[0], lm[9]);
  if (palmSize < 0.045) return null;

  const index = getFingerMetrics(lm, 5, 6, 7, 8);
  const middle = getFingerMetrics(lm, 9, 10, 11, 12);
  const ring = getFingerMetrics(lm, 13, 14, 15, 16);
  const pinky = getFingerMetrics(lm, 17, 18, 19, 20);
  const thumb = getThumbMetrics(lm, palmSize);

  const fourFingers = [index, middle, ring, pinky];
  const curledCount = fourFingers.filter((f) => f.state === 'curled').length;

  // 1. 食指上指：仅食指向上伸直，中指/无名指/小指收拢
  if (
    index.state === 'extended' &&
    middle.state === 'curled' &&
    ring.state === 'curled' &&
    pinky.state === 'curled'
  ) {
    const indexRise = lm[5].y - lm[8].y;
    const indexHoriz = Math.abs(lm[8].x - lm[5].x);
    if (indexRise > palmSize * 0.35 && indexHoriz < indexRise * 1.1) {
      return { kind: 'point_up', confidence: 0.93 };
    }
  }

  // 2. 大拇指朝下：四指收拢 + 大拇指明确向下伸出
  if (
    index.state === 'curled' &&
    middle.state === 'curled' &&
    ring.state === 'curled' &&
    pinky.state === 'curled' &&
    thumb.pointingDown
  ) {
    return { kind: 'thumb_down', confidence: 0.92 };
  }

  // 3. 握拳：四指收拢 + 大拇指未明显朝下
  if (
    index.state === 'curled' &&
    middle.state === 'curled' &&
    ring.state === 'curled' &&
    pinky.state === 'curled' &&
    !thumb.pointingDown
  ) {
    const confidence = thumb.tipToIndexMcp < palmSize * 0.85 ? 0.93 : 0.87;
    return { kind: 'closed_fist', confidence };
  }

  // 4. 五指张开：四指均未弯曲且大拇指未朝下；支持四指全伸直，或食/中指+无名/小指之一伸直且第4指处于清晰外展的近伸直状态
  if (curledCount === 0 && !thumb.pointingDown) {
    const allFourExtended =
      index.state === 'extended' &&
      middle.state === 'extended' &&
      ring.state === 'extended' &&
      pinky.state === 'extended';

    if (allFourExtended) {
      return {
        kind: 'open_palm',
        confidence: thumb.extended ? 0.94 : 0.9,
      };
    }

    const isNearExtended = (finger: FingerMetrics) =>
      finger.state === 'extended' ||
      (finger.state === 'neutral' &&
        finger.wristRatio > 1.05 &&
        finger.mcpRatio > 1.12);

    const threeExtendedPlusNear =
      index.state === 'extended' &&
      middle.state === 'extended' &&
      (ring.state === 'extended' || pinky.state === 'extended') &&
      isNearExtended(ring) &&
      isNearExtended(pinky);

    if (threeExtendedPlusNear) {
      return {
        kind: 'open_palm',
        confidence: thumb.extended ? 0.88 : 0.86,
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
    glow = false,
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
  private initAbortController: AbortController | null = null;
  private disposed = false;
  private progressListeners = new Set<InitProgressCallback>();

  private readonly wasmRootPath: string;
  private readonly modelAssetPath: string;
  private staticHoldFrames: number;
  private staticHoldMs: number;
  private cooldownMs: number;
  private mirrorX: boolean;
  private readonly swipeWindowMs: number;

  private trajectory: TrajectorySample[] = [];
  private candidatePose: HandGestureKind | null = null;
  private candidateFrames = 0;
  private candidateStartMs = 0;
  private missedPoseFrames = 0;
  private static readonly MAX_MISSED_POSE_FRAMES = 2;
  private lastTriggeredAt = -Infinity;
  private lastSwipeKind: 'swipe_left' | 'swipe_right' | null = null;
  private lastSwipeAt = 0;
  private handSettledSinceLastSwipe = true;
  private calmFramesSinceSwipe = 0;
  private lastVideoTimestamp = -1;
  private lastVideoCurrentTime = -1;
  private lastFrameResult: FrameDetectionResult | null = null;

  constructor(options: HandGestureEngineOptions = {}) {
    this.wasmRootPath = options.wasmRootPath ?? DEFAULT_WASM_ROOT_PATH;
    this.modelAssetPath =
      options.modelAssetPath ?? DEFAULT_MODEL_ASSET_PATH;
    this.staticHoldFrames = options.staticHoldFrames ?? 6;
    this.staticHoldMs =
      options.staticHoldMs ?? Math.max(220, this.staticHoldFrames * 45);
    this.cooldownMs = options.cooldownMs ?? 900;
    this.mirrorX = options.mirrorX ?? true;
    this.swipeWindowMs = options.swipeWindowMs ?? 520;
  }

  public updateOptions(
    options: Pick<
      HandGestureEngineOptions,
      'cooldownMs' | 'staticHoldFrames' | 'staticHoldMs' | 'mirrorX'
    >
  ): void {
    if (typeof options.cooldownMs === 'number') {
      this.cooldownMs = options.cooldownMs;
    }
    if (typeof options.staticHoldFrames === 'number') {
      this.staticHoldFrames = options.staticHoldFrames;
      if (typeof options.staticHoldMs !== 'number') {
        this.staticHoldMs = Math.max(220, options.staticHoldFrames * 45);
      }
    }
    if (typeof options.staticHoldMs === 'number') {
      this.staticHoldMs = options.staticHoldMs;
    }
    if (typeof options.mirrorX === 'boolean') {
      this.mirrorX = options.mirrorX;
    }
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
    if (this.disposed) {
      throw new Error('手势引擎已释放');
    }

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
    this.initAbortController = controller;
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const runInit = async (): Promise<HandDelegateMode> => {
      let wasmDone = false;
      let modelPct = 0;

      const reportProgress = (
        stageOverride?: InitProgressStage,
        labelOverride?: string
      ) => {
        if (timedOut || this.disposed) return;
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

      if (this.disposed) {
        throw new Error('手势引擎已释放');
      }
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

      if (timedOut || this.disposed) {
        try {
          created.close();
        } catch {
          // 忽略超时或已释放后延迟创建实例的关闭异常
        }
        throw new Error(
          this.disposed
            ? '手势引擎已释放'
            : '手势模型加载超时（25秒），请检查网络或使用模拟手势'
        );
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

    const racePromise = Promise.race([runInit(), timeoutPromise]);
    this.initPromise = racePromise;

    try {
      return await racePromise;
    } catch (err) {
      if (this.initPromise === racePromise) {
        this.initPromise = null;
      }
      throw err;
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      if (this.initAbortController === controller) {
        this.initAbortController = null;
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
    this.candidateStartMs = 0;
    this.missedPoseFrames = 0;
    this.lastTriggeredAt = -Infinity;
    this.lastSwipeKind = null;
    this.lastSwipeAt = 0;
    this.handSettledSinceLastSwipe = true;
    this.calmFramesSinceSwipe = 0;
    this.lastVideoTimestamp = -1;
    this.lastVideoCurrentTime = -1;
    this.lastFrameResult = null;
  }

  /**
   * 释放底层 WASM / GPU 资源（同时中止在途初始化防泄漏）
   */
  public dispose(): void {
    this.disposed = true;
    if (this.initAbortController) {
      try {
        this.initAbortController.abort();
      } catch {
        // 忽略中止异常
      }
      this.initAbortController = null;
    }
    this.progressListeners.clear();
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
    // 跳过同一视频帧的重复推理，避免高刷新率屏幕（60/120Hz）下无谓算力消耗
    if (
      video.currentTime > 0 &&
      video.currentTime === this.lastVideoCurrentTime &&
      this.lastFrameResult
    ) {
      return {
        ...this.lastFrameResult,
        triggeredGesture: null,
      };
    }

    const safeTs =
      timestampMs > this.lastVideoTimestamp
        ? timestampMs
        : this.lastVideoTimestamp + 1;
    this.lastVideoTimestamp = safeTs;
    if (video.currentTime > 0) {
      this.lastVideoCurrentTime = video.currentTime;
    }

    const cooldownRemainingMs = Math.max(
      0,
      this.cooldownMs - (safeTs - this.lastTriggeredAt)
    );

    if (!this.landmarker || video.readyState < 2 || video.videoWidth === 0) {
      const emptyRes: FrameDetectionResult = {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
      this.lastFrameResult = emptyRes;
      return emptyRes;
    }

    let result: HandLandmarkerResult;
    try {
      result = this.landmarker.detectForVideo(video, safeTs);
    } catch {
      const errRes: FrameDetectionResult = {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
      this.lastFrameResult = errRes;
      return errRes;
    }

    const rawLandmarks = result.landmarks?.[0];
    if (!rawLandmarks || rawLandmarks.length < 21) {
      // 未检测到手时清空滑动轨迹与静态计数，并解除回手反向锁定
      this.trajectory = [];
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;
      this.handSettledSinceLastSwipe = true;
      this.calmFramesSinceSwipe = 0;
      const noHandRes: FrameDetectionResult = {
        handDetected: false,
        landmarks: null,
        handedness: null,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
      this.lastFrameResult = noHandRes;
      return noHandRes;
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

    // 追踪挥手后手部是否已经短暂停稳，用于解除反方向回手保护
    if (!this.handSettledSinceLastSwipe && this.trajectory.length >= 2) {
      const prevPt = this.trajectory[this.trajectory.length - 2];
      const dtSec = Math.max(0.016, (safeTs - prevPt.t) / 1000);
      const instSpeed = Math.hypot(center.x - prevPt.x, center.y - prevPt.y) / dtSec;
      if (instSpeed < 0.24) {
        this.calmFramesSinceSwipe += 1;
        if (this.calmFramesSinceSwipe >= 2) {
          this.handSettledSinceLastSwipe = true;
        }
      } else {
        this.calmFramesSinceSwipe = 0;
      }
    }

    // 冷却期内只追踪骨架，不触发新事件
    if (cooldownRemainingMs > 0) {
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;
      const cooldownRes: FrameDetectionResult = {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs,
      };
      this.lastFrameResult = cooldownRes;
      return cooldownRes;
    }

    // 2. 优先检测动态挥手滑动（左/右快进后退 10 秒）
    const swipeResult = this.detectSwipeGesture(safeTs);
    if (swipeResult) {
      this.lastTriggeredAt = safeTs;
      if (swipeResult.kind === 'swipe_left' || swipeResult.kind === 'swipe_right') {
        this.lastSwipeKind = swipeResult.kind;
        this.lastSwipeAt = safeTs;
        this.handSettledSinceLastSwipe = false;
        this.calmFramesSinceSwipe = 0;
      }
      this.trajectory = [];
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;

      const event: GestureEvent = {
        kind: swipeResult.kind,
        confidence: swipeResult.confidence,
        timestamp: Date.now(),
        isSimulated: false,
        meta: GESTURE_META[swipeResult.kind],
      };

      const swipeFrameRes: FrameDetectionResult = {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: event,
        pendingPose: null,
        cooldownRemainingMs: this.cooldownMs,
      };
      this.lastFrameResult = { ...swipeFrameRes, triggeredGesture: null };
      return swipeFrameRes;
    }

    // 3. 若手部处于高速移动中，暂缓静态手势确认，降低挥手途中误触静态姿势的概率
    if (this.isMovingFast()) {
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;
      const fastRes: FrameDetectionResult = {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs: 0,
      };
      this.lastFrameResult = fastRes;
      return fastRes;
    }

    // 4. 静态手势按持续时长防抖（兼容 18fps / 60Hz / 120Hz 一致手感，并容忍 1~2 帧瞬时抖动）
    const staticPose = classifyStaticHandPose(landmarks);
    if (!staticPose) {
      if (this.candidatePose !== null) {
        this.missedPoseFrames += 1;
        if (this.missedPoseFrames <= HandGestureEngine.MAX_MISSED_POSE_FRAMES) {
          const holdElapsedMs = Math.max(0, safeTs - this.candidateStartMs);
          const progress = Math.min(
            0.99,
            Math.max(
              holdElapsedMs / Math.max(1, this.staticHoldMs),
              this.candidateFrames / Math.max(2, this.staticHoldFrames)
            )
          );
          const graceRes: FrameDetectionResult = {
            handDetected: true,
            landmarks,
            handedness,
            triggeredGesture: null,
            pendingPose: {
              kind: this.candidatePose,
              progress,
            },
            cooldownRemainingMs: 0,
          };
          this.lastFrameResult = graceRes;
          return graceRes;
        }
      }

      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;
      const idleRes: FrameDetectionResult = {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: null,
        pendingPose: null,
        cooldownRemainingMs: 0,
      };
      this.lastFrameResult = idleRes;
      return idleRes;
    }

    if (this.candidatePose === staticPose.kind) {
      this.candidateFrames += 1;
      this.missedPoseFrames = 0;
    } else {
      this.candidatePose = staticPose.kind;
      this.candidateFrames = 1;
      this.candidateStartMs = safeTs;
      this.missedPoseFrames = 0;
    }

    const holdElapsedMs = Math.max(0, safeTs - this.candidateStartMs);
    const minFramesRequired = Math.min(3, Math.max(2, Math.floor(this.staticHoldFrames / 2)));

    if (holdElapsedMs >= this.staticHoldMs && this.candidateFrames >= minFramesRequired) {
      this.lastTriggeredAt = safeTs;
      this.candidatePose = null;
      this.candidateFrames = 0;
      this.candidateStartMs = 0;
      this.missedPoseFrames = 0;
      this.trajectory = [];

      const event: GestureEvent = {
        kind: staticPose.kind,
        confidence: staticPose.confidence,
        timestamp: Date.now(),
        isSimulated: false,
        meta: GESTURE_META[staticPose.kind],
      };

      const triggeredRes: FrameDetectionResult = {
        handDetected: true,
        landmarks,
        handedness,
        triggeredGesture: event,
        pendingPose: null,
        cooldownRemainingMs: this.cooldownMs,
      };
      this.lastFrameResult = { ...triggeredRes, triggeredGesture: null };
      return triggeredRes;
    }

    const progress = Math.min(
      1,
      Math.max(holdElapsedMs / Math.max(1, this.staticHoldMs), this.candidateFrames / Math.max(2, this.staticHoldFrames))
    );
    const pendingRes: FrameDetectionResult = {
      handDetected: true,
      landmarks,
      handedness,
      triggeredGesture: null,
      pendingPose: {
        kind: staticPose.kind,
        progress,
      },
      cooldownRemainingMs: 0,
    };
    this.lastFrameResult = pendingRes;
    return pendingRes;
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

  /**
   * 扫描滑动轨迹窗口内的最佳水平挥动子段：
   * - 支持挥动前有短暂停顿或小幅预备移动（避免首尾均值稀释速度与直线度）
   * - 最少只需 3 个采样点（兼容低帧率手机）
   * - 检查水平步进同向单调性与主轴比例，避免斜晃/画圈误触
   * - 对刚触发后的反方向回手做短时抑制，减少“快进后自动退回”
   */
  private detectSwipeGesture(nowTs: number): StaticClassification | null {
    const samples = this.trajectory;
    const len = samples.length;
    if (len < 3) return null;

    const lastIdx = len - 1;
    const last = samples[lastIdx];
    let best: StaticClassification | null = null;
    let bestScore = -1;

    // 枚举以当前帧结尾的子段 [startIdx, lastIdx]
    for (let startIdx = 0; startIdx <= lastIdx - 2; startIdx += 1) {
      const first = samples[startIdx];
      const dtMs = last.t - first.t;
      if (dtMs < 80 || dtMs > this.swipeWindowMs + 40) continue;

      const avgPalm = (first.palmSize + last.palmSize) * 0.5;
      if (avgPalm < 0.045) continue;

      const rawDx = last.x - first.x;
      const effectiveDx = this.mirrorX ? -rawDx : rawDx;
      const dy = last.y - first.y;

      const absDx = Math.abs(effectiveDx);
      const absDy = Math.abs(dy);
      const netDist = Math.hypot(absDx, absDy);

      // 兼顾近距大掌与远距小掌：15%~24% 屏宽，避免小幅预备蓄力被误判为反向挥手
      const threshold = Math.max(0.15, Math.min(0.24, avgPalm * 0.85));
      if (absDx < threshold) continue;

      // 主轴方向显著性（过滤斜向/上下晃动）
      const axisRatio = 1.45;
      if (absDx <= absDy * axisRatio) continue;

      // 速度门限：过滤缓慢移动手部
      const velocityX = absDx / (dtMs / 1000);
      if (velocityX < 0.36) continue;

      // 路径直线度 + 水平同向单调性校验
      let pathLen = 0;
      let totalAbsStepX = 0;
      let sameDirStepX = 0;
      const dirSign = effectiveDx > 0 ? 1 : -1;

      for (let i = startIdx + 1; i <= lastIdx; i += 1) {
        const sDxRaw = samples[i].x - samples[i - 1].x;
        const sDx = this.mirrorX ? -sDxRaw : sDxRaw;
        const sDy = samples[i].y - samples[i - 1].y;
        pathLen += Math.hypot(sDx, sDy);
        totalAbsStepX += Math.abs(sDx);
        if (sDx * dirSign > 0.002) {
          sameDirStepX += Math.abs(sDx);
        }
      }

      const straightness = pathLen > 1e-5 ? netDist / pathLen : 0;
      const directionalConsistency =
        totalAbsStepX > 1e-5 ? sameDirStepX / totalAbsStepX : 0;
      if (straightness < 0.68 || directionalConsistency < 0.75) continue;

      const kind: 'swipe_left' | 'swipe_right' =
        effectiveDx < 0 ? 'swipe_left' : 'swipe_right';

      // 反方向回手保护：刚挥完手 1.4 秒内若未停稳/移出镜头，屏蔽反向回手误触
      const isOppositeToLast =
        this.lastSwipeKind !== null && kind !== this.lastSwipeKind;
      if (
        isOppositeToLast &&
        !this.handSettledSinceLastSwipe &&
        nowTs - this.lastSwipeAt < 1450
      ) {
        continue;
      }

      const score =
        absDx * 1.2 + straightness * 0.15 + directionalConsistency * 0.15;
      if (score > bestScore) {
        bestScore = score;
        const confidence = Math.min(
          0.98,
          0.76 +
            Math.min(0.12, (absDx - threshold) * 0.8) +
            Math.min(0.06, (straightness - 0.68) * 0.25) +
            Math.min(0.04, (directionalConsistency - 0.75) * 0.2)
        );
        best = { kind, confidence };
      }
    }

    return best;
  }
}
