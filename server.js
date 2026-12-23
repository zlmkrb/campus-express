#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/app.js';
import { closeDatabase } from './src/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

function loadOrCreateSecret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  const secretPath = path.join(dataDir, '.secret');
  if (fs.existsSync(secretPath)) return fs.readFileSync(secretPath, 'utf8').trim();
  const secret = randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, secret, { encoding: 'utf8', mode: 0o600 });
  return secret;
}

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const dbPath = process.env.DB_PATH || path.join(dataDir, 'campus-express.db');
const secret = loadOrCreateSecret();

const app = createApp({
  dbPath,
  secret,
  seedDemo: process.env.SEED_DEMO !== '0',
  logger: (entry) => {
    console.log(`${new Date().toISOString()} ${entry.method} ${entry.path} ${entry.status} ${entry.ms}ms`);
  },
});

app.server.listen(port, host, () => {
  console.log('');
  console.log('  校园快递代取管理系统  Campus Express');
  console.log(`  本地访问： http://localhost:${port}`);
  console.log(`  监听地址：${host}:${port}（如需手机局域网访问，可设置 HOST=0.0.0.0）`);
  console.log(`  数据库：${dbPath}`);
  if (app.seeded) console.log('  已自动写入演示数据，默认密码：Cx@123456');
  console.log('  演示账号：student01 / runner03 / station02 / admin01');
  console.log('  按 Ctrl+C 停止服务');
  console.log('');
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n收到 ${signal}，正在关闭服务…`);
  app.server.close(() => {
    closeDatabase(app.db);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
