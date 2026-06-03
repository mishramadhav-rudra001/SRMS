const express = require('express');
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  profile,
  academicRecords,
  attendance,
  results,
  downloadReportCard
} = require('../controllers/studentController');

const router = express.Router();
router.use(protect, authorize('student'));

router.get('/profile', profile);
router.get('/academic-records', academicRecords);
router.get('/attendance', attendance);
router.get('/results', results);
router.get('/report-card', downloadReportCard);

module.exports = router;
