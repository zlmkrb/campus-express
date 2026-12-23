import { splitFee } from './constants.js';
import { transaction } from './db.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { nextBusinessId } from './ids.js';
import { addNotice } from './notices.js';
import { assertRole, nowLocal } from './util.js';

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

export function mapBill(row) {
  if (!row) return null;
  return {
    id: row.bill_id,
    orderId: row.order_id,
    studentName: row.student_name,
    runnerName: row.runner_name,
    fee: money(row.fee),
    runnerShare: money(row.runner_share),
    platformFee: money(row.platform_fee),
    status: row.status,
    createTime: row.create_time,
    settleTime: row.settle_time,
  };
}

const BILL_SELECT = `
  SELECT b.*, o.student_id, o.runner_id,
         s.name AS student_name, r.name AS runner_name
  FROM bill b
  JOIN orders o ON o.order_id = b.order_id
  JOIN user s ON s.user_id = o.student_id
  LEFT JOIN user r ON r.user_id = o.runner_id
`;

export function getBillRow(db, billId) {
  return db.prepare('SELECT * FROM bill WHERE bill_id = ?').get(billId);
}

export function getBillDetail(db, billId) {
  return mapBill(db.prepare(`${BILL_SELECT} WHERE b.bill_id = ?`).get(billId));
}

export function createBillForOrder(db, orderRow, when = new Date()) {
  const existing = db.prepare('SELECT * FROM bill WHERE order_id = ?').get(orderRow.order_id);
  if (existing) return existing;
  const split = splitFee(orderRow.fee);
  const billId = nextBusinessId(db, 'bill', when);
  db.prepare(
    `INSERT INTO bill
      (bill_id, order_id, fee, runner_share, platform_fee, status, create_time, settle_time)
     VALUES (?, ?, ?, ?, ?, '待结算', ?, NULL)`,
  ).run(billId, orderRow.order_id, split.fee, split.runnerShare, split.platformFee, nowLocal(when));
  return db.prepare('SELECT * FROM bill WHERE bill_id = ?').get(billId);
}

export function listBills(db, actor, options = {}) {
  const scope = options.scope || (actor.role === '管理员' ? 'all' : 'mine');
  if (scope === 'mine') assertRole(actor, ['代取员'], '仅代取员可查看本人佣金');
  else if (scope === 'all') assertRole(actor, ['管理员'], '仅管理员可查看全部账单');
  else throw badRequest('账单查询范围不合法');

  const where = [];
  const params = [];
  if (scope === 'mine') {
    where.push('o.runner_id = ?');
    params.push(actor.id);
  }
  if (options.status) {
    where.push('b.status = ?');
    params.push(options.status);
  }
  if (options.keyword) {
    const term = `%${String(options.keyword).replace(/[\\%_]/g, '\\$&')}%`;
    where.push(
      "(b.bill_id LIKE ? ESCAPE '\\' OR b.order_id LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\' OR COALESCE(r.name,'') LIKE ? ESCAPE '\\')",
    );
    params.push(term, term, term, term);
  }
  const sql = `${BILL_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY b.create_time DESC, b.bill_id DESC`;
  return db.prepare(sql).all(...params).map(mapBill);
}

export function settleBill(db, actor, billId) {
  assertRole(actor, ['管理员'], '仅管理员可确认结算');
  return transaction(db, () => {
    const row = db.prepare(`${BILL_SELECT} WHERE b.bill_id = ?`).get(billId);
    if (!row) throw notFound('账单不存在');
    if (row.status === '已结算') throw conflict('该账单已结算，请勿重复操作');
    const settleTime = nowLocal();
    db.prepare("UPDATE bill SET status = '已结算', settle_time = ? WHERE bill_id = ? AND status = '待结算'").run(
      settleTime,
      billId,
    );
    addNotice(
      db,
      row.runner_id,
      '结算',
      `结算已完成：订单 ${row.order_id} 的佣金 ¥${Number(row.runner_share).toFixed(2)} 已入账`,
      settleTime,
    );
    return getBillDetail(db, billId);
  });
}

export function generateMissingBills(db, actor) {
  assertRole(actor, ['管理员'], '仅管理员可生成结算单');
  return transaction(db, () => {
    const missing = db
      .prepare(
        `SELECT o.* FROM orders o
         LEFT JOIN bill b ON b.order_id = o.order_id
         WHERE o.status = '已完成' AND b.bill_id IS NULL
         ORDER BY o.complete_time ASC, o.order_id ASC`,
      )
      .all();
    const created = [];
    for (const order of missing) {
      const bill = createBillForOrder(db, order);
      created.push(bill.bill_id);
      if (order.runner_id) {
        addNotice(
          db,
          order.runner_id,
          '结算',
          `订单 ${order.order_id} 的佣金 ¥${Number(bill.runner_share).toFixed(2)} 已生成，等待平台结算`,
          bill.create_time,
        );
      }
    }
    return { created: created.length, billIds: created };
  });
}

export function getRunnerSettlementSummary(db, userId) {
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN b.status = '已结算' THEN b.runner_share ELSE 0 END), 0) AS settled,
         COALESCE(SUM(CASE WHEN b.status = '待结算' THEN b.runner_share ELSE 0 END), 0) AS pending,
         (SELECT COUNT(*) FROM orders WHERE runner_id = ? AND status <> '已取消') AS accepted,
         (SELECT COUNT(*) FROM orders WHERE runner_id = ? AND status = '已完成') AS completed
       FROM bill b JOIN orders o ON o.order_id = b.order_id
       WHERE o.runner_id = ?`,
    )
    .get(userId, userId, userId);
  return {
    settled: money(row.settled),
    pending: money(row.pending),
    accepted: Number(row.accepted),
    completed: Number(row.completed),
  };
}
