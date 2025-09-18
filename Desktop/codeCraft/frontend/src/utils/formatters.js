// Date and time formatting utilities
export const formatters = {
  // Date formatting
  date: (date, language = 'en', options = {}) => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      const defaultOptions = { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      };
      
      return new Intl.DateTimeFormat(locale, { ...defaultOptions, ...options })
        .format(new Date(date));
    } catch (error) {
      return new Date(date).toLocaleDateString();
    }
  },

  // Time formatting
  time: (date, language = 'en', options = {}) => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      const defaultOptions = { 
        hour: '2-digit', 
        minute: '2-digit' 
      };
      
      return new Intl.DateTimeFormat(locale, { ...defaultOptions, ...options })
        .format(new Date(date));
    } catch (error) {
      return new Date(date).toLocaleTimeString();
    }
  },

  // Relative time (e.g., "2 hours ago")
  relativeTime: (date, language = 'en') => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      
      const now = new Date();
      const target = new Date(date);
      const diffMs = target.getTime() - now.getTime();
      
      const intervals = [
        { unit: 'year', ms: 365 * 24 * 60 * 60 * 1000 },
        { unit: 'month', ms: 30 * 24 * 60 * 60 * 1000 },
        { unit: 'week', ms: 7 * 24 * 60 * 60 * 1000 },
        { unit: 'day', ms: 24 * 60 * 60 * 1000 },
        { unit: 'hour', ms: 60 * 60 * 1000 },
        { unit: 'minute', ms: 60 * 1000 }
      ];
      
      for (const interval of intervals) {
        const count = Math.floor(Math.abs(diffMs) / interval.ms);
        if (count >= 1) {
          return rtf.format(diffMs < 0 ? -count : count, interval.unit);
        }
      }
      
      return rtf.format(0, 'second');
    } catch (error) {
      const diffMinutes = Math.floor((new Date(date) - new Date()) / (1000 * 60));
      return diffMinutes === 0 ? 'now' : `${Math.abs(diffMinutes)} minutes ago`;
    }
  },

  // Number formatting
  number: (number, language = 'en', options = {}) => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      return new Intl.NumberFormat(locale, options).format(number);
    } catch (error) {
      return number.toString();
    }
  },

  // File size formatting
  fileSize: (bytes, language = 'en') => {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const size = parseFloat((bytes / Math.pow(k, i)).toFixed(1));
    
    return `${formatters.number(size, language)} ${sizes[i]}`;
  },

  // Distance formatting
  distance: (meters, language = 'en') => {
    if (meters < 1000) {
      return `${formatters.number(Math.round(meters), language)}m`;
    }
    
    const km = meters / 1000;
    return `${formatters.number(parseFloat(km.toFixed(1)), language)}km`;
  },

  // Percentage formatting
  percentage: (value, language = 'en', decimals = 1) => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      return new Intl.NumberFormat(locale, {
        style: 'percent',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(value);
    } catch (error) {
      return `${(value * 100).toFixed(decimals)}%`;
    }
  },

  // Currency formatting (if needed for costs)
  currency: (amount, currency = 'INR', language = 'en') => {
    try {
      const locale = language === 'hi' ? 'hi-IN' : language;
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency
      }).format(amount);
    } catch (error) {
      return `${currency} ${amount}`;
    }
  },

  // Phone number formatting
  phoneNumber: (phone, countryCode = null) => {
    if (!phone) return '';
    
    // Remove all non-digit characters
    const digits = phone.replace(/\D/g, '');
    
    // Apply basic formatting based on length
    if (digits.length === 10) {
      // Indian format: +91 98765 43210
      return `${digits.slice(0, 5)} ${digits.slice(5)}`;
    } else if (digits.length === 12 && digits.startsWith('91')) {
      // With country code: +91 98765 43210
      return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    } else if (digits.length === 11) {
      // US format fallback
      return `+${digits.slice(0, 1)} (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
    }
    
    return phone; // Return original if can't format
  },

  // Text truncation
  truncate: (text, maxLength = 100, suffix = '...') => {
    if (!text || text.length <= maxLength) return text;
    
    return text.slice(0, maxLength - suffix.length) + suffix;
  },

  // Capitalize first letter
  capitalize: (text) => {
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  },

  // Title case
  titleCase: (text) => {
    if (!text) return '';
    
    return text
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  },

  // Severity level formatting
  severityLevel: (severity, language = 'en') => {
    const severityMap = {
      en: {
        emergency: 'Emergency',
        high: 'High Priority',
        medium: 'Medium Priority', 
        low: 'Low Priority'
      },
      hi: {
        emergency: 'आपातकाल',
        high: 'उच्च प्राथमिकता',
        medium: 'मध्यम प्राथमिकता',
        low: 'कम प्राथमिकता'
      }
    };
    
    const translations = severityMap[language] || severityMap.en;
    return translations[severity] || severity;
  },

  // Service type formatting
  serviceType: (type, language = 'en') => {
    const typeMap = {
      en: {
        clinic: 'Clinic',
        hospital: 'Hospital',
        pharmacy: 'Pharmacy',
        emergency: 'Emergency'
      },
      hi: {
        clinic: 'क्लिनिक',
        hospital: 'अस्पताल',
        pharmacy: 'फार्मेसी',
        emergency: 'आपातकाल'
      }
    };
    
    const translations = typeMap[language] || typeMap.en;
    return translations[type] || type;
  },

  // Operating hours formatting
  operatingHours: (hours, language = 'en') => {
    if (!hours) return language === 'hi' ? 'समय उपलब्ध नहीं' : 'Hours not available';
    if (typeof hours === 'string') return hours;
    
    // If hours is an object with days
    const today = new Date().toLocaleDateString('en', { weekday: 'long' }).toLowerCase();
    const todayHours = hours[today];
    
    if (!todayHours) {
      return language === 'hi' ? 'समय उपलब्ध नहीं' : 'Hours not available';
    }
    
    if (todayHours === 'closed') {
      return language === 'hi' ? 'बंद' : 'Closed';
    }
    
    if (todayHours === '24/7') {
      return language === 'hi' ? '२४/७' : '24/7';
    }
    
    return todayHours;
  },

  // Clean text for display
  cleanText: (text) => {
    if (!text) return '';
    
    return text
      .replace(/\s+/g, ' ') // Replace multiple whitespaces with single space
      .replace(/[^\w\s\-\.,!?\u0900-\u097F]/g, '') // Remove special characters except basic punctuation and Hindi chars
      .trim();
  },

  // Format confidence score
  confidence: (score) => {
    if (typeof score !== 'number') return 'N/A';
    
    const percentage = Math.round(score * 100);
    
    if (percentage >= 90) return `${percentage}% (Very High)`;
    if (percentage >= 75) return `${percentage}% (High)`;
    if (percentage >= 50) return `${percentage}% (Medium)`;
    return `${percentage}% (Low)`;
  }
};

// Export individual formatters for convenience
export const {
  date,
  time,
  relativeTime,
  number,
  fileSize,
  distance,
  percentage,
  currency,
  phoneNumber,
  truncate,
  capitalize,
  titleCase,
  severityLevel,
  serviceType,
  operatingHours,
  cleanText,
  confidence
} = formatters;
