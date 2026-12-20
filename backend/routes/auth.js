// routes/auth.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/authController');

router.post('/register', ctrl.register);
router.post('/login', ctrl.login);
router.get('/verify-email/:token', ctrl.verifyEmail);
router.post('/resend-verification', ctrl.resendVerification);
router.post('/forgot-password', ctrl.forgotPassword);
router.post('/reset-password/:token', ctrl.resetPassword);
router.get('/me', protect, ctrl.getMe);
router.put('/profile', protect, ctrl.updateProfile);
router.patch('/me', protect, ctrl.updateProfile);         // alias for Settings
router.put('/password', protect, ctrl.changePassword);
router.patch('/password', protect, ctrl.changePassword);  // alias for Settings
router.post('/become-contributor', protect, ctrl.becomeContributor);
router.delete('/account', protect, ctrl.deleteAccount);
router.patch('/become-contributor', protect, ctrl.becomeContributor); // alias

module.exports = router;
