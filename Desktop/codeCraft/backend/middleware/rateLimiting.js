const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

// General rate limiting
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn('Rate limit exceeded', {
      ip: req.ip,
      endpoint: req.path,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Rate limit exceeded',
      message: 'Too many requests from this IP, please try again later',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  }
});

// Triage endpoint rate limiting (more restrictive)
const triageLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // Limit each IP to 10 triage requests per 5 minutes
  message: {
    error: 'Too many triage requests, please wait before submitting again',
    retryAfter: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use phone number if available for better user experience
    const phone = req.body.phone;
    return phone || req.ip;
  },
  handler: (req, res) => {
    logger.warn('Triage rate limit exceeded', {
      ip: req.ip,
      phone: req.body.phone,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Too many triage requests',
      message: 'Please wait a few minutes before submitting another request',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000),
      emergency_guidance: 'For emergencies, call 108 immediately'
    });
  }
});

// SMS rate limiting (very restrictive)
const smsLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // Limit each IP to 5 SMS requests per hour
  message: {
    error: 'SMS rate limit exceeded',
    retryAfter: '1 hour'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn('SMS rate limit exceeded', {
      ip: req.ip,
      to: req.body.to,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'SMS rate limit exceeded',
      message: 'Too many SMS requests, please try again later',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  }
});

// Login rate limiting
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 login attempts per 15 minutes
  skipSuccessfulRequests: true,
  message: {
    error: 'Too many login attempts, please try again later',
    retryAfter: '15 minutes'
  },
  handler: (req, res) => {
    logger.warn('Login rate limit exceeded', {
      ip: req.ip,
      email: req.body.email,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Too many login attempts',
      message: 'Account temporarily locked due to too many failed attempts',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  }
});

// File upload rate limiting
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // Limit each IP to 20 uploads per 10 minutes
  message: {
    error: 'Upload rate limit exceeded',
    retryAfter: '10 minutes'
  },
  handler: (req, res) => {
    logger.warn('Upload rate limit exceeded', {
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Upload rate limit exceeded',
      message: 'Too many file uploads, please wait before uploading again',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  }
});

// API key rate limiting (for authenticated requests)
const apiKeyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute for authenticated users
  keyGenerator: (req) => {
    return req.user ? `user:${req.user.id}` : req.ip;
  },
  handler: (req, res) => {
    logger.warn('API rate limit exceeded', {
      userId: req.user?.id,
      ip: req.ip,
      endpoint: req.path
    });
    
    res.status(429).json({
      error: 'API rate limit exceeded',
      message: 'Too many API requests, please slow down',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
    });
  }
});

// Progressive rate limiting based on severity
const createProgressiveLimiter = (baseLimits) => {
  return (req, res, next) => {
    const severity = req.body.severity || 'medium';
    
    const limits = {
      emergency: { windowMs: 1 * 60 * 1000, max: 3 }, // 3 per minute for emergencies
      high: { windowMs: 2 * 60 * 1000, max: 5 },      // 5 per 2 minutes for high
      medium: { windowMs: 5 * 60 * 1000, max: 8 },    // 8 per 5 minutes for medium
      low: { windowMs: 10 * 60 * 1000, max: 10 },     // 10 per 10 minutes for low
      ...baseLimits
    };
    
    const limit = limits[severity] || limits.medium;
    
    const dynamicLimiter = rateLimit({
      windowMs: limit.windowMs,
      max: limit.max,
      keyGenerator: (req) => `${req.ip}:${severity}`,
      handler: (req, res) => {
        logger.warn('Progressive rate limit exceeded', {
          ip: req.ip,
          severity: severity,
          limit: limit
        });
        
        res.status(429).json({
          error: 'Rate limit exceeded for ' + severity + ' priority',
          retryAfter: Math.ceil(limit.windowMs / 1000)
        });
      }
    });
    
    dynamicLimiter(req, res, next);
  };
};

// IP whitelist for trusted sources
const createWhitelistLimiter = (whitelist = []) => {
  return (req, res, next) => {
    const clientIp = req.ip || req.connection.remoteAddress;
    
    // Skip rate limiting for whitelisted IPs
    if (whitelist.includes(clientIp)) {
      return next();
    }
    
    // Apply general limiting for non-whitelisted IPs
    generalLimiter(req, res, next);
  };
};

// Health check endpoint (no rate limiting)
const healthCheckLimiter = (req, res, next) => {
  if (req.path === '/health' || req.path === '/api/health') {
    return next();
  }
  
  generalLimiter(req, res, next);
};

module.exports = {
  generalLimiter,
  triageLimiter,
  smsLimiter,
  loginLimiter,
  uploadLimiter,
  apiKeyLimiter,
  createProgressiveLimiter,
  createWhitelistLimiter,
  healthCheckLimiter
};
