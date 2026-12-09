import initSqlJs, { type BindParams, type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import type { SqliteDbStatus, SqliteTableStat } from '../types';
import schemaSql from './schema.sql?raw';

const IDB_DB_NAME = 'zhangfan_sqlite_idb';
const IDB_STORE_NAME = 'db_files';
const IDB_FILE_KEY = 'main.sqlite';
const IDB_VERSION = 1;
const FLUSH_DEBOUNCE_MS = 150;

export const TRACKED_TABLES: Array<{ table: string; label: string }> = [
  { table: 'ingredients', label: '食材大全' },
  { table: 'fridge_items', label: '我的食材' },
  { table: 'recipes', label: '食谱库' },
  { table: 'recipe_ingredients', label: '食谱用料' },
  { table: 'recipe_steps', label: '烹饪步骤' },
  { table: 'recipe_videos', label: '做菜视频' },
  { table: 'check_ins', label: '做饭打卡' },
  { table: 'community_posts', label: '社区动态' },
  { table: 'challenges', label: '厨房挑战' },
  { table: 'creatives', label: '创意配方' },
  { table: 'seasonal_dishes', label: '时令风味' },
  { table: 'restaurants', label: '周边好店' },
  { table: 'orders', label: '市集订单' },
  { table: 'drafts', label: '笔记草稿' },
  { table: 'favorites_likes', label: '收藏点赞' },
  { table: 'chat_messages', label: '小厨对话' },
];

let sqlJsStatic: SqlJsStatic | null = null;
let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;
let flushTimer: number | null = null;
let flushChain: Promise<void> = Promise.resolve();
let migratedFlag = false;
let persistedFlag = false;
let lastSyncedAtStr = '';
let lastErrorMsg: string | undefined;

type StatusListener = (status: SqliteDbStatus) => void;
const statusListeners = new Set<StatusListener>();

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(IDB_DB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打开 IndexedDB 失败'));
  });
}

async function readBytesFromIndexedDB(): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const idb = await openIdb();
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(IDB_FILE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) {
          resolve(val);
        } else if (val instanceof ArrayBuffer) {
          resolve(new Uint8Array(val));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('读取 IndexedDB SQLite 二进制失败'));
      tx.oncomplete = () => idb.close();
    });
  } catch {
    return null;
  }
}

async function writeBytesToIndexedDB(bytes: Uint8Array): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const idb = await openIdb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      const copy = new Uint8Array(bytes);
      const req = store.put(copy, IDB_FILE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error ?? new Error('写入 IndexedDB SQLite 二进制失败'));
      tx.oncomplete = () => idb.close();
    });
  } catch {
    return false;
  }
}

async function deleteBytesFromIndexedDB(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.delete(IDB_FILE_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    });
  } catch {
    // 忽略清理异常
  }
}

function resolveInitSqlJsFn() {
  const mod = initSqlJs as unknown as {
    default?: (config?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;
  };
  if (typeof mod === 'function') {
    return mod as unknown as (config?: {
      locateFile?: (file: string) => string;
    }) => Promise<SqlJsStatic>;
  }
  if (mod && typeof mod.default === 'function') {
    return mod.default;
  }
  throw new Error('sql.js 初始化入口解析失败');
}

async function ensureSqlJsLoaded(): Promise<SqlJsStatic> {
  if (sqlJsStatic) return sqlJsStatic;
  const loader = resolveInitSqlJsFn();
  sqlJsStatic = await loader({
    locateFile: (file: string) => `/sqlite/${file}`,
  });
  return sqlJsStatic;
}

function applySchema(db: Database): void {
  db.exec(schemaSql);
}

export function getTableStats(db: Database | null = dbInstance): SqliteTableStat[] {
  if (!db) {
    return TRACKED_TABLES.map((t) => ({ table: t.table, label: t.label, count: 0 }));
  }
  return TRACKED_TABLES.map((item) => {
    try {
      const res = db.exec(`SELECT COUNT(*) AS c FROM ${item.table};`);
      const raw = res[0]?.values?.[0]?.[0];
      const count = typeof raw === 'number' ? raw : Number(raw ?? 0);
      return { table: item.table, label: item.label, count: Number.isFinite(count) ? count : 0 };
    } catch {
      return { table: item.table, label: item.label, count: 0 };
    }
  });
}

export function exportDatabaseBytes(): Uint8Array | null {
  if (!dbInstance) return null;
  return dbInstance.export();
}

export function getSqliteStatus(): SqliteDbStatus {
  if (lastErrorMsg) {
    return {
      ready: false,
      engine: 'error',
      dbSizeBytes: 0,
      lastSyncedAt: lastSyncedAtStr,
      persistedInIndexedDB: persistedFlag,
      migratedFromLocalStorage: migratedFlag,
      tables: getTableStats(null),
      errorMessage: lastErrorMsg,
    };
  }
  if (!dbInstance) {
    return {
      ready: false,
      engine: 'loading',
      dbSizeBytes: 0,
      lastSyncedAt: lastSyncedAtStr,
      persistedInIndexedDB: persistedFlag,
      migratedFromLocalStorage: migratedFlag,
      tables: getTableStats(null),
    };
  }
  const bytes = exportDatabaseBytes();
  return {
    ready: true,
    engine: 'sql.js-wasm',
    dbSizeBytes: bytes ? bytes.byteLength : 0,
    lastSyncedAt: lastSyncedAtStr,
    persistedInIndexedDB: persistedFlag,
    migratedFromLocalStorage: migratedFlag,
    tables: getTableStats(dbInstance),
  };
}

export function emitSqliteStatus(): SqliteDbStatus {
  const snapshot = getSqliteStatus();
  statusListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // 忽略订阅回调错误
    }
  });
  return snapshot;
}

export function subscribeSqliteStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function setSqliteMigrationFlag(migrated: boolean): void {
  migratedFlag = migrated;
}

export async function flushSqliteToIndexedDB(): Promise<void> {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!dbInstance) return;
  const bytes = dbInstance.export();
  flushChain = flushChain.then(async () => {
    const ok = await writeBytesToIndexedDB(bytes);
    persistedFlag = ok;
    lastSyncedAtStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    emitSqliteStatus();
  });
  await flushChain;
}

export function scheduleSqliteFlush(): void {
  if (typeof window === 'undefined') return;
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
  }
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushSqliteToIndexedDB();
  }, FLUSH_DEBOUNCE_MS);
}

export function getSqliteDb(): Database | null {
  return dbInstance;
}

export function isSqliteReady(): boolean {
  return dbInstance !== null && !lastErrorMsg;
}

export async function initSqliteEngine(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      lastErrorMsg = undefined;
      const SQL = await ensureSqlJsLoaded();
      const existingBytes = await readBytesFromIndexedDB();
      let db: Database;
      if (existingBytes && existingBytes.byteLength > 0) {
        try {
          db = new SQL.Database(existingBytes);
          persistedFlag = true;
        } catch {
          db = new SQL.Database();
          persistedFlag = false;
        }
      } else {
        db = new SQL.Database();
        persistedFlag = false;
      }

      applySchema(db);
      dbInstance = db;

      // 读取可能已记录的迁移标记
      try {
        const res = db.exec(
          "SELECT value FROM app_meta WHERE key = 'migrated_from_local_storage' LIMIT 1;"
        );
        const flagVal = res[0]?.values?.[0]?.[0];
        if (flagVal === '1' || flagVal === 'true') {
          migratedFlag = true;
        }
      } catch {
        // 忽略读取异常
      }

      lastSyncedAtStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
      emitSqliteStatus();
      return db;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : String(err);
      emitSqliteStatus();
      throw err;
    }
  })();

  return initPromise;
}

export function runTransaction<T>(fn: (db: Database) => T, autoFlush = true): T {
  if (!dbInstance) {
    throw new Error('SQLite 数据库尚未就绪');
  }
  const db = dbInstance;
  db.run('BEGIN TRANSACTION;');
  try {
    const result = fn(db);
    db.run('COMMIT;');
    if (autoFlush) {
      scheduleSqliteFlush();
    }
    return result;
  } catch (err) {
    try {
      db.run('ROLLBACK;');
    } catch {
      // 忽略回滚错误
    }
    throw err;
  }
}

export function queryAll<T = Record<string, SqlValue>>(
  sql: string,
  params?: BindParams
): T[] {
  if (!dbInstance) return [];
  const stmt = dbInstance.prepare(sql);
  try {
    if (params !== undefined) {
      stmt.bind(params);
    }
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne<T = Record<string, SqlValue>>(
  sql: string,
  params?: BindParams
): T | null {
  const rows = queryAll<T>(sql, params);
  return rows[0] ?? null;
}

export async function importDatabaseBytes(bytes: Uint8Array): Promise<Database> {
  const SQL = await ensureSqlJsLoaded();
  const nextDb = new SQL.Database(bytes);
  // 验证与补全 Schema，确保导入的库包含完整表结构
  applySchema(nextDb);

  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // 忽略关闭异常
    }
  }
  dbInstance = nextDb;
  lastErrorMsg = undefined;
  await flushSqliteToIndexedDB();
  return nextDb;
}

export async function resetDatabase(): Promise<Database> {
  const SQL = await ensureSqlJsLoaded();
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // 忽略关闭异常
    }
  }
  await deleteBytesFromIndexedDB();
  const freshDb = new SQL.Database();
  applySchema(freshDb);
  dbInstance = freshDb;
  migratedFlag = false;
  persistedFlag = false;
  lastErrorMsg = undefined;
  await flushSqliteToIndexedDB();
  return freshDb;
}
