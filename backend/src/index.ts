import { createApp } from './app.js';
import { config } from './config.js';
import { initDatabase } from './db/database.js';

async function main() {
  await initDatabase();
  const app = createApp();
  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[zhangfan-backend] listening on http://127.0.0.1:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
    );
  });
}

main().catch((err) => {
  console.error('[zhangfan-backend] failed to start:', err);
  process.exit(1);
});
