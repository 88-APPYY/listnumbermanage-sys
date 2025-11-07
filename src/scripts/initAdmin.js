'use strict';

require('dotenv').config();
const bcrypt = require('bcrypt');
const { getPool } = require('../modules/db');

async function main() {
  const username = process.env.ADMIN_INIT_USERNAME || 'admin';
  const password = process.env.ADMIN_INIT_PASSWORD || 'admin123';

  const pool = getPool();
  const [rows] = await pool.execute('SELECT id FROM admin WHERE username = ? LIMIT 1', [username]);
  if (rows.length) {
    // eslint-disable-next-line no-console
    console.log(`[init-admin] 用户 ${username} 已存在，跳过`);
    process.exit(0);
  }
  const hash = await bcrypt.hash(password, 10);
  await pool.execute('INSERT INTO admin (username, password) VALUES (?, ?)', [username, hash]);
  // eslint-disable-next-line no-console
  console.log(`[init-admin] 创建成功：用户名=${username} 密码=${password}`);
  process.exit(0);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error('[init-admin] 失败', e);
  process.exit(1);
});


