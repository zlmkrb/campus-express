#!/usr/bin/env node
/**
 * 十组场景数据验收（独立临时数据库，不污染演示主库）
 *
 * 运行：node scripts/scenario-check.js
 *
 * 十组数据分别覆盖：
 *   S01 小件全生命周期 / S02 中件全生命周期（runner07）/ S03 大件全生命周期
 *   S04 易碎品取消后重新申请 / S05 两名代取员并发抢单
 *   S06 错误单号与错误核验码 / S07 取件码可见性与错误取件码
 *   S08 管理员启停用户与重复账号 / S09 越权与非法输入边界
 *   S10 重复单号、客户端改价与通知已读
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { startIsolatedServer, waitFor } from './browser-lib.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const EVIDENCE = path.join(ROOT, 'docs', 'evidence');
const OUT_JSON = path.join(EVIDENCE, 'scenario-check.json');
const OUT_MD = path.join(EVIDENCE, 'scenario-check.md');
const PASSWORD = 'Cx@123456';
const server = await startIsolatedServer();
const db = new DatabaseSync(server.dbPath);
const tokens = new Map();
let allChecks = [];
let datasets = [];
let active = null;
const startedAt = new Date().toISOString();

const phoneByAccount = {
  student01: '13800000201',
  student02: '13600000202',
  student03: '13600000303',
  student04: '13600000404',
  student05: '13600000505',
  runner03: '13700000662',
  runner07: '13500000889',
  station02: '13900000114',
  admin01: '13000000001',
};
const nameByAccount = {
  student01: '李同学', student02: '陈同学', student03: '刘同学', student04: '周同学', student05: '吴同学',
  runner03: '王代取', runner07: '张代取', station02: '赵站长', admin01: '系统管理员',
};
const dormByAccount = {
  student01: '12栋305', student02: '8栋112', student03: '15栋608', student04: '6栋220', student05: '7栋302',
};
const courierByWaybill = {
  S01: '顺丰速运', S02: '中通快递', S03: '京东物流', S04: '圆通速递', S05: '中通快递',
  S06: '京东物流', S07: '韵达快递', S10: '申通快递',
};

async function api(method, route, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${server.baseUrl}${route}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let payload = null;
  try { payload = await response.json(); } catch { /* keep null */ }
  return {
    status: response.status,
    ok: Boolean(payload?.ok),
    data: payload?.data,
    message: payload?.error?.message || null,
  };
}

async function login(account, password = PASSWORD) {
  const result = await api('POST', '/api/auth/login', { body: { account, password } });
  return result;
}

async function tokenFor(account) {
  if (tokens.has(account)) return tokens.get(account);
  const result = await login(account);
  if (result.status !== 200) throw new Error(`登录失败 ${account}: ${result.status} ${result.message}`);
  tokens.set(account, result.data.token);
  return result.data.token;
}

function check(scenario, label, condition, actual = '') {
  const item = { label, ok: Boolean(condition), actual: String(actual) };
  scenario.checks.push(item);
  allChecks.push({ scenario: scenario.id, ...item });
  if (!item.ok) throw new Error(`${scenario.id} 断言失败：${label}${actual ? `（${actual}）` : ''}`);
}

function startScenario(id, title, dataset) {
  const scenario = { id, title, dataset, checks: [], passed: false, error: null, data: {} };
  active = scenario;
  datasets.push(scenario);
  return scenario;
}

async function createParcel(scenario, code, options = {}) {
  const token = await tokenFor('station02');
  const waybill = `SF20261224${code}`;
  const body = {
    courier: options.courier || courierByWaybill[code] || '顺丰速运',
    waybill,
    station: options.station || '东校区菜鸟驿站',
    ptype: options.ptype || '小件',
  };
  const result = await api('POST', '/api/parcels', { token, body });
  if (result.status !== 201) throw new Error(`${scenario.id} 登记包裹失败：${result.status} ${result.message}`);
  scenario.data.waybill = waybill;
  scenario.data.parcelId = result.data.id;
  check(scenario, `站点员登记包裹 ${waybill} 成功`, true, `${result.status}，${result.data.id}，状态=${result.data.status}`);
  return result.data;
}

