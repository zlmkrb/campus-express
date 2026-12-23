import { createPickupCode, stationVerifyCode } from './codes.js';
import { transaction } from './db.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { createBillForOrder, getBillDetail } from './bills.js';
import { feeForPtype } from './constants.js';
import { nextBusinessId } from './ids.js';
import { addNotice } from './notices.js';
import { getParcelRow, getParcelRowByWaybill } from './parcels.js';
import { assertRole, cleanText, isPhone, nowLocal, optionalText, requiredText } from './util.js';

const ORDER_SELECT = `
  SELECT o.*, p.waybill, p.courier, p.ptype, p.status AS parcel_status,
         s.name AS student_name, r.name AS runner_name
  FROM orders o
  JOIN parcel p ON p.parcel_id = o.parcel_id
  JOIN user s ON s.user_id = o.student_id
  LEFT JOIN user r ON r.user_id = o.runner_id
`;

const ORDER_FILTER_GROUPS = {
  进行中: ['已派单', '待核验', '中转中', '待签收'],
  历史订单: ['已完成', '已取消'],
};

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

export function mapOrder(row, viewer, secret) {
  if (!row) return null;
  const dto = {
    id: row.order_id,
    studentId: Number(row.student_id),
    studentName: row.student_name,
    phone: row.phone,
    dorm: row.dorm,
    parcelId: row.parcel_id,
    waybill: row.waybill,
    courier: row.courier,
    ptype: row.ptype,
    station: row.station,
    runnerId: row.runner_id == null ? null : Number(row.runner_id),
    runnerName: row.runner_name || null,
    fee: money(row.fee),
    status: row.status,
    pickupCode: null,
    remark: row.remark,
    createTime: row.create_time,
    completeTime: row.complete_time,
    parcelStatus: row.parcel_status,
  };
  if (viewer?.role === '学生' && Number(viewer.id) === Number(row.student_id)) {
    dto.pickupCode = row.pickup_code || null;
  }
  if (viewer?.role === '站点员' && row.status === '待核验' && secret) {
    dto.verifyCode = stationVerifyCode(row.order_id, secret);
  }
  return dto;
}

export function getOrderRow(db, orderId) {
  return db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
}

export function getOrderJoinedRow(db, orderId) {
  return db.prepare(`${ORDER_SELECT} WHERE o.order_id = ?`).get(orderId);
}

function escapeLike(value) {
  return `%${String(value).replace(/[\\%_]/g, '\\$&')}%`;
}

export function listOrders(db, user, options = {}, secret = null) {
  const scope = options.scope;
  const where = [];
  const params = [];
  let roleRule = '';

  if (scope === 'my') {
    assertRole(user, ['学生'], '仅学生可查看“我的订单”');
    where.push('o.student_id = ?');
    params.push(user.id);
  } else if (scope === 'assigned') {
    assertRole(user, ['代取员'], '仅代取员可查看已接订单');
    where.push('o.runner_id = ?');
    params.push(user.id);
  } else if (scope === 'hall') {
    assertRole(user, ['代取员'], '仅代取员可查看接单大厅');
    where.push("o.status = '待派单'");
  } else if (scope === 'verify') {
    assertRole(user, ['代取员'], '仅代取员可查看领取核验任务');
    where.push('o.runner_id = ?');
    params.push(user.id);
    where.push("o.status IN ('已派单', '待核验')");
  } else if (scope === 'handover') {
    assertRole(user, ['代取员'], '仅代取员可查看配送交接任务');
    where.push('o.runner_id = ?');
    params.push(user.id);
    where.push("o.status = '中转中'");
  } else if (scope === 'station') {
    assertRole(user, ['站点员'], '仅站点员可查看站点交接任务');
    where.push("o.status IN ('已派单', '待核验')");
  } else if (scope === 'all') {
    assertRole(user, ['管理员'], '仅管理员可查看全部订单');
  } else {
    throw badRequest('订单查询范围不合法');
  }

  if (options.station) {
    where.push('o.station = ?');
    params.push(options.station);
  }
  if (options.status) {
    const group = ORDER_FILTER_GROUPS[options.status];
    if (group) {
      where.push(`o.status IN (${group.map(() => '?').join(', ')})`);
      params.push(...group);
    } else {
      where.push('o.status = ?');
      params.push(options.status);
    }
  }
  if (options.keyword) {
    const term = escapeLike(options.keyword);
    where.push(
      "(o.order_id LIKE ? ESCAPE '\\' OR p.waybill LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\')",
    );
    params.push(term, term, term);
  }
  const sql = `${ORDER_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY o.create_time DESC, o.order_id DESC`;
  return db.prepare(sql).all(...params).map((row) => mapOrder(row, user, secret));
}

