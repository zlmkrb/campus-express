import { hashPassword } from './auth.js';
import { stationVerifyCode } from './codes.js';
import { transaction } from './db.js';
import { addNotice } from './notices.js';

const DEMO_PASSWORD = 'Cx@123456';

const USERS = [
  [1, '李同学', 'student01', '13800000201', '学生', '正常', '2026-09-01 09:00:00'],
  [2, '王代取', 'runner03', '13700000662', '代取员', '正常', '2026-09-05 10:00:00'],
  [3, '张代取', 'runner07', '13500000889', '代取员', '正常', '2026-09-08 10:00:00'],
  [4, '赵站长', 'station02', '13900000114', '站点员', '正常', '2026-08-20 08:30:00'],
  [5, '系统管理员', 'admin01', '13000000001', '管理员', '正常', '2026-08-10 08:00:00'],
  [6, '钱同学', 'student06', '13300000778', '学生', '停用', '2026-10-11 14:00:00'],
  [7, '陈同学', 'student02', '13600000202', '学生', '正常', '2026-09-02 09:00:00'],
  [8, '刘同学', 'student03', '13600000303', '学生', '正常', '2026-09-03 09:00:00'],
  [9, '周同学', 'student04', '13600000404', '学生', '正常', '2026-09-04 09:00:00'],
  [10, '吴同学', 'student05', '13600000505', '学生', '正常', '2026-09-05 09:00:00'],
];

const PARCELS = [
  ['PK202612230001', '顺丰速运', 'SF13800002001', '东校区菜鸟驿站', '小件', '已登记', '2026-12-23 08:20:00'],
  ['PK202612230002', '中通快递', 'ZT77500002002', '东校区菜鸟驿站', '中件', '已登记', '2026-12-23 08:32:00'],
  ['PK202612230003', '京东物流', 'JD99000002003', '西校区快递中心', '大件', '已登记', '2026-12-23 08:45:00'],
  ['PK202612230004', '圆通速递', 'YT33600002004', '东校区菜鸟驿站', '易碎品', '已登记', '2026-12-23 08:51:00'],
  ['PK202612230005', '韵达快递', 'YD55200002005', '西校区快递中心', '小件', '已登记', '2026-12-23 09:05:00'],
  ['PK202612230006', '顺丰速运', 'SF13800002006', '东校区菜鸟驿站', '小件', '已登记', '2026-12-23 09:18:00'],
  ['PK202612230007', '申通快递', 'ST77880002007', '西校区快递中心', '中件', '已登记', '2026-12-23 09:26:00'],
  ['PK202612230011', '顺丰速运', 'SF13800002011', '东校区菜鸟驿站', '小件', '已登记', '2026-12-23 09:10:00'],
  ['PK202612230012', '中通快递', 'ZT77500002012', '东校区菜鸟驿站', '中件', '已登记', '2026-12-23 09:35:00'],
  ['PK202612230013', '京东物流', 'JD99000002013', '西校区快递中心', '大件', '已交接', '2026-12-23 09:50:00'],
  ['PK202612230014', '圆通速递', 'YT33600002014', '东校区菜鸟驿站', '小件', '已交接', '2026-12-23 10:05:00'],
  ['PK202612230015', '韵达快递', 'YD55200002015', '东校区菜鸟驿站', '小件', '已交接', '2026-12-23 12:02:00'],
  ['PK202612220016', '圆通速递', 'YT20900002016', '东校区菜鸟驿站', '小件', '已签收', '2026-12-22 17:10:00'],
  ['PK202612220017', '顺丰速运', 'SF13800002017', '东校区菜鸟驿站', '中件', '已签收', '2026-12-22 15:50:00'],
  ['PK202612210018', '中通快递', 'ZT77500002018', '东校区菜鸟驿站', '小件', '已登记', '2026-12-21 09:40:00'],
  ['PK202612230019', '顺丰速运', 'SF13800002019', '东校区菜鸟驿站', '小件', '已登记', '2026-12-23 09:45:00'],
];

