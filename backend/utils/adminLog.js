const pool = require('../config/db');

async function logAdmin(adminId, action, details = '') {
  if (!adminId) return;
  await pool.execute(
    'INSERT INTO admin_logs (admin_id, action, details) VALUES (?, ?, ?)',
    [adminId, action, details]
  );
}

module.exports = logAdmin;
