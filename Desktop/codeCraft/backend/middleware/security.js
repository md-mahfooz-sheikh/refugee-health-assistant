const helmet = require('helmet');
const crypto = require('crypto');
const logger = require('../utils/logger');

// Security headers
const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:"],
      scriptSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    }
  },
  crossOriginEmbedderPolicy: false
});

// Generate request ID for tracking
const requestId = (req, res, next) => {
  req.id = crypto.randomUUID();
  res.set('X-Request-ID', req.id);
  next();
};

// Log security events
const logSecurityEvent = (event, req, details = {}) => {
  logger.warn('Security event', {
    event,
    requestId: req.id,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    path: req.path,
    method: req.method,
    ...details
  });
};

// Input sanitization
const sanitizeInput = (req, res, next) => {
  const sanitize = (obj) => {
    if (typeof obj !== 'object' || obj === null) return obj;
    
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        // Remove potential XSS vectors
        sanitized[key] = value
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
          .replace(/javascript:/gi, '')
          .replace(/on\w+\s*=/gi, '')
          .replace(/data:text\/html/gi, '');
      } else if (typeof value === 'object') {
        sanitized[key] = sanitize(value);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  };

  req.body = sanitize(req.body);
  req.query = sanitize(req.query);
  req.params = sanitize(req.params);
  
  next();
};

// Detect suspicious patterns
const detectSuspiciousActivity = (req, res, next) => {
  const suspiciousPatterns = [
    /(\<|%3C)script(\>|%3E)/i,
    /javascript:/i,
    /vbscript:/i,
    /(union|select|insert|update|delete|drop|create|alter)\s+/i,
    /(\<|%3C)iframe/i,
    /document\.cookie/i,
    /document\.location/i,
    /window\.location/i
  ];

  const checkString = (str) => {
    return suspiciousPatterns.some(pattern => pattern.test(str));
  };

  const checkObject = (obj, path = '') => {
    if (typeof obj === 'string') {
      if (checkString(obj)) {
        logSecurityEvent('suspicious_input', req, {
          path: path,
          content: obj.substring(0, 100)
        });
        return true;
      }
    } else if (typeof obj === 'object' && obj !== null) {
      for (const [key, value] of Object.entries(obj)) {
        if (checkObject(value, `${path}.${key}`)) {
          return true;
        }
      }
    }
    return false;
  };

  // Check all input sources
  const hasSuspiciousInput = 
    checkObject(req.body, 'body') ||
    checkObject(req.query, 'query') ||
    checkObject(req.params, 'params');

  if (hasSuspiciousInput) {
    return res.status(400).json({
      error: 'Invalid input detected',
      message: 'Request contains potentially harmful content'
    });
  }

  next();
};

// File upload security
const validateFileUpload = (req, res, next) => {
  if (!req.file && !req.files) {
    return next();
  }

  const files = req.files || [req.file];
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const maxSize = 5 * 1024 * 1024; // 5MB

  for (const file of files) {
    if (!file) continue;

    // Check file type
    if (!allowedTypes.includes(file.mimetype)) {
      logSecurityEvent('invalid_file_type', req, {
        filename: file.originalname,
        mimetype: file.mimetype
      });
      return res.status(400).json({
        error: 'Invalid file type',
        message: 'Only JPEG, PNG, and WebP images are allowed'
      });
    }

    // Check file size
    if (file.size > maxSize) {
      logSecurityEvent('file_too_large', req, {
        filename: file.originalname,
        size: file.size
      });
      return res.status(400).json({
        error: 'File too large',
        message: 'File size must be less than 5MB'
      });
    }

    // Check filename for suspicious patterns
    if (checkString(file.originalname)) {
      logSecurityEvent('suspicious_filename', req, {
        filename: file.originalname
      });
      return res.status(400).json({
        error: 'Invalid filename',
        message: 'Filename contains invalid characters'
      });
    }
  }

  next();
};

// Honeypot trap for bots
const honeypot = (req, res, next) => {
  const honeypotField = req.body.email_confirm || req.body.website || req.body.url;
  
  if (honeypotField) {
    logSecurityEvent('honeypot_triggered', req, {
      honeypotField: honeypotField
    });
    
    // Silently reject bot requests
    return res.status(200).json({ message: 'Request processed' });
  }
  
  next();
};

// Prevent parameter pollution
const preventParameterPollution = (req, res, next) => {
  const checkForArrays = (obj) => {
    for (const [key, value] of Object.entries(obj)) {
      if (Array.isArray(value) && value.length > 1) {
        // Only allow arrays for specific fields
        const allowedArrayFields = ['images', 'symptoms', 'languages_supported', 'services_offered'];
        
        if (!allowedArrayFields.includes(key)) {
          logSecurityEvent('parameter_pollution', req, {
            field: key,
            valueCount: value.length
          });
          return false;
        }
      }
    }
    return true;
  };

  if (!checkForArrays(req.query) || !checkForArrays(req.body)) {
    return res.status(400).json({
      error: 'Parameter pollution detected',
      message: 'Duplicate parameters not allowed'
    });
  }

  next();
};

// IP geolocation check (basic)
const checkGeolocation = (req, res, next) => {
  const clientIp = req.ip;
  
  // Skip for development
  if (process.env.NODE_ENV === 'development') {
    return next();
  }
  
  // Skip for private IPs
  if (isPrivateIP(clientIp)) {
    return next();
  }
  
  // Here you could integrate with a geolocation service
  // to block requests from suspicious locations
  
  next();
};

// Check if IP is private
const isPrivateIP = (ip) => {
  const privateRanges = [
    /^127\./, // 127.0.0.1 (localhost)
    /^192\.168\./, // 192.168.0.0/16
    /^10\./, // 10.0.0.0/8
    /^172\.(1[6-9]|2\d|3[01])\./ // 172.16.0.0/12
  ];
  
  return privateRanges.some(range => range.test(ip));
};

// CORS configuration for security
const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      'https://your-frontend-domain.com',
      process.env.FRONTEND_URL
    ].filter(Boolean);

    // Allow requests with no origin (mobile apps, etc.)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      logSecurityEvent('cors_violation', { headers: { origin } }, {
        origin: origin,
        allowed: allowedOrigins
      });
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
};

// Security middleware composition
const applySecurity = [
  requestId,
  securityHeaders,
  sanitizeInput,
  detectSuspiciousActivity,
  preventParameterPollution,
  honeypot,
  checkGeolocation
];

module.exports = {
  securityHeaders,
  requestId,
  sanitizeInput,
  detectSuspiciousActivity,
  validateFileUpload,
  honeypot,
  preventParameterPollution,
  checkGeolocation,
  corsOptions,
  applySecurity,
  logSecurityEvent
};
