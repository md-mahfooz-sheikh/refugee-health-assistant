const databaseManager = require('./database');
const logger = require('./logger');

class DatabaseSeeder {
  constructor() {
    this.seedData = {
      users: [
        {
          phone_number: '+911234567890',
          preferred_language: 'en'
        },
        {
          phone_number: '+911234567891',
          preferred_language: 'hi'
        }
      ],
      
      health_services: [
        {
          name: 'All India Institute of Medical Sciences (AIIMS)',
          type: 'hospital',
          address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi, Delhi 110029',
          phone: '+91-11-2659-3000',
          email: 'director@aiims.edu',
          website: 'https://www.aiims.edu',
          latitude: 28.5672,
          longitude: 77.2100,
          operating_hours: JSON.stringify({
            monday: '24/7',
            tuesday: '24/7',
            wednesday: '24/7',
            thursday: '24/7',
            friday: '24/7',
            saturday: '24/7',
            sunday: '24/7'
          }),
          languages_supported: JSON.stringify(['Hindi', 'English']),
          services_offered: JSON.stringify(['Emergency Medicine', 'General Medicine', 'Surgery', 'Cardiology', 'Neurology', 'Oncology']),
          description: 'Premier medical institute providing comprehensive healthcare services',
          verified: 1
        },
        {
          name: 'Ram Manohar Lohia Hospital',
          type: 'hospital',
          address: 'Baba Kharak Singh Marg, New Delhi, Delhi 110001',
          phone: '+91-11-2336-5525',
          latitude: 28.6304,
          longitude: 77.2177,
          operating_hours: JSON.stringify({
            monday: '24/7',
            tuesday: '24/7',
            wednesday: '24/7',
            thursday: '24/7',
            friday: '24/7',
            saturday: '24/7',
            sunday: '24/7'
          }),
          languages_supported: JSON.stringify(['Hindi', 'English', 'Urdu']),
          services_offered: JSON.stringify(['Emergency Care', 'General Medicine', 'Pediatrics', 'Gynecology', 'Surgery']),
          description: 'Government hospital providing free medical care',
          verified: 1
        },
        {
          name: 'Community Health Center Karol Bagh',
          type: 'clinic',
          address: 'Karol Bagh, New Delhi, Delhi 110005',
          phone: '+91-11-2575-2468',
          latitude: 28.6507,
          longitude: 77.1903,
          operating_hours: JSON.stringify({
            monday: '9:00-17:00',
            tuesday: '9:00-17:00',
            wednesday: '9:00-17:00',
            thursday: '9:00-17:00',
            friday: '9:00-17:00',
            saturday: '9:00-13:00',
            sunday: 'closed'
          }),
          languages_supported: JSON.stringify(['Hindi', 'English', 'Punjabi']),
          services_offered: JSON.stringify(['General Medicine', 'Pediatrics', 'Women Health', 'Vaccination']),
          description: 'Primary healthcare center serving refugee communities',
          verified: 1
        },
        {
          name: 'Apollo Pharmacy Connaught Place',
          type: 'pharmacy',
          address: 'N Block, Connaught Place, New Delhi, Delhi 110001',
          phone: '+91-11-4166-9999',
          latitude: 28.6315,
          longitude: 77.2167,
          operating_hours: JSON.stringify({
            monday: '8:00-22:00',
            tuesday: '8:00-22:00',
            wednesday: '8:00-22:00',
            thursday: '8:00-22:00',
            friday: '8:00-22:00',
            saturday: '8:00-22:00',
            sunday: '10:00-20:00'
          }),
          languages_supported: JSON.stringify(['Hindi', 'English']),
          services_offered: JSON.stringify(['Prescription Medicines', 'OTC Drugs', 'Health Consultation', 'Home Delivery']),
          description: '24x7 pharmacy with home delivery services',
          verified: 1
        },
        {
          name: 'Delhi Emergency Services',
          type: 'emergency',
          address: 'Multiple locations across Delhi',
          phone: '108',
          latitude: 28.6139,
          longitude: 77.2090,
          operating_hours: JSON.stringify({ all_days: '24/7' }),
          languages_supported: JSON.stringify(['Hindi', 'English', 'Urdu', 'Punjabi']),
          services_offered: JSON.stringify(['Emergency Response', 'Ambulance Services', 'First Aid']),
          description: 'Free emergency medical services across Delhi',
          verified: 1
        },
        {
          name: 'Safdarjung Hospital',
          type: 'hospital',
          address: 'Ring Road, Ansari Nagar West, New Delhi, Delhi 110029',
          phone: '+91-11-2673-0000',
          latitude: 28.5681,
          longitude: 77.2063,
          operating_hours: JSON.stringify({
            monday: '24/7',
            tuesday: '24/7',
            wednesday: '24/7',
            thursday: '24/7',
            friday: '24/7',
            saturday: '24/7',
            sunday: '24/7'
          }),
          languages_supported: JSON.stringify(['Hindi', 'English']),
          services_offered: JSON.stringify(['Emergency Care', 'Trauma Center', 'General Medicine', 'Surgery', 'Pediatrics']),
          description: 'Major referral hospital with trauma center',
          verified: 1
        }
      ],
      
      // Sample cases for development/testing
      cases: [
        {
          user_id: 1,
          symptoms: 'Fever and headache for 2 days',
          severity: 'medium',
          triage_result: JSON.stringify({
            severity: 'medium',
            summary: 'Common viral symptoms requiring monitoring',
            recommended_action: 'Rest, fluids, and see doctor if symptoms worsen',
            confidence: 0.8,
            red_flags: [],
            follow_up_in_days: 3,
            method: 'rule_based'
          }),
          language: 'en',
          status: 'pending'
        },
        {
          user_id: 2,
          symptoms: 'सीने में दर्द और सांस लेने में कठिनाई',
          severity: 'emergency',
          triage_result: JSON.stringify({
            severity: 'emergency',
            summary: 'Chest pain and breathing difficulty - requires immediate attention',
            recommended_action: 'Seek emergency medical care immediately',
            confidence: 0.95,
            red_flags: ['chest pain', 'difficulty breathing'],
            follow_up_in_days: 0,
            method: 'rule_based'
          }),
          language: 'hi',
          status: 'reviewed',
          clinician_notes: 'Patient advised to go to nearest emergency room'
        }
      ]
    };
  }

