'use strict';

const express = require('express');
const { getPool } = require('../modules/db');
const { createSuccess, createError } = require('../utils/response');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

// 生成随机序列号
function generateSerialCode(length = 16) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// 记录状态变更日志
async function logStatusChange(pool, serialId, serialCode, oldStatus, newStatus, operator, ip, remark) {
  await pool.execute(
    'INSERT INTO serial_status_log (serial_id, serial_code, old_status, new_status, operator, ip, remark) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [serialId, serialCode, oldStatus, newStatus, operator, ip, remark]
  );
}

// 公共查询：校验序列号真实性与信息
router.get('/check', async (req, res) => {
  const code = (req.query.code || '').trim();
  if (!code) {
    return res.status(400).json(createError('BAD_REQUEST', '缺少 code 参数'));
  }
  try {
    const pool = getPool();
    const [rows] = await pool.execute(
      'SELECT id, serial_code, activation_time, status, remark, create_time, update_time FROM serial_number WHERE serial_code = ? LIMIT 1',
      [code]
    );
    if (!rows.length) {
      return res.json(createSuccess({ exists: false, valid: false }));
    }
    const sn = rows[0];
    const statusMap = { 0: '无效', 1: '有效', 2: '已激活' };
    return res.json(
      createSuccess({
        exists: true,
        valid: sn.status === 1 || sn.status === 2,
        status: sn.status,
        statusText: statusMap[sn.status] || '未知',
        activation_time: sn.activation_time,
        remark: sn.remark,
        create_time: sn.create_time,
        update_time: sn.update_time
      })
    );
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：分页列表
router.get('/', authRequired, async (req, res) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize || '10', 10), 1), 100);
  const status = req.query.status !== undefined ? parseInt(req.query.status, 10) : undefined; // 0/1/2
  const keyword = (req.query.keyword || '').trim(); // 按序列号模糊
  const where = [];
  const params = [];

  if (Number.isInteger(status)) {
    where.push('status = ?');
    params.push(status);
  }
  if (keyword) {
    where.push('serial_code LIKE ?');
    params.push('%' + keyword + '%');
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  try {
    const pool = getPool();
    const [[countRow]] = await pool.query(`SELECT COUNT(1) as cnt FROM serial_number ${whereSql}`, params);
    const total = countRow.cnt;
    const offset = (page - 1) * pageSize;
    const [list] = await pool.query(
      `SELECT id, serial_code, activation_time, admin_id, status, remark, create_time, update_time 
       FROM serial_number ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    return res.json(createSuccess(list, { page, pageSize, total }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：新增（支持批量）
router.post('/', authRequired, async (req, res) => {
  const adminId = req.user.id;
  const { items } = req.body || {};
  // items: [{ serial_code, status=1, remark }]
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json(createError('BAD_REQUEST', 'items 不能为空'));
  }
  // 基本校验
  for (const it of items) {
    if (!it || !it.serial_code || String(it.serial_code).trim().length === 0) {
      return res.status(400).json(createError('BAD_REQUEST', '存在空的 serial_code'));
    }
  }
  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const results = [];
      for (const it of items) {
        const serialCode = String(it.serial_code).trim();
        const status = Number.isInteger(it.status) ? it.status : 1;
        const remark = it.remark || null;
        await conn.execute(
          'INSERT INTO serial_number (serial_code, admin_id, status, remark) VALUES (?, ?, ?, ?)',
          [serialCode, adminId, status, remark]
        );
        results.push({ serial_code: serialCode, status, remark });
      }
      await conn.commit();
      conn.release();
      return res.status(201).json(createSuccess({ created: results.length, items: results }));
    } catch (e) {
      await conn.rollback();
      conn.release();
      // 唯一键冲突
      if (e && e.code === 'ER_DUP_ENTRY') {
        return res.status(409).json(createError('DUPLICATE', '存在重复的序列号'));
      }
      throw e;
    }
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：更新
router.put('/:id', authRequired, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  const { serial_code, status, remark, activation_time } = req.body || {};
  const fields = [];
  const params = [];
  if (serial_code !== undefined) {
    if (!String(serial_code).trim()) return res.status(400).json(createError('BAD_REQUEST', 'serial_code 不能为空'));
    fields.push('serial_code = ?');
    params.push(String(serial_code).trim());
  }
  if (status !== undefined) {
    fields.push('status = ?');
    params.push(parseInt(status, 10));
  }
  if (remark !== undefined) {
    fields.push('remark = ?');
    params.push(remark || null);
  }
  if (activation_time !== undefined) {
    fields.push('activation_time = ?');
    params.push(activation_time); // 允许传 null 取消激活
  }
  if (!fields.length) {
    return res.status(400).json(createError('BAD_REQUEST', '没有可更新字段'));
  }
  try {
    const pool = getPool();
    const [ret] = await pool.execute(
      `UPDATE serial_number SET ${fields.join(', ')} WHERE id = ?`,
      [...params, id]
    );
    if (ret.affectedRows === 0) {
      return res.status(404).json(createError('NOT_FOUND', '记录不存在'));
    }
    return res.json(createSuccess({ updated: true }));
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json(createError('DUPLICATE', '序列号重复'));
    }
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：删除
router.delete('/:id', authRequired, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  try {
    const pool = getPool();
    const [ret] = await pool.execute('DELETE FROM serial_number WHERE id = ?', [id]);
    if (ret.affectedRows === 0) {
      return res.status(404).json(createError('NOT_FOUND', '记录不存在'));
    }
    return res.json(createSuccess({ deleted: true }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：创建批次
router.post('/batch', authRequired, roleRequired(['super_admin', 'admin']), async (req, res) => {
  const adminId = req.user.id;
  const { batch_name, batch_code, rule, total_count, expire_time, max_activations, max_devices } = req.body || {};
  
  if (!batch_name || !batch_code || !total_count) {
    return res.status(400).json(createError('BAD_REQUEST', '缺少必要参数'));
  }
  
  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    
    try {
      await conn.beginTransaction();
      
      // 创建批次
      const [batchResult] = await conn.execute(
        'INSERT INTO serial_batch (batch_name, batch_code, rule, total_count, admin_id) VALUES (?, ?, ?, ?, ?)',
        [batch_name, batch_code, JSON.stringify(rule), total_count, adminId]
      );
      
      const batchId = batchResult.insertId;
      const serialNumbers = [];
      
      // 批量生成序列号
      for (let i = 0; i < total_count; i++) {
        const serialCode = generateSerialCode();
        serialNumbers.push([
          serialCode,
          batchId,
          adminId,
          expire_time,
          max_activations || 1,
          max_devices || 1
        ]);
      }
      
      // 插入序列号
      await conn.execute(
        'INSERT INTO serial_number (serial_code, batch_id, admin_id, expire_time, max_activations, max_devices) VALUES ?',
        [serialNumbers]
      );
      
      await conn.commit();
      conn.release();
      
      return res.status(201).json(createSuccess({ batch_id: batchId, generated_count: total_count }));
    } catch (e) {
      await conn.rollback();
      conn.release();
      if (e && e.code === 'ER_DUP_ENTRY') {
        return res.status(409).json(createError('DUPLICATE', '批次编码重复'));
      }
      throw e;
    }
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：获取批次列表
router.get('/batch', authRequired, async (req, res) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize || '10', 10), 1), 100);
  const offset = (page - 1) * pageSize;
  
  try {
    const pool = getPool();
    const [[countRow]] = await pool.query('SELECT COUNT(1) as cnt FROM serial_batch');
    const total = countRow.cnt;
    
    const [list] = await pool.query(
      'SELECT id, batch_name, batch_code, rule, total_count, used_count, status, create_time, update_time FROM serial_batch ORDER BY id DESC LIMIT ? OFFSET ?',
      [pageSize, offset]
    );
    
    return res.json(createSuccess(list, { page, pageSize, total }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：更新序列号状态
router.put('/:id/status', authRequired, roleRequired(['super_admin', 'admin']), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status, remark } = req.body || {};
  const operator = req.user.username;
  const ip = req.ip;
  
  if (!Number.isInteger(id) || status === undefined) {
    return res.status(400).json(createError('BAD_REQUEST', '参数无效'));
  }
  
  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    
    try {
      await conn.beginTransaction();
      
      // 获取当前状态
      const [currentRows] = await conn.execute(
        'SELECT serial_code, status FROM serial_number WHERE id = ?',
        [id]
      );
      
      if (!currentRows.length) {
        await conn.rollback();
        conn.release();
        return res.status(404).json(createError('NOT_FOUND', '记录不存在'));
      }
      
      const current = currentRows[0];
      const oldStatus = current.status;
      
      // 更新状态
      await conn.execute(
        'UPDATE serial_number SET status = ? WHERE id = ?',
        [status, id]
      );
      
      // 记录状态变更日志
      await logStatusChange(conn, id, current.serial_code, oldStatus, status, operator, ip, remark);
      
      await conn.commit();
      conn.release();
      
      return res.json(createSuccess({ updated: true }));
    } catch (e) {
      await conn.rollback();
      conn.release();
      throw e;
    }
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：获取状态变更日志
router.get('/:id/logs', authRequired, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  
  try {
    const pool = getPool();
    const [logs] = await pool.query(
      'SELECT old_status, new_status, operator, ip, remark, create_time FROM serial_status_log WHERE serial_id = ? ORDER BY create_time DESC',
      [id]
    );
    
    return res.json(createSuccess(logs));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

// 受保护：激活
router.post('/:id/activate', authRequired, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { device_info } = req.body || {};
  const ip = req.ip;
  
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  
  try {
    const pool = getPool();
    const conn = await pool.getConnection();
    
    try {
      await conn.beginTransaction();
      
      // 检查序列号状态
      const [serialRows] = await conn.execute(
        'SELECT serial_code, status, max_activations, activation_count, max_devices, bound_devices FROM serial_number WHERE id = ? AND status <> 0 AND status <> 4',
        [id]
      );
      
      if (!serialRows.length) {
        await conn.rollback();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '记录不存在或状态无效'));
      }
      
      const serial = serialRows[0];
      
      // 检查激活次数限制
      if (serial.activation_count >= serial.max_activations) {
        await conn.rollback();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '已达到最大激活次数'));
      }
      
      // 检查设备数量限制
      const boundDevices = serial.bound_devices ? JSON.parse(serial.bound_devices) : [];
      if (boundDevices.length >= serial.max_devices) {
        await conn.rollback();
        conn.release();
        return res.status(400).json(createError('ACTIVATE_FAILED', '已达到最大绑定设备数量'));
      }
      
      // 更新激活信息
      const newActivationCount = serial.activation_count + 1;
      const newBoundDevices = [...boundDevices, device_info];
      
      await conn.execute(
        'UPDATE serial_number SET status = 2, activation_time = NOW(), activation_count = ?, bound_devices = ? WHERE id = ?',
        [newActivationCount, JSON.stringify(newBoundDevices), id]
      );
      
      // 记录激活日志
      await conn.execute(
        'INSERT INTO activation_log (serial_id, serial_code, device_info, ip, status, message) VALUES (?, ?, ?, ?, ?, ?)',
        [id, serial.serial_code, JSON.stringify(device_info), ip, 1, '激活成功']
      );
      
      // 记录状态变更日志
      await logStatusChange(conn, id, serial.serial_code, serial.status, 2, 'system', ip, '激活成功');
      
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


