import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { Router, type Request, type Response } from 'express';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { config } from '../config.js';
import { getDb } from '../db/database.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

export const mediaRouter = Router();

// ============================================================
// 1. B站教学视频 MP4 流式代理（白名单校验 + 15 分钟缓存 + Range 支持）
// ============================================================
const BVID_REGEX = /^BV[0-9A-Za-z]{10}$/;
const RANGE_HEADER_REGEX = /^bytes=\d*-\d*(?:,\s*\d*-\d*)*$/i;
const BILI_CACHE_TTL_MS = 15 * 60 * 1000;
const BILI_API_TIMEOUT_MS = 10_000;
const BILI_STREAM_CONNECT_TIMEOUT_MS = 12_000;

const BILI_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface BiliResolvedEntry {
  mp4Url: string;
  backupUrl?: string;
  expiresAt: number;
}

const biliUrlCache = new Map<string, BiliResolvedEntry>();
const biliResolveInFlight = new Map<string, Promise<BiliResolvedEntry>>();

function isWhitelistedBvid(bvid: string): boolean {
  const db = getDb();
  const row = db
    .prepare('SELECT 1 AS ok FROM recipe_videos WHERE bvid = ? LIMIT 1;')
    .get(bvid);
  return Boolean(row);
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Referer: 'https://www.bilibili.com',
        Origin: 'https://www.bilibili.com',
        'User-Agent': BILI_CHROME_UA,
        Accept: 'application/json, text/plain, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Bilibili API HTTP ${res.status}`);
    }
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveBiliVideoUrl(bvid: string, forceRefresh = false): Promise<BiliResolvedEntry> {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = biliUrlCache.get(bvid);
    if (cached && cached.expiresAt > now) {
      return cached;
    }
  } else {
    biliUrlCache.delete(bvid);
  }

  const inflight = biliResolveInFlight.get(bvid);
  if (inflight && !forceRefresh) {
    return inflight;
  }

  const task = (async (): Promise<BiliResolvedEntry> => {
    const viewJson = await fetchJsonWithTimeout(
      `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
      BILI_API_TIMEOUT_MS
    );
    const viewData = viewJson.data as
      | { cid?: number; pages?: Array<{ cid?: number }> }
      | undefined;
    const cid = Number(viewData?.cid ?? viewData?.pages?.[0]?.cid ?? 0);
    if (!Number.isFinite(cid) || cid <= 0) {
      throw new Error(`无法解析视频 CID (${bvid})`);
    }

    const playJson = await fetchJsonWithTimeout(
      `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&qn=64&fnval=1&platform=html5&high_quality=1`,
      BILI_API_TIMEOUT_MS
    );
    const playData = playJson.data as
      | { durl?: Array<{ url?: string; backup_url?: string[] }> }
      | undefined;
    const firstDurl = playData?.durl?.[0];
    const mp4Url = typeof firstDurl?.url === 'string' ? firstDurl.url.trim() : '';
    const backupUrl = Array.isArray(firstDurl?.backup_url)
      ? firstDurl.backup_url.find((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))?.trim()
      : undefined;

    if (!/^https?:\/\//i.test(mp4Url)) {
      throw new Error(`未获取到可用的 MP4 流地址 (${bvid})`);
    }

    const entry: BiliResolvedEntry = {
      mp4Url,
      backupUrl,
      expiresAt: Date.now() + BILI_CACHE_TTL_MS,
    };
    biliUrlCache.set(bvid, entry);
    return entry;
  })();

  biliResolveInFlight.set(bvid, task);
  try {
    return await task;
  } finally {
    if (biliResolveInFlight.get(bvid) === task) {
      biliResolveInFlight.delete(bvid);
    }
  }
}

async function openUpstreamMp4(
  url: string,
  method: 'GET' | 'HEAD',
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<globalThis.Response> {
  const headers: Record<string, string> = {
    Referer: 'https://www.bilibili.com',
    'User-Agent': BILI_CHROME_UA,
  };
  if (rangeHeader) {
    headers.Range = rangeHeader;
  }

  const connectController = new AbortController();
  const onParentAbort = () => connectController.abort();
  signal.addEventListener('abort', onParentAbort, { once: true });
  const connectTimer = setTimeout(() => connectController.abort(), BILI_STREAM_CONNECT_TIMEOUT_MS);

  try {
    const upstream = await fetch(url, {
      method,
      headers,
      signal: connectController.signal,
    });
    clearTimeout(connectTimer);
    return upstream;
  } catch (err) {
    clearTimeout(connectTimer);
    throw err;
  }
}

async function handleBiliVideoProxy(req: Request, res: Response): Promise<void> {
  const bvid = String(req.params.bvid ?? '').trim();
  if (!BVID_REGEX.test(bvid)) {
    res.status(400).json({ error: '无效的视频编号' });
    return;
  }
  if (!isWhitelistedBvid(bvid)) {
    res.status(404).json({ error: '该教学视频不在菜谱库白名单内' });
    return;
  }

  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const rangeHeader = rawRange && RANGE_HEADER_REGEX.test(rawRange) ? rawRange : undefined;
  const method: 'GET' | 'HEAD' = req.method === 'HEAD' ? 'HEAD' : 'GET';

  const streamAbortController = new AbortController();
  let activeNodeStream: Readable | null = null;
  let clientClosed = false;

  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      streamAbortController.abort();
      if (activeNodeStream && !activeNodeStream.destroyed) {
        activeNodeStream.destroy();
      }
    }
  });

  try {
    let resolved = await resolveBiliVideoUrl(bvid, false);
    if (clientClosed) return;

    const tryFetch = async (url: string): Promise<globalThis.Response | null> => {
      try {
        return await openUpstreamMp4(url, method, rangeHeader, streamAbortController.signal);
      } catch {
        return null;
      }
    };

    let upstream = await tryFetch(resolved.mp4Url);

    // 若签名过期返回 403/410，清缓存强制重解析一次
    if (upstream && (upstream.status === 403 || upstream.status === 410)) {
      await upstream.body?.cancel().catch(() => {});
      resolved = await resolveBiliVideoUrl(bvid, true);
      if (clientClosed) return;
      upstream = await tryFetch(resolved.mp4Url);
    }

    // 主地址仍失败时尝试备用节点 backupUrl
    if ((!upstream || (!upstream.ok && upstream.status !== 206)) && resolved.backupUrl) {
      await upstream?.body?.cancel().catch(() => {});
      if (clientClosed) return;
      upstream = await tryFetch(resolved.backupUrl);
    }

    if (clientClosed) {
      await upstream?.body?.cancel().catch(() => {});
      return;
    }

    if (!upstream || (upstream.status !== 200 && upstream.status !== 206)) {
      const code = upstream?.status ?? 502;
      await upstream?.body?.cancel().catch(() => {});
      res.status(502).json({ error: `教学视频流拉取失败（上游状态 ${code}）` });
      return;
    }

    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) {
      res.setHeader('Content-Range', contentRange);
    }

    if (method === 'HEAD' || !upstream.body) {
      await upstream.body?.cancel().catch(() => {});
      res.end();
      return;
    }

    activeNodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream);
    activeNodeStream.on('error', (err) => {
      if (clientClosed || (err as { name?: string })?.name === 'AbortError') {
        return;
      }
      console.warn(`[bili-proxy] stream error (${bvid}):`, err.message);
      if (!res.headersSent) {
        res.status(502).json({ error: '视频流传输中断' });
      } else if (!res.writableEnded) {
        res.end();
      }
    });

    activeNodeStream.pipe(res);
  } catch (err) {
    if (clientClosed) return;
    console.warn(`[bili-proxy] resolve/fetch failed (${bvid}):`, err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      res.status(502).json({ error: '教学视频解析失败，请稍后重试' });
    }
  }
}

const biliProxyRateLimit = createRateLimiter({
  bucket: 'bili-video-proxy',
  windowMs: 5 * 60 * 1000,
  maxRequests: 120,
  message: '教学视频请求过于频繁，请稍后再试',
});

mediaRouter.get('/videos/bili/:bvid', biliProxyRateLimit, handleBiliVideoProxy);
mediaRouter.head('/videos/bili/:bvid', biliProxyRateLimit, handleBiliVideoProxy);

// ============================================================
// 2. 中文神经语音合成 GET /api/tts（zh-CN-XiaoxiaoNeural + 磁盘缓存）
// ============================================================
const TTS_VOICE = 'zh-CN-XiaoxiaoNeural';
const TTS_RATE = '-4%';
const TTS_FORMAT = OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;
const TTS_TIMEOUT_MS = 8_000;
const TTS_MAX_TEXT_LEN = 400;
const TTS_MAX_CACHE_FILES = 300;

const ttsRateLimit = createRateLimiter({
  bucket: 'tts-synthesize',
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: '语音播报请求过于频繁，请稍后再试',
});

const ttsInFlight = new Map<string, Promise<Buffer>>();

function getTtsCacheDir(): string {
  return path.join(path.dirname(config.dbPath), 'tts-cache');
}

export function normalizeTtsSpeechText(raw: string): string {
  let s = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    // 移除常见 emoji 和装饰符号
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
    // 单位口语化
    .replace(/(\d+(?:\.\d+)?)\s*(?:kcal|KCAL)/g, '$1千卡')
    .replace(/(\d+(?:\.\d+)?)\s*(?:ml|ML|mL)/g, '$1毫升')
    .replace(/(\d+(?:\.\d+)?)\s*(?:cm|CM)/g, '$1厘米')
    .replace(/(\d+(?:\.\d+)?)\s*(?:kg|KG)/g, '$1千克')
    .replace(/(\d+(?:\.\d+)?)\s*(?:g|G)(?![A-Za-z])/g, '$1克')
    .replace(/\b(?:ml|ML|mL)\b/g, '毫升')
    .replace(/\b(?:cm|CM)\b/g, '厘米')
    .replace(/\b(?:kcal|KCAL)\b/g, '千卡')
    // 去掉步骤与两位数前导零（保留小数 0.5 与 10/20）
    .replace(/第\s*0+(\d+)/g, '第$1')
    .replace(/(?<![\d.])0+(\d)(?!\d)/g, '$1')
    // 避免 SSML XML 特殊字符或冗余符号影响朗读
    .replace(/&/g, '和')
    .replace(/[<>]/g, '')
    .replace(/[*#~`^|_]+/g, ' ')
    .replace(/[·•]+/g, '，')
    .replace(/\s+/g, ' ')
    .trim();

  if (s.length > TTS_MAX_TEXT_LEN) {
    s = s.slice(0, TTS_MAX_TEXT_LEN).trim();
  }
  return s;
}

