import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const srcDir = path.join(projectRoot, 'node_modules', 'sql.js', 'dist');
const destDir = path.join(projectRoot, 'public', 'sqlite');

if (!fs.existsSync(srcDir)) {
  console.error(`[copy-sqljs-wasm] 未找到源目录：${srcDir}，请先执行 npm install`);
  process.exit(1);
}

const candidateFiles = [
  'sql-wasm.wasm',
  'sql-wasm.js',
  'sql-wasm-browser.wasm',
  'sql-wasm-browser.js',
];

fs.mkdirSync(destDir, { recursive: true });

let copiedCount = 0;
for (const fileName of candidateFiles) {
  const srcPath = path.join(srcDir, fileName);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, path.join(destDir, fileName));
    copiedCount += 1;
  }
}

const wasmCheck = path.join(destDir, 'sql-wasm.wasm');
if (!fs.existsSync(wasmCheck)) {
  console.error('[copy-sqljs-wasm] 缺少关键产物 public/sqlite/sql-wasm.wasm');
  process.exit(1);
}

console.log(`[copy-sqljs-wasm] 已同步 ${copiedCount} 个 sql.js WASM/JS 文件到 public/sqlite/`);
