import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const srcDbDir = path.join(backendRoot, 'src', 'db');
const distDbDir = path.join(backendRoot, 'dist', 'db');

fs.mkdirSync(distDbDir, { recursive: true });
for (const file of ['schema.sql', 'seedCatalog.json']) {
  const srcFile = path.join(srcDbDir, file);
  if (fs.existsSync(srcFile)) {
    fs.copyFileSync(srcFile, path.join(distDbDir, file));
  }
}
