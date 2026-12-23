import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { createApp } from './app.js';
import { config } from './config.js';
import { flushIfDirty, initDatabase } from './db/database.js';

const ts = () => new Date().toISOString();

// 全局兜底：未处理的 Promise 拒绝只记录日志并继续服务，避免单个上游异常拖垮整个进程
process.on('unhandledRejection', (reason) => {
  console.error(`[${ts()}] [zhangfan-backend] 未处理的 Promise 拒绝：`, reason);
});

// 未捕获的同步异常意味着进程状态不可信：先尽力落盘再退出，交由进程守护重启
process.on('uncaughtException', (err) => {
  console.error(`[${ts()}] [zhangfan-backend] 未捕获的异常，即将落盘并退出：`, err);
  try {
    flushIfDirty();
  } catch (flushErr) {
    console.error(`[${ts()}] [zhangfan-backend] 异常退出前落盘失败：`, flushErr);
  }
  process.exit(1);
});

async function main() {
  await initDatabase();
  const app = createApp();

  const tlsConfigured = Boolean(config.tlsCertPath || config.tlsKeyPath);
  const certExists = Boolean(config.tlsCertPath) && fs.existsSync(config.tlsCertPath);
  const keyExists = Boolean(config.tlsKeyPath) && fs.existsSync(config.tlsKeyPath);
  const useHttps = certExists && keyExists;

  if (tlsConfigured && !useHttps) {
    console.warn(
      `[${ts()}] [zhangfan-backend] 警告：已配置 TLS_CERT_PATH/TLS_KEY_PATH，但证书文件不存在（cert=${certExists}, key=${keyExists}），已回退为 HTTP 模式启动。`
    );
  }

  let server: http.Server | https.Server;
  if (useHttps) {
    server = https.createServer(
      {
        cert: fs.readFileSync(config.tlsCertPath),
        key: fs.readFileSync(config.tlsKeyPath),
      },
      app
    );
    server.listen(config.port, config.host, () => {
      console.log(
        `[${ts()}] [zhangfan-backend] listening on https://${config.host}:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
      );
    });
  } else {
    server = http.createServer(app);
    server.listen(config.port, config.host, () => {
      console.log(
        `[${ts()}] [zhangfan-backend] listening on http://${config.host}:${config.port} (db: ${config.dbPath}, ai: ${config.aiModel})`
      );
    });
  }

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[${ts()}] [zhangfan-backend] 收到 ${signal}，正在安全落盘并关闭服务...`);
    try {
      flushIfDirty();
    } catch (err) {
      console.error(`[${ts()}] [zhangfan-backend] 关闭前落盘失败：`, err);
    }

    const forceTimer = setTimeout(() => {
      console.warn(`[${ts()}] [zhangfan-backend] 等待连接关闭超时，强制退出进程`);
      try {
        flushIfDirty();
      } catch (err) {
        console.error(`[${ts()}] [zhangfan-backend] 强制退出前落盘失败：`, err);
      }
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      // 等待存量连接期间可能产生新写入，退出前再同步落盘一次
      try {
        flushIfDirty();
      } catch (err) {
        console.error(`[${ts()}] [zhangfan-backend] 关闭前落盘失败：`, err);
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(`[${ts()}] [zhangfan-backend] failed to start:`, err);
  process.exit(1);
});
