import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const srcDir = path.join(projectRoot, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destDir = path.join(projectRoot, 'public', 'mediapipe', 'wasm');

if (!fs.existsSync(srcDir)) {
  console.error(`[copy-mediapipe-wasm] 未找到源目录：${srcDir}，请先执行 npm install`);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });
fs.cpSync(srcDir, destDir, { recursive: true, force: true });

const copiedFiles = fs.readdirSync(destDir);
console.log(`[copy-mediapipe-wasm] 已同步 ${copiedFiles.length} 个 WASM 文件到 public/mediapipe/wasm/`);
