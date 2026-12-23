-- ============================================================
-- 校园快递代取管理系统 · MySQL 8.0 物理建库脚本（终稿修订版）
-- 依据：阶段五数据库设计文档，并吸收阶段六~八的实现修订：
--   1. user.password 扩至 VARCHAR(255)，容纳 PBKDF2 加盐哈希；
--   2. parcel.waybill、dispatch.order_id、bill.order_id 加唯一约束；
--   3. orders 增加 complete_time；bill 增加 create_time；
--   4. 通过生成列 + 唯一索引保证同一包裹最多一笔“非已取消”订单。
-- 注意：当前仓库运行版本使用 SQLite（src/schema.sql，字段对齐本脚本）；
--       本脚本作为 MySQL 8.0 的等价物理结构，供答辩/迁移使用。
-- ============================================================

CREATE DATABASE IF NOT EXISTS campus_express
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE campus_express;
SET NAMES utf8mb4;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS notice;
DROP TABLE IF EXISTS bill;
DROP TABLE IF EXISTS handover;
DROP TABLE IF EXISTS dispatch;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS parcel;
DROP TABLE IF EXISTS `user`;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. 用户表 ---------------------------------------------------
CREATE TABLE `user` (
  `user_id`     INT AUTO_INCREMENT PRIMARY KEY COMMENT '用户编号',
  `name`        VARCHAR(30)  NOT NULL COMMENT '姓名',
  `account`     VARCHAR(30)  NOT NULL COMMENT '登录账号',
  `password`    VARCHAR(255) NOT NULL COMMENT '密码哈希（PBKDF2-SHA256 加盐）',
  `role`        VARCHAR(10)  NOT NULL DEFAULT '学生' COMMENT '学生/代取员/站点员/管理员',
  `phone`       VARCHAR(20)  NULL COMMENT '联系电话',
  `status`      VARCHAR(10)  NOT NULL DEFAULT '正常' COMMENT '正常/停用',
  `create_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间',
  UNIQUE KEY `uk_user_account` (`account`),
  CONSTRAINT `ck_user_role` CHECK (`role` IN ('学生','代取员','站点员','管理员')),
  CONSTRAINT `ck_user_status` CHECK (`status` IN ('正常','停用'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- 2. 包裹表 ---------------------------------------------------
CREATE TABLE `parcel` (
  `parcel_id`   VARCHAR(20)  PRIMARY KEY COMMENT '包裹编号',
  `courier`     VARCHAR(20)  NOT NULL COMMENT '快递公司',
  `waybill`     VARCHAR(30)  NOT NULL COMMENT '快递单号',
  `station`     VARCHAR(40)  NOT NULL COMMENT '所属站点',
  `ptype`       VARCHAR(10)  NOT NULL DEFAULT '小件' COMMENT '小件/中件/大件/易碎品',
  `status`      VARCHAR(10)  NOT NULL DEFAULT '待登记' COMMENT '待登记/已登记/已交接/已签收',
  `arrive_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '到站时间',
  UNIQUE KEY `uk_parcel_waybill` (`waybill`),
  KEY `idx_parcel_status` (`status`),
  CONSTRAINT `ck_parcel_ptype` CHECK (`ptype` IN ('小件','中件','大件','易碎品')),
  CONSTRAINT `ck_parcel_status` CHECK (`status` IN ('待登记','已登记','已交接','已签收'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='包裹表';

-- 3. 订单表 ---------------------------------------------------
CREATE TABLE `orders` (
  `order_id`    VARCHAR(20)  PRIMARY KEY COMMENT '订单号',
  `student_id`  INT          NOT NULL COMMENT '下单学生',
  `phone`       VARCHAR(20)  NOT NULL COMMENT '收件电话',
  `dorm`        VARCHAR(40)  NOT NULL COMMENT '送达地址',
  `parcel_id`   VARCHAR(20)  NOT NULL COMMENT '关联包裹',
  `station`     VARCHAR(40)  NOT NULL COMMENT '取件站点',
  `runner_id`   INT          NULL COMMENT '接单代取员',
  `fee`         DECIMAL(6,2) NOT NULL DEFAULT 3.00 COMMENT '代取费用（元）',
  `status`      VARCHAR(10)  NOT NULL DEFAULT '待派单' COMMENT '订单状态（7态）',
  `pickup_code` VARCHAR(6)   NULL COMMENT '6位取件码，送达后生成',
  `remark`      VARCHAR(100) NULL COMMENT '备注',
  `create_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '下单时间',
  `complete_time` DATETIME   NULL COMMENT '签收完成时间',
  `active_parcel_id` VARCHAR(20) GENERATED ALWAYS AS (
    CASE WHEN `status` <> '已取消' THEN `parcel_id` ELSE NULL END
  ) STORED COMMENT '活动订单唯一约束生成列（非业务字段）',
  CONSTRAINT `fk_orders_student` FOREIGN KEY (`student_id`) REFERENCES `user` (`user_id`),
  CONSTRAINT `fk_orders_parcel`  FOREIGN KEY (`parcel_id`)  REFERENCES `parcel` (`parcel_id`),
  CONSTRAINT `fk_orders_runner`  FOREIGN KEY (`runner_id`)  REFERENCES `user` (`user_id`),
  CONSTRAINT `ck_orders_status` CHECK (`status` IN ('待派单','已派单','待核验','中转中','待签收','已完成','已取消')),
  UNIQUE KEY `uk_orders_active_parcel` (`active_parcel_id`),
  KEY `idx_orders_status` (`status`),
  KEY `idx_orders_student` (`student_id`),
  KEY `idx_orders_runner` (`runner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='订单表';

-- 4. 派单记录表 -----------------------------------------------
CREATE TABLE `dispatch` (
  `dispatch_id`   INT AUTO_INCREMENT PRIMARY KEY COMMENT '派单编号',
  `order_id`      VARCHAR(20) NOT NULL COMMENT '关联订单',
  `runner_id`     INT         NOT NULL COMMENT '代取员',
  `dispatch_time` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '接单/派单时间',
  `status`        VARCHAR(10) NOT NULL DEFAULT '已派单' COMMENT '已派单/已撤销',
  CONSTRAINT `fk_dispatch_order`  FOREIGN KEY (`order_id`)  REFERENCES `orders` (`order_id`),
  CONSTRAINT `fk_dispatch_runner` FOREIGN KEY (`runner_id`) REFERENCES `user` (`user_id`),
  UNIQUE KEY `uk_dispatch_order` (`order_id`),
  KEY `idx_dispatch_runner` (`runner_id`),
  CONSTRAINT `ck_dispatch_status` CHECK (`status` IN ('已派单','已撤销'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='派单记录表';

-- 5. 交接记录表 -----------------------------------------------
CREATE TABLE `handover` (
  `handover_id`   INT AUTO_INCREMENT PRIMARY KEY COMMENT '交接编号',
  `order_id`      VARCHAR(20) NOT NULL COMMENT '关联订单',
  `htype`         VARCHAR(10) NOT NULL COMMENT '站点交接/配送交接',
  `from_user`     INT         NOT NULL COMMENT '交出方',
  `to_user`       INT         NOT NULL COMMENT '接收方',
  `handover_time` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '交接确认时间',
  `remark`        VARCHAR(100) NULL COMMENT '交接备注',
  CONSTRAINT `fk_handover_order` FOREIGN KEY (`order_id`)  REFERENCES `orders` (`order_id`),
  CONSTRAINT `fk_handover_from`  FOREIGN KEY (`from_user`) REFERENCES `user` (`user_id`),
  CONSTRAINT `fk_handover_to`    FOREIGN KEY (`to_user`)   REFERENCES `user` (`user_id`),
  KEY `idx_handover_order` (`order_id`),
  CONSTRAINT `ck_handover_type` CHECK (`htype` IN ('站点交接','配送交接'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='交接记录表';

-- 6. 结算表 ---------------------------------------------------
CREATE TABLE `bill` (
  `bill_id`       VARCHAR(20)  PRIMARY KEY COMMENT '账单号',
  `order_id`      VARCHAR(20)  NOT NULL COMMENT '关联订单',
  `fee`           DECIMAL(6,2) NOT NULL COMMENT '订单费用（元）',
  `runner_share`  DECIMAL(6,2) NOT NULL COMMENT '代取佣金（元）',
  `platform_fee`  DECIMAL(6,2) NOT NULL COMMENT '平台服务费（元）',
  `status`        VARCHAR(10)  NOT NULL DEFAULT '待结算' COMMENT '待结算/已结算',
  `create_time`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '账单生成时间',
  `settle_time`   DATETIME     NULL COMMENT '结算时间',
  UNIQUE KEY `uk_bill_order` (`order_id`),
  CONSTRAINT `fk_bill_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`),
  CONSTRAINT `ck_bill_status` CHECK (`status` IN ('待结算','已结算'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='结算表';

-- 7. 消息通知表 -----------------------------------------------
CREATE TABLE `notice` (
  `notice_id`   INT AUTO_INCREMENT PRIMARY KEY COMMENT '通知编号',
  `receiver_id` INT          NOT NULL COMMENT '接收人',
  `ntype`       VARCHAR(10)  NOT NULL COMMENT '订单/派单/交接/结算/系统',
  `title`       VARCHAR(200) NOT NULL COMMENT '通知标题/内容',
  `is_read`     TINYINT      NOT NULL DEFAULT 0 COMMENT '0未读/1已读',
  `create_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '通知时间',
  CONSTRAINT `fk_notice_receiver` FOREIGN KEY (`receiver_id`) REFERENCES `user` (`user_id`),
  KEY `idx_notice_receiver` (`receiver_id`, `is_read`),
  CONSTRAINT `ck_notice_type` CHECK (`ntype` IN ('订单','派单','交接','结算','系统')),
  CONSTRAINT `ck_notice_read` CHECK (`is_read` IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息通知表';
