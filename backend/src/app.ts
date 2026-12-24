import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { BACKEND_ROOT, config } from './config.js';
import { getDatabaseEngineLabel } from './db/database.js';
import { isAdminAuthConfigured } from './middleware/adminAuth.js';
import { adminRouter } from './routes/admin.js';
import { appRouter } from './routes/app.js';
import { authRouter } from './routes/auth.js';
import { mediaRouter } from './routes/media.js';

interface AndroidReleasePayload {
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

const DEFAULT_ANDROID_DOWNLOAD_URL = '/downloads/zhangfan-latest.apk';

// Vite 默认产物命名：assets/[name]-[hash].[ext]，hash 为 8 位 base64url 字符（如 index-R6mSngTn.js、MeasureVisual-D35RId9-.js）
const VITE_HASHED_ASSET_RE = /\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|mjs|css|woff2?)$/;

function buildEmptyAndroidRelease(): AndroidReleasePayload {
  return {
    available: false,
    versionCode: 0,
    versionName: '',
    downloadUrl: DEFAULT_ANDROID_DOWNLOAD_URL,
    sha256: '',
    sizeBytes: 0,
    releaseNotes: '',
    forceUpdate: false,
    publishedAt: '',
  };
}

function readAndroidReleaseMetadata(): AndroidReleasePayload {
  const manifestPath = path.join(config.androidReleasesDir, 'android-release.json');
  if (!fs.existsSync(manifestPath)) {
    return buildEmptyAndroidRelease();
  }
  try {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return buildEmptyAndroidRelease();
    }
    const versionCode = Number(parsed.versionCode ?? 0);
    const sizeBytes = Number(parsed.sizeBytes ?? 0);
    return {
      available: true,
      versionCode: Number.isFinite(versionCode) ? Math.max(0, Math.round(versionCode)) : 0,
      versionName: typeof parsed.versionName === 'string' ? parsed.versionName : '',
      downloadUrl:
        typeof parsed.downloadUrl === 'string' && parsed.downloadUrl.trim()
          ? parsed.downloadUrl.trim()
          : DEFAULT_ANDROID_DOWNLOAD_URL,
      sha256: typeof parsed.sha256 === 'string' ? parsed.sha256 : '',
      sizeBytes: Number.isFinite(sizeBytes) ? Math.max(0, Math.round(sizeBytes)) : 0,
      releaseNotes: typeof parsed.releaseNotes === 'string' ? parsed.releaseNotes : '',
      forceUpdate: Boolean(parsed.forceUpdate),
      publishedAt: typeof parsed.publishedAt === 'string' ? parsed.publishedAt : '',
    };
  } catch (err) {
    console.warn('[zhangfan-backend] 读取 android-release.json 失败：', err);
    return buildEmptyAndroidRelease();
  }
}

