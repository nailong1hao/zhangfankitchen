import fs from 'node:fs';
import https from 'node:https';
import { createApp } from './app.js';
import { config } from './config.js';
import { initDatabase } from './db/database.js';

async function main() {
  await initDatabase();
  const app = createApp();
  const useHttps =
    Boolean(config.tlsCertPath && config.tlsKeyPath) &&
    fs.existsSync(config.tlsCertPath) &&
    fs.existsSync(config.tlsKeyPath);

  if (useHttps) {
    const server = https.createServer(
      {
        cert: fs.readFileSync(config.tlsCertPath),
        key: fs.readFileSync(config.tlsKeyPath),
      },
      app
    );
    server.listen(config.port, config.host, () => {
      console.log(
        `[zhangfan-backend] listening on https://${config.host}:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
      );
    });
  } else {
    app.listen(config.port, config.host, () => {
      console.log(
        `[zhangfan-backend] listening on http://${config.host}:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
      );
    });
  }
}

main().catch((err) => {
  console.error('[zhangfan-backend] failed to start:', err);
  process.exit(1);
});