function pruneTtsCacheDir(cacheDir: string): void {
  try {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.endsWith('.mp3'))
      .map((name) => {
        const fullPath = path.join(cacheDir, name);
        try {
          const stat = fs.statSync(fullPath);
          return { fullPath, mtimeMs: stat.mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((x): x is { fullPath: string; mtimeMs: number } => x !== null);

    if (entries.length <= TTS_MAX_CACHE_FILES) return;

    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    const removeCount = entries.length - TTS_MAX_CACHE_FILES;
    for (let i = 0; i < removeCount; i += 1) {
      try {
        fs.unlinkSync(entries[i].fullPath);
      } catch {
        // ignore individual unlink failure
      }
    }
  } catch {
    // ignore prune errors
  }
}

async function synthesizeEdgeTtsBuffer(cleanText: string): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 5_000,
    synthesisTimeoutMs: TTS_TIMEOUT_MS,
  });

  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    const workPromise = (async (): Promise<Buffer> => {
      await tts.setMetadata(TTS_VOICE, TTS_FORMAT);
      const { audioStream } = tts.toStream(cleanText, { rate: TTS_RATE });
      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        audioStream.on('data', (chunk: Buffer | Uint8Array) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        audioStream.on('end', () => resolve());
        audioStream.on('error', (err) => reject(err));
      });
      const merged = Buffer.concat(chunks);
      if (merged.byteLength === 0) {
        throw new Error('TTS 合成返回空音频');
      }
      return merged;
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutTimer = setTimeout(() => {
        try {
          tts.close();
        } catch {
          // ignore
        }
        reject(new Error('TTS 合成超时'));
      }, TTS_TIMEOUT_MS);
    });

    return await Promise.race([workPromise, timeoutPromise]);
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer);
    try {
      tts.close();
    } catch {
      // ignore
    }
  }
}

