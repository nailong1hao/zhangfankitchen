import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readBuildVersionMeta() {
  const versionFile = path.join(__dirname, 'public', 'version.json');
  try {
    if (fs.existsSync(versionFile)) {
      const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf-8'));
      if (parsed?.version && parsed?.buildId) {
        return {
          version: String(parsed.version),
          buildId: String(parsed.buildId),
          buildTime: String(parsed.buildTime || new Date().toISOString()),
        };
      }
    }
  } catch {
    // 回退至 package.json 与当前时间
  }

  let pkgVersion = '1.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf-8'));
    if (pkg?.version) pkgVersion = String(pkg.version);
  } catch {
    // 忽略读取异常
  }

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    version: pkgVersion,
    buildId: `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
    buildTime: now.toISOString(),
  };
}

const buildMeta = readBuildVersionMeta();

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(buildMeta.version),
    __APP_BUILD_ID__: JSON.stringify(buildMeta.buildId),
    __APP_BUILD_TIME__: JSON.stringify(buildMeta.buildTime),
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});
