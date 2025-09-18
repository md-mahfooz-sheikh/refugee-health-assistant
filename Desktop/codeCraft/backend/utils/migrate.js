const databaseManager = require('./database');
const logger = require('./logger');

class DatabaseMigration {
  constructor() {
    this.migrations = [
      {
        version: 1,
        name: 'initial_schema',
        up: async (db) => {
          // This is handled by the main database setup
          logger.info('Initial schema migration - skipping (handled by main setup)');
        },
        down: async (db) => {
          const tables = ['users', 'cases', 'health_services', 'uploaded_files', 'sms_messages', 'system_logs', 'api_usage'];
          for (const table of tables) {
            db.exec(`DROP TABLE IF EXISTS ${table}`);
          }
        }
      },
      {
        version: 2,
        name: 'add_verification_fields',
        up: async (db) => {
          try {
            // Add verification fields to cases table
            db.exec(`
              ALTER TABLE cases 
              ADD COLUMN verification_notes TEXT
            `);
            db.exec(`
              ALTER TABLE cases 
              ADD COLUMN verified_at DATETIME
            `);
            db.exec(`
              ALTER TABLE cases 
              ADD COLUMN verified_by INTEGER REFERENCES users(id)
            `);
            
            // Add verification fields to health_services table
            db.exec(`
              ALTER TABLE health_services 
              ADD COLUMN verification_notes TEXT
            `);
            db.exec(`
              ALTER TABLE health_services 
              ADD COLUMN verified_at DATETIME
            `);
            db.exec(`
              ALTER TABLE health_services 
              ADD COLUMN verified_by INTEGER REFERENCES users(id)
            `);
            
            logger.info('Added verification fields to tables');
          } catch (error) {
            if (!error.message.includes('duplicate column name')) {
              throw error;
            }
          }
        },
        down: async (db) => {
          // SQLite doesn't support DROP COLUMN, so we'd need to recreate tables
          logger.warn('Cannot drop columns in SQLite - down migration not implemented');
        }
      },
      {
        version: 3,
        name: 'add_api_usage_tracking',
        up: async (db) => {
          try {
            db.exec(`
              CREATE TABLE IF NOT EXISTS api_usage (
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
              )
            `);
            
            // Add indexes
            db.exec(`
              CREATE INDEX IF NOT EXISTS idx_api_endpoint ON api_usage(endpoint)
            `);
            db.exec(`
              CREATE INDEX IF NOT EXISTS idx_api_status ON api_usage(status_code)
            `);
            db.exec(`
              CREATE INDEX IF NOT EXISTS idx_api_created_at ON api_usage(created_at)
            `);
            
            logger.info('Created API usage tracking table');
          } catch (error) {
            if (!error.message.includes('already exists')) {
              throw error;
            }
          }
        },
        down: async (db) => {
          db.exec('DROP TABLE IF EXISTS api_usage');
        }
      },
      {
        version: 4,
        name: 'add_priority_override',
        up: async (db) => {
          try {
            db.exec(`
              ALTER TABLE cases 
              ADD COLUMN priority_override VARCHAR(20)
            `);
            logger.info('Added priority_override column to cases table');
          } catch (error) {
            if (!error.message.includes('duplicate column name')) {
              throw error;
            }
          }
        },
        down: async (db) => {
          logger.warn('Cannot drop column in SQLite - down migration not implemented');
        }
      }
    ];
  }

