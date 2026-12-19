import type { NextFunction, Request, Response } from 'express';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  bucket: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
}

const stores = new Map<string, Map<string, RateLimitEntry>>();

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const store of stores.values()) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }
}, 60_000);
cleanupTimer.unref();

// 不直接读取客户端可伪造的 X-Forwarded-For；是否信任代理头由 app.set('trust proxy')（TRUST_PROXY）统一决定
function extractClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: RateLimitOptions) {
  const { bucket, windowMs, maxRequests, message = '请求过于频繁，请稍后再试', keyGenerator } = options;
  let store = stores.get(bucket);
  if (!store) {
    store = new Map<string, RateLimitEntry>();
    stores.set(bucket, store);
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const rawKey = keyGenerator ? keyGenerator(req) : extractClientIp(req);
    const key = `${bucket}:${rawKey}`;

    const existing = store.get(key);
    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: message });
      return;
    }

    existing.count += 1;
    next();
  };
}
