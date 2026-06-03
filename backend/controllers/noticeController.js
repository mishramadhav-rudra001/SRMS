const pool = require('../config/db');
const logAdmin = require('../utils/adminLog');

async function listNotices(req, res, next) {
  try {
    const audience = req.user?.role || 'public';
    const [notices] = await pool.execute(
      `SELECT n.*, u.name AS author_name
       FROM notices n
       JOIN users u ON u.id = n.created_by
       WHERE n.audience IN ('all', ?)
       ORDER BY n.created_at DESC`,
      [audience]
    );
    res.json({ notices });
  } catch (error) {
    next(error);
  }
}

async function createNotice(req, res, next) {
  try {
    const { title, body, audience, priority } = req.body;
    await pool.execute(
      'INSERT INTO notices (title, body, audience, priority, created_by) VALUES (?, ?, ?, ?, ?)',
      [title, body, audience || 'all', priority || 'normal', req.user.id]
    );
    await logAdmin(req.user.id, 'CREATE_NOTICE', title);
    res.status(201).json({ message: 'Notice published' });
  } catch (error) {
    next(error);
  }
}

async function deleteNotice(req, res, next) {
  try {
    await pool.execute('DELETE FROM notices WHERE id = ?', [req.params.id]);
    await logAdmin(req.user.id, 'DELETE_NOTICE', `Notice ${req.params.id}`);
    res.json({ message: 'Notice deleted' });
  } catch (error) {
    next(error);
  }
}

module.exports = { listNotices, createNotice, deleteNotice };
