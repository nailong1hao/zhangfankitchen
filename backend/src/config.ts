import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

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

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'zhangfan-kitchen-dev-secret-2026',
  dbPath: resolvedDbPath,
  aiBaseUrl: (process.env.AI_BASE_URL || 'https://e-flowcode.cc/v1').replace(/\/+$/, ''),
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'claude-haiku-5-5',
  aiProtocol: process.env.AI_PROTOCOL || 'chat',
};
