const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const pool = require('../config/db');

async function getStudentByUser(userId) {
  const [rows] = await pool.execute(
    `SELECT s.*, u.name, u.email, u.profile_image
     FROM students s
     JOIN users u ON u.id = s.user_id
     WHERE s.user_id = ?`,
    [userId]
  );
  return rows[0];
}

async function profile(req, res, next) {
  try {
    const student = await getStudentByUser(req.user.id);
    const qrCode = await QRCode.toDataURL(`${student.roll_no}|${student.name}|${student.department}`);
    res.json({ student, qrCode });
  } catch (error) {
    next(error);
  }
}

async function academicRecords(req, res, next) {
  try {
    const student = await getStudentByUser(req.user.id);
    const [records] = await pool.execute(
      `SELECT ar.*, sub.name AS subject_name, sub.code AS subject_code
       FROM academic_records ar
       JOIN subjects sub ON sub.id = ar.subject_id
       WHERE ar.student_id = ?
       ORDER BY ar.semester, sub.name`,
      [student.id]
    );
    res.json({ records });
  } catch (error) {
    next(error);
  }
}

async function attendance(req, res, next) {
  try {
    const student = await getStudentByUser(req.user.id);
    const [rows] = await pool.execute(
      `SELECT a.*, sub.name AS subject_name
       FROM attendance a
       JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.student_id = ?
       ORDER BY a.attendance_date DESC`,
      [student.id]
    );
    const total = rows.length;
    const present = rows.filter((row) => row.status === 'present').length;
    res.json({ attendance: rows, percentage: total ? Math.round((present / total) * 100) : 0 });
  } catch (error) {
    next(error);
  }
}

async function results(req, res, next) {
  try {
    const student = await getStudentByUser(req.user.id);
    const [summary] = await pool.execute(
      `SELECT semester, ROUND(AVG(marks_obtained / max_marks * 100), 2) AS percentage,
              ROUND(AVG(grade_points), 2) AS cgpa
       FROM academic_records
       WHERE student_id = ?
       GROUP BY semester
       ORDER BY semester`,
      [student.id]
    );
    res.json({ summary });
  } catch (error) {
    next(error);
  }
}

async function downloadReportCard(req, res, next) {
  try {
    const student = await getStudentByUser(req.user.id);
    const [records] = await pool.execute(
      `SELECT sub.name AS subject_name, ar.marks_obtained, ar.max_marks, ar.grade, ar.grade_points, ar.semester
       FROM academic_records ar
       JOIN subjects sub ON sub.id = ar.subject_id
       WHERE ar.student_id = ?
       ORDER BY ar.semester, sub.name`,
      [student.id]
    );

    const doc = new PDFDocument({ margin: 48 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${student.roll_no}-report-card.pdf"`);
    doc.pipe(res);

    doc.fontSize(22).text('Student Report Card', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Name: ${student.name}`);
    doc.text(`Roll No: ${student.roll_no}`);
    doc.text(`Department: ${student.department}`);
    doc.text(`Semester: ${student.semester}`);
    doc.moveDown();

    records.forEach((record) => {
      doc.text(`${record.subject_name} | Semester ${record.semester} | ${record.marks_obtained}/${record.max_marks} | Grade ${record.grade} | GP ${record.grade_points}`);
    });

    doc.end();
  } catch (error) {
    next(error);
  }
}

module.exports = { profile, academicRecords, attendance, results, downloadReportCard };