function sendAudioBufferWithRange(req: Request, res: Response, buf: Buffer): void {
  const total = buf.byteLength;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const match = rawRange ? /^bytes=(\d*)-(\d*)$/i.exec(rawRange) : null;
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number.parseInt(match[1], 10) : Math.max(0, total - Number.parseInt(match[2], 10));
    const end = match[2] ? Math.min(total - 1, Number.parseInt(match[2], 10)) : total - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
      const slice = buf.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(slice.byteLength));
      res.send(slice);
      return;
    }
  }

  res.status(200);
  res.setHeader('Content-Length', String(total));
  res.send(buf);
}

mediaRouter.get('/tts', ttsRateLimit, async (req: Request, res: Response) => {
  const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
  if (!rawText) {
    res.status(400).json({ error: '缺少语音播报文本' });
    return;
  }
  if (rawText.length > TTS_MAX_TEXT_LEN) {
    res.status(400).json({ error: `单次语音播报文本不能超过 ${TTS_MAX_TEXT_LEN} 字` });
    return;
  }

  const cleanText = normalizeTtsSpeechText(rawText);
  if (!cleanText) {
    res.status(400).json({ error: '语音播报文本无有效可朗读内容' });
    return;
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${TTS_VOICE}|${TTS_RATE}|${cleanText}`, 'utf8')
    .digest('hex');
  const cacheDir = getTtsCacheDir();
  const cacheFilePath = path.join(cacheDir, `${cacheKey}.mp3`);

  // 1. 优先命中磁盘缓存
  try {
    if (fs.existsSync(cacheFilePath)) {
      const stat = fs.statSync(cacheFilePath);
      if (stat.isFile() && stat.size > 0) {
        const cachedBuf = fs.readFileSync(cacheFilePath);
        sendAudioBufferWithRange(req, res, cachedBuf);
        return;
      }
    }
  } catch {
    // 读缓存异常时继续走实时合成
  }

  // 2. 合并同文本并发合成，避免重复打上游
  let task = ttsInFlight.get(cacheKey);
  if (!task) {
    task = (async (): Promise<Buffer> => {
      const audioBuf = await synthesizeEdgeTtsBuffer(cleanText);
      try {
        fs.mkdirSync(cacheDir, { recursive: true });
        const tmpFile = `${cacheFilePath}.tmp.${process.pid}.${Date.now()}`;
        fs.writeFileSync(tmpFile, audioBuf);
        fs.renameSync(tmpFile, cacheFilePath);
        pruneTtsCacheDir(cacheDir);
      } catch (err) {
        console.warn('[tts] 写入磁盘缓存失败（不影响返回）：', err instanceof Error ? err.message : err);
      }
      return audioBuf;
    })();
    ttsInFlight.set(cacheKey, task);
    // finally 派生出的新 Promise 也会携带拒绝结果，必须兜底 catch，避免合成失败时触发 unhandledRejection 拖垮进程
    task
      .finally(() => {
        if (ttsInFlight.get(cacheKey) === task) {
          ttsInFlight.delete(cacheKey);
        }
      })
      .catch(() => {});
  }

  try {
    const audioBuf = await task;
    if (res.writableEnded) return;
    sendAudioBufferWithRange(req, res, audioBuf);
  } catch (err) {
    console.warn('[tts] 语音合成失败，返回 503 交由前端降级：', err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      res.status(503).json({ error: '云端语音暂不可用，请使用本地播报' });
    }
  }
});
