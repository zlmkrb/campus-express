import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededApp } from './helpers.js';

let ctx;
let student;
let student02;
let runner;
let station;
let admin;

before(async () => {
  ctx = await startSeededApp();
  [student, student02, runner, station, admin] = await Promise.all([
    ctx.login('student01'),
    ctx.login('student02'),
    ctx.login('runner03'),
    ctx.login('station02'),
    ctx.login('admin01'),
  ]);
});

after(async () => {
  await ctx.close();
});

test('未登录、错误令牌、停用账号和错误密码均被拒绝', async () => {
  const noToken = await ctx.api('GET', '/api/orders?scope=my');
  assert.equal(noToken.status, 401);
  const badToken = await ctx.api('GET', '/api/auth/me', { token: 'not-a-token' });
  assert.equal(badToken.status, 401);

  const wrongPassword = await ctx.api('POST', '/api/auth/login', {
    body: { account: 'student01', password: 'wrong-password' },
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.body.error.message, '账号或密码错误');

  const disabled = await ctx.api('POST', '/api/auth/login', {
    body: { account: 'student06', password: 'Cx@123456' },
  });
  assert.equal(disabled.status, 403);
  assert.match(disabled.body.error.message, /账号已停用/);
});

test('角色越权访问被 403/404 拦截', async () => {
  assert.equal((await ctx.api('GET', '/api/users', { token: student })).status, 403);
  assert.equal((await ctx.api('GET', '/api/orders?scope=all', { token: student })).status, 403);
  assert.equal((await ctx.api('POST', '/api/parcels', {
    token: student,
    body: { courier: '顺丰速运', waybill: 'SF00000009999', station: '东校区菜鸟驿站', ptype: '小件' },
  })).status, 403);
  assert.equal((await ctx.api('GET', '/api/orders?scope=all', { token: runner })).status, 403);
  assert.equal((await ctx.api('GET', '/api/orders?scope=my', { token: runner })).status, 403);
  assert.equal((await ctx.api('GET', '/api/orders?scope=all', { token: station })).status, 403);
  assert.equal((await ctx.api('GET', '/api/orders/DD202612230002', { token: student })).status, 404);
  assert.equal((await ctx.api('GET', '/api/orders/DD202612230003', { token: await ctx.login('runner07') })).status, 404);
  assert.equal((await ctx.api('POST', '/api/orders/DD202612230003/accept', { token: student, body: {} })).status, 403);
  assert.equal((await ctx.api('POST', '/api/orders/DD202612230002/cancel', { token: runner, body: {} })).status, 403);
  assert.equal((await ctx.api('POST', '/api/orders/DD202612230004/station-confirm', { token: admin, body: {} })).status, 403);
});

test('订单状态机拒绝跳步和重复操作', async () => {
  const wrongWaybill = await ctx.api('POST', '/api/orders/DD202612230003/verify', {
    token: runner,
    body: { waybill: 'wrong', verifyCode: '000000' },
  });
  assert.equal(wrongWaybill.status, 400);

  const deliverEarly = await ctx.api('POST', '/api/orders/DD202612230003/deliver', {
    token: runner,
    body: {},
  });
  assert.equal(deliverEarly.status, 409);

  const confirmTwice = await ctx.api('POST', '/api/orders/DD202612230003/station-confirm', {
    token: station,
    body: {},
  });
  assert.equal(confirmTwice.status, 409);

  const signCompleted = await ctx.api('POST', '/api/orders/DD202612220001/sign', {
    token: student,
    body: { pickupCode: '316508' },
  });
  assert.equal(signCompleted.status, 409);

  const cancelAccepted = await ctx.api('POST', '/api/orders/DD202612230005/cancel', {
    token: student,
    body: {},
  });
  assert.equal(cancelAccepted.status, 409);

  const wrongPickup = await ctx.api('POST', '/api/orders/DD202612230005/sign', {
    token: student,
    body: { pickupCode: '111111' },
  });
  assert.equal(wrongPickup.status, 400);
  assert.match(wrongPickup.body.error.message, /取件码错误/);
});

test('订单列表按角色和条件过滤，通知归属校验正确', async () => {
  const my = await ctx.api('GET', '/api/orders?scope=my', { token: student });
  assert.equal(my.status, 200);
  assert.ok(my.body.data.every((order) => order.studentId === 1));
  assert.ok(my.body.data.some((order) => order.id === 'DD202612230005'));
  const active = await ctx.api('GET', '/api/orders?scope=my&status=进行中', { token: student });
  assert.equal(active.status, 200);
  assert.ok(active.body.data.length > 0);
  assert.ok(active.body.data.every((order) => ['已派单', '待核验', '中转中', '待签收'].includes(order.status)));
  const history = await ctx.api('GET', '/api/orders?scope=my&status=历史订单', { token: student });
  assert.equal(history.status, 200);
  assert.ok(history.body.data.length > 0);
  assert.ok(history.body.data.every((order) => ['已完成', '已取消'].includes(order.status)));

  const hall = await ctx.api('GET', '/api/orders?scope=hall', { token: runner });
  assert.equal(hall.status, 200);
  assert.ok(hall.body.data.every((order) => order.status === '待派单'));

  const all = await ctx.api('GET', '/api/orders?scope=all', { token: admin });
  assert.equal(all.status, 200);
  assert.ok(all.body.data.length >= 9);
  const filtered = await ctx.api('GET', '/api/orders?scope=all&status=已完成', { token: admin });
  assert.ok(filtered.body.data.every((order) => order.status === '已完成'));
  const keyword = await ctx.api('GET', '/api/orders?scope=all&keyword=DD202612230001', { token: admin });
  assert.equal(keyword.body.data.length, 1);

  const noticeList = await ctx.api('GET', '/api/notices', { token: student });
  const noticeId = noticeList.body.data.items[0].id;
  const otherUserMark = await ctx.api('POST', `/api/notices/${noticeId}/read`, {
    token: await ctx.login('student02'),
    body: {},
  });
  assert.equal(otherUserMark.status, 404);
});

test('消息通知未读统计、单条已读与全部已读回写正确', async () => {
  const before = await ctx.api('GET', '/api/notices', { token: student });
  assert.equal(before.status, 200);
  const unreadBefore = before.body.data.unread;
  assert.ok(unreadBefore >= 1);
  const firstUnread = before.body.data.items.find((item) => !item.isRead);
  assert.ok(firstUnread);

  const marked = await ctx.api('POST', `/api/notices/${firstUnread.id}/read`, {
    token: student,
    body: {},
  });
  assert.equal(marked.status, 200);
  const afterOne = await ctx.api('GET', '/api/notices', { token: student });
  assert.equal(afterOne.body.data.unread, unreadBefore - 1);
  assert.equal(afterOne.body.data.items.find((item) => item.id === firstUnread.id).isRead, true);

  const allRead = await ctx.api('POST', '/api/notices/read-all', { token: student, body: {} });
  assert.equal(allRead.status, 200);
  const afterAll = await ctx.api('GET', '/api/notices', { token: student });
  assert.equal(afterAll.body.data.unread, 0);
  assert.ok(afterAll.body.data.items.every((item) => item.isRead));
});

test('注册校验、登录、并防止禁用或篡改管理员自身', async () => {
  assert.equal((await ctx.api('POST', '/api/auth/register', {
    body: { name: '测试', account: 'bad role', password: 'Abcdef12', role: '超级管理员' },
  })).status, 400);
  assert.equal((await ctx.api('POST', '/api/auth/register', {
    body: { name: '测试', account: 'newstudent', password: '123', role: '学生' },
  })).status, 400);
  assert.equal((await ctx.api('POST', '/api/auth/register', {
    body: { name: '测试', account: 'student01', password: 'Abcdef12', role: '学生' },
  })).status, 409);

  const registered = await ctx.api('POST', '/api/auth/register', {
    body: { name: '新同学', account: 'newstudent', password: 'Abcdef12', role: '学生', phone: '13612345678' },
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.data.user.role, '学生');
  assert.equal(registered.body.data.user.status, '正常');
  const newToken = registered.body.data.token;
  assert.equal((await ctx.api('GET', '/api/auth/me', { token: newToken })).status, 200);
  assert.equal((await ctx.api('POST', '/api/auth/login', {
    body: { account: 'newstudent', password: 'Abcdef12' },
  })).status, 200);
  const renamed = await ctx.api('PATCH', '/api/auth/nickname', {
    token: newToken,
    body: { nickname: '  夜跑小鹿  ' },
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.data.user.name, '夜跑小鹿');
  assert.equal((await ctx.api('GET', '/api/auth/me', { token: newToken })).body.data.user.name, '夜跑小鹿');
  const loginRenamed = await ctx.api('POST', '/api/auth/login', {
    body: { account: 'newstudent', password: 'Abcdef12' },
  });
  assert.equal(loginRenamed.body.data.user.name, '夜跑小鹿');
  assert.equal((await ctx.api('PATCH', '/api/auth/nickname', {
    token: newToken,
    body: { nickname: '   ' },
  })).status, 400);
  assert.equal((await ctx.api('PATCH', '/api/auth/nickname', {
    token: newToken,
    body: { nickname: '长'.repeat(31) },
  })).status, 400);
  assert.equal((await ctx.api('GET', '/api/auth/me', { token: newToken })).body.data.user.name, '夜跑小鹿');

  const selfStop = await ctx.api('PATCH', '/api/users/5', { token: admin, body: { status: '停用' } });
  assert.equal(selfStop.status, 403);
  const selfDemote = await ctx.api('PATCH', '/api/users/5', { token: admin, body: { role: '学生' } });
  assert.equal(selfDemote.status, 403);

  const users = await ctx.api('GET', '/api/users?role=学生&keyword=李同学', { token: admin });
  assert.equal(users.status, 200);
  assert.ok(users.body.data.length >= 1);
  assert.equal(Object.hasOwn(users.body.data[0], 'password'), false);
});

test('管理员新增用户、停用后不可登录，并可重新启用', async () => {
  const created = await ctx.api('POST', '/api/users', {
    token: admin,
    body: { name: '临时代取员', account: 'temp_runner', password: 'Temp@1234', role: '代取员', phone: '13512340000' },
  });
  assert.equal(created.status, 201);
  const id = created.body.data.id;
  assert.equal((await ctx.api('POST', '/api/auth/login', {
    body: { account: 'temp_runner', password: 'Temp@1234' },
  })).status, 200);

  const stopped = await ctx.api('PATCH', `/api/users/${id}`, { token: admin, body: { status: '停用' } });
  assert.equal(stopped.status, 200);
  assert.equal(stopped.body.data.status, '停用');
  const loginStopped = await ctx.api('POST', '/api/auth/login', {
    body: { account: 'temp_runner', password: 'Temp@1234' },
  });
  assert.equal(loginStopped.status, 403);

  const enabled = await ctx.api('PATCH', `/api/users/${id}`, { token: admin, body: { status: '正常' } });
  assert.equal(enabled.status, 200);
  assert.equal((await ctx.api('POST', '/api/auth/login', {
    body: { account: 'temp_runner', password: 'Temp@1234' },
  })).status, 200);
});

test('站点员登记包裹：成功、重复拦截、查询与申请', async () => {
  const before = await ctx.api('GET', '/api/parcels/available', { token: student });
  const beforeIds = new Set(before.body.data.map((parcel) => parcel.id));

  const badStation = await ctx.api('POST', '/api/parcels', {
    token: station,
    body: { courier: '顺丰速运', waybill: 'SF00000007777', station: '不存在的站点', ptype: '小件' },
  });
  assert.equal(badStation.status, 400);

  const created = await ctx.api('POST', '/api/parcels', {
    token: station,
    body: { courier: '顺丰速运', waybill: 'SF00000007777', station: '东校区菜鸟驿站', ptype: '中件' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, '已登记');
  const parcelId = created.body.data.id;
  assert.equal(beforeIds.has(parcelId), false);

  const duplicate = await ctx.api('POST', '/api/parcels', {
    token: station,
    body: { courier: '顺丰速运', waybill: 'SF00000007777', station: '东校区菜鸟驿站', ptype: '中件' },
  });
  assert.equal(duplicate.status, 409);

  const after = await ctx.api('GET', '/api/parcels/available', { token: student });
  assert.ok(after.body.data.some((parcel) => parcel.id === parcelId));

  const ledger = await ctx.api('GET', '/api/parcels?keyword=SF00000007777', { token: station });
  assert.equal(ledger.status, 200);
  assert.equal(ledger.body.data.length, 1);
  assert.equal(ledger.body.data[0].ptype, '中件');

  const createdOrder = await ctx.api('POST', '/api/orders', {
    token: student,
    body: { parcelId, phone: '13800000201', dorm: '12栋305' },
  });
  assert.equal(createdOrder.status, 201);
  assert.equal(createdOrder.body.data.fee, 3.5);

  const adminCreate = await ctx.api('POST', '/api/parcels', {
    token: admin,
    body: { courier: '顺丰速运', waybill: 'SF00000008888', station: '东校区菜鸟驿站', ptype: '小件' },
  });
  assert.equal(adminCreate.status, 403);
});

test('费用由服务端按件型确定，客户端传入的 fee 不生效', async () => {
  const created = await ctx.api('POST', '/api/orders', {
    token: student,
    body: { parcelId: 'PK202612230003', phone: '13800000201', dorm: '12栋305', fee: 0.01 },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.fee, 4);
});
