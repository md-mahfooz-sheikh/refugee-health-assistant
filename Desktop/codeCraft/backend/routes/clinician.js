const express = require('express');
const ClinicianController = require('../controllers/clinicianController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { loginLimiter, apiKeyLimiter } = require('../middleware/rateLimiting');
const { validateClinicianLogin, validateCaseUpdate, handleValidationErrors, validatePagination } = require('../middleware/validation');
const { applySecurity } = require('../middleware/security');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Apply security middleware
router.use(applySecurity);

// Login endpoint
router.post('/login',
  loginLimiter,
  validateClinicianLogin(),
  handleValidationErrors,
  asyncHandler(ClinicianController.login)
);

// Protected routes (require authentication)
router.use(authenticateToken);
router.use(apiKeyLimiter);

// Get cases for review
router.get('/cases',
  requireRole(['clinician', 'admin', 'nurse']),
  validatePagination(),
  handleValidationErrors,
  asyncHandler(ClinicianController.getCases)
);

// Get specific case details
router.get('/cases/:id',
  requireRole(['clinician', 'admin', 'nurse']),
  asyncHandler(ClinicianController.getCaseDetails)
);

// Update case
router.put('/cases/:id',
  requireRole(['clinician', 'admin']),
  validateCaseUpdate(),
  handleValidationErrors,
  asyncHandler(ClinicianController.updateCase)
);

// Send response to patient
router.post('/cases/:id/respond',
  requireRole(['clinician', 'admin']),
  asyncHandler(ClinicianController.sendPatientResponse)
);

// Dashboard statistics
router.get('/dashboard',
  requireRole(['clinician', 'admin', 'nurse']),
  asyncHandler(ClinicianController.getDashboardStats)
);

// Export cases (for reporting)
router.get('/export',
  requireRole(['admin']),
  (req, res) => {
    try {
      const { format = 'json', startDate, endDate } = req.query;
      const triageService = require('../services/triageService');
      
      let query = 'SELECT * FROM cases WHERE 1=1';
      const params = [];
      
      if (startDate) {
        query += ' AND created_at >= ?';
        params.push(startDate);
      }
      
      if (endDate) {
        query += ' AND created_at <= ?';
        params.push(endDate);
      }
      
      query += ' ORDER BY created_at DESC LIMIT 1000';
      
      const cases = triageService.db.prepare(query).all(...params);
      
      // Remove sensitive information
      const sanitizedCases = cases.map(case_item => ({
        id: case_item.id,
        severity: case_item.severity,
        language: case_item.language,
        created_at: case_item.created_at,
        status: case_item.status,
        symptoms_length: case_item.symptoms ? case_item.symptoms.length : 0,
        has_location: !!(case_item.location_lat && case_item.location_lng),
        submission_method: case_item.submission_method
      }));
      
      if (format === 'csv') {
        const csv = convertToCSV(sanitizedCases);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=cases-export.csv');
        res.send(csv);
      } else {
        res.json({
          total: sanitizedCases.length,
          exported_at: new Date().toISOString(),
          cases: sanitizedCases
        });
      }
      
    } catch (error) {
      res.status(500).json({ error: 'Export failed' });
    }
  }
);

// Helper function to convert to CSV
function convertToCSV(data) {
  if (!data.length) return '';
  
  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(','),
    ...data.map(row => headers.map(header => row[header]).join(','))
  ];
  
  return csvContent.join('\n');
}

module.exports = router;
