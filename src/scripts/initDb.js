'use strict';

const { getPool } = require('../modules/db');

async function initDatabase() {
  try {
    const pool = getPool();
    
    // 创建数据库（如果不存在）
    await pool.execute('CREATE DATABASE IF NOT EXISTS manage');
    await pool.execute('USE manage');
    
    // 创建管理员表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS admin (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '管理员唯一ID',
        username VARCHAR(50) NOT NULL COMMENT '登录用户名',
        password VARCHAR(255) NOT NULL COMMENT '加密后的登录密码',
        role VARCHAR(20) NOT NULL DEFAULT 'admin' COMMENT '角色：super_admin=超级管理员，admin=普通管理员，auditor=审计员',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '账号创建时间',
        last_login_time DATETIME NULL DEFAULT NULL COMMENT '最后登录时间',
        status TINYINT NOT NULL DEFAULT 1 COMMENT '账号状态：0=禁用，1=启用',
        PRIMARY KEY (id),
        UNIQUE KEY uk_username (username)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='管理员账号表'
    `);
    
    // 创建序列号批次表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS serial_batch (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '批次ID',
        batch_name VARCHAR(50) NOT NULL COMMENT '批次名称',
        batch_code VARCHAR(32) NOT NULL COMMENT '批次编码',
        rule JSON NULL DEFAULT NULL COMMENT '生成规则',
        total_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '总数量',
        used_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '已使用数量',
        status TINYINT NOT NULL DEFAULT 1 COMMENT '批次状态：0=无效，1=有效',
        admin_id INT UNSIGNED NULL DEFAULT NULL COMMENT '创建管理员ID',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
        PRIMARY KEY (id),
        UNIQUE KEY uk_batch_code (batch_code),
        INDEX idx_admin_id (admin_id),
        CONSTRAINT fk_batch_admin FOREIGN KEY (admin_id) REFERENCES admin (id) ON DELETE SET NULL ON UPDATE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='序列号批次表'
    `);
    
    // 创建序列号核心数据表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS serial_number (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '序列号记录ID',
        serial_code VARCHAR(32) NOT NULL COMMENT '唯一序列号',
        batch_id INT UNSIGNED NULL DEFAULT NULL COMMENT '所属批次ID',
        activation_time DATETIME NULL DEFAULT NULL COMMENT '激活时间',
        expire_time DATETIME NULL DEFAULT NULL COMMENT '激活有效期',
        max_activations INT UNSIGNED NULL DEFAULT 1 COMMENT '最大激活次数',
        activation_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前激活次数',
        max_devices INT UNSIGNED NULL DEFAULT 1 COMMENT '最大绑定设备数量',
        bound_devices JSON NULL DEFAULT NULL COMMENT '已绑定设备列表',
        admin_id INT UNSIGNED NULL DEFAULT NULL COMMENT '创建管理员ID',
        status TINYINT NOT NULL DEFAULT 1 COMMENT '序列号状态：0=无效，1=有效，2=已激活，3=适配中，4=已冻结',
        remark VARCHAR(255) NULL DEFAULT NULL COMMENT '管理员备注',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
        PRIMARY KEY (id),
        UNIQUE KEY uk_serial_code (serial_code),
        INDEX idx_batch_id (batch_id),
        INDEX idx_admin_id (admin_id),
        CONSTRAINT fk_serial_batch FOREIGN KEY (batch_id) REFERENCES serial_batch (id) ON DELETE SET NULL ON UPDATE RESTRICT,
        CONSTRAINT fk_serial_admin FOREIGN KEY (admin_id) REFERENCES admin (id) ON DELETE SET NULL ON UPDATE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='序列号核心数据表'
    `);
    
    // 创建序列号状态变更日志表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS serial_status_log (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
        serial_id INT UNSIGNED NOT NULL COMMENT '序列号ID',
        serial_code VARCHAR(32) NOT NULL COMMENT '序列号',
        old_status TINYINT NOT NULL COMMENT '旧状态',
        new_status TINYINT NOT NULL COMMENT '新状态',
        operator VARCHAR(50) NULL DEFAULT NULL COMMENT '操作人',
        ip VARCHAR(45) NULL DEFAULT NULL COMMENT '操作IP',
        remark VARCHAR(255) NULL DEFAULT NULL COMMENT '备注',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        PRIMARY KEY (id),
        INDEX idx_serial_id (serial_id),
        INDEX idx_serial_code (serial_code),
        CONSTRAINT fk_log_serial FOREIGN KEY (serial_id) REFERENCES serial_number (id) ON DELETE CASCADE ON UPDATE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='序列号状态变更日志表'
    `);
    
    // 创建激活策略配置表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS activation_strategy (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '策略ID',
        name VARCHAR(50) NOT NULL COMMENT '策略名称',
        type VARCHAR(20) NOT NULL COMMENT '策略类型：online=在线激活，offline=离线激活',
        rules JSON NULL DEFAULT NULL COMMENT '验证规则',
        status TINYINT NOT NULL DEFAULT 1 COMMENT '状态：0=禁用，1=启用',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='激活策略配置表'
    `);
    
    // 创建激活日志表
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS activation_log (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
        serial_id INT UNSIGNED NOT NULL COMMENT '序列号ID',
        serial_code VARCHAR(32) NOT NULL COMMENT '序列号',
        device_info JSON NULL DEFAULT NULL COMMENT '设备信息',
        ip VARCHAR(45) NULL DEFAULT NULL COMMENT '激活IP',
        region VARCHAR(100) NULL DEFAULT NULL COMMENT '激活地区',
        status TINYINT NOT NULL COMMENT '激活状态：0=失败，1=成功',
        message VARCHAR(255) NULL DEFAULT NULL COMMENT '激活信息',
        create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        PRIMARY KEY (id),
        INDEX idx_serial_id (serial_id),
        INDEX idx_serial_code (serial_code),
        INDEX idx_create_time (create_time),
        CONSTRAINT fk_activation_log_serial FOREIGN KEY (serial_id) REFERENCES serial_number (id) ON DELETE CASCADE ON UPDATE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='激活日志表'
    `);
    
    // 检查是否存在超级管理员
    const [adminRows] = await pool.execute('SELECT id FROM admin WHERE username = ?', ['admin']);
    if (!adminRows.length) {
      // 创建默认超级管理员，密码：admin123
      await pool.execute(
        'INSERT INTO admin (username, password, role) VALUES (?, ?, ?)',
        ['admin', '$2b$10$e9WQsGQF0Qa/qnGLhPqluucGC8gVFDYsJ/3naHy8.ybVP0mMlmE..', 'super_admin']
      );
    }
    
    console.log('Database initialization completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Error initializing database:', err.message);
    process.exit(1);
  }
}

initDatabase();