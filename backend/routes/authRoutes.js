const express = require('express');
const { body } = require('express-validator');
const {
  registerStudent,
  login,
  me,
  changePassword,
  forgotPassword,
  uploadProfileImage
} = require('../controllers/authController');
const validate = require('../middleware/validationMiddleware');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

router.post('/register',
  body('name').trim().isLength({ min: 2 }).withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate,
  registerStudent
);

router.post('/login',
  body('email').isEmail(),
  body('password').notEmpty(),
  body('role').isIn(['student', 'admin']),
  validate,
  login
);

router.get('/me', protect, me);
router.post('/change-password',
  protect,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 }),
  validate,
  changePassword
);
router.post('/forgot-password',
  body('email').isEmail(),
  body('newPassword').isLength({ min: 6 }),
  validate,
  forgotPassword
);
router.post('/profile-image', protect, upload.single('profileImage'), uploadProfileImage);

module.exports = router;
