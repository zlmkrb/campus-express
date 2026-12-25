import { hashPassword, verifyPassword } from './auth.js';
import { ROLES } from './constants.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from './errors.js';
import { cleanText, isPhone, nowLocal, requiredText, assertRole } from './util.js';

const ACCOUNT_RE = /^[A-Za-z0-9_.-]{4,30}$/;

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: Number(row.user_id),
    name: row.name,
    account: row.account,
    role: row.role,
    phone: row.phone,
    status: row.status,
    createTime: row.create_time,
  };
}

export function getUserRow(db, id) {
  return db.prepare('SELECT * FROM user WHERE user_id = ?').get(Number(id));
}

function validateRole(role) {
  if (!ROLES.includes(role)) throw badRequest('请选择有效的用户角色');
}

function validatePhone(phone, required = false) {
  const text = cleanText(phone);
  if (!text) {
    if (required) throw badRequest('请填写联系电话');
    return null;
  }
  if (!isPhone(text)) throw badRequest('联系电话须为 11 位大陆手机号');
  return text;
}

export function createUser(db, input, options = {}) {
  const name = requiredText(input.name, '昵称', 30);
  const account = cleanText(input.account);
  if (!ACCOUNT_RE.test(account)) throw badRequest('账号须为 4-30 位字母、数字、下划线、点或短横线');
  const role = cleanText(input.role) || '学生';
  validateRole(role);
  const phone = validatePhone(input.phone, options.phoneRequired === true);
  const password = String(input.password ?? '');
  if (password.length < 8) throw badRequest('密码长度至少为 8 位');
  if (password.length > 72) throw badRequest('密码不能超过 72 位');
  const existing = db
    .prepare('SELECT user_id FROM user WHERE account = ? COLLATE NOCASE')
    .get(account);
  if (existing) throw conflict('该账号已存在');
  let passwordHash;
  try {
    passwordHash = hashPassword(password);
  } catch (error) {
    throw badRequest(error.message);
  }
  const result = db
    .prepare(
      `INSERT INTO user (name, account, password, role, phone, status, create_time)
       VALUES (?, ?, ?, ?, ?, '正常', ?)`,
    )
    .run(name, account, passwordHash, role, phone, nowLocal());
  return toPublicUser(getUserRow(db, result.lastInsertRowid));
}

export function authenticate(db, account, password) {
  const accountText = cleanText(account);
  if (!accountText || !password) throw unauthorized('账号或密码错误');
  const row = db
    .prepare('SELECT * FROM user WHERE account = ? COLLATE NOCASE')
    .get(accountText);
  if (!row || !verifyPassword(String(password), row.password)) {
    throw unauthorized('账号或密码错误');
  }
  if (row.status !== '正常') throw forbidden('账号已停用，请联系管理员');
  return toPublicUser(row);
}

export function listUsers(db, filters = {}) {
  const where = [];
  const params = [];
  if (filters.role && ROLES.includes(filters.role)) {
    where.push('role = ?');
    params.push(filters.role);
  }
  if (filters.keyword) {
    where.push("(name LIKE ? ESCAPE '\\' OR account LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')");
    const term = `%${String(filters.keyword).replace(/[\\%_]/g, '\\$&')}%`;
    params.push(term, term, term);
  }
  const sql = `SELECT * FROM user ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY user_id ASC`;
  return db.prepare(sql).all(...params).map(toPublicUser);
}

export function updateUser(db, actor, userId, patch) {
  assertRole(actor, ['管理员'], '仅管理员可管理用户');
  const target = getUserRow(db, userId);
  if (!target) throw notFound('用户不存在');

  const next = {
    name: target.name,
    phone: target.phone,
    role: target.role,
    status: target.status,
    password: null,
  };

  if (Object.hasOwn(patch, 'name')) next.name = requiredText(patch.name, '昵称', 30);
  if (Object.hasOwn(patch, 'phone')) next.phone = validatePhone(patch.phone, false);
  if (Object.hasOwn(patch, 'role')) {
    validateRole(patch.role);
    next.role = patch.role;
  }
  if (Object.hasOwn(patch, 'status')) {
    if (!['正常', '停用'].includes(patch.status)) throw badRequest('用户状态不合法');
    next.status = patch.status;
  }
  if (Object.hasOwn(patch, 'password') && patch.password !== undefined && patch.password !== '') {
    const pwd = String(patch.password);
    if (pwd.length < 8) throw badRequest('新密码长度至少为 8 位');
    if (pwd.length > 72) throw badRequest('密码不能超过 72 位');
    next.password = hashPassword(pwd);
  }

  if (Number(target.user_id) === Number(actor.id)) {
    if (next.status !== '正常') throw forbidden('不能停用当前登录的管理员账号');
    if (next.role !== '管理员') throw forbidden('不能修改当前登录管理员的角色');
  }

  if (target.role === '管理员' && target.status === '正常' && (next.role !== '管理员' || next.status !== '正常')) {
    const otherAdmins = db
      .prepare("SELECT COUNT(*) AS c FROM user WHERE role = '管理员' AND status = '正常' AND user_id <> ?")
      .get(target.user_id).c;
    if (Number(otherAdmins) < 1) throw conflict('系统至少需要保留一名正常状态的管理员');
  }

  if (next.role !== target.role) {
    const active = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM orders WHERE student_id = ? AND status IN ('待派单','已派单','待核验','中转中','待签收')) AS studentActive,
          (SELECT COUNT(*) FROM orders WHERE runner_id = ? AND status IN ('已派单','待核验','中转中','待签收')) AS runnerActive`,
      )
      .get(target.user_id, target.user_id);
    if (Number(active.studentActive) > 0 || Number(active.runnerActive) > 0) {
      throw conflict('该用户存在进行中的订单，暂不能变更角色');
    }
  }

  const fields = [];
  const values = [];
  for (const [column, value] of [
    ['name', next.name],
    ['phone', next.phone],
    ['role', next.role],
    ['status', next.status],
  ]) {
    fields.push(`${column} = ?`);
    values.push(value);
  }
  if (next.password) {
    fields.push('password = ?');
    values.push(next.password);
  }
  values.push(target.user_id);
  db.prepare(`UPDATE user SET ${fields.join(', ')} WHERE user_id = ?`).run(...values);
  return toPublicUser(getUserRow(db, target.user_id));
}

/**
 * 让已登录用户自行设置昵称。
 * 系统的 name 列保存的是展示用昵称（不涉及实名认证），不改变账号、角色和手机号。
 */
export function updateOwnNickname(db, actor, input = {}) {
  if (!actor) throw unauthorized('请先登录');
  const current = getUserRow(db, actor.id);
  if (!current) throw notFound('用户不存在');
  const nickname = requiredText(input.nickname ?? input.name, '昵称', 30).replace(/\s+/g, ' ');
  db.prepare('UPDATE user SET name = ? WHERE user_id = ?').run(nickname, current.user_id);
  return toPublicUser(getUserRow(db, current.user_id));
}
