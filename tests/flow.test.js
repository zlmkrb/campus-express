import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededApp } from './helpers.js';

let ctx;
let student;
let runner;
let station;
let admin;

before(async () => {
  ctx = await startSeededApp();
  [student, runner, station, admin] = await Promise.all([
    ctx.login('student01'),
    ctx.login('runner03'),
    ctx.login('station02'),
    ctx.login('admin01'),
  ]);
});

after(async () => {
  await ctx.close();
});

test('主链路：下单→接单→站点交接→核验→配送→取件码签收→结算', async () => {
  // 1. 学生下单
  const created = await ctx.api('POST', '/api/orders', {
    token: student,
    body: {
      parcelId: 'PK202612230001',
      phone: '13800000201',
      dorm: '12栋305',
      remark: '主链路自动化测试',
    },
  });
  assert.equal(created.status, 201);
  const orderId = created.body.data.id;
  assert.equal(created.body.data.status, '待派单');
  assert.equal(created.body.data.fee, 3);
  assert.equal(created.body.data.pickupCode, null);

  // 2. 重复申请同一包裹被拒绝
  const duplicate = await ctx.api('POST', '/api/orders', {
    token: student,
    body: { parcelId: 'PK202612230001', phone: '13800000201', dorm: '12栋305' },
  });
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.body.error.message, /已有进行中的代取申请/);

  // 3. 接单大厅可见，接单后进入已派单
  const hall = await ctx.api('GET', '/api/orders?scope=hall', { token: runner });
  assert.equal(hall.status, 200);
  assert.ok(hall.body.data.some((order) => order.id === orderId));

  const accepted = await ctx.api('POST', `/api/orders/${orderId}/accept`, {
    token: runner,
    body: {},
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, '已派单');
  assert.equal(accepted.body.data.runnerId, 2);

  const acceptAgain = await ctx.api('POST', `/api/orders/${orderId}/accept`, {
    token: runner,
    body: {},
  });
  assert.equal(acceptAgain.status, 409);

  // 4. 站点确认交接后进入待核验并返回 6 位核验码
  const confirmed = await ctx.api('POST', `/api/orders/${orderId}/station-confirm`, {
    token: station,
    body: {},
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.status, '待核验');
  assert.match(confirmed.body.data.verifyCode, /^\d{6}$/);
  const verifyCode = confirmed.body.data.verifyCode;
  assert.equal(confirmed.body.data.handovers.at(-1).type, '站点交接');
  assert.equal(confirmed.body.data.parcelStatus, '已交接');

  // 5. 核验错误被拒绝，正确后进入中转中
  const wrongWaybill = await ctx.api('POST', `/api/orders/${orderId}/verify`, {
    token: runner,
    body: { waybill: 'SF00000000000', verifyCode },
  });
  assert.equal(wrongWaybill.status, 400);
  assert.match(wrongWaybill.body.error.message, /单号与订单不一致/);

  const wrongCode = await ctx.api('POST', `/api/orders/${orderId}/verify`, {
    token: runner,
    body: { waybill: 'SF13800002001', verifyCode: verifyCode === '000000' ? '000001' : '000000' },
  });
  assert.equal(wrongCode.status, 400);
  assert.match(wrongCode.body.error.message, /核验码错误/);

  const verified = await ctx.api('POST', `/api/orders/${orderId}/verify`, {
    token: runner,
    body: { waybill: 'SF13800002001', verifyCode },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.data.status, '中转中');

  // 6. 确认送达，生成取件码
  const delivered = await ctx.api('POST', `/api/orders/${orderId}/deliver`, {
    token: runner,
    body: {},
  });
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.data.status, '待签收');
  assert.equal(delivered.body.data.handovers.at(-1).type, '配送交接');
  assert.equal(delivered.body.data.pickupCode, null);

  const studentDetail = await ctx.api('GET', `/api/orders/${orderId}`, { token: student });
  assert.equal(studentDetail.status, 200);
  assert.match(studentDetail.body.data.pickupCode, /^\d{6}$/);
  const pickupCode = studentDetail.body.data.pickupCode;

  const wrongPickup = await ctx.api('POST', `/api/orders/${orderId}/sign`, {
    token: student,
    body: { pickupCode: pickupCode === '000000' ? '000001' : '000000' },
  });
  assert.equal(wrongPickup.status, 400);
  assert.match(wrongPickup.body.error.message, /取件码错误/);

  // 7. 取件码签收后订单完成、包裹签收、自动生成待结算账单
  const signed = await ctx.api('POST', `/api/orders/${orderId}/sign`, {
    token: student,
    body: { pickupCode },
  });
  assert.equal(signed.status, 200);
  assert.equal(signed.body.data.status, '已完成');
  assert.equal(signed.body.data.parcelStatus, '已签收');
  assert.ok(signed.body.data.completeTime);
  assert.equal(signed.body.data.bill.status, '待结算');
  assert.equal(signed.body.data.bill.fee, 3);
  assert.equal(signed.body.data.bill.runnerShare, 2.4);
  assert.equal(signed.body.data.bill.platformFee, 0.6);
  const billId = signed.body.data.bill.id;

  const signAgain = await ctx.api('POST', `/api/orders/${orderId}/sign`, {
    token: student,
    body: { pickupCode },
  });
  assert.equal(signAgain.status, 409);

  // 8. 管理员确认结算，重复结算被拒绝
  const settled = await ctx.api('POST', `/api/bills/${billId}/settle`, {
    token: admin,
    body: {},
  });
  assert.equal(settled.status, 200);
  assert.equal(settled.body.data.status, '已结算');
  assert.ok(settled.body.data.settleTime);

  const settleAgain = await ctx.api('POST', `/api/bills/${billId}/settle`, {
    token: admin,
    body: {},
  });
  assert.equal(settleAgain.status, 409);

  const mine = await ctx.api('GET', '/api/auth/me', { token: runner });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.user.role, '代取员');

  const bills = await ctx.api('GET', '/api/bills?scope=mine', { token: runner });
  assert.equal(bills.status, 200);
  const newBill = bills.body.data.find((bill) => bill.id === billId);
  assert.equal(newBill.status, '已结算');
  assert.equal(newBill.runnerShare, 2.4);

  // 9. 费用汇总与通知
  const dashboard = await ctx.api('GET', '/api/dashboard', { token: student });
  assert.equal(dashboard.status, 200);
  const spent = dashboard.body.data.cards.find((card) => card.key === 'spent').value;
  assert.equal(spent, 6);

  const notices = await ctx.api('GET', '/api/notices', { token: student });
  assert.equal(notices.status, 200);
  assert.ok(notices.body.data.items.some((item) => item.title.includes(orderId) && item.title.includes('已签收')));
  assert.ok(notices.body.data.items.some((item) => item.title.includes(orderId) && item.title.includes(`取件码 ${pickupCode}`)));
});

