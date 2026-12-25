# 校园快递代取管理系统 · Campus Express

面向高校学生、代取员、站点员与系统管理员的 **B/S 架构校园快递代取管理系统**。  
课程设计完整实现：**Node.js 24 内置模块 + SQLite（node:sqlite）+ 原生 JavaScript 单页应用**，**零第三方运行时依赖**，不需要 `npm install`。

![学生工作台](docs/screenshots/02_student_dashboard.png)

> **公开在线仓库：<https://github.com/zlmkrb/campus-express>**（匿名可访问，可直接作为“源码仓库链接”提交）  
> Gitee 镜像：<https://gitee.com/zlmkrb/campus-express>（当前为私有，未作为公开链接；本地仓库、完整 ZIP 与 `git bundle` 也均可提交）。详见 [重要信息与提交指南](docs/重要信息与提交指南.md)。

## 亮点

- **四类角色 · 九项功能**：学生 / 代取员 / 站点员 / 管理员；F01—F09 全链路覆盖。
- **闭环业务**：包裹登记 → 发起代取 → 接单 → 站点交接 → 代取员核验 → 送达生成取件码 → 学生凭码签收 → 自动出账 → 管理员确认结算。
- **状态机与并发安全**：条件 `UPDATE` + `BEGIN IMMEDIATE` 事务 + 派单/账单唯一约束 + 活动订单部分唯一索引；全部关键写操作在服务端校验。
- **双码责任链**：站点交接的 6 位核验码由 HMAC 派生且不落明文；送达取件码只对下单学生返回。
- **零依赖、可复现**：`node server.js` 一条命令启动；`node --test` 20 项自动测试；`node scripts/browser-check.js` 24 项 Edge 真实浏览器断言。
- **响应式界面**：15 个页面；1080 px / 760 px 断点；四种视口实测无页面级横向溢出。
- **大屏自适应**：窗口宽度 ≥1200 px 时按宽度五档整体放大（1.04x～1.18x），并把内容最大宽度从 1500 px 放宽到 1800 px；手机与平板的原有重排断点不变，四种视口无横向溢出。
- **可点击工作台统计卡**：待取件 / 进行中 / 历史订单 / 累计费用可直接进入“我的订单”并自动选中对应筛选；代取员、站点员、管理员的统计卡也已接上对应功能页。
- **完善登录体验**：演示账号点击即登录、记住账号、忘记密码管理员重置指引、未登录访问深层链接登录后回到原目标页；原注册/登录/退出/密码显示与错误提示均保留。
- **昵称可自取**：注册时填写自己的昵称（1～30 个字符）；登录后点左下角“修改昵称”可随时修改，顶部、侧栏、订单与通知同步显示。账号和角色不可通过该入口修改。
- **完整课程设计材料**：阶段六 UML 设计文档（25 页）、阶段七测试报告（16 页）、阶段八完整课设报告（42 页）、演示脚本与提交指南。

## 快速开始

要求 **Node.js ≥ 24**（`node:sqlite` 内置；本机验证版本 v24.18.0）。

```powershell
cd E:\RUANJIANGONGCHENG\campus-express
node server.js
# 浏览器打开 http://localhost:3000
```

首次启动且数据库为空时会自动写入演示数据。无需安装数据库，无需 `npm install`。

```powershell
# 重置演示数据（用户 10 / 包裹 16 / 订单 9 / 账单 2）
node scripts/reset-demo.js

# 20 项单元、接口、边界与并发测试
node --test tests/unit.test.js tests/flow.test.js tests/boundary.test.js tests/concurrency.test.js

# 24 项 Edge 真实浏览器验收（自启隔离服务，自动清理）
node scripts/browser-check.js

# 补充：十组场景数据验收（自建数据；10 组 / 124 条断言）
node scripts/scenario-check.js
```

可选环境变量：`PORT`（默认 3000）、`HOST`（默认 `127.0.0.1`，改成 `0.0.0.0` 可供局域网手机访问）、`DB_PATH`（默认 `data/campus-express.db`）、`APP_SECRET`、`SEED_DEMO=0`（不自动种子）。

## 演示账号

所有账号默认密码 **`Cx@123456`**；无需注册即可直接登录。

| 账号 | 角色 | 名字 | 用途 |
|---|---|---|---|
| `student01` | 学生 | 李同学 | 下单、我的订单、取件码签收 |
| `runner03` | 代取员 | 王代取 | 接单大厅、领取核验、中转交接、我的结算 |
| `station02` | 站点员 | 赵站长 | 包裹录入登记、站点交接确认、查看核验码 |
| `admin01` | 管理员 | 系统管理员 | 用户权限管理、订单总览、费用结算记录 |
| `student06` | 学生（停用） | 钱同学 | 验证停用账号不可登录 |

种子数据里已有一笔**待签收**订单 `DD202612230005`，取件码 `842169`，可用来快速演示取件码签收。完整演示路线见 [课程设计演示脚本](docs/课程设计演示脚本.md)。

## 角色与功能

| 编号 | 功能 | 角色 | 主要页面 / 路由 |
|---|---|---|---|
| F01 | 用户注册与权限管理 | 全部；管理员 | 登录/注册（页面）、`#/admin/users` |
| F02 | 包裹登记入库 | 站点员；管理员只读 | `#/station/parcels` |
| F03 | 发起代取申请 | 学生 | `#/student/apply`、`#/student/orders` |
| F04 | 接单与派单 | 代取员 | `#/runner/hall` |
| F05 | 站点核验领取 | 站点员、代取员 | `#/station/handover`、`#/runner/verify` |
| F06 | 中转配送交接 | 代取员 | `#/runner/handover` |
| F07 | 取件码签收 | 学生 | `#/student/pickup` |
| F08 | 费用结算 | 代取员、管理员 | `#/runner/settle`、`#/settlement` |
| F09 | 消息通知 | 全部角色 | `#/notice` |

