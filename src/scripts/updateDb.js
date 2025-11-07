'use strict';

const fs = require('fs');
const path = require('path');
const { getPool } = require('../modules/db');

async function updateDatabase() {
  try {
    const pool = getPool();
    const sqlPath = path.join(__dirname, '../../manage.sql');
    const sqlContent = fs.readFileSync(sqlPath, 'utf8');
    
    // 分割SQL语句
    const sqlStatements = sqlContent.split(';').filter(statement => statement.trim() !== '');
    
    for (const statement of sqlStatements) {
      await pool.execute(statement);
      console.log('Executed SQL:', statement.substring(0, 50) + '...');
    }
    
    console.log('Database update completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Error updating database:', err.message);
    process.exit(1);
  }
}

updateDatabase();