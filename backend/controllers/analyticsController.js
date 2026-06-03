const pool = require('../config/db');

async function overview(req, res, next) {
  try {
    const [attendance] = await pool.execute(
      `SELECT sub.name AS subject, ROUND(AVG(a.status = 'present') * 100, 2) AS rate
       FROM attendance a JOIN subjects sub ON sub.id = a.subject_id
       GROUP BY sub.id ORDER BY sub.name`
    );
    const [performance] = await pool.execute(
      `SELECT sub.name AS subject, ROUND(AVG(ar.marks_obtained / ar.max_marks * 100), 2) AS score
       FROM academic_records ar JOIN subjects sub ON sub.id = ar.subject_id
       GROUP BY sub.id ORDER BY sub.name`
    );
    const [toppers] = await pool.execute(
      `SELECT u.name, s.roll_no, ROUND(AVG(ar.grade_points), 2) AS cgpa
       FROM academic_records ar
       JOIN students s ON s.id = ar.student_id
       JOIN users u ON u.id = s.user_id
       GROUP BY s.id
       ORDER BY cgpa DESC
       LIMIT 5`
    );
    const [failed] = await pool.execute(
      `SELECT DISTINCT u.name, s.roll_no, sub.name AS subject
       FROM academic_records ar
       JOIN students s ON s.id = ar.student_id
       JOIN users u ON u.id = s.user_id
       JOIN subjects sub ON sub.id = ar.subject_id
       WHERE ar.grade = 'F'
       ORDER BY u.name`
    );
    res.json({ attendance, performance, toppers, failed });
  } catch (error) {
    next(error);
  }
}

module.exports = { overview };
