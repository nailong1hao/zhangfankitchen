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

export const BACKEND_ROOT = path.basename(currentDir) === 'src' || path.basename(currentDir) === 'dist'
  ? path.resolve(currentDir, '..')
  : currentDir;

const envPath = path.join(BACKEND_ROOT, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const rawDbPath = process.env.DB_PATH || './data/zhangfan.sqlite';
const resolvedDbPath = path.isAbsolute(rawDbPath)
  ? rawDbPath
  : path.resolve(BACKEND_ROOT, rawDbPath);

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
}

const encryptionSecret = process.env.AI_KEY_SECRET?.trim() || jwtSecret;
const rawAiApiKey = process.env.AI_API_KEY_ENC || process.env.AI_API_KEY || '';

const rawFrontendDistDir = process.env.FRONTEND_DIST_DIR?.trim() || '';
const resolvedFrontendDistDir = rawFrontendDistDir
  ? path.isAbsolute(rawFrontendDistDir)
    ? rawFrontendDistDir
    : path.resolve(BACKEND_ROOT, rawFrontendDistDir)
  : path.resolve(BACKEND_ROOT, '../frontend/dist');

const rawShowcaseSiteDir = process.env.SHOWCASE_SITE_DIR?.trim() || '';
const resolvedShowcaseSiteDir = rawShowcaseSiteDir
  ? path.isAbsolute(rawShowcaseSiteDir)
    ? rawShowcaseSiteDir
    : path.resolve(BACKEND_ROOT, rawShowcaseSiteDir)
  : '';

const rawTlsCertPath = process.env.TLS_CERT_PATH?.trim() || '';
const rawTlsKeyPath = process.env.TLS_KEY_PATH?.trim() || '';
const resolvedTlsCertPath = rawTlsCertPath
  ? path.isAbsolute(rawTlsCertPath)
    ? rawTlsCertPath
    : path.resolve(BACKEND_ROOT, rawTlsCertPath)
  : '';
const resolvedTlsKeyPath = rawTlsKeyPath
  ? path.isAbsolute(rawTlsKeyPath)
    ? rawTlsKeyPath
    : path.resolve(BACKEND_ROOT, rawTlsKeyPath)
  : '';

export const config = {
  host: process.env.HOST?.trim() || '0.0.0.0',
  port: Number(process.env.PORT || 3001),
  frontendDistDir: resolvedFrontendDistDir,
  showcaseSiteDir: resolvedShowcaseSiteDir,
  tlsCertPath: resolvedTlsCertPath,
  tlsKeyPath: resolvedTlsKeyPath,
  jwtSecret,
  encryptionSecret,
  dbPath: resolvedDbPath,
  aiBaseUrl: (process.env.AI_BASE_URL || 'https://e-flowcode.cc/v1').replace(/\/+$/, ''),
  aiApiKey: decryptSecret(rawAiApiKey, encryptionSecret),
  aiModel: process.env.AI_MODEL || 'claude-haiku-5-5',
  aiProtocol: process.env.AI_PROTOCOL || 'chat',
};
