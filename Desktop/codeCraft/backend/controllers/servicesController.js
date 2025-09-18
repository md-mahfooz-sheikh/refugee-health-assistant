const { query, validationResult } = require('express-validator');
const geoService = require('../services/geoService');
const logger = require('../utils/logger');

class ServicesController {
  // Get nearby health services
  static async getNearbyServices(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { lat, lng, radius = 10, type, language = 'en' } = req.query;

      const services = await geoService.findNearbyServices({
        latitude: parseFloat(lat),
        longitude: parseFloat(lng),
        radius: parseFloat(radius),
        type: type,
        language: language
      });

      logger.info('Nearby services query', {
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        radius: parseFloat(radius),
        type: type,
        results: services.length
      });

      res.json(services);

    } catch (error) {
      logger.error('Failed to get nearby services', error);
      res.status(500).json({ error: 'Failed to find nearby services' });
    }
  }

  // Add new health service
  static async addService(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const serviceData = req.body;
      const savedService = await geoService.addService(serviceData);

      logger.info('New health service added', {
        serviceId: savedService.id,
        name: savedService.name,
        type: savedService.type
      });

      res.status(201).json(savedService);

    } catch (error) {
      logger.error('Failed to add service', error);
      res.status(500).json({ error: 'Failed to add service' });
    }
  }

  // Update service information
  static async updateService(req, res) {
    try {
      const { id } = req.params;
      const updates = req.body;

      const updatedService = await geoService.updateService(id, updates);

      if (!updatedService) {
        return res.status(404).json({ error: 'Service not found' });
      }

      logger.info('Service updated', {
        serviceId: id,
        updates: Object.keys(updates)
      });

      res.json(updatedService);

    } catch (error) {
      logger.error('Failed to update service', error);
      res.status(500).json({ error: 'Failed to update service' });
    }
  }

  // Get service details
  static async getServiceDetails(req, res) {
    try {
      const { id } = req.params;
      const service = await geoService.getServiceById(id);

      if (!service) {
        return res.status(404).json({ error: 'Service not found' });
      }

      res.json(service);

    } catch (error) {
      logger.error('Failed to get service details', error);
      res.status(500).json({ error: 'Failed to get service details' });
    }
  }

  // Search services by name or type
  static async searchServices(req, res) {
    try {
      const { q, type, language = 'en', limit = 20 } = req.query;

      const services = await geoService.searchServices({
        query: q,
        type: type,
        language: language,
        limit: parseInt(limit)
      });

      res.json(services);

    } catch (error) {
      logger.error('Service search failed', error);
      res.status(500).json({ error: 'Service search failed' });
    }
  }

  // Get service types
  static getServiceTypes(req, res) {
    const types = [
      { key: 'clinic', name: 'Clinic', description: 'Primary healthcare clinics' },
      { key: 'hospital', name: 'Hospital', description: 'General hospitals' },
      { key: 'emergency', name: 'Emergency', description: 'Emergency services' },
      { key: 'pharmacy', name: 'Pharmacy', description: 'Pharmacies and drug stores' },
      { key: 'mental_health', name: 'Mental Health', description: 'Mental health services' },
      { key: 'maternal', name: 'Maternal Care', description: 'Maternal and child health' },
      { key: 'dental', name: 'Dental', description: 'Dental services' },
      { key: 'specialist', name: 'Specialist', description: 'Specialist medical services' }
    ];

    res.json(types);
  }

  // Validation rules
  static validateNearbyQuery() {
    return [
      query('lat')
        .isFloat({ min: -90, max: 90 })
        .withMessage('Invalid latitude'),
      query('lng')
        .isFloat({ min: -180, max: 180 })
        .withMessage('Invalid longitude'),
      query('radius')
        .optional()
        .isFloat({ min: 0.1, max: 100 })
        .withMessage('Radius must be between 0.1 and 100 km'),
      query('type')
        .optional()
        .isIn(['clinic', 'hospital', 'pharmacy', 'emergency', 'mental_health', 'maternal', 'dental', 'specialist'])
        .withMessage('Invalid service type')
    ];
  }
}

module.exports = ServicesController;
