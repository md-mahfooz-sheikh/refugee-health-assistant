const { OpenAI } = require('openai');
const logger = require('../utils/logger');

class LLMService {
  constructor() {
    this.openai = process.env.OPENAI_API_KEY ? new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    }) : null;
    
    this.promptTemplates = this.initializePrompts();
  }

  initializePrompts() {
    return {
      en: {
        system: `You are a conservative medical triage assistant for refugee healthcare. Analyze symptoms and provide structured JSON response. Always prioritize safety and recommend professional medical consultation when in doubt.`,
        
        triage: `Analyze these symptoms for medical triage:

Symptoms: "{symptoms}"
Language: English
Context: {context}

Respond with valid JSON only:
{
  "summary": "Brief clinical summary in English",
  "severity": "emergency|high|medium|low",
  "recommended_action": "Conservative next step recommendation",
  "confidence": 0.0-1.0,
  "red_flags": ["concerning symptoms found"],
  "follow_up_in_days": number,
  "disclaimer": "This is informational guidance only. Consult a healthcare professional."
}

Guidelines:
- Use "emergency" ONLY for life-threatening: chest pain, difficulty breathing, severe bleeding, loss of consciousness, suspected stroke/heart attack
- Use "high" for: high fever >39°C, severe pain, head injury, suspected fracture, signs of serious infection
- Use "medium" for: moderate symptoms requiring evaluation within days
- Use "low" for: minor symptoms that can be monitored
- If confidence < 0.7, recommend seeing clinician regardless of severity
- Always include medical disclaimer
- Be extra conservative given refugee context and limited resources`
      },

      hi: {
        system: `आप शरणार्थी स्वास्थ्य सेवा के लिए एक रूढ़िवादी चिकित्सा ट्राइएज सहायक हैं। लक्षणों का विश्लेषण करें और संरचित JSON प्रतिक्रिया प्रदान करें। हमेशा सुरक्षा को प्राथमिकता दें और संदेह की स्थिति में पेशेवर चिकित्सा परामर्श की सिफारिश करें।`,
        
        triage: `चिकित्सा ट्राइएज के लिए इन लक्षणों का विश्लेषण करें:

लक्षण: "{symptoms}"
भाषा: हिंदी
संदर्भ: {context}

केवल वैध JSON के साथ उत्तर दें:
{
  "summary": "हिंदी में संक्षिप्त नैदानिक सारांश",
  "severity": "emergency|high|medium|low",
  "recommended_action": "हिंदी में अगला रूढ़िवादी कदम",
  "confidence": 0.0-1.0,
  "red_flags": ["मिले चिंताजनक लक्षण"],
  "follow_up_in_days": संख्या,
  "disclaimer": "यह केवल सूचनात्मक मार्गदर्शन है। स्वास्थ्य पेशेवर से सलाह लें।"
}

दिशानिर्देश:
- केवल जीवन-घातक स्थितियों के लिए "emergency" का उपयोग करें: सीने में दर्द, सांस लेने में कठिनाई, गंभीर रक्तस्राव, बेहोशी, स्ट्रोक/हार्ट अटैक का संदेह
- "high" का उपयोग करें: तेज बुखार >39°C, गंभीर दर्द, सिर की चोट, हड्डी टूटने का संदेह, गंभीर संक्रमण के संकेत
- "medium" मध्यम लक्षणों के लिए जिनमें दिनों में मूल्यांकन की आवश्यकता है
- "low" मामूली लक्षणों के लिए जिन पर नजर रखी जा सकती है
- यदि विश्वास < 0.7, तो गंभीरता की परवाह किए बिना चिकित्सक से मिलने की सिफारिश करें
- हमेशा चिकित्सा अस्वीकरण शामिल करें
- शरणार्थी संदर्भ और सीमित संसाधनों को देखते हुए अधिक रूढ़िवादी रहें`
      }
    };
  }

  async performAITriage(symptoms, options = {}) {
    if (!this.openai) {
      throw new Error('OpenAI API not configured');
    }

    const { language = 'en', location, userHistory } = options;
    const templates = this.promptTemplates[language] || this.promptTemplates.en;
    
    try {
      // Build context
      const context = this.buildContext({ location, userHistory, language });
      
      // Create prompt
      const prompt = templates.triage
        .replace('{symptoms}', symptoms)
        .replace('{context}', JSON.stringify(context));

      // Call OpenAI API
      const response = await this.openai.chat.completions.create({
        model: process.env.LLM_MODEL || "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: templates.system
          },
          {
            role: "user", 
            content: prompt
          }
        ],
        temperature: 0.1, // Low temperature for consistency
        max_tokens: 500,
        top_p: 0.9
      });

      const content = response.choices[0].message.content.trim();
      
      // Parse JSON response
      const triageResult = this.parseAIResponse(content);
      
      // Validate and sanitize response
      return this.validateTriageResult(triageResult, language);
      
    } catch (error) {
      logger.error('AI triage failed', { 
        error: error.message, 
        symptoms: symptoms.substring(0, 100),
        language 
      });
      throw error;
    }
  }

  parseAIResponse(content) {
    try {
      // Try to extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }
      
      return JSON.parse(jsonMatch[0]);
      
    } catch (error) {
      logger.warn('Failed to parse AI response as JSON', { content, error });
      throw new Error('Invalid AI response format');
    }
  }

  validateTriageResult(result, language) {
    // Ensure required fields are present
    const required = ['severity', 'recommended_action', 'confidence', 'disclaimer'];
    const missing = required.filter(field => !result[field]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required fields: ${missing.join(', ')}`);
    }

    // Validate severity levels
    const validSeverities = ['emergency', 'high', 'medium', 'low'];
    if (!validSeverities.includes(result.severity)) {
      logger.warn('Invalid severity from AI, defaulting to medium', { severity: result.severity });
      result.severity = 'medium';
    }

    // Ensure confidence is a number between 0 and 1
    if (typeof result.confidence !== 'number' || result.confidence < 0 || result.confidence > 1) {
      result.confidence = 0.5; // Default moderate confidence
    }

    // Ensure follow_up_in_days is reasonable
    if (typeof result.follow_up_in_days !== 'number' || result.follow_up_in_days < 0) {
      const defaultDays = {
        emergency: 0,
        high: 1,
        medium: 3,
        low: 7
      };
      result.follow_up_in_days = defaultDays[result.severity] || 3;
    }

    // Ensure red_flags is an array
    if (!Array.isArray(result.red_flags)) {
      result.red_flags = [];
    }

    // Add language-appropriate disclaimer if missing or inadequate
    if (!result.disclaimer || result.disclaimer.length < 20) {
      result.disclaimer = language === 'hi' ? 
        'यह केवल सूचनात्मक मार्गदर्शन है। उचित चिकित्सा सलाह के लिए स्वास्थ्य पेशेवर से सलाह लें।' :
        'This is informational guidance only. Always consult a healthcare professional for proper medical advice.';
    }

    return result;
  }

  buildContext(options) {
    const context = {};
    
    if (options.location) {
      context.location = {
        provided: true,
        // Don't include exact coordinates for privacy
        general_area: 'location_provided'
      };
    }
    
    if (options.userHistory) {
      context.user_history = {
        has_previous_cases: options.userHistory.total_cases > 0,
        recent_pattern: options.userHistory.patterns ? 'recurring_symptoms_detected' : 'no_clear_pattern'
      };
    }
    
    context.refugee_context = true;
    context.limited_resources = true;
    context.language = options.language;
    
    return context;
  }

  // Batch processing for multiple triage requests
  async performBatchTriage(cases, options = {}) {
    const results = [];
    const batchSize = 5; // Process in small batches to avoid rate limits
    
    for (let i = 0; i < cases.length; i += batchSize) {
      const batch = cases.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (caseData, index) => {
        try {
          const result = await this.performAITriage(caseData.symptoms, {
            ...options,
            language: caseData.language || options.language
          });
          
          return {
            index: i + index,
            success: true,
            result
          };
          
        } catch (error) {
          return {
            index: i + index,
            success: false,
            error: error.message
          };
        }
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
      
      // Small delay between batches to respect rate limits
      if (i + batchSize < cases.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    return results;
  }

  // Health check for LLM service
  async healthCheck() {
    if (!this.openai) {
      return {
        status: 'unavailable',
        reason: 'OpenAI API not configured'
      };
    }
    
    try {
      // Simple test request
      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: "Test" }],
        max_tokens: 5
      });
      
      return {
        status: 'healthy',
        model: response.model,
        timestamp: new Date().toISOString()
      };
      
    } catch (error) {
      return {
        status: 'error',
        error: error.message
      };
    }
  }
}

module.exports = new LLMService();