test('学生取消待派单订单后包裹重新可申请', async () => {
  const created = await ctx.api('POST', '/api/orders', {
    token: student,
    body: { parcelId: 'PK202612230002', phone: '13800000201', dorm: '12栋305' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.fee, 3.5);
  const orderId = created.body.data.id;

  const outsiderToken = await ctx.login('student02');
  const forbidden = await ctx.api('POST', `/api/orders/${orderId}/cancel`, {
    token: outsiderToken,
    body: {},
  });
  assert.equal(forbidden.status, 403);

  const canceled = await ctx.api('POST', `/api/orders/${orderId}/cancel`, {
    token: student,
    body: {},
  });
  assert.equal(canceled.status, 200);
  assert.equal(canceled.body.data.status, '已取消');

  const available = await ctx.api('GET', '/api/parcels/available', { token: student });
  assert.equal(available.status, 200);
  assert.ok(available.body.data.some((parcel) => parcel.id === 'PK202612230002'));

  const cancelAgain = await ctx.api('POST', `/api/orders/${orderId}/cancel`, {
    token: student,
    body: {},
  });
  assert.equal(cancelAgain.status, 409);
});

test('四个角色的工作台按角色返回不同统计口径', async () => {
  for (const token of [student, runner, station, admin]) {
    const result = await ctx.api('GET', '/api/dashboard', { token });
    assert.equal(result.status, 200);
    assert.equal(result.body.data.cards.length, 4);
    assert.equal(result.body.data.role.length > 0, true);
  }
});
