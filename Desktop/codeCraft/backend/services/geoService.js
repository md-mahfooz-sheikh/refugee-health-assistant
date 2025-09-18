const Database = require('better-sqlite3');
const logger = require('../utils/logger');

class GeoService {
  constructor() {
    this.db = new Database(process.env.DATABASE_URL || './refugee_health.db');
    this.setupDatabase();
    this.seedSampleData();
  }

  setupDatabase() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS health_services (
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
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_services_location ON health_services(latitude, longitude);
      CREATE INDEX IF NOT EXISTS idx_services_type ON health_services(type);
      CREATE INDEX IF NOT EXISTS idx_services_active ON health_services(is_active);
    `);
  }

  // Calculate distance between two points using Haversine formula
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
  }

  toRadians(degrees) {
    return degrees * (Math.PI / 180);
  }

  // Find nearby services
  async findNearbyServices(options) {
    const { latitude, longitude, radius = 10, type, language = 'en' } = options;

    try {
      let query = `
        SELECT *, 
        (? * acos(cos(radians(?)) * cos(radians(latitude)) * cos(radians(longitude) - radians(?)) + sin(radians(?)) * sin(radians(latitude)))) AS distance
        FROM health_services
        WHERE is_active = 1
        AND latitude IS NOT NULL 
        AND longitude IS NOT NULL
      `;
      
      const params = [6371, latitude, longitude, latitude]; // 6371 is Earth's radius in km

      if (type) {
        query += ' AND type = ?';
        params.push(type);
      }

      query += ` 
        HAVING distance < ?
        ORDER BY distance ASC
        LIMIT 50
      `;
      params.push(radius);

      const services = this.db.prepare(query).all(...params);

      return services.map(service => ({
        ...service,
        distance: parseFloat(service.distance.toFixed(2)),
        operating_hours: service.operating_hours ? JSON.parse(service.operating_hours) : null,
        languages_supported: service.languages_supported ? JSON.parse(service.languages_supported) : [],
        services_offered: service.services_offered ? JSON.parse(service.services_offered) : []
      }));

    } catch (error) {
      logger.error('Failed to find nearby services', error);
      throw error;
    }
  }

  // Add new service
  async addService(serviceData) {
    try {
      const {
        name, type, address, phone, email, website,
        latitude, longitude, operating_hours, languages_supported,
        services_offered, description
      } = serviceData;

      const result = this.db.prepare(`
        INSERT INTO health_services (
          name, type, address, phone, email, website,
          latitude, longitude, operating_hours, languages_supported,
          services_offered, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        name, type, address, phone, email, website,
        latitude, longitude,
        operating_hours ? JSON.stringify(operating_hours) : null,
        languages_supported ? JSON.stringify(languages_supported) : null,
        services_offered ? JSON.stringify(services_offered) : null,
        description
      );

      const savedService = this.db.prepare('SELECT * FROM health_services WHERE id = ?').get(result.lastInsertRowid);

      logger.info('New health service added', {
        id: savedService.id,
        name: savedService.name,
        type: savedService.type
      });

      return this.formatService(savedService);

    } catch (error) {
      logger.error('Failed to add service', error);
      throw error;
    }
  }

  // Update service
  async updateService(id, updates) {
    try {
      const existingService = this.db.prepare('SELECT * FROM health_services WHERE id = ?').get(id);
      
      if (!existingService) {
        return null;
      }

      const updateFields = [];
      const params = [];

      Object.keys(updates).forEach(key => {
        if (['operating_hours', 'languages_supported', 'services_offered'].includes(key)) {
          updateFields.push(`${key} = ?`);
          params.push(JSON.stringify(updates[key]));
        } else if (key !== 'id' && key !== 'created_at') {
          updateFields.push(`${key} = ?`);
          params.push(updates[key]);
        }
      });

      updateFields.push('updated_at = CURRENT_TIMESTAMP');
      params.push(id);

      const query = `UPDATE health_services SET ${updateFields.join(', ')} WHERE id = ?`;
      this.db.prepare(query).run(...params);

      const updatedService = this.db.prepare('SELECT * FROM health_services WHERE id = ?').get(id);
      return this.formatService(updatedService);

    } catch (error) {
      logger.error('Failed to update service', error);
      throw error;
    }
  }

  // Get service by ID
  async getServiceById(id) {
    try {
      const service = this.db.prepare('SELECT * FROM health_services WHERE id = ? AND is_active = 1').get(id);
      return service ? this.formatService(service) : null;
    } catch (error) {
      logger.error('Failed to get service by ID', error);
      throw error;
    }
  }

  // Search services
  async searchServices(options) {
    const { query, type, language = 'en', limit = 20 } = options;

    try {
      let sql = `
        SELECT * FROM health_services 
        WHERE is_active = 1
      `;
      const params = [];

      if (query) {
        sql += ` AND (name LIKE ? OR description LIKE ? OR address LIKE ?)`;
        const searchTerm = `%${query}%`;
        params.push(searchTerm, searchTerm, searchTerm);
      }

      if (type) {
        sql += ` AND type = ?`;
        params.push(type);
      }

      sql += ` ORDER BY name ASC LIMIT ?`;
      params.push(limit);

      const services = this.db.prepare(sql).all(...params);
      return services.map(service => this.formatService(service));

    } catch (error) {
      logger.error('Service search failed', error);
      throw error;
    }
  }

  // Format service object
  formatService(service) {
    return {
      ...service,
      operating_hours: service.operating_hours ? JSON.parse(service.operating_hours) : null,
      languages_supported: service.languages_supported ? JSON.parse(service.languages_supported) : [],
      services_offered: service.services_offered ? JSON.parse(service.services_offered) : []
    };
  }

  // Seed sample data for development/demo
  seedSampleData() {
    try {
      const count = this.db.prepare('SELECT COUNT(*) as count FROM health_services').get().count;
      
      if (count === 0) {
        const sampleServices = [
          {
            name: 'Community Health Center Delhi',
            type: 'clinic',
            address: 'Sector 15, New Delhi, India',
            phone: '+91-11-2345-6789',
            latitude: 28.6139,
            longitude: 77.2090,
            operating_hours: JSON.stringify({
              monday: '9:00-17:00',
              tuesday: '9:00-17:00',
              wednesday: '9:00-17:00',
              thursday: '9:00-17:00',
              friday: '9:00-17:00',
              saturday: '9:00-13:00',
              sunday: 'closed'
            }),
            languages_supported: JSON.stringify(['Hindi', 'English', 'Urdu']),
            services_offered: JSON.stringify(['General Medicine', 'Pediatrics', 'Women Health'])
          },
          {
            name: 'AIIMS Emergency',
            type: 'emergency',
            address: 'AIIMS, New Delhi, India',
            phone: '+91-11-2659-3000',
            latitude: 28.5672,
            longitude: 77.2100,
            operating_hours: JSON.stringify({ all_days: '24/7' }),
            languages_supported: JSON.stringify(['Hindi', 'English']),
            services_offered: JSON.stringify(['Emergency Medicine', 'Trauma Care', 'Critical Care'])
          },
          {
            name: 'Ram Manohar Lohia Hospital',
            type: 'hospital',
            address: 'RML Hospital, New Delhi, India',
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
            languages_supported: JSON.stringify(['Hindi', 'English']),
            services_offered: JSON.stringify(['General Medicine', 'Surgery', 'Cardiology', 'Neurology'])
          },
          {
            name: 'Apollo Pharmacy Connaught Place',
            type: 'pharmacy',
            address: 'Connaught Place, New Delhi, India',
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
            services_offered: JSON.stringify(['Prescription Medicines', 'OTC Drugs', 'Health Consultation'])
          }
        ];

        const insertStmt = this.db.prepare(`
          INSERT INTO health_services (
            name, type, address, phone, latitude, longitude,
            operating_hours, languages_supported, services_offered
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        sampleServices.forEach(service => {
          insertStmt.run(
            service.name, service.type, service.address, service.phone,
            service.latitude, service.longitude, service.operating_hours,
            service.languages_supported, service.services_offered
          );
        });

        logger.info('Sample health services data seeded');
      }
    } catch (error) {
      logger.warn('Failed to seed sample data', error);
    }
  }

  // Get service statistics
  getServiceStats() {
    try {
      const totalServices = this.db.prepare('SELECT COUNT(*) as count FROM health_services WHERE is_active = 1').get().count;
      
      const typeBreakdown = this.db.prepare(`
        SELECT type, COUNT(*) as count 
        FROM health_services 
        WHERE is_active = 1 
        GROUP BY type
      `).all();

      const verified = this.db.prepare('SELECT COUNT(*) as count FROM health_services WHERE verified = 1').get().count;

      return {
        total_services: totalServices,
        verified_services: verified,
        type_breakdown: typeBreakdown
      };

    } catch (error) {
      logger.error('Failed to get service stats', error);
      return {};
    }
  }
}

module.exports = new GeoService();
