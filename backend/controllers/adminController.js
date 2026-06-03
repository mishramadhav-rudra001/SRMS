const bcrypt = require('bcryptjs');
const { Parser } = require('json2csv');
const pool = require('../config/db');
const logAdmin = require('../utils/adminLog');

async function dashboard(req, res, next) {
  try {
    const [[students]] = await pool.execute('SELECT COUNT(*) AS total_students FROM students');
    const [[attendance]] = await pool.execute(
      `SELECT ROUND(AVG(status = 'present') * 100, 2) AS attendance_rate FROM attendance`
    );
    const [[failed]] = await pool.execute(
      `SELECT COUNT(DISTINCT student_id) AS failed_students FROM academic_records WHERE grade = 'F'`
    );
    const [logs] = await pool.execute(
      `SELECT l.*, u.name AS admin_name FROM admin_logs l JOIN users u ON u.id = l.admin_id ORDER BY l.created_at DESC LIMIT 8`
    );
    res.json({ stats: { ...students, ...attendance, ...failed }, logs });
  } catch (error) {
    next(error);
  }
}

async function listStudents(req, res, next) {
  try {
    const search = `%${req.query.search || ''}%`;
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 10), 1), 50);
    const offset = (page - 1) * limit;
    const [students] = await pool.execute(
      `SELECT s.*, u.name, u.email, u.profile_image
       FROM students s
       JOIN users u ON u.id = s.user_id
       WHERE u.name LIKE ? OR u.email LIKE ? OR s.roll_no LIKE ? OR s.department LIKE ?
       ORDER BY s.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [search, search, search, search]
    );
    const [[count]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM students s JOIN users u ON u.id = s.user_id
       WHERE u.name LIKE ? OR u.email LIKE ? OR s.roll_no LIKE ? OR s.department LIKE ?`,
      [search, search, search, search]
    );
    res.json({ students, pagination: { page, limit, total: count.total } });
  } catch (error) {
    next(error);
  }
}

async function createStudent(req, res, next) {
  try {
    const name = req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();
    const password = req.body.password;
    const rollNo = req.body.roll_no?.trim();
    const phone = req.body.phone?.trim();
    const department = req.body.department.trim();
    const semester = Number(req.body.semester);
    const hashed = await bcrypt.hash(password || 'Student@123', 12);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [userResult] = await connection.execute(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [name, email, hashed, 'student']
      );
      await connection.execute(
        'INSERT INTO students (user_id, roll_no, phone, department, semester, admission_date) VALUES (?, ?, ?, ?, ?, CURDATE())',
        [userResult.insertId, rollNo || `SRMS${String(userResult.insertId).padStart(5, '0')}`, phone || null, department, semester]
      );
      await connection.commit();
      await logAdmin(req.user.id, 'CREATE_STUDENT', `Created ${email}`);
      res.status(201).json({ message: 'Student created successfully' });
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') {
        const duplicateMessage = error.sqlMessage || error.message || '';
        const field = duplicateMessage.toLowerCase().includes('email') ? 'email' : 'roll_no';
        return res.status(409).json({
          message: field === 'email' ? 'A user with this email already exists' : 'A student with this roll number already exists',
          errors: [{ field, message: 'Already exists' }]
        });
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    next(error);
  }
}

async function updateStudent(req, res, next) {
  try {
    const { id } = req.params;
    const { name, email, phone, department, semester, status } = req.body;
    const [students] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [id]);
    if (!students.length) return res.status(404).json({ message: 'Student not found' });

    await pool.execute('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, students[0].user_id]);
    await pool.execute(
      'UPDATE students SET phone = ?, department = ?, semester = ?, status = ? WHERE id = ?',
      [phone || null, department, semester, status || 'active', id]
    );
    await logAdmin(req.user.id, 'UPDATE_STUDENT', `Updated student ${id}`);
    res.json({ message: 'Student updated successfully' });
  } catch (error) {
    next(error);
  }
}

async function deleteStudent(req, res, next) {
  try {
    const { id } = req.params;
    const [students] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [id]);
    if (!students.length) return res.status(404).json({ message: 'Student not found' });
    await pool.execute('DELETE FROM users WHERE id = ?', [students[0].user_id]);
    await logAdmin(req.user.id, 'DELETE_STUDENT', `Deleted student ${id}`);
    res.json({ message: 'Student deleted successfully' });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const hashed = await bcrypt.hash(req.body.password || 'Student@123', 12);
    const [students] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [req.params.id]);
    if (!students.length) return res.status(404).json({ message: 'Student not found' });
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hashed, students[0].user_id]);
    await logAdmin(req.user.id, 'RESET_PASSWORD', `Reset password for student ${req.params.id}`);
    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    next(error);
  }
}

async function validateStudentAndSubject(studentId, subjectId) {
  const errors = [];
  const [[student]] = await pool.execute('SELECT id FROM students WHERE id = ?', [studentId]);
  const [[subject]] = await pool.execute('SELECT id FROM subjects WHERE id = ?', [subjectId]);

  if (!student) errors.push({ field: 'student_id', message: 'Student not found' });
  if (!subject) errors.push({ field: 'subject_id', message: 'Subject not found' });

  return errors;
}

