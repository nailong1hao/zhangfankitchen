import fs from 'node:fs';
import path from 'node:path';
import type { BindParams, Database, SqlJsStatic, SqlValue } from 'sql.js';
import { config } from '../config.js';
import { formatChinaTimeHHMMSS } from '../utils/timeFormat.js';
import { SCHEMA_SQL } from './schemaSql.js';
import { seedCatalogAndDemoIfNeeded } from './seed.js';

export type SQLInputValue = string | number | bigint | Uint8Array | null | undefined | boolean;

export interface SqlStatement {
  get: (...params: SQLInputValue[]) => Record<string, unknown> | undefined;
  all: (...params: SQLInputValue[]) => Array<Record<string, unknown>>;
  /** 返回本次语句实际影响的行数（sql.js getRowsModified） */
  run: (...params: SQLInputValue[]) => { changes: number };
}

export interface SqlDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqlStatement;
}

let sqlStatic: SqlJsStatic | null = null;
let rawDb: Database | null = null;
let compatDb: SqlDb | null = null;
let lastSyncedAt = formatChinaTimeHHMMSS();
let dirty = false;
let lastExportedByteLength = 0;

// 防抖落盘：事务提交后合并突发写入（150ms），关键账户写操作可通过 immediateFlush 立即落盘；失败时指数退避（上限 5s）
const FLUSH_DEBOUNCE_MS = 150;
const FLUSH_MAX_BACKOFF_MS = 5000;
let flushBackoffMs = FLUSH_DEBOUNCE_MS;
let flushTimer: NodeJS.Timeout | null = null;

const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

function sleepSyncMs(ms: number): void {
  Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
}

