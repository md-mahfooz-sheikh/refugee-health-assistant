const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { body, validationResult } = require('express-validator');
const triageService = require('../services/triageService');
const logger = require('../utils/logger');

class ClinicianController {
  // Login endpoint
  static async login(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password } = req.body;

      // For MVP - simple hardcoded admin login
      // In production, implement proper user authentication with database
      const validCredentials = [
        { email: 'admin@health.org', password: 'admin123', role: 'admin' },
        { email: 'doctor@clinic.org', password: 'doctor123', role: 'clinician' },
        { email: 'nurse@health.org', password: 'nurse123', role: 'nurse' }
      ];

      const user = validCredentials.find(u => u.email === email);
      
      if (!user || password !== user.password) {
        logger.warn('Failed login attempt', { email });
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Generate JWT token
      const token = jwt.sign(
        { 
          id: 1, 
          email: user.email, 
          role: user.role 
        },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      logger.info('Clinician login successful', { email, role: user.role });

      res.json({
        token,
        user: {
          email: user.email,
          role: user.role
        }
      });

    } catch (error) {
      logger.error('Login error', error);
      res.status(500).json({ error: 'Login failed' });
    }
  }

  // Get cases for review
  static async getCases(req, res) {
    try {
      const { status = 'pending', severity, language, limit = 50, offset = 0 } = req.query;

      let query = `
        SELECT c.*, u.phone_number, u.preferred_language
        FROM cases c
        LEFT JOIN users u ON c.user_id = u.id
        WHERE 1=1
      `;
      
      const params = [];

      if (status) {
        query += ' AND c.status = ?';
        params.push(status);
      }

      if (severity) {
        query += ' AND c.severity = ?';
        params.push(severity);
      }

      if (language) {
        query += ' AND c.language = ?';
        params.push(language);
      }

      query += ' ORDER BY ';
      
      // Priority sorting
      query += `
        CASE c.severity 
          WHEN 'emergency' THEN 1
          WHEN 'high' THEN 2  
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END, c.created_at DESC
        LIMIT ? OFFSET ?
      `;
      
      params.push(parseInt(limit), parseInt(offset));

      const cases = triageService.db.prepare(query).all(...params);

      // Parse triage results
      const processedCases = cases.map(case_item => ({
        ...case_item,
        triage_result: case_item.triage_result ? JSON.parse(case_item.triage_result) : null,
        time_since_submission: this.getTimeSince(case_item.created_at)
      }));

      // Get summary statistics
      const stats = this.getCaseStats();

      res.json({
        cases: processedCases,
        total: processedCases.length,
        stats: stats
      });

    } catch (error) {
      logger.error('Failed to fetch cases', error);
      res.status(500).json({ error: 'Failed to fetch cases' });
    }
  }

