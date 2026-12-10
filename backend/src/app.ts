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
      const message = err instanceof Error ? err.message : 'Internal Server Error';
      console.error('[API Error]', err);
      res.status(500).json({ error: message });
    }
  );

  return app;
}
