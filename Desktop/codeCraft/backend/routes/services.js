const express = require('express');
const ServicesController = require('../controllers/servicesController');
const { authenticateToken, requireRole, optionalAuth } = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiting');
const { validateServiceInput, validateCoordinates, handleValidationErrors } = require('../middleware/validation');
const { applySecurity } = require('../middleware/security');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Apply security middleware
router.use(applySecurity);
router.use(generalLimiter);

// Public endpoints (no authentication required)

// Get nearby services
router.get('/nearby',
  validateCoordinates(),
  handleValidationErrors,
  asyncHandler(ServicesController.getNearbyServices)
);

// Search services
router.get('/search',
  asyncHandler(ServicesController.searchServices)
);

// Get service types
router.get('/types',
  ServicesController.getServiceTypes
);

// Get specific service details
router.get('/:id',
  asyncHandler(ServicesController.getServiceDetails)
);

// Protected endpoints (require authentication)

// Add new service
router.post('/',
  authenticateToken,
  requireRole(['admin', 'clinician']),
  validateServiceInput(),
  handleValidationErrors,
  asyncHandler(ServicesController.addService)
);

// Update service
router.put('/:id',
  authenticateToken,
  requireRole(['admin', 'clinician']),
  validateServiceInput(),
  handleValidationErrors,
  asyncHandler(ServicesController.updateService)
);

// Delete service
router.delete('/:id',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const { id } = req.params;
      const geoService = require('../services/geoService');
      
      // Soft delete by setting is_active to false
      const updated = await geoService.updateService(id, { is_active: false });
      
      if (!updated) {
        return res.status(404).json({ error: 'Service not found' });
      }
      
      res.json({ message: 'Service deleted successfully' });
      
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete service' });
    }
  }
);

// Bulk import services
router.post('/bulk-import',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const { services } = req.body;
      
      if (!Array.isArray(services)) {
        return res.status(400).json({ error: 'Services array required' });
      }
      
      if (services.length > 100) {
        return res.status(400).json({ error: 'Maximum 100 services per import' });
      }
      
      const geoService = require('../services/geoService');
      const results = [];
      
      for (const serviceData of services) {
        try {
          const savedService = await geoService.addService(serviceData);
          results.push({ success: true, service: savedService });
        } catch (error) {
          results.push({ 
            success: false, 
            error: error.message,
            service: serviceData.name || 'Unknown'
          });
        }
      }
      
      const successful = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;
      
      res.json({
        message: `Import completed: ${successful} successful, ${failed} failed`,
        total: services.length,
        successful,
        failed,
        results
      });
      
    } catch (error) {
      res.status(500).json({ error: 'Bulk import failed' });
    }
  }
);

// Service verification
router.post('/:id/verify',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { verified, notes } = req.body;
      
      const geoService = require('../services/geoService');
      const updated = await geoService.updateService(id, { 
        verified: verified === true,
        verification_notes: notes,
        verified_at: new Date().toISOString(),
        verified_by: req.user.id
      });
      
      if (!updated) {
        return res.status(404).json({ error: 'Service not found' });
      }
      
      res.json({ 
        message: `Service ${verified ? 'verified' : 'unverified'} successfully`,
        service: updated
      });
      
    } catch (error) {
      res.status(500).json({ error: 'Verification failed' });
    }
  }
);

// Service statistics
router.get('/admin/statistics',
  authenticateToken,
  requireRole(['admin']),
  (req, res) => {
    try {
      const geoService = require('../services/geoService');
      const stats = geoService.getServiceStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: 'Failed to get service statistics' });
    }
  }
);

module.exports = router;
