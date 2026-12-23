import { PARCEL_TYPES, STATIONS } from './constants.js';
import { badRequest, conflict, notFound } from './errors.js';
import { nextBusinessId } from './ids.js';
import { assertRole, nowLocal, optionalText, requiredText } from './util.js';

function mapParcel(row) {
  if (!row) return null;
  return {
    id: row.parcel_id,
    courier: row.courier,
    waybill: row.waybill,
    station: row.station,
    ptype: row.ptype,
    status: row.status,
    arriveTime: row.arrive_time,
    orderId: row.order_id || null,
  };
}

export function getParcelRow(db, parcelId) {
  return db.prepare('SELECT * FROM parcel WHERE parcel_id = ?').get(parcelId);
}

export function getParcelRowByWaybill(db, waybill) {
  return db.prepare('SELECT * FROM parcel WHERE waybill = ?').get(waybill);
}

export function listParcels(db, filters = {}) {
  const where = [];
  const params = [];
  if (filters.status) {
    where.push('p.status = ?');
    params.push(filters.status);
  }
  if (filters.station) {
    where.push('p.station = ?');
    params.push(filters.station);
  }
  if (filters.keyword) {
    const term = `%${String(filters.keyword).replace(/[\\%_]/g, '\\$&')}%`;
    where.push(
      "(p.parcel_id LIKE ? ESCAPE '\\' OR p.waybill LIKE ? ESCAPE '\\' OR p.courier LIKE ? ESCAPE '\\')",
    );
    params.push(term, term, term);
  }
  const sql = `
    SELECT p.*, (
      SELECT o.order_id FROM orders o
      WHERE o.parcel_id = p.parcel_id AND o.status <> '已取消'
      ORDER BY o.create_time DESC LIMIT 1
    ) AS order_id
    FROM parcel p
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY p.arrive_time DESC, p.parcel_id DESC`;
  return db.prepare(sql).all(...params).map(mapParcel);
}

export function listAvailableParcels(db, keyword = '') {
  const where = [
    "p.status = '已登记'",
    `NOT EXISTS (
       SELECT 1 FROM orders o WHERE o.parcel_id = p.parcel_id AND o.status <> '已取消'
     )`,
  ];
  const params = [];
  if (String(keyword || '').trim()) {
    const term = `%${String(keyword).trim().replace(/[\\%_]/g, '\\$&')}%`;
    where.push(
      "(p.waybill LIKE ? ESCAPE '\\' OR p.courier LIKE ? ESCAPE '\\' OR p.station LIKE ? ESCAPE '\\')",
    );
    params.push(term, term, term);
  }
  return db
    .prepare(
      `SELECT p.*, NULL AS order_id FROM parcel p
       WHERE ${where.join(' AND ')}
       ORDER BY p.arrive_time DESC, p.parcel_id DESC`,
    )
    .all(...params)
    .map(mapParcel);
}

export function createParcel(db, actor, input) {
  assertRole(actor, ['站点员'], '仅站点员可登记包裹');
  const courier = requiredText(input.courier, '快递公司', 20);
  const waybill = requiredText(input.waybill, '快递单号', 30).toUpperCase();
  if (!/^[A-Z0-9-]{6,30}$/.test(waybill)) throw badRequest('快递单号须为 6-30 位字母、数字或短横线');
  const station = requiredText(input.station, '所属站点', 40);
  if (!STATIONS.includes(station)) throw badRequest('所属站点不在配置范围内');
  const ptype = requiredText(input.ptype, '包裹类型', 10);
  if (!PARCEL_TYPES.includes(ptype)) throw badRequest('包裹类型不合法');

  const duplicate = db.prepare('SELECT parcel_id FROM parcel WHERE waybill = ?').get(waybill);
  if (duplicate) throw conflict('该快递单号已登记，请勿重复录入');

  const parcelId = nextBusinessId(db, 'parcel');
  db.prepare(
    `INSERT INTO parcel (parcel_id, courier, waybill, station, ptype, status, arrive_time)
     VALUES (?, ?, ?, ?, ?, '已登记', ?)`,
  ).run(parcelId, courier, waybill, station, ptype, nowLocal());
  return mapParcel(getParcelRow(db, parcelId));
}

export function assertParcelIdExists(db, parcelId) {
  const row = getParcelRow(db, parcelId);
  if (!row) throw notFound('包裹不存在');
  return row;
}

export function normalizeRemark(remark) {
  return optionalText(remark, '备注', 100);
}
