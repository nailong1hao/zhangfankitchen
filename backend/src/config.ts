import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_ROOT = path.resolve(__dirname, '..');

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

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'zhangfan-kitchen-dev-secret-2026',
  dbPath: resolvedDbPath,
  aiBaseUrl: (process.env.AI_BASE_URL || 'http://202.112.194.90:10300/v1').replace(/\/+$/, ''),
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'GLM-5.3-Flash',
  aiProtocol: process.env.AI_PROTOCOL || 'chat',
};
