const { body, validationResult } = require('express-validator');
const triageService = require('../services/triageService');
const llmService = require('../services/llmService');
const logger = require('../utils/logger');

class TriageController {
  // Main triage endpoint
  static async processTriage(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { symptoms, phone, location, language = 'en', images } = req.body;
      
      // Create or get user
      let user = null;
      if (phone) {
        user = await triageService.createOrGetUser(phone, language);
      }

      // Process triage with both rule-based and AI
      const triageResult = await triageService.performComprehensiveTriage({
        symptoms,
        language,
        location,
        images,
        userHistory: user ? await triageService.getUserHistory(user.id) : null
      });

      // Save case to database
      const caseData = {
        user_id: user?.id || null,
        symptoms: symptoms,
        severity: triageResult.severity,
        triage_result: JSON.stringify(triageResult),
        location_lat: location?.lat || null,
        location_lng: location?.lng || null,
        language: language
      };

      const savedCase = await triageService.saveCase(caseData);

      // Log for monitoring
      logger.info('Triage processed', {
        case_id: savedCase.id,
        severity: triageResult.severity,
        language: language,
        method: triageResult.method,
        user_id: user?.id
      });

      res.json({
        case_id: savedCase.id,
        triage: triageResult,
        follow_up_info: triageResult.severity === 'emergency' ? 
          await triageService.getEmergencyContacts(location) : null
      });

    } catch (error) {
      logger.error('Triage processing failed', error);
      
      // Fallback to basic rule-based triage
      try {
        const fallbackResult = triageService.performRuleBasedTriage(req.body.symptoms || '');
        res.json({
          triage: {
            ...fallbackResult,
            method: 'fallback_rule_based',
            error_occurred: true
          },
          warning: 'Advanced analysis unavailable, using basic assessment'
        });
      } catch (fallbackError) {
        logger.error('Fallback triage also failed', fallbackError);
        res.status(500).json({ 
          error: 'Triage service unavailable',
          emergency_guidance: 'If experiencing emergency symptoms, seek immediate medical attention'
        });
      }
    }
  }

  // SMS triage endpoint
  static async processSMSTriage(req, res) {
    try {
      const { From, Body } = req.body;
      
      // Detect language from SMS content (basic detection)
      const language = triageService.detectLanguage(Body);
      
      // Process with rule-based triage (more reliable for SMS)
      const triageResult = triageService.performRuleBasedTriage(Body);
      
      // Create user and save case
      const user = await triageService.createOrGetUser(From, language);
      const savedCase = await triageService.saveCase({
        user_id: user.id,
        symptoms: Body,
        severity: triageResult.severity,
        triage_result: JSON.stringify(triageResult),
        submission_method: 'sms',
        language: language
      });

      // Format response based on language
      const response = triageService.formatSMSResponse(triageResult, language);
      
      logger.info('SMS triage processed', {
        case_id: savedCase.id,
        phone: From,
        severity: triageResult.severity,
        language: language
      });

      // Return Twilio-compatible XML response
      res.type('text/xml');
      res.send(`
        <?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Message>${response}</Message>
        </Response>
      `);

    } catch (error) {
      logger.error('SMS triage failed', error);
      
      // Emergency fallback response
      const emergencyResponse = req.body.language === 'hi' ? 
        'स्वास्थ्य सेवा त्रुटि। आपातकाल की स्थिति में तुरंत चिकित्सा सहायता लें।' :
        'Health service error. If emergency, seek immediate medical help.';
      
      res.type('text/xml');
      res.send(`
        <?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Message>${emergencyResponse}</Message>
        </Response>
      `);
    }
  }

  // Get triage history for user
  static async getTriageHistory(req, res) {
    try {
      const { phone } = req.params;
      const { limit = 10 } = req.query;

      const user = await triageService.getUserByPhone(phone);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const history = await triageService.getUserHistory(user.id, limit);
      
      res.json({
        user_id: user.id,
        case_count: history.length,
        cases: history.map(case_item => ({
          id: case_item.id,
          symptoms: case_item.symptoms,
          severity: case_item.severity,
          created_at: case_item.created_at,
          status: case_item.status
        }))
      });

    } catch (error) {
      logger.error('Failed to get triage history', error);
      res.status(500).json({ error: 'Failed to retrieve history' });
    }
  }

  // Bulk triage for multiple symptoms (emergency scenarios)
  static async processBulkTriage(req, res) {
    try {
      const { cases } = req.body;
      
      if (!Array.isArray(cases) || cases.length === 0) {
        return res.status(400).json({ error: 'Cases array is required' });
      }

      if (cases.length > 20) {
        return res.status(400).json({ error: 'Maximum 20 cases per bulk request' });
      }

      const results = [];
      
      for (const caseData of cases) {
        try {
          const triageResult = await triageService.performComprehensiveTriage(caseData);
          
          results.push({
            case_identifier: caseData.identifier || results.length + 1,
            triage: triageResult,
            status: 'processed'
          });
          
        } catch (error) {
          logger.warn('Individual case processing failed', { case: caseData, error });
          
          results.push({
            case_identifier: caseData.identifier || results.length + 1,
            triage: triageService.performRuleBasedTriage(caseData.symptoms || ''),
            status: 'processed_with_fallback',
            warning: 'Advanced analysis failed, used basic assessment'
          });
        }
      }

      // Sort by severity for emergency response prioritization
      results.sort((a, b) => {
        const severityOrder = { emergency: 0, high: 1, medium: 2, low: 3 };
        return severityOrder[a.triage.severity] - severityOrder[b.triage.severity];
      });

      logger.info('Bulk triage processed', {
        total_cases: cases.length,
        emergency_cases: results.filter(r => r.triage.severity === 'emergency').length,
        high_cases: results.filter(r => r.triage.severity === 'high').length
      });

      res.json({
        total_processed: results.length,
        emergency_count: results.filter(r => r.triage.severity === 'emergency').length,
        results: results
      });

    } catch (error) {
      logger.error('Bulk triage failed', error);
      res.status(500).json({ error: 'Bulk triage processing failed' });
    }
  }

  // Validate triage input
  static validateTriageInput() {
    return [
      body('symptoms')
        .notEmpty()
        .isLength({ min: 5, max: 2000 })
        .withMessage('Symptoms must be between 5 and 2000 characters')
        .trim()
        .escape(),
      
      body('phone')
        .optional()
        .isMobilePhone()
        .withMessage('Invalid phone number format'),
      
      body('language')
        .optional()
        .isIn(['en', 'hi', 'fr'])
        .withMessage('Unsupported language'),
      
      body('location.lat')
        .optional()
        .isFloat({ min: -90, max: 90 })
        .withMessage('Invalid latitude'),
      
      body('location.lng')
        .optional()
        .isFloat({ min: -180, max: 180 })
        .withMessage('Invalid longitude'),
      
      body('images')
        .optional()
        .isArray({ max: 3 })
        .withMessage('Maximum 3 images allowed')
    ];
  }
}

module.exports = TriageController;
