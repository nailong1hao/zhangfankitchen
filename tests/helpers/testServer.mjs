import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');

export async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

/**
 * 启动本地可控 Mock OpenAI 上游，用于精确验证 Haiku 5.5 审核与 AI 助手各类响应与故障降级
 */
export async function startMockAiServer(handler) {
  const requests = [];
  let activeHandler = handler;

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    let parsedBody = null;
    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsedBody = null;
    }

    const record = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: parsedBody,
      rawBody,
    };
    requests.push(record);

    try {
      const result = await activeHandler(record, req, res);
      if (res.writableEnded) return;
      const status = result?.status ?? 200;
      const payload = result?.body ?? {
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: 'approve',
                riskLevel: 'low',
                score: 8,
                categories: ['正常分享'],
                reason: 'Mock AI 判定安全通过',
              }),
            },
          },
        ],
      };
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
    } catch (err) {
      if (!res.writableEnded) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: String(err) }));
      }
    }
  });

  const port = await getFreePort();
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    requests,
    setHandler(fn) {
      activeHandler = fn;
    },
    clearRequests() {
      requests.length = 0;
    },
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * 在隔离的临时 SQLite 数据库与随机端口上启动真实编译产物 backend/dist/index.js
 */
export async function startTestServer(options = {}) {
  const port = options.port ?? (await getFreePort());
  const tmpDir =
    options.tmpDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'zhangfan-test-'));
  const dbPath = options.dbPath ?? path.join(tmpDir, 'test.sqlite');
  const keepTmpDirOnStop = Boolean(options.keepTmpDirOnStop);

  const backendEntry = path.join(WORKSPACE_ROOT, 'backend', 'dist', 'index.js');
  if (!fs.existsSync(backendEntry)) {
    throw new Error(`找不到后端构建产物：${backendEntry}，请先执行 npm run build:backend`);
  }

  const env = {
    ...process.env,
    NODE_ENV: options.nodeEnv ?? 'development',
    HOST: '127.0.0.1',
    PORT: String(port),
    DB_PATH: dbPath,
    JWT_SECRET: options.jwtSecret ?? 'test-jwt-secret-must-be-at-least-32-chars-long-001',
    AI_KEY_SECRET: options.aiKeySecret ?? 'test-aes-secret-must-be-at-least-32-chars-long-001',
    TLS_CERT_PATH: '',
    TLS_KEY_PATH: '',
    AI_BASE_URL: options.aiBaseUrl ?? '',
    AI_API_KEY: options.aiApiKey ?? '',
    AI_API_KEY_ENC: '',
    AI_MODEL: options.aiModel ?? 'claude-haiku-5-5',
    AI_MODERATION_MODEL: options.aiModerationModel ?? 'claude-haiku-5-5',
    ADMIN_USERNAME: options.adminUsername ?? 'admin',
    ADMIN_PASSWORD: options.adminPassword ?? 'test-admin-secret-99',
    ADMIN_PASSWORD_ENC: '',
    ENABLE_DEMO_LOGIN: options.enableDemoLogin ?? 'true',
    ALLOW_MOCK_UNLOCK: options.allowMockUnlock ?? 'true',
    FRONTEND_DIST_DIR:
      options.frontendDistDir ?? path.join(WORKSPACE_ROOT, 'frontend', 'dist'),
    ADMIN_DIST_DIR:
      options.adminDistDir ?? path.join(WORKSPACE_ROOT, 'admin', 'dist'),
    SHOWCASE_SITE_DIR:
      options.showcaseSiteDir ?? path.join(WORKSPACE_ROOT, 'site-src', 'dist'),
    ...(options.extraEnv ?? {}),
  };

  const child = spawn(process.execPath, [backendEntry], {
    cwd: path.join(WORKSPACE_ROOT, 'backend'),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => {
    stdout += d.toString();
  });
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(urlPath, opts = {}) {
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`;
    }
    let body = opts.rawBody;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method: opts.method ?? 'GET',
      headers,
      body,
      redirect: opts.redirect ?? 'follow',
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  // 等待健康检查就绪
  let ready = false;
  for (let i = 0; i < 60; i += 1) {
    if (child.exitCode !== null) {
      throw new Error(
        `测试后端提前退出 (code=${child.exitCode}):\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
      );
    }
    try {
      const r = await request('/api/health');
      if (r.status === 200 && r.json?.ok) {
        ready = true;
        break;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!ready) {
    child.kill('SIGKILL');
    throw new Error(`测试后端启动超时：\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`);
  }

  return {
    baseUrl,
    port,
    tmpDir,
    dbPath,
    request,
    getLogs() {
      return { stdout, stderr };
    },
    async stop() {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (child.exitCode === null) child.kill('SIGKILL');
            resolve();
          }, 4000);
          child.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      if (!keepTmpDirOnStop) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  };
}
