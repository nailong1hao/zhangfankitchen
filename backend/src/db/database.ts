import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import { seedCatalogAndDemoIfNeeded } from './seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbInstance: DatabaseSync | null = null;
let lastSyncedAt = new Date().toISOString();

function resolveSchemaPath(): string {
  const localPath = path.join(__dirname, 'schema.sql');
  if (fs.existsSync(localPath)) return localPath;
  const srcPath = path.resolve(__dirname, '../../src/db/schema.sql');
  if (fs.existsSync(srcPath)) return srcPath;
  throw new Error('Cannot locate schema.sql');
}

export function touchSyncedAt(): string {
  lastSyncedAt = new Date().toISOString();
  return lastSyncedAt;
}

export function getLastSyncedAt(): string {
  return lastSyncedAt;
}

export function initDatabase(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbDir = path.dirname(config.dbPath);
  fs.mkdirSync(dbDir, { recursive: true });

  const db = new DatabaseSync(config.dbPath);
  const schemaSql = fs.readFileSync(resolveSchemaPath(), 'utf8');
  db.exec(schemaSql);

  seedCatalogAndDemoIfNeeded(db);
  dbInstance = db;
  touchSyncedAt();
  return db;
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function runTx<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    touchSyncedAt();
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function checkpointDatabase(): void {
  const db = getDb();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
}

export function getDatabaseFileBytes(): Buffer {
  checkpointDatabase();
  return fs.readFileSync(config.dbPath);
}

export function getDatabaseFileSize(): number {
  try {
    checkpointDatabase();
    const stat = fs.statSync(config.dbPath);
    return stat.size;
  } catch {
    return 0;
  }
}
