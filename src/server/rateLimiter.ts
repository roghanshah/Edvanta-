import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyPrefix?: string;
}

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly buckets = new Map<string, BucketEntry>();
  private lastCleanup = Date.now();

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = Math.max(1000, windowMs);
    this.maxRequests = Math.max(1, maxRequests);
  }

  check(
    key: string,
    now = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    this.pruneIfNeeded(now);

    const cutoff = now - this.windowMs;
    const entry = this.buckets.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldestInWindow = entry.timestamps[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestInWindow + this.windowMs - now);
      this.buckets.set(key, entry);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    entry.timestamps.push(now);
    this.buckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - entry.timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }

  private pruneIfNeeded(now: number): void {
    if (now - this.lastCleanup < this.windowMs && this.buckets.size < 500) {
      return;
    }
    this.lastCleanup = now;
    const cutoff = now - this.windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      const active = entry.timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        entry.timestamps = active;
      }
    }
  }
}

export function extractClientKey(req: Request, keyPrefix = 'global'): string {
  const ip = req.ip || req.socket?.remoteAddress || 'local';
  const actor = req.edvantaActor;
  if (actor?.kind === 'authenticated' && actor.userId) {
    return `${keyPrefix}:user:${actor.userId}`;
  }
  if (actor?.kind === 'guest' && actor.guestId) {
    return `${keyPrefix}:guest:${actor.guestId}:${ip}`;
  }
  return `${keyPrefix}:ip:${ip}`;
}

export function createRateLimiterMiddleware(options: RateLimitOptions) {
  const limiter = new SlidingWindowRateLimiter(options.windowMs, options.maxRequests);
  const message =
    options.message ||
    'Too many requests in a short time. Your prompt has been preserved — please wait a moment and try again.';

  return function rateLimiterMiddleware(req: Request, res: Response, next: NextFunction) {
    const key = extractClientKey(req, options.keyPrefix || 'api');
    const result = limiter.check(key);

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        error: message,
        code: 'RATE_LIMITED',
        retryable: true,
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }

    return next();
  };
}
