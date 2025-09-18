const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const UploadController = require('../controllers/uploadController');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiting');
const { validateFileUpload } = require('../middleware/security');
const { validateFileUpload as validateUploadInput, handleValidationErrors } = require('../middleware/validation');
const { applySecurity } = require('../middleware/security');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueName = crypto.randomUUID() + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 3 // Max 3 files per request
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
    }
  }
});

// Apply security middleware
router.use(applySecurity);
router.use(uploadLimiter);

// Upload single image
router.post('/image',
  optionalAuth, // Allow uploads without authentication for triage
  upload.single('image'),
  validateFileUpload,
  validateUploadInput(),
  handleValidationErrors,
  asyncHandler(UploadController.uploadImage)
);

// Upload multiple images
router.post('/images',
  optionalAuth,
  upload.array('images', 3),
  validateFileUpload,
  validateUploadInput(),
  handleValidationErrors,
  asyncHandler(UploadController.uploadImages)
);

// Get uploaded file
router.get('/files/:filename',
  authenticateToken,
  asyncHandler(UploadController.getFile)
);

// Delete uploaded file
router.delete('/files/:filename',
  authenticateToken,
  asyncHandler(UploadController.deleteFile)
);

// Get upload statistics
router.get('/stats',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const fs = require('fs').promises;
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      
      const files = await fs.readdir(uploadPath);
      const stats = await Promise.all(
        files.map(async (file) => {
          const filePath = path.join(uploadPath, file);
          const stat = await fs.stat(filePath);
          return {
            name: file,
            size: stat.size,
            created: stat.birthtime,
            modified: stat.mtime
          };
        })
      );
      
      const totalSize = stats.reduce((sum, file) => sum + file.size, 0);
      
      res.json({
        total_files: files.length,
        total_size_bytes: totalSize,
        total_size_mb: Math.round(totalSize / (1024 * 1024) * 100) / 100,
        files: stats.sort((a, b) => b.created - a.created).slice(0, 20) // Last 20 files
      });
      
    } catch (error) {
      res.status(500).json({ error: 'Failed to get upload statistics' });
    }
  }
);

// Cleanup old files
router.post('/cleanup',
  authenticateToken,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const fs = require('fs').promises;
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      const { days = 30 } = req.body;
      
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      
      const files = await fs.readdir(uploadPath);
      let deletedCount = 0;
      let deletedSize = 0;
      
      for (const file of files) {
        const filePath = path.join(uploadPath, file);
        const stat = await fs.stat(filePath);
        
        if (stat.birthtime < cutoffDate) {
          await fs.unlink(filePath);
          deletedCount++;
          deletedSize += stat.size;
        }
      }
      
      res.json({
        message: `Cleanup completed`,
        deleted_files: deletedCount,
        deleted_size_mb: Math.round(deletedSize / (1024 * 1024) * 100) / 100,
        cutoff_date: cutoffDate.toISOString()
      });
      
    } catch (error) {
      res.status(500).json({ error: 'Cleanup failed' });
    }
  }
);

module.exports = router;
