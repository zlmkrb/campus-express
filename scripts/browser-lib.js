import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.dirname(__dirname);

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export function findBrowser() {
  for (const candidate of EDGE_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('未找到 Edge/Chrome。请设置 EDGE_PATH 环境变量后重试。');
}

async function poll(fn, timeout = 30000, interval = 120) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await delay(interval);
  }
  throw lastError || new Error(`等待超时（${timeout}ms）`);
}

export function startIsolatedServer(extraEnv = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-express-e2e-'));
  const dbPath = path.join(tmpDir, 'e2e.db');
  const port = Number(extraEnv.PORT || 3300 + Math.floor(Math.random() * 500));
  const logs = [];
  const child = spawn(process.execPath, ['server.js'], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DB_PATH: dbPath,
      APP_SECRET: 'browser-test-secret',
      SEED_DEMO: '1',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (chunk) => logs.push(chunk.toString('utf8')));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString('utf8')));
  const baseUrl = `http://127.0.0.1:${port}`;

  return poll(async () => {
    if (child.exitCode !== null) {
      throw new Error(`服务提前退出：\n${logs.join('')}`);
    }
    const response = await fetch(`${baseUrl}/api/health`);
    return response.ok;
  }, 60000, 250)
    .then(() => ({
      baseUrl,
      port,
      child,
      logs,
      tmpDir,
      dbPath,
      async stop() {
        if (child.exitCode === null) {
          child.kill('SIGTERM');
          await Promise.race([
            new Promise((resolve) => child.once('exit', resolve)),
            delay(3000),
          ]);
          if (child.exitCode === null) child.kill();
        }
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {
          // Windows 偶尔会延迟释放文件锁；保留临时目录不影响结果。
        }
      },
    }))
    .catch((error) => {
      child.kill();
      throw error;
    });
}

export class CdpClient {
  constructor(webSocketUrl) {
    this.ws = new WebSocket(webSocketUrl);
    this.id = 0;
    this.pending = new Map();
    this.waiters = new Map();
    this.events = [];
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(message.error.message || 'CDP 调用失败'));
        else pending.resolve(message.result);
      } else if (message.method) {
        this.events.push(message);
        const queue = this.waiters.get(message.method);
        if (queue?.length) {
          const waiter = queue.shift();
          clearTimeout(waiter.timer);
          waiter.resolve(message.params);
        }
      }
    });
    this.ws.addEventListener('error', () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('CDP WebSocket 错误'));
      }
      this.pending.clear();
    });
  }

  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return this;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', () => reject(new Error('无法连接浏览器调试端口')), { once: true });
    });
    return this;
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP 调用超时：${method}`));
      }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(method, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const queue = this.waiters.get(method) || [];
      const waiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = queue.indexOf(waiter);
          if (index >= 0) queue.splice(index, 1);
          reject(new Error(`等待事件超时：${method}`));
        }, timeout),
      };
      queue.push(waiter);
      this.waiters.set(method, queue);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

export async function launchBrowser(options = {}) {
  const browserPath = options.browserPath || findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-express-edge-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--window-size=1500,1050',
    'about:blank',
  ];
  const child = spawn(browserPath, args, { stdio: 'ignore', windowsHide: true });
  try {
    const portFile = path.join(userDataDir, 'DevToolsActivePort');
    await poll(() => fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').trim().includes('\n'), 30000, 150);
    const [port, browserPathSuffix] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    const list = await poll(async () => {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const pages = await response.json();
      return pages.find((page) => page.type === 'page') || null;
    }, 15000, 150);
    const cdp = await new CdpClient(list.webSocketDebuggerUrl).open();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    const info = await fetch(`http://127.0.0.1:${port}/json/version`).then((response) => response.json());
    return {
      child,
      port: Number(port),
      cdp,
      browser: info.Browser,
      userAgent: info['User-Agent'],
      async setViewport(width, height, mobile = false) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile,
          screenWidth: width,
          screenHeight: height,
        });
      },
      async navigate(url) {
        await cdp.send('Page.navigate', { url });
        await waitFor(() => evaluate(cdp, 'document.readyState').then((value) => value === 'complete'), 20000, 120);
      },
      async screenshot(filePath) {
        const result = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, Buffer.from(result.data, 'base64'));
      },
      async close() {
        cdp.close();
        child.kill();
        await delay(300);
        try {
          fs.rmSync(userDataDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      },
    };
  } catch (error) {
    child.kill();
    throw error;
  }
}

export async function waitFor(condition, timeout = 15000, interval = 120) {
  return poll(async () => {
    if (typeof condition === 'function') return condition();
    throw new Error('condition 必须为函数');
  }, timeout, interval);
}

export async function evaluate(cdp, expression, options = {}) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: options.awaitPromise !== false,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || '页面脚本执行失败');
  }
  return result.result?.value;
}

export async function waitForExpression(cdp, expression, timeout = 15000) {
  return poll(() => evaluate(cdp, `Boolean(${expression})`), timeout, 120);
}

export async function clickSelector(cdp, selector) {
  await evaluate(cdp, `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('找不到元素 ${selector.replace(/'/g, "\\'")}'); el.click(); return true; })()`);
}

export async function currentPageText(cdp) {
  return evaluate(cdp, 'document.body.innerText');
}

export function pageErrors(browser) {
  return browser.cdp.events
    .filter((event) => event.method === 'Runtime.exceptionThrown' || (event.method === 'Log.entryAdded' && event.params.entry.level === 'error'))
    .map((event) => event.params.exceptionDetails?.exception?.description || event.params.exceptionDetails?.text || event.params.entry?.text || '页面错误');
}
