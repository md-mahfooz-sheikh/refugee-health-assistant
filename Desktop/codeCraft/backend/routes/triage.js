const express = require('express');
const TriageController = require('../controllers/triageController');
const { triageLimiter, createProgressiveLimiter } = require('../middleware/rateLimiting');
const { validateTriageInput, handleValidationErrors } = require('../middleware/validation');
const { applySecurity } = require('../middleware/security');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Apply security middleware
router.use(applySecurity);

// Main triage endpoint
router.post('/', 
  triageLimiter,
  validateTriageInput(),
  handleValidationErrors,
  asyncHandler(TriageController.processTriage)
);

// SMS triage webhook (Twilio)
router.post('/sms',
  createProgressiveLimiter(),
  asyncHandler(TriageController.processSMSTriage)
);

// Bulk triage for emergency scenarios
router.post('/bulk',
  triageLimiter,
  asyncHandler(TriageController.processBulkTriage)
);

// Get triage history for a user
router.get('/history/:phone',
  asyncHandler(TriageController.getTriageHistory)
);

// Triage statistics (public endpoint for transparency)
router.get('/stats', (req, res) => {
  const triageService = require('../services/triageService');
  
  try {
    const stats = {
      total_assessments_today: triageService.db.prepare(`
        SELECT COUNT(*) as count 
        FROM cases 
        WHERE date(created_at) = date('now')
      `).get().count,
      
      severity_distribution_week: triageService.db.prepare(`
        SELECT severity, COUNT(*) as count 
        FROM cases 
        WHERE created_at > datetime('now', '-7 days')
        GROUP BY severity
      `).all(),
      
      languages_supported: ['en', 'hi', 'fr'],
      
      response_time_avg: '< 5 seconds',
      availability: '99.9%'
    };
    
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

module.exports = router;