  // Check if database needs seeding
  async needsSeeding() {
    try {
      const db = databaseManager.getInstance();
      
      // Check if we have any health services
      const serviceCount = db.prepare('SELECT COUNT(*) as count FROM health_services').get();
      
      return serviceCount.count === 0;
      
    } catch (error) {
      logger.warn('Could not check seeding status', error);
      return true;
    }
  }

  // Seed users
  async seedUsers(db) {
    try {
      const insertUser = db.prepare(`
        INSERT INTO users (phone_number, preferred_language) 
        VALUES (?, ?)
      `);

      for (const user of this.seedData.users) {
        try {
          insertUser.run(user.phone_number, user.preferred_language);
          logger.info(`Seeded user: ${user.phone_number}`);
        } catch (error) {
          if (!error.message.includes('UNIQUE constraint failed')) {
            throw error;
          }
        }
      }

    } catch (error) {
      logger.error('Failed to seed users', error);
      throw error;
    }
  }

  // Seed health services
  async seedHealthServices(db) {
    try {
      const insertService = db.prepare(`
        INSERT INTO health_services (
          name, type, address, phone, email, website,
          latitude, longitude, operating_hours, languages_supported,
          services_offered, description, verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const service of this.seedData.health_services) {
        try {
          insertService.run(
            service.name,
            service.type,
            service.address,
            service.phone,
            service.email || null,
            service.website || null,
            service.latitude,
            service.longitude,
            service.operating_hours,
            service.languages_supported,
            service.services_offered,
            service.description,
            service.verified || 0
          );
          logger.info(`Seeded health service: ${service.name}`);
        } catch (error) {
          if (!error.message.includes('UNIQUE constraint failed')) {
            throw error;
          }
        }
      }

    } catch (error) {
      logger.error('Failed to seed health services', error);
      throw error;
    }
  }

  // Seed sample cases (for development only)
  async seedCases(db) {
    if (process.env.NODE_ENV === 'production') {
      logger.info('Skipping case seeding in production');
      return;
    }

    try {
      const insertCase = db.prepare(`
        INSERT INTO cases (
          user_id, symptoms, severity, triage_result,
          language, status, clinician_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const case_item of this.seedData.cases) {
        try {
          insertCase.run(
            case_item.user_id,
            case_item.symptoms,
            case_item.severity,
            case_item.triage_result,
            case_item.language,
            case_item.status,
            case_item.clinician_notes || null
          );
          logger.info(`Seeded case: ${case_item.severity}`);
        } catch (error) {
          logger.warn('Failed to seed individual case', error);
        }
      }

    } catch (error) {
      logger.error('Failed to seed cases', error);
      throw error;
    }
  }

  // Main seeding function
  async seed() {
    try {
      logger.info('Starting database seeding...');
      
      await databaseManager.initialize();
      const db = databaseManager.getInstance();
      
      // Check if seeding is needed
      if (!(await this.needsSeeding())) {
        logger.info('Database already has data, skipping seeding');
        return;
      }

      // Seed in transaction for consistency
      const seedTransaction = db.transaction(async () => {
        await this.seedUsers(db);
        await this.seedHealthServices(db);
        await this.seedCases(db);
      });

      seedTransaction();
      
      logger.info('Database seeding completed successfully');

    } catch (error) {
      logger.error('Database seeding failed', error);
      throw error;
    }
  }

  // Seed specific data type
  async seedSpecific(dataType) {
    try {
      await databaseManager.initialize();
      const db = databaseManager.getInstance();

      switch (dataType) {
        case 'users':
          await this.seedUsers(db);
          break;
        case 'services':
          await this.seedHealthServices(db);
          break;
        case 'cases':
          await this.seedCases(db);
          break;
        default:
          throw new Error(`Unknown data type: ${dataType}`);
      }

      logger.info(`Seeded ${dataType} successfully`);

    } catch (error) {
      logger.error(`Failed to seed ${dataType}`, error);
      throw error;
    }
  }

  // Clear all data (development only)
  async clearAll() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Cannot clear data in production');
    }

