const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const signToken = require('../utils/token');

async function registerStudent(req, res, next) {
  try {
    const { name, email, password, phone, department, semester } = req.body;
    const hashed = await bcrypt.hash(password, 12);

    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length) return res.status(409).json({ message: 'Email already registered' });

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [userResult] = await connection.execute(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [name, email, hashed, 'student']
      );
      const rollNo = `SRMS${String(userResult.insertId).padStart(5, '0')}`;
      await connection.execute(
        'INSERT INTO students (user_id, roll_no, phone, department, semester, admission_date) VALUES (?, ?, ?, ?, ?, CURDATE())',
        [userResult.insertId, rollNo, phone || null, department || 'Computer Science', semester || 1]
      );
      await connection.commit();

      res.status(201).json({
        message: 'Student registered successfully',
        token: signToken({ id: userResult.insertId, role: 'student' }),
        user: { id: userResult.insertId, name, email, role: 'student' }
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password, role } = req.body;
    const [users] = await pool.execute('SELECT * FROM users WHERE email = ? AND role = ?', [email, role]);
    const user = users[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    res.json({
      message: 'Login successful',
      token: signToken(user),
      user: { id: user.id, name: user.name, email: user.email, role: user.role, profile_image: user.profile_image }
    });
  } catch (error) {
    next(error);
  }
}

async function me(req, res, next) {
  try {
    let profile = null;
    if (req.user.role === 'student') {
      const [rows] = await pool.execute('SELECT * FROM students WHERE user_id = ?', [req.user.id]);
      profile = rows[0] || null;
    }
    res.json({ user: req.user, profile });
  } catch (error) {
    next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const [users] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const user = users[0];
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    const hashed = await bcrypt.hash(newPassword, 12);
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hashed, req.user.id]);
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const { email, newPassword } = req.body;
    const hashed = await bcrypt.hash(newPassword, 12);
    const [result] = await pool.execute('UPDATE users SET password_hash = ? WHERE email = ?', [hashed, email]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Email not found' });
    res.json({ message: 'Password reset successfully. Email delivery can be added with SMTP settings.' });
  } catch (error) {
    next(error);
  }
}

async function uploadProfileImage(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'Image file is required' });
    const imagePath = `/uploads/${req.file.filename}`;
    await pool.execute('UPDATE users SET profile_image = ? WHERE id = ?', [imagePath, req.user.id]);
    res.json({ message: 'Profile image updated', profile_image: imagePath });
  } catch (error) {
    next(error);
  }
}

module.exports = { registerStudent, login, me, changePassword, forgotPassword, uploadProfileImage };
