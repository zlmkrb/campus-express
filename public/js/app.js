const root = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

const state = {
  user: null,
  unread: 0,
  meta: null,
};

const DEFAULT_META = {
  roles: ['学生', '代取员', '站点员', '管理员'],
  stations: ['东校区菜鸟驿站', '西校区快递中心'],
  dorms: ['1栋', '2栋', '3栋', '4栋', '5栋', '6栋', '7栋', '8栋', '9栋', '10栋', '11栋', '12栋', '13栋', '14栋', '15栋'],
  parcelTypes: ['小件', '中件', '大件', '易碎品'],
  orderStatuses: ['待派单', '已派单', '待核验', '中转中', '待签收', '已完成', '已取消'],
  parcelStatuses: ['待登记', '已登记', '已交接', '已签收'],
  billStatuses: ['待结算', '已结算'],
  feeRules: [
    { ptype: '小件', fee: 3, platformFee: 0.6, runnerShare: 2.4 },
    { ptype: '中件', fee: 3.5, platformFee: 0.7, runnerShare: 2.8 },
    { ptype: '大件', fee: 4, platformFee: 0.8, runnerShare: 3.2 },
    { ptype: '易碎品', fee: 4, platformFee: 0.8, runnerShare: 3.2 },
  ],
};

const COURIERS = ['顺丰速运', '中通快递', '京东物流', '圆通速递', '韵达快递', '申通快递'];

const NAV = [
  { path: '/dashboard', label: '工作台', shortLabel: '工作台', icon: 'home', roles: ['学生', '代取员', '站点员'] },
  { path: '/dashboard', label: '运营总览', shortLabel: '运营总览', icon: 'home', roles: ['管理员'] },
  { path: '/student/apply', label: '发起代取申请', icon: 'edit', roles: ['学生'] },
  { path: '/student/orders', label: '我的订单', icon: 'list', roles: ['学生'] },
  { path: '/student/pickup', label: '取件码签收', icon: 'key', roles: ['学生'] },
  { path: '/runner/hall', label: '接单大厅（派单）', icon: 'inbox', roles: ['代取员'] },
  { path: '/runner/verify', label: '包裹领取核验', icon: 'scan', roles: ['代取员'] },
  { path: '/runner/handover', label: '中转交接', icon: 'swap', roles: ['代取员'] },
  { path: '/runner/settle', label: '我的结算', icon: 'wallet', roles: ['代取员'] },
  { path: '/station/parcels', label: '包裹录入登记', icon: 'box', roles: ['站点员'] },
  { path: '/station/parcels', label: '包裹台账', icon: 'box', roles: ['管理员'] },
  { path: '/station/handover', label: '站点交接确认', icon: 'swap', roles: ['站点员'] },
  { path: '/admin/users', label: '用户权限管理', icon: 'users', roles: ['管理员'] },
  { path: '/admin/orders', label: '订单总览', icon: 'list', roles: ['管理员'] },
  { path: '/settlement', label: '费用结算记录', icon: 'receipt', roles: ['管理员'] },
  { path: '/notice', label: '消息通知', icon: 'bell', roles: ['学生', '代取员', '站点员', '管理员'] },
];

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  key: '<circle cx="7.5" cy="15.5" r="4"/><path d="m10.5 12.5 8-8 2.5 2.5-2 2 1.5 1.5-2 2-1.5-1.5-2 2"/>',
  bell: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  inbox: '<path d="M4 5h16v14H4z"/><path d="M4 13h4l2 3h4l2-3h4"/>',
  scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M7 12h10"/>',
  swap: '<path d="M4 8h14M15 5l3 3-3 3M20 16H6M9 13l-3 3 3 3"/>',
  wallet: '<path d="M4 6h15a1 1 0 0 1 1 1v12H4z"/><path d="M4 6V5a1 1 0 0 1 1-1h12"/><path d="M16 12h4v4h-4z"/>',
  box: '<path d="m4 8 8-4 8 4v8l-8 4-8-4z"/><path d="m4 8 8 4 8-4M12 12v8"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 2.5-5 6-5s6 2 6 5"/><path d="M16 5a3 3 0 0 1 0 6M17 15c2.5.4 4 1.8 4 4"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  logout: '<path d="M10 4H4v16h6M14 8l4 4-4 4M18 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  chain: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5"/>',
  clipboard: '<path d="M8 4h8v3H8z"/><path d="M6 6H4v15h16V6h-2"/><path d="M8 12h8M8 16h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
};

function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.chart}</svg>`;
}

const STATUS_TONE = {
  待派单: 'warn',
  已派单: 'info',
  待核验: 'info',
  中转中: 'info',
  待签收: 'warn',
  已完成: 'success',
  已取消: 'danger',
  待登记: 'warn',
  已登记: 'info',
  已交接: 'success',
  已签收: 'success',
  待结算: 'warn',
  已结算: 'success',
  正常: 'success',
  停用: 'danger',
};

let routeSequence = 0;
let lastRenderedPath = '';
let loginTab = 'login';
let loginRemember = true;
let loginDraft = { account: 'student01', password: 'Cx@123456' };
const DEMO_ACCOUNTS = ['student01', 'runner03', 'station02', 'admin01'];
let applyDraft = { parcelId: '', dorm: '', remark: '', phone: '' };
const filters = {
  studentOrders: { status: '', keyword: '' },
  hall: { keyword: '', station: '' },
  adminOrders: { status: '', keyword: '' },
  users: { role: '', keyword: '' },
  parcels: { status: '', station: '', keyword: '' },
  bills: { status: '' },
};
const pageCache = { users: [], availableParcels: [] };

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function money(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function cardValue(card) {
  return String(card.label).includes('元') ? Number(card.value || 0).toFixed(2) : String(card.value ?? 0);
}

function shortTime(value) {
  if (!value) return '—';
  const p = String(value).split(/[- :]/);
  return p.length >= 5 ? `${p[1]}-${p[2]} ${p[3]}:${p[4]}` : String(value);
}

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : '—';
}

function fullTime(value) {
  return value ? String(value) : '—';
}

function maskPhone(phone) {
  const value = String(phone || '');
  return value.length >= 7 ? `${value.slice(0, 3)}****${value.slice(-4)}` : value || '—';
}

function statusPill(status) {
  return `<span class="pill pill-${STATUS_TONE[status] || 'neutral'}">${esc(status)}</span>`;
}

function rolePill(role) {
  return `<span class="pill pill-info">${esc(role)}</span>`;
}

function options(list, selected, placeholder) {
  const items = typeof placeholder === 'string' ? [{ value: '', label: placeholder }, ...list.map((x) => (typeof x === 'string' ? { value: x, label: x } : x))] : list.map((x) => (typeof x === 'string' ? { value: x, label: x } : x));
  return items.map((item) => `<option value="${esc(item.value)}"${String(item.value) === String(selected ?? '') ? ' selected' : ''}>${esc(item.label)}</option>`).join('');
}

function queryString(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== '') search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

function currentPath() {
  const raw = location.hash.replace(/^#/, '') || '/dashboard';
  return raw.split('?')[0].startsWith('/') ? raw.split('?')[0] : `/${raw.split('?')[0]}`;
}

function navForRole(role) {
  const primary = NAV.filter((item) => item.roles.includes(role));
  if (!primary.some((item) => item.path === '/notice')) {
    primary.push({ path: '/notice', label: '消息通知', icon: 'bell', roles: [role] });
  }
  return primary;
}

function allowedPaths() {
  return new Set(navForRole(state.user?.role).map((item) => item.path));
}

function currentNavLabel(path) {
  return navForRole(state.user?.role).find((item) => item.path === path)?.label || '校园快递代取';
}

function go(path) {
  const target = `#${path}`;
  if (location.hash === target) renderRoute();
  else location.hash = target;
}

function bellHtml() {
  return `<a class="bell-btn" href="#/notice" aria-label="消息通知，${state.unread} 条未读">${icon('bell', 19)}${state.unread > 0 ? `<span class="bell-dot">${state.unread > 9 ? '9+' : state.unread}</span>` : ''}</a>`;
}

function syncBell() {
  const host = document.getElementById('bell-host');
  if (host) host.innerHTML = bellHtml();
}

function showToast(message, kind = 'info') {
  toastRoot.innerHTML = '';
  const element = document.createElement('div');
  element.className = `toast${kind === 'error' ? ' toast-error' : ''}`;
  element.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  element.textContent = message;
  toastRoot.appendChild(element);
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    element.remove();
  }, 2800);
}

function setFormError(form, message) {
  const node = form?.querySelector('[data-role="form-error"]') || null;
  if (node) node.textContent = message || '';
}

function setBusy(button, busy, busyText = '处理中…') {
  if (!button) return;
  if (busy) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.textContent = busyText;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) button.innerHTML = button.dataset.originalHtml;
  }
}

async function request(method, path, body, options = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const error = new Error('无法连接服务器，请确认服务已启动');
    error.network = true;
    throw error;
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error response; fall through to generic status message.
  }
  if (!response.ok || !payload?.ok) {
    const error = new Error(payload?.error?.message || `请求失败（${response.status}）`);
    error.status = response.status;
    error.code = payload?.error?.code;
    if (response.status === 401 && state.user && !options.noAuthReset) {
      state.user = null;
      state.unread = 0;
      closeModal();
      renderLogin();
    }
    throw error;
  }
  return payload.data;
}

async function refreshMe() {
  const data = await request('GET', '/api/auth/me');
  state.user = data.user;
  state.unread = data.unreadNotices;
}

async function ensureMeta() {
  if (state.meta) return;
  try {
    state.meta = await request('GET', '/api/meta');
  } catch {
    state.meta = { ...DEFAULT_META };
  }
}

function loadingHtml() {
  return `<div class="stat-grid">
    ${['', '', '', ''].map((_, index) => `<div class="stat-card" aria-hidden="true"><div><div class="stat-label">加载中</div><div class="stat-value" style="color:#d9e4ef">--</div><div class="stat-hint">正在读取数据</div></div><div class="stat-icon tone-${index}">${icon('chart')}</div></div>`).join('')}
  </div>
  <div class="card"><div class="empty">正在加载页面数据…</div></div>`;
}

function errorHtml(error) {
  return `<div class="card"><div class="empty"><strong>页面加载失败</strong>${esc(error.message || '请稍后重试')}<div style="margin-top:14px"><button class="btn" type="button" data-action="retry">重新加载</button></div></div></div>`;
}

