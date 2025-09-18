const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

class DatabaseManager {
  constructor() {
    this.dbPath = process.env.DATABASE_URL || './refugee_health.db';
    this.db = null;
    this.isInitialized = false;
  }

  // Initialize database connection
  async initialize() {
    try {
      // Ensure database directory exists
      const dbDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      this.db = new Database(this.dbPath);
      
      // Enable foreign keys
      this.db.pragma('foreign_keys = ON');
      
      // Set WAL mode for better concurrency
      this.db.pragma('journal_mode = WAL');
      
      // Create tables
      await this.createTables();
      
      // Create indexes
      await this.createIndexes();
      
      this.isInitialized = true;
      logger.database('Database initialized', { path: this.dbPath });
      
      return this.db;
      
    } catch (error) {
      logger.error('Database initialization failed', error);
      throw error;
    }
  }

  // Create database tables
  async createTables() {
    const tables = [
      // Users table
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone_number VARCHAR(20) UNIQUE,
        preferred_language VARCHAR(10) DEFAULT 'en',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      // Cases table
      `CREATE TABLE IF NOT EXISTS cases (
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
        priority_override VARCHAR(20),
        clinician_notes TEXT,
        verification_notes TEXT,
        verified_at DATETIME,
        verified_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
        FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL
      )`,

      // Health services table
      `CREATE TABLE IF NOT EXISTS health_services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(100) NOT NULL,
        address TEXT,
        phone VARCHAR(20),
        email VARCHAR(255),
        website VARCHAR(255),
        latitude REAL,
        longitude REAL,
        operating_hours TEXT,
        languages_supported TEXT,
        services_offered TEXT,
        description TEXT,
        is_active BOOLEAN DEFAULT 1,
        verified BOOLEAN DEFAULT 0,
        verification_notes TEXT,
        verified_at DATETIME,
        verified_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL
      )`,

      // Uploaded files table
      `CREATE TABLE IF NOT EXISTS uploaded_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename VARCHAR(255) NOT NULL UNIQUE,
        original_name VARCHAR(255),
        case_id INTEGER,
        file_size INTEGER,
        mime_type VARCHAR(100),
        upload_path TEXT,
        thumbnail_path TEXT,
        metadata TEXT,
        uploaded_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (case_id) REFERENCES cases (id) ON DELETE SET NULL,
        FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
      )`,

      // SMS messages log table
      `CREATE TABLE IF NOT EXISTS sms_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_sid VARCHAR(255),
        to_number VARCHAR(20),
        from_number VARCHAR(20),
        message_body TEXT,
        status VARCHAR(50),
        direction VARCHAR(20),
        case_id INTEGER,
        error_code INTEGER,
        error_message TEXT,
        sent_at DATETIME,
        delivered_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (case_id) REFERENCES cases (id) ON DELETE SET NULL
      )`,

      // System logs table
      `CREATE TABLE IF NOT EXISTS system_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level VARCHAR(20),
        message TEXT,
        category VARCHAR(50),
        metadata TEXT,
        user_id INTEGER,
        request_id VARCHAR(50),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
      )`,

      // API usage statistics table
      `CREATE TABLE IF NOT EXISTS api_usage (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        endpoint VARCHAR(255),
        method VARCHAR(10),
        status_code INTEGER,
        response_time_ms INTEGER,
        user_id INTEGER,
        ip_address VARCHAR(50),
        user_agent TEXT,
        request_size INTEGER,
        response_size INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
      )`
    ];

    for (const tableSQL of tables) {
      try {
        this.db.exec(tableSQL);
      } catch (error) {
        logger.error('Failed to create table', { sql: tableSQL, error });
        throw error;
      }
    }

    logger.database('Tables created successfully');
  }