async function createOrder(scenario, studentAccount, parcel, overrides = {}) {
  const token = await tokenFor(studentAccount);
  const result = await api('POST', '/api/orders', {
    token,
    body: {
      parcelId: parcel.id,
      phone: overrides.phone ?? phoneByAccount[studentAccount],
      dorm: overrides.dorm ?? dormByAccount[studentAccount],
      remark: overrides.remark || `${scenario.id} 场景数据`,
      ...(overrides.extra || {}),
    },
  });
  if (result.status !== 201) throw new Error(`${scenario.id} 下单失败：${result.status} ${result.message}`);
  scenario.data.orderId = result.data.id;
  scenario.data.student = studentAccount;
  check(scenario, `${studentAccount} 下单成功，状态待派单`, result.data.status === '待派单', `${result.data.id}，${result.data.status}，fee=${result.data.fee}`);
  return result.data;
}

async function accept(scenario, orderId, runnerAccount) {
  const token = await tokenFor(runnerAccount);
  const result = await api('POST', `/api/orders/${orderId}/accept`, { token, body: {} });
  if (result.status !== 200) throw new Error(`${scenario.id} 接单失败：${result.status} ${result.message}`);
  scenario.data.runner = runnerAccount;
  check(scenario, `${runnerAccount} 接单成功，状态已派单`, result.data.status === '已派单' && Boolean(result.data.runnerId), `${result.data.status}，runnerId=${result.data.runnerId}`);
  return result.data;
}

async function stationConfirm(scenario, orderId) {
  const token = await tokenFor('station02');
  const result = await api('POST', `/api/orders/${orderId}/station-confirm`, { token, body: {} });
  if (result.status !== 200) throw new Error(`${scenario.id} 站点确认失败：${result.status} ${result.message}`);
  scenario.data.verifyCode = result.data.verifyCode;
  check(scenario, '站点交接确认后状态待核验，返回 6 位核验码', result.data.status === '待核验' && /^\d{6}$/.test(result.data.verifyCode || ''), `${result.data.status}，verifyCode=${result.data.verifyCode}`);
  check(scenario, '包裹状态同步为已交接，存在站点交接记录', result.data.parcelStatus === '已交接' && result.data.handovers.some((h) => h.type === '站点交接'), `parcel=${result.data.parcelStatus}，handovers=${result.data.handovers.length}`);
  return result.data;
}

async function verify(scenario, orderId, runnerAccount, verifyCode, waybill) {
  const token = await tokenFor(runnerAccount);
  const result = await api('POST', `/api/orders/${orderId}/verify`, { token, body: { waybill, verifyCode } });
  if (result.status !== 200) throw new Error(`${scenario.id} 核验失败：${result.status} ${result.message}`);
  check(scenario, '代取员输入正确单号与核验码后进入中转中', result.data.status === '中转中', `${result.data.status}`);
  return result.data;
}

async function deliver(scenario, orderId, runnerAccount) {
  const token = await tokenFor(runnerAccount);
  const result = await api('POST', `/api/orders/${orderId}/deliver`, { token, body: {} });
  if (result.status !== 200) throw new Error(`${scenario.id} 送达失败：${result.status} ${result.message}`);
  check(scenario, '代取员送达后状态待签收，生成配送交接', result.data.status === '待签收' && result.data.handovers.some((h) => h.type === '配送交接'), `${result.data.status}，handovers=${result.data.handovers.length}`);
  return result.data;
}

async function studentDetail(scenario, orderId, account) {
  const token = await tokenFor(account);
  return api('GET', `/api/orders/${orderId}`, { token });
}