    try {
      await databaseManager.initialize();
      const db = databaseManager.getInstance();

      const tables = ['cases', 'users', 'health_services', 'uploaded_files', 'sms_messages'];
      
      for (const table of tables) {
        db.exec(`DELETE FROM ${table}`);
        logger.info(`Cleared ${table} table`);
      }

      logger.info('All data cleared successfully');

    } catch (error) {
      logger.error('Failed to clear data', error);
      throw error;
    }
  }
}

// Command line interface
if (require.main === module) {
  const seeder = new DatabaseSeeder();
  const command = process.argv[2];
  const dataType = process.argv[3];

  switch (command) {
    case 'seed':
      seeder.seed()
        .then(() => {
          console.log('Seeding completed');
          process.exit(0);
        })
        .catch((error) => {
          console.error('Seeding failed:', error);
          process.exit(1);
        });
      break;

    case 'seed-specific':
      if (!dataType) {
        console.error('Please specify data type: node seed.js seed-specific <users|services|cases>');
        process.exit(1);
      }
      seeder.seedSpecific(dataType)
        .then(() => {
          console.log(`Seeding ${dataType} completed`);
          process.exit(0);
        })
        .catch((error) => {
          console.error(`Seeding ${dataType} failed:`, error);
          process.exit(1);
        });
      break;

    case 'clear':
      seeder.clearAll()
        .then(() => {
          console.log('Data cleared');
          process.exit(0);
        })
        .catch((error) => {
          console.error('Clear failed:', error);
          process.exit(1);
        });
      break;

    default:
      console.log('Usage:');
      console.log('  node seed.js seed                    - Seed all data');
      console.log('  node seed.js seed-specific <type>    - Seed specific data type');
      console.log('  node seed.js clear                   - Clear all data (dev only)');
      process.exit(1);
  }
}

module.exports = DatabaseSeeder;
