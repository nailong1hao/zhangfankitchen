import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { getDatabaseEngineLabel } from './db/database.js';
import { appRouter } from './routes/app.js';
import { authRouter } from './routes/auth.js';

export function createApp(): express.Express {
  const app = express();

  app.use(compression());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));

  // 兼容 Netlify Functions 代理路径前缀
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = req.url.slice('/.netlify/functions/api'.length) || '/';
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      engine: getDatabaseEngineLabel(),
      aiConfigured: Boolean(config.aiBaseUrl && config.aiApiKey),
      aiModel: config.aiModel,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', appRouter);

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
