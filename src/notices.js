import { badRequest, notFound } from './errors.js';
import { NOTICE_TYPES } from './constants.js';
import { nowLocal } from './util.js';

export function addNotice(db, receiverId, ntype, title, time = nowLocal()) {
  if (!NOTICE_TYPES.includes(ntype)) throw new Error(`未知通知类型：${ntype}`);
  const result = db
    .prepare(
      'INSERT INTO notice (receiver_id, ntype, title, is_read, create_time) VALUES (?, ?, ?, 0, ?)',
    )
    .run(receiverId, ntype, title, time);
  return Number(result.lastInsertRowid);
}

export function listNotices(db, userId) {
  return db
    .prepare(
      `SELECT notice_id AS id, ntype AS type, title, is_read AS isRead, create_time AS time
       FROM notice WHERE receiver_id = ? ORDER BY create_time DESC, notice_id DESC`,
    )
    .all(userId)
    .map((row) => ({ ...row, isRead: Boolean(row.isRead) }));
}

export function countUnreadNotices(db, userId) {
  return Number(
    db
      .prepare('SELECT COUNT(*) AS c FROM notice WHERE receiver_id = ? AND is_read = 0')
      .get(userId).c,
  );
}

export function markNoticeRead(db, userId, noticeId) {
  const row = db
    .prepare('SELECT notice_id, receiver_id, is_read FROM notice WHERE notice_id = ?')
    .get(Number(noticeId));
  if (!row) throw notFound('通知不存在');
  if (Number(row.receiver_id) !== Number(userId)) throw notFound('通知不存在');
  if (!row.is_read) {
    db.prepare('UPDATE notice SET is_read = 1 WHERE notice_id = ?').run(Number(noticeId));
  }
  return { id: Number(noticeId), isRead: true };
}

export function markAllNoticesRead(db, userId) {
  const result = db
    .prepare('UPDATE notice SET is_read = 1 WHERE receiver_id = ? AND is_read = 0')
    .run(userId);
  return { updated: Number(result.changes) };
}

export function validateNoticeType(ntype) {
  if (!NOTICE_TYPES.includes(ntype)) throw badRequest('通知类型不合法');
}
