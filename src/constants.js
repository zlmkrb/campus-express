export const ROLES = ['学生', '代取员', '站点员', '管理员'];

export const ORDER_STATUSES = [
  '待派单',
  '已派单',
  '待核验',
  '中转中',
  '待签收',
  '已完成',
  '已取消',
];

export const ACTIVE_ORDER_STATUSES = ['已派单', '待核验', '中转中', '待签收'];

export const PARCEL_STATUSES = ['待登记', '已登记', '已交接', '已签收'];

export const PARCEL_TYPES = ['小件', '中件', '大件', '易碎品'];

export const BILL_STATUSES = ['待结算', '已结算'];

export const NOTICE_TYPES = ['订单', '派单', '交接', '结算', '系统'];

export const STATIONS = ['东校区菜鸟驿站', '西校区快递中心'];

export const DORMS = [
  '1栋',
  '2栋',
  '3栋',
  '4栋',
  '5栋',
  '6栋',
  '7栋',
  '8栋',
  '9栋',
  '10栋',
  '11栋',
  '12栋',
  '13栋',
  '14栋',
  '15栋',
];

/**
 * 按件型固定计价，金额单位为元。
 * 平台抽成 = 订单费用 × 20%，恰好落在 0.6～0.8 元区间内。
 */
export const FEE_BY_PTYPE = Object.freeze({
  小件: 3.0,
  中件: 3.5,
  大件: 4.0,
  易碎品: 4.0,
});

export function feeForPtype(ptype) {
  if (!Object.hasOwn(FEE_BY_PTYPE, ptype)) {
    throw new Error(`未知包裹类型：${ptype}`);
  }
  return FEE_BY_PTYPE[ptype];
}

export function splitFee(fee) {
  const totalCents = Math.round(Number(fee) * 100);
  if (!Number.isFinite(totalCents) || totalCents < 0) {
    throw new Error('订单费用不合法');
  }
  const platformCents = Math.min(80, Math.max(60, Math.round(totalCents * 0.2)));
  return {
    fee: totalCents / 100,
    platformFee: platformCents / 100,
    runnerShare: (totalCents - platformCents) / 100,
  };
}
