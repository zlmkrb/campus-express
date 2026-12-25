import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bearerToken,
  issueToken,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  verifyToken,
} from './auth.js';
import { BILL_STATUSES, DORMS, FEE_BY_PTYPE, PARCEL_STATUSES, ROLES, STATIONS } from './constants.js';
import { getDashboard } from './dashboard.js';
import { openDatabase } from './db.js';
import { AppError, badRequest, forbidden, notFound, unauthorized } from './errors.js';
import { generateMissingBills, listBills, settleBill } from './bills.js';
import { countUnreadNotices, listNotices, markAllNoticesRead, markNoticeRead } from './notices.js';
import { createOrder, getOrderDetail, listOrders, acceptOrder, cancelOrder, deliverOrder, signOrder, stationConfirmOrder, verifyOrder } from './orders.js';
import { createParcel, listAvailableParcels, listParcels } from './parcels.js';
import { seedDemoData } from './seed.js';
import { authenticate, createUser, listUsers, toPublicUser, updateOwnNickname, updateUser } from './users.js';
import { assertRole } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
}

function sendJson(res, status, body) {
  const raw = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(raw),
    'Cache-Control': 'no-store',
  });
  res.end(raw);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_048_576) {
      throw new AppError(413, '请求内容过大', 'PAYLOAD_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw badRequest('请求数据不是有效的 JSON');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('请求数据格式不正确');
  }
  return body;
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function getAuthUser(req, db, secret) {
  const token = bearerToken(req);
  if (!token) throw unauthorized('请先登录');
  const payload = verifyToken(token, secret);
  const row = db.prepare('SELECT * FROM user WHERE user_id = ?').get(payload.uid);
  if (!row) throw unauthorized('登录已失效，请重新登录');
  if (row.status !== '正常') throw forbidden('账号已停用，请联系管理员');
  return toPublicUser(row);
}

function metaPayload() {
  return {
    roles: ROLES,
    stations: STATIONS,
    dorms: DORMS,
    parcelTypes: Object.keys(FEE_BY_PTYPE),
    orderStatuses: ['待派单', '已派单', '待核验', '中转中', '待签收', '已完成', '已取消'],
    parcelStatuses: PARCEL_STATUSES,
    billStatuses: BILL_STATUSES,
    feeRules: Object.entries(FEE_BY_PTYPE).map(([ptype, fee]) => {
      const platformFee = Math.min(0.8, Math.max(0.6, Math.round(fee * 20) / 100));
      return { ptype, fee, platformFee, runnerShare: Number((fee - platformFee).toFixed(2)) };
    }),
    version: '1.0.0',
  };
}

function decodeId(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw badRequest('路径参数不合法');
  }
}

