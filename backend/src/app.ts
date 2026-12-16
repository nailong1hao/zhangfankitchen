import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { getDatabaseEngineLabel } from './db/database.js';
import { appRouter } from './routes/app.js';
import { authRouter } from './routes/auth.js';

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

export function createApp(): express.Express {
  const app = express();
  const frontendDistDir = resolveFrontendDistDir();
  const showcaseSiteDir = resolveShowcaseSiteDir();

  app.use(compression());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      engine: getDatabaseEngineLabel(),
      aiConfigured: Boolean(config.aiBaseUrl && config.aiApiKey),
      aiModel: config.aiModel,
      frontendServed: Boolean(frontendDistDir),
      ...(showcaseSiteDir ? { showcaseServed: true } : {}),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', appRouter);

  // 未匹配的 API 路由一律返回 JSON 404，避免落入前端 HTML 回退
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });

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
          if (ext === '.html' || ext === '.js' || ext === '.css') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
  }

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
          } else if (
            normalized.includes('/assets/') ||
            normalized.includes('/mediapipe/') ||
            normalized.includes('/videos/')
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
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
      if (req.path === '/api' || req.path.startsWith('/api/')) {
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
      _next: express.NextFunction
    ) => {
      const rawMessage = err instanceof Error ? err.message : String(err ?? '');
      console.error('[API Error]', err);

      if (/UNIQUE constraint failed|PRIMARY KEY constraint failed/i.test(rawMessage)) {
        res.status(409).json({ error: '记录已存在或标识冲突，请勿重复提交' });
        return;
      }
      if (/FOREIGN KEY constraint failed/i.test(rawMessage)) {
        res.status(400).json({ error: '关联数据不存在或请求参数无效' });
        return;
      }

      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? Number((err as { status: number }).status)
          : 500;
      if (status >= 400 && status < 500) {
        res.status(status).json({ error: rawMessage || '请求参数有误' });
        return;
      }

      res.status(500).json({ error: '服务器内部错误，请稍后重试' });
    }
  );

  return app;
}
