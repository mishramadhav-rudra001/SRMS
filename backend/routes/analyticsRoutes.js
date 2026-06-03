const express = require('express');
const { protect, authorize } = require('../middleware/authMiddleware');
const { overview } = require('../controllers/analyticsController');

const router = express.Router();

router.get('/overview', protect, authorize('admin'), overview);

module.exports = router;
