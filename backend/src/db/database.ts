import fs from 'node:fs';
import path from 'node:path';
import { getStore } from '@netlify/blobs';
import type { BindParams, Database, SqlJsStatic, SqlValue } from 'sql.js';
import { config } from '../config.js';
import { formatChinaTimeHHMMSS } from '../utils/timeFormat.js';
import { SCHEMA_SQL } from './schemaSql.js';
import { seedCatalogAndDemoIfNeeded } from './seed.js';

export type SQLInputValue = string | number | bigint | Uint8Array | null | undefined | boolean;

export interface SqlStatement {
  get: (...params: SQLInputValue[]) => Record<string, unknown> | undefined;
  all: (...params: SQLInputValue[]) => Array<Record<string, unknown>>;
  run: (...params: SQLInputValue[]) => void;
}

export interface SqlDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqlStatement;
}

const BLOB_STORE_NAME = 'zhangfan-db';
const BLOB_KEY = 'main.sqlite';

let sqlStatic: SqlJsStatic | null = null;
let rawDb: Database | null = null;
let compatDb: SqlDb | null = null;
let lastSyncedAt = formatChinaTimeHHMMSS();
let currentBlobEtag: string | null = null;
let dirty = false;

export function isServerlessRuntime(): boolean {
  return Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export function getDatabaseEngineLabel(): 'sqlite-blobs' | 'sqlite-wasm' {
  return isServerlessRuntime() ? 'sqlite-blobs' : 'sqlite-wasm';
}

function sanitizeParams(params: SQLInputValue[]): BindParams {
  return params.map((v): SqlValue => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'bigint') return Number(v);
    return v;
  });
}

function wrapSqlJsDb(db: Database): SqlDb {
  return {
    exec(sql: string) {
      db.exec(sql);
      dirty = true;
    },
    prepare(sql: string): SqlStatement {
      return {
        get(...params: SQLInputValue[]) {
          const stmt = db.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(sanitizeParams(params));
            }
            if (!stmt.step()) return undefined;
            return stmt.getAsObject() as Record<string, unknown>;
          } finally {
            stmt.free();
          }
        },
        all(...params: SQLInputValue[]) {
          const stmt = db.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(sanitizeParams(params));
            }
            const rows: Array<Record<string, unknown>> = [];
            while (stmt.step()) {
              rows.push(stmt.getAsObject() as Record<string, unknown>);
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
        run(...params: SQLInputValue[]) {
          const stmt = db.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.run(sanitizeParams(params));
            } else {
              stmt.run();
            }
            dirty = true;
          } finally {
            stmt.free();
          }
        },
      };
    },
  };
}

async function ensureSqlJs(): Promise<SqlJsStatic> {
  if (sqlStatic) return sqlStatic;
  const mod = await import('sql.js/dist/sql-wasm-inline.js');
  const loader = (mod.default ?? mod) as unknown as (cfg?: unknown) => Promise<SqlJsStatic>;
  sqlStatic = await loader();
  return sqlStatic;
}

export function touchSyncedAt(): string {
  lastSyncedAt = formatChinaTimeHHMMSS();
  return lastSyncedAt;
}

export function getLastSyncedAt(): string {
  return lastSyncedAt;
}

function loadFromBytes(SQL: SqlJsStatic, bytes?: Uint8Array | null): SqlDb {
  if (rawDb) {
    try {
      rawDb.close();
    } catch {
      // ignore
    }
  }
  const instance = bytes && bytes.byteLength > 0 ? new SQL.Database(bytes) : new SQL.Database();
  const wrapped = wrapSqlJsDb(instance);
  rawDb = instance;
  compatDb = wrapped;
  instance.exec(SCHEMA_SQL);
  const ensureColumn = (table: string, column: string, definition: string): boolean => {
    const cols = wrapped.prepare(`PRAGMA table_info(${table});`).all();
    const names = new Set(cols.map((c) => String(c.name ?? '')));
    if (names.has(column)) return false;
    instance.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    return true;
  };
  let schemaMigrated = false;
  schemaMigrated = ensureColumn('user_profiles', 'theme_id', "TEXT NOT NULL DEFAULT ''") || schemaMigrated;
  schemaMigrated = ensureColumn('user_profiles', 'ui_style_id', "TEXT NOT NULL DEFAULT ''") || schemaMigrated;
  schemaMigrated = ensureColumn('check_ins', 'mood_id', 'TEXT') || schemaMigrated;
  schemaMigrated = ensureColumn('check_ins', 'mood_label', 'TEXT') || schemaMigrated;
  schemaMigrated = ensureColumn('creatives', 'video_url', 'TEXT') || schemaMigrated;
  schemaMigrated = ensureColumn('recipe_ingredients', 'spoon_count', 'REAL') || schemaMigrated;
  schemaMigrated = ensureColumn('recipe_ingredients', 'spoon_type', 'TEXT') || schemaMigrated;
  schemaMigrated = ensureColumn('recipe_ingredients', 'gram_hint', 'TEXT') || schemaMigrated;

  const wasSeeded = wrapped
    .prepare("SELECT value FROM app_meta WHERE key = 'catalog_seeded' LIMIT 1;")
    .get();
  const seedUpgraded = seedCatalogAndDemoIfNeeded(wrapped);
  dirty = !bytes || bytes.byteLength === 0 || !wasSeeded || schemaMigrated || seedUpgraded;
  touchSyncedAt();
  return wrapped;
}

