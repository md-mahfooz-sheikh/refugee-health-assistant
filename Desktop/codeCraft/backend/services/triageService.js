const Database = require('better-sqlite3');
const llmService = require('./llmService');
const logger = require('../utils/logger');

class TriageService {
  constructor() {
    this.db = new Database(process.env.DATABASE_URL || './refugee_health.db');
    this.setupDatabase();
  }

  setupDatabase() {
    // Create tables if they don't exist
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone_number VARCHAR(20) UNIQUE,
        preferred_language VARCHAR(10) DEFAULT 'en',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS cases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        symptoms TEXT NOT NULL,
        severity VARCHAR(20) NOT NULL,
        triage_result TEXT,
        location_lat REAL,
        location_lng REAL,
        language VARCHAR(10) DEFAULT 'en',
        submission_method VARCHAR(20) DEFAULT 'web',
        status VARCHAR(20) DEFAULT 'pending',
        clinician_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      );

      CREATE INDEX IF NOT EXISTS idx_cases_severity ON cases(severity);
      CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases(created_at);
      CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
      CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
    `);
  }

  // Rule-based triage engine
  performRuleBasedTriage(symptoms) {
    const symptomText = symptoms.toLowerCase().trim();
    
    if (!symptomText || symptomText.length < 3) {
      return this.getDefaultTriage();
    }

    // Emergency keywords (English and Hindi)
    const emergencyKeywords = [
      // English
      'chest pain', 'difficulty breathing', 'severe bleeding', 'unconscious',
      'suicide', 'overdose', 'seizure', 'stroke', 'heart attack', 'choking',
      'severe burn', 'severe allergic reaction', 'not breathing',
      
      // Hindi transliterations
      'सीने में दर्द', 'सांस लेने में कठिनाई', 'गंभीर खून बहना', 'बेहोश',
      'दौरा', 'हार्ट अटैक', 'गला घुटना', 'गंभीर जलन', 'एलर्जी'
    ];

    // High priority keywords
    const highPriorityKeywords = [
      // English
      'high fever', 'vomiting blood', 'severe pain', 'broken bone',
      'head injury', 'severe headache', 'vision problems', 'severe nausea',
      
      // Hindi transliterations
      'तेज बुखार', 'खून की उल्टी', 'गंभीर दर्द', 'हड्डी टूटी',
      'सिर की चोट', 'गंभीर सिरदर्द', 'आंखों की समस्या'
    ];

    // Medium priority keywords  
    const mediumPriorityKeywords = [
      // English
      'fever', 'cough', 'headache', 'nausea', 'diarrhea', 'rash',
      'sore throat', 'body aches', 'fatigue', 'dizziness',
      
      // Hindi transliterations
      'बुखार', 'खांसी', 'सिरदर्द', 'उल्टी', 'दस्त', 'चकत्ते',
      'गले में दर्द', 'शरीर में दर्द', 'थकान', 'चक्कर'
    ];

    // Check for emergency symptoms
    if (this.containsKeywords(symptomText, emergencyKeywords)) {
      return {
        severity: 'emergency',
        summary: 'Emergency symptoms detected',
        recommended_action: 'Seek emergency medical care immediately. Call emergency services or go to nearest emergency room.',
        confidence: 0.95,
        red_flags: this.getMatchingKeywords(symptomText, emergencyKeywords),
        follow_up_in_days: 0,
        method: 'rule_based',
        disclaimer: 'This is informational guidance. For emergencies, seek immediate professional medical help.'
      };
    }

    // Check for high priority symptoms
    if (this.containsKeywords(symptomText, highPriorityKeywords)) {
      return {
        severity: 'high',
        summary: 'High priority symptoms requiring prompt medical attention',
        recommended_action: 'See a healthcare provider within 24 hours. Contact a clinic or hospital.',
        confidence: 0.85,
        red_flags: this.getMatchingKeywords(symptomText, highPriorityKeywords),
        follow_up_in_days: 1,
        method: 'rule_based',
        disclaimer: 'This is informational guidance. Consult a healthcare professional for proper diagnosis.'
      };
    }

    // Check for medium priority symptoms
    if (this.containsKeywords(symptomText, mediumPriorityKeywords)) {
      return {
        severity: 'medium',
        summary: 'Symptoms requiring medical evaluation',
        recommended_action: 'Schedule appointment with healthcare provider within 2-3 days. Monitor symptoms.',
        confidence: 0.75,
        red_flags: [],
        follow_up_in_days: 3,
        method: 'rule_based',
        disclaimer: 'This is informational guidance. Consult a healthcare professional for proper diagnosis.'
      };
    }

    // Default to low priority
    return {
      severity: 'low',
      summary: 'General symptoms requiring monitoring',
      recommended_action: 'Monitor symptoms and seek medical care if they worsen or persist. Consider self-care measures.',
      confidence: 0.65,
      red_flags: [],
      follow_up_in_days: 7,
      method: 'rule_based',
      disclaimer: 'This is informational guidance. Consult a healthcare professional if symptoms persist or worsen.'
    };
  }

  // Comprehensive triage combining multiple approaches
  async performComprehensiveTriage(data) {
    const { symptoms, language = 'en', location, images, userHistory } = data;
    
    // Start with rule-based assessment
    const ruleBasedResult = this.performRuleBasedTriage(symptoms);
    
    try {
      // Enhanced assessment with AI if available
      if (process.env.OPENAI_API_KEY) {
        const aiResult = await llmService.performAITriage(symptoms, {
          language,
          location,
          userHistory: userHistory ? this.summarizeHistory(userHistory) : null
        });
        
        // Combine rule-based and AI results
        return this.combineTriageResults(ruleBasedResult, aiResult, {
          symptoms,
          language,
          hasImages: images && images.length > 0
        });
      }
      
      return ruleBasedResult;
      
    } catch (error) {
      logger.warn('AI triage failed, using rule-based result', error);
      return { 
        ...ruleBasedResult, 
        method: 'rule_based_fallback',
        ai_error: error.message 
      };
    }
  }

  // Combine rule-based and AI results intelligently
  combineTriageResults(ruleResult, aiResult, context) {
    // Rule-based takes precedence for emergency detection
    if (ruleResult.severity === 'emergency') {
      return {
        ...aiResult,
        severity: 'emergency',
        recommended_action: ruleResult.recommended_action,
        red_flags: [...new Set([...ruleResult.red_flags, ...(aiResult.red_flags || [])])],
        method: 'ai_enhanced_with_rule_override',
        rule_based_backup: ruleResult
      };
    }
    
    // Use AI result but include rule-based backup
    return {
      ...aiResult,
      method: 'ai_enhanced',
      rule_based_backup: ruleResult,
      confidence: Math.min(aiResult.confidence, ruleResult.confidence + 0.1)
    };
  }

  // User management
  async createOrGetUser(phoneNumber, language = 'en') {
    try {
      // Try to get existing user
      const existing = this.db.prepare('SELECT * FROM users WHERE phone_number = ?').get(phoneNumber);
      
      if (existing) {
        // Update language preference if different
        if (existing.preferred_language !== language) {
          this.db.prepare('UPDATE users SET preferred_language = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run(language, existing.id);
          return { ...existing, preferred_language: language };
        }
        return existing;
      }
      
      // Create new user
      const result = this.db.prepare(`
        INSERT INTO users (phone_number, preferred_language) 
        VALUES (?, ?)
      `).run(phoneNumber, language);
      
      return this.db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
      
    } catch (error) {
      logger.error('User creation failed', { phoneNumber, error });
      throw error;
    }
  }

  // Case management
  async saveCase(caseData) {
    try {
      const result = this.db.prepare(`
        INSERT INTO cases (
          user_id, symptoms, severity, triage_result, location_lat, location_lng,
          language, submission_method, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        caseData.user_id,
        caseData.symptoms,
        caseData.severity,
        caseData.triage_result,
        caseData.location_lat,
        caseData.location_lng,
        caseData.language || 'en',
        caseData.submission_method || 'web',
        caseData.status || 'pending'
      );
      