async function handleApi(req, res, url, db, secret) {
  const method = req.method || 'GET';
  const pathname = url.pathname;

  if (method === 'GET' && pathname === '/api/health') {
    db.prepare('SELECT 1').get();
    return sendJson(res, 200, { ok: true, data: { status: 'ok', time: new Date().toISOString() } });
  }
  if (method === 'GET' && pathname === '/api/meta') {
    return sendJson(res, 200, { ok: true, data: metaPayload() });
  }
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJson(req);
    const user = createUser(db, body);
    const token = issueToken(user.id, secret);
    setSessionCookie(res, token);
    return sendJson(res, 201, { ok: true, data: { user, token, unreadNotices: 0 } });
  }
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJson(req);
    const user = authenticate(db, body.account, body.password);
    const token = issueToken(user.id, secret);
    setSessionCookie(res, token);
    return sendJson(res, 200, {
      ok: true,
      data: { user, token, unreadNotices: countUnreadNotices(db, user.id) },
    });
  }
  if (method === 'POST' && pathname === '/api/auth/logout') {
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true, data: { loggedOut: true } });
  }
  if (method === 'GET' && pathname === '/api/auth/session') {
    try {
      const current = getAuthUser(req, db, secret);
      return sendJson(res, 200, {
        ok: true,
        data: { user: current, unreadNotices: countUnreadNotices(db, current.id) },
      });
    } catch {
      return sendJson(res, 200, { ok: true, data: { user: null, unreadNotices: 0 } });
    }
  }

  const user = getAuthUser(req, db, secret);

  if (method === 'GET' && pathname === '/api/auth/me') {
    return sendJson(res, 200, {
      ok: true,
      data: { user, unreadNotices: countUnreadNotices(db, user.id) },
    });
  }
  if (method === 'PATCH' && pathname === '/api/auth/nickname') {
    const body = await readJson(req);
    const updated = updateOwnNickname(db, user, body);
    return sendJson(res, 200, { ok: true, data: { user: updated } });
  }

  if (method === 'GET' && pathname === '/api/dashboard') {
    return sendJson(res, 200, { ok: true, data: getDashboard(db, user, secret) });
  }

  if (pathname === '/api/users' && method === 'GET') {
    assertRole(user, ['管理员'], '仅管理员可管理用户');
    return sendJson(res, 200, {
      ok: true,
      data: listUsers(db, { role: url.searchParams.get('role') || '', keyword: url.searchParams.get('keyword') || '' }),
    });
  }
  if (pathname === '/api/users' && method === 'POST') {
    assertRole(user, ['管理员'], '仅管理员可新增用户');
    const body = await readJson(req);
    return sendJson(res, 201, { ok: true, data: createUser(db, body) });
  }
  {
    const match = pathname.match(/^\/api\/users\/(\d+)$/);
    if (match && method === 'PATCH') {
      assertRole(user, ['管理员'], '仅管理员可管理用户');
      const body = await readJson(req);
      return sendJson(res, 200, { ok: true, data: updateUser(db, user, Number(match[1]), body) });
    }
  }

  if (pathname === '/api/parcels/available' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: listAvailableParcels(db, url.searchParams.get('keyword') || ''),
    });
  }
  if (pathname === '/api/parcels' && method === 'GET') {
    assertRole(user, ['站点员', '管理员'], '仅站点员与管理员可查看包裹台账');
    return sendJson(res, 200, {
      ok: true,
      data: listParcels(db, {
        status: url.searchParams.get('status') || '',
        station: url.searchParams.get('station') || '',
        keyword: url.searchParams.get('keyword') || '',
      }),
    });
  }
  if (pathname === '/api/parcels' && method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 201, { ok: true, data: createParcel(db, user, body) });
  }

  if (pathname === '/api/orders' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: listOrders(
        db,
        user,
        {
          scope: url.searchParams.get('scope') || '',
          status: url.searchParams.get('status') || '',
          station: url.searchParams.get('station') || '',
          keyword: url.searchParams.get('keyword') || '',
        },
        secret,
      ),
    });
  }
  if (pathname === '/api/orders' && method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 201, { ok: true, data: createOrder(db, user, body, secret) });
  }
  {
    const match = pathname.match(/^\/api\/orders\/([^/]+)$/);
    if (match && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        data: getOrderDetail(db, user, decodeId(match[1]), secret),
      });
    }
  }
  {
    const match = pathname.match(/^\/api\/orders\/([^/]+)\/(cancel|accept|station-confirm|verify|deliver|sign)$/);
    if (match && method === 'POST') {
      const orderId = decodeId(match[1]);
      const action = match[2];
      const body = await readJson(req);
      let data;
      if (action === 'cancel') data = cancelOrder(db, user, orderId, secret);
      else if (action === 'accept') data = acceptOrder(db, user, orderId, secret);
      else if (action === 'station-confirm') data = stationConfirmOrder(db, user, orderId, secret);
      else if (action === 'verify') data = verifyOrder(db, user, orderId, body, secret);
      else if (action === 'deliver') data = deliverOrder(db, user, orderId, secret);
      else data = signOrder(db, user, orderId, body, secret);
      return sendJson(res, 200, { ok: true, data });
    }
  }

  if (pathname === '/api/bills' && method === 'GET') {
    assertRole(user, ['代取员', '管理员'], '仅代取员与管理员可查看账单');
    return sendJson(res, 200, {
      ok: true,
      data: listBills(db, user, {
        scope: url.searchParams.get('scope') || '',
        status: url.searchParams.get('status') || '',
        keyword: url.searchParams.get('keyword') || '',
      }),
    });
  }
  if (pathname === '/api/bills/generate' && method === 'POST') {
    assertRole(user, ['管理员'], '仅管理员可生成结算单');
    return sendJson(res, 200, { ok: true, data: generateMissingBills(db, user) });
  }
  {
    const match = pathname.match(/^\/api\/bills\/([^/]+)\/settle$/);
    if (match && method === 'POST') {
      assertRole(user, ['管理员'], '仅管理员可确认结算');
      return sendJson(res, 200, {
        ok: true,
        data: settleBill(db, user, decodeId(match[1])),
      });
    }
  }

  if (pathname === '/api/notices' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: { items: listNotices(db, user.id), unread: countUnreadNotices(db, user.id) },
    });
  }
  if (pathname === '/api/notices/read-all' && method === 'POST') {
    return sendJson(res, 200, { ok: true, data: markAllNoticesRead(db, user.id) });
  }
  {
    const match = pathname.match(/^\/api\/notices\/(\d+)\/read$/);
    if (match && method === 'POST') {
      return sendJson(res, 200, {
        ok: true,
        data: markNoticeRead(db, user.id, Number(match[1])),
      });
    }
  }

  throw notFound('接口不存在');
}

