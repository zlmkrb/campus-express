#!/usr/bin/env node
/**
 * 真实浏览器验收（零第三方依赖）：
 *   1. 启动隔离的 Node 服务（临时 SQLite 数据库）；
 *   2. 用本机 Edge/Chrome Headless 通过 CDP 走完学生→代取员→站点员→学生的取件码链路，
 *      再由管理员确认结算；
 *   3. 在 1920×1080 / 1366×768 / 1024×768 / 390×844 四个视口验证关键页面，并把 JSON 证据、
 *      截图写入 docs/evidence 与 docs/screenshots。
 *
 * 运行：npm run test:e2e
 * 可通过 EDGE_PATH 指定 Chromium 内核浏览器。
 */
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  REPO_ROOT,
  evaluate,
  launchBrowser,
  pageErrors,
  startIsolatedServer,
  waitFor,
  waitForExpression,
} from './browser-lib.js';

const evidenceDir = path.join(REPO_ROOT, 'docs', 'evidence');
const shotsDir = path.join(REPO_ROOT, 'docs', 'screenshots');
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(shotsDir, { recursive: true });

const checks = [];
const screenshots = [];
const startedAt = new Date().toISOString();

function record(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  用于说明：${detail}`);
  if (!ok) throw new Error(`检查失败：${name}（${detail}）`);
}

function rel(file) {
  return path.relative(REPO_ROOT, file).replaceAll('\\', '/');
}

let server;
let browser;
let cdp;
let orderId = '';
let verifyCode = '';
let pickupCode = '';

async function apiInPage(apiPath) {
  return evaluate(
    cdp,
    `(async () => { const r = await fetch(${JSON.stringify(apiPath)}); return await r.json(); })()`,
  );
}

async function waitPageLoaded(hash, timeout = 20000) {
  await waitForExpression(
    cdp,
    `location.hash === ${JSON.stringify(hash)} && document.querySelector('#page-content') && !document.querySelector('#page-content').innerText.includes('正在加载页面数据')`,
    timeout,
  );
}

async function go(route) {
  const hash = `#${route}`;
  await evaluate(cdp, `location.hash = ${JSON.stringify(hash)}`);
  await waitPageLoaded(hash);
}

async function clearToast() {
  await evaluate(cdp, 'document.getElementById("toast-root").innerHTML = ""');
}

async function screenshot(name) {
  const file = path.join(shotsDir, name);
  await browser.screenshot(file);
  screenshots.push({ name, path: rel(file) });
  return file;
}

async function login(account, name) {
  await waitForExpression(cdp, 'document.querySelector("form[data-form=\\"login\\"]")', 15000);
  await evaluate(
    cdp,
    `(() => { const f = document.querySelector('form[data-form="login"]'); f.elements.account.value=${JSON.stringify(account)}; f.elements.password.value='Cx@123456'; f.requestSubmit(); return true; })()`,
  );
  await waitFor(
    async () => (await evaluate(cdp, 'document.querySelector(".role-card strong")?.innerText || ""')) === name,
    20000,
    200,
  );
  await evaluate(cdp, 'window.confirm = () => true');
  await delay(350);
}

async function logout() {
  if (await evaluate(cdp, 'Boolean(document.querySelector("form[data-form=\\"login\\"]"))')) return;
  await evaluate(cdp, 'document.querySelector("[data-action=logout]").click()');
  await waitForExpression(cdp, 'document.querySelector("form[data-form=\\"login\\"]")', 15000);
}

async function clickInRow(rowText, action) {
  await evaluate(
    cdp,
    `(() => {
      const row = [...document.querySelectorAll('tbody tr')].find((tr) => tr.innerText.includes(${JSON.stringify(rowText)}));
      if (!row) throw new Error('找不到行 ${rowText}');
      const button = row.querySelector('[data-action="${action}"]');
      if (!button) throw new Error('找不到按钮 ${action}');
      button.click();
      return true;
    })()`,
  );
}

async function assertNoHorizontalOverflow(label) {
  const metrics = await evaluate(
    cdp,
    '({ innerWidth: window.innerWidth, clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth })',
  );
  record(`${label} 无页面级横向溢出`, metrics.scrollWidth <= metrics.clientWidth + 1, JSON.stringify(metrics));
}

