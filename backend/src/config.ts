import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { decryptSecret } from './utils/secretCrypto.js';

const currentDir =
  typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

export const BACKEND_ROOT =
  path.basename(currentDir) === 'src' || path.basename(currentDir) === 'dist'
    ? path.resolve(currentDir, '..')
    : currentDir;

const envPath = path.join(BACKEND_ROOT, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

function resolveOptionalPath(raw: string | undefined, fallbackRelative?: string): string {
  const value = raw?.trim() || '';
  if (value) {
    return path.isAbsolute(value) ? value : path.resolve(BACKEND_ROOT, value);
  }
  return fallbackRelative ? path.resolve(BACKEND_ROOT, fallbackRelative) : '';
}

function parseBooleanEnv(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'false' || lowered === '0' || lowered === 'no' || lowered === 'off') {
    return false;
  }
  if (lowered === 'true' || lowered === '1' || lowered === 'yes' || lowered === 'on') {
    return true;
  }
  return defaultValue;
}

const rawPort = process.env.PORT?.trim() || '3001';
const parsedPort = Number.parseInt(rawPort, 10);
if (!Number.isInteger(parsedPort) || String(parsedPort) !== rawPort || parsedPort < 1 || parsedPort > 65535) {
  throw new Error(`[zhangfan-backend] 无效的 PORT 配置：${rawPort}（需为 1-65535 的整数）`);
}

const isProduction = process.env.NODE_ENV === 'production';

const envJwtSecret = process.env.JWT_SECRET?.trim() || '';
let jwtSecret = envJwtSecret;
if (!jwtSecret) {
  if (isProduction) {
    throw new Error(
      '[zhangfan-backend] 生产环境必须配置环境变量 JWT_SECRET，拒绝使用默认密钥启动。'
    );
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn(
    '[zhangfan-backend] 警告：未配置 JWT_SECRET，本地开发模式已生成临时随机密钥（重启后历史登录态将失效），建议在 backend/.env 中配置 JWT_SECRET。'
  );
} else if (
  isProduction &&
  (jwtSecret.length < 32 || jwtSecret === 'change-this-secret-in-production')
) {
  throw new Error(
    '[zhangfan-backend] 生产环境 JWT_SECRET 强度不足（至少 32 位且不可使用示例占位值），拒绝启动。'
  );
}

const encryptionSecret = process.env.AI_KEY_SECRET?.trim() || jwtSecret;
const rawAiApiKey = process.env.AI_API_KEY_ENC || process.env.AI_API_KEY || '';
const aiApiKey = decryptSecret(rawAiApiKey, encryptionSecret);
if (rawAiApiKey.trim() && !aiApiKey) {
  console.warn(
    '[zhangfan-backend] 警告：检测到已配置 AI_API_KEY_ENC/AI_API_KEY，但解密结果为空，AI 助手将降级为离线智能引擎。'
  );
}

const rawAdminPassword = process.env.ADMIN_PASSWORD_ENC || process.env.ADMIN_PASSWORD || '';
const adminPassword = decryptSecret(rawAdminPassword, encryptionSecret);
if (rawAdminPassword.trim() && !adminPassword) {
  console.warn(
    '[zhangfan-backend] 警告：检测到已配置 ADMIN_PASSWORD_ENC/ADMIN_PASSWORD，但解密结果为空，管理员后台登录将处于禁用状态。'
  );
}

const DEV_ONLY_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:3001',
];

// Capacitor WebView 本地源：Android 壳虽然通过 server.url 加载远端同源页面，
// 但离线兜底页（errorPath）等本地资源仍以 https://localhost / capacitor://localhost 为源，生产环境保留
const DEFAULT_CORS_ORIGINS = [
  'https://47.93.11.64:18080',
  ...(isProduction ? [] : DEV_ONLY_CORS_ORIGINS),
  'https://localhost',
  'capacitor://localhost',
];

const DEFAULT_FRAME_ANCESTORS = ['https://nailong1hao.github.io'];

const envFrameAncestors = (process.env.FRAME_ANCESTORS || '')
  .split(/[,\s]+/)
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter((item) => /^https?:\/\/[^/\s]+$/i.test(item));

const frameAncestors = Array.from(new Set([...DEFAULT_FRAME_ANCESTORS, ...envFrameAncestors]));

const envCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const corsOrigins = Array.from(new Set([...DEFAULT_CORS_ORIGINS, ...envCorsOrigins]));

/**
 * 解析 TRUST_PROXY（对应 Express 的 trust proxy 设置）：
 * - 留空 / false / 0：不信任任何代理头（默认，直接对外暴露时使用）
 * - 正整数（如 1）：信任最近的 N 跳反向代理
 * - true：信任全部代理头（仅在后端不可被直连时使用）
 * - 其他字符串：原样交给 Express（如 loopback、10.0.0.0/8）
 */
function parseTrustProxyEnv(raw: string | undefined): boolean | number | string {
  const value = raw?.trim() || '';
  if (!value) return false;
  const lowered = value.toLowerCase();
  if (lowered === 'false' || lowered === 'no' || lowered === 'off' || lowered === '0') return false;
  if (lowered === 'true' || lowered === 'yes' || lowered === 'on') return true;
  if (/^\d+$/.test(value)) return Number.parseInt(value, 10);
  return value;
}

export const config = {
  isProduction,
  host: process.env.HOST?.trim() || '0.0.0.0',
  port: parsedPort,
  frontendDistDir: resolveOptionalPath(process.env.FRONTEND_DIST_DIR, '../frontend/dist'),
  adminDistDir: resolveOptionalPath(process.env.ADMIN_DIST_DIR, '../admin/dist'),
  showcaseSiteDir: resolveOptionalPath(process.env.SHOWCASE_SITE_DIR),
  androidReleasesDir: resolveOptionalPath(process.env.ANDROID_RELEASES_DIR, './releases'),
  videosDir: resolveOptionalPath(process.env.VIDEOS_DIR, './videos'),
  tlsCertPath: resolveOptionalPath(process.env.TLS_CERT_PATH),
  tlsKeyPath: resolveOptionalPath(process.env.TLS_KEY_PATH),
  jwtSecret,
  encryptionSecret,
  dbPath: resolveOptionalPath(process.env.DB_PATH, './data/zhangfan.sqlite'),
  corsOrigins,
  frameAncestors,
  trustProxy: parseTrustProxyEnv(process.env.TRUST_PROXY),
  // 仅在使用受信任 CA 签发的正式域名证书时显式开启 ENABLE_HSTS=true；自签名/裸 IP 证书开启 HSTS 会导致浏览器隐藏“继续访问”入口
  enableHsts: parseBooleanEnv(process.env.ENABLE_HSTS, false),
  enableDemoLogin: parseBooleanEnv(process.env.ENABLE_DEMO_LOGIN, true),
  allowMockUnlock: parseBooleanEnv(process.env.ALLOW_MOCK_UNLOCK, true),
  aiBaseUrl: (process.env.AI_BASE_URL?.trim() || '').replace(/\/+$/, ''),
  aiApiKey,
  aiModel: process.env.AI_MODEL?.trim() || 'claude-haiku-5-5',
  aiModerationModel: process.env.AI_MODERATION_MODEL?.trim() || 'claude-haiku-5-5',
  aiProtocol: process.env.AI_PROTOCOL?.trim() || 'chat',
  adminUsername: process.env.ADMIN_USERNAME?.trim() || 'admin',
  adminPassword,
};
