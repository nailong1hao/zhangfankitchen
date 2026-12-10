import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const pkgPath = path.join(projectRoot, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const buildId =
  `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
  `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

const versionMeta = {
  version: pkg.version || '1.0.0',
  buildId,
  buildTime: now.toISOString(),
  notes: '现代柔光视觉、课堂评审架构重构、MediaPipe 隔空手势控屏与在线热更新支持',
};

const publicDir = path.join(projectRoot, 'public');
fs.mkdirSync(publicDir, { recursive: true });
const outPath = path.join(publicDir, 'version.json');
fs.writeFileSync(outPath, `${JSON.stringify(versionMeta, null, 2)}\n`, 'utf-8');

console.log(`[generate-version] 已生成 public/version.json (v${versionMeta.version} · ${versionMeta.buildId})`);
