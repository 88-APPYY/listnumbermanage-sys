'use strict';

const express = require('express');
const { getPool } = require('../modules/db');
const { createSuccess, createError } = require('../utils/response');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

// 受保护：创建激活策略
router.post('/strategy', authRequired, roleRequired(['super_admin']), async (req, res) => {
  const { name, type, rules, status } = req.body || {};
  
  if (!name || !type) {
    return res.status(400).json(createError('BAD_REQUEST', '缺少必要参数'));
  }
  
  try {
    const pool = getPool();
    const [result] = await pool.execute(
      'INSERT INTO activation_strategy (name, type, rules, status) VALUES (?, ?, ?, ?)',
      [name, type, JSON.stringify(rules), status || 1]
    );
    
    return res.status(201).json(createSuccess({ strategy_id: result.insertId }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：获取激活策略列表
router.get('/strategy', authRequired, async (req, res) => {
  try {
    const pool = getPool();
    const [list] = await pool.query(
      'SELECT id, name, type, rules, status, create_time, update_time FROM activation_strategy ORDER BY id DESC'
    );
    
    return res.json(createSuccess(list));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：更新激活策略
router.put('/strategy/:id', authRequired, roleRequired(['super_admin']), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, type, rules, status } = req.body || {};
  
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  
  const fields = [];
  const params = [];
  
  if (name !== undefined) fields.push('name = ?'), params.push(name);
  if (type !== undefined) fields.push('type = ?'), params.push(type);
  if (rules !== undefined) fields.push('rules = ?'), params.push(JSON.stringify(rules));
  if (status !== undefined) fields.push('status = ?'), params.push(status);
  
  if (!fields.length) {
    return res.status(400).json(createError('BAD_REQUEST', '没有可更新字段'));
  }
  
  try {
    const pool = getPool();
    const [ret] = await pool.execute(
      `UPDATE activation_strategy SET ${fields.join(', ')} WHERE id = ?`,
      [...params, id]
    );
    
    if (ret.affectedRows === 0) {
      return res.status(404).json(createError('NOT_FOUND', '策略不存在'));
    }
    
    return res.json(createSuccess({ updated: true }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：删除激活策略
router.delete('/strategy/:id', authRequired, roleRequired(['super_admin']), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  
  try {
    const pool = getPool();
    const [ret] = await pool.execute('DELETE FROM activation_strategy WHERE id = ?', [id]);
    
    if (ret.affectedRows === 0) {
      return res.status(404).json(createError('NOT_FOUND', '策略不存在'));
    }
    
    return res.json(createSuccess({ deleted: true }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：获取激活日志
router.get('/log', authRequired, async (req, res) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize || '10', 10), 1), 100);
  const serialCode = req.query.serial_code || '';
  const status = req.query.status !== undefined ? parseInt(req.query.status, 10) : undefined;
  const offset = (page - 1) * pageSize;
  
  const where = [];
  const params = [];
  
  if (serialCode) {
    where.push('serial_code LIKE ?');
    params.push('%' + serialCode + '%');
  }
  
  if (Number.isInteger(status)) {
    where.push('status = ?');
    params.push(status);
  }
  
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  
  try {
    const pool = getPool();
    const [[countRow]] = await pool.query(`SELECT COUNT(1) as cnt FROM activation_log ${whereSql}`, params);
    const total = countRow.cnt;
    
    const [list] = await pool.query(
      `SELECT serial_code, device_info, ip, region, status, message, create_time FROM activation_log ${whereSql} ORDER BY create_time DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    
    return res.json(createSuccess(list, { page, pageSize, total }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 公共：在线激活
router.post('/online', async (req, res) => {
  const { serial_code, device_info } = req.body || {};
  const ip = req.ip;
  
  if (!serial_code) {
    return res.status(400).json(createError('BAD_REQUEST', '缺少序列号'));
  }
  
  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    
    try {
      await conn.beginTransaction();
      
      // 检查序列号
      const [serialRows] = await conn.execute(
        'SELECT id, status, max_activations, activation_count, max_devices, bound_devices, expire_time FROM serial_number WHERE serial_code = ? AND status <> 0 AND status <> 4',
        [serial_code]
      );
      
      if (!serialRows.length) {
        // 记录失败日志
        await conn.execute(
          'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
          [null, serial_code, JSON.stringify(device_info), ip, 0, '序列号无效或已冻结']
        );
        
        await conn.commit();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '序列号无效或已冻结'));
      }
      
      const serial = serialRows[0];
      const serialId = serial.id;
      
      // 检查有效期
      if (serial.expire_time && new Date(serial.expire_time) < new Date()) {
        // 记录失败日志
        await conn.execute(
          'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
          [serialId, serial_code, JSON.stringify(device_info), ip, 0, '序列号已过期']
        );
        
        await conn.commit();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '序列号已过期'));
      }
      
      // 检查激活次数
      if (serial.activation_count >= serial.max_activations) {
        // 记录失败日志
        await conn.execute(
          'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
          [serialId, serial_code, JSON.stringify(device_info), ip, 0, '已达到最大激活次数']
        );
        
        await conn.commit();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '已达到最大激活次数'));
      }
      
      // 检查设备数量
      const boundDevices = serial.bound_devices ? JSON.parse(serial.bound_devices) : [];
      if (boundDevices.length >= serial.max_devices) {
        // 记录失败日志
        await conn.execute(
          'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
          [serialId, serial_code, JSON.stringify(device_info), ip, 0, '已达到最大绑定设备数量']
        );
        
        await conn.commit();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '已达到最大绑定设备数量'));
      }
      
      // 检查异常激活（高频失败）
      const [recentFailures] = await conn.execute(
        'SELECT COUNT(1) as cnt FROM activation_log WHERE serial_code = ? AND status = 0 AND create_time >= DATE_SUB(NOW(), INTERVAL 1 HOUR)',
        [serial_code]
      );
      
      if (recentFailures[0].cnt >= 5) {
        // 冻结序列号
        await conn.execute(
          'UPDATE serial_number SET status = 4 WHERE id = ?',
          [serialId]
        );
        
        // 记录失败日志
        await conn.execute(
          'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
          [serialId, serial_code, JSON.stringify(device_info), ip, 0, '因高频失败被冻结']
        );
        
        await conn.commit();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '序列号因异常激活被冻结'));
      }
      
      // 更新激活信息
      const newActivationCount = serial.activation_count + 1;
      const newBoundDevices = [...boundDevices, device_info];
      
      await conn.execute(
        'UPDATE serial_number SET status = 2, activation_time = NOW(), activation_count = ?, bound_devices = ? WHERE id = ?',
        [newActivationCount, JSON.stringify(newBoundDevices), serialId]
      );
      
      // 记录成功日志
      await conn.execute(
        'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
        [serialId, serial_code, JSON.stringify(device_info), ip, 1, '在线激活成功']
      );
      
      await conn.commit();
      conn.release();
      
      return res.json(createSuccess({ activated: true }));
    } catch (e) {
      await conn.rollback();
      conn.release();
      throw e;
    }
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

module.exports = router;