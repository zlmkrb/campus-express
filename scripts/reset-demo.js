import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDatabase, closeDatabase } from '../src/db.js';
import { resetDemoData } from '../src/seed.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataDir = path.join(root, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DB_PATH || path.join(dataDir, 'campus-express.db');
let secret = process.env.APP_SECRET || '';
if (!secret) {
  const secretPath = path.join(dataDir, '.secret');
  if (fs.existsSync(secretPath)) secret = fs.readFileSync(secretPath, 'utf8').trim();
  else {
    secret = randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, secret, { encoding: 'utf8', mode: 0o600 });
  }
}

const db = openDatabase(dbPath);
const summary = resetDemoData(db, secret);
closeDatabase(db);
console.log('演示数据已重置：');
console.log(`  用户 ${summary.users} 个 / 包裹 ${summary.parcels} 件 / 订单 ${summary.orders} 单`);
console.log(`  默认密码：${summary.password}`);
console.log(`  数据库：${dbPath}`);
