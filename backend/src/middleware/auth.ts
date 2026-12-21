import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getDb } from '../db/database.js';
import type { AuthUser } from '../types.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  sub: string;
  username: string;
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, username: user.username }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: '未登录或缺少认证令牌' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: '认证令牌为空' });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
    }) as JwtPayload;
    if (!decoded?.sub) {
      res.status(401).json({ error: '无效的认证令牌' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare('SELECT id, username, password_hash, is_banned, ban_reason FROM users WHERE id = ? LIMIT 1;')
      .get(decoded.sub) as
      | { id: string; username: string; password_hash: string; is_banned?: number; ban_reason?: string }
      | undefined;

    if (!row || row.password_hash === '!locked-npc') {
      res.status(401).json({ error: '用户不存在或已失效' });
      return;
    }

    if (Number(row.is_banned ?? 0) === 1) {
      const reason = typeof row.ban_reason === 'string' && row.ban_reason.trim()
        ? `：${row.ban_reason.trim()}`
        : '';
      res.status(403).json({ error: `当前账号已被管理员暂停使用${reason}` });
      return;
    }

    req.user = { id: row.id, username: row.username };
    next();
  } catch {
    res.status(401).json({ error: '登录状态已过期，请重新登录' });
  }
}
