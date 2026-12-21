import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import type { AdminUser } from '../types.js';

export interface AdminAuthenticatedRequest extends Request {
  admin?: AdminUser;
}

const ADMIN_JWT_AUDIENCE = 'zhangfan-admin';

interface AdminJwtPayload {
  sub: string;
  username: string;
  role: 'admin';
  aud?: string;
}

function sha256Equal(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(config.adminUsername && config.adminPassword);
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  if (!isAdminAuthConfigured()) return false;
  return (
    sha256Equal(username.trim(), config.adminUsername) &&
    sha256Equal(password, config.adminPassword)
  );
}

export function signAdminToken(username: string): string {
  return jwt.sign(
    { sub: `admin:${username}`, username, role: 'admin' },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      audience: ADMIN_JWT_AUDIENCE,
      expiresIn: '12h',
    }
  );
}

export function requireAdmin(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!isAdminAuthConfigured()) {
    res.status(503).json({ error: '服务端未配置管理员密码（ADMIN_PASSWORD），管理后台暂不可用' });
    return;
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: '请先登录管理员账号' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: '管理员认证令牌为空' });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      audience: ADMIN_JWT_AUDIENCE,
    }) as AdminJwtPayload;

    if (
      !decoded ||
      decoded.role !== 'admin' ||
      typeof decoded.username !== 'string' ||
      !sha256Equal(decoded.username, config.adminUsername)
    ) {
      res.status(401).json({ error: '无效的管理员认证令牌' });
      return;
    }

    req.admin = { username: decoded.username };
    next();
  } catch {
    res.status(401).json({ error: '管理员登录状态已过期，请重新登录' });
  }
}