function serveStatic(req, res, pathname) {
  if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
    throw new AppError(405, '不支持的请求方法', 'METHOD_NOT_ALLOWED');
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    throw badRequest('路径不合法');
  }
  let relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  let target = path.resolve(PUBLIC_DIR, relative);
  if (target !== PUBLIC_DIR && !target.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    throw forbidden('禁止访问');
  }
  let stat = fs.existsSync(target) ? fs.statSync(target) : null;
  if (!stat) {
    if (!path.extname(relative)) {
      target = path.join(PUBLIC_DIR, 'index.html');
      stat = fs.statSync(target);
    } else {
      throw notFound('资源不存在');
    }
  }
  if (stat.isDirectory()) {
    target = path.join(target, 'index.html');
    stat = fs.statSync(target);
  }
  const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'no-cache',
  });
  if ((req.method || 'GET') === 'HEAD') return res.end();
  fs.createReadStream(target).pipe(res);
  return 200;
}

/**
 * @param {object} options
 * @param {string} [options.dbPath] SQLite 文件；测试可传 :memory:
 * @param {object} [options.db] 已打开的 DatabaseSync，方便测试复用
 * @param {string} options.secret 会话签名与核验码派生密钥
 * @param {boolean} [options.seedDemo] 空库时是否写入演示数据
 * @param {Function} [options.logger]
 */
export function createApp(options = {}) {
  const db = options.db || openDatabase(options.dbPath || ':memory:');
  const secret = options.secret || 'local-development-secret';
  let seeded = false;
  if (options.seedDemo) {
    const count = Number(db.prepare('SELECT COUNT(*) AS c FROM user').get().c);
    if (count === 0) {
      seedDemoData(db, secret);
      seeded = true;
    }
  }
  const logger = typeof options.logger === 'function' ? options.logger : () => {};

  const server = http.createServer((req, res) => {
    const started = Date.now();
    applySecurityHeaders(res);
    const url = new URL(req.url || '/', 'http://localhost');
    const finish = () => logger({ method: req.method, path: url.pathname, status: res.statusCode, ms: Date.now() - started });
    (async () => {
      try {
        if (url.pathname.startsWith('/api/')) {
          await handleApi(req, res, url, db, secret);
        } else {
          serveStatic(req, res, url.pathname);
        }
      } catch (error) {
        if (res.headersSent) {
          res.destroy();
          return;
        }
        if (error instanceof AppError) {
          sendJson(res, error.status, { ok: false, error: { code: error.code, message: error.message } });
        } else {
          console.error('[campus-express] 未处理异常:', error);
          sendJson(res, 500, { ok: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误，请稍后重试' } });
        }
      } finally {
        finish();
      }
    })();
  });
  server.seeded = seeded;
  return { server, db, secret };
}

export { PUBLIC_DIR };
