const express = require('express');
const { body } = require('express-validator');
const { protect, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validationMiddleware');
const {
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
} = require('../controllers/adminController');

const router = express.Router();
router.use(protect, authorize('admin'));

router.get('/dashboard', dashboard);
router.get('/students', listStudents);
router.post('/students',
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email address').normalizeEmail(),
  body('department').trim().notEmpty().withMessage('Department is required'),
  body('semester').isInt({ min: 1, max: 12 }).withMessage('Semester must be between 1 and 12'),
  validate,
  createStudent
);
router.put('/students/:id', updateStudent);
router.delete('/students/:id', deleteStudent);
router.post('/students/:id/reset-password', resetPassword);
router.post('/attendance', upsertAttendance);
router.post('/marks', upsertMarks);
router.get('/subjects', subjects);
router.post('/subjects', createSubject);
router.get('/export/students', exportStudents);

module.exports = router;
