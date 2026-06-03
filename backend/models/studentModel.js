const pool = require('../config/db');

function findStudentProfileByUserId(userId) {
  return pool.execute(
    `SELECT s.*, u.name, u.email, u.profile_image
     FROM students s
     JOIN users u ON u.id = s.user_id
     WHERE s.user_id = ?`,
    [userId]
  );
}

function listStudents(search, limit, offset) {
  const term = `%${search || ''}%`;
  return pool.execute(
    `SELECT s.*, u.name, u.email, u.profile_image
     FROM students s
     JOIN users u ON u.id = s.user_id
     WHERE u.name LIKE ? OR u.email LIKE ? OR s.roll_no LIKE ? OR s.department LIKE ?
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [term, term, term, term, limit, offset]
  );
}

module.exports = { findStudentProfileByUserId, listStudents };
