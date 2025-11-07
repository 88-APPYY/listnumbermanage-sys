'use strict';

const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { getPool } = require('../modules/db');
const { createSuccess, createError } = require('../utils/response');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'change_me_secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json(createError('BAD_REQUEST', '用户名与密码必填'));
  }
  try {
    const pool = getPool();
    const [rows] = await pool.execute(
      'SELECT id, username, password, status FROM admin WHERE username = ? LIMIT 1',
      [username]
    );
    if (!rows.length) {
      return res.status(401).json(createError('AUTH_FAILED', '用户名或密码错误'));
    }
    const admin = rows[0];
    if (admin.status !== 1) {
      return res.status(403).json(createError('ACCOUNT_DISABLED', '账号已被禁用'));
    }
    const ok = await bcrypt.compare(password, admin.password);
    if (!ok) {
      return res.status(401).json(createError('AUTH_FAILED', '用户名或密码错误'));
    }

    const token = jwt.sign({ id: admin.id, username: admin.username, role: admin.role }, JWT_SECRET, {
      expiresIn: JWT_EXPIRES_IN
    });

    // 更新最后登录时间
    await pool.execute('UPDATE admin SET last_login_time = NOW() WHERE id = ?', [admin.id]);

    return res.json(createSuccess({ token }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

module.exports = router;


