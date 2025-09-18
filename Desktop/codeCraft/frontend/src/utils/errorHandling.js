// Error handling utilities
export class AppError extends Error {
  constructor(message, code = null, type = 'GENERIC_ERROR') {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.type = type;
    this.timestamp = new Date().toISOString();
  }
}

export class NetworkError extends AppError {
  constructor(message, status = null) {
    super(message, status, 'NETWORK_ERROR');
    this.status = status;
  }
}

export class ValidationError extends AppError {
  constructor(message, field = null) {
    super(message, null, 'VALIDATION_ERROR');
    this.field = field;
  }
}

export class StorageError extends AppError {
  constructor(message) {
    super(message, null, 'STORAGE_ERROR');
  }
}

export const errorHandler = {
  // Log error with context
  logError: (error, context = {}) => {
    const errorInfo = {
      message: error.message,
      stack: error.stack,
      type: error.type || 'UNKNOWN_ERROR',
      code: error.code,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      context
    };

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Error logged:', errorInfo);
    }

    // Store in local storage for later reporting
    try {
      const errors = JSON.parse(localStorage.getItem('errorLogs') || '[]');
      errors.push(errorInfo);
      
      // Keep only last 50 errors
      if (errors.length > 50) {
        errors.splice(0, errors.length - 50);
      }
      
      localStorage.setItem('errorLogs', JSON.stringify(errors));
    } catch (storageError) {
      console.warn('Failed to store error log:', storageError);
    }
  },

  // Handle API errors
  handleApiError: (error, context = {}) => {
    let userMessage = 'An unexpected error occurred';
    let severity = 'medium';

    if (error instanceof NetworkError) {
      if (error.status === 404) {
        userMessage = 'Service not found';
      } else if (error.status === 429) {
        userMessage = 'Too many requests. Please try again later';
      } else if (error.status === 500) {
        userMessage = 'Server error. Please try again';
        severity = 'high';
      } else if (error.status >= 400 && error.status < 500) {
        userMessage = 'Request error. Please check your input';
      } else {
        userMessage = 'Network error. Please check your connection';
      }
    }

    errorHandler.logError(error, { ...context, apiError: true });
    
    return {
      userMessage,
      severity,
      canRetry: error.status !== 400 && error.status !== 401 && error.status !== 403
    };
  },

  // Handle form validation errors
  handleValidationError: (error, translate) => {
    const message = translate ? translate(error.message) : error.message;
    
    return {
      userMessage: message,
      field: error.field,
      severity: 'low',
      canRetry: true
    };
  },

  // Handle offline errors
  handleOfflineError: (error, translate) => {
    const message = translate ? 
      translate('errors.offline_mode') : 
      'You are offline. Data will sync when connection is restored';
    
    return {
      userMessage: message,
      severity: 'medium',
      canRetry: false,
      isOffline: true
    };
  },

  // Handle storage errors
  handleStorageError: (error, translate) => {
    const message = translate ? 
      translate('errors.storage_full') : 
      'Storage is full. Please clear some data';
    
    return {
      userMessage: message,
      severity: 'high',
      canRetry: false
    };
  },

  // Generic error handler
  handle: (error, translate = null, context = {}) => {
    // Handle different error types
    if (error instanceof NetworkError) {
      return errorHandler.handleApiError(error, context);
    }
    
    if (error instanceof ValidationError) {
      return errorHandler.handleValidationError(error, translate);
    }
    
    if (error instanceof StorageError) {
      return errorHandler.handleStorageError(error, translate);
    }
    
    if (!navigator.onLine) {
      return errorHandler.handleOfflineError(error, translate);
    }

    // Generic error handling
    errorHandler.logError(error, context);
    
    const message = translate ? 
      translate('errors.generic') : 
      'Something went wrong. Please try again';
    
    return {
      userMessage: message,
      severity: 'medium',
      canRetry: true
    };
  },

  // Retry mechanism with exponential backoff
  withRetry: async (fn, maxAttempts = 3, baseDelay = 1000) => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        if (attempt === maxAttempts) {
          throw error;
        }
        
        // Don't retry validation errors or 4xx errors
        if (error instanceof ValidationError || 
            (error instanceof NetworkError && error.status >= 400 && error.status < 500)) {
          throw error;
        }
        
        // Exponential backoff
        const delay = baseDelay * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  },

  // Get error logs for reporting
  getErrorLogs: () => {
    try {
      return JSON.parse(localStorage.getItem('errorLogs') || '[]');
    } catch (error) {
      return [];
    }
  },

  // Clear error logs
  clearErrorLogs: () => {
    try {
      localStorage.removeItem('errorLogs');
    } catch (error) {
      console.warn('Failed to clear error logs:', error);
    }
  },

  // Report errors to server (if implemented)
  reportErrors: async () => {
    const errors = errorHandler.getErrorLogs();
    if (errors.length === 0) return;

    try {
      // Only report in production and when online
      if (process.env.NODE_ENV === 'production' && navigator.onLine) {
        await fetch('/api/errors/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ errors })
        });
        
        // Clear logs after successful report
        errorHandler.clearErrorLogs();
      }
    } catch (error) {
      console.warn('Failed to report errors:', error);
    }
  }
};

// Utility functions for common error scenarios
export const errorUtils = {
  // Wrap async functions with error handling
  safeAsync: (asyncFn, fallbackValue = null) => {
    return async (...args) => {
      try {
        return await asyncFn(...args);
      } catch (error) {
        errorHandler.logError(error, { function: asyncFn.name, args });
        return fallbackValue;
      }
    };
  },

  // Wrap functions that might throw
  safe: (fn, fallbackValue = null) => {
    return (...args) => {
      try {
        return fn(...args);
      } catch (error) {
        errorHandler.logError(error, { function: fn.name, args });
        return fallbackValue;
      }
    };
  },

  // Create error boundary for React components
  createErrorBoundary: (fallbackComponent) => {
    return class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
      }

      static getDerivedStateFromError(error) {
        return { hasError: true, error };
      }

      componentDidCatch(error, errorInfo) {
        errorHandler.logError(error, { errorInfo, component: true });
      }

      render() {
        if (this.state.hasError) {
          return fallbackComponent || React.createElement('div', {
            className: 'error-boundary'
          }, 'Something went wrong');
        }

        return this.props.children;
      }
    };
  },

  // Check if error is recoverable
  isRecoverable: (error) => {
    if (error instanceof ValidationError) return true;
    if (error instanceof NetworkError && error.status >= 500) return true;
    if (!navigator.onLine) return true;
    
    return false;
  },

  // Get user-friendly error message
  getUserMessage: (error, translate = null) => {
    const result = errorHandler.handle(error, translate);
    return result.userMessage;
  }
};

// Global error handler setup
export const setupGlobalErrorHandling = () => {
  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    errorHandler.logError(new AppError(
      event.reason?.message || 'Unhandled promise rejection',
      null,
      'UNHANDLED_REJECTION'
    ), { reason: event.reason });
  });

  // Handle uncaught errors
  window.addEventListener('error', (event) => {
    errorHandler.logError(new AppError(
      event.message || 'Uncaught error',
      null,
      'UNCAUGHT_ERROR'
    ), { 
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno
    });
  });

  // Report errors periodically
  setInterval(() => {
    errorHandler.reportErrors();
  }, 5 * 60 * 1000); // Every 5 minutes
};
