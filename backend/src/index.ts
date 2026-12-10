import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { initDatabase } from './db/database.js';
import { appRouter } from './routes/app.js';
import { authRouter } from './routes/auth.js';

initDatabase();

const app = express();

app.use(compression());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: 'node:sqlite',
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

app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `[zhangfan-backend] listening on http://127.0.0.1:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
  );
});