async function upsertAttendance(req, res, next) {
  try {
    const student_id = Number(req.body.student_id);
    const subject_id = Number(req.body.subject_id);
    const { attendance_date, status } = req.body;
    console.log('Attendance request:', { student_id, subject_id, attendance_date, status });
    const errors = [];
    
    // Validate required fields
    if (!Number.isInteger(student_id) || student_id <= 0) errors.push({ field: 'student_id', message: 'Select a valid student' });
    if (!Number.isInteger(subject_id) || subject_id <= 0) errors.push({ field: 'subject_id', message: 'Select a valid subject' });
    if (!attendance_date) errors.push({ field: 'attendance_date', message: 'Required' });
    if (!status) errors.push({ field: 'status', message: 'Required' });
    
    if (errors.length > 0) {
      console.log('Validation errors:', errors);
      return res.status(400).json({
        message: 'Validation failed',
        errors
      });
    }
    
    // Validate status enum
    if (!['present', 'absent', 'late'].includes(status)) {
      return res.status(400).json({
        message: 'Invalid status',
        errors: [{ field: 'status', message: 'Must be present, absent, or late' }]
      });
    }

    const relationErrors = await validateStudentAndSubject(student_id, subject_id);
    if (relationErrors.length > 0) {
      return res.status(400).json({
        message: 'Validation failed',
        errors: relationErrors
      });
    }
    
    console.log('Executing attendance insert...');
    await pool.execute(
      `INSERT INTO attendance (student_id, subject_id, attendance_date, status)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      [student_id, subject_id, attendance_date, status]
    );
    console.log('Insert successful, logging admin action...');
    await logAdmin(req.user.id, 'MARK_ATTENDANCE', `Attendance ${student_id}/${subject_id}/${attendance_date}`);
    console.log('Admin log successful');
    res.json({ message: 'Attendance saved' });
  } catch (error) {
    console.error('Attendance error:', error.message, error);
    next(error);
  }
}

async function upsertMarks(req, res, next) {
  try {
    const student_id = Number(req.body.student_id);
    const subject_id = Number(req.body.subject_id);
    const { semester, marks_obtained, max_marks, grade, grade_points } = req.body;
    const errors = [];
    
    // Validate required fields
    if (!Number.isInteger(student_id) || student_id <= 0) errors.push({ field: 'student_id', message: 'Select a valid student' });
    if (!Number.isInteger(subject_id) || subject_id <= 0) errors.push({ field: 'subject_id', message: 'Select a valid subject' });
    if (!semester) errors.push({ field: 'semester', message: 'Required' });
    if (marks_obtained === undefined || marks_obtained === null) errors.push({ field: 'marks_obtained', message: 'Required' });
    if (!max_marks) errors.push({ field: 'max_marks', message: 'Required' });
    if (!grade) errors.push({ field: 'grade', message: 'Required' });
    if (grade_points === undefined || grade_points === null) errors.push({ field: 'grade_points', message: 'Required' });
    
    if (errors.length > 0) {
      return res.status(400).json({
        message: 'Validation failed',
        errors
      });
    }
    
    // Validate numeric fields
    if (isNaN(marks_obtained) || isNaN(max_marks) || isNaN(grade_points)) {
      return res.status(400).json({
        message: 'Invalid values',
        errors: [{ field: 'marks_obtained|max_marks|grade_points', message: 'Must be numeric' }]
      });
    }

    const relationErrors = await validateStudentAndSubject(student_id, subject_id);
    if (relationErrors.length > 0) {
      return res.status(400).json({
        message: 'Validation failed',
        errors: relationErrors
      });
    }
    
    await pool.execute(
      `INSERT INTO academic_records (student_id, subject_id, semester, marks_obtained, max_marks, grade, grade_points)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE marks_obtained = VALUES(marks_obtained), max_marks = VALUES(max_marks),
       grade = VALUES(grade), grade_points = VALUES(grade_points)`,
      [student_id, subject_id, semester, marks_obtained, max_marks, grade, grade_points]
    );
    await logAdmin(req.user.id, 'SAVE_MARKS', `Marks for student ${student_id}`);
    res.json({ message: 'Marks saved' });
  } catch (error) {
    next(error);
  }
}

async function subjects(req, res, next) {
  try {
    const [rows] = await pool.execute('SELECT * FROM subjects ORDER BY semester, name');
    res.json({ subjects: rows });
  } catch (error) {
    next(error);
  }
}

async function createSubject(req, res, next) {
  try {
    const { code, name, department, semester, credits } = req.body;
    await pool.execute(
      'INSERT INTO subjects (code, name, department, semester, credits) VALUES (?, ?, ?, ?, ?)',
      [code, name, department, semester, credits || 3]
    );
    await logAdmin(req.user.id, 'CREATE_SUBJECT', code);
    res.status(201).json({ message: 'Subject created' });
  } catch (error) {
    next(error);
  }
}

async function exportStudents(req, res, next) {
  try {
    const [students] = await pool.execute(
      `SELECT s.roll_no, u.name, u.email, s.phone, s.department, s.semester, s.status
       FROM students s JOIN users u ON u.id = s.user_id ORDER BY u.name`
    );
    const parser = new Parser();
    const csv = parser.parse(students);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="students.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  dashboard,
  listStudents,
  createStudent,
  updateStudent,
  deleteStudent,
  resetPassword,
  upsertAttendance,
  upsertMarks,
  subjects,
  createSubject,
  exportStudents
};
