// Application constants
export const APP_NAME = 'Health Assistant for Refugees';
export const APP_VERSION = '1.0.0';

// Supported languages
export const SUPPORTED_LANGUAGES = ['en', 'hi', 'fr'];
export const RTL_LANGUAGES = []; // Hindi uses LTR script

// API endpoints
export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

// Triage severity levels
export const SEVERITY_LEVELS = {
  EMERGENCY: 'emergency',
  HIGH: 'high', 
  MEDIUM: 'medium',
  LOW: 'low'
};

// Severity colors
export const SEVERITY_COLORS = {
  [SEVERITY_LEVELS.EMERGENCY]: '#ff4444',
  [SEVERITY_LEVELS.HIGH]: '#ff8800',
  [SEVERITY_LEVELS.MEDIUM]: '#ffaa00',
  [SEVERITY_LEVELS.LOW]: '#44aa44'
};

// Service types
export const SERVICE_TYPES = {
  CLINIC: 'clinic',
  HOSPITAL: 'hospital',
  PHARMACY: 'pharmacy',
  EMERGENCY: 'emergency'
};

// File upload constraints
export const UPLOAD_CONSTRAINTS = {
  MAX_FILE_SIZE: 5 * 1024 * 1024, // 5MB
  MAX_FILES: 3,
  ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  THUMBNAIL_SIZE: 150
};

// Cache durations (in milliseconds)
export const CACHE_DURATIONS = {
  SERVICES: 30 * 60 * 1000, // 30 minutes
  TRANSLATIONS: 24 * 60 * 60 * 1000, // 24 hours
  USER_PREFERENCES: 7 * 24 * 60 * 60 * 1000 // 7 days
};

// Sync priorities
export const SYNC_PRIORITIES = {
  HIGH: 'high',
  NORMAL: 'normal',
  LOW: 'low'
};

// Emergency keywords for client-side triage
export const EMERGENCY_KEYWORDS = [
  'chest pain',
  'difficulty breathing',
  'severe bleeding',
  'unconscious',
  'suicide',
  'overdose',
  'seizure',
  'stroke symptoms',
  'heart attack',
  'choking'
];

// High priority keywords
export const HIGH_PRIORITY_KEYWORDS = [
  'high fever',
  'vomiting blood',
  'severe pain',
  'broken bone',
  'head injury',
  'allergic reaction',
  'severe burn',
  'severe cut'
];

// Medium priority keywords
export const MEDIUM_PRIORITY_KEYWORDS = [
  'fever',
  'cough',
  'headache',
  'nausea',
  'diarrhea',
  'rash',
  'sore throat',
  'body aches'
];

// Geolocation settings
export const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000, // 10 seconds
  maximumAge: 5 * 60 * 1000 // 5 minutes cache
};

// Network timeout settings
export const NETWORK_TIMEOUTS = {
  API_REQUEST: 10000, // 10 seconds
  IMAGE_UPLOAD: 30000, // 30 seconds
  SMS_SEND: 5000 // 5 seconds
};

// Storage keys
export const STORAGE_KEYS = {
  LANGUAGE: 'preferredLanguage',
  THEME: 'preferredTheme',
  LOCATION_CONSENT: 'locationConsent',
  NOTIFICATION_CONSENT: 'notificationConsent',
  LAST_SYNC: 'lastSyncTime',
  USER_ID: 'userId',
  SESSION_COUNT: 'sessionCount'
};

// Accessibility settings
export const ACCESSIBILITY = {
  MIN_TOUCH_TARGET: 44, // 44px minimum touch target
  FONT_SCALE_FACTOR: 1.2,
  HIGH_CONTRAST_RATIO: 4.5,
  ANIMATION_DURATION: {
    SHORT: 150,
    MEDIUM: 300,
    LONG: 500
  }
};

// Voice recognition settings
export const VOICE_RECOGNITION = {
  LANGUAGES: {
    'en': 'en-US',
    'hi': 'hi-IN',
    'fr': 'fr-FR',
    'es': 'es-ES',
    'de': 'de-DE'
  },
  MAX_ALTERNATIVES: 3,
  INTERIM_RESULTS: false,
  CONTINUOUS: false
};

// Notification settings
export const NOTIFICATIONS = {
  PERMISSION_TIMEOUT: 5000,
  DEFAULT_ICON: '/icons/icon-192x192.png',
  DEFAULT_BADGE: '/icons/icon-192x192.png',
  VIBRATION_PATTERN: [100, 50, 100]
};

// Error messages
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'network_error',
  TIMEOUT_ERROR: 'timeout_error', 
  VALIDATION_ERROR: 'validation_error',
  STORAGE_ERROR: 'storage_error',
  PERMISSION_ERROR: 'permission_error'
};

// RegEx patterns
export const REGEX_PATTERNS = {
  PHONE: /^\+?[\d\s\-\(\)]+$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  COORDINATES: /^-?\d+\.?\d*$/
};

// Default user preferences
export const DEFAULT_PREFERENCES = {
  language: 'en',
  theme: 'light',
  notifications: true,
  voiceInput: true,
  locationSharing: false,
  highContrast: false,
  reducedMotion: false
};

// Performance thresholds
export const PERFORMANCE_THRESHOLDS = {
  SLOW_CONNECTION_THRESHOLD: 1000, // 1 second
  LARGE_FILE_THRESHOLD: 1024 * 1024, // 1MB
  MAX_CONCURRENT_UPLOADS: 2,
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY_MS: 1000
};