async function runLifecycle(scenario, studentAccount, runnerAccount, ptype, fee, platformFee, runnerShare, options = {}) {
  const parcel = await createParcel(scenario, scenario.id, {
    ptype,
    station: options.station || '东校区菜鸟驿站',
    courier: options.courier || courierByWaybill[scenario.id],
  });
  const order = await createOrder(scenario, studentAccount, parcel);
  check(scenario, `按${ptype}计价 ${fee.toFixed(2)} 元`, order.fee === fee, `fee=${order.fee}`);
  await accept(scenario, order.id, runnerAccount);
  await stationConfirm(scenario, order.id);
  const verifyResult = await verify(scenario, order.id, runnerAccount, scenario.data.verifyCode, parcel.waybill);
  check(scenario, '核验通过后代取员拿到中转中详情', verifyResult.runnerId === (runnerAccount === 'runner03' ? 2 : 3), `runnerId=${verifyResult.runnerId}`);
  const delivered = await deliver(scenario, order.id, runnerAccount);
  const before = await studentDetail(scenario, order.id, studentAccount);
  check(scenario, '送达后取件码为 6 位，且只对下单学生可见', /^\d{6}$/.test(before.data.pickupCode || ''), `student pickupCode=${before.data.pickupCode}`);
  const runnerBefore = await studentDetail(scenario, order.id, runnerAccount);
  check(scenario, '代取员查看同一订单时取件码为 null', runnerBefore.data.pickupCode === null, `${runnerBefore.data.pickupCode}`);
  scenario.data.pickupCode = before.data.pickupCode;
  const signed = await api('POST', `/api/orders/${order.id}/sign`, {
    token: await tokenFor(studentAccount),
    body: { pickupCode: before.data.pickupCode },
  });
  check(scenario, '学生凭码签收后订单已完成', signed.status === 200 && signed.data.status === '已完成', `${signed.status}，${signed.data?.status}`);
  check(scenario, '签收后包裹已签收并自动生成待结算账单', signed.data.parcelStatus === '已签收' && signed.data.bill?.status === '待结算', `parcel=${signed.data.parcelStatus}，bill=${signed.data.bill?.status}`);
  check(scenario, '账单金额拆分正确', signed.data.bill.fee === fee && signed.data.bill.platformFee === platformFee && signed.data.bill.runnerShare === runnerShare, `fee=${signed.data.bill.fee}，runnerShare=${signed.data.bill.runnerShare}，platformFee=${signed.data.bill.platformFee}`);
  check(scenario, 'completeTime 已写入', Boolean(signed.data.completeTime), signed.data.completeTime || 'empty');
  const billId = signed.data.bill.id;
  scenario.data.billId = billId;
  const billCount = db.prepare('SELECT COUNT(*) AS c FROM bill WHERE order_id = ?').get(order.id).c;
  check(scenario, '一单一结：同一订单仅 1 张账单', Number(billCount) === 1, `bill rows=${billCount}`);
  const settled = await api('POST', `/api/bills/${billId}/settle`, { token: await tokenFor('admin01'), body: {} });
  check(scenario, '管理员确认结算后账单状态已结算', settled.status === 200 && settled.data.status === '已结算' && Boolean(settled.data.settleTime), `${settled.status}，${settled.data?.status}`);
  const again = await api('POST', `/api/bills/${billId}/settle`, { token: await tokenFor('admin01'), body: {} });
  check(scenario, '重复结算被拒绝并返回 409', again.status === 409, `${again.status} ${again.message}`);
  const notices = await api('GET', '/api/notices', { token: await tokenFor(studentAccount) });
  check(scenario, '送达节点写入通知并包含取件码', notices.status === 200 && notices.data.items.some((n) => n.title.includes(order.id) && n.title.includes(before.data.pickupCode)), `notices=${notices.data?.items?.length}`);
}

