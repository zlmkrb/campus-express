import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';
import { badRequest, unauthorized } from './errors.js';

const KEY_LEN = 32;
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 120_000;

export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw badRequest('密码长度至少为 8 位');
  }
  const salt = randomBytes(16);
  const derived = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LEN, 'sha256');
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  try {
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 10_000) return false;
    const salt = Buffer.from(parts[2], 'hex');
    const expected = Buffer.from(parts[3], 'hex');
    if (expected.length !== KEY_LEN) return false;
    const actual = pbkdf2Sync(password, salt, iterations, KEY_LEN, 'sha256');
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function issueToken(userId, secret, nowMs = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({ uid: Number(userId), exp: Math.floor(nowMs / 1000) + TOKEN_TTL_SECONDS }),
  ).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyToken(token, secret, nowMs = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) {
    throw unauthorized('登录已失效，请重新登录');
  }
  const [payload, signature] = token.split('.');
  if (!payload || !signature) throw unauthorized('登录已失效，请重新登录');
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw unauthorized('登录已失效，请重新登录');
  }
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw unauthorized('登录已失效，请重新登录');
  }
  if (!data.uid || !data.exp || data.exp * 1000 <= nowMs) {
    throw unauthorized('登录已失效，请重新登录');
  }
  return { uid: Number(data.uid), exp: Number(data.exp) };
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of cookieHeader.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function bearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return parseCookies(req.headers.cookie || '').ce_session || '';
}

export const SESSION_COOKIE = 'ce_session';
export const SESSION_TTL_MS = TOKEN_TTL_SECONDS * 1000;