  // Create migrations table
  async createMigrationsTable(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        version INTEGER UNIQUE,
        name VARCHAR(255),
        applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  // Get applied migrations
  async getAppliedMigrations(db) {
    try {
      const migrations = db.prepare('SELECT version FROM migrations ORDER BY version').all();
      return migrations.map(m => m.version);
    } catch (error) {
      // Migrations table might not exist
      return [];
    }
  }

  // Apply migration
  async applyMigration(db, migration) {
    try {
      logger.info(`Applying migration ${migration.version}: ${migration.name}`);
      
      await migration.up(db);
      
      // Record migration
      db.prepare(`
        INSERT INTO migrations (version, name) 
        VALUES (?, ?)
      `).run(migration.version, migration.name);
      
      logger.info(`Migration ${migration.version} applied successfully`);
      
    } catch (error) {
      logger.error(`Migration ${migration.version} failed`, error);
      throw error;
    }
  }

  // Rollback migration
  async rollbackMigration(db, migration) {
    try {
      logger.info(`Rolling back migration ${migration.version}: ${migration.name}`);
      
      await migration.down(db);
      
      // Remove migration record
      db.prepare('DELETE FROM migrations WHERE version = ?').run(migration.version);
      
      logger.info(`Migration ${migration.version} rolled back successfully`);
      
    } catch (error) {
      logger.error(`Rollback ${migration.version} failed`, error);
      throw error;
    }
  }

  // Run pending migrations
  async migrate() {
    try {
      await databaseManager.initialize();
      const db = databaseManager.getInstance();
      
      await this.createMigrationsTable(db);
      const appliedVersions = await this.getAppliedMigrations(db);
      
      const pendingMigrations = this.migrations.filter(
        migration => !appliedVersions.includes(migration.version)
      );
      
      if (pendingMigrations.length === 0) {
        logger.info('No pending migrations');
        return;
      }
      
      logger.info(`Found ${pendingMigrations.length} pending migrations`);
      
      // Apply migrations in order
      for (const migration of pendingMigrations) {
        await this.applyMigration(db, migration);
      }
      
      logger.info('All migrations applied successfully');
      
    } catch (error) {
      logger.error('Migration failed', error);
      throw error;
    }
  }

  // Rollback to specific version
  async rollbackTo(targetVersion) {
    try {
      await databaseManager.initialize();
      const db = databaseManager.getInstance();
      
      await this.createMigrationsTable(db);
      const appliedVersions = await this.getAppliedMigrations(db);
      
      const migrationsToRollback = this.migrations
        .filter(migration => appliedVersions.includes(migration.version))
        .filter(migration => migration.version > targetVersion)
        .sort((a, b) => b.version - a.version); // Rollback in reverse order
      
      if (migrationsToRollback.length === 0) {
        logger.info('No migrations to rollback');
        return;
      }
      
      logger.info(`Rolling back ${migrationsToRollback.length} migrations to version ${targetVersion}`);
      
      for (const migration of migrationsToRollback) {
        await this.rollbackMigration(db, migration);
      }
      
      logger.info('Rollback completed successfully');
      
    } catch (error) {
      logger.error('Rollback failed', error);
      throw error;
    }
  }

  // Show migration status
  async status() {
    try {
      await databaseManager.initialize();
      const db = databaseManager.getInstance();
      
      await this.createMigrationsTable(db);
      const appliedVersions = await this.getAppliedMigrations(db);
      
      console.log('\nMigration Status:');
      console.log('=================');
      
      for (const migration of this.migrations) {
        const status = appliedVersions.includes(migration.version) ? '✓' : '✗';
        console.log(`${status} ${migration.version}: ${migration.name}`);
      }
      
      const pendingCount = this.migrations.length - appliedVersions.length;
      console.log(`\nApplied: ${appliedVersions.length}, Pending: ${pendingCount}`);
      
    } catch (error) {
      logger.error('Failed to get migration status', error);
      throw error;
    }
  }
}

// Command line interface
if (require.main === module) {
  const migration = new DatabaseMigration();
  const command = process.argv[2];
  const version = process.argv[3] ? parseInt(process.argv[3]) : null;
  
  switch (command) {
    case 'migrate':
      migration.migrate()
        .then(() => {
          console.log('Migrations completed');
          process.exit(0);
        })
        .catch((error) => {
          console.error('Migration failed:', error);
          process.exit(1);
        });
      break;
      
    case 'rollback':
      if (!version) {
        console.error('Please specify target version: node migrate.js rollback <version>');
        process.exit(1);
      }
      migration.rollbackTo(version)
        .then(() => {
          console.log('Rollback completed');
          process.exit(0);
        })
        .catch((error) => {
          console.error('Rollback failed:', error);
          process.exit(1);
        });
      break;
      
    case 'status':
      migration.status()
        .then(() => {
          process.exit(0);
        })
        .catch((error) => {
          console.error('Status check failed:', error);
          process.exit(1);
        });
      break;
      
    default:
      console.log('Usage:');
      console.log('  node migrate.js migrate     - Apply pending migrations');
      console.log('  node migrate.js rollback <version> - Rollback to version');
      console.log('  node migrate.js status      - Show migration status');
      process.exit(1);
  }
}

module.exports = DatabaseMigration;