function shellHtml(path, contentHtml) {
  const user = state.user;
  const nav = navForRole(user.role);
  const title = currentNavLabel(path);
  const roleGlyph = { 学生: '学', 代取员: '代', 站点员: '站', 管理员: '管' }[user.role] || '用';
  return `<div class="shell">
    <div class="sidebar-overlay" data-action="close-sidebar"></div>
    <aside class="sidebar" aria-label="主导航">
      <div class="side-brand">
        <div class="side-mark">${icon('box', 21)}</div>
        <div><strong>校园快递代取</strong><span>Campus Express Pickup System</span></div>
      </div>
      <div class="role-card">
        <div class="role-avatar">${roleGlyph}</div>
        <div><strong>${esc(user.name)}</strong><span>${esc(user.role)} · ${esc(user.account)}</span></div>
      </div>
      <nav class="side-nav">
        ${nav.map((item) => `<a href="#${item.path}" class="${item.path === path ? 'active' : ''}"${item.path === path ? ' aria-current="page"' : ''}>${icon(item.icon, 17)}<span class="nav-label">${esc(item.label)}</span></a>`).join('')}
      </nav>
      <div class="side-footer">
        <button class="logout-btn" type="button" data-action="edit-nickname">${icon('edit', 16)}<span>修改昵称</span></button>
        <button class="logout-btn" type="button" data-action="logout">${icon('logout', 16)}<span>退出登录</span></button>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="menu-btn" type="button" data-action="toggle-menu" aria-label="切换导航菜单">${icon('menu', 16)}<span>菜单</span></button>
        <div class="crumb">${icon(nav.find((item) => item.path === path)?.icon || 'home', 16)}<span>${esc(title)}</span></div>
        <div class="top-actions">
          <span id="bell-host">${bellHtml()}</span>
          <div class="avatar" aria-hidden="true">${esc((user.name || '用').slice(0, 1))}</div>
          <div class="top-user"><strong>${esc(user.name)}</strong><span>${esc(user.role)}</span></div>
        </div>
      </header>
      <main class="page-wrap"><div id="page-content" class="page-content">${contentHtml}</div></main>
    </div>
  </div>`;
}

function renderLogin() {
  routeSequence += 1;
  closeModal();
  document.body.classList.remove('sidebar-open', 'sidebar-collapsed', 'modal-open');
  const isLogin = loginTab === 'login';
  const meta = state.meta || DEFAULT_META;
  root.innerHTML = `<div class="auth-page">
    <div class="auth-card">
      <section class="auth-hero">
        <div class="auth-brand">
          <span class="mark">${icon('box', 23)}</span>
          <div><strong>校园快递代取</strong><span>Campus Express Pickup System</span></div>
        </div>
        <h1>校园快递代取<br>管理系统</h1>
        <p>面向在校学生、代取员、站点工作人员与系统管理员的 B/S 架构线上业务平台，覆盖包裹登记、接单派单、中转交接、取件核验与费用结算完整链条。</p>
        <ul class="auth-points">
          <li>包裹登记与订单派单统一管控</li>
          <li>站点核验 · 中转交接 · 取件码签收</li>
          <li>费用自动结算与消息推送提醒</li>
        </ul>
        <div class="auth-meta"><span>4 类角色</span><span>9 项核心功能</span><span>全链路留痕</span></div>
      </section>
      <section class="auth-panel">
        <div class="auth-tabs" role="tablist" aria-label="登录或注册">
          <button class="auth-tab ${isLogin ? 'active' : ''}" type="button" role="tab" aria-selected="${isLogin}" data-action="switch-auth-tab" data-tab="login">登录</button>
          <button class="auth-tab ${!isLogin ? 'active' : ''}" type="button" role="tab" aria-selected="${!isLogin}" data-action="switch-auth-tab" data-tab="register">注册</button>
        </div>
        ${isLogin ? loginFormHtml() : registerFormHtml(meta)}
        <div class="auth-footer-note">课程设计演示系统 · 数据均为虚构或脱敏 · 所有业务数据保存在本机 SQLite</div>
      </section>
    </div>
  </div>`;
}

function loginFormHtml() {
  return `<h2>欢迎回来</h2>
    <p class="auth-sub">登录后系统会按账号角色加载菜单与数据范围</p>
    <form data-form="login" novalidate>
      <div class="field">
        <label for="login-account" class="required">账号 / 学号 / 工号</label>
        <input id="login-account" class="input" type="text" name="account" autocomplete="username" required maxlength="30" value="${esc(loginDraft.account)}" placeholder="请输入账号">
      </div>
      <div class="field">
        <label for="login-password" class="required">密码</label>
        <div class="password-wrap">
          <input id="login-password" class="input" type="password" name="password" autocomplete="current-password" required value="${esc(loginDraft.password)}" placeholder="请输入密码">
          <button class="password-toggle" type="button" data-action="toggle-password">显示</button>
        </div>
      </div>
      <div class="login-options">
        <label class="checkbox-label"><input type="checkbox" name="rememberAccount" ${loginRemember ? 'checked' : ''}><span>记住账号</span></label>
        <button class="btn-link" type="button" data-action="forgot-password">忘记密码？</button>
      </div>
      <div class="form-error" data-role="form-error" role="alert"></div>
      <button class="btn btn-primary btn-wide" type="submit">登 录</button>
    </form>
    <div class="auth-demo">
      <div class="hint">演示账号 · 点击即登录（统一密码 Cx@123456）</div>
      <div class="demo-chips">
        ${[
          ['student01', '学生 · 李同学'],
          ['runner03', '代取员 · 王代取'],
          ['station02', '站点员 · 赵站长'],
          ['admin01', '管理员 · 系统管理员'],
        ].map(([account, label]) => `<button class="demo-chip" type="button" data-action="fill-demo" data-account="${esc(account)}">${esc(label)}</button>`).join('')}
      </div>
    </div>`;
}

function registerFormHtml(meta) {
  return `<h2>创建账号</h2>
    <p class="auth-sub">演示环境开放四类角色注册；正式环境建议由管理员统一建号</p>
    <form data-form="register" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="reg-name" class="required">昵称</label>
          <input id="reg-name" class="input" type="text" name="name" maxlength="30" required placeholder="昵称可自取，如：快递小达人">
        </div>
        <div class="field">
          <label for="reg-account" class="required">账号</label>
          <input id="reg-account" class="input" type="text" name="account" maxlength="30" required placeholder="4-30 位字母/数字">
        </div>
        <div class="field">
          <label for="reg-role" class="required">角色</label>
          <select id="reg-role" class="select" name="role" required>${options(meta.roles, '学生')}</select>
        </div>
        <div class="field">
          <label for="reg-phone">手机号</label>
          <input id="reg-phone" class="input" type="tel" name="phone" maxlength="11" placeholder="选填，11 位手机号">
        </div>
        <div class="field">
          <label for="reg-password" class="required">密码</label>
          <input id="reg-password" class="input" type="password" name="password" minlength="8" maxlength="72" required placeholder="至少 8 位">
        </div>
        <div class="field">
          <label for="reg-password2" class="required">确认密码</label>
          <input id="reg-password2" class="input" type="password" name="password2" minlength="8" maxlength="72" required placeholder="再输入一次密码">
        </div>
      </div>
      <div class="form-error" data-role="form-error" role="alert"></div>
      <button class="btn btn-primary btn-wide" type="submit">注册并登录</button>
    </form>`;
}

function openNicknameModal() {
  const current = esc(state.user?.name || '');
  openModal('修改昵称', `<form data-form="nickname" novalidate>
    <div class="field">
      <label for="nickname-input" class="required">新昵称</label>
      <input id="nickname-input" class="input" type="text" name="nickname" maxlength="30" required value="${current}" placeholder="昵称可自取，如：快递小达人">
      <p class="hint">1～30 个字符，可随时修改；会显示在侧栏、顶部、订单与交接记录中。账号和角色不会改变。</p>
    </div>
    <div class="form-error" data-role="form-error" role="alert"></div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">保存昵称</button><button class="btn" type="button" data-action="modal-close">取消</button></div>
  </form>`);
  document.getElementById('nickname-input')?.focus();
}

function loginLandingPath() {
  const wanted = currentPath();
  return allowedPaths().has(wanted) ? wanted : '/dashboard';
}

function restoreLoginPrefs() {
  try {
    const saved = localStorage.getItem('ce_last_account');
    if (saved) {
      loginDraft.account = saved;
      loginDraft.password = DEMO_ACCOUNTS.includes(saved) ? 'Cx@123456' : '';
      loginRemember = true;
    }
  } catch {
    // 浏览器的 localStorage 可能被禁用，不影响默认演示账号。
  }
}

function openForgotPasswordModal() {
  openModal('忘记密码', `
    <div class="inline-note">当前是课程演示版，未接入短信/邮箱找回。请让管理员账号 <strong>admin01</strong> 登录后，在 <strong>用户权限管理 → 编辑</strong> 中为账号设置新密码（密码至少 8 位）。</div>
    <div class="detail-grid">
      <div><span>演示管理员账号</span><strong>admin01</strong></div>
      <div><span>演示管理员密码</span><strong>Cx@123456</strong></div>
    </div>
    <p class="hint">如果是演示数据被改乱，也可以运行 <span class="mono">node scripts/reset-demo.js</span> 恢复初始密码 Cx@123456。</p>
    <div class="form-actions"><button class="btn" type="button" data-action="modal-close">知道了</button></div>
  `);
}

async function renderRoute() {
  if (!state.user) {
    renderLogin();
    return;
  }
  await ensureMeta();
  const seq = ++routeSequence;
  let path = currentPath();
  if (!allowedPaths().has(path)) {
    history.replaceState(null, '', '#/dashboard');
    if (path !== '/dashboard') showToast('当前角色无权访问该页面，已返回工作台');
    path = '/dashboard';
  }
  if (lastRenderedPath !== path) {
    window.scrollTo(0, 0);
    lastRenderedPath = path;
  }
  closeModal();
  document.body.classList.remove('sidebar-open');
  root.innerHTML = shellHtml(path, loadingHtml());
  const renderer = PAGES[path];
  try {
    const html = await renderer(seq);
    if (seq !== routeSequence) return;
    const host = document.getElementById('page-content');
    if (host) host.innerHTML = html;
  } catch (error) {
    if (seq !== routeSequence) return;
    if (error.status === 401) return;
    const host = document.getElementById('page-content');
    if (host) host.innerHTML = errorHtml(error);
  }
}

function statCardsHtml(cards, options = {}) {
  const clickable = options.clickable === true;
  const icons = { awaiting: 'clock', active: 'truck', history: 'clipboard', spent: 'wallet', hall: 'inbox', verify: 'scan', handover: 'swap', settled: 'wallet', pending: 'clock', registered: 'box', waitingHandover: 'swap', waitingVerify: 'scan', handedOver: 'check', users: 'users', orders: 'list', parcels: 'box', pendingSettlement: 'receipt', totalFee: 'receipt', totalRunner: 'wallet', totalPlatform: 'chart', pendingAmount: 'clock' };
  return `<section class="stat-grid">${cards.map((card, index) => {
    const isMoney = String(card.label).includes('元');
    const tag = clickable ? 'button' : 'article';
    const clickAttrs = clickable ? ` type="button" data-action="stat-card" data-key="${esc(card.key)}" title="点击查看相关明细"` : '';
    return `<${tag} class="stat-card${clickable ? ' stat-card-click' : ''}"${clickAttrs}>
      <div>
        <div class="stat-label">${esc(card.label)}</div>
        <div class="stat-value">${isMoney ? cardValue(card) : esc(cardValue(card))}</div>
        <div class="stat-hint">${esc(card.hint || '')}${clickable ? ' · 点击查看' : ''}</div>
      </div>
      <div class="stat-icon tone-${index % 4}">${icon(icons[card.key] || 'chart', 20)}</div>
    </${tag}>`;
  }).join('')}</section>`;
}

