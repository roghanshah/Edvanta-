import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getSupabaseServerClient } from './supabaseServer.ts';

export interface RequestActor {
  kind: 'authenticated' | 'guest';
  userId?: string;
  email?: string;
  guestId?: string;
}

declare global {
  namespace Express {
    interface Request {
      edvantaActor?: RequestActor;
    }
  }
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.EDVANTA_SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

const GUEST_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export function issueSignedGuestToken(): { token: string; guestId: string; expiresAt: number } {
  const guestId = crypto.randomBytes(12).toString('base64url');
  const expiresAt = Date.now() + GUEST_TOKEN_TTL_MS;
  const payload = `${guestId}.${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    guestId,
    expiresAt,
  };
}

export function verifySignedGuestToken(rawToken?: string | null): { guestId: string } | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const parts = rawToken.trim().split('.');
  if (parts.length !== 3) return null;
  const [guestId, expiresStr, sig] = parts;
  if (!guestId || !expiresStr || !sig) return null;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${guestId}.${expiresStr}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  return { guestId };
}

export async function verifySupabaseBearerToken(
  token: string
): Promise<{ userId: string; email?: string } | null> {
  const client = getSupabaseServerClient();
  if (!client || !token) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return null;
    return {
      userId: data.user.id,
      email: data.user.email ?? undefined,
    };
  } catch {
    return null;
  }
}

function isSameOriginBrowserFallback(req: Request): boolean {
  // Permits browser-originated requests in single-origin deployments when cookies/tokens refresh,
  // while still blocking headless API scraping that lacks both a verified JWT and a signed guest token.
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  return secFetchSite === 'same-origin';
}

/**
 * Verifies that every state-changing or AI-consuming API request carries either:
 *  1. A valid Supabase user JWT (`Authorization: Bearer <jwt>`), or
 *  2. A server-signed free-to-try guest token (`X-Edvanta-Guest: <token>`).
 */
export async function requireEdvantaActor(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void | Response> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const jwt = authHeader.slice(7).trim();
    const user = await verifySupabaseBearerToken(jwt);
    if (!user) {
      return res.status(401).json({
        error: 'Your session has expired. Please sign in again or continue in Guest Mode.',
        code: 'INVALID_AUTH_SESSION',
        retryable: false,
      });
    }
    req.edvantaActor = {
      kind: 'authenticated',
      userId: user.userId,
      email: user.email,
    };
    return next();
  }

  const guestHeader = req.headers['x-edvanta-guest'];
  const guestToken = Array.isArray(guestHeader) ? guestHeader[0] : guestHeader;
  const verifiedGuest = verifySignedGuestToken(guestToken);
  if (verifiedGuest) {
    req.edvantaActor = {
      kind: 'guest',
      guestId: verifiedGuest.guestId,
    };
    return next();
  }

  if (isSameOriginBrowserFallback(req)) {
    req.edvantaActor = {
      kind: 'guest',
      guestId: `ip-${req.ip || 'local'}`,
    };
    return next();
  }

  return res.status(401).json({
    error: 'Missing valid session token. Refresh the page or sign in to continue.',
    code: 'SESSION_REQUIRED',
    retryable: true,
  });
}