export function getOrderDetail(db, user, orderId, secret) {
  const row = getOrderJoinedRow(db, orderId);
  if (!row) throw notFound('订单不存在');
  const canView =
    user.role === '管理员' ||
    user.role === '站点员' ||
    (user.role === '学生' && Number(row.student_id) === Number(user.id)) ||
    (user.role === '代取员' && Number(row.runner_id) === Number(user.id));
  if (!canView) throw notFound('订单不存在或无权查看');

  const dispatch = db
    .prepare(
      `SELECT d.dispatch_id AS id, d.dispatch_time AS time, d.status, u.name AS runnerName
       FROM dispatch d JOIN user u ON u.user_id = d.runner_id
       WHERE d.order_id = ? ORDER BY d.dispatch_id DESC LIMIT 1`,
    )
    .get(orderId);
  const handovers = db
    .prepare(
      `SELECT h.handover_id AS id, h.htype AS type, h.handover_time AS time, h.remark,
              f.name AS fromName, t.name AS toName
       FROM handover h
       JOIN user f ON f.user_id = h.from_user
       JOIN user t ON t.user_id = h.to_user
       WHERE h.order_id = ? ORDER BY h.handover_id ASC`,
    )
    .all(orderId);
  const billRow = db.prepare('SELECT bill_id FROM bill WHERE order_id = ?').get(orderId);
  return {
    ...mapOrder(row, user, secret),
    dispatch: dispatch || null,
    handovers,
    bill: billRow ? getBillDetail(db, billRow.bill_id) : null,
  };
}

export function createOrder(db, user, input, secret) {
  assertRole(user, ['学生'], '仅学生可发起代取申请');
  const parcelId = cleanText(input.parcelId);
  const waybill = cleanText(input.waybill).toUpperCase();
  if (!parcelId && !waybill) throw badRequest('请选择要代取的包裹或填写快递单号');
  const phone = cleanText(input.phone);
  if (!isPhone(phone)) throw badRequest('请填写 11 位收件电话');
  const dorm = requiredText(input.dorm, '宿舍 / 楼栋房号', 40);
  const remark = optionalText(input.remark, '备注', 100);
  const now = nowLocal();

  const orderId = transaction(db, () => {
    const parcel = parcelId ? getParcelRow(db, parcelId) : getParcelRowByWaybill(db, waybill);
    if (!parcel) throw notFound('未找到对应包裹，请先由站点登记入库');
    if (input.station && input.station !== parcel.station) {
      throw badRequest('所选站点与包裹所属站点不一致');
    }
    if (parcel.status !== '已登记') {
      throw conflict('该包裹当前状态不可申请代取');
    }
    const active = db
      .prepare("SELECT order_id FROM orders WHERE parcel_id = ? AND status <> '已取消'")
      .get(parcel.parcel_id);
    if (active) throw conflict('该包裹已有进行中的代取申请，请勿重复提交');
    const fee = feeForPtype(parcel.ptype);
    const newId = nextOrderId(db, now);
    try {
      db.prepare(
        `INSERT INTO orders
          (order_id, student_id, phone, dorm, parcel_id, station, runner_id, fee, status,
           pickup_code, remark, create_time, complete_time)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, '待派单', NULL, ?, ?, NULL)`,
      ).run(newId, user.id, phone, dorm, parcel.parcel_id, parcel.station, fee, remark, now);
    } catch (error) {
      if (String(error.message).includes('ux_orders_active_parcel')) {
        throw conflict('该包裹已有进行中的代取申请，请勿重复提交');
      }
      throw error;
    }
    addNotice(db, user.id, '订单', `订单 ${newId} 已提交，等待代取员接单`, now);
    return newId;
  });

  return getOrderDetail(db, user, orderId, secret);
}

function nextOrderId(db, timeText) {
  const when = timeText ? new Date(timeText.replace(' ', 'T')) : new Date();
  // The stored timestamp is local wall time; parsing it as local time preserves the expected date.
  return nextBusinessId(db, 'orders', when);
}

export function cancelOrder(db, user, orderId, secret) {
  assertRole(user, ['学生'], '仅学生可取消自己的订单');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (Number(row.student_id) !== Number(user.id)) throw forbidden('只能取消自己的订单');
    if (row.status !== '待派单') throw conflict('只有待派单订单可以取消');
    const result = db
      .prepare("UPDATE orders SET status = '已取消' WHERE order_id = ? AND status = '待派单'")
      .run(orderId);
    if (Number(result.changes) !== 1) throw conflict('订单状态已变化，请刷新后重试');
    addNotice(db, user.id, '订单', `订单 ${orderId} 已取消`, nowLocal());
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function acceptOrder(db, user, orderId, secret) {
  assertRole(user, ['代取员'], '仅代取员可接单');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (row.status !== '待派单' || row.runner_id != null) {
      throw conflict('该订单已被接取或状态已变更，请刷新列表');
    }
    const now = nowLocal();
    const result = db
      .prepare(
        "UPDATE orders SET runner_id = ?, status = '已派单' WHERE order_id = ? AND status = '待派单' AND runner_id IS NULL",
      )
      .run(user.id, orderId);
    if (Number(result.changes) !== 1) {
      throw conflict('该订单已被接取或状态已变更，请刷新列表');
    }
    try {
      db.prepare(
        'INSERT INTO dispatch (order_id, runner_id, dispatch_time, status) VALUES (?, ?, ?, ?)',
      ).run(orderId, user.id, now, '已派单');
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        throw conflict('该订单已被接取或状态已变更，请刷新列表');
      }
      throw error;
    }
    addNotice(db, row.student_id, '派单', `订单 ${orderId} 已派给代取员${user.name}，请留意进度`, now);
    addNotice(db, user.id, '派单', `接单成功：请前往${row.station}完成站点交接`, now);
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function stationConfirmOrder(db, user, orderId, secret) {
  assertRole(user, ['站点员'], '仅站点员可确认站点交接');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (row.status === '待核验') throw conflict('该订单已完成站点交接，无需重复确认');
    if (row.status !== '已派单') throw conflict(`订单当前状态为“${row.status}”，不能确认站点交接`);
    if (!row.runner_id) throw conflict('订单尚未绑定代取员');
    const now = nowLocal();
    const result = db
      .prepare("UPDATE orders SET status = '待核验' WHERE order_id = ? AND status = '已派单'")
      .run(orderId);
    if (Number(result.changes) !== 1) throw conflict('订单状态已变化，请刷新后重试');
    db.prepare(
      "INSERT INTO handover (order_id, htype, from_user, to_user, handover_time, remark) VALUES (?, '站点交接', ?, ?, ?, ?)",
    ).run(orderId, user.id, row.runner_id, now, '站点员确认交接，等待代取员核验领取');
    db.prepare("UPDATE parcel SET status = '已交接' WHERE parcel_id = ?").run(row.parcel_id);
    const code = stationVerifyCode(orderId, secret);
    addNotice(
      db,
      row.runner_id,
      '交接',
      `订单 ${orderId} 已完成站点交接，核验码 ${code}，请在“包裹领取核验”确认领取`,
      now,
    );
    addNotice(db, row.student_id, '交接', `订单 ${orderId} 已完成站点交接，等待代取员配送`, now);
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function verifyOrder(db, user, orderId, input, secret) {
  assertRole(user, ['代取员'], '仅代取员可核验领取');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (Number(row.runner_id) !== Number(user.id)) throw forbidden('只能核验本人承接的订单');
    if (row.status !== '待核验') throw conflict(`订单当前状态为“${row.status}”，不能核验领取`);
    const parcel = getParcelRow(db, row.parcel_id);
    const waybill = cleanText(input.waybill).toUpperCase();
    if (!waybill) throw badRequest('请输入或扫描快递单号');
    if (waybill !== parcel.waybill) throw badRequest('单号与订单不一致，核验不通过');
    const expected = stationVerifyCode(orderId, secret);
    const provided = cleanText(input.verifyCode);
    if (provided !== expected) throw badRequest('核验码错误，请向站点确认后重试');
    const now = nowLocal();
    const result = db
      .prepare("UPDATE orders SET status = '中转中' WHERE order_id = ? AND status = '待核验'")
      .run(orderId);
    if (Number(result.changes) !== 1) throw conflict('订单状态已变化，请刷新后重试');
    addNotice(db, row.student_id, '交接', `订单 ${orderId} 已完成取件核验，代取员正在配送`, now);
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function deliverOrder(db, user, orderId, secret) {
  assertRole(user, ['代取员'], '仅代取员可确认配送交接');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (Number(row.runner_id) !== Number(user.id)) throw forbidden('只能操作本人承接的订单');
    if (row.status !== '中转中') throw conflict(`订单当前状态为“${row.status}”，不能确认配送交接`);
    const now = nowLocal();
    const pickupCode = createPickupCode(db);
    const result = db
      .prepare("UPDATE orders SET status = '待签收', pickup_code = ? WHERE order_id = ? AND status = '中转中'")
      .run(pickupCode, orderId);
    if (Number(result.changes) !== 1) throw conflict('订单状态已变化，请刷新后重试');
    db.prepare(
      "INSERT INTO handover (order_id, htype, from_user, to_user, handover_time, remark) VALUES (?, '配送交接', ?, ?, ?, ?)",
    ).run(orderId, user.id, row.student_id, now, '包裹送达，系统生成取件码');
    addNotice(
      db,
      row.student_id,
      '订单',
      `您的代取订单 ${orderId} 已送达${row.dorm ? `（${row.dorm}）` : ''}，取件码 ${pickupCode}`,
      now,
    );
    addNotice(db, user.id, '交接', `订单 ${orderId} 已完成配送交接，已生成取件码并通知学生`, now);
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function signOrder(db, user, orderId, input, secret) {
  assertRole(user, ['学生'], '仅学生本人可签收');
  transaction(db, () => {
    const row = getOrderRow(db, orderId);
    if (!row) throw notFound('订单不存在');
    if (Number(row.student_id) !== Number(user.id)) throw forbidden('只能签收自己的订单');
    if (row.status !== '待签收') throw conflict(`订单当前状态为“${row.status}”，无法签收`);
    const code = cleanText(input.pickupCode);
    if (!code) throw badRequest('请输入 6 位取件码');
    if (code !== row.pickup_code) throw badRequest('取件码错误，请核对后重试');
    const now = nowLocal();
    const result = db
      .prepare(
        "UPDATE orders SET status = '已完成', complete_time = ? WHERE order_id = ? AND status = '待签收'",
      )
      .run(now, orderId);
    if (Number(result.changes) !== 1) throw conflict('订单状态已变化，请刷新后重试');
    db.prepare("UPDATE parcel SET status = '已签收' WHERE parcel_id = ?").run(row.parcel_id);
    const bill = createBillForOrder(db, { ...row, status: '已完成' });
    addNotice(
      db,
      row.student_id,
      '结算',
      `订单 ${orderId} 已签收，费用 ¥${Number(row.fee).toFixed(2)}，账单已生成`,
      now,
    );
    if (row.runner_id) {
      addNotice(
        db,
        row.runner_id,
        '结算',
        `订单 ${orderId} 已签收，佣金 ¥${Number(bill.runner_share).toFixed(2)} 已生成，等待平台结算`,
        now,
      );
    }
  });
  return getOrderDetail(db, user, orderId, secret);
}

export function countOrdersByStatusForStudent(db, studentId) {
  return db
    .prepare('SELECT status, COUNT(*) AS count FROM orders WHERE student_id = ? GROUP BY status')
    .all(studentId);
}