function stepsHtml(status, small = false) {
  const labels = ['申请下单', '系统派单', '站点核验', '中转交接', '签收结算'];
  const indexByStatus = { 待派单: 0, 已派单: 1, 待核验: 2, 中转中: 3, 待签收: 4, 已完成: 4, 已取消: -1 };
  const current = indexByStatus[status] ?? -1;
  return `<div class="steps${small ? ' steps-sm' : ''}">
    ${labels.map((label, i) => {
      const done = status === '已完成' || (current >= 0 && i < current);
      const active = status !== '已完成' && i === current;
      return `<div class="step ${done ? 'done' : ''} ${active ? 'current' : ''}">
        <span class="step-dot">${done ? icon('check', 14) : i + 1}</span>
        <span class="step-label">${label}</span>
      </div>`;
    }).join('')}
  </div>`;
}

function progressCard(status, note) {
  return `<section class="card">
    <div class="card-head"><h2>业务流转主线</h2><span class="hint">申请 → 派单 → 核验 → 交接 → 签收</span></div>
    <div class="card-body">${stepsHtml(status)}<p class="step-note">${note}</p></div>
  </section>`;
}

function ordersTable(orders, options = {}) {
  const { showStudent = false } = options;
  if (!orders.length) return `<div class="empty">暂无符合条件的订单</div>`;
  return `<div class="table-wrap"><table class="table">
    <thead><tr>
      <th>订单号</th>${showStudent ? '<th>学生</th>' : ''}<th>包裹单号</th><th>取件站点</th><th>代取员</th><th>费用</th><th>下单时间</th><th>状态</th><th>操作</th>
    </tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td>
      ${showStudent ? `<td>${esc(order.studentName)}</td>` : ''}
      <td class="mono">${esc(order.waybill)}</td>
      <td>${esc(order.station)}</td>
      <td>${esc(order.runnerName || '—')}</td>
      <td class="mono">${money(order.fee)}</td>
      <td class="mono">${shortTime(order.createTime)}</td>
      <td>${statusPill(order.status)}</td>
      <td><button class="btn btn-sm" type="button" data-action="view-order" data-id="${esc(order.id)}">进度</button></td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function billsTable(bills, options = {}) {
  const { showStudent = true, showRunner = true, showAction = false } = options;
  if (!bills.length) return `<div class="empty">暂无结算账单</div>`;
  return `<div class="table-wrap"><table class="table">
    <thead><tr>
      <th>账单号</th><th>订单号</th>${showStudent ? '<th>学生</th>' : ''}${showRunner ? '<th>代取员</th>' : ''}<th class="text-right">订单费用</th><th class="text-right">代取佣金</th><th class="text-right">平台服务费</th><th>状态</th><th>时间</th>${showAction ? '<th>操作</th>' : ''}
    </tr></thead>
    <tbody>${bills.map((bill) => `<tr>
      <td class="mono cell-main">${esc(bill.id)}</td>
      <td class="mono">${esc(bill.orderId)}</td>
      ${showStudent ? `<td>${esc(bill.studentName)}</td>` : ''}
      ${showRunner ? `<td>${esc(bill.runnerName || '—')}</td>` : ''}
      <td class="mono text-right">${money(bill.fee)}</td>
      <td class="mono text-right">${money(bill.runnerShare)}</td>
      <td class="mono text-right">${money(bill.platformFee)}</td>
      <td>${statusPill(bill.status)}</td>
      <td class="mono">${shortTime(bill.createTime)}</td>
      ${showAction ? `<td>${bill.status === '待结算' ? `<button class="btn btn-sm btn-success" type="button" data-action="settle-bill" data-id="${esc(bill.id)}">确认结算</button>` : '<span class="hint">已完结</span>'}</td>` : ''}
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function pageTitle(text, subtitle, right = '') {
  return `<div class="page-title"><div><h1>${esc(text)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>${right}</div>`;
}

/* ---------------- Dashboard ---------------- */

async function renderDashboard() {
  const data = await request('GET', '/api/dashboard');
  const recent = data.recentOrders || [];
  const activeOrder = recent.find((order) => !['已完成', '已取消'].includes(order.status));
  let body = '';
  if (data.role === '学生') {
    body = `<div class="dash-stack">
      ${progressCard(activeOrder?.status || '待派单', activeOrder ? `最近进行中的订单：<button class="btn-link" type="button" data-action="view-order" data-id="${esc(activeOrder.id)}">${esc(activeOrder.id)}</button> · ${esc(activeOrder.status)}。学生发起申请后，由代取员接单并完成站点核验、中转交接，学生凭 6 位取件码签收。` : '当前没有进行中的订单。可以在左侧“发起代取申请”中选择已登记入库的包裹，提交后等待代取员接单。')}
      <section class="card">
        <div class="card-head"><h2>近期订单</h2><button class="btn btn-sm" type="button" data-action="go" data-path="/student/orders">查看全部</button></div>
        ${ordersTable(recent)}
      </section>
    </div>`;
  } else if (data.role === '代取员') {
    body = `<div class="dash-stack">
      ${progressCard(activeOrder?.status || '待派单', activeOrder ? `你当前有进行中的订单 ${esc(activeOrder.id)} · ${esc(activeOrder.status)}。是否接单以接单大厅的实时状态为准；接单成功后请依次完成站点交接核验与配送交接。` : '当前没有你承接的进行中订单。可先到接单大厅查看待派单订单；接单后依次完成站点核验和配送交接。')}
      <section class="card">
        <div class="card-head"><h2>我承接的订单</h2><div class="quick-links"><a class="btn btn-sm" href="#/runner/hall">进入接单大厅</a><a class="btn btn-sm" href="#/runner/verify">待核验任务</a><a class="btn btn-sm" href="#/runner/handover">待交接任务</a></div></div>
        ${ordersTable(recent)}
      </section>
    </div>`;
  } else if (data.role === '站点员') {
    body = `<div class="dash-cols">
      <section class="card">
        <div class="card-head"><h2>待处理站点交接</h2><a class="btn btn-sm" href="#/station/handover">进入交接确认</a></div>
        ${data.recentOrders.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>订单号</th><th>代取员</th><th>收件人 / 宿舍</th><th>状态</th><th>操作</th></tr></thead><tbody>${data.recentOrders.map((order) => `<tr><td class="mono cell-main">${esc(order.id)}</td><td>${esc(order.runnerName || '—')}</td><td>${esc(order.studentName)} · ${esc(order.dorm)}</td><td>${statusPill(order.status)}</td><td><button class="btn btn-sm" type="button" data-action="view-order" data-id="${esc(order.id)}">详情</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">暂无待处理的站点交接订单</div>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>最近到站包裹</h2><a class="btn btn-sm" href="#/station/parcels">进入包裹登记</a></div>
        ${parcelMiniTable(data.recentParcels || [])}
      </section>
    </div>`;
  } else {
    const statusBars = data.statusCounts || {};
    const maxCount = Math.max(1, ...Object.values(statusBars).map(Number));
    body = `<div class="dash-cols">
      <section class="card">
        <div class="card-head"><h2>订单状态分布</h2><span class="hint">全量订单</span></div>
        <div class="bar-list">${(state.meta?.orderStatuses || []).map((status) => `<div class="bar-row"><span>${esc(status)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round((Number(statusBars[status] || 0) / maxCount) * 100)}%"></div></div><span class="bar-count">${Number(statusBars[status] || 0)}</span></div>`).join('')}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>角色与待办</h2><span class="hint">4 类角色统一账号</span></div>
        <div class="tag-cloud">${(state.meta?.roles || []).map((role) => `<span>${esc(role)} · ${Number(data.roleCounts?.[role] || 0)} 人</span>`).join('')}</div>
        <div class="card-body" style="padding-top:0">
          <div class="info-item"><span>待结算代取佣金</span><strong>${money(data.settlement?.pendingRunner)}</strong></div>
          <div class="info-item"><span>待确认平台服务费</span><strong>${money(data.settlement?.pendingPlatform)}</strong></div>
          <div class="quick-links" style="margin-top:12px"><a class="btn btn-sm" href="#/admin/orders">订单总览</a><a class="btn btn-sm" href="#/settlement">费用结算记录</a></div>
        </div>
      </section>
    </div>
    <section class="card" style="margin-bottom:18px">
      <div class="card-head"><h2>最近订单</h2><a class="btn btn-sm" href="#/admin/orders">查看全部</a></div>
      ${ordersTable(recent, { showStudent: true })}
    </section>
    <section class="card">
      <div class="card-head"><h2>最近账单</h2><a class="btn btn-sm" href="#/settlement">进入结算</a></div>
      ${billsTable(data.recentBills || [])}
    </section>`;
  }
  return statCardsHtml(data.cards || [], { clickable: true }) + body;
}

function parcelMiniTable(parcels) {
  if (!parcels.length) return '<div class="empty">暂无包裹记录</div>';
  return `<div class="table-wrap"><table class="table"><thead><tr><th>包裹编号</th><th>快递公司</th><th>快递单号</th><th>状态</th></tr></thead><tbody>${parcels.map((parcel) => `<tr><td class="mono cell-main">${esc(parcel.id)}</td><td>${esc(parcel.courier)}</td><td class="mono">${esc(parcel.waybill)}</td><td>${statusPill(parcel.status)}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------------- Student ---------------- */

async function renderStudentApply() {
  const parcels = await request('GET', '/api/parcels/available');
  pageCache.availableParcels = parcels;
  const meta = state.meta || DEFAULT_META;
  if (applyDraft.parcelId && !parcels.some((parcel) => parcel.id === applyDraft.parcelId)) applyDraft.parcelId = '';
  if (!applyDraft.parcelId && parcels.length) applyDraft.parcelId = parcels[0].id;
  const selected = parcels.find((parcel) => parcel.id === applyDraft.parcelId) || null;
  const phone = applyDraft.phone || state.user.phone || '';
  const dorm = applyDraft.dorm || '';
  const remark = applyDraft.remark || '';
  const feeText = selected ? money(selectedFee(selected)) : '—';
  return `${pageTitle('发起代取申请', '选择站点已登记入库的包裹并填写收件信息，提交后生成待派单订单')}
  <div class="grid-2">
    <section class="card form-panel">
      <h2>提交代取申请</h2>
      ${!parcels.length ? '<div class="inline-note warn">当前没有可申请的已登记包裹。请等待站点员完成包裹登记入库，然后刷新本页。</div>' : ''}
      <form data-form="apply" novalidate>
        <div class="form-grid">
          <div class="field">
            <label for="apply-parcel" class="required">可申请包裹（站点已登记）</label>
            <select id="apply-parcel" class="select" name="parcelId" required data-change="apply-parcel" ${!parcels.length ? 'disabled' : ''}>
              ${parcels.length ? parcels.map((parcel) => `<option value="${esc(parcel.id)}"${parcel.id === applyDraft.parcelId ? ' selected' : ''}>${esc(parcel.waybill)} · ${esc(parcel.courier)} · ${esc(parcel.ptype)}</option>`).join('') : '<option value="">暂无可申请包裹</option>'}
            </select>
          </div>
          <div class="field">
            <label for="apply-station">取件站点 / 包裹类型</label>
            <input id="apply-station" class="input" type="text" readonly value="${esc(selected ? `${selected.station} · ${selected.ptype}` : '—')}">
          </div>
        </div>
        <div id="apply-parcel-summary">${applySummaryHtml(selected)}</div>
        <div class="form-grid">
          <div class="field">
            <label for="apply-name">收件人姓名</label>
            <input id="apply-name" class="input" type="text" readonly value="${esc(state.user.name)}">
          </div>
          <div class="field">
            <label for="apply-phone" class="required">联系电话</label>
            <input id="apply-phone" class="input" type="tel" name="phone" maxlength="11" required value="${esc(phone)}" placeholder="11 位手机号" data-input="apply-phone">
          </div>
          <div class="field">
            <label for="apply-dorm" class="required">宿舍 / 楼栋房号</label>
            <input id="apply-dorm" class="input" type="text" name="dorm" maxlength="40" required value="${esc(dorm)}" placeholder="如：12栋305" data-input="apply-dorm">
          </div>
          <div class="field">
            <label for="apply-remark">备注（选填）</label>
            <input id="apply-remark" class="input" type="text" name="remark" maxlength="100" value="${esc(remark)}" placeholder="大件 / 易碎 / 放门口等" data-input="apply-remark">
          </div>
        </div>
        <div class="form-error" data-role="form-error" role="alert"></div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit" ${!parcels.length ? 'disabled' : ''}>提交申请并生成订单</button>
          <button class="btn" type="button" data-action="refresh-apply">刷新可申请包裹</button>
          <span class="hint">费用由服务端按包裹件型自动计算，提交后不可修改金额</span>
        </div>
      </form>
    </section>
    <div class="side-stack">
      <section class="card">
        <div class="card-head"><h2>费用规则</h2><span class="hint">按件型固定单价</span></div>
        <div class="card-body" style="padding-top:10px">
          <ul class="rule-list">
            ${(meta.feeRules || DEFAULT_META.feeRules).map((rule) => `<li><span>${esc(rule.ptype)}</span><strong>${money(rule.fee)} / 单</strong></li>`).join('')}
          </ul>
          <div class="info-item" style="margin-top:8px;border-top:1px dashed var(--line-soft);padding-top:12px"><span>平台服务费</span><strong>每单 ${money(0.6)}–${money(0.8)}</strong></div>
          <div class="info-item"><span>代取员佣金</span><strong>订单费用 − 平台服务费</strong></div>
          <div class="info-item"><span>当前包裹费用</span><strong class="mono" id="apply-fee-text" style="color:var(--primary)">${feeText}</strong></div>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h2>流转提示</h2></div>
        <div class="card-body">
          <ol class="numbered-list">
            <li>提交后系统生成待派单订单，代取员在接单大厅接单。</li>
            <li>代取员到站后由站点员确认交接，再进入代取员的“包裹领取核验”。</li>
            <li>包裹送达后系统生成 6 位取件码，通过站内通知推送给下单学生。</li>
            <li>学生输入取件码签收后订单完成，系统自动生成待结算账单。</li>
          </ol>
        </div>
      </section>
    </div>
  </div>`;
}

function selectedFee(parcel) {
  return Number(state.meta?.feeRules?.find((rule) => rule.ptype === parcel.ptype)?.fee ?? ({ 小件: 3, 中件: 3.5, 大件: 4, 易碎品: 4 }[parcel.ptype] || 0));
}

function applySummaryHtml(parcel) {
  if (!parcel) return '<div class="parcel-summary"><div><span>快递公司</span><strong>—</strong></div><div><span>取件站点</span><strong>—</strong></div><div><span>包裹类型</span><strong>—</strong></div><div><span>代取费用</span><strong class="fee">—</strong></div></div>';
  return `<div class="parcel-summary">
    <div><span>快递公司</span><strong>${esc(parcel.courier)}</strong></div>
    <div><span>取件站点</span><strong>${esc(parcel.station)}</strong></div>
    <div><span>包裹类型</span><strong>${esc(parcel.ptype)}</strong></div>
    <div><span>代取费用</span><strong class="fee">${money(selectedFee(parcel))}</strong></div>
  </div>`;
}

async function renderStudentOrders() {
  const f = filters.studentOrders;
  const orders = await request('GET', `/api/orders${queryString({ scope: 'my', status: f.status, keyword: f.keyword })}`);
  const filtersForm = `<form class="filter-bar" data-form="student-orders-filter">
    <select class="select" name="status" aria-label="按状态筛选">${options(['进行中', '历史订单', ...(state.meta?.orderStatuses || DEFAULT_META.orderStatuses)], f.status, '全部状态')}</select>
    <input class="input grow" type="search" name="keyword" value="${esc(f.keyword)}" placeholder="搜索订单号 / 包裹单号" aria-label="搜索订单">
    <button class="btn" type="submit">${icon('search', 15)}筛选</button>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="studentOrders">重置</button>
  </form>`;
  const rows = orders.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>订单号</th><th>包裹单号</th><th>站点</th><th>代取员</th><th>下单时间</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td>
      <td class="mono">${esc(order.waybill)}</td>
      <td>${esc(order.station)}</td>
      <td>${esc(order.runnerName || '—')}</td>
      <td class="mono">${shortTime(order.createTime)}</td>
      <td>${statusPill(order.status)}</td>
      <td><div class="actions">
        <button class="btn btn-sm" type="button" data-action="view-order" data-id="${esc(order.id)}">进度</button>
        ${order.status === '待派单' ? `<button class="btn btn-sm btn-danger" type="button" data-action="cancel-order" data-id="${esc(order.id)}">取消</button>` : ''}
        ${order.status === '待签收' ? '<a class="btn btn-sm btn-success" href="#/student/pickup">去签收</a>' : ''}
      </div></td>
    </tr>`).join('')}</tbody>
  </table></div>` : `<div class="empty"><strong>暂无代取订单</strong>可以前往“发起代取申请”提交第一笔需求。</div>`;
  return `${pageTitle('我的订单', '按账号范围展示本人订单；仅待派单订单可取消')}${filtersForm}
    <section class="card"><div class="card-head"><h2>我的代取订单</h2><span class="hint">共 ${orders.length} 单</span></div>${rows}</section>`;
}

function pickupTable(orders) {
  if (!orders.length) return '<div class="empty">暂无待签收包裹</div>';
  return `<div class="table-wrap"><table class="table"><thead><tr><th>订单号</th><th>包裹单号</th><th>代取员</th><th>时间</th><th>状态</th></tr></thead><tbody>${orders.map((order) => `<tr><td class="mono cell-main">${esc(order.id)}</td><td class="mono">${esc(order.waybill)}</td><td>${esc(order.runnerName || '—')}</td><td class="mono">${shortTime(order.createTime)}</td><td>${statusPill(order.status)}</td></tr>`).join('')}</tbody></table></div>`;
}

async function renderStudentPickup() {
  const pending = await request('GET', '/api/orders?scope=my&status=待签收');
  const hasOrders = pending.length > 0;
  const optionsHtml = hasOrders ? pending.map((order) => `<option value="${esc(order.id)}">${esc(order.id)} · ${esc(order.waybill)}</option>`).join('') : '<option value="">暂无待签收订单</option>';
  return `${pageTitle('取件码签收', '取件码由代取员送达交接时生成，并通过站内通知推送至下单学生')}
    <div class="grid-2 grid-equal">
      <section class="card form-panel">
        <h2>取件码核验签收</h2>
        <form data-form="pickup" novalidate>
          <div class="field">
            <label for="pickup-order">待签收订单</label>
            <select id="pickup-order" class="select" name="orderId" ${!hasOrders ? 'disabled' : ''}>${optionsHtml}</select>
          </div>
          <div class="field">
            <label for="pickup-code" class="required">取件码</label>
            <input id="pickup-code" class="input mono" type="text" name="pickupCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" ${!hasOrders ? 'disabled' : ''} placeholder="输入 6 位取件码">
          </div>
          <div class="form-error" data-role="form-error" role="alert"></div>
          <button class="btn btn-primary btn-wide" type="submit" ${!hasOrders ? 'disabled' : ''}>核验并签收</button>
        </form>
        <p class="hint" style="margin:14px 0 0">演示提示：可在左侧“消息通知”查看送达通知中的 6 位取件码。验证码错误时输入框会保留原值，便于核对后重试。</p>
        ${hasOrders ? '' : '<div class="inline-note warn" style="margin-top:14px">当前暂无待签收订单。请等待代取员完成配送交接，系统会通过消息通知提醒你。</div>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>待签收清单</h2><span class="hint">${pending.length} 单待签收</span></div>
        ${pickupTable(pending)}
      </section>
    </div>`;
}

/* ---------------- Notices ---------------- */

async function renderNotices() {
  const data = await request('GET', '/api/notices');
  state.unread = data.unread;
  syncBell();
  const items = data.items || [];
  const list = items.length ? `<div class="notice-list">${items.map((notice) => `<button class="notice-row ${notice.isRead ? 'is-read' : ''}" type="button" data-action="read-notice" data-id="${notice.id}">
    <span class="notice-icon" data-type="${esc(notice.type)}">${esc(notice.type)}</span>
    <span class="notice-main"><span class="notice-title">${esc(notice.title)}</span><span class="notice-time">${esc(fullTime(notice.time))}</span></span>
    <span class="notice-status">${notice.isRead ? '<span class="pill pill-neutral">已读</span>' : '<span class="pill pill-danger">未读</span>'}</span>
  </button>`).join('')}</div><div class="notice-credit">点击未读消息可标记为已读；已读状态按当前账号独立保存。</div>` : '<div class="empty"><strong>暂无消息通知</strong>订单接单、站点交接、送达取件码和结算都会有提醒。</div>';
  return `${pageTitle('消息通知', '按当前账号展示订单、派单、交接、结算与系统通知')}
    <section class="card">
      <div class="card-head"><h2>消息通知中心</h2><button class="btn" type="button" data-action="read-all-notices" ${data.unread === 0 ? 'disabled' : ''}>全部标为已读</button></div>
      ${list}
    </section>`;
}

/* ---------------- Runner ---------------- */

async function renderRunnerHall() {
  const f = filters.hall;
  const orders = await request('GET', `/api/orders${queryString({ scope: 'hall', keyword: f.keyword, station: f.station })}`);
  const filterHtml = `<form class="filter-bar" data-form="hall-filter">
    <input class="input grow" type="search" name="keyword" value="${esc(f.keyword)}" placeholder="搜索订单号 / 包裹单号" aria-label="搜索待派单订单">
    <select class="select" name="station" aria-label="按站点筛选">${options(state.meta?.stations || DEFAULT_META.stations, f.station, '全部站点')}</select>
    <button class="btn" type="submit">${icon('search', 15)}搜索</button>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="hall">重置</button>
  </form>`;
  const table = orders.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>订单号</th><th>学生</th><th>宿舍</th><th>包裹单号</th><th>取件站点</th><th>费用</th><th>时间</th><th>操作</th></tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td><td>${esc(order.studentName)}</td><td>${esc(order.dorm)}</td>
      <td class="mono">${esc(order.waybill)}</td><td>${esc(order.station)}</td><td class="mono">${money(order.fee)}</td><td class="mono">${shortTime(order.createTime)}</td>
      <td><button class="btn btn-sm btn-primary" type="button" data-action="accept-order" data-id="${esc(order.id)}">接单</button></td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>大厅暂无待派单订单</strong>可以稍后刷新，或切换站点筛选查看其他站点。</div>';
  return `${pageTitle('接单大厅（派单）', '查看待派单订单并接单；同一订单只会分配给一名代取员')}${filterHtml}
    <section class="card"><div class="card-head"><h2>待派单大厅</h2><span class="hint">点击“接单”后订单将分配给当前代取员</span></div>${table}</section>`;
}

async function openVerifyModal(orderId) {
  try {
    const order = await request('GET', `/api/orders/${encodeURIComponent(orderId)}`);
    if (!order) return;
    openModal(`包裹领取核验 · ${order.id}`, `<form data-form="verify" novalidate>
      <input type="hidden" name="orderId" value="${esc(order.id)}">
      <div class="inline-note">请核对快递面单与订单信息一致，并输入站点员提供的 6 位核验码。核验码也会出现在你的消息通知中。</div>
      <div class="detail-grid">
        <div><span>订单号</span><strong class="mono">${esc(order.id)}</strong></div>
        <div><span>取件站点</span><strong>${esc(order.station)}</strong></div>
        <div><span>收件人 / 宿舍</span><strong>${esc(order.studentName)} · ${esc(order.dorm)}</strong></div>
        <div><span>包裹单号</span><strong class="mono">${esc(order.waybill)}</strong></div>
      </div>
      <div class="field"><label for="verify-waybill" class="required">快递单号</label><input id="verify-waybill" class="input mono" type="text" name="waybill" required value="${esc(order.waybill)}" placeholder="输入或扫描快递单号"></div>
      <div class="field"><label for="verify-code" class="required">站点核验码</label><input id="verify-code" class="input mono" type="text" name="verifyCode" inputmode="numeric" maxlength="6" required autocomplete="off" placeholder="输入 6 位核验码"></div>
      <div class="form-error" data-role="form-error" role="alert"></div>
      <div class="form-actions"><button class="btn btn-primary" type="submit">核对一致，确认领取</button><button class="btn" type="button" data-action="modal-close">取消</button></div>
    </form>`, { wide: false });
    document.getElementById('verify-code')?.focus();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function renderRunnerVerify() {
  const orders = await request('GET', '/api/orders?scope=verify');
  const table = orders.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>订单号</th><th>包裹单号</th><th>站点</th><th>收件人 / 宿舍</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td><td class="mono">${esc(order.waybill)}</td><td>${esc(order.station)}</td>
      <td>${esc(order.studentName)} · ${esc(order.dorm)}</td><td>${statusPill(order.status)}</td>
      <td>${order.status === '待核验' ? `<button class="btn btn-sm btn-primary" type="button" data-action="open-verify" data-id="${esc(order.id)}">核验领取</button>` : `<button class="btn btn-sm" type="button" disabled title="请等待站点员确认交接">待站点交接</button>`}</td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>暂无待核验包裹</strong>请先到接单大厅接单，或等待站点员在“站点交接确认”中完成交接。</div>';
  return `${pageTitle('包裹领取核验', '站点员确认交接后，输入快递单号与核验码领取包裹；单号或核验码不一致均会拦截')}
    <div class="inline-note">到站后请核对包裹面单单号与订单一致；核验码由站点员在工作台当面提供，也可在“消息通知”中查看。</div>
    <section class="card"><div class="card-head"><h2>包裹领取核验</h2><span class="hint">核验通过后订单进入“中转中”</span></div>${table}</section>`;
}

async function renderRunnerHandover() {
  const orders = await request('GET', '/api/orders?scope=handover');
  const table = orders.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>订单号</th><th>包裹单号</th><th>收件人 / 宿舍</th><th>取件站点</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td><td class="mono">${esc(order.waybill)}</td><td>${esc(order.studentName)} · ${esc(order.dorm)}</td><td>${esc(order.station)}</td><td>${statusPill(order.status)}</td>
      <td><button class="btn btn-sm btn-success" type="button" data-action="deliver-order" data-id="${esc(order.id)}">送达交接确认</button></td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>暂无待配送交接包裹</strong>请先完成“包裹领取核验”，包裹领取成功后才会进入中转交接。</div>';
  return `${pageTitle('中转交接', '送达宿舍后确认交接，系统生成 6 位取件码并通知学生')}
    <div class="inline-note">送达交接后订单将变为“待签收”，学生可在“取件码签收”页面凭码完成签收，签收后系统自动生成结算账单。</div>
    <section class="card"><div class="card-head"><h2>中转配送交接</h2><span class="hint">送达宿舍交接后系统生成取件码并推送学生</span></div>${table}</section>`;
}

function settleStatCards(summary) {
  const cards = [
    { key: 'settled', label: '已结算佣金(元)', value: summary.settled, hint: '已入账佣金' },
    { key: 'pending', label: '待结算佣金(元)', value: summary.pending, hint: '等待管理员确认' },
    { key: 'accepted', label: '累计接单', value: summary.accepted, hint: '非取消订单总数' },
    { key: 'completed', label: '完成订单', value: summary.completed, hint: '已签收订单数' },
  ];
  return statCardsHtml(cards);
}

async function renderRunnerSettle() {
  const [bills, dashboard] = await Promise.all([request('GET', '/api/bills?scope=mine'), request('GET', '/api/dashboard')]);
  return `${pageTitle('我的结算', '账单由订单费用、代取佣金与平台服务费构成；佣金 = 订单费用 − 平台服务费')}
    ${settleStatCards(dashboard.settlement || { settled: 0, pending: 0, accepted: 0, completed: 0 })}
    <section class="card"><div class="card-head"><h2>佣金明细</h2><span class="hint">共 ${bills.length} 条账单</span></div>${billsTable(bills, { showStudent: true, showRunner: false })}</section>`;
}

/* ---------------- Station ---------------- */

async function renderStationParcels() {
  const isStation = state.user.role === '站点员';
  const f = filters.parcels;
  const parcels = await request('GET', `/api/parcels${queryString({ status: f.status, station: f.station, keyword: f.keyword })}`);
  const filterHtml = `<form class="filter-bar" data-form="parcels-filter">
    <select class="select" name="status" aria-label="按包裹状态筛选">${options(state.meta?.parcelStatuses || DEFAULT_META.parcelStatuses, f.status, '全部状态')}</select>
    <select class="select" name="station" aria-label="按站点筛选">${options(state.meta?.stations || DEFAULT_META.stations, f.station, '全部站点')}</select>
    <input class="input grow" type="search" name="keyword" value="${esc(f.keyword)}" placeholder="搜索包裹编号 / 快递单号" aria-label="搜索包裹">
    <button class="btn" type="submit">${icon('search', 15)}筛选</button>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="parcels">重置</button>
  </form>`;
  const rows = parcels.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>包裹编号</th><th>快递公司</th><th>快递单号</th><th>所属站点</th><th>类型</th><th>到站时间</th><th>状态</th><th>关联订单</th></tr></thead>
    <tbody>${parcels.map((parcel) => `<tr>
      <td class="mono cell-main">${esc(parcel.id)}</td><td>${esc(parcel.courier)}</td><td class="mono">${esc(parcel.waybill)}</td><td>${esc(parcel.station)}</td><td>${esc(parcel.ptype)}</td><td class="mono">${shortTime(parcel.arriveTime)}</td><td>${statusPill(parcel.status)}</td>
      <td>${parcel.orderId ? `<button class="btn btn-sm" type="button" data-action="view-order" data-id="${esc(parcel.orderId)}">${esc(parcel.orderId)}</button>` : '<span class="hint">—</span>'}</td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>暂无包裹记录</strong>可以调整筛选条件，或等待站点员登记新包裹。</div>';
  const top = isStation ? `<div class="grid-2">
    <section class="card form-panel">
      <h2>包裹录入登记</h2>
      <form data-form="parcel-create" novalidate>
        <div class="form-grid">
          <div class="field"><label for="parcel-courier" class="required">快递公司</label><select id="parcel-courier" class="select" name="courier" required>${options(COURIERS, '顺丰速运')}</select></div>
          <div class="field"><label for="parcel-waybill" class="required">快递单号</label><input id="parcel-waybill" class="input mono" type="text" name="waybill" maxlength="30" required placeholder="如 SF13800002021"></div>
          <div class="field"><label for="parcel-station" class="required">所属站点</label><select id="parcel-station" class="select" name="station" required>${options(state.meta?.stations || DEFAULT_META.stations, '东校区菜鸟驿站')}</select></div>
          <div class="field"><label for="parcel-ptype" class="required">包裹类型</label><select id="parcel-ptype" class="select" name="ptype" required>${options(state.meta?.parcelTypes || DEFAULT_META.parcelTypes, '小件')}</select></div>
        </div>
        <div class="form-error" data-role="form-error" role="alert"></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">登记入库</button><span class="hint">登记后包裹状态为“已登记”，学生即可申请代取</span></div>
      </form>
    </section>
    <div class="side-stack">
      <section class="card"><div class="card-head"><h2>登记说明</h2></div><div class="card-body"><ol class="numbered-list"><li>包裹到站后扫码或录入快递单号完成登记，同一单号不可重复登记。</li><li>系统生成包裹编号并写入包裹台账，状态置为“已登记”。</li><li>学生申请代取后，订单按件型自动计算费用，进入接单大厅。</li><li>代取员接单后，到“站点交接确认”完成双端交接。</li></ol></div></section>
      <section class="card"><div class="card-head"><h2>件型与计价</h2></div><div class="card-body" style="padding-top:10px"><ul class="rule-list">${(state.meta?.feeRules || DEFAULT_META.feeRules).map((rule) => `<li><span>${esc(rule.ptype)}</span><strong>${money(rule.fee)} / 单</strong></li>`).join('')}</ul></div></section>
    </div>
  </div>` : `<div class="inline-note">当前为管理员只读视图：可查看与筛选全站包裹台账，但不能新增登记或修改包裹信息。</div>`;
  return `${pageTitle(isStation ? '包裹录入登记' : '包裹台账', isStation ? '站点员登记到站包裹，学生才能从可申请包裹中选择并下单' : '管理员查看全站包裹入库与状态台账')}
    ${top}${filterHtml}
    <section class="card" style="${isStation ? '' : 'margin-top:14px'}"><div class="card-head"><h2>${isStation ? '包裹台账' : '全站包裹台账'}</h2><span class="hint">共 ${parcels.length} 件</span></div>${rows}</section>`;
}

async function renderStationHandover() {
  const orders = await request('GET', '/api/orders?scope=station');
  const rows = orders.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>订单号</th><th>包裹单号</th><th>代取员</th><th>收件人 / 宿舍</th><th>状态</th><th>核验码</th><th>操作</th></tr></thead>
    <tbody>${orders.map((order) => `<tr>
      <td class="mono cell-main">${esc(order.id)}</td><td class="mono">${esc(order.waybill)}</td><td>${esc(order.runnerName || '—')}</td><td>${esc(order.studentName)} · ${esc(order.dorm)}</td><td>${statusPill(order.status)}</td>
      <td>${order.status === '待核验' && order.verifyCode ? `<span class="code-box">${esc(order.verifyCode)}</span>` : '<span class="hint">—</span>'}</td>
      <td>${order.status === '已派单' ? `<button class="btn btn-sm btn-success" type="button" data-action="station-confirm" data-id="${esc(order.id)}">确认交接给代取员</button>` : `<button class="btn btn-sm" type="button" data-action="show-code" data-code="${esc(order.verifyCode || '')}" data-id="${esc(order.id)}">查看核验码</button>`}</td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>暂无待交接包裹</strong>等待代取员在接单大厅接单后，这里会出现“已派单”的订单。</div>';
  return `${pageTitle('站点交接确认', '核对包裹单号、收件信息与代取员身份后确认交接，并把 6 位核验码告知代取员')}
    <div class="inline-note">确认后订单状态变为“待核验”、包裹状态变为“已交接”；代取员输入核验码后才能将订单推进到“中转中”。</div>
    <section class="card"><div class="card-head"><h2>站点交接确认</h2><span class="hint">已完成站点交接的订单核验码展示在列表中</span></div>${rows}</section>`;
}

/* ---------------- Admin ---------------- */

async function renderAdminUsers() {
  const f = filters.users;
  const users = await request('GET', `/api/users${queryString({ role: f.role, keyword: f.keyword })}`);
  pageCache.users = users;
  const filterHtml = `<form class="filter-bar" data-form="users-filter">
    <select class="select" name="role" aria-label="按角色筛选">${options(state.meta?.roles || DEFAULT_META.roles, f.role, '全部角色')}</select>
    <input class="input grow" type="search" name="keyword" value="${esc(f.keyword)}" placeholder="搜索昵称 / 账号 / 手机号" aria-label="搜索用户">
    <button class="btn" type="submit">${icon('search', 15)}筛选</button>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="users">重置</button>
    <button class="btn btn-primary" type="button" data-action="user-new" style="margin-left:auto">${icon('plus', 15)}新增用户</button>
  </form>`;
  const rows = users.length ? `<div class="table-wrap"><table class="table">
    <thead><tr><th>编号</th><th>昵称</th><th>账号</th><th>角色</th><th>电话</th><th>注册时间</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>${users.map((user) => `<tr>
      <td class="mono">U${String(user.id).padStart(3, '0')}</td><td class="cell-main">${esc(user.name)}</td><td class="mono">${esc(user.account)}</td><td>${rolePill(user.role)}</td><td class="mono">${esc(maskPhone(user.phone))}</td><td class="mono">${dateOnly(user.createTime)}</td><td>${statusPill(user.status)}</td>
      <td><div class="actions"><button class="btn btn-sm" type="button" data-action="user-edit" data-id="${user.id}">编辑</button>${user.id === state.user.id ? '<button class="btn btn-sm" type="button" disabled title="不能停用当前登录的管理员账号">当前账号</button>' : `<button class="btn btn-sm ${user.status === '正常' ? 'btn-danger' : 'btn-success'}" type="button" data-action="user-toggle" data-id="${user.id}">${user.status === '正常' ? '停用' : '启用'}</button>`}</div></td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty"><strong>暂无符合条件的用户</strong>可以调整角色或搜索关键词后重试。</div>';
  return `${pageTitle('用户权限管理', '四类角色统一账号；停用账号不可登录但历史订单与交接记录保留')}${filterHtml}
    <section class="card"><div class="card-head"><h2>账号与角色权限</h2><span class="hint">共 ${users.length} 个账号</span></div>${rows}</section>`;
}

async function renderAdminOrders() {
  const f = filters.adminOrders;
  const orders = await request('GET', `/api/orders${queryString({ scope: 'all', status: f.status, keyword: f.keyword })}`);
  const filterHtml = `<form class="filter-bar" data-form="admin-orders-filter">
    <select class="select" name="status" aria-label="按状态筛选">${options(state.meta?.orderStatuses || DEFAULT_META.orderStatuses, f.status, '全部状态')}</select>
    <input class="input grow" type="search" name="keyword" value="${esc(f.keyword)}" placeholder="搜索订单号 / 包裹单号 / 学生" aria-label="搜索订单">
    <button class="btn" type="submit">${icon('search', 15)}筛选</button>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="adminOrders">重置</button>
  </form>`;
  return `${pageTitle('订单总览', '管理员只读查看全量订单，可按状态或关键词筛选')}${filterHtml}
    <section class="card"><div class="card-head"><h2>全部代取订单</h2><span class="hint">共 ${orders.length} 单</span></div>${ordersTable(orders, { showStudent: true })}</section>`;
}

function computeBillSummary(bills) {
  return {
    totalFee: bills.reduce((sum, bill) => sum + Number(bill.fee || 0), 0),
    totalRunner: bills.reduce((sum, bill) => sum + Number(bill.runnerShare || 0), 0),
    totalPlatform: bills.reduce((sum, bill) => sum + Number(bill.platformFee || 0), 0),
    pendingAmount: bills.filter((bill) => bill.status === '待结算').reduce((sum, bill) => sum + Number(bill.fee || 0), 0),
  };
}

async function renderAdminSettlement() {
  const f = filters.bills;
  const allBills = await request('GET', '/api/bills?scope=all');
  const bills = f.status ? allBills.filter((bill) => bill.status === f.status) : allBills;
  const summary = computeBillSummary(allBills);
  const cards = [
    { key: 'totalFee', label: '累计订单金额(元)', value: summary.totalFee, hint: '全部账单订单费用' },
    { key: 'totalRunner', label: '代取员佣金(元)', value: summary.totalRunner, hint: '订单费用 − 平台服务费' },
    { key: 'totalPlatform', label: '平台服务费(元)', value: summary.totalPlatform, hint: '20% 抽成，0.6–0.8 元/单' },
    { key: 'pendingAmount', label: '待结算金额(元)', value: summary.pendingAmount, hint: '状态为待结算的账单费用' },
  ];
  const filterHtml = `<div class="filter-bar" style="margin-bottom:14px">
    <select class="select" aria-label="按账单状态筛选" data-change="bill-status">${options(state.meta?.billStatuses || DEFAULT_META.billStatuses, f.status, '全部状态')}</select>
    <button class="btn btn-link" type="button" data-action="reset-filter" data-filter="bills">重置</button>
    <span class="hint" style="margin-left:auto">共 ${allBills.length} 张账单，筛选后 ${bills.length} 张</span>
    <button class="btn btn-primary" type="button" data-action="generate-bills">${icon('receipt', 15)}生成结算单</button>
  </div>`;
  return `${pageTitle('费用结算记录', '对全站账单进行对账：学生签收后自动生成待结算账单，管理员确认后变为已结算')}${statCardsHtml(cards)}${filterHtml}
    <section class="card"><div class="card-head"><h2>结算账单记录</h2><span class="hint">确认结算后账单状态置为“已结算”，并通知代取员</span></div>${billsTable(bills, { showAction: true })}</section>`;
}

/* ---------------- Modals ---------------- */

function openModal(title, bodyHtml, options = {}) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop">
    <section class="modal ${options.wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button class="modal-close" type="button" data-action="modal-close" aria-label="关闭">×</button></div>
      <div class="modal-body">${bodyHtml}</div>
    </section>
  </div>`;
  document.body.classList.add('modal-open');
}

function closeModal() {
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function orderTimelineHtml(order) {
  const events = [];
  if (order.createTime) events.push({ time: order.createTime, text: '学生提交代取申请，订单进入待派单' });
  if (order.dispatch) events.push({ time: order.dispatch.time, text: `代取员${order.dispatch.runnerName}接单，订单进入已派单` });
  for (const handover of order.handovers || []) {
    events.push({ time: handover.time, text: `${handover.type}：${handover.fromName} → ${handover.toName}${handover.remark ? `（${handover.remark}）` : ''}` });
  }
  if (order.completeTime) events.push({ time: order.completeTime, text: `学生凭取件码签收，订单完成${order.bill ? `，账单 ${order.bill.id} 已生成` : ''}` });
  events.sort((a, b) => String(a.time).localeCompare(String(b.time)));
  if (!events.length) return '<div class="empty">暂无流转记录</div>';
  return `<div class="timeline">${events.map((event) => `<div class="timeline-item"><div><span>${esc(event.text)}</span><span class="timeline-time">${esc(fullTime(event.time))}</span></div></div>`).join('')}</div>`;
}

async function openOrderModal(orderId) {
  try {
    const order = await request('GET', `/api/orders/${encodeURIComponent(orderId)}`);
    const amountNote = order.bill ? `<div class="info-item"><span>账单状态</span><strong>${statusPill(order.bill.status)}</strong></div>` : '';
    openModal(`订单详情 · ${order.id}`, `
      <div style="display:flex;align-items:center;gap:10px"><span class="pill pill-info">${esc(order.status)}</span><span class="hint">${esc(order.station)}</span></div>
      ${stepsHtml(order.status, true)}
      <div class="detail-grid">
        <div><span>学生 / 收件人</span><strong>${esc(order.studentName)} · ${esc(maskPhone(order.phone))}</strong></div>
        <div><span>包裹单号</span><strong class="mono">${esc(order.waybill)}</strong></div>
        <div><span>快递公司 / 类型</span><strong>${esc(order.courier)} · ${esc(order.ptype)}</strong></div>
        <div><span>宿舍 / 楼栋房号</span><strong>${esc(order.dorm)}</strong></div>
        <div><span>代取员</span><strong>${esc(order.runnerName || '待分配')}</strong></div>
        <div><span>订单费用</span><strong class="mono">${money(order.fee)}</strong></div>
        <div><span>下单时间</span><strong class="mono">${esc(fullTime(order.createTime))}</strong></div>
        <div><span>完成时间</span><strong class="mono">${esc(fullTime(order.completeTime))}</strong></div>
        ${order.pickupCode ? `<div><span>取件码</span><strong class="mono" style="color:var(--primary);font-size:16px">${esc(order.pickupCode)}</strong></div>` : ''}
        <div><span>备注</span><strong>${esc(order.remark || '—')}</strong></div>
      </div>
      ${amountNote}
      <div style="margin-top:16px"><strong style="font-size:13px">流转记录</strong>${orderTimelineHtml(order)}</div>
      <div class="modal-footer" style="padding:16px 0 0"><button class="btn" type="button" data-action="modal-close">关闭</button></div>
    `, { wide: true });
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function openCodeModal(orderId, code) {
  openModal(`站点交接核验码 · ${orderId}`, `<div class="inline-note">请将核验码口头告知取件的代取员，并核对其身份与包裹单号；核验码同时会发送到代取员的消息通知。</div>
    <div style="text-align:center;padding:18px 0"><div class="hint">6 位核验码</div><div class="mono" style="font-size:38px;font-weight:700;letter-spacing:8px;color:var(--primary)">${esc(code)}</div></div>
    <div class="modal-footer" style="padding:0"><button class="btn" type="button" data-action="modal-close">知道了</button></div>`);
}

function openUserModal(userId) {
  const editing = userId != null;
  const user = editing ? pageCache.users.find((item) => Number(item.id) === Number(userId)) : null;
  if (editing && !user) {
    showToast('用户信息已变化，请刷新后重试', 'error');
    return;
  }
  const meta = state.meta || DEFAULT_META;
  const roles = meta.roles || DEFAULT_META.roles;
  openModal(editing ? `编辑用户 · ${user.name}` : '新增用户', `<form data-form="user-save" novalidate>
    <input type="hidden" name="userId" value="${editing ? user.id : ''}">
    <div class="form-grid">
<div class="field"><label for="user-name" class="required">昵称</label><input id="user-name" class="input" type="text" name="name" maxlength="30" required value="${esc(editing ? user.name : '')}" placeholder="请输入昵称"></div>
      ${editing ? `<div class="field"><label>账号</label><input class="input" type="text" value="${esc(user.account)}" disabled></div>` : `<div class="field"><label for="user-account" class="required">账号</label><input id="user-account" class="input" type="text" name="account" maxlength="30" required placeholder="4-30 位字母/数字"></div>`}
      <div class="field"><label for="user-role" class="required">角色</label><select id="user-role" class="select" name="role" required>${options(roles, editing ? user.role : '学生')}</select></div>
      <div class="field"><label for="user-phone">手机号</label><input id="user-phone" class="input" type="tel" name="phone" maxlength="11" value="${esc(editing ? (user.phone || '') : '')}" placeholder="选填，11 位手机号"></div>
      ${editing ? `<div class="field"><label for="user-status">账号状态</label><select id="user-status" class="select" name="status">${options(['正常', '停用'], user.status)}</select></div>` : ''}
      <div class="field ${editing ? 'span-2' : ''}"><label for="user-password" ${editing ? '' : 'class="required"'}>${editing ? '重置密码（选填）' : '初始密码'}</label><input id="user-password" class="input" type="password" name="password" minlength="8" maxlength="72" ${editing ? '' : 'required'} placeholder="至少 8 位；编辑时留空表示不修改"></div>
    </div>
    <div class="form-error" data-role="form-error" role="alert"></div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${editing ? '保存修改' : '创建用户'}</button><button class="btn" type="button" data-action="modal-close">取消</button></div>
  </form>`);
}

/* ---------------- Event handling ---------------- */

async function handleSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.form;
  const submit = form.querySelector('button[type="submit"]');

  if (type === 'login') {
    const account = form.elements.account.value.trim();
    const password = form.elements.password.value;
    loginDraft = { account, password };
    if (!account || !password) return setFormError(form, '请输入账号和密码');
    setFormError(form, '');
    setBusy(submit, true, '登录中…');
    try {
      const data = await request('POST', '/api/auth/login', { account, password });
      state.user = data.user;
      state.unread = data.unreadNotices;
      loginRemember = form.elements.rememberAccount ? form.elements.rememberAccount.checked : true;
      try {
        if (loginRemember) localStorage.setItem('ce_last_account', account);
        else localStorage.removeItem('ce_last_account');
      } catch {
        // localStorage 不可用时不影响登录。
      }
      showToast(`登录成功，欢迎 ${data.user.name}`);
      go(loginLandingPath());
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'register') {
    const read = (name) => form.elements[name]?.value ?? '';
    const data = {
      name: read('name').trim(),
      account: read('account').trim(),
      phone: read('phone').trim(),
      role: read('role'),
      password: read('password'),
    };
    if (!data.name || !data.account || !data.password) return setFormError(form, '请填写昵称、账号和密码');
    if (data.password.length < 8) return setFormError(form, '密码长度至少为 8 位');
    if (data.password !== read('password2')) return setFormError(form, '两次输入的密码不一致');
    setFormError(form, '');
    setBusy(submit, true, '注册中…');
    try {
      const result = await request('POST', '/api/auth/register', data);
      state.user = result.user;
      state.unread = result.unreadNotices;
      loginRemember = true;
      loginDraft = { account: data.account, password: '' };
      try { localStorage.setItem('ce_last_account', data.account); } catch { /* ignore */ }
      showToast('注册成功，已登录');
      go(loginLandingPath());
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'nickname') {
    const nickname = form.elements.nickname.value.trim();
    if (!nickname) return setFormError(form, '请输入昵称');
    setFormError(form, '');
    setBusy(submit, true, '保存中…');
    try {
      const result = await request('PATCH', '/api/auth/nickname', { nickname });
      state.user = result.user;
      closeModal();
      showToast('昵称已更新');
      await renderRoute();
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'apply') {
    const payload = {
      parcelId: form.elements.parcelId.value,
      phone: form.elements.phone.value.trim(),
      dorm: form.elements.dorm.value.trim(),
      remark: form.elements.remark.value.trim(),
    };
    if (!payload.parcelId) return setFormError(form, '请选择可申请的包裹');
    if (!payload.phone || !payload.dorm) return setFormError(form, '请填写联系电话和宿舍 / 楼栋房号');
    setFormError(form, '');
    setBusy(submit, true, '提交中…');
    try {
      const order = await request('POST', '/api/orders', payload);
      showToast(`订单 ${order.id} 已提交，等待系统派单`);
      applyDraft = { parcelId: '', dorm: '', remark: '', phone: '' };
      go('/student/orders');
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'pickup') {
    const orderId = form.elements.orderId.value;
    const pickupCode = form.elements.pickupCode.value.trim();
    if (!orderId) return setFormError(form, '当前无待签收订单');
    if (!/^\d{6}$/.test(pickupCode)) return setFormError(form, '请输入 6 位取件码');
    setFormError(form, '');
    setBusy(submit, true, '核验中…');
    try {
      await request('POST', `/api/orders/${encodeURIComponent(orderId)}/sign`, { pickupCode });
      showToast('取件码正确，签收成功，账单已生成');
      await renderRoute();
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'parcel-create') {
    const payload = {
      courier: form.elements.courier.value,
      waybill: form.elements.waybill.value.trim(),
      station: form.elements.station.value,
      ptype: form.elements.ptype.value,
    };
    if (!payload.waybill) return setFormError(form, '请输入快递单号');
    setFormError(form, '');
    setBusy(submit, true, '登记中…');
    try {
      await request('POST', '/api/parcels', payload);
      showToast('包裹登记入库成功');
      await renderRoute();
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'verify') {
    const orderId = form.elements.orderId.value;
    const body = { waybill: form.elements.waybill.value.trim(), verifyCode: form.elements.verifyCode.value.trim() };
    if (!body.waybill) return setFormError(form, '请输入快递单号');
    if (!/^\d{6}$/.test(body.verifyCode)) return setFormError(form, '请输入 6 位站点核验码');
    setFormError(form, '');
    setBusy(submit, true, '核验中…');
    try {
      await request('POST', `/api/orders/${encodeURIComponent(orderId)}/verify`, body);
      closeModal();
      showToast('核验通过，包裹已转入配送环节');
      clearFilter('hall');
      go('/runner/handover');
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'user-save') {
    const editing = Boolean(form.elements.userId.value);
    const payload = {
      name: form.elements.name.value.trim(),
      phone: form.elements.phone.value.trim(),
      role: form.elements.role.value,
    };
    if (form.elements.status) payload.status = form.elements.status.value;
    const newPassword = form.elements.password.value;
    if (!editing) payload.account = form.elements.account.value.trim();
    if (!payload.name) return setFormError(form, '请输入昵称');
    if (!editing && !payload.account) return setFormError(form, '请输入账号');
    if (!editing && newPassword.length < 8) return setFormError(form, '初始密码至少为 8 位');
    if (newPassword && newPassword.length < 8) return setFormError(form, '密码至少为 8 位');
    if (newPassword) payload.password = newPassword;
    setFormError(form, '');
    setBusy(submit, true, '保存中…');
    try {
      if (editing) await request('PATCH', `/api/users/${form.elements.userId.value}`, payload);
      else await request('POST', '/api/users', payload);
      closeModal();
      showToast(editing ? '用户资料已保存' : '用户已创建');
      await renderRoute();
    } catch (error) {
      setFormError(form, error.message);
    } finally {
      setBusy(submit, false);
    }
    return;
  }

  if (type === 'student-orders-filter') {
    filters.studentOrders = { status: form.elements.status.value, keyword: form.elements.keyword.value.trim() };
    await renderRoute();
    return;
  }
  if (type === 'hall-filter') {
    filters.hall = { keyword: form.elements.keyword.value.trim(), station: form.elements.station.value };
    await renderRoute();
    return;
  }
  if (type === 'admin-orders-filter') {
    filters.adminOrders = { status: form.elements.status.value, keyword: form.elements.keyword.value.trim() };
    await renderRoute();
    return;
  }
  if (type === 'users-filter') {
    filters.users = { role: form.elements.role.value, keyword: form.elements.keyword.value.trim() };
    await renderRoute();
    return;
  }
  if (type === 'parcels-filter') {
    filters.parcels = { status: form.elements.status.value, station: form.elements.station.value, keyword: form.elements.keyword.value.trim() };
    await renderRoute();
    return;
  }
}

function clearFilter(key) {
  if (!filters[key]) return;
  for (const field of Object.keys(filters[key])) filters[key][field] = '';
}

function openStatCard(key) {
  const role = state.user.role;
  if (role === '学生') {
    const status = { awaiting: '待派单', active: '进行中', history: '历史订单', spent: '已完成' }[key];
    if (!status) return;
    filters.studentOrders = { status, keyword: '' };
    go('/student/orders');
    return;
  }
  if (role === '代取员') {
    const path = { hall: '/runner/hall', verify: '/runner/verify', handover: '/runner/handover', settled: '/runner/settle' }[key];
    if (path) go(path);
    return;
  }
  if (role === '站点员') {
    if (key === 'registered' || key === 'handedOver') {
      filters.parcels = { status: key === 'registered' ? '已登记' : '已交接', station: '', keyword: '' };
      go('/station/parcels');
    } else if (key === 'waitingHandover' || key === 'waitingVerify') {
      go('/station/handover');
    }
    return;
  }
  if (role === '管理员') {
    if (key === 'users') go('/admin/users');
    else if (key === 'orders') go('/admin/orders');
    else if (key === 'parcels') go('/station/parcels');
    else if (key === 'pendingSettlement') {
      filters.bills = { status: '待结算' };
      go('/settlement');
    }
  }
}

async function handleClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === 'modal-backdrop' && event.target !== actionEl) return;

  if (action === 'modal-backdrop' || action === 'modal-close') {
    closeModal();
    return;
  }
  if (action === 'retry') {
    await renderRoute();
    return;
  }
  if (action === 'stat-card') {
    openStatCard(actionEl.dataset.key);
    return;
  }
  if (action === 'toggle-menu') {
    if (window.matchMedia('(max-width: 760px)').matches) document.body.classList.toggle('sidebar-open');
    else document.body.classList.toggle('sidebar-collapsed');
    return;
  }
  if (action === 'close-sidebar') {
    document.body.classList.remove('sidebar-open');
    return;
  }
  if (action === 'logout') {
    try {
      await request('POST', '/api/auth/logout', {}, { noAuthReset: true });
    } catch {
      // 即使服务端未响应也清除本地登录态。
    }
    state.user = null;
    state.unread = 0;
    lastRenderedPath = '';
    loginTab = 'login';
    closeModal();
    history.replaceState(null, '', '#/dashboard');
    showToast('已退出登录');
    renderLogin();
    return;
  }
  if (action === 'switch-auth-tab') {
    loginTab = actionEl.dataset.tab === 'register' ? 'register' : 'login';
    renderLogin();
    return;
  }
  if (action === 'forgot-password') {
    openForgotPasswordModal();
    return;
  }
  if (action === 'fill-demo') {
    const account = actionEl.dataset.account || 'student01';
    const accountInput = document.getElementById('login-account');
    const passwordInput = document.getElementById('login-password');
    if (accountInput) accountInput.value = account;
    if (passwordInput) passwordInput.value = 'Cx@123456';
    loginDraft = { account, password: 'Cx@123456' };
    const loginForm = document.querySelector('form[data-form="login"]');
    if (loginForm) loginForm.requestSubmit();
    return;
  }
  if (action === 'toggle-password') {
    const input = actionEl.closest('.password-wrap')?.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    actionEl.textContent = show ? '隐藏' : '显示';
    return;
  }
  if (action === 'edit-nickname') {
    openNicknameModal();
    return;
  }
  if (action === 'view-order') {
    await openOrderModal(actionEl.dataset.id);
    return;
  }
  if (action === 'cancel-order') {
    const id = actionEl.dataset.id;
    if (!window.confirm(`确定取消订单 ${id} 吗？仅待派单订单可以取消。`)) return;
    setBusy(actionEl, true, '取消中…');
    try {
      await request('POST', `/api/orders/${encodeURIComponent(id)}/cancel`, {});
      showToast('订单已取消');
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusy(actionEl, false);
    }
    return;
  }
  if (action === 'accept-order') {
    const id = actionEl.dataset.id;
    setBusy(actionEl, true, '接单中…');
    try {
      await request('POST', `/api/orders/${encodeURIComponent(id)}/accept`, {});
      showToast('接单成功，请前往站点完成交接核验');
      clearFilter('hall');
      go('/runner/verify');
    } catch (error) {
      showToast(error.message, 'error');
      await renderRoute();
    }
    return;
  }
  if (action === 'open-verify') {
    await openVerifyModal(actionEl.dataset.id);
    return;
  }
  if (action === 'deliver-order') {
    const id = actionEl.dataset.id;
    if (!window.confirm(`确认订单 ${id} 已送达并完成配送交接吗？确认后系统将生成 6 位取件码。`)) return;
    setBusy(actionEl, true, '确认中…');
    try {
      await request('POST', `/api/orders/${encodeURIComponent(id)}/deliver`, {});
      showToast('交接完成，已生成取件码并通知学生');
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
      await renderRoute();
    }
    return;
  }
  if (action === 'station-confirm') {
    const id = actionEl.dataset.id;
    if (!window.confirm(`确认将订单 ${id} 的包裹交接给该代取员吗？`)) return;
    setBusy(actionEl, true, '确认中…');
    try {
      const order = await request('POST', `/api/orders/${encodeURIComponent(id)}/station-confirm`, {});
      showToast('站点交接确认完成');
      await renderRoute();
      if (order.verifyCode) openCodeModal(order.id, order.verifyCode);
    } catch (error) {
      showToast(error.message, 'error');
      await renderRoute();
    }
    return;
  }
  if (action === 'show-code') {
    openCodeModal(actionEl.dataset.id, actionEl.dataset.code);
    return;
  }
  if (action === 'settle-bill') {
    const id = actionEl.dataset.id;
    if (!window.confirm(`确认结算账单 ${id} 吗？确认后代取员佣金将标记为已结算。`)) return;
    setBusy(actionEl, true, '结算中…');
    try {
      await request('POST', `/api/bills/${encodeURIComponent(id)}/settle`, {});
      showToast('账单已确认结算');
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusy(actionEl, false);
    }
    return;
  }
  if (action === 'generate-bills') {
    setBusy(actionEl, true, '生成中…');
    try {
      const result = await request('POST', '/api/bills/generate', {});
      showToast(result.created > 0 ? `已补生成 ${result.created} 张结算单` : '没有待补生成的结算单');
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusy(actionEl, false);
    }
    return;
  }
  if (action === 'user-new') {
    openUserModal(null);
    return;
  }
  if (action === 'user-edit') {
    openUserModal(Number(actionEl.dataset.id));
    return;
  }
  if (action === 'user-toggle') {
    const user = pageCache.users.find((item) => Number(item.id) === Number(actionEl.dataset.id));
    if (!user) return;
    const nextStatus = user.status === '正常' ? '停用' : '正常';
    if (!window.confirm(`确定将用户 ${user.name} 的状态改为“${nextStatus}”吗？`)) return;
    setBusy(actionEl, true, '保存中…');
    try {
      await request('PATCH', `/api/users/${user.id}`, { status: nextStatus });
      showToast(`用户 ${user.name} 已${nextStatus === '正常' ? '启用' : '停用'}`);
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusy(actionEl, false);
    }
    return;
  }
  if (action === 'read-notice') {
    const id = Number(actionEl.dataset.id);
    if (actionEl.classList.contains('is-read')) return;
    try {
      await request('POST', `/api/notices/${id}/read`, {});
      await refreshMe();
      syncBell();
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    }
    return;
  }
  if (action === 'read-all-notices') {
    setBusy(actionEl, true, '标记中…');
    try {
      await request('POST', '/api/notices/read-all', {});
      await refreshMe();
      syncBell();
      showToast('已全部标为已读');
      await renderRoute();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setBusy(actionEl, false);
    }
    return;
  }
  if (action === 'refresh-apply') {
    await renderRoute();
    return;
  }
  if (action === 'reset-filter') {
    clearFilter(actionEl.dataset.filter);
    await renderRoute();
    return;
  }
  if (action === 'go') {
    if (actionEl.dataset.path) go(actionEl.dataset.path);
    return;
  }
}

function handleChange(event) {
  const target = event.target;
  if (target.matches('[data-change="apply-parcel"]')) {
    applyDraft.parcelId = target.value;
    const parcel = pageCache.availableParcels.find((item) => item.id === target.value);
    const summary = document.getElementById('apply-parcel-summary');
    const feeText = document.getElementById('apply-fee-text');
    const stationText = document.getElementById('apply-station');
    if (summary) summary.innerHTML = applySummaryHtml(parcel || null);
    if (feeText) feeText.textContent = parcel ? money(selectedFee(parcel)) : '—';
    if (stationText) stationText.value = parcel ? `${parcel.station} · ${parcel.ptype}` : '—';
    return;
  }
  if (target.matches('[data-change="bill-status"]')) {
    filters.bills.status = target.value;
    renderRoute();
  }
}

function handleInput(event) {
  const target = event.target;
  if (target.dataset.input === 'apply-phone') applyDraft.phone = target.value;
  if (target.dataset.input === 'apply-dorm') applyDraft.dorm = target.value;
  if (target.dataset.input === 'apply-remark') applyDraft.remark = target.value;
}

function handleKeyDown(event) {
  if (event.key === 'Escape' && modalRoot.innerHTML) closeModal();
}

const PAGES = {
  '/dashboard': renderDashboard,
  '/student/apply': renderStudentApply,
  '/student/orders': renderStudentOrders,
  '/student/pickup': renderStudentPickup,
  '/notice': renderNotices,
  '/runner/hall': renderRunnerHall,
  '/runner/verify': renderRunnerVerify,
  '/runner/handover': renderRunnerHandover,
  '/runner/settle': renderRunnerSettle,
  '/station/parcels': renderStationParcels,
  '/station/handover': renderStationHandover,
  '/admin/users': renderAdminUsers,
  '/admin/orders': renderAdminOrders,
  '/settlement': renderAdminSettlement,
};

async function boot() {
  window.addEventListener('hashchange', () => {
    renderRoute();
  });
  document.addEventListener('click', (event) => {
    handleClick(event).catch((error) => showToast(error.message || '操作失败', 'error'));
  });
  document.addEventListener('submit', (event) => {
    handleSubmit(event).catch((error) => showToast(error.message || '操作失败', 'error'));
  });
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  document.addEventListener('keydown', handleKeyDown);
  await ensureMeta();
  try {
    const session = await request('GET', '/api/auth/session', undefined, { noAuthReset: true });
    state.user = session.user;
    state.unread = session.unreadNotices;
  } catch {
    state.user = null;
  }
  if (state.user) await renderRoute();
  else {
    restoreLoginPrefs();
    if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/dashboard');
    renderLogin();
  }
}

boot().catch((error) => {
  root.innerHTML = `<div class="boot-screen"><div class="boot-mark">!</div><p>${esc(error.message || '应用启动失败')}</p><a class="btn" href="/">重新加载</a></div>`;
});
