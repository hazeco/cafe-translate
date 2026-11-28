import type { Context, Next } from 'hono';
import type { Env } from './types';

// Sliding-window in-memory rate limiter per isolate (protects free API quota)
const ipHits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_TRACKED_IPS = 2000;

export function parseAllowedOrigins(raw?: string): Set<string> {
  const set = new Set<string>();
  if (!raw) return set;
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (trimmed) set.add(trimmed);
  }
  return set;
}

export async function timingSafeTokenEqual(
  provided: string,
  expected: string,
): Promise<boolean> {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const a = new Uint8Array(hashA);
  const b = new Uint8Array(hashB);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function getClientIp(c: Context): string {
  const cfIp = c.req.header('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const xff = c.req.header('X-Forwarded-For');
  if (xff) return xff.split(',')[0]?.trim() || 'unknown';
  return 'local';
}

export function checkRateLimit(
  ip: string,
  maxPerMinute: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;

  if (ipHits.size > MAX_TRACKED_IPS) {
    for (const [key, timestamps] of ipHits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) ipHits.delete(key);
      else ipHits.set(key, fresh);
    }
  }

  const recent = (ipHits.get(ip) ?? []).filter((t) => t > cutoff);
  if (recent.length >= maxPerMinute) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    ipHits.set(ip, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  ipHits.set(ip, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export async function securityHeadersMiddleware(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<void> {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Permissions-Policy', 'microphone=(), camera=(), geolocation=()');
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header('Cache-Control', 'no-store');
}

export async function rateLimitMiddleware(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const limitRaw = Number(c.env.RATE_LIMIT_PER_MIN ?? '60');
  const maxPerMin =
    Number.isFinite(limitRaw) && limitRaw >= 5 && limitRaw <= 600 ? limitRaw : 60;
  const ip = getClientIp(c);
  const verdict = checkRateLimit(ip, maxPerMin);
  if (!verdict.allowed) {
    c.header('Retry-After', String(verdict.retryAfterSec));
    return c.json(
      { error: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
      429,
    );
  }
  await next();
}

export async function requireAppToken(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const expected = c.env.APP_API_TOKEN?.trim();
  if (!expected) {
    return c.json(
      { error: 'หลังบ้านยังไม่ได้ตั้งค่า APP_API_TOKEN กรุณาตั้งค่าผ่าน secret ก่อนใช้งาน' },
      503,
    );
  }
  const provided = c.req.header('X-App-Token')?.trim() ?? '';
  const valid = await timingSafeTokenEqual(provided, expected);
  if (!valid) {
    return c.json(
      { error: 'รหัสร้าน (App Token) ไม่ถูกต้อง กรุณาตรวจสอบในหน้าตั้งค่า' },
      401,
    );
  }
  await next();
}

export function sanitizeUserText(raw: string): string {
  // Remove non-printable control chars (except newline/tab) and neutralise tag injection
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\/?user_utterance>/gi, '')
    .trim();
}
