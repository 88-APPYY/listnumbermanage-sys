'use strict';

const mysql = require('mysql2/promise');

let pool;

function getDbConfig() {
  const config = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    database: process.env.DB_NAME || 'manage',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: '+00:00'
  };
  
  // 只有当密码存在时才添加到配置中
  if (process.env.DB_PASSWORD) {
    config.password = process.env.DB_PASSWORD;
  }
  
  return config;
}

function createPool() {
  if (!pool) {
    pool = mysql.createPool(getDbConfig());
  }
  return pool;
}

function getPool() {
  if (!pool) {
    return createPool();
  }
  return pool;
}

module.exports = {
  getPool,
  createPool
};