const ORDERS = [
  {
    id: 'DD202612230001', student: 7, phone: '13600000202', dorm: '8栋112', parcel: 'PK202612230011',
    runner: null, fee: 3.0, status: '待派单', pickup: null, remark: '', create: '2026-12-23 09:30:00', complete: null,
  },
  {
    id: 'DD202612230002', student: 8, phone: '13600000303', dorm: '15栋608', parcel: 'PK202612230012',
    runner: 2, fee: 3.5, status: '已派单', pickup: null, remark: '放宿舍门口即可', create: '2026-12-23 09:42:00', complete: null,
  },
  {
    id: 'DD202612230003', student: 9, phone: '13600000404', dorm: '6栋220', parcel: 'PK202612230013',
    runner: 2, fee: 4.0, status: '待核验', pickup: null, remark: '大件，请勿折叠', create: '2026-12-23 10:01:00', complete: null,
  },
  {
    id: 'DD202612230004', student: 10, phone: '13600000505', dorm: '7栋302', parcel: 'PK202612230014',
    runner: 2, fee: 3.0, status: '中转中', pickup: null, remark: '', create: '2026-12-23 10:20:00', complete: null,
  },
  {
    id: 'DD202612230005', student: 1, phone: '13800000201', dorm: '12栋305', parcel: 'PK202612230015',
    runner: 2, fee: 3.0, status: '待签收', pickup: '842169', remark: '', create: '2026-12-23 12:15:00', complete: null,
  },
  {
    id: 'DD202612230006', student: 9, phone: '13600000404', dorm: '6栋220', parcel: 'PK202612230019',
    runner: null, fee: 3.0, status: '待派单', pickup: null, remark: '', create: '2026-12-23 09:55:00', complete: null,
  },
  {
    id: 'DD202612220001', student: 1, phone: '13800000201', dorm: '12栋305', parcel: 'PK202612220016',
    runner: 2, fee: 3.0, status: '已完成', pickup: '316508', remark: '', create: '2026-12-22 17:22:00', complete: '2026-12-22 17:40:00',
  },
  {
    id: 'DD202612220002', student: 7, phone: '13600000202', dorm: '8栋112', parcel: 'PK202612220017',
    runner: 3, fee: 3.5, status: '已完成', pickup: '520318', remark: '', create: '2026-12-22 16:02:00', complete: '2026-12-22 16:25:00',
  },
  {
    id: 'DD202612210001', student: 1, phone: '13800000201', dorm: '12栋305', parcel: 'PK202612210018',
    runner: null, fee: 3.0, status: '已取消', pickup: null, remark: '', create: '2026-12-21 10:00:00', complete: null,
  },
];

const DISPATCHES = [
  ['DD202612230002', 2, '2026-12-23 09:42:00'],
  ['DD202612230003', 2, '2026-12-23 10:01:00'],
  ['DD202612230004', 2, '2026-12-23 10:20:00'],
  ['DD202612230005', 2, '2026-12-23 12:15:00'],
  ['DD202612220001', 2, '2026-12-22 17:22:00'],
  ['DD202612220002', 3, '2026-12-22 16:02:00'],
];

const HANDOVERS = [
  ['DD202612230003', '站点交接', 4, 2, '2026-12-23 10:25:00', '站点员确认交接，等待代取员核验领取'],
  ['DD202612230004', '站点交接', 4, 2, '2026-12-23 10:40:00', '站点员确认交接，等待代取员核验领取'],
  ['DD202612230005', '站点交接', 4, 2, '2026-12-23 12:35:00', '站点员确认交接，等待代取员核验领取'],
  ['DD202612230005', '配送交接', 2, 1, '2026-12-23 12:48:00', '包裹送达，系统生成取件码'],
  ['DD202612220001', '站点交接', 4, 2, '2026-12-22 17:30:00', '站点员确认交接'],
  ['DD202612220001', '配送交接', 2, 1, '2026-12-22 17:38:00', '包裹送达，系统生成取件码'],
  ['DD202612220002', '站点交接', 4, 3, '2026-12-22 16:12:00', '站点员确认交接'],
  ['DD202612220002', '配送交接', 3, 7, '2026-12-22 16:20:00', '包裹送达，系统生成取件码'],
];

const BILLS = [
  ['JS202612220001', 'DD202612220001', 3.0, 2.4, 0.6, '已结算', '2026-12-22 17:40:00', '2026-12-22 18:00:00'],
  ['JS202612220002', 'DD202612220002', 3.5, 2.8, 0.7, '待结算', '2026-12-22 16:25:00', null],
];

export function clearDemoData(db) {
  db.exec('DELETE FROM notice');
  db.exec('DELETE FROM bill');
  db.exec('DELETE FROM handover');
  db.exec('DELETE FROM dispatch');
  db.exec('DELETE FROM orders');
  db.exec('DELETE FROM parcel');
  db.exec('DELETE FROM user');
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('user','dispatch','handover','notice')");
}