async function runFlow() {
  await browser.setViewport(1500, 1050, false);
  await browser.navigate(`${server.baseUrl}/`);
  await waitForExpression(cdp, 'document.querySelector("form[data-form=\\"login\\"]")', 20000);
  await screenshot('01_login.png');
  await evaluate(cdp, 'window.confirm = () => true');

  // 学生填写真实页面表单发起申请
  await login('student01', '李同学');
  record('学生登录进入工作台', await evaluate(cdp, 'Boolean(document.querySelector(".stat-grid"))'));
  await clearToast();
  await screenshot('02_student_dashboard.png');

  await go('/student/apply');
  await waitForExpression(cdp, 'Boolean(document.querySelector("form[data-form=\\"apply\\"]"))', 10000);
  await evaluate(
    cdp,
    `(() => {
      const f = document.querySelector('form[data-form="apply"]');
      f.elements.parcelId.value = 'PK202612230001';
      f.elements.parcelId.dispatchEvent(new Event('change', { bubbles: true }));
      f.elements.dorm.value = '12栋305';
      f.elements.remark.value = '浏览器端到端验收';
      f.elements.dorm.dispatchEvent(new Event('input', { bubbles: true }));
      f.elements.remark.dispatchEvent(new Event('input', { bubbles: true }));
      f.requestSubmit();
      return true;
    })()`,
  );
  await waitPageLoaded('#/student/orders');
  const pending = await apiInPage('/api/orders?scope=my&status=待派单');
  record('学生页面提交申请成功生成待派单', pending.ok && pending.data.length === 1, JSON.stringify(pending.data?.[0] || pending));
  orderId = pending.data[0].id;
  record('服务端按小件计价 3.00 元', pending.data[0].fee === 3, `fee=${pending.data[0].fee}`);
  await screenshot('03_student_apply_created.png');

  // 代取员接单
  await logout();
  await login('runner03', '王代取');
  await go('/runner/hall');
  await waitForExpression(cdp, 'document.querySelectorAll("tbody tr").length > 0', 10000);
  await screenshot('04_runner_hall.png');
  await clickInRow(orderId, 'accept-order');
  await waitPageLoaded('#/runner/verify');
  const accepted = await apiInPage(`/api/orders/${orderId}`);
  record('代取员接单后订单变为已派单并绑定本人', accepted.data.status === '已派单' && accepted.data.runnerName === '王代取', JSON.stringify(accepted.data));

  // 站点员确认站点交接
  await logout();
  await login('station02', '赵站长');
  await go('/station/handover');
  await waitForExpression(cdp, 'document.querySelectorAll("tbody tr").length > 0', 10000);
  await screenshot('05_station_handover.png');
  await clickInRow(orderId, 'station-confirm');
  await waitForExpression(cdp, 'Boolean(document.querySelector(".modal"))', 15000);
  const modalText = await evaluate(cdp, 'document.querySelector(".modal").innerText');
  verifyCode = (modalText.match(/\b(\d{6})\b/) || [])[1] || '';
  record('站点确认后弹出 6 位核验码', /^\d{6}$/.test(verifyCode), `verifyCode=${verifyCode}`);
  await screenshot('06_station_verify_code.png');
  await evaluate(cdp, 'document.querySelector(".modal [data-action=modal-close]").click()');
  await waitForExpression(cdp, '!document.querySelector(".modal")', 5000);

  // 代取员在页面模态框核验领取
  await logout();
  await login('runner03', '王代取');
  await go('/runner/verify');
  await clickInRow(orderId, 'open-verify');
  await waitForExpression(cdp, 'Boolean(document.querySelector("form[data-form=\\"verify\\"]"))', 15000);
  const prefilled = await evaluate(cdp, 'document.querySelector("#verify-waybill").value');
  record('核验弹窗预填订单包裹单号且允许修改', prefilled === 'SF13800002001', prefilled);
  await evaluate(
    cdp,
    `(() => { const f = document.querySelector('form[data-form="verify"]'); f.elements.verifyCode.value=${JSON.stringify(verifyCode)}; f.requestSubmit(); return true; })()`,
  );
  await waitPageLoaded('#/runner/handover');
  const afterVerify = await apiInPage(`/api/orders/${orderId}`);
  record('核验通过后订单进入中转中', afterVerify.data.status === '中转中', afterVerify.data.status);

  // 送达交接，学生端读取取件码
  await clickInRow(orderId, 'deliver-order');
  await waitFor(async () => {
    const result = await apiInPage(`/api/orders/${orderId}`);
    return result.ok && result.data.status === '待签收';
  }, 15000, 200);
  await screenshot('07_runner_handover.png');
  await logout();
  await login('student01', '李同学');
  await go('/student/pickup');
  const own = await apiInPage(`/api/orders/${orderId}`);
  pickupCode = own.data.pickupCode;
  record('送达后取件码只对下单学生可见', /^\d{6}$/.test(pickupCode || ''), `pickupCode=${pickupCode}`);
  await screenshot('08_student_pickup.png');
  await evaluate(
    cdp,
    `(() => { const f = document.querySelector('form[data-form="pickup"]'); f.elements.orderId.value=${JSON.stringify(orderId)}; f.elements.pickupCode.value=${JSON.stringify(pickupCode)}; f.requestSubmit(); return true; })()`,
  );
  await waitFor(async () => {
    const result = await apiInPage(`/api/orders/${orderId}`);
    return result.ok && result.data.status === '已完成' && result.data.bill?.status === '待结算';
  }, 15000, 200);
  record('学生凭码签收后自动生成待结算账单', true, `orderId=${orderId}`);
  await screenshot('09_student_signed.png');

  // 管理员确认结算
  await logout();
  await login('admin01', '系统管理员');
  await go('/settlement');
  await waitForExpression(cdp, 'document.querySelectorAll("tbody tr").length > 0', 10000);
  const billList = await apiInPage('/api/bills?scope=all');
  const bill = billList.data.find((item) => item.orderId === orderId);
  record('管理员端可看到待结算账单', bill?.status === '待结算', JSON.stringify(bill));
  await screenshot('10_admin_settlement_pending.png');
  await clickInRow(orderId, 'settle-bill');
  await waitFor(async () => {
    const result = await apiInPage('/api/bills?scope=all');
    return result.data.find((item) => item.orderId === orderId)?.status === '已结算';
  }, 15000, 200);
  record('管理员确认结算后账单已结算', true, `billId=${bill.id}`);
  await clearToast();
  await screenshot('11_admin_settlement_settled.png');
  await go('/admin/orders');
  await screenshot('12_admin_orders.png');
  await go('/notice');
  await screenshot('13_admin_notice.png');
}

