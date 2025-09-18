const logger = require('../utils/logger');

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized access') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Rate limit exceeded', retryAfter = 60) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
    this.retryAfter = retryAfter;
  }
}

// Error handler middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error details
  logger.error('Error occurred', {
    error: {
      message: error.message,
      stack: error.stack,
      code: error.code,
      statusCode: error.statusCode
    },
    request: {
      id: req.id,
      method: req.method,
      url: req.url,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id
    }
  });

  // Mongoose/MongoDB errors
  if (err.name === 'CastError') {
    const message = 'Invalid resource ID';
    error = new ValidationError(message);
  }

  if (err.code === 11000) {
    const message = 'Duplicate resource';
    error = new ConflictError(message);
  }

  if (err.name === 'ValidationError') {
    const message = 'Validation failed';
    const details = Object.values(err.errors).map(val => val.message);
    error = new ValidationError(message, details);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token';
    error = new UnauthorizedError(message);
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token expired';
    error = new UnauthorizedError(message);
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large';
    error = new ValidationError(message);
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = 'Unexpected field';
    error = new ValidationError(message);
  }

  // SQLite errors
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    const message = 'Resource already exists';
    error = new ConflictError(message);
  }

  if (err.code === 'SQLITE_CONSTRAINT_FOREIGN') {
    const message = 'Invalid reference';
    error = new ValidationError(message);
  }

  // Network/API errors
  if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED') {
    const message = 'External service unavailable';
    error = new AppError(message, 503, 'SERVICE_UNAVAILABLE');
  }

  // Twilio errors
  if (err.code && err.code.toString().startsWith('2')) {
    const message = 'SMS service error';
    error = new AppError(message, 502, 'SMS_SERVICE_ERROR');
  }

  // OpenAI errors
  if (err.type === 'invalid_request_error') {
    const message = 'AI service error';
    error = new AppError(message, 502, 'AI_SERVICE_ERROR');
  }

  // Default to 500 server error
  if (!error.statusCode) {
    error = new AppError('Internal server error', 500, 'INTERNAL_ERROR');
  }

  // Prepare error response
  const response = {
    error: {
      message: error.message,
      code: error.code,
      ...(error.details && { details: error.details }),
      ...(error.retryAfter && { retryAfter: error.retryAfter })
    },
    requestId: req.id
  };

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    response.error.stack = error.stack;
  }

  // Add emergency guidance for health-related errors
  if (req.path.includes('/triage') || req.path.includes('/sms')) {
    const language = req.body?.language || req.query?.language || 'en';
    
    const emergencyMessages = {
      en: 'For medical emergencies, call 108 immediately',
      hi: 'चिकित्सा आपातकाल के लिए तुरंत 108 कॉल करें'
    };
    
    response.emergency_guidance = emergencyMessages[language] || emergencyMessages.en;
  }

  res.status(error.statusCode || 500).json(response);
};

// 404 handler for unmatched routes
const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

// Async error wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Error reporting for critical errors
const reportCriticalError = (error, context = {}) => {
  if (error.statusCode >= 500 || !error.statusCode) {
    // In production, you might want to send this to an error monitoring service
    logger.error('Critical error reported', {
      error: {
        message: error.message,
        stack: error.stack,
        code: error.code
      },
      context,
      timestamp: new Date().toISOString(),
      severity: 'critical'
    });
    
    // Here you could integrate with services like Sentry, Rollbar, etc.
    // Sentry.captureException(error, { extra: context });
  }
};

// Health check error handler
const healthCheckError = (error) => {
  logger.warn('Health check failed', {
    error: error.message,
    component: error.component || 'unknown'
  });
  
  return {
    status: 'error',
    component: error.component || 'unknown',
    error: error.message,
    timestamp: new Date().toISOString()
  };
};

module.exports = {
  // Error classes
  AppError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  RateLimitError,
  
  // Middleware
  errorHandler,
  notFoundHandler,
  asyncHandler,
  
  // Utilities
  reportCriticalError,
  healthCheckError
};
