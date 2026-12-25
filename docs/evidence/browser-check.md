# 浏览器端验收记录

- 开始时间：2026-12-25T06:22:04.317Z
- 结束时间：2026-12-25T06:22:17.967Z
- 浏览器：Edg/159.0.4402.78
- 运行环境：Win32
- 视口：1920×1080、1366×768、1024×768、390×844 (mobile emulation)
- 检查项：24/24 通过
- 控制台异常：0

## 检查明细

1. 通过 — 学生登录进入工作台
2. 通过 — 学生页面提交申请成功生成待派单（{"id":"DD202612250001","studentId":1,"studentName":"李同学","phone":"13800000201","dorm":"12栋305","parcelId":"PK202612230001","waybill":"SF13800002001","courier":"顺丰速运","ptype":"小件","station":"东校区菜鸟驿站","runnerId":null,"runnerName":null,"fee":3,"status":"待派单","pickupCode":null,"remark":"浏览器端到端验收","createTime":"2026-12-25 14:22:06","completeTime":null,"parcelStatus":"已登记"}）
3. 通过 — 服务端按小件计价 3.00 元（fee=3）
4. 通过 — 代取员接单后订单变为已派单并绑定本人（{"id":"DD202612250001","studentId":1,"studentName":"李同学","phone":"13800000201","dorm":"12栋305","parcelId":"PK202612230001","waybill":"SF13800002001","courier":"顺丰速运","ptype":"小件","station":"东校区菜鸟驿站","runnerId":2,"runnerName":"王代取","fee":3,"status":"已派单","pickupCode":null,"remark":"浏览器端到端验收","createTime":"2026-12-25 14:22:06","completeTime":null,"parcelStatus":"已登记","dispatch":{"id":7,"time":"2026-12-25 14:22:07","status":"已派单","runnerName":"王代取"},"handovers":[],"bill":null}）
5. 通过 — 站点确认后弹出 6 位核验码（verifyCode=910499）
6. 通过 — 核验弹窗预填订单包裹单号且允许修改（SF13800002001）
7. 通过 — 核验通过后订单进入中转中（中转中）
8. 通过 — 送达后取件码只对下单学生可见（pickupCode=312159）
9. 通过 — 学生凭码签收后自动生成待结算账单（orderId=DD202612250001）
10. 通过 — 管理员端可看到待结算账单（{"id":"JS202612250001","orderId":"DD202612250001","studentName":"李同学","runnerName":"王代取","fee":3,"runnerShare":2.4,"platformFee":0.6,"status":"待结算","createTime":"2026-12-25 14:22:10","settleTime":null}）
11. 通过 — 管理员确认结算后账单已结算（billId=JS202612250001）
12. 通过 — 1920×1080 管理员工作台 无页面级横向溢出（{"innerWidth":1920,"clientWidth":1920,"scrollWidth":1920,"bodyWidth":1745}）
13. 通过 — 1920×1080 工作台展示四张统计卡
14. 通过 — 1366×768 学生工作台 无页面级横向溢出（{"innerWidth":1366,"clientWidth":1366,"scrollWidth":1366,"bodyWidth":1313}）
15. 通过 — 1366×768 接单大厅 无页面级横向溢出（{"innerWidth":1366,"clientWidth":1366,"scrollWidth":1366,"bodyWidth":1313}）
16. 通过 — 1366×768 站点包裹登记 无页面级横向溢出（{"innerWidth":1366,"clientWidth":1366,"scrollWidth":1366,"bodyWidth":1313}）
17. 通过 — 1366×768 用户权限管理 无页面级横向溢出（{"innerWidth":1366,"clientWidth":1366,"scrollWidth":1366,"bodyWidth":1313}）
18. 通过 — 1024×768 发起代取申请 无页面级横向溢出（{"innerWidth":1024,"clientWidth":1024,"scrollWidth":1024,"bodyWidth":1024}）
19. 通过 — 1024×768 取件码签收 无页面级横向溢出（{"innerWidth":1024,"clientWidth":1024,"scrollWidth":1024,"bodyWidth":1024}）
20. 通过 — 390×844 学生工作台 无页面级横向溢出（{"innerWidth":390,"clientWidth":390,"scrollWidth":390,"bodyWidth":390}）
21. 通过 — 390×844 菜单按钮可打开抽屉导航（matrix(1, 0, 0, 1, 0, 0)）
22. 通过 — 390×844 我的订单 无页面级横向溢出（{"innerWidth":390,"clientWidth":390,"scrollWidth":390,"bodyWidth":390}）
23. 通过 — 390×844 取件码签收 无页面级横向溢出（{"innerWidth":390,"clientWidth":390,"scrollWidth":390,"bodyWidth":390}）
24. 通过 — 浏览器控制台未出现 JS 异常或网络 4xx/5xx

## 限制说明

- 390×844 为 Chromium/Edge 设备视口模拟（移动 UA 与视口），不是实体手机实测。
- 自动化与截图均在 Windows 桌面上的 Edge Headless 中完成，未覆盖 Safari/WebKit 与真实微信内置浏览器。

完整 JSON 证据见 [browser-check.json](browser-check.json)。