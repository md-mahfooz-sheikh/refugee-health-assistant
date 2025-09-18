const twilio = require('twilio');
const logger = require('../utils/logger');

class SMSService {
  constructor() {
    this.client = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN ?
      twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN) : null;
    
    this.fromNumber = process.env.TWILIO_PHONE_NUMBER;
    this.isConfigured = !!(this.client && this.fromNumber);
  }

  // Send single SMS
  async sendMessage(to, message, language = 'en') {
    if (!this.isConfigured) {
      throw new Error('SMS service not configured');
    }

    try {
      // Add language-specific formatting
      const formattedMessage = this.formatMessage(message, language);

      const result = await this.client.messages.create({
        body: formattedMessage,
        from: this.fromNumber,
        to: to
      });

      logger.info('SMS sent successfully', {
        to: to,
        messageSid: result.sid,
        language: language
      });

      return {
        success: true,
        messageSid: result.sid,
        status: result.status
      };

    } catch (error) {
      logger.error('SMS send failed', { to, error: error.message });
      throw error;
    }
  }

  // Broadcast message to multiple numbers
  async broadcastMessage(phoneNumbers, message, language = 'en') {
    if (!this.isConfigured) {
      throw new Error('SMS service not configured');
    }

    const results = [];
    const batchSize = 10; // Process in batches to avoid rate limits

    for (let i = 0; i < phoneNumbers.length; i += batchSize) {
      const batch = phoneNumbers.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (phone) => {
        try {
          const result = await this.sendMessage(phone, message, language);
          return { phone, success: true, ...result };
        } catch (error) {
          return { 
            phone, 
            success: false, 
            error: error.message 
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Small delay between batches
      if (i + batchSize < phoneNumbers.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    logger.info('SMS broadcast completed', {
      total: phoneNumbers.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    });

    return results;
  }

  // Send emergency alert
  async sendEmergencyAlert(phoneNumbers, location, language = 'en') {
    const messages = {
      en: `🚨 HEALTH EMERGENCY ALERT\nLocation: ${location || 'Not specified'}\nCall 108 for immediate assistance.\n\nThis is an automated alert from Health Assistant.`,
      hi: `🚨 स्वास्थ्य आपातकाल अलर्ट\nस्थान: ${location || 'निर्दिष्ट नहीं'}\nतत्काल सहायता के लिए 108 कॉल करें।\n\nयह स्वास्थ्य सहायक से एक स्वचालित अलर्ट है।`
    };

    const message = messages[language] || messages.en;
    return await this.broadcastMessage(phoneNumbers, message, language);
  }

  // Send appointment reminder
  async sendAppointmentReminder(phoneNumber, appointmentDetails, language = 'en') {
    const templates = {
      en: `📅 Appointment Reminder\nDate: ${appointmentDetails.date}\nTime: ${appointmentDetails.time}\nLocation: ${appointmentDetails.location}\n\nPlease arrive 15 minutes early.`,
      hi: `📅 अपॉइंटमेंट रिमाइंडर\nदिनांक: ${appointmentDetails.date}\nसमय: ${appointmentDetails.time}\nस्थान: ${appointmentDetails.location}\n\nकृपया 15 मिनट पहले पहुंचें।`
    };

    const message = templates[language] || templates.en;
    return await this.sendMessage(phoneNumber, message, language);
  }

  // Send medication reminder
  async sendMedicationReminder(phoneNumber, medicationName, dosage, language = 'en') {
    const templates = {
      en: `💊 Medication Reminder\nMedicine: ${medicationName}\nDosage: ${dosage}\nTime to take your medication.\n\nConsult your doctor if you have questions.`,
      hi: `💊 दवा रिमाइंडर\nदवा: ${medicationName}\nखुराक: ${dosage}\nदवा लेने का समय।\n\nयदि आपके कोई प्रश्न हैं तो अपने डॉक्टर से सलाह लें।`
    };

    const message = templates[language] || templates.en;
    return await this.sendMessage(phoneNumber, message, language);
  }

  // Get message status
  async getMessageStatus(messageSid) {
    if (!this.isConfigured) {
      throw new Error('SMS service not configured');
    }

    try {
      const message = await this.client.messages(messageSid).fetch();
      return {
        sid: message.sid,
        status: message.status,
        direction: message.direction,
        dateCreated: message.dateCreated,
        dateSent: message.dateSent,
        dateUpdated: message.dateUpdated,
        errorCode: message.errorCode,
        errorMessage: message.errorMessage,
        price: message.price,
        priceUnit: message.priceUnit
      };
    } catch (error) {
      logger.error('Failed to get message status', { messageSid, error: error.message });
      throw error;
    }
  }

  // Validate phone number
  validatePhoneNumber(phoneNumber) {
    // Basic validation - you might want to use a more robust validation library
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    return phoneRegex.test(phoneNumber.replace(/\s+/g, ''));
  }

  // Format message for specific language
  formatMessage(message, language) {
    // Add service signature
    const signatures = {
      en: '\n\n—Health Assistant for Refugees',
      hi: '\n\n—शरणार्थियों के लिए स्वास्थ्य सहायक'
    };

    const signature = signatures[language] || signatures.en;
    
    // Ensure message isn't too long (SMS limit is 1600 characters)
    const maxLength = 1600 - signature.length;
    let formattedMessage = message.length > maxLength ? 
      message.substring(0, maxLength - 3) + '...' : message;

    return formattedMessage + signature;
  }

  // Get SMS usage statistics
  async getUsageStats(days = 7) {
    if (!this.isConfigured) {
      throw new Error('SMS service not configured');
    }

    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const messages = await this.client.messages.list({
        dateSentAfter: startDate,
        dateSentBefore: endDate,
        limit: 1000
      });

      const stats = {
        totalMessages: messages.length,
        successful: messages.filter(m => m.status === 'delivered').length,
        failed: messages.filter(m => m.status === 'failed').length,
        pending: messages.filter(m => ['queued', 'sending'].includes(m.status)).length,
        totalCost: messages.reduce((sum, m) => sum + (parseFloat(m.price) || 0), 0)
      };

      return stats;

    } catch (error) {
      logger.error('Failed to get SMS usage stats', error);
      throw error;
    }
  }

  // Health check
  isHealthy() {
    return this.isConfigured;
  }

  // Get service configuration
  getConfig() {
    return {
      configured: this.isConfigured,
      fromNumber: this.fromNumber,
      provider: 'Twilio'
    };
  }
}

module.exports = new SMSService();
