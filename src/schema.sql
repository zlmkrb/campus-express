PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user (
  user_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  account      TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password     TEXT NOT NULL,
  role         TEXT NOT NULL DEFAULT '学生'
               CHECK (role IN ('学生', '代取员', '站点员', '管理员')),
  phone        TEXT,
  status       TEXT NOT NULL DEFAULT '正常'
               CHECK (status IN ('正常', '停用')),
  create_time  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS parcel (
  parcel_id    TEXT PRIMARY KEY,
  courier      TEXT NOT NULL,
  waybill      TEXT NOT NULL UNIQUE,
  station      TEXT NOT NULL,
  ptype        TEXT NOT NULL DEFAULT '小件'
               CHECK (ptype IN ('小件', '中件', '大件', '易碎品')),
  status       TEXT NOT NULL DEFAULT '待登记'
               CHECK (status IN ('待登记', '已登记', '已交接', '已签收')),
  arrive_time  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS orders (
  order_id     TEXT PRIMARY KEY,
  student_id   INTEGER NOT NULL REFERENCES user(user_id),
  phone        TEXT NOT NULL,
  dorm         TEXT NOT NULL,
  parcel_id    TEXT NOT NULL REFERENCES parcel(parcel_id),
  station      TEXT NOT NULL,
  runner_id    INTEGER REFERENCES user(user_id),
  fee          NUMERIC NOT NULL DEFAULT 3.00 CHECK (fee >= 0),
  status       TEXT NOT NULL DEFAULT '待派单'
               CHECK (status IN ('待派单', '已派单', '待核验', '中转中', '待签收', '已完成', '已取消')),
  pickup_code  TEXT,
  remark       TEXT,
  create_time  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  complete_time TEXT
);

CREATE TABLE IF NOT EXISTS dispatch (
  dispatch_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id       TEXT NOT NULL UNIQUE REFERENCES orders(order_id),
  runner_id      INTEGER NOT NULL REFERENCES user(user_id),
  dispatch_time  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  status         TEXT NOT NULL DEFAULT '已派单'
                 CHECK (status IN ('已派单', '已撤销'))
);

CREATE TABLE IF NOT EXISTS handover (
  handover_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      TEXT NOT NULL REFERENCES orders(order_id),
  htype         TEXT NOT NULL CHECK (htype IN ('站点交接', '配送交接')),
  from_user     INTEGER NOT NULL REFERENCES user(user_id),
  to_user       INTEGER NOT NULL REFERENCES user(user_id),
  handover_time TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  remark        TEXT
);

CREATE TABLE IF NOT EXISTS bill (
  bill_id       TEXT PRIMARY KEY,
  order_id      TEXT NOT NULL UNIQUE REFERENCES orders(order_id),
  fee           NUMERIC NOT NULL,
  runner_share  NUMERIC NOT NULL,
  platform_fee  NUMERIC NOT NULL,
  status        TEXT NOT NULL DEFAULT '待结算'
                CHECK (status IN ('待结算', '已结算')),
  create_time   TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  settle_time   TEXT
);

CREATE TABLE IF NOT EXISTS notice (
  notice_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  receiver_id  INTEGER NOT NULL REFERENCES user(user_id),
  ntype        TEXT NOT NULL CHECK (ntype IN ('订单', '派单', '交接', '结算', '系统')),
  title        TEXT NOT NULL,
  is_read      INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  create_time  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_student ON orders(student_id);
CREATE INDEX IF NOT EXISTS idx_orders_runner ON orders(runner_id);
CREATE INDEX IF NOT EXISTS idx_parcel_status ON parcel(status);
CREATE INDEX IF NOT EXISTS idx_dispatch_runner ON dispatch(runner_id);
CREATE INDEX IF NOT EXISTS idx_handover_order ON handover(order_id);
CREATE INDEX IF NOT EXISTS idx_notice_receiver ON notice(receiver_id, is_read);

-- 同一包裹在同一时间只能存在一笔未取消的订单。
CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_active_parcel
  ON orders(parcel_id) WHERE status <> '已取消';
