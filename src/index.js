'use strict';

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const { createSuccess, createError } = require('./utils/response');
const { getPool } = require('./modules/db');

const authRoutes = require('./routes/auth');
const serialRoutes = require('./routes/serial');
const activationRoutes = require('./routes/activation');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

app.get('/health', async (req, res) => {
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    res.json(createSuccess({ ok: true }));
  } catch (err) {
    res.status(500).json(createError('DB_NOT_AVAILABLE', err.message));
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/serial', serialRoutes);
app.use('/api/activation', activationRoutes);

app.use((req, res) => {
  res.status(404).json(createError('NOT_FOUND', '接口不存在'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[server] listening on http://localhost:${PORT}`);
});


