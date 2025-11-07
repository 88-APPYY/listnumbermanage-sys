'use strict';

const jwt = require('jsonwebtoken');
const { getPool } = require('../modules/db');
const { createError } = require('../utils/response');

const JWT_SECRET = process.env.JWT_SECRET || 'change_me_secret';

async function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json(createError('UNAUTHORIZED', '缺少认证令牌'));
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // 获取完整的用户信息，包括角色
    const pool = getPool();
    const [rows] = await pool.execute(
      'SELECT id, username, role, status FROM admin WHERE id = ? LIMIT 1',
      [payload.id]
    );
    if (!rows.length || rows[0].status !== 1) {
      return res.status(401).json(createError('UNAUTHORIZED', '账号无效或已禁用'));
    }
    req.user = rows[0];
    return next();
  } catch (err) {
    return res.status(401).json(createError('INVALID_TOKEN', '认证令牌无效或过期'));
  }
}

function roleRequired(roles) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json(createError('UNAUTHORIZED', '缺少认证令牌'));
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json(createError('FORBIDDEN', '权限不足'));
    }
    return next();
  };
}

module.exports = {
  authRequired,
  roleRequired
};