function flushToLocalFile(): void {
  if (!rawDb || isServerlessRuntime()) return;
  const dbDir = path.dirname(config.dbPath);
  fs.mkdirSync(dbDir, { recursive: true });
  const bytes = rawDb.export();
  fs.writeFileSync(config.dbPath, Buffer.from(bytes));
  dirty = false;
  touchSyncedAt();
}

export async function initDatabase(): Promise<SqlDb> {
  const SQL = await ensureSqlJs();

  if (isServerlessRuntime()) {
    const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
    const existing = await store.getWithMetadata(BLOB_KEY, {
      type: 'arrayBuffer',
      consistency: 'strong',
    });
    if (existing && existing.data) {
      if (compatDb && existing.etag && existing.etag === currentBlobEtag && !dirty) {
        return compatDb;
      }
      const wrapped = loadFromBytes(SQL, new Uint8Array(existing.data));
      currentBlobEtag = existing.etag ?? null;
      if (dirty) {
        await flushDatabaseToPersistence();
      }
      return wrapped;
    }

    const wrapped = loadFromBytes(SQL, null);
    await flushDatabaseToPersistence();
    return wrapped;
  }

  if (compatDb) return compatDb;
  const walPath = `${config.dbPath}-wal`;
  if (fs.existsSync(walPath)) {
    try {
      const walStat = fs.statSync(walPath);
      if (walStat.size > 0) {
        console.warn(
          `[zhangfan-db] 警告：检测到非空外部 WAL 日志文件（${path.basename(walPath)}，${walStat.size} bytes）。当前 sql.js 引擎不会自动合并外部 WAL 文件，已保留原文件未做修改；如需保留 WAL 中的历史数据，请先使用原生 SQLite 执行 checkpoint。`
        );
      }
    } catch {
      // ignore stat errors
    }
  }
  const bytes = fs.existsSync(config.dbPath) ? new Uint8Array(fs.readFileSync(config.dbPath)) : null;
  const wrapped = loadFromBytes(SQL, bytes);
  if (dirty || !fs.existsSync(config.dbPath)) {
    flushToLocalFile();
  }
  return wrapped;
}

export async function flushDatabaseToPersistence(): Promise<void> {
  if (!rawDb) return;
  if (!dirty) return;

  if (isServerlessRuntime()) {
    const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
    const bytes = rawDb.export();
    const arrayBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const result = await store.set(BLOB_KEY, arrayBuf);
    currentBlobEtag = result.etag ?? currentBlobEtag;
    dirty = false;
    touchSyncedAt();
    return;
  }

  flushToLocalFile();
}

export function getDb(): SqlDb {
  if (!compatDb) {
    throw new Error('Database has not been initialized yet. Call await initDatabase() first.');
  }
  return compatDb;
}

export function runTx<T>(fn: (db: SqlDb) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    dirty = true;
    if (!isServerlessRuntime()) {
      flushToLocalFile();
    } else {
      touchSyncedAt();
    }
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

export function getDatabaseFileBytes(): Buffer {
  if (!rawDb) {
    throw new Error('Database not initialized');
  }
  return Buffer.from(rawDb.export());
}

const USER_SCOPED_EXPORT_TABLES = [
  'user_profiles',
  'fridge_items',
  'user_recent_recipes',
  'user_basket_items',
  'mood_tags',
  'home_filter_tags',
  'meal_plans',
  'challenge_joins',
  'creative_unlocks',
  'check_ins',
  'orders',
  'cart_items',
  'drafts',
  'favorites_likes',
  'chat_messages',
  'notifications',
  'direct_messages',
] as const;

export function getSanitizedDatabaseFileBytes(userId: string): Buffer {
  if (!rawDb || !sqlStatic) {
    throw new Error('Database not initialized');
  }
  const cloned = new sqlStatic.Database(rawDb.export());
  try {
    // 关闭外键级联，确保移除其他用户记录时保留公共社区帖等共享目录表
    cloned.exec('PRAGMA foreign_keys = OFF;');

    const runDelete = (sql: string, param: string) => {
      const stmt = cloned.prepare(sql);
      try {
        stmt.run([param]);
      } finally {
        stmt.free();
      }
    };

    runDelete('DELETE FROM users WHERE id != ?;', userId);
    runDelete('DELETE FROM ingredients WHERE user_id IS NOT NULL AND user_id != ?;', userId);
    for (const table of USER_SCOPED_EXPORT_TABLES) {
      runDelete(`DELETE FROM ${table} WHERE user_id != ?;`, userId);
    }

    cloned.exec("UPDATE users SET password_hash = '[REDACTED]';");
    cloned.exec("UPDATE user_profiles SET api_key = '';");
    // 执行 VACUUM 清除已删除用户留在空闲页中的残余字节
    cloned.exec('VACUUM;');
    return Buffer.from(cloned.export());
  } finally {
    cloned.close();
  }
}

export function getDatabaseFileSize(): number {
  if (!rawDb) return 0;
  try {
    return rawDb.export().byteLength;
  } catch {
    return 0;
  }
}