function resolveFrontendDistDir(): string | null {
  const candidates = [config.frontendDistDir];
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

function resolveShowcaseSiteDir(): string | null {
  if (config.showcaseSiteDir && fs.existsSync(path.join(config.showcaseSiteDir, 'index.html'))) {
    return config.showcaseSiteDir;
  }
  return null;
}

function resolveAdminDistDir(): string | null {
  if (config.adminDistDir && fs.existsSync(path.join(config.adminDistDir, 'index.html'))) {
    return config.adminDistDir;
  }
  return null;
}

const SIMMER_VIDEO_FALLBACK_IDS = new Set([
  'r-steamed-fish',
  'r-oat-egg-plate',
  'r-fermented-rice-balls',
  'r-tomato-beef-soup',
  'r-baby-steamed-egg',
  'r-pumpkin-soup',
  'r-chestnut-chicken',
]);

const PREP_VIDEO_FALLBACK_IDS = new Set([
  'r-garlic-broccoli',
  'r-mango-pomelo-sago',
  'r-osmanthus-latte',
  'r-caramel-pudding',
  'r-shrimp-salad',
]);

function resolveBuiltinRecipeVideoFallback(
  filename: string,
  frontendDistDir: string | null
): string | null {
  if (!/^[a-z0-9-]+\.mp4$/i.test(filename)) {
    return null;
  }
  const recipeId = filename.replace(/\.mp4$/i, '').toLowerCase();
  const clipName = SIMMER_VIDEO_FALLBACK_IDS.has(recipeId)
    ? 'simmer-pot.mp4'
    : PREP_VIDEO_FALLBACK_IDS.has(recipeId)
      ? 'prep-chop.mp4'
      : 'wok-stirfry.mp4';

  const candidates = [
    frontendDistDir ? path.join(frontendDistDir, 'videos', clipName) : '',
    path.resolve(BACKEND_ROOT, '../frontend/public/videos', clipName),
    path.resolve(BACKEND_ROOT, '../frontend/dist/videos', clipName),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // ignore fs error and try next fallback
    }
  }
  return null;
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // 仅在显式配置 TRUST_PROXY 时才从 X-Forwarded-For 解析 req.ip，防止客户端伪造 IP 绕过限流
  app.set('trust proxy', config.trustProxy);

  const frontendDistDir = resolveFrontendDistDir();
  const showcaseSiteDir = resolveShowcaseSiteDir();
  const adminDistDir = resolveAdminDistDir();

  const allowedFrameAncestors = config.frameAncestors;
  const publicFrameAncestorsCsp = `frame-ancestors 'self'${
    allowedFrameAncestors.length > 0 ? ` ${allowedFrameAncestors.join(' ')}` : ''
  }`;
  const publicPermissionsAllow =
    allowedFrameAncestors.length > 0
      ? `self ${allowedFrameAncestors.map((origin) => `"${origin}"`).join(' ')}`
      : 'self';

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.secure && config.enableHsts) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const isProtectedPath =
      req.path === '/admin' ||
      req.path.startsWith('/admin/') ||
      req.path === '/api' ||
      req.path.startsWith('/api/');

    if (isProtectedPath) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' https:; font-src 'self' data: https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
      );
      res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self)');
    } else {
      res.setHeader(
        'Content-Security-Policy',
        `object-src 'none'; base-uri 'self'; form-action 'self'; ${publicFrameAncestorsCsp}`
      );
      res.setHeader(
        'Permissions-Policy',
        `camera=(${publicPermissionsAllow}), microphone=(${publicPermissionsAllow})`
      );
    }
    next();
  });

  app.use(compression());

  const allowedOrigins = new Set(config.corsOrigins);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );

  // 普通接口限制 1mb，仅含图片/附件上传的路由放宽至 6mb
  const largeJsonPaths = new Set([
    '/api/posts',
    '/api/check-ins',
    '/api/seasonal-dishes',
    '/api/drafts',
    '/api/creatives',
    '/api/assistant/chat',
  ]);
  const jsonParserDefault = express.json({ limit: '1mb' });
  const jsonParserLarge = express.json({ limit: '6mb' });
  app.use((req, res, next) => {
    if (largeJsonPaths.has(req.path)) {
      jsonParserLarge(req, res, next);
      return;
    }
    jsonParserDefault(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      engine: getDatabaseEngineLabel(),
      aiConfigured: Boolean(config.aiBaseUrl && config.aiApiKey),
      ...(config.isProduction ? {} : { aiModel: config.aiModel, aiModerationModel: config.aiModerationModel }),
      frontendServed: Boolean(frontendDistDir),
      adminServed: Boolean(adminDistDir),
      adminAuthConfigured: isAdminAuthConfigured(),
      ...(showcaseSiteDir ? { showcaseServed: true } : {}),
    });
  });

  // 免鉴权：Android 原生 APK 自动更新元数据接口
  app.get('/api/app/android-release', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readAndroidReleaseMetadata());
  });

  // 免鉴权：Android 最新安装包下载（流式发送，HEAD 请求短路返回元数据头）
  app.get('/downloads/zhangfan-latest.apk', (req, res, next) => {
    const apkPath = path.join(config.androidReleasesDir, 'zhangfan-latest.apk');
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({ error: '暂无可下载的 Android 安装包' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(apkPath);
      if (!stat.isFile()) {
        res.status(404).json({ error: '暂无可下载的 Android 安装包' });
        return;
      }
    } catch {
      res.status(404).json({ error: '暂无可下载的 Android 安装包' });
      return;
    }

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Content-Disposition', 'attachment; filename="zhangfan-latest.apk"');
    res.setHeader('Content-Length', String(stat.size));

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(apkPath);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy(err);
      }
    });
    res.on('close', () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    });
    stream.pipe(res);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', mediaRouter);
  app.use('/api', appRouter);

  // 未匹配的 API 路由一律返回 JSON 404，避免落入前端 HTML 回退
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });

  // 独立管理员后台挂载（/admin/），置于前端 SPA 回退之前
  if (adminDistDir) {
    const adminIndexHtmlPath = path.join(adminDistDir, 'index.html');
    app.use((req, res, next) => {
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        req.path === '/admin' &&
        !req.originalUrl.startsWith('/admin/')
      ) {
        const queryIdx = req.originalUrl.indexOf('?');
        const querySuffix = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
        res.redirect(301, `/admin/${querySuffix}`);
        return;
      }
      next();
    });

    app.use(
      '/admin',
      express.static(adminDistDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          const baseName = path.basename(normalized);
          if (baseName === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (VITE_HASHED_ASSET_RE.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
          }
        },
      })
    );

    app.use('/admin', (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const ext = path.extname(req.path);
      if (ext) {
        res.status(404).type('text/plain; charset=utf-8').send('Not Found');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(adminIndexHtmlPath);
    });
  }

  // 独立展示网站挂载（/site/），置于前端 SPA 回退之前
  if (showcaseSiteDir) {
    app.use((req, res, next) => {
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        req.path === '/site' &&
        !req.originalUrl.startsWith('/site/')
      ) {
        const queryIdx = req.originalUrl.indexOf('?');
        const querySuffix = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
        res.redirect(301, `/site/${querySuffix}`);
        return;
      }
      next();
    });

    app.use(
      '/site',
      express.static(showcaseSiteDir, {
        index: 'index.html',
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          const ext = path.extname(normalized).toLowerCase();
          if (VITE_HASHED_ASSET_RE.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (ext === '.html' || ext === '.js' || ext === '.css') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    // /site/* 未命中文件返回独立 404，不回退到主站 SPA index.html
    app.use('/site', (_req, res) => {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
    });
  }

  // 自托管菜谱实拍视频（/videos/recipes/<recipeId>.mp4）优先从磁盘目录提供，
  // 若本地开发/CI 尚未部署全量视频，自动回退到本地轻量实拍片段，保证 HTTP 200/206 可播
  const recipeVideosDir = path.join(config.videosDir, 'recipes');
  app.use(
    '/videos/recipes',
    express.static(recipeVideosDir, {
      maxAge: '7d',
      acceptRanges: true,
      fallthrough: true,
    })
  );

  app.get('/videos/recipes/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    const fallbackPath = resolveBuiltinRecipeVideoFallback(filename, frontendDistDir);
    if (!fallbackPath) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    res.sendFile(fallbackPath);
  });

  app.use('/videos/recipes', (_req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  });

  // 同源静态托管已构建的 frontend/dist
  if (frontendDistDir) {
    const indexHtmlPath = path.join(frontendDistDir, 'index.html');
    app.use(
      express.static(frontendDistDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          const baseName = path.basename(normalized);
          if (baseName === 'index.html' || baseName === 'sw.js' || baseName === 'version.json') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (VITE_HASHED_ASSET_RE.test(normalized)) {
            // 仅 Vite 构建产物（文件名带内容哈希）可永久缓存
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            normalized.includes('/assets/') ||
            normalized.includes('/mediapipe/') ||
            normalized.includes('/videos/')
          ) {
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path === '/admin' ||
        req.path.startsWith('/admin/') ||
        req.path === '/site' ||
        req.path.startsWith('/site/') ||
        req.path === '/downloads' ||
        req.path.startsWith('/downloads/')
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(indexHtmlPath);
    });
  }

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }

      const rawMessage = err instanceof Error ? err.message : String(err ?? '');
      const errObj = err as { status?: unknown; type?: unknown };
      console.error('[API Error]', err);

      if (errObj?.type === 'entity.too.large') {
        res.status(413).json({ error: '请求体过大，请压缩图片或精简内容后重试' });
        return;
      }
      if (errObj?.type === 'entity.parse.failed') {
        res.status(400).json({ error: '请求体 JSON 格式有误' });
        return;
      }

      if (/UNIQUE constraint failed|PRIMARY KEY constraint failed/i.test(rawMessage)) {
        res.status(409).json({ error: '记录已存在或标识冲突，请勿重复提交' });
        return;
      }
      if (/FOREIGN KEY constraint failed/i.test(rawMessage)) {
        res.status(400).json({ error: '关联数据不存在或请求参数无效' });
        return;
      }

      const status = typeof errObj?.status === 'number' ? Number(errObj.status) : 500;
      if (status >= 400 && status < 500) {
        res.status(status).json({ error: '请求参数有误' });
        return;
      }

      res.status(500).json({ error: '服务器内部错误，请稍后重试' });
    }
  );

  return app;
}
