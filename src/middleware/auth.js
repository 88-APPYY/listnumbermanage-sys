'use strict';

const jwt = require('jsonwebtoken');
const { createError } = require('../utils/response');

const JWT_SECRET = process.env.JWT_SECRET || 'change_me_secret';

function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json(createError('UNAUTHORIZED', '缺少认证令牌'));
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    return next();
  } catch (err) {
    return res.status(401).json(createError('INVALID_TOKEN', '认证令牌无效或过期'));
  }
}

module.exports = {
  authRequired
};


