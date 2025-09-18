// Date utility functions
export const dateHelpers = {
  // Get current timestamp
  now: () => Date.now(),

  // Get current date in ISO string format
  nowISO: () => new Date().toISOString(),

  // Parse date from various formats
  parseDate: (dateInput) => {
    if (!dateInput) return null;
    
    if (dateInput instanceof Date) return dateInput;
    
    // Handle timestamp (number)
    if (typeof dateInput === 'number') {
      return new Date(dateInput);
    }
    
    // Handle string
    if (typeof dateInput === 'string') {
      const parsed = new Date(dateInput);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    
    return null;
  },

  // Check if date is valid
  isValidDate: (date) => {
    const parsed = dateHelpers.parseDate(date);
    return parsed instanceof Date && !isNaN(parsed.getTime());
  },

  // Get difference in milliseconds
  diffMs: (date1, date2) => {
    const d1 = dateHelpers.parseDate(date1);
    const d2 = dateHelpers.parseDate(date2);
    
    if (!d1 || !d2) return null;
    
    return d1.getTime() - d2.getTime();
  },

  // Get difference in minutes
  diffMinutes: (date1, date2) => {
    const diffMs = dateHelpers.diffMs(date1, date2);
    return diffMs ? Math.floor(diffMs / (1000 * 60)) : null;
  },

  // Get difference in hours
  diffHours: (date1, date2) => {
    const diffMs = dateHelpers.diffMs(date1, date2);
    return diffMs ? Math.floor(diffMs / (1000 * 60 * 60)) : null;
  },

  // Get difference in days
  diffDays: (date1, date2) => {
    const diffMs = dateHelpers.diffMs(date1, date2);
    return diffMs ? Math.floor(diffMs / (1000 * 60 * 60 * 24)) : null;
  },

  // Check if date is today
  isToday: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return false;
    
    const today = new Date();
    return (
      targetDate.getDate() === today.getDate() &&
      targetDate.getMonth() === today.getMonth() &&
      targetDate.getFullYear() === today.getFullYear()
    );
  },

  // Check if date is yesterday
  isYesterday: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return false;
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    return (
      targetDate.getDate() === yesterday.getDate() &&
      targetDate.getMonth() === yesterday.getMonth() &&
      targetDate.getFullYear() === yesterday.getFullYear()
    );
  },

  // Check if date is in the future
  isFuture: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    return targetDate ? targetDate.getTime() > Date.now() : false;
  },

  // Check if date is in the past
  isPast: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    return targetDate ? targetDate.getTime() < Date.now() : false;
  },

  // Add time to date
  addTime: (date, amount, unit) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return null;
    
    const result = new Date(targetDate);
    
    switch (unit) {
      case 'milliseconds':
        result.setMilliseconds(result.getMilliseconds() + amount);
        break;
      case 'seconds':
        result.setSeconds(result.getSeconds() + amount);
        break;
      case 'minutes':
        result.setMinutes(result.getMinutes() + amount);
        break;
      case 'hours':
        result.setHours(result.getHours() + amount);
        break;
      case 'days':
        result.setDate(result.getDate() + amount);
        break;
      case 'weeks':
        result.setDate(result.getDate() + (amount * 7));
        break;
      case 'months':
        result.setMonth(result.getMonth() + amount);
        break;
      case 'years':
        result.setFullYear(result.getFullYear() + amount);
        break;
      default:
        return targetDate;
    }
    
    return result;
  },

  // Subtract time from date
  subtractTime: (date, amount, unit) => {
    return dateHelpers.addTime(date, -amount, unit);
  },

  // Get start of day
  startOfDay: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return null;
    
    const result = new Date(targetDate);
    result.setHours(0, 0, 0, 0);
    return result;
  },

  // Get end of day
  endOfDay: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return null;
    
    const result = new Date(targetDate);
    result.setHours(23, 59, 59, 999);
    return result;
  },

  // Get age from birth date
  getAge: (birthDate) => {
    const birth = dateHelpers.parseDate(birthDate);
    if (!birth) return null;
    
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    
    return age;
  },

  // Get time ago in human readable format
  timeAgo: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return 'Unknown time';
    
    const now = new Date();
    const diffMs = now.getTime() - targetDate.getTime();
    
    if (diffMs < 0) return 'In the future';
    
    const intervals = [
      { label: 'year', ms: 365 * 24 * 60 * 60 * 1000 },
      { label: 'month', ms: 30 * 24 * 60 * 60 * 1000 },
      { label: 'week', ms: 7 * 24 * 60 * 60 * 1000 },
      { label: 'day', ms: 24 * 60 * 60 * 1000 },
      { label: 'hour', ms: 60 * 60 * 1000 },
      { label: 'minute', ms: 60 * 1000 },
      { label: 'second', ms: 1000 }
    ];
    
    for (const interval of intervals) {
      const count = Math.floor(diffMs / interval.ms);
      if (count >= 1) {
        return `${count} ${interval.label}${count > 1 ? 's' : ''} ago`;
      }
    }
    
    return 'Just now';
  },

  // Format date for API submission
  formatForAPI: (date) => {
    const targetDate = dateHelpers.parseDate(date);
    return targetDate ? targetDate.toISOString() : null;
  },

  // Get timezone offset
  getTimezoneOffset: () => {
    return new Date().getTimezoneOffset();
  },

  // Get timezone name
  getTimezoneName: () => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (error) {
      return 'UTC';
    }
  },

  // Check if date is within range
  isInRange: (date, startDate, endDate) => {
    const target = dateHelpers.parseDate(date);
    const start = dateHelpers.parseDate(startDate);
    const end = dateHelpers.parseDate(endDate);
    
    if (!target || !start || !end) return false;
    
    return target.getTime() >= start.getTime() && target.getTime() <= end.getTime();
  },

  // Get business hours status
  isBusinessHours: (date = new Date()) => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return false;
    
    const day = targetDate.getDay(); // 0 = Sunday, 6 = Saturday
    const hour = targetDate.getHours();
    
    // Monday to Friday, 9 AM to 5 PM
    return day >= 1 && day <= 5 && hour >= 9 && hour < 17;
  },

  // Convert to local time string
  toLocalString: (date, language = 'en') => {
    const targetDate = dateHelpers.parseDate(date);
    if (!targetDate) return '';
    
    const locale = language === 'ar' ? 'ar-SA' : language;
    
    try {
      return targetDate.toLocaleString(locale);
    } catch (error) {
      return targetDate.toLocaleString();
    }
  }
};

// Export individual functions for convenience
export const {
  now,
  nowISO,
  parseDate,
  isValidDate,
  diffMs,
  diffMinutes,
  diffHours,
  diffDays,
  isToday,
  isYesterday,
  isFuture,
  isPast,
  addTime,
  subtractTime,
  startOfDay,
  endOfDay,
  getAge,
  timeAgo,
  formatForAPI,
  getTimezoneOffset,
  getTimezoneName,
  isInRange,
  isBusinessHours,
  toLocalString
} = dateHelpers;
