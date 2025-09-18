const twilio = require('twilio');
const triageService = require('../services/triageService');
const smsService = require('../services/smsService');
const logger = require('../utils/logger');

class SMSController {
  constructor() {
    this.twilioClient = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN ? 
      twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN) : null;
  }

  // Handle incoming SMS webhook from Twilio
  async handleIncomingSMS(req, res) {
    try {
      const { From, Body, MessageSid } = req.body;
      
      logger.info('Incoming SMS', { 
        from: From, 
        messageSid: MessageSid,
        bodyLength: Body ? Body.length : 0 
      });

      if (!Body || Body.trim().length < 3) {
        await this.sendSMSResponse(res, this.getHelpMessage('en'));
        return;
      }

      // Detect language
      const language = triageService.detectLanguage(Body);
      
      // Process triage
      const triageResult = triageService.performRuleBasedTriage(Body);
      
      // Create/update user
      const user = await triageService.createOrGetUser(From, language);
      
      // Save case
      const savedCase = await triageService.saveCase({
        user_id: user.id,
        symptoms: Body,
        severity: triageResult.severity,
        triage_result: JSON.stringify(triageResult),
        submission_method: 'sms',
        language: language
      });

      // Format and send response
      const response = this.formatTriageResponse(triageResult, language);
      await this.sendSMSResponse(res, response);

      logger.info('SMS triage completed', {
        caseId: savedCase.id,
        severity: triageResult.severity,
        language: language,
        userId: user.id
      });

    } catch (error) {
      logger.error('SMS processing failed', error);
      
      // Send error response
      const errorMessage = this.getErrorMessage(req.body.language || 'en');
      await this.sendSMSResponse(res, errorMessage);
    }
  }

  // Send outbound SMS
  async sendSMS(req, res) {
    try {
      const { to, message, language = 'en' } = req.body;

      if (!this.twilioClient) {
        return res.status(503).json({ error: 'SMS service not configured' });
      }

      if (!to || !message) {
        return res.status(400).json({ error: 'Phone number and message required' });
      }

      const result = await this.twilioClient.messages.create({
        body: message,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: to
      });

      logger.info('Outbound SMS sent', {
        to: to,
        messageSid: result.sid,
        language: language
      });

      res.json({
        success: true,
        messageSid: result.sid,
        status: result.status
      });

    } catch (error) {
      logger.error('Outbound SMS failed', error);
      res.status(500).json({ error: 'Failed to send SMS' });
    }
  }

  // Get SMS status
  async getSMSStatus(req, res) {
    try {
      const { messageSid } = req.params;

      if (!this.twilioClient) {
        return res.status(503).json({ error: 'SMS service not configured' });
      }

      const message = await this.twilioClient.messages(messageSid).fetch();

      res.json({
        sid: message.sid,
        status: message.status,
        dateCreated: message.dateCreated,
        dateSent: message.dateSent,
        errorCode: message.errorCode,
        errorMessage: message.errorMessage
      });

    } catch (error) {
      logger.error('Failed to get SMS status', error);
      res.status(500).json({ error: 'Failed to get SMS status' });
    }
  }

  // Broadcast SMS to multiple users
  async broadcastSMS(req, res) {
    try {
      const { phoneNumbers, message, language = 'en' } = req.body;

      if (!Array.isArray(phoneNumbers) || phoneNumbers.length === 0) {
        return res.status(400).json({ error: 'Phone numbers array required' });
      }

      if (phoneNumbers.length > 100) {
        return res.status(400).json({ error: 'Maximum 100 recipients per broadcast' });
      }

      const results = await smsService.broadcastMessage(phoneNumbers, message, language);

      logger.info('SMS broadcast completed', {
        totalRecipients: phoneNumbers.length,
        successful: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length
      });

      res.json({
        totalSent: phoneNumbers.length,
        results: results
      });

    } catch (error) {
      logger.error('SMS broadcast failed', error);
      res.status(500).json({ error: 'Broadcast failed' });
    }
  }

  // Helper methods
  sendSMSResponse(res, message) {
    res.type('text/xml');
    res.send(`
      <?xml version="1.0" encoding="UTF-8"?>
      <Response>
        <Message>${this.escapeXML(message)}</Message>
      </Response>
    `);
  }

  formatTriageResponse(triageResult, language) {
    const templates = {
      en: {
        emergency: `🚨 EMERGENCY: ${triageResult.recommended_action}\n\nFor immediate help: Call 108\n\n${triageResult.disclaimer}`,
        high: `⚠️ HIGH PRIORITY: ${triageResult.recommended_action}\n\n${triageResult.disclaimer}`,
        medium: `📋 MEDIUM: ${triageResult.recommended_action}\n\n${triageResult.disclaimer}`,
        low: `💡 LOW: ${triageResult.recommended_action}\n\n${triageResult.disclaimer}`
      },
      hi: {
        emergency: `🚨 आपातकाल: तुरंत चिकित्सा सहायता लें।\n\nतत्काल सहायता के लिए: 108 कॉल करें\n\nयह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        high: `⚠️ उच्च प्राथमिकता: 24 घंटे में डॉक्टर से मिलें।\n\nयह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        medium: `📋 मध्यम: 2-3 दिन में डॉक्टर से मिलें।\n\nयह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        low: `💡 कम: लक्षणों पर नजर रखें।\n\nयह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`
      }
    };

    const langTemplates = templates[language] || templates.en;
    return langTemplates[triageResult.severity] || langTemplates.medium;
  }

  getHelpMessage(language) {
    const messages = {
      en: `Health Assistant Help:\nDescribe your symptoms in a text message.\n\nExample: "I have fever and headache for 2 days"\n\nFor emergency: Call 108`,
      hi: `स्वास्थ्य सहायक सहायता:\nअपने लक्षणों को टेक्स्ट में लिखें।\n\nउदाहरण: "मुझे 2 दिन से बुखार और सिरदर्द है"\n\nआपातकाल के लिए: 108 कॉल करें`
    };

    return messages[language] || messages.en;
  }

  getErrorMessage(language) {
    const messages = {
      en: `Health service temporarily unavailable. For emergency, call 108 immediately.`,
      hi: `स्वास्थ्य सेवा अस्थायी रूप से अनुपलब्ध। आपातकाल के लिए तुरंत 108 कॉल करें।`
    };

    return messages[language] || messages.en;
  }

  escapeXML(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

module.exports = new SMSController();
