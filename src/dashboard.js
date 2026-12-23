import { getRunnerSettlementSummary, listBills } from './bills.js';
import { listOrders } from './orders.js';
import { listParcels } from './parcels.js';

function number(value) {
  return Number(value || 0);
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function countByStatus(db, sql, params = []) {
  const out = {};
  for (const row of db.prepare(sql).all(...params)) out[row.status] = number(row.count);
  return out;
}

function studentDashboard(db, user, secret) {
  const counts = countByStatus(
    db,
    'SELECT status, COUNT(*) AS count FROM orders WHERE student_id = ? GROUP BY status',
    [user.id],
  );
  const feeRow = db
    .prepare("SELECT COALESCE(SUM(fee), 0) AS total FROM orders WHERE student_id = ? AND status = '已完成'")
    .get(user.id);
  const cards = [
    {
      key: 'awaiting',
      label: '待取件',
      value: counts['待派单'] || 0,
      hint: '待派单订单',
    },
    {
      key: 'active',
      label: '进行中',
      value:
        (counts['已派单'] || 0) +
        (counts['待核验'] || 0) +
        (counts['中转中'] || 0) +
        (counts['待签收'] || 0),
      hint: '已接单至待签收',
    },
    {
      key: 'history',
      label: '历史订单',
      value: (counts['已完成'] || 0) + (counts['已取消'] || 0),
      hint: '已完成 / 已取消',
    },
    {
      key: 'spent',
      label: '累计费用(元)',
      value: money(feeRow.total),
      hint: '按已完成订单统计',
    },
  ];
  return {
    role: '学生',
    cards,
    recentOrders: listOrders(db, user, { scope: 'my' }, secret).slice(0, 6),
    statusCounts: counts,
  };
}

function runnerDashboard(db, user, secret) {
  const settlement = getRunnerSettlementSummary(db, user.id);
  const own = countByStatus(
    db,
    'SELECT status, COUNT(*) AS count FROM orders WHERE runner_id = ? GROUP BY status',
    [user.id],
  );
  const hall = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = '待派单'").get().c;
  const cards = [
    { key: 'hall', label: '大厅待接订单', value: number(hall), hint: '全部代取员可见' },
    { key: 'verify', label: '待核验', value: own['待核验'] || 0, hint: '站点已交接，待本人核验' },
    { key: 'handover', label: '待配送交接', value: own['中转中'] || 0, hint: '已领取，配送中' },
    { key: 'settled', label: '已结算佣金(元)', value: money(settlement.settled), hint: '仅统计已结算账单' },
  ];
  return {
    role: '代取员',
    cards,
    recentOrders: listOrders(db, user, { scope: 'assigned' }, secret).slice(0, 6),
    settlement,
    statusCounts: own,
  };
}

function stationDashboard(db, user, secret) {
  const parcelCounts = countByStatus(db, 'SELECT status, COUNT(*) AS count FROM parcel GROUP BY status');
  const orderCounts = countByStatus(db, 'SELECT status, COUNT(*) AS count FROM orders GROUP BY status');
  const cards = [
    {
      key: 'registered',
      label: '已登记在库',
      value: parcelCounts['已登记'] || 0,
      hint: '可被学生申请代取',
    },
    {
      key: 'waitingHandover',
      label: '待站点交接',
      value: orderCounts['已派单'] || 0,
      hint: '代取员已接单',
    },
    {
      key: 'waitingVerify',
      label: '待代取员核验',
      value: orderCounts['待核验'] || 0,
      hint: '站点交接已完成',
    },
    {
      key: 'handedOver',
      label: '已交接包裹',
      value: parcelCounts['已交接'] || 0,
      hint: '站点已交接、尚未签收',
    },
  ];
  return {
    role: '站点员',
    cards,
    recentParcels: listParcels(db).slice(0, 6),
    recentOrders: listOrders(db, user, { scope: 'station' }, secret).slice(0, 5),
    parcelStatusCounts: parcelCounts,
    statusCounts: orderCounts,
  };
}

function adminDashboard(db, user, secret) {
  const users = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
  const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  const parcels = db.prepare('SELECT COUNT(*) AS c FROM parcel').get().c;
  const settlement = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = '待结算' THEN runner_share ELSE 0 END), 0) AS pendingRunner,
        COALESCE(SUM(CASE WHEN status = '待结算' THEN platform_fee ELSE 0 END), 0) AS pendingPlatform,
        COALESCE(SUM(CASE WHEN status = '已结算' THEN platform_fee ELSE 0 END), 0) AS settledPlatform
       FROM bill`,
    )
    .get();
  const pendingOrders = db
    .prepare("SELECT COUNT(*) AS c FROM orders WHERE status NOT IN ('已完成', '已取消')")
    .get().c;
  const cards = [
    { key: 'users', label: '用户总数', value: number(users), hint: '四类角色统一账号' },
    { key: 'orders', label: '订单总数', value: number(orders), hint: '全量订单' },
    { key: 'parcels', label: '包裹总数', value: number(parcels), hint: '全量包裹台账' },
    {
      key: 'pendingSettlement',
      label: '待结算佣金(元)',
      value: money(settlement.pendingRunner),
      hint: `${pendingOrders} 笔订单仍在流转`,
    },
  ];
  const statusCounts = countByStatus(db, 'SELECT status, COUNT(*) AS count FROM orders GROUP BY status');
  const roleCounts = countByStatus(
    db,
    'SELECT role AS status, COUNT(*) AS count FROM user GROUP BY role',
  );
  return {
    role: '管理员',
    cards,
    recentOrders: listOrders(db, user, { scope: 'all' }, secret).slice(0, 6),
    statusCounts,
    roleCounts,
    settlement: {
      pendingRunner: money(settlement.pendingRunner),
      pendingPlatform: money(settlement.pendingPlatform),
      settledPlatform: money(settlement.settledPlatform),
    },
    recentBills: listBills(db, user, { scope: 'all' }).slice(0, 4),
  };
}

export function getDashboard(db, user, secret) {
  if (user.role === '学生') return studentDashboard(db, user, secret);
  if (user.role === '代取员') return runnerDashboard(db, user, secret);
  if (user.role === '站点员') return stationDashboard(db, user, secret);
  if (user.role === '管理员') return adminDashboard(db, user, secret);
  throw new Error('未知角色');
}
