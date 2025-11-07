'use strict';

const express = require('express');
const { getPool } = require('../modules/db');
const { createSuccess, createError } = require('../utils/response');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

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

// 受保护：激活
router.post('/:id/activate', authRequired, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json(createError('BAD_REQUEST', 'id 无效'));
  }
  try {
    const pool = getPool();
    const [ret] = await pool.execute(
      'UPDATE serial_number SET status = 2, activation_time = NOW() WHERE id = ? AND status <> 0',
      [id]
    );
    if (ret.affectedRows === 0) {
      return res.status(400).json(createError('ACTIVATE_FAILED', '记录不存在或状态无效'));
    }
    return res.json(createSuccess({ activated: true }));
  } catch (err) {
    return res.status(500).json(createError('SERVER_ERROR', err.message));
  }
});

module.exports = router;


