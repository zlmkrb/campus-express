import { dateStamp, nowLocal, padSequence } from './util.js';

const TABLES = new Set(['orders', 'parcel', 'bill']);
const PREFIXES = Object.freeze({ orders: 'DD', parcel: 'PK', bill: 'JS' });

/**
 * 生成“前缀 + yyyymmdd + 4 位流水”的业务编号。
 * 调用方必须处于写事务中，避免并发时取得相同流水号。
 */
export function nextBusinessId(db, table, when = new Date()) {
  if (!TABLES.has(table) || !PREFIXES[table]) throw new Error('不支持的编号表');
  const prefix = `${PREFIXES[table]}${dateStamp(when)}`;
  const idColumn = table === 'orders' ? 'order_id' : table === 'parcel' ? 'parcel_id' : 'bill_id';
  const rows = db
    .prepare(`SELECT ${idColumn} AS id FROM ${table} WHERE ${idColumn} LIKE ? ORDER BY ${idColumn} DESC`)
    .all(`${prefix}%`);
  let max = 0;
  for (const row of rows) {
    const suffix = Number(String(row.id).slice(prefix.length));
    if (Number.isInteger(suffix) && suffix > max) max = suffix;
  }
  return `${prefix}${padSequence(max + 1)}`;
}

export function nextNowText() {
  return nowLocal();
}
