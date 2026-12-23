import { createApp } from '../src/app.js';

export const TEST_SECRET = 'campus-express-test-secret';
export const DEMO_PASSWORD = 'Cx@123456';

export async function startSeededApp() {
  const app = createApp({ dbPath: ':memory:', secret: TEST_SECRET, seedDemo: true });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  async function api(method, path, options = {}) {
    const headers = {};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: response.status, body, headers: response.headers };
  }

  async function login(account, password = DEMO_PASSWORD) {
    const result = await api('POST', '/api/auth/login', { body: { account, password } });
    if (result.status !== 200) {
      throw new Error(`登录失败 ${account}: ${JSON.stringify(result.body)}`);
    }
    return result.body.data.token;
  }

  async function close() {
    app.server.closeAllConnections();
    await new Promise((resolve) => app.server.close(resolve));
    app.db.close();
  }

  return { app, db: app.db, baseUrl, api, login, close };
}
