import { REGEX_PATTERNS, UPLOAD_CONSTRAINTS } from './constants';

export class ValidationError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export const validators = {
  // Basic validators
  required: (value, fieldName = 'Field') => {
    if (!value || (typeof value === 'string' && !value.trim())) {
      throw new ValidationError(`${fieldName} is required`);
    }
    return true;
  },

  minLength: (value, minLength, fieldName = 'Field') => {
    if (typeof value !== 'string' || value.length < minLength) {
      throw new ValidationError(`${fieldName} must be at least ${minLength} characters`);
    }
    return true;
  },

  maxLength: (value, maxLength, fieldName = 'Field') => {
    if (typeof value === 'string' && value.length > maxLength) {
      throw new ValidationError(`${fieldName} must be no more than ${maxLength} characters`);
    }
    return true;
  },

  // Symptom validation
  symptoms: (symptoms) => {
    validators.required(symptoms, 'Symptoms');
    validators.minLength(symptoms, 5, 'Symptoms');
    validators.maxLength(symptoms, 1000, 'Symptoms');

    // Check for potentially harmful content
    const harmfulPatterns = [
      /script[^>]*>/i,
      /javascript:/i,
      /on\w+\s*=/i
    ];

    for (const pattern of harmfulPatterns) {
      if (pattern.test(symptoms)) {
        throw new ValidationError('Symptoms contain invalid content');
      }
    }

    return true;
  },

  // Phone number validation
  phoneNumber: (phone) => {
    if (!phone) return true; // Optional field
    
    if (!REGEX_PATTERNS.PHONE.test(phone)) {
      throw new ValidationError('Invalid phone number format');
    }
    
    // Remove all non-digit characters for length check
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      throw new ValidationError('Phone number must be between 7 and 15 digits');
    }
    
    return true;
  },

  // Email validation
  email: (email) => {
    if (!email) return true; // Optional field
    
    if (!REGEX_PATTERNS.EMAIL.test(email)) {
      throw new ValidationError('Invalid email format');
    }
    
    return true;
  },

  // Location validation
  coordinates: (lat, lng) => {
    if (lat !== undefined && lng !== undefined) {
      if (!REGEX_PATTERNS.COORDINATES.test(lat.toString()) || 
          !REGEX_PATTERNS.COORDINATES.test(lng.toString())) {
        throw new ValidationError('Invalid coordinates format');
      }
      
      const latitude = parseFloat(lat);
      const longitude = parseFloat(lng);
      
      if (latitude < -90 || latitude > 90) {
        throw new ValidationError('Latitude must be between -90 and 90');
      }
      
      if (longitude < -180 || longitude > 180) {
        throw new ValidationError('Longitude must be between -180 and 180');
      }
    }
    
    return true;
  },

  // File validation
  imageFile: (file) => {
    if (!file) return true; // Optional
    
    // Check file size
    if (file.size > UPLOAD_CONSTRAINTS.MAX_FILE_SIZE) {
      const maxSizeMB = UPLOAD_CONSTRAINTS.MAX_FILE_SIZE / (1024 * 1024);
      throw new ValidationError(`File size must be less than ${maxSizeMB}MB`);
    }
    
    // Check file type
    if (!UPLOAD_CONSTRAINTS.ALLOWED_TYPES.includes(file.type)) {
      throw new ValidationError('File type not supported. Use JPEG, PNG, or WebP');
    }
    
    return true;
  },

  // Language validation
  language: (lang) => {
    const supportedLanguages = ['en', 'ar', 'fr', 'es', 'de'];
    if (lang && !supportedLanguages.includes(lang)) {
      throw new ValidationError('Unsupported language');
    }
    return true;
  },

  // Severity validation
  severity: (severity) => {
    const validSeverities = ['emergency', 'high', 'medium', 'low'];
    if (severity && !validSeverities.includes(severity)) {
      throw new ValidationError('Invalid severity level');
    }
    return true;
  },

  // Age validation (if provided)
  age: (age) => {
    if (age !== undefined && age !== null) {
      const ageNum = parseInt(age);
      if (isNaN(ageNum) || ageNum < 0 || ageNum > 150) {
        throw new ValidationError('Age must be between 0 and 150');
      }
    }
    return true;
  }
};

// Composite validators
export const validateTriageSubmission = (data) => {
  const errors = [];

  try {
    validators.symptoms(data.symptoms);
  } catch (error) {
    errors.push(error.message);
  }

  try {
    validators.phoneNumber(data.phoneNumber);
  } catch (error) {
    errors.push(error.message);
  }

  try {
    validators.language(data.language);
  } catch (error) {
    errors.push(error.message);
  }

  if (data.location) {
    try {
      validators.coordinates(data.location.lat, data.location.lng);
    } catch (error) {
      errors.push(error.message);
    }
  }

  if (data.images && Array.isArray(data.images)) {
    if (data.images.length > UPLOAD_CONSTRAINTS.MAX_FILES) {
      errors.push(`Maximum ${UPLOAD_CONSTRAINTS.MAX_FILES} images allowed`);
    }

    data.images.forEach((file, index) => {
      try {
        validators.imageFile(file);
      } catch (error) {
        errors.push(`Image ${index + 1}: ${error.message}`);
      }
    });
  }

  if (errors.length > 0) {
    throw new ValidationError(errors.join('; '));
  }

  return true;
};

// Sanitization functions
export const sanitize = {
  text: (text) => {
    if (typeof text !== 'string') return text;
    
    return text
      .trim()
      .replace(/[<>]/g, '') // Remove potential HTML tags
      .replace(/javascript:/gi, '') // Remove javascript: URLs
      .replace(/on\w+\s*=/gi, ''); // Remove event handlers
  },

  phoneNumber: (phone) => {
    if (typeof phone !== 'string') return phone;
    
    // Keep only digits, spaces, hyphens, parentheses, and plus sign
    return phone.replace(/[^\d\s\-\(\)\+]/g, '');
  },

  filename: (filename) => {
    if (typeof filename !== 'string') return filename;
    
    // Remove path traversal and dangerous characters
    return filename
      .replace(/[\/\\:*?"<>|]/g, '')
      .replace(/\.\./g, '')
      .trim();
  }
};

// Form validation helper
export const validateForm = async (formData, rules) => {
  const errors = {};
  
  for (const [field, fieldRules] of Object.entries(rules)) {
    const value = formData[field];
    
    for (const rule of fieldRules) {
      try {
        if (typeof rule === 'function') {
          await rule(value, field);
        } else if (typeof rule === 'object' && rule.validator) {
          await rule.validator(value, field, rule.params);
        }
      } catch (error) {
        errors[field] = error.message;
        break; // Stop on first error for this field
      }
    }
  }
  
  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
};

// Real-time validation hook helper
export const createValidator = (validationRules) => {
  return (formData) => {
    try {
      return validateForm(formData, validationRules);
    } catch (error) {
      return {
        isValid: false,
        errors: { general: error.message }
      };
    }
  };
};