export function getDatabaseEngineLabel(): 'sqlite-wasm' {
  return 'sqlite-wasm';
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
            return { changes: db.getRowsModified() };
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
  instance.exec('BEGIN IMMEDIATE;');
  try {
    schemaMigrated =
      ensureColumn('user_profiles', 'theme_id', "TEXT NOT NULL DEFAULT ''") || schemaMigrated;
    schemaMigrated =
      ensureColumn('user_profiles', 'ui_style_id', "TEXT NOT NULL DEFAULT ''") || schemaMigrated;
    schemaMigrated = ensureColumn('check_ins', 'mood_id', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('check_ins', 'mood_label', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('creatives', 'video_url', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('creatives', 'cover_url', 'TEXT') || schemaMigrated;
    schemaMigrated =
      ensureColumn('user_profiles', 'privacy_prefs_json', "TEXT NOT NULL DEFAULT '{}'") ||
      schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'is_private', 'INTEGER NOT NULL DEFAULT 0') || schemaMigrated;
    schemaMigrated = ensureColumn('recipe_ingredients', 'spoon_count', 'REAL') || schemaMigrated;
    schemaMigrated = ensureColumn('recipe_ingredients', 'spoon_type', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('recipe_ingredients', 'gram_hint', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('users', 'is_banned', 'INTEGER NOT NULL DEFAULT 0') || schemaMigrated;
    schemaMigrated = ensureColumn('users', 'ban_reason', "TEXT NOT NULL DEFAULT ''") || schemaMigrated;
    schemaMigrated =
      ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0') || schemaMigrated;
    schemaMigrated = ensureColumn('challenges', 'status', "TEXT NOT NULL DEFAULT 'active'") || schemaMigrated;
    schemaMigrated = ensureColumn('challenges', 'pushed_at', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('challenges', 'push_count', 'INTEGER NOT NULL DEFAULT 0') || schemaMigrated;
    schemaMigrated =
      ensureColumn('community_posts', 'moderation_status', "TEXT NOT NULL DEFAULT 'approved'") ||
      schemaMigrated;
    schemaMigrated =
      ensureColumn('community_posts', 'moderation_reason', "TEXT NOT NULL DEFAULT ''") ||
      schemaMigrated;
    schemaMigrated =
      ensureColumn('community_posts', 'moderation_source', "TEXT NOT NULL DEFAULT 'seed'") ||
      schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'ai_score', 'INTEGER') || schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'ai_risk_level', 'TEXT') || schemaMigrated;
    schemaMigrated =
      ensureColumn('community_posts', 'ai_labels_json', "TEXT NOT NULL DEFAULT '[]'") ||
      schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'ai_model', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'reviewed_at', 'TEXT') || schemaMigrated;
    schemaMigrated = ensureColumn('community_posts', 'reviewed_by', 'TEXT') || schemaMigrated;
    schemaMigrated =
      ensureColumn('community_posts', 'is_pinned', 'INTEGER NOT NULL DEFAULT 0') || schemaMigrated;
    instance.exec('COMMIT;');
  } catch (err) {
    try {
      instance.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }

  const wasSeeded = wrapped
    .prepare("SELECT value FROM app_meta WHERE key = 'catalog_seeded' LIMIT 1;")
    .get();
  const seedUpgraded = seedCatalogAndDemoIfNeeded(wrapped);
  dirty = !bytes || bytes.byteLength === 0 || !wasSeeded || schemaMigrated || seedUpgraded;
  if (bytes && bytes.byteLength > 0) {
    lastExportedByteLength = bytes.byteLength;
  }
  touchSyncedAt();
  return wrapped;
}

function renameWithWindowsRetry(srcPath: string, destPath: string): void {
  const maxAttempts = 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      fs.renameSync(srcPath, destPath);
      return;
    } catch (err) {
      lastError = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < maxAttempts) {
        sleepSyncMs(35 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function flushToLocalFile(): void {
  if (!rawDb) return;
  const dbDir = path.dirname(config.dbPath);
  fs.mkdirSync(dbDir, { recursive: true });
  const bytes = rawDb.export();
  const buffer = Buffer.from(bytes);
  const tmpPath = `${config.dbPath}.tmp.${process.pid}.${Date.now()}`;

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w');
    let offset = 0;
    while (offset < buffer.length) {
      offset += fs.writeSync(fd, buffer, offset, buffer.length - offset);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;

    renameWithWindowsRetry(tmpPath, config.dbPath);
    lastExportedByteLength = bytes.byteLength;
    dirty = false;
    flushBackoffMs = FLUSH_DEBOUNCE_MS;
    touchSyncedAt();
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore
    }
    throw err;
  }
}

function clearScheduledFlush(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

/** 安排一次防抖落盘；已有待执行的定时器时不重复安排，失败后指数退避 */
function scheduleFlush(delayMs = FLUSH_DEBOUNCE_MS): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      flushIfDirty();
    } catch (err) {
      // 落盘失败时内存数据仍在且保持 dirty，按退避间隔重试避免空转刷屏
      const nextDelay = Math.min(FLUSH_MAX_BACKOFF_MS, Math.max(FLUSH_DEBOUNCE_MS * 2, flushBackoffMs * 2));
      flushBackoffMs = nextDelay;
      console.error(
        `[${new Date().toISOString()}] [zhangfan-db] 防抖落盘失败，将在 ${nextDelay}ms 后重试：`,
        err
      );
      if (dirty) scheduleFlush(nextDelay);
    }
  }, delayMs);
  flushTimer.unref();
}

/** 立即同步落盘（如有未保存改动）；进程退出前务必调用 */
export function flushIfDirty(): void {
  clearScheduledFlush();
  if (rawDb && dirty) {
    flushToLocalFile();
  }
}

function archiveLegacyWalFiles(): void {
  const walPath = `${config.dbPath}-wal`;
  const shmPath = `${config.dbPath}-shm`;

  if (fs.existsSync(walPath)) {
    try {
      const walStat = fs.statSync(walPath);
      if (walStat.size > 0) {
        const legacyBackupBase = `${config.dbPath}.wal.legacy.bak`;
        const backupPath = fs.existsSync(legacyBackupBase)
          ? `${legacyBackupBase}.${Date.now()}`
          : legacyBackupBase;
        renameWithWindowsRetry(walPath, backupPath);
        console.warn(
          `[zhangfan-db] 警告：检测到非空外部 WAL 日志文件（${path.basename(walPath)}，${walStat.size} bytes）。当前 sql.js 引擎不会自动合并外部 WAL 文件，已安全归档至 ${path.basename(backupPath)} 避免覆盖冲突；如需提取 WAL 内历史数据，请用原生 SQLite 配合备份文件恢复。`
        );
      } else {
        fs.unlinkSync(walPath);
      }
    } catch (err) {
      console.warn('[zhangfan-db] 归档外部 WAL 文件失败：', err);
    }
  }

  if (fs.existsSync(shmPath)) {
    try {
      fs.unlinkSync(shmPath);
    } catch {
      // ignore shm cleanup errors
    }
  }
}

export async function initDatabase(): Promise<SqlDb> {
  const SQL = await ensureSqlJs();
  if (compatDb) return compatDb;

  archiveLegacyWalFiles();

  const hasExistingFile = fs.existsSync(config.dbPath);
  if (hasExistingFile) {
    try {
      fs.copyFileSync(config.dbPath, `${config.dbPath}.bak`);
    } catch (err) {
      console.warn('[zhangfan-db] 创建启动滚动备份（.bak）失败：', err);
    }
  }

  const bytes = hasExistingFile ? new Uint8Array(fs.readFileSync(config.dbPath)) : null;
  const wrapped = loadFromBytes(SQL, bytes);
  if (dirty || !hasExistingFile) {
    flushToLocalFile();
  } else if (bytes) {
    lastExportedByteLength = bytes.byteLength;
  }
  return wrapped;
}

export function getDb(): SqlDb {
  if (!compatDb) {
    throw new Error('Database has not been initialized yet. Call await initDatabase() first.');
  }
  return compatDb;
}

export function runTx<T>(fn: (db: SqlDb) => T, options?: { immediateFlush?: boolean }): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  let result: T;
  try {
    result = fn(db);
    db.exec('COMMIT;');
  } catch (err) {
    // 仅在 COMMIT 之前（或 COMMIT 本身）失败时回滚
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
  dirty = true;
  if (options?.immediateFlush) {
    try {
      flushIfDirty();
    } catch (err) {
      // 事务已提交到内存，若同步落盘失败则安排退避重试，避免 dirty 搁浅
      if (dirty) {
        flushBackoffMs = Math.min(FLUSH_MAX_BACKOFF_MS, Math.max(FLUSH_DEBOUNCE_MS * 2, flushBackoffMs * 2));
        scheduleFlush(flushBackoffMs);
      }
      throw err;
    }
  } else {
    scheduleFlush();
  }
  return result;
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
  'user_follows',
] as const;

export function getSanitizedDatabaseFileBytes(userId: string): Buffer {
  if (!rawDb || !sqlStatic) {
    throw new Error('Database not initialized');
  }
  const cloned = new sqlStatic.Database(rawDb.export());
  try {
    // 关闭外键级联，确保移除其他用户记录时保留公共社区帖等共享目录表
    cloned.exec('PRAGMA foreign_keys = OFF;');

    const runParams = (sql: string, params: SqlValue[]) => {
      const stmt = cloned.prepare(sql);
      try {
        stmt.run(params);
      } finally {
        stmt.free();
      }
    };

    // 屏蔽当前用户未解锁且非本人创建的付费创意配方正文
    runParams(
      `UPDATE creatives
         SET ingredients_json = '[]',
             steps_json = '[]',
             video_url = NULL
       WHERE is_paid = 1
         AND (created_by_user_id IS NULL OR created_by_user_id != ?)
         AND id NOT IN (SELECT creative_id FROM creative_unlocks WHERE user_id = ?);`,
      [userId, userId]
    );

    runParams('DELETE FROM users WHERE id != ?;', [userId]);
    runParams('DELETE FROM ingredients WHERE user_id IS NOT NULL AND user_id != ?;', [userId]);
    for (const table of USER_SCOPED_EXPORT_TABLES) {
      runParams(`DELETE FROM ${table} WHERE user_id != ?;`, [userId]);
    }

    // 匿名化共享表中的其他用户 ID，并插入匿名占位用户保持 community_posts 外键自洽
    cloned.exec(
      "INSERT OR IGNORE INTO users (id, username, password_hash, created_at) VALUES ('user-redacted', 'community_member', '[REDACTED]', '');"
    );
    runParams("UPDATE community_posts SET author_id = 'user-redacted' WHERE author_id != ?;", [
      userId,
    ]);
    for (const sharedTable of ['challenges', 'creatives', 'seasonal_dishes', 'restaurants']) {
      runParams(
        `UPDATE ${sharedTable} SET created_by_user_id = NULL WHERE created_by_user_id IS NOT NULL AND created_by_user_id != ?;`,
        [userId]
      );
    }

    cloned.exec("UPDATE users SET password_hash = '[REDACTED]', ban_reason = '';");
    cloned.exec("UPDATE user_profiles SET api_key = '', api_base_url = '';");
    cloned.exec('DELETE FROM admin_audit_logs;');
    cloned.exec("DELETE FROM challenges WHERE COALESCE(status, 'active') = 'offline';");
    cloned.exec("UPDATE site_announcements SET admin_username = 'admin', recipient_count = 0;");
    runParams(
      "DELETE FROM community_posts WHERE author_id != ? AND (COALESCE(moderation_status, 'approved') != 'approved' OR COALESCE(is_private, 0) = 1);",
      [userId]
    );
    cloned.exec("UPDATE community_posts SET reviewed_by = 'admin' WHERE reviewed_by LIKE 'admin:%';");
    // 清理其余帖子 comments_json 中其他用户的待审/已驳回隐藏评论，并匿名化他人 authorId
    const postStmt = cloned.prepare('SELECT id, comments_json FROM community_posts;');
    const postCommentsRows: Array<{ id: string; commentsJson: string }> = [];
    try {
      while (postStmt.step()) {
        const obj = postStmt.getAsObject() as Record<string, unknown>;
        postCommentsRows.push({
          id: String(obj.id ?? ''),
          commentsJson: String(obj.comments_json ?? '[]'),
        });
      }
    } finally {
      postStmt.free();
    }
    for (const row of postCommentsRows) {
      try {
        const parsed = JSON.parse(row.commentsJson);
        if (!Array.isArray(parsed)) continue;
        const sanitizedComments = parsed
          .filter((c: unknown) => {
            if (!c || typeof c !== 'object') return false;
            const rec = c as Record<string, unknown>;
            const st = String(rec.moderationStatus ?? 'approved');
            if (st === 'approved') return true;
            return String(rec.authorId ?? '') === userId;
          })
          .map((c: unknown) => {
            const rec = { ...(c as Record<string, unknown>) };
            if (rec.authorId && String(rec.authorId) !== userId) {
              rec.authorId = 'user-redacted';
            }
            if (typeof rec.reviewedBy === 'string' && rec.reviewedBy.startsWith('admin:')) {
              rec.reviewedBy = 'admin';
            }
            return rec;
          });
        runParams('UPDATE community_posts SET comments_json = ? WHERE id = ?;', [
          JSON.stringify(sanitizedComments),
          row.id,
        ]);
      } catch {
        // ignore invalid json
      }
    }
    // 执行 VACUUM 清除已删除用户留在空闲页中的残余字节
    cloned.exec('VACUUM;');
    return Buffer.from(cloned.export());
  } finally {
    cloned.close();
  }
}

export function getDatabaseFileSize(): number {
  if (lastExportedByteLength > 0) {
    return lastExportedByteLength;
  }
  try {
    if (fs.existsSync(config.dbPath)) {
      lastExportedByteLength = fs.statSync(config.dbPath).size;
      return lastExportedByteLength;
    }
  } catch {
    // ignore stat error
  }
  if (!rawDb) return 0;
  try {
    lastExportedByteLength = rawDb.export().byteLength;
    return lastExportedByteLength;
  } catch {
    return 0;
  }
}