订单主链：`待派单 → 已派单 → 待核验 → 中转中 → 待签收 → 已完成`；待派单可取消为 `已取消`。  
关键约束：站点员确认交接后才是 `待核验`，代取员输入单号 + 6 位核验码后才进入 `中转中`；取件码签收后才自动生成待结算账单。

## 技术结构

```text
campus-express/
├─ server.js                  # 入口：端口、密钥、启动日志、优雅关闭
├─ src/
│  ├─ app.js                  # HTTP 路由、静态资源、认证、统一响应
│  ├─ auth.js / users.js      # PBKDF2-SHA256、HMAC 会话令牌、用户与权限
│  ├─ orders.js / bills.js    # 订单状态机、事务、自动出账与结算
│  ├─ parcels.js / notices.js # 包裹台账、通知
│  ├─ dashboard.js / seed.js  # 角色工作台、演示种子
│  └─ schema.sql              # SQLite 运行时 schema
├─ public/                    # index.html + css/app.css + js/app.js（原生 SPA）
├─ tests/                     # 4 个 node:test 文件，共 20 项
├─ scripts/                   # reset-demo、browser-check、browser-lib
├─ database/schema.mysql.sql  # MySQL 8.0 等价物理 schema
└─ docs/                      # 阶段六/七/八文档、UML 图、截图、证据、指南
```

- 服务端：`http` + `crypto` + `node:sqlite`；会话令牌为 HMAC-SHA256；密码使用 PBKDF2-SHA256（120,000 次迭代、随机盐）。
- 前端：原生 JavaScript ES Module；hash 路由；`data-action` 事件委托；所有服务端文本转义后再插入 DOM。
- 测试：`node:test`（20 项）；Edge Headless + Chromium DevTools Protocol 的真实浏览器验收（24 项断言、26 张截图）。
- 补充场景数据：`scripts/scenario-check.js` 自行构造 S01—S10 十组数据，覆盖小/中/大/易碎品、取消后重申、并发抢单、错误核验码/取件码、用户启停、越权和通知已读；**10/10 组、124/124 条断言通过**，记录见 [scenario-check.md](docs/evidence/scenario-check.md)。

## 文档与交付物

| 文件 | 说明 |
|---|---|
| [阶段六_UML设计文档.docx](docs/阶段六_UML设计文档.docx) / [PDF](docs/阶段六_UML设计文档.pdf) | 7 张 UML 图（用例、3 张时序、状态、类、部署）、图—功能对应与自查，25 页 |
| [阶段七_测试报告.docx](docs/阶段七_测试报告.docx) / [PDF](docs/阶段七_测试报告.pdf) | 22 个功能用例、3 个实现缺陷与 4 个文档问题、兼容性验证，16 页 |
| [阶段八_完整课设报告.docx](docs/阶段八_完整课设报告.docx) / [PDF](docs/阶段八_完整课设报告.pdf) | 摘要、目录、需求/设计/数据库/界面/UML/实现/测试/总结与数据字典，42 页 |
| [复现流程文档.docx](docs/复现流程文档.docx) / [PDF](docs/复现流程文档.pdf) / [Markdown](docs/复现流程文档.md) | 面向第一次上手：5 步速通、环境准备、登录、8 步业务演示、自动测试、常见故障与核对清单，13 页 |
| [课程设计演示脚本.md](docs/课程设计演示脚本.md) | 5～8 分钟演示路线、备选数据、讲解要点与异常分支 |
| [重要信息与提交指南.md](docs/重要信息与提交指南.md) | 提交截止时间、文件清单、Demo 账号、仓库可见性说明、提交前检查 |
| [browser-check.json](docs/evidence/browser-check.json) | 浏览器断言原始证据；另有 `browser-check.md` |
| [test-output.tap](docs/evidence/test-output.tap) | 20 项 node:test 的 TAP 输出 |
| [docs/uml](docs/uml) | 7 组 SVG（可编辑）+ PNG（2× 渲染）图源 |
| [docs/screenshots](docs/screenshots) | 26 张最终系统真实浏览器截图 |

数据库最终口径：SQLite 运行时 `src/schema.sql`，MySQL 8.0 等价脚本 `database/schema.mysql.sql`；与阶段五原文的修订（`complete_time`、`create_time`、密码列长度、活动订单/派单/账单唯一、关系基数）见完整报告第 4 章与附录 B。

## 已知限制与说明

- 当前运行库为 SQLite；MySQL 8.0 脚本为等价 schema，未作为本次运行路径实测。
- 不接入真实支付、短信/微信推送、地图定位；取件码/核验码是业务凭证，不是短信验证码。
- 移动端 390×844 为 Edge 设备视口模拟，不是实体手机；未在 Safari/WebKit 与真实手机实测。
- 单机单进程部署；未做高并发压力测试、安全渗透测试、长时间稳定性测试。
- 演示数据全为虚构；GitHub 仓库为公开仓库；Gitee 镜像当前为私有，公开 Gitee 需要账号持有人在 Gitee 完成 2FA 或绑定第三方账号后切换。

## 参考与依据

- 阶段一竞品分析（UU跑腿、闪送实测与功能取舍）
- 阶段二界面设计文档（15 个页面）
- 阶段五数据库设计文档（7 个实体）
- UML 2.5.1、Martin Fowler《UML Distilled》、Pressman《Software Engineering》、Node.js 24 / SQLite / OWASP 官方文档
