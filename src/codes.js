import { createHmac, randomInt } from 'node:crypto';
import { nowLocal } from './util.js';

/** 站点交接核验码不落库，由服务端密钥和订单号确定性派生，可重复向站点展示。 */
export function stationVerifyCode(orderId, secret) {
  const digest = createHmac('sha256', secret).update(`station-handover:${orderId}`).digest();
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}

export function createPickupCode(db, rand = randomInt) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const code = String(rand(0, 1_000_000)).padStart(6, '0');
    const exists = db
      .prepare("SELECT 1 AS hit FROM orders WHERE pickup_code = ? AND status = '待签收' LIMIT 1")
      .get(code);
    if (!exists) return code;
  }
  throw new Error('取件码生成失败，请重试');
}

export function nextDeliveryTimeText() {
  return nowLocal();
}
