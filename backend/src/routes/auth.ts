import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { getDb, runTx } from '../db/database.js';
import { hydrateUserState } from '../db/repository.js';
import { seedUserStarterData } from '../db/seed.js';
import { requireAuth, signAuthToken, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

export const authRouter = Router();

const loginRateLimit = createRateLimiter({
  bucket: 'auth-login',
  windowMs: 5 * 60 * 1000,
  maxRequests: 25,
  message: '登录尝试过于频繁，请 5 分钟后再试',
});

const registerRateLimit = createRateLimiter({
  bucket: 'auth-register',
  windowMs: 10 * 60 * 1000,
  maxRequests: 12,
  message: '注册请求过于频繁，请稍后再试',
});

const demoRateLimit = createRateLimiter({
  bucket: 'auth-demo',
  windowMs: 5 * 60 * 1000,
  maxRequests: 25,
  message: '演示登录过于频繁，请稍后再试',
});

authRouter.post('/register', registerRateLimit, async (req, res, next) => {
  try {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';

    if (rawUsername.length < 2 || rawUsername.length > 32) {
      res.status(400).json({ error: '用户名长度需在 2-32 个字符之间' });
      return;
    }
    if (/^npc_/i.test(rawUsername)) {
      res.status(400).json({ error: '用户名不能以 npc_ 开头' });
      return;
    }
    if (/[\s\u0000-\u001F\u007F]/.test(rawUsername)) {
      res.status(400).json({ error: '用户名不能包含空白或控制字符' });
      return;
    }
    // demo 为内置演示账号保留名（不区分大小写），防止被抢注或混淆
    if (rawUsername.toLowerCase() === 'demo') {
      res.status(409).json({ error: '该用户名为系统保留名，请换一个' });
      return;
    }
    // bcrypt 只取前 72 字节，按 UTF-8 字节数校验，避免超长部分被静默截断
    if (password.length < 4) {
      res.status(400).json({ error: '密码长度至少 4 位' });
      return;
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({ error: '密码过长（最多 72 字节，约 24 个汉字）' });
      return;
    }
    if (nickname.length > 16) {
      res.status(400).json({ error: '昵称长度不能超过 16 个字符' });
      return;
    }

    const db = getDb();
    const preCheck = db
      .prepare('SELECT id FROM users WHERE username = ? LIMIT 1;')
      .get(rawUsername) as { id: string } | undefined;

    if (preCheck) {
      res.status(409).json({ error: '该用户名已被注册，请换一个或直接登录' });
      return;
    }

    const userId = `u-${crypto.randomUUID()}`;
    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();

    const outcome = runTx((txDb) => {
      const existing = txDb
        .prepare('SELECT id FROM users WHERE username = ? LIMIT 1;')
        .get(rawUsername) as { id: string } | undefined;
      if (existing) {
        return { conflict: true as const };
      }

      txDb
        .prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?);')
        .run(userId, rawUsername, passwordHash, now);

      seedUserStarterData(txDb, userId, {
        nickname: nickname || rawUsername.slice(0, 16),
        onboarded: false,
        isDemo: false,
      });

      return { conflict: false as const, state: hydrateUserState(txDb, userId) };
    }, { immediateFlush: true });

    if (outcome.conflict) {
      res.status(409).json({ error: '该用户名已被注册，请换一个或直接登录' });
      return;
    }

    const user = { id: userId, username: rawUsername };
    const token = signAuthToken(user);
    res.status(201).json({ token, user, state: outcome.state });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginRateLimit, async (req, res, next) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: '请输入用户名和密码' });
      return;
    }
    // 登录沿用旧的 72 字符上限：历史上按字符数放行注册的中文长密码（>72 字节）仍需能登录，
    // bcrypt 比对时会同样只取前 72 字节，结果与注册时一致；新注册已按字节数严格限制
    if (password.length > 72) {
      res.status(401).json({ error: '用户名或密码错误' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(
        'SELECT id, username, password_hash, is_banned, ban_reason, COALESCE(token_version, 0) AS token_version FROM users WHERE username = ? LIMIT 1;'
      )
      .get(username) as
      | {
          id: string;
          username: string;
          password_hash: string;
          is_banned?: number;
          ban_reason?: string;
          token_version?: number;
        }
      | undefined;

    if (!row || row.password_hash === '!locked-npc') {
      res.status(401).json({ error: '用户名或密码错误' });
      return;
    }

    const matched = await bcrypt.compare(password, row.password_hash);
    if (!matched) {
      res.status(401).json({ error: '用户名或密码错误' });
      return;
    }

    if (Number(row.is_banned ?? 0) === 1) {
      const reason = typeof row.ban_reason === 'string' && row.ban_reason.trim()
        ? `：${row.ban_reason.trim()}`
        : '';
      res.status(403).json({
        error: `当前账号已被管理员暂停使用${reason}`,
        code: 'ACCOUNT_BANNED',
      });
      return;
    }

    const user = { id: row.id, username: row.username };
    const token = signAuthToken(user, Number(row.token_version ?? 0));
    const state = hydrateUserState(db, row.id);
    res.json({ token, user, state });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/demo', demoRateLimit, (_req, res) => {
  if (!config.enableDemoLogin) {
    res.status(403).json({ error: '当前环境已关闭免密演示登录，请使用账号密码登录' });
    return;
  }

  const db = getDb();
  // 按种子固定 ID 查询，避免被同名普通账号顶替；并同步校验封禁状态
  const row = db
    .prepare(
      "SELECT id, username, is_banned, ban_reason, COALESCE(token_version, 0) AS token_version FROM users WHERE id = 'user-demo' LIMIT 1;"
    )
    .get() as
    | { id: string; username: string; is_banned?: number; ban_reason?: string; token_version?: number }
    | undefined;

  if (!row) {
    res.status(500).json({ error: '演示账号未初始化' });
    return;
  }

  if (Number(row.is_banned ?? 0) === 1) {
    const reason =
      typeof row.ban_reason === 'string' && row.ban_reason.trim()
        ? `：${row.ban_reason.trim()}`
        : '';
    res.status(403).json({
      error: `演示账号已被管理员暂停使用${reason}`,
      code: 'ACCOUNT_BANNED',
    });
    return;
  }

  const user = { id: row.id, username: row.username };
  const token = signAuthToken(user, Number(row.token_version ?? 0));
  const state = hydrateUserState(db, row.id);
  res.json({ token, user, state });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