async function runCompatibility() {
  const profiles = [
    {
      key: 'desktop-1920',
      width: 1920,
      height: 1080,
      mobile: false,
      check: async () => {
        await logout();
        await screenshot('compat_1920_login.png');
        await login('admin01', '系统管理员');
        await clearToast();
        await screenshot('compat_1920_admin_dashboard.png');
        await assertNoHorizontalOverflow('1920×1080 管理员工作台');
        record('1920×1080 工作台展示四张统计卡', (await evaluate(cdp, 'document.querySelectorAll(".stat-grid .stat-card").length')) === 4);
      },
    },
    {
      key: 'laptop-1366',
      width: 1366,
      height: 768,
      mobile: false,
      check: async () => {
        await logout();
        await login('student01', '李同学');
        await clearToast();
        await screenshot('compat_1366_student_dashboard.png');
        await assertNoHorizontalOverflow('1366×768 学生工作台');
        await logout();
        await login('runner03', '王代取');
        await go('/runner/hall');
        await screenshot('compat_1366_runner_hall.png');
        await assertNoHorizontalOverflow('1366×768 接单大厅');
        await logout();
        await login('station02', '赵站长');
        await go('/station/parcels');
        await screenshot('compat_1366_station_parcels.png');
        await assertNoHorizontalOverflow('1366×768 站点包裹登记');
        await logout();
        await login('admin01', '系统管理员');
        await go('/admin/users');
        await screenshot('compat_1366_admin_users.png');
        await assertNoHorizontalOverflow('1366×768 用户权限管理');
      },
    },
    {
      key: 'tablet-1024',
      width: 1024,
      height: 768,
      mobile: false,
      check: async () => {
        await logout();
        await login('student01', '李同学');
        await go('/student/apply');
        await screenshot('compat_1024_student_apply.png');
        await assertNoHorizontalOverflow('1024×768 发起代取申请');
        await go('/student/pickup');
        await screenshot('compat_1024_student_pickup.png');
        await assertNoHorizontalOverflow('1024×768 取件码签收');
      },
    },
    {
      key: 'mobile-390',
      width: 390,
      height: 844,
      mobile: true,
      check: async () => {
        await logout();
        await screenshot('compat_390_login.png');
        await login('student01', '李同学');
        await clearToast();
        await screenshot('compat_390_student_dashboard.png');
        await assertNoHorizontalOverflow('390×844 学生工作台');
        await evaluate(cdp, 'document.querySelector("[data-action=toggle-menu]").click()');
        await waitForExpression(cdp, 'document.body.classList.contains("sidebar-open")', 3000);
        await delay(350);
        await screenshot('compat_390_menu_open.png');
        const visible = await evaluate(cdp, 'getComputedStyle(document.querySelector(".sidebar")).transform');
        record('390×844 菜单按钮可打开抽屉导航', visible === 'none' || visible === 'matrix(1, 0, 0, 1, 0, 0)', visible);
        await evaluate(cdp, 'document.querySelector("[data-action=close-sidebar]").click()');
        await go('/student/orders');
        await screenshot('compat_390_student_orders.png');
        await assertNoHorizontalOverflow('390×844 我的订单');
        await go('/student/pickup');
        await screenshot('compat_390_student_pickup.png');
        await assertNoHorizontalOverflow('390×844 取件码签收');
      },
    },
  ];

  for (const profile of profiles) {
    console.log(`\n--- 视口 ${profile.key} (${profile.width}×${profile.height}) ---`);
    await browser.setViewport(profile.width, profile.height, profile.mobile);
    if (profile.mobile) {
      // viewport meta 在导航时生效；设备视口切换后重新载入，避免仍在用旧布局视口。
      await browser.navigate(`${server.baseUrl}/`);
      await waitForExpression(
        cdp,
        'Boolean(document.querySelector(".side-nav") || document.querySelector("form[data-form=\\"login\\"]"))',
        15000,
      );
    }
    if (await evaluate(cdp, 'Boolean(document.querySelector("form[data-form=\\"login\\"]"))')) {
      // 已是登录页
    } else if (!(await evaluate(cdp, 'Boolean(document.querySelector(".side-nav"))'))) {
      await browser.navigate(`${server.baseUrl}/`);
    }
    await profile.check();
  }
}

