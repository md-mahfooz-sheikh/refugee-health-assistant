const express = require('express');
const SMSController = require('../controllers/smsController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { smsLimiter } = require('../middleware/rateLimiting');
const { validateSMSInput, handleValidationErrors } = require('../middleware/validation');
const { applySecurity } = require('../middleware/security');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Webhook endpoint for incoming SMS (no auth required for Twilio)
router.post('/webhook',
  asyncHandler(SMSController.handleIncomingSMS)
);

// Apply security for other endpoints
router.use(applySecurity);

// Send SMS (requires authentication)
router.post('/send',
  authenticateToken,
  requireRole(['clinician', 'admin']),
  smsLimiter,
  validateSMSInput(),
  handleValidationErrors,
  asyncHandler(SMSController.sendSMS)
);

// Broadcast SMS to multiple recipients
router.post('/broadcast',
  authenticateToken,
  requireRole(['admin']),
  smsLimiter,
  asyncHandler(SMSController.broadcastSMS)
);

// Get SMS status
router.get('/status/:messageSid',
  authenticateToken,
  requireRole(['clinician', 'admin']),
  asyncHandler(SMSController.getSMSStatus)
);

// SMS usage statistics
router.get('/stats',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const smsService = require('../services/smsService');
      const stats = await smsService.getUsageStats(7); // Last 7 days
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: 'Failed to get SMS statistics' });
    }
  }
);

// Test SMS configuration
router.post('/test',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const smsService = require('../services/smsService');
      const { testNumber } = req.body;
      
      if (!testNumber) {
        return res.status(400).json({ error: 'Test phone number required' });
      }
      
      const result = await smsService.sendMessage(
        testNumber,
        'Test message from Health Assistant API',
        'en'
      );
      
      res.json({
        success: true,
        message: 'Test SMS sent successfully',
        messageSid: result.messageSid
      });
      
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Test SMS failed',
        details: error.message
      });
    }
  }
);

module.exports = router;