  // Update case
  static async updateCase(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { id } = req.params;
      const { clinician_notes, status, priority_override } = req.body;

      const updates = [];
      const params = [];

      if (clinician_notes !== undefined) {
        updates.push('clinician_notes = ?');
        params.push(clinician_notes);
      }

      if (status !== undefined) {
        updates.push('status = ?');
        params.push(status);
      }

      if (priority_override !== undefined) {
        updates.push('priority_override = ?');
        params.push(priority_override);
      }

      updates.push('updated_at = CURRENT_TIMESTAMP');
      params.push(id);

      const query = `UPDATE cases SET ${updates.join(', ')} WHERE id = ?`;
      
      const result = triageService.db.prepare(query).run(...params);

      if (result.changes === 0) {
        return res.status(404).json({ error: 'Case not found' });
      }

      // Get updated case
      const updatedCase = triageService.db.prepare('SELECT * FROM cases WHERE id = ?').get(id);

      logger.info('Case updated by clinician', {
        caseId: id,
        clinicianEmail: req.user.email,
        updates: { clinician_notes: !!clinician_notes, status, priority_override }
      });

      res.json({
        message: 'Case updated successfully',
        case: updatedCase
      });

    } catch (error) {
      logger.error('Failed to update case', error);
      res.status(500).json({ error: 'Failed to update case' });
    }
  }

  // Get case details
  static async getCaseDetails(req, res) {
    try {
      const { id } = req.params;

      const case_item = triageService.db.prepare(`
        SELECT c.*, u.phone_number, u.preferred_language
        FROM cases c
        LEFT JOIN users u ON c.user_id = u.id
        WHERE c.id = ?
      `).get(id);

      if (!case_item) {
        return res.status(404).json({ error: 'Case not found' });
      }

      // Get user history if available
      let userHistory = [];
      if (case_item.user_id) {
        userHistory = await triageService.getUserHistory(case_item.user_id, 5);
      }

      res.json({
        case: {
          ...case_item,
          triage_result: case_item.triage_result ? JSON.parse(case_item.triage_result) : null
        },
        user_history: userHistory
      });

    } catch (error) {
      logger.error('Failed to get case details', error);
      res.status(500).json({ error: 'Failed to get case details' });
    }
  }

  // Get dashboard statistics
  static async getDashboardStats(req, res) {
    try {
      const stats = this.getCaseStats();
      const recentActivity = this.getRecentActivity();

      res.json({
        stats,
        recent_activity: recentActivity
      });

    } catch (error) {
      logger.error('Failed to get dashboard stats', error);
      res.status(500).json({ error: 'Failed to get dashboard stats' });
    }
  }

  // Send response to patient
  static async sendPatientResponse(req, res) {
    try {
      const { id } = req.params;
      const { message, send_sms = false } = req.body;

      const case_item = triageService.db.prepare(`
        SELECT c.*, u.phone_number, u.preferred_language
        FROM cases c
        LEFT JOIN users u ON c.user_id = u.id
        WHERE c.id = ?
      `).get(id);

      if (!case_item) {
        return res.status(404).json({ error: 'Case not found' });
      }

      // Update case with clinician response
      triageService.db.prepare(`
        UPDATE cases 
        SET clinician_notes = ?, status = 'reviewed', updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(message, id);

      // Send SMS if requested and phone available
      if (send_sms && case_item.phone_number) {
        try {
          const smsService = require('../services/smsService');
          await smsService.sendMessage(
            case_item.phone_number,
            `Health Update: ${message}\n\nThis is informational. Consult a healthcare professional.`,
            case_item.preferred_language || 'en'
          );

          logger.info('Patient response sent via SMS', {
            caseId: id,
            phone: case_item.phone_number
          });

        } catch (smsError) {
          logger.warn('Failed to send SMS response', smsError);
        }
      }

      res.json({ message: 'Response sent successfully' });

    } catch (error) {
      logger.error('Failed to send patient response', error);
      res.status(500).json({ error: 'Failed to send response' });
    }
  }

  // Helper methods
  static getCaseStats() {
    try {
      const totalCases = triageService.db.prepare('SELECT COUNT(*) as count FROM cases').get().count;
      
      const pendingCases = triageService.db.prepare(
        'SELECT COUNT(*) as count FROM cases WHERE status = ?'
      ).get('pending').count;

      const emergencyCases = triageService.db.prepare(
        'SELECT COUNT(*) as count FROM cases WHERE severity = ? AND created_at > datetime("now", "-24 hours")'
      ).get('emergency').count;

      const severityBreakdown = triageService.db.prepare(`
        SELECT severity, COUNT(*) as count 
        FROM cases 
        WHERE created_at > datetime("now", "-7 days")
        GROUP BY severity
      `).all();

      const languageBreakdown = triageService.db.prepare(`
        SELECT language, COUNT(*) as count 
        FROM cases 
        WHERE created_at > datetime("now", "-7 days")
        GROUP BY language
      `).all();

      return {
        total_cases: totalCases,
        pending_cases: pendingCases,
        emergency_cases_24h: emergencyCases,
        severity_breakdown: severityBreakdown,
        language_breakdown: languageBreakdown
      };

    } catch (error) {
      logger.error('Failed to get case stats', error);
      return {};
    }
  }

  static getRecentActivity() {
    try {
      const recentCases = triageService.db.prepare(`
        SELECT id, severity, symptoms, created_at, status
        FROM cases 
        ORDER BY created_at DESC 
        LIMIT 10
      `).all();

      return recentCases.map(case_item => ({
        ...case_item,
        symptoms: case_item.symptoms.substring(0, 100) + (case_item.symptoms.length > 100 ? '...' : ''),
        time_ago: this.getTimeSince(case_item.created_at)
      }));

    } catch (error) {
      logger.error('Failed to get recent activity', error);
      return [];
    }
  }

  static getTimeSince(dateString) {
    const now = new Date();
    const past = new Date(dateString);
    const diffMs = now - past;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    if (diffHours < 24) return `${diffHours} hours ago`;
    return `${diffDays} days ago`;
  }

  // Validation rules
  static validateLogin() {
    return [
      body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
      body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
    ];
  }

  static validateCaseUpdate() {
    return [
      body('clinician_notes').optional().isLength({ max: 2000 }).trim(),
      body('status').optional().isIn(['pending', 'reviewed', 'closed']),
      body('priority_override').optional().isIn(['emergency', 'high', 'medium', 'low'])
    ];
  }
}

module.exports = ClinicianController;