  // Create database indexes
  async createIndexes() {
    const indexes = [
      // Cases indexes
      'CREATE INDEX IF NOT EXISTS idx_cases_severity ON cases(severity)',
      'CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status)',
      'CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases(created_at)',
      'CREATE INDEX IF NOT EXISTS idx_cases_user_id ON cases(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_cases_location ON cases(location_lat, location_lng)',
      'CREATE INDEX IF NOT EXISTS idx_cases_language ON cases(language)',

      // Users indexes
      'CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number)',
      'CREATE INDEX IF NOT EXISTS idx_users_language ON users(preferred_language)',

      // Services indexes
      'CREATE INDEX IF NOT EXISTS idx_services_location ON health_services(latitude, longitude)',
      'CREATE INDEX IF NOT EXISTS idx_services_type ON health_services(type)',
      'CREATE INDEX IF NOT EXISTS idx_services_active ON health_services(is_active)',
      'CREATE INDEX IF NOT EXISTS idx_services_verified ON health_services(verified)',

      // Files indexes
      'CREATE INDEX IF NOT EXISTS idx_files_case_id ON uploaded_files(case_id)',
      'CREATE INDEX IF NOT EXISTS idx_files_filename ON uploaded_files(filename)',
      'CREATE INDEX IF NOT EXISTS idx_files_created_at ON uploaded_files(created_at)',

      // SMS indexes
      'CREATE INDEX IF NOT EXISTS idx_sms_case_id ON sms_messages(case_id)',
      'CREATE INDEX IF NOT EXISTS idx_sms_to_number ON sms_messages(to_number)',
      'CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_messages(status)',
      'CREATE INDEX IF NOT EXISTS idx_sms_created_at ON sms_messages(created_at)',

      // Logs indexes
      'CREATE INDEX IF NOT EXISTS idx_logs_level ON system_logs(level)',
      'CREATE INDEX IF NOT EXISTS idx_logs_category ON system_logs(category)',
      'CREATE INDEX IF NOT EXISTS idx_logs_created_at ON system_logs(created_at)',
      'CREATE INDEX IF NOT EXISTS idx_logs_user_id ON system_logs(user_id)',

      // API usage indexes
      'CREATE INDEX IF NOT EXISTS idx_api_endpoint ON api_usage(endpoint)',
      'CREATE INDEX IF NOT EXISTS idx_api_status ON api_usage(status_code)',
      'CREATE INDEX IF NOT EXISTS idx_api_created_at ON api_usage(created_at)'
    ];

    for (const indexSQL of indexes) {
      try {
        this.db.exec(indexSQL);
      } catch (error) {
        logger.warn('Failed to create index', { sql: indexSQL, error: error.message });
      }
    }

    logger.database('Indexes created successfully');
  }

  // Get database instance
  getInstance() {
    if (!this.isInitialized) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  // Health check
  async healthCheck() {
    try {
      if (!this.db) {
        return { status: 'unhealthy', message: 'Database not connected' };
      }

      // Test query
      const result = this.db.prepare('SELECT 1 as test').get();
      
      if (result && result.test === 1) {
        return { 
          status: 'healthy', 
          message: 'Database connection successful',
          path: this.dbPath
        };
      } else {
        return { status: 'unhealthy', message: 'Database query failed' };
      }
      
    } catch (error) {
      logger.error('Database health check failed', error);
      return { 
        status: 'unhealthy', 
        message: error.message 
      };
    }
  }

  // Database statistics
  async getStats() {
    try {
      const stats = {
        tables: {},
        total_size: 0,
        indexes: []
      };

      // Get table counts
      const tables = ['users', 'cases', 'health_services', 'uploaded_files', 'sms_messages', 'system_logs', 'api_usage'];
      
      for (const table of tables) {
        try {
          const count = this.db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get();
          stats.tables[table] = count.count;
        } catch (error) {
          stats.tables[table] = 'error';
        }
      }

      // Get database file size
      try {
        const fs = require('fs');
        const stat = fs.statSync(this.dbPath);
        stats.total_size = stat.size;
        stats.total_size_mb = Math.round(stat.size / (1024 * 1024) * 100) / 100;
      } catch (error) {
        stats.total_size = 'unknown';
      }

      return stats;
      
    } catch (error) {
      logger.error('Failed to get database stats', error);
      throw error;
    }
  }

  // Backup database
  async backup(backupPath) {
    try {
      if (!backupPath) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `./backups/backup_${timestamp}.db`;
      }

      // Ensure backup directory exists
      const backupDir = path.dirname(backupPath);
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }

      // Create backup using SQLite backup API
      const backup = this.db.backup(backupPath);
      
      return new Promise((resolve, reject) => {
        backup.on('error', reject);
        backup.on('done', () => {
          logger.database('Database backup completed', { backupPath });
          resolve(backupPath);
        });
      });
      
    } catch (error) {
      logger.error('Database backup failed', error);
      throw error;
    }
  }

  // Optimize database
  async optimize() {
    try {
      // Analyze tables for query optimization
      this.db.exec('ANALYZE');
      
      // Vacuum database to reclaim space
      this.db.exec('VACUUM');
      
      // Reindex for better performance
      this.db.exec('REINDEX');
      
      logger.database('Database optimization completed');
      
    } catch (error) {
      logger.error('Database optimization failed', error);
      throw error;
    }
  }

  // Close database connection
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.isInitialized = false;
      logger.database('Database connection closed');
    }
  }

  // Transaction helper
  transaction(callback) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
    
    const transaction = this.db.transaction(callback);
    return transaction;
  }

  // Prepared statement helper
  prepare(sql) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
    
    return this.db.prepare(sql);
  }

  // Execute SQL
  exec(sql) {
    if (!this.isInitialized) {
      throw new Error('Database not initialized');
    }
    
    return this.db.exec(sql);
  }
}

// Create singleton instance
const databaseManager = new DatabaseManager();

module.exports = databaseManager;
