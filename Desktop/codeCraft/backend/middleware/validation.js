const { body, query, param, validationResult } = require('express-validator');
const logger = require('../utils/logger');

// Handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logger.warn('Validation errors', {
      endpoint: req.path,
      method: req.method,
      errors: errors.array()
    });
    
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// Common validation rules
const validatePhoneNumber = (fieldName = 'phone') => {
  return body(fieldName)
    .optional()
    .isMobilePhone('any', { strictMode: false })
    .withMessage('Invalid phone number format')
    .customSanitizer(phone => {
      if (!phone) return phone;
      // Remove spaces and formatting, ensure it starts with +
      let cleaned = phone.replace(/[\s\-\(\)]/g, '');
      if (!cleaned.startsWith('+')) {
        // Assume Indian number if no country code
        if (cleaned.length === 10) {
          cleaned = '+91' + cleaned;
        } else if (!cleaned.startsWith('91') && cleaned.length === 12) {
          cleaned = '+' + cleaned;
        }
      }
      return cleaned;
    });
};

const validateLanguage = (fieldName = 'language') => {
  return body(fieldName)
    .optional()
    .isIn(['en', 'hi', 'fr'])
    .withMessage('Unsupported language code');
};

const validateCoordinates = (latField = 'lat', lngField = 'lng') => {
  return [
    query(latField)
      .isFloat({ min: -90, max: 90 })
      .withMessage('Invalid latitude (-90 to 90)'),
    query(lngField)
      .isFloat({ min: -180, max: 180 })
      .withMessage('Invalid longitude (-180 to 180)')
  ];
};

const validatePagination = () => {
  return [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100')
      .toInt(),
    query('offset')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Offset must be non-negative')
      .toInt()
  ];
};

// Triage validation
const validateTriageInput = () => {
  return [
    body('symptoms')
      .notEmpty()
      .withMessage('Symptoms are required')
      .isLength({ min: 5, max: 2000 })
      .withMessage('Symptoms must be between 5 and 2000 characters')
      .trim()
      .escape(),
    
    validatePhoneNumber('phone'),
    validateLanguage('language'),
    
    body('location')
      .optional()
      .isObject()
      .withMessage('Location must be an object'),
    
    body('location.lat')
      .if(body('location').exists())
      .isFloat({ min: -90, max: 90 })
      .withMessage('Invalid latitude'),
    
    body('location.lng')
      .if(body('location').exists())
      .isFloat({ min: -180, max: 180 })
      .withMessage('Invalid longitude'),
    
    body('images')
      .optional()
      .isArray({ max: 3 })
      .withMessage('Maximum 3 images allowed'),
    
    body('images.*')
      .if(body('images').exists())
      .isObject()
      .withMessage('Each image must be an object')
  ];
};

// SMS validation
const validateSMSInput = () => {
  return [
    body('to')
      .notEmpty()
      .withMessage('Recipient phone number required')
      .isMobilePhone('any')
      .withMessage('Invalid phone number'),
    
    body('message')
      .notEmpty()
      .withMessage('Message content required')
      .isLength({ min: 1, max: 1600 })
      .withMessage('Message must be between 1 and 1600 characters'),
    
    validateLanguage('language')
  ];
};

// Service validation
const validateServiceInput = () => {
  return [
    body('name')
      .notEmpty()
      .withMessage('Service name required')
      .isLength({ min: 2, max: 255 })
      .withMessage('Name must be between 2 and 255 characters')
      .trim(),
    
    body('type')
      .notEmpty()
      .withMessage('Service type required')
      .isIn(['clinic', 'hospital', 'pharmacy', 'emergency', 'mental_health', 'maternal', 'dental', 'specialist'])
      .withMessage('Invalid service type'),
    
    body('address')
      .optional()
      .isLength({ max: 500 })
      .withMessage('Address too long (max 500 characters)')
      .trim(),
    
    body('phone')
      .optional()
      .isMobilePhone('any')
      .withMessage('Invalid phone number'),
    
    body('email')
      .optional()
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    
    body('latitude')
      .optional()
      .isFloat({ min: -90, max: 90 })
      .withMessage('Invalid latitude'),
    
    body('longitude')
      .optional()
      .isFloat({ min: -180, max: 180 })
      .withMessage('Invalid longitude'),
    
    body('operating_hours')
      .optional()
      .isObject()
      .withMessage('Operating hours must be an object'),
    
    body('languages_supported')
      .optional()
      .isArray()
      .withMessage('Languages supported must be an array'),
    
    body('services_offered')
      .optional()
      .isArray()
      .withMessage('Services offered must be an array')
  ];
};

// Clinician validation
const validateClinicianLogin = () => {
  return [
    body('email')
      .notEmpty()
      .withMessage('Email required')
      .isEmail()
      .withMessage('Invalid email format')
      .normalizeEmail(),
    
    body('password')
      .notEmpty()
      .withMessage('Password required')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters')
  ];
};

const validateCaseUpdate = () => {
  return [
    param('id')
      .isInt({ min: 1 })
      .withMessage('Invalid case ID'),
    
    body('clinician_notes')
      .optional()
      .isLength({ max: 2000 })
      .withMessage('Notes too long (max 2000 characters)')
      .trim(),
    
    body('status')
      .optional()
      .isIn(['pending', 'reviewed', 'closed', 'escalated'])
      .withMessage('Invalid status'),
    
    body('priority_override')
      .optional()
      .isIn(['emergency', 'high', 'medium', 'low'])
      .withMessage('Invalid priority level')
  ];
};

// Upload validation
const validateFileUpload = () => {
  return [
    body('metadata')
      .optional()
      .isObject()
      .withMessage('Metadata must be an object'),
    
    body('metadata.case_id')
      .if(body('metadata').exists())
      .optional()
      .isInt({ min: 1 })
      .withMessage('Invalid case ID'),
    
    body('metadata.description')
      .if(body('metadata').exists())
      .optional()
      .isLength({ max: 255 })
      .withMessage('Description too long')
  ];
};

// Sanitize HTML content
const sanitizeHtml = (fieldName) => {
  return body(fieldName)
    .customSanitizer(value => {
      if (typeof value !== 'string') return value;
      
      // Remove potential XSS vectors
      return value
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
    });
};

// Rate limiting validation
const validateRateLimit = (windowMs = 15 * 60 * 1000, maxRequests = 100) => {
  const requestCounts = new Map();
  
  return (req, res, next) => {
    const clientId = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    // Get or create request history for this client
    if (!requestCounts.has(clientId)) {
      requestCounts.set(clientId, []);
    }
    
    const requests = requestCounts.get(clientId);
    
    // Remove old requests outside the window
    const recentRequests = requests.filter(time => time > windowStart);
    
    if (recentRequests.length >= maxRequests) {
      logger.warn('Rate limit exceeded', {
        clientId,
        requestCount: recentRequests.length,
        maxRequests,
        endpoint: req.path
      });
      
      return res.status(429).json({
        error: 'Rate limit exceeded',
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }
    
    // Add current request
    recentRequests.push(now);
    requestCounts.set(clientId, recentRequests);
    
    next();
  };
};

module.exports = {
  handleValidationErrors,
  validatePhoneNumber,
  validateLanguage,
  validateCoordinates,
  validatePagination,
  validateTriageInput,
  validateSMSInput,
  validateServiceInput,
  validateClinicianLogin,
  validateCaseUpdate,
  validateFileUpload,
  sanitizeHtml,
  validateRateLimit
};
