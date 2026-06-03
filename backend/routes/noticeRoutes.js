const express = require('express');
const { body } = require('express-validator');
const { protect, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validationMiddleware');
const { listNotices, createNotice, deleteNotice } = require('../controllers/noticeController');

const router = express.Router();

router.get('/', protect, listNotices);
router.post('/',
  protect,
  authorize('admin'),
  body('title').trim().isLength({ min: 3 }),
  body('body').trim().isLength({ min: 5 }),
  validate,
  createNotice
);
router.delete('/:id', protect, authorize('admin'), deleteNotice);

module.exports = router;
