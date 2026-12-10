import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, runTx } from '../db/database.js';
import { hydrateUserState } from '../db/repository.js';
import { seedUserStarterData } from '../db/seed.js';
import { requireAuth, signAuthToken, type AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/register', (req, res) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';

  if (rawUsername.length < 2 || rawUsername.length > 32) {
    res.status(400).json({ error: '用户名长度需在 2-32 个字符之间' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: '密码长度至少为 4 位' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? LIMIT 1;')
    .get(rawUsername) as { id: string } | undefined;

  if (existing) {
    res.status(409).json({ error: '该用户名已被注册，请换一个或直接登录' });
    return;
  }

  const userId = `u-${crypto.randomUUID()}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const now = new Date().toISOString();

  const state = runTx((txDb) => {
    txDb
      .prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?);')
      .run(userId, rawUsername, passwordHash, now);

    seedUserStarterData(txDb, userId, {
      nickname: nickname || rawUsername,
      onboarded: false,
      isDemo: false,
    });

    return hydrateUserState(txDb, userId);
  });

  const user = { id: userId, username: rawUsername };
  const token = signAuthToken(user);
  res.status(201).json({ token, user, state });
});

authRouter.post('/login', (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: '请输入用户名和密码' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, username, password_hash FROM users WHERE username = ? LIMIT 1;')
    .get(username) as { id: string; username: string; password_hash: string } | undefined;

  if (!row || row.password_hash === '!locked-npc' || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: '用户名或密码错误' });
    return;
  }

  const user = { id: row.id, username: row.username };
  const token = signAuthToken(user);
  const state = hydrateUserState(db, row.id);
  res.json({ token, user, state });
});

authRouter.post('/demo', (_req, res) => {
  const db = getDb();
  const row = db
    .prepare("SELECT id, username FROM users WHERE username = 'demo' LIMIT 1;")
    .get() as { id: string; username: string } | undefined;

  if (!row) {
    res.status(500).json({ error: '演示账号未初始化' });
    return;
  }

  const user = { id: row.id, username: row.username };
  const token = signAuthToken(user);
  const state = hydrateUserState(db, row.id);
  res.json({ token, user, state });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
