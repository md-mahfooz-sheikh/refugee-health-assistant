const express = require('express');
const cors = require('cors');
const { corsOptions } = require('../middleware/security');
const { generalLimiter } = require('../middleware/rateLimiting');
const { handleValidationErrors } = require('../middleware/validation');

// Import route modules
const triageRoutes = require('./triage');
const smsRoutes = require('./sms');
const clinicianRoutes = require('./clinician');
const servicesRoutes = require('./services');
const uploadRoutes = require('./upload');

const router = express.Router();

// Apply CORS
router.use(cors(corsOptions));

// Apply general rate limiting
router.use(generalLimiter);

// Health check endpoint
router.get('/health', (req, res) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    services: {
      database: checkDatabaseHealth(),
      sms: checkSMSHealth(),
      ai: checkAIHealth(),
      storage: checkStorageHealth()
    }
  };

  const overallHealthy = Object.values(health.services).every(service => service.status === 'healthy');
  
  res.status(overallHealthy ? 200 : 503).json(health);
});

// Service health checks
function checkDatabaseHealth() {
  try {
    const Database = require('better-sqlite3');
    const db = new Database(process.env.DATABASE_URL || './refugee_health.db');
    db.prepare('SELECT 1').get();
    db.close();
    return { status: 'healthy', message: 'Database connection successful' };
  } catch (error) {
    return { status: 'unhealthy', message: error.message };
  }
}

function checkSMSHealth() {
  try {
    const smsService = require('../services/smsService');
    const config = smsService.getConfig();
    return {
      status: config.configured ? 'healthy' : 'degraded',
      message: config.configured ? 'SMS service configured' : 'SMS service not configured',
      provider: config.provider
    };
  } catch (error) {
    return { status: 'unhealthy', message: error.message };
  }
}

function checkAIHealth() {
  try {
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
    return {
      status: hasOpenAIKey ? 'healthy' : 'degraded',
      message: hasOpenAIKey ? 'AI service configured' : 'AI service not configured - using rule-based fallback',
      fallback_available: true
    };
  } catch (error) {
    return { status: 'unhealthy', message: error.message };
  }
}

function checkStorageHealth() {
  try {
    const fs = require('fs');
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    return { status: 'healthy', message: 'Storage accessible' };
  } catch (error) {
    return { status: 'unhealthy', message: error.message };
  }
}

// API information endpoint
router.get('/info', (req, res) => {
  res.json({
    name: 'Refugee Health Assistant API',
    version: '1.0.0',
    description: 'AI-enabled virtual health assistant for refugee communities',
    endpoints: {
      triage: '/api/triage',
      sms: '/api/sms',
      clinician: '/api/clinician',
      services: '/api/services',
      upload: '/api/upload'
    },
    supported_languages: ['en', 'hi', 'fr'],
    features: {
      offline_capable: true,
      multilingual: true,
      sms_fallback: !!process.env.TWILIO_ACCOUNT_SID,
      ai_enhanced: !!process.env.OPENAI_API_KEY
    }
  });
});

// Mount route modules
router.use('/triage', triageRoutes);
router.use('/sms', smsRoutes);
router.use('/clinician', clinicianRoutes);
router.use('/services', servicesRoutes);
router.use('/upload', uploadRoutes);

// Generic error response for API routes
router.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.details || err.message
    });
  }
  next(err);
});

module.exports = router;
