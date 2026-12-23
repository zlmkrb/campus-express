import test from 'node:test';
import assert from 'node:assert/strict';
import { splitFee, FEE_BY_PTYPE } from '../src/constants.js';
import { hashPassword, issueToken, verifyPassword, verifyToken } from '../src/auth.js';
import { stationVerifyCode } from '../src/codes.js';

test('按件型固定费率与平台抽成计算正确', () => {
  assert.deepEqual(FEE_BY_PTYPE, { 小件: 3, 中件: 3.5, 大件: 4, 易碎品: 4 });
  assert.deepEqual(splitFee(3), { fee: 3, platformFee: 0.6, runnerShare: 2.4 });
  assert.deepEqual(splitFee(3.5), { fee: 3.5, platformFee: 0.7, runnerShare: 2.8 });
  assert.deepEqual(splitFee(4), { fee: 4, platformFee: 0.8, runnerShare: 3.2 });
});

test('密码加盐哈希可验证且不保存明文', () => {
  const first = hashPassword('Cx@123456');
  const second = hashPassword('Cx@123456');
  assert.notEqual(first, second);
  assert.equal(first.includes('Cx@123456'), false);
  assert.equal(verifyPassword('Cx@123456', first), true);
  assert.equal(verifyPassword('Cx@123457', first), false);
  assert.equal(verifyPassword('Cx@123456', second), true);
});

test('会话令牌签名校验、篡改和过期校验有效', () => {
  const now = 1_800_000_000_000;
  const token = issueToken(7, 'unit-secret', now);
  assert.equal(verifyToken(token, 'unit-secret', now + 1000).uid, 7);
  assert.throws(() => verifyToken(`${token}x`, 'unit-secret', now), /登录已失效/);
  assert.throws(() => verifyToken(token, 'other-secret', now), /登录已失效/);
  assert.throws(() => verifyToken(token, 'unit-secret', now + 8 * 86400 * 1000), /登录已失效/);
});

test('站点核验码由订单号与密钥确定性派生，且为 6 位数字', () => {
  const a = stationVerifyCode('DD202612230001', 'secret-a');
  const b = stationVerifyCode('DD202612230001', 'secret-a');
  const c = stationVerifyCode('DD202612230002', 'secret-a');
  assert.match(a, /^\d{6}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, stationVerifyCode('DD202612230001', 'secret-b'));
});
