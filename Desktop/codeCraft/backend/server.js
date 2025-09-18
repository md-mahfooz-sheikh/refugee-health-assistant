require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');

// Import utilities and middleware
const logger = require('./utils/logger');
const databaseManager = require('./utils/database');
const { applySecurity, corsOptions } = require('./middleware/security');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { healthCheckLimiter } = require('./middleware/rateLimiting');

// Import routes
const apiRoutes = require('./routes/api');

class Server {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3001;
    this.isShuttingDown = false;
  }

  async initialize() {
    try {
      // Initialize database
      await databaseManager.initialize();
      logger.info('Database initialized');

      // Setup middleware
      this.setupMiddleware();

      // Setup routes
      this.setupRoutes();

      // Setup error handling
      this.setupErrorHandling();

      // Setup graceful shutdown
      this.setupGracefulShutdown();

      logger.info('Server initialized successfully');
      
    } catch (error) {
      logger.error('Server initialization failed', error);
      throw error;
    }
  }

  setupMiddleware() {
    // Basic security headers
    this.app.use(helmet({
      contentSecurityPolicy: false // Allow for flexibility during development
    }));

    // CORS
    this.app.use(cors(corsOptions));

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Static files for uploads
    this.app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

    // Request logging
    this.app.use(logger.requestMiddleware);

    // Security middleware
    this.app.use(applySecurity);

    // Health check (before rate limiting)
    this.app.use('/health', healthCheckLimiter);
  }

  setupRoutes() {
    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        message: 'Refugee Health Assistant API',
        version: '1.0.0',
        status: 'healthy',
        documentation: '/api/info',
        health_check: '/health'
      });
    });

    // API routes
    this.app.use('/api', apiRoutes);

    // Serve frontend in production
    if (process.env.NODE_ENV === 'production') {
      const frontendPath = path.join(__dirname, '../frontend/build');
      this.app.use(express.static(frontendPath));
      
      this.app.get('*', (req, res) => {
        res.sendFile(path.join(frontendPath, 'index.html'));
      });
    }
  }

  setupErrorHandling() {
    // 404 handler
    this.app.use(notFoundHandler);

    // Global error handler
    this.app.use(errorHandler);

    // Uncaught exception handler
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', error);
      this.gracefulShutdown('uncaught exception');
    });

    // Unhandled promise rejection
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection', { reason, promise });
      this.gracefulShutdown('unhandled rejection');
    });
  }

  setupGracefulShutdown() {
    // Graceful shutdown on signals
    process.on('SIGTERM', () => this.gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => this.gracefulShutdown('SIGINT'));

    // Keep track of connections for graceful shutdown
    this.connections = new Set();
    
    this.server = null;
  }

  async start() {
    try {
      await this.initialize();

      this.server = this.app.listen(this.port, () => {
        logger.info(`Server running on port ${this.port}`, {
          environment: process.env.NODE_ENV,
          port: this.port
        });
      });

      // Track connections
      this.server.on('connection', (connection) => {
        this.connections.add(connection);
        connection.on('close', () => {
          this.connections.delete(connection);
        });
      });

      // Setup periodic tasks
      this.setupPeriodicTasks();

      return this.server;

    } catch (error) {
      logger.error('Server startup failed', error);
      process.exit(1);
    }
  }

  setupPeriodicTasks() {
    // Database optimization (daily)
    if (process.env.NODE_ENV === 'production') {
      setInterval(async () => {
        try {
          await databaseManager.optimize();
          logger.info('Periodic database optimization completed');
        } catch (error) {
          logger.error('Periodic database optimization failed', error);
        }
      }, 24 * 60 * 60 * 1000); // 24 hours
    }

    // Log cleanup (weekly)
    setInterval(() => {
      this.cleanupLogs();
    }, 7 * 24 * 60 * 60 * 1000); // 7 days

    // Health check logging (every 5 minutes)
    setInterval(async () => {
      try {
        const health = await databaseManager.healthCheck();
        logger.healthCheck('database', health.status, health);
      } catch (error) {
        logger.healthCheck('database', 'unhealthy', { error: error.message });
      }
    }, 5 * 60 * 1000); // 5 minutes
  }

  async gracefulShutdown(signal) {
    if (this.isShuttingDown) {
      return;
    }

    this.isShuttingDown = true;
    logger.info(`Received ${signal}, starting graceful shutdown`);

    // Stop accepting new requests
    if (this.server) {
      this.server.close(() => {
        logger.info('HTTP server closed');
      });

      // Close existing connections
      for (const connection of this.connections) {
        connection.end();
      }

      // Force close after timeout
      setTimeout(() => {
        for (const connection of this.connections) {
          connection.destroy();
        }
      }, 10000);
    }

    // Close database connection
    try {
      databaseManager.close();
      logger.info('Database connection closed');
    } catch (error) {
      logger.error('Error closing database connection', error);
    }

    // Exit process
    setTimeout(() => {
      logger.info('Graceful shutdown completed');
      process.exit(0);
    }, 15000);
  }

  cleanupLogs() {
    try {
      const fs = require('fs');
      const path = require('path');
      const logDir = './logs';

      if (!fs.existsSync(logDir)) {
        return;
      }

      const files = fs.readdirSync(logDir);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 30); // 30 days

      for (const file of files) {
        const filePath = path.join(logDir, file);
        const stats = fs.statSync(filePath);

        if (stats.birthtime < cutoffDate) {
          fs.unlinkSync(filePath);
          logger.info(`Cleaned up old log file: ${file}`);
        }
      }
    } catch (error) {
      logger.error('Log cleanup failed', error);
    }
  }
}

// Start server if this file is run directly
if (require.main === module) {
  const server = new Server();
  server.start();
}

module.exports = Server;
