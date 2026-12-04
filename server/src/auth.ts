import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Password protection for the whole API.
 *
 * The password lives in ROO_PASSWORD (.env, never committed). Logging in
 * swaps it for a signed session token stored in an HttpOnly cookie, so:
 * - the password itself is never kept in the browser;
 * - <img> tags and EventSource streams are authenticated without extra code;
 * - page scripts can't read the token.
 * Tokens are signed with a key derived from the password, so changing the
 * password signs everyone out.
 */

const PASSWORD = process.env.ROO_PASSWORD ?? '';
const SESSION_DAYS = Number(process.env.ROO_SESSION_DAYS || 30);
const COOKIE = 'roo_session';
const MAX_AGE_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

const key = createHash('sha256').update(`roo-session:${PASSWORD}`).digest();

export const authEnabled = PASSWORD.length > 0;

const sign = (payload: string) => createHmac('sha256', key).update(payload).digest('base64url');

function same(a: string, b: string) {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
}

function issue() {
  const expires = Date.now() + MAX_AGE_MS;
  const payload = `${expires}.${randomBytes(12).toString('base64url')}`;
  return `${payload}.${sign(payload)}`;
}

function valid(token: string | undefined) {
  if (!token) return false;
  const cut = token.lastIndexOf('.');
  if (cut < 0) return false;
  const payload = token.slice(0, cut);
  if (!same(token.slice(cut + 1), sign(payload))) return false;
  return Number(payload.split('.')[0]) > Date.now();
}

function cookie(req: Request, name: string) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export const isAuthenticated = (req: Request) => !authEnabled || valid(cookie(req, COOKIE));

function setCookie(req: Request, res: Response, value: string, maxAgeMs: number) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(COOKIE, value, { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: maxAgeMs });
}

// Slow down guessing: 5 failures per IP, then a lockout that doubles each time (max 1 hour).
const failures = new Map<string, { count: number; until: number }>();

function lockedFor(ip: string) {
  const f = failures.get(ip);
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}

function fail(ip: string) {
  const f = failures.get(ip) ?? { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= 5) f.until = Date.now() + Math.min(60 * 60_000, 30_000 * 2 ** (f.count - 5));
  failures.set(ip, f);
}

export function login(req: Request, res: Response) {
  if (!authEnabled) return void res.json({ authenticated: true, required: false });
  const ip = req.ip ?? 'unknown';
  const wait = lockedFor(ip);
  if (wait) return void res.status(429).json({ error: `Too many attempts. Try again in ${wait}s.` });
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!same(password, PASSWORD)) {
    fail(ip);
    return void res.status(401).json({ error: 'Wrong password.' });
  }
  failures.delete(ip);
  setCookie(req, res, issue(), MAX_AGE_MS);
  res.json({ authenticated: true, required: true });
}

export function logout(req: Request, res: Response) {
  setCookie(req, res, '', 0);
  res.status(204).end();
}

export function session(req: Request, res: Response) {
  res.json({ authenticated: isAuthenticated(req), required: authEnabled });
}

/** Blocks every API route but the auth ones without a valid session. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (isAuthenticated(req)) return next();
  res.status(401).json({ error: 'Sign in required.' });
}