// ---------------------------------------------------------------------------
// S01 小件全生命周期
let s = startScenario('S01', '小件全生命周期主链', {
  parcel: '顺丰速运 / 东校区菜鸟驿站 / 小件', student: 'student01（李同学）', runner: 'runner03（王代取）',
});
try {
  await runLifecycle(s, 'student01', 'runner03', '小件', 3.0, 0.6, 2.4);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S02 中件全生命周期，指定 runner07 承接
s = startScenario('S02', '中件全生命周期（张代取接单）', {
  parcel: '中通快递 / 西校区快递中心 / 中件', student: 'student02（陈同学）', runner: 'runner07（张代取）',
});
try {
  await runLifecycle(s, 'student02', 'runner07', '中件', 3.5, 0.7, 2.8, { station: '西校区快递中心' });
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S03 大件全生命周期
s = startScenario('S03', '大件全生命周期（4 元档）', {
  parcel: '京东物流 / 东校区菜鸟驿站 / 大件', student: 'student03（刘同学）', runner: 'runner03（王代取）',
});
try {
  await runLifecycle(s, 'student03', 'runner03', '大件', 4.0, 0.8, 3.2);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S04 易碎品：提交、取消、重新申请同一包裹
s = startScenario('S04', '易碎品取消后重新申请同一包裹', {
  parcel: '圆通速递 / 西校区快递中心 / 易碎品', student: 'student04（周同学）',
});
try {
  const parcel = await createParcel(s, 'S04', { ptype: '易碎品', station: '西校区快递中心', courier: '圆通速递' });
  const first = await createOrder(s, 'student04', parcel);
  check(s, '易碎品按 4.00 元计价', first.fee === 4.0, `fee=${first.fee}`);
  const canceled = await api('POST', `/api/orders/${first.id}/cancel`, { token: await tokenFor('student04'), body: {} });
  check(s, '待派单订单可取消为已取消', canceled.status === 200 && canceled.data.status === '已取消', `${canceled.status}，${canceled.data?.status}`);
  const available = await api('GET', '/api/parcels/available', { token: await tokenFor('student04') });
  check(s, '取消后同一包裹重新出现在可申请列表', available.status === 200 && available.data.some((p) => p.id === parcel.id), `available=${available.data?.some((p) => p.id === parcel.id)}`);
  const second = await api('POST', '/api/orders', { token: await tokenFor('student04'), body: { parcelId: parcel.id, phone: phoneByAccount.student04, dorm: dormByAccount.student04 } });
  check(s, '同一包裹可重新提交新订单且旧订单仍为已取消', second.status === 201 && second.data.id !== first.id && second.data.status === '待派单', `${second.status}，${second.data?.id}`);
  const old = await studentDetail(s, first.id, 'student04');
  check(s, '旧订单仍可查询且保持已取消', old.status === 200 && old.data.status === '已取消', `${old.status}，${old.data?.status}`);
  s.data.cancelledOrderId = first.id;
  s.data.orderId = second.data.id;
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S05 两名代取员并发抢同一单
s = startScenario('S05', '两名代取员并发抢同一单', { parcel: '中通快递 / 东校区菜鸟驿站 / 小件', student: 'student05（吴同学）', runners: 'runner03 + runner07' });
try {
  const parcel = await createParcel(s, 'S05', { ptype: '小件', courier: '中通快递' });
  const order = await createOrder(s, 'student05', parcel);
  const [r3, r7] = await Promise.all([
    api('POST', `/api/orders/${order.id}/accept`, { token: await tokenFor('runner03'), body: {} }),
    api('POST', `/api/orders/${order.id}/accept`, { token: await tokenFor('runner07'), body: {} }),
  ]);
  const statuses = [r3.status, r7.status].sort((a, b) => a - b);
  check(s, '并发接单恰好一个成功、一个 409 冲突', statuses[0] === 200 && statuses[1] === 409, `statuses=${statuses}`);
  const winner = r3.status === 200 ? 'runner03（王代取）' : 'runner07（张代取）';
  s.data.winner = winner;
  const detail = await api('GET', `/api/orders/${order.id}`, { token: await tokenFor('admin01') });
  check(s, '订单只绑定一名代取员且状态为已派单', detail.status === 200 && detail.data.status === '已派单' && detail.data.runnerName !== null, `${detail.data?.status}，${detail.data?.runnerName}`);
  check(s, '订单详情只出现一条派单记录', detail.data.dispatch && detail.data.dispatch.runnerName === detail.data.runnerName, JSON.stringify(detail.data.dispatch));
  const dispatchCount = db.prepare('SELECT COUNT(*) AS c FROM dispatch WHERE order_id = ?').get(order.id).c;
  check(s, 'dispatch 表内该订单只有 1 行（唯一约束）', Number(dispatchCount) === 1, `rows=${dispatchCount}`);
  const again = await api('POST', `/api/orders/${order.id}/accept`, { token: await tokenFor(r3.status === 200 ? 'runner07' : 'runner03'), body: {} });
  check(s, '再次抢单仍返回 409，不覆盖已绑定代取员', again.status === 409, `${again.status} ${again.message}`);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S06 错误单号、错误核验码与正确核验
s = startScenario('S06', '错误单号与错误核验码拦截', { parcel: '京东物流 / 东校区菜鸟驿站 / 中件', student: 'student04（周同学）', runner: 'runner03（王代取）' });
try {
  const parcel = await createParcel(s, 'S06', { ptype: '中件', courier: '京东物流' });
  const order = await createOrder(s, 'student04', parcel);
  await accept(s, order.id, 'runner03');
  await stationConfirm(s, order.id);
  const code = s.data.verifyCode;
  const wrongWaybill = await api('POST', `/api/orders/${order.id}/verify`, { token: await tokenFor('runner03'), body: { waybill: 'WRONG20261224', verifyCode: code } });
  check(s, '错误快递单号返回 400 且提示单号不一致', wrongWaybill.status === 400 && /单号与订单不一致/.test(wrongWaybill.message || ''), `${wrongWaybill.status} ${wrongWaybill.message}`);
  const stateAfterWaybill = await studentDetail(s, order.id, 'student04');
  check(s, '错误单号后订单状态保持待核验', stateAfterWaybill.data.status === '待核验', stateAfterWaybill.data.status);
  const badCode = code === '000000' ? '000001' : '000000';
  const wrongCode = await api('POST', `/api/orders/${order.id}/verify`, { token: await tokenFor('runner03'), body: { waybill: parcel.waybill, verifyCode: badCode } });
  check(s, '错误核验码返回 400 且提示核验码错误', wrongCode.status === 400 && /核验码错误/.test(wrongCode.message || ''), `${wrongCode.status} ${wrongCode.message}`);
  const stateAfterCode = await studentDetail(s, order.id, 'student04');
  check(s, '错误核验码后订单状态仍保持待核验', stateAfterCode.data.status === '待核验', stateAfterCode.data.status);
  const otherRunner = await api('POST', `/api/orders/${order.id}/verify`, { token: await tokenFor('runner07'), body: { waybill: parcel.waybill, verifyCode: code } });
  check(s, '非承接代取员不能核验该订单（403）', otherRunner.status === 403, `${otherRunner.status} ${otherRunner.message}`);
  const correct = await verify(s, order.id, 'runner03', code, parcel.waybill);
  check(s, '正确单号与正确核验码可进入中转中', correct.status === '中转中', correct.status);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S07 取件码可见性、错误取件码、正确签收
s = startScenario('S07', '取件码可见性与错误取件码', { parcel: '韵达快递 / 东校区菜鸟驿站 / 小件', student: 'student03（刘同学）', runner: 'runner07（张代取）' });
try {
  const parcel = await createParcel(s, 'S07', { ptype: '小件', courier: '韵达快递' });
  const order = await createOrder(s, 'student03', parcel);
  await accept(s, order.id, 'runner07');
  await stationConfirm(s, order.id);
  await verify(s, order.id, 'runner07', s.data.verifyCode, parcel.waybill);
  await deliver(s, order.id, 'runner07');
  const studentView = await studentDetail(s, order.id, 'student03');
  const runnerView = await studentDetail(s, order.id, 'runner07');
  const adminView = await api('GET', `/api/orders/${order.id}`, { token: await tokenFor('admin01') });
  check(s, '取件码只对下单学生返回，代取员/管理员为 null', /^\d{6}$/.test(studentView.data.pickupCode || '') && runnerView.data.pickupCode === null && adminView.data.pickupCode === null, `student=${studentView.data.pickupCode}，runner=${runnerView.data.pickupCode}，admin=${adminView.data.pickupCode}`);
  const original = studentView.data.pickupCode;
  s.data.pickupCode = original;
  const bad = original === '000000' ? '000001' : '000000';
  const wrong = await api('POST', `/api/orders/${order.id}/sign`, { token: await tokenFor('student03'), body: { pickupCode: bad } });
  check(s, '错误取件码签收返回 400 且提示取件码错误', wrong.status === 400 && /取件码错误/.test(wrong.message || ''), `${wrong.status} ${wrong.message}`);
  const still = await studentDetail(s, order.id, 'student03');
  check(s, '错误取件码后订单仍为待签收', still.data.status === '待签收', still.data.status);
  const right = await api('POST', `/api/orders/${order.id}/sign`, { token: await tokenFor('student03'), body: { pickupCode: original } });
  check(s, '正确取件码签收成功，订单完成并生成待结算账单', right.status === 200 && right.data.status === '已完成' && right.data.bill?.status === '待结算', `${right.status}，${right.data?.status}`);
  check(s, '签收后 complete_time 与包裹已签收', Boolean(right.data.completeTime) && right.data.parcelStatus === '已签收', `${right.data.completeTime}，${right.data.parcelStatus}`);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S08 管理员创建、停用、启用账号与重复账号边界
s = startScenario('S08', '管理员启停用户与重复账号', { syntheticUser: 'scenario_s08 / S08@Test2026' });
try {
  const admin = await tokenFor('admin01');
  const created = await api('POST', '/api/users', { token: admin, body: { name: '场景用户08', account: 'scenario_s08', password: 'S08@Test2026', role: '学生', phone: '13600000008' } });
  check(s, '管理员可新增用户，返回 201', created.status === 201 && created.data.account === 'scenario_s08', `${created.status}，${created.data?.account}`);
  check(s, '新增用户响应不包含 password 字段', created.data && !Object.hasOwn(created.data, 'password'), Object.keys(created.data || {}).join(','));
  const loginBefore = await login('scenario_s08', 'S08@Test2026');
  check(s, '新增用户可正常登录', loginBefore.status === 200, `${loginBefore.status}`);
  const disabled = await api('PATCH', `/api/users/${created.data.id}`, { token: admin, body: { status: '停用' } });
  check(s, '管理员停用用户成功', disabled.status === 200 && disabled.data.status === '停用', `${disabled.status}，${disabled.data?.status}`);
  const loginBlocked = await login('scenario_s08', 'S08@Test2026');
  check(s, '停用账号登录返回 403', loginBlocked.status === 403 && /账号已停用/.test(loginBlocked.message || ''), `${loginBlocked.status} ${loginBlocked.message}`);
  const enabled = await api('PATCH', `/api/users/${created.data.id}`, { token: admin, body: { status: '正常' } });
  check(s, '管理员启用用户成功', enabled.status === 200 && enabled.data.status === '正常', `${enabled.status}`);
  const loginAgain = await login('scenario_s08', 'S08@Test2026');
  check(s, '启用后账号可以再次登录', loginAgain.status === 200, `${loginAgain.status}`);
  const duplicate = await api('POST', '/api/users', { token: admin, body: { name: '重名场景', account: 'scenario_s08', password: 'S08@Test2027', role: '学生' } });
  check(s, '重复账号新增返回 409', duplicate.status === 409, `${duplicate.status} ${duplicate.message}`);
  const selfStop = await api('PATCH', '/api/users/5', { token: admin, body: { status: '停用' } });
  check(s, '管理员不能停用当前登录的自己（403）', selfStop.status === 403, `${selfStop.status} ${selfStop.message}`);
  s.data.userId = created.data.id;
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S09 越权与非法输入边界数据集
s = startScenario('S09', '越权与非法输入边界', { account: 'student01 / student02 / runner03', input: '错误手机号、空宿舍、不存在单号、跨用户读取' });
try {
  const beforeOrders = await api('GET', '/api/orders?scope=all', { token: await tokenFor('admin01') });
  const beforeCount = beforeOrders.data.length;
  const noAuth = await api('GET', '/api/orders?scope=my');
  check(s, '未登录访问订单接口返回 401', noAuth.status === 401, `${noAuth.status} ${noAuth.message}`);
  const badPhone = await api('POST', '/api/orders', { token: await tokenFor('student01'), body: { parcelId: 'PK202612230003', phone: '12345', dorm: '12栋305' } });
  check(s, '手机号格式错误返回 400', badPhone.status === 400, `${badPhone.status} ${badPhone.message}`);
  const noDorm = await api('POST', '/api/orders', { token: await tokenFor('student01'), body: { parcelId: 'PK202612230003', phone: phoneByAccount.student01, dorm: '   ' } });
  check(s, '宿舍地址为空返回 400', noDorm.status === 400, `${noDorm.status} ${noDorm.message}`);
  const missingParcel = await api('POST', '/api/orders', { token: await tokenFor('student01'), body: { waybill: 'NOTEXIST999', phone: phoneByAccount.student01, dorm: '12栋305' } });
  check(s, '不存在的快递单号返回 404', missingParcel.status === 404, `${missingParcel.status} ${missingParcel.message}`);
  const crossView = await api('GET', '/api/orders/DD202612230005', { token: await tokenFor('student02') });
  check(s, '学生读取他人订单返回 404（不泄露资源）', crossView.status === 404, `${crossView.status} ${crossView.message}`);
  const studentAccept = await api('POST', '/api/orders/DD202612230001/accept', { token: await tokenFor('student01'), body: {} });
  check(s, '学生调用代取员接单接口返回 403', studentAccept.status === 403, `${studentAccept.status} ${studentAccept.message}`);
  const runnerParcel = await api('POST', '/api/parcels', { token: await tokenFor('runner03'), body: { courier: '顺丰速运', waybill: 'SF20261224S09', station: '东校区菜鸟驿站', ptype: '小件' } });
  check(s, '代取员调用包裹登记接口返回 403', runnerParcel.status === 403, `${runnerParcel.status} ${runnerParcel.message}`);
  const selfStop = await api('PATCH', '/api/users/5', { token: await tokenFor('admin01'), body: { status: '停用' } });
  check(s, '管理员停用自己被拒绝（403）', selfStop.status === 403, `${selfStop.status} ${selfStop.message}`);
  const afterOrders = await api('GET', '/api/orders?scope=all', { token: await tokenFor('admin01') });
  check(s, '以上非法请求均未产生新订单', afterOrders.data.length === beforeCount, `before=${beforeCount}，after=${afterOrders.data.length}`);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
// S10 重复单号、客户端改价与通知已读
s = startScenario('S10', '重复单号、客户端改价与通知已读', { parcel: '顺丰速运 / 东校区菜鸟驿站 / 大件', student: 'student05（吴同学）' });
try {
  const parcel = await createParcel(s, 'S10', { ptype: '大件', courier: '顺丰速运' });
  const duplicateParcel = await api('POST', '/api/parcels', { token: await tokenFor('station02'), body: { courier: '顺丰速运', waybill: parcel.waybill, station: '东校区菜鸟驿站', ptype: '小件' } });
  check(s, '重复快递单号登记返回 409', duplicateParcel.status === 409, `${duplicateParcel.status} ${duplicateParcel.message}`);
  const beforeNotices = await api('GET', '/api/notices', { token: await tokenFor('student05') });
  const order = await createOrder(s, 'student05', parcel, { extra: { fee: 0.01 } });
  check(s, '客户端传入 fee=0.01 被忽略，服务端按大件返回 4.00', order.fee === 4.0, `fee=${order.fee}`);
  const afterCreateNotices = await api('GET', '/api/notices', { token: await tokenFor('student05') });
  const otherApply = await api('POST', '/api/orders', { token: await tokenFor('student01'), body: { parcelId: parcel.id, phone: phoneByAccount.student01, dorm: dormByAccount.student01 } });
  check(s, '同一包裹已有有效订单时再次申请返回 409', otherApply.status === 409, `${otherApply.status} ${otherApply.message}`);
  const duplicateApply = await api('POST', '/api/orders', { token: await tokenFor('student05'), body: { parcelId: parcel.id, phone: phoneByAccount.student05, dorm: dormByAccount.student05 } });
  check(s, '本人重复申请同一包裹也返回 409', duplicateApply.status === 409, `${duplicateApply.status} ${duplicateApply.message}`);
  const accepted = await api('POST', `/api/orders/${order.id}/accept`, { token: await tokenFor('runner03'), body: {} });
  check(s, '代取员接单成功并通知学生', accepted.status === 200 && accepted.data.status === '已派单', `${accepted.status}，${accepted.data?.status}`);
  const afterNotices = await api('GET', '/api/notices', { token: await tokenFor('student05') });
  check(s, '下单与接单各新增一条学生通知，接单后再增加 1 条未读', afterCreateNotices.data.unread === beforeNotices.data.unread + 1 && afterNotices.data.unread === afterCreateNotices.data.unread + 1, `${beforeNotices.data.unread} -> ${afterCreateNotices.data.unread} -> ${afterNotices.data.unread}`);
  const unreadNotice = afterNotices.data.items.find((n) => !n.isRead);
  const otherMark = await api('POST', `/api/notices/${unreadNotice.id}/read`, { token: await tokenFor('student01'), body: {} });
  check(s, '他人尝试标记该通知为已读返回 404', otherMark.status === 404, `${otherMark.status} ${otherMark.message}`);
  const marked = await api('POST', `/api/notices/${unreadNotice.id}/read`, { token: await tokenFor('student05'), body: {} });
  const afterOne = await api('GET', '/api/notices', { token: await tokenFor('student05') });
  check(s, '本人标记单条通知后未读数减 1', marked.status === 200 && afterOne.data.unread === afterNotices.data.unread - 1, `${afterNotices.data.unread} -> ${afterOne.data.unread}`);
  const readAll = await api('POST', '/api/notices/read-all', { token: await tokenFor('student05'), body: {} });
  const afterAll = await api('GET', '/api/notices', { token: await tokenFor('student05') });
  check(s, '全部标为已读后未读数为 0', readAll.status === 200 && afterAll.data.unread === 0, `${afterAll.data.unread}`);
  s.passed = true;
} catch (error) { s.error = error.message; }

// ---------------------------------------------------------------------------
const finishedAt = new Date().toISOString();
const totalChecks = allChecks.length;
const failedChecks = allChecks.filter((c) => !c.ok).length;
const passedDatasets = datasets.filter((d) => d.passed).length;
const summary = {
  startedAt,
  finishedAt,
  database: '隔离临时 SQLite 数据库（由 startIsolatedServer 创建，测试后销毁）',
  totalDatasets: datasets.length,
  passedDatasets,
  failedDatasets: datasets.length - passedDatasets,
  totalChecks,
  failedChecks,
  datasets: datasets.map((d) => ({
    id: d.id, title: d.title, dataset: d.dataset, passed: d.passed, error: d.error,
    checks: d.checks, data: d.data,
  })),
};
fs.mkdirSync(EVIDENCE, { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2), 'utf8');
const md = [
  '# 十组场景数据测试记录（补充）', '',
  `- 时间：${startedAt} 至 ${finishedAt}`,
  '- 环境：独立临时 SQLite 数据库 + 本机 Node 服务；不影响演示主库与桌面当前登录',
  `- 数据集：${passedDatasets}/${datasets.length} 通过；断言：${totalChecks - failedChecks}/${totalChecks} 通过`,
  '',
  '| 组号 | 场景 / 构造数据 | 断言数 | 结果 | 数据摘要 |',
  '|---|---|---:|---|---|',
  ...datasets.map((d) => {
    const datum = d.data.waybill ? `单号 ${d.data.waybill}${d.data.orderId ? `；订单 ${d.data.orderId}` : ''}` : JSON.stringify(d.dataset);
    return `| ${d.id} | ${d.title} | ${d.checks.length} | ${d.passed ? '通过' : '失败：' + d.error} | ${datum} |`;
  }),
  '',
  '## 逐组断言',
  '',
  ...datasets.flatMap((d) => [
    `### ${d.id} ${d.title}`, '',
    ...d.checks.map((c, i) => `${i + 1}. ${c.ok ? '✓' : '✗'} ${c.label}${c.actual ? ` —— ${c.actual}` : ''}`),
    d.data.waybill ? `- 数据摘要：\`${JSON.stringify(d.data)}\`` : '',
    '',
  ]),
  '## 说明', '',
  '- 本测试为补充性的黑盒场景验证，使用公开 REST 接口驱动；数据均为程序构造，账号为演示账号或 S08 临时账号。',
  '- 并发断言通过 Promise.all 并发请求、服务端条件更新、数据库唯一约束与直接计数共同验证。',
  '- 主会话的客户界面与演示数据未被本测试修改；原始 20 项 `node:test` 与 24 项 `browser-check` 仍保持有效。',
  '',
];
fs.writeFileSync(OUT_MD, md.join('\n'), 'utf8');

// Nice terminal summary.
console.log(`\n场景数据测试：${passedDatasets}/${datasets.length} 组通过，${totalChecks - failedChecks}/${totalChecks} 条断言通过`);
for (const d of datasets) {
  console.log(`${d.passed ? 'PASS' : 'FAIL'}  ${d.id}  ${d.title}  (${d.checks.length} 条断言)${d.error ? '  ' + d.error : ''}`);
  if (d.data.waybill) console.log(`      parcel=${d.data.parcelId}  waybill=${d.data.waybill}  order=${d.data.orderId || '-'}  verify=${d.data.verifyCode || '-'}  pickup=${d.data.pickupCode || '-'}`);
}
console.log(`\n证据：${path.relative(ROOT, OUT_JSON)} / ${path.relative(ROOT, OUT_MD)}`);

await server.stop();
db.close();
process.exit(failedChecks > 0 || passedDatasets !== datasets.length ? 1 : 0);
