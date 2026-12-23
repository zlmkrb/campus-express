import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededApp } from './helpers.js';

let ctx;
let runner03;
let runner07;
let student;
let admin;

before(async () => {
  ctx = await startSeededApp();
  [runner03, runner07, student, admin] = await Promise.all([
    ctx.login('runner03'),
    ctx.login('runner07'),
    ctx.login('student01'),
    ctx.login('admin01'),
  ]);
});

after(async () => {
  await ctx.close();
});

test('两名代取员并发抢同一订单，仅一人成功且只生成一条派单记录', async () => {
  const orderId = 'DD202612230001';
  const [a, b] = await Promise.all([
    ctx.api('POST', `/api/orders/${orderId}/accept`, { token: runner03, body: {} }),
    ctx.api('POST', `/api/orders/${orderId}/accept`, { token: runner07, body: {} }),
  ]);
  const statuses = [a.status, b.status].sort((x, y) => x - y);
  assert.deepEqual(statuses, [200, 409]);

  const order = ctx.db.prepare('SELECT runner_id, status FROM orders WHERE order_id = ?').get(orderId);
  assert.equal(order.status, '已派单');
  assert.ok([2, 3].includes(order.runner_id));
  const dispatchCount = ctx.db.prepare('SELECT COUNT(*) AS c FROM dispatch WHERE order_id = ?').get(orderId).c;
  assert.equal(Number(dispatchCount), 1);
});

test('同一取件码并发签收，仅一次成功且账单不重复', async () => {
  const orderId = 'DD202612230005';
  const body = { pickupCode: '842169' };
  const [a, b] = await Promise.all([
    ctx.api('POST', `/api/orders/${orderId}/sign`, { token: student, body }),
    ctx.api('POST', `/api/orders/${orderId}/sign`, { token: student, body }),
  ]);
  assert.deepEqual([a.status, b.status].sort((x, y) => x - y), [200, 409]);
  assert.equal(ctx.db.prepare('SELECT status FROM orders WHERE order_id = ?').get(orderId).status, '已完成');
  assert.equal(Number(ctx.db.prepare('SELECT COUNT(*) AS c FROM bill WHERE order_id = ?').get(orderId).c), 1);
});

test('同一包裹并发下单仅生成一个有效申请', async () => {
  const body = { parcelId: 'PK202612230003', phone: '13800000201', dorm: '12栋305' };
  const [a, b] = await Promise.all([
    ctx.api('POST', '/api/orders', { token: student, body }),
    ctx.api('POST', '/api/orders', { token: student, body }),
  ]);
  assert.deepEqual([a.status, b.status].sort((x, y) => x - y), [201, 409]);
  const count = ctx.db
    .prepare("SELECT COUNT(*) AS c FROM orders WHERE parcel_id = 'PK202612230003' AND status <> '已取消'")
    .get().c;
  assert.equal(Number(count), 1);
});

test('管理员重复生成账单不会重复补账', async () => {
  const res = await ctx.api('POST', '/api/bills/generate', { token: admin, body: {} });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.created, 0);
  const before = ctx.db.prepare('SELECT COUNT(*) AS c FROM bill').get().c;
  await ctx.api('POST', '/api/bills/generate', { token: admin, body: {} });
  const after = ctx.db.prepare('SELECT COUNT(*) AS c FROM bill').get().c;
  assert.equal(Number(before), Number(after));
});