      return this.db.prepare('SELECT * FROM cases WHERE id = ?').get(result.lastInsertRowid);
      
    } catch (error) {
      logger.error('Case save failed', { caseData, error });
      throw error;
    }
  }

  // Get user history
  async getUserHistory(userId, limit = 10) {
    return this.db.prepare(`
      SELECT * FROM cases 
      WHERE user_id = ? 
      ORDER BY created_at DESC 
      LIMIT ?
    `).all(userId, limit);
  }

  // Language detection (basic)
  detectLanguage(text) {
    // Simple detection based on script and common words
    const hindiPattern = /[\u0900-\u097F]/; // Devanagari script
    const englishWords = ['pain', 'fever', 'cough', 'headache', 'help'];
    const hindiWords = ['दर्द', 'बुखार', 'खांसी', 'सिरदर्द', 'मदद'];
    
    if (hindiPattern.test(text)) {
      return 'hi';
    }
    
    const lowerText = text.toLowerCase();
    const englishMatches = englishWords.filter(word => lowerText.includes(word)).length;
    const hindiMatches = hindiWords.filter(word => text.includes(word)).length;
    
    if (hindiMatches > englishMatches) {
      return 'hi';
    }
    
    return 'en'; // Default to English
  }

  // Format SMS response based on language
  formatSMSResponse(triageResult, language = 'en') {
    const templates = {
      en: {
        emergency: `🚨 EMERGENCY: ${triageResult.recommended_action} ${triageResult.disclaimer}`,
        high: `⚠️ HIGH PRIORITY: ${triageResult.recommended_action} ${triageResult.disclaimer}`,
        medium: `📋 MEDIUM: ${triageResult.recommended_action} ${triageResult.disclaimer}`,
        low: `💡 LOW: ${triageResult.recommended_action} ${triageResult.disclaimer}`
      },
      hi: {
        emergency: `🚨 आपातकाल: तुरंत चिकित्सा सहायता लें। यह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        high: `⚠️ उच्च प्राथमिकता: 24 घंटे में डॉक्टर से मिलें। यह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        medium: `📋 मध्यम: 2-3 दिन में डॉक्टर से मिलें। यह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`,
        low: `💡 कम: लक्षणों पर नजर रखें। यह सूचनात्मक है। स्वास्थ्य पेशेवर से सलाह लें।`
      }
    };
    
    const langTemplates = templates[language] || templates.en;
    return langTemplates[triageResult.severity] || langTemplates.medium;
  }

  // Helper methods
  containsKeywords(text, keywords) {
    return keywords.some(keyword => text.includes(keyword.toLowerCase()));
  }

  getMatchingKeywords(text, keywords) {
    return keywords.filter(keyword => text.includes(keyword.toLowerCase()));
  }

  getDefaultTriage() {
    return {
      severity: 'low',
      summary: 'Unable to assess symptoms properly',
      recommended_action: 'Please describe your symptoms in more detail or consult a healthcare professional.',
      confidence: 0.3,
      red_flags: [],
      follow_up_in_days: 3,
      method: 'default',
      disclaimer: 'This is informational guidance. Consult a healthcare professional for proper diagnosis.'
    };
  }

  summarizeHistory(history) {
    if (!history || history.length === 0) return null;
    
    return {
      total_cases: history.length,
      recent_severities: history.slice(0, 3).map(c => c.severity),
      patterns: this.identifyPatterns(history)
    };
  }

  identifyPatterns(history) {
    // Simple pattern detection
    const symptoms = history.map(c => c.symptoms?.toLowerCase() || '').join(' ');
    const recurring = ['fever', 'headache', 'cough', 'pain'].filter(symptom => 
      (symptoms.match(new RegExp(symptom, 'g')) || []).length > 1
    );
    
    return recurring.length > 0 ? { recurring_symptoms: recurring } : null;
  }

  // Emergency contacts based on location
  async getEmergencyContacts(location) {
    // This would integrate with a real emergency services database
    return {
      emergency_number: '108', // India's emergency number
      ambulance: '108',
      police: '100',
      fire: '101',
      message: 'For immediate emergency assistance in India, call 108'
    };
  }

  async getUserByPhone(phone) {
    return this.db.prepare('SELECT * FROM users WHERE phone_number = ?').get(phone);
  }
}

module.exports = new TriageService();

