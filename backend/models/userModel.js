const pool = require('../config/db');

function findUserByEmailAndRole(email, role) {
  return pool.execute('SELECT * FROM users WHERE email = ? AND role = ?', [email, role]);
}

function findUserById(id) {
  return pool.execute('SELECT id, name, email, role, profile_image FROM users WHERE id = ?', [id]);
}

module.exports = { findUserByEmailAndRole, findUserById };
