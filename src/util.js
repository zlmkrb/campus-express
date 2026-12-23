import { AppError, badRequest, forbidden } from './errors.js';

export function nowLocal(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function dateStamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

export function addDays(date, days) {
  const d = new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  return d;
}

export function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function requiredText(value, field, max = 100) {
  const text = cleanText(value);
  if (!text) throw badRequest(`请填写${field}`);
  if (text.length > max) throw badRequest(`${field}不能超过${max}个字符`);
  return text;
}

export function optionalText(value, field, max = 100) {
  const text = cleanText(value);
  if (text.length > max) throw badRequest(`${field}不能超过${max}个字符`);
  return text || null;
}

export function isPhone(value) {
  return /^1[3-9]\d{9}$/.test(String(value || ''));
}

export function assertRole(user, allowedRoles, message = '无权执行此操作') {
  if (!user) throw new AppError(401, '请先登录', 'UNAUTHORIZED');
  if (!allowedRoles.includes(user.role)) throw forbidden(message);
}

export function padSequence(n, width = 4) {
  return String(n).padStart(width, '0');
}

export function maskPhone(phone) {
  if (!phone || phone.length < 7) return phone || '';
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}