export function seedDemoData(db, secret, options = {}) {
  const reset = options.reset === true;
  return transaction(db, () => {
    if (reset) clearDemoData(db);
    const existing = db.prepare('SELECT COUNT(*) AS c FROM user').get().c;
    if (Number(existing) > 0) throw new Error('数据库中已有用户，拒绝覆盖；如需重置请使用 reset 选项');

    const insertUser = db.prepare(
      `INSERT INTO user (user_id, name, account, password, role, phone, status, create_time)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const [id, name, account, phone, role, status, time] of USERS) {
      insertUser.run(id, name, account, hashPassword(DEMO_PASSWORD), role, phone, status, time);
    }

    const insertParcel = db.prepare(
      `INSERT INTO parcel (parcel_id, courier, waybill, station, ptype, status, arrive_time)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const parcel of PARCELS) insertParcel.run(...parcel);

    const insertOrder = db.prepare(
      `INSERT INTO orders
        (order_id, student_id, phone, dorm, parcel_id, station, runner_id, fee, status,
         pickup_code, remark, create_time, complete_time)
       VALUES (?, ?, ?, ?, ?, (SELECT station FROM parcel WHERE parcel_id = ?), ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const order of ORDERS) {
      insertOrder.run(
        order.id,
        order.student,
        order.phone,
        order.dorm,
        order.parcel,
        order.parcel,
        order.runner,
        order.fee,
        order.status,
        order.pickup,
        order.remark || null,
        order.create,
        order.complete,
      );
    }

    const insertDispatch = db.prepare(
      'INSERT INTO dispatch (order_id, runner_id, dispatch_time, status) VALUES (?, ?, ?, ?)',
    );
    for (const dispatch of DISPATCHES) insertDispatch.run(...dispatch, '已派单');

    const insertHandover = db.prepare(
      `INSERT INTO handover (order_id, htype, from_user, to_user, handover_time, remark)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const handover of HANDOVERS) insertHandover.run(...handover);

    const insertBill = db.prepare(
      `INSERT INTO bill
        (bill_id, order_id, fee, runner_share, platform_fee, status, create_time, settle_time)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const bill of BILLS) insertBill.run(...bill);

    const verifyCodeC = stationVerifyCode('DD202612230003', secret);
    const verifyCodeD = stationVerifyCode('DD202612230004', secret);
    const verifyCodeE = stationVerifyCode('DD202612230005', secret);

    const studentDeliveredNotice = addNotice(db, 1, '订单', '您的代取订单 DD202612230005 已送达（12栋305），取件码 842169', '2026-12-23 12:48:00');
    addNotice(db, 1, '交接', '订单 DD202612230005 已完成站点交接，等待代取员配送', '2026-12-23 12:35:00');
    addNotice(db, 1, '结算', '订单 DD202612220001 已签收，费用 ¥3.00，账单已生成', '2026-12-22 17:40:00');
    addNotice(db, 1, '订单', '订单 DD202612210001 已取消', '2026-12-21 10:00:00');
    addNotice(db, 1, '系统', '温馨提示：取件码仅在本人签收时使用，请勿转发给他人', '2026-12-23 12:50:00');

    const runnerVerifyNotice = addNotice(db, 2, '交接', `订单 DD202612230003 已完成站点交接，核验码 ${verifyCodeC}，请在“包裹领取核验”确认领取`, '2026-12-23 10:25:00');
    const runnerVerifyNoticeD = addNotice(db, 2, '交接', `订单 DD202612230004 已完成站点交接，核验码 ${verifyCodeD}，请在“包裹领取核验”确认领取`, '2026-12-23 10:40:00');
    addNotice(db, 2, '交接', `订单 DD202612230005 已完成站点交接，核验码 ${verifyCodeE}，请在“包裹领取核验”确认领取`, '2026-12-23 12:35:00');
    addNotice(db, 2, '派单', '接单成功：请前往东校区菜鸟驿站完成站点交接', '2026-12-23 12:15:00');
    addNotice(db, 2, '结算', '结算已完成：订单 DD202612220001 的佣金 ¥2.40 已入账', '2026-12-22 18:00:00');
    addNotice(db, 2, '交接', '订单 DD202612230005 已完成配送交接，已生成取件码并通知学生', '2026-12-23 12:48:00');

    addNotice(db, 3, '结算', '订单 DD202612220002 已签收，佣金 ¥2.80 已生成，等待平台结算', '2026-12-22 16:25:00');
    addNotice(db, 4, '系统', '站点交接确认后，请将 6 位核验码当面告知代取员', '2026-12-23 08:10:00');
    addNotice(db, 5, '系统', '演示数据已初始化：请先浏览“订单总览”与“费用结算记录”', '2026-12-23 08:00:00');

    // 历史消息置为已读，只保留演示入口所需的未读提醒。
    db.exec('UPDATE notice SET is_read = 1');
    db.prepare('UPDATE notice SET is_read = 0 WHERE notice_id IN (?, ?, ?)').run(
      studentDeliveredNotice,
      runnerVerifyNotice,
      runnerVerifyNoticeD,
    );

    return {
      users: USERS.length,
      parcels: PARCELS.length,
      orders: ORDERS.length,
      password: DEMO_PASSWORD,
    };
  });
}

export function resetDemoData(db, secret) {
  return seedDemoData(db, secret, { reset: true });
}

export { DEMO_PASSWORD };