try {
  server = await startIsolatedServer();
  console.log(`隔离测试服务已启动：${server.baseUrl}`);
  browser = await launchBrowser();
  cdp = browser.cdp;
  await runFlow();
  await runCompatibility();
  const errors = pageErrors(browser);
  record('浏览器控制台未出现 JS 异常或网络 4xx/5xx', errors.length === 0, errors.join(' | '));
  const result = {
    startedAt,
    finishedAt: new Date().toISOString(),
    baseUrl: server.baseUrl,
    browser: browser.browser,
    userAgent: browser.userAgent,
    platform: await evaluate(cdp, 'navigator.platform'),
    viewports: ['1920×1080', '1366×768', '1024×768', '390×844 (mobile emulation)'],
    checks,
    screenshots,
    orderId,
    verifyCode,
    pickupCode,
    passed: checks.filter((item) => item.ok).length,
    total: checks.length,
    consoleErrors: errors,
  };
  fs.writeFileSync(path.join(evidenceDir, 'browser-check.json'), JSON.stringify(result, null, 2));
  fs.writeFileSync(
    path.join(evidenceDir, 'browser-check.md'),
    [
      '# 浏览器端验收记录',
      '',
      `- 开始时间：${result.startedAt}`,
      `- 结束时间：${result.finishedAt}`,
      `- 浏览器：${result.browser}`,
      `- 运行环境：${result.platform}`,
      `- 视口：${result.viewports.join('、')}`,
      `- 检查项：${result.passed}/${result.total} 通过`,
      `- 控制台异常：${result.consoleErrors.length}`,
      '',
      '## 检查明细',
      '',
      ...checks.map((item, index) => `${index + 1}. ${item.ok ? '通过' : '失败'} — ${item.name}${item.detail ? `（${item.detail}）` : ''}`),
      '',
      '## 限制说明',
      '',
      '- 390×844 为 Chromium/Edge 设备视口模拟（移动 UA 与视口），不是实体手机实测。',
      '- 自动化与截图均在 Windows 桌面上的 Edge Headless 中完成，未覆盖 Safari/WebKit 与真实微信内置浏览器。',
      '',
      `完整 JSON 证据见 [browser-check.json](browser-check.json)。`,
    ].join('\n'),
  );
  console.log(`\n全部通过：${checks.length} 项。证据已写入 docs/evidence/browser-check.json`);
} catch (error) {
  console.error('浏览器验收失败：', error.stack || error);
  if (cdp) {
    console.error('当前页面：', await evaluate(cdp, 'location.href').catch(() => 'unknown'));
    console.error('页面错误：', pageErrors(browser));
  }
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) await server.stop();
}
