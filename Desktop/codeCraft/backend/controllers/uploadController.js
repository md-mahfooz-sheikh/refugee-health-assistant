const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

class UploadController {
  // Upload single image
  static async uploadImage(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const file = req.file;
      const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};

      // Generate thumbnail if needed
      const thumbnailPath = await UploadController.generateThumbnail(file.path);

      const response = {
        id: path.parse(file.filename).name,
        filename: file.filename,
        originalName: file.originalname,
        size: file.size,
        mimetype: file.mimetype,
        uploadedAt: new Date().toISOString(),
        metadata: metadata,
        ...(thumbnailPath && { thumbnail: path.basename(thumbnailPath) })
      };

      logger.info('File uploaded', {
        filename: file.filename,
        size: file.size,
        userId: req.user?.id,
        caseId: metadata.case_id
      });

      res.status(201).json(response);

    } catch (error) {
      logger.error('File upload failed', error);
      res.status(500).json({ error: 'Upload failed' });
    }
  }

  // Upload multiple images
  static async uploadImages(req, res) {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
      }

      const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};
      const responses = [];

      for (const file of req.files) {
        try {
          const thumbnailPath = await UploadController.generateThumbnail(file.path);

          responses.push({
            id: path.parse(file.filename).name,
            filename: file.filename,
            originalName: file.originalname,
            size: file.size,
            mimetype: file.mimetype,
            uploadedAt: new Date().toISOString(),
            metadata: metadata,
            ...(thumbnailPath && { thumbnail: path.basename(thumbnailPath) })
          });

        } catch (error) {
          logger.warn('Failed to process individual file', {
            filename: file.filename,
            error: error.message
          });
          
          responses.push({
            filename: file.filename,
            error: 'Processing failed',
            status: 'failed'
          });
        }
      }

      logger.info('Multiple files uploaded', {
        count: req.files.length,
        successful: responses.filter(r => !r.error).length,
        userId: req.user?.id
      });

      res.status(201).json({
        total: req.files.length,
        successful: responses.filter(r => !r.error).length,
        failed: responses.filter(r => r.error).length,
        files: responses
      });

    } catch (error) {
      logger.error('Multiple file upload failed', error);
      res.status(500).json({ error: 'Upload failed' });
    }
  }

  // Get uploaded file
  static async getFile(req, res) {
    try {
      const { filename } = req.params;
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      const filePath = path.join(uploadPath, filename);

      // Security check - ensure filename doesn't contain path traversal
      if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return res.status(400).json({ error: 'Invalid filename' });
      }

      // Check if file exists
      try {
        await fs.access(filePath);
      } catch (error) {
        return res.status(404).json({ error: 'File not found' });
      }

      // Get file stats
      const stats = await fs.stat(filePath);
      
      // Set appropriate headers
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Content-Type', UploadController.getMimeType(filename));
      res.setHeader('Cache-Control', 'public, max-age=86400'); // 24 hours cache
      
      // Stream file
      const stream = require('fs').createReadStream(filePath);
      stream.pipe(res);

    } catch (error) {
      logger.error('File retrieval failed', error);
      res.status(500).json({ error: 'File retrieval failed' });
    }
  }

  // Delete uploaded file
  static async deleteFile(req, res) {
    try {
      const { filename } = req.params;
      const uploadPath = process.env.UPLOAD_PATH || './uploads';
      const filePath = path.join(uploadPath, filename);

      // Security check
      if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return res.status(400).json({ error: 'Invalid filename' });
      }

      // Check if file exists
      try {
        await fs.access(filePath);
      } catch (error) {
        return res.status(404).json({ error: 'File not found' });
      }

      // Delete file
      await fs.unlink(filePath);

      // Delete thumbnail if exists
      const thumbnailPath = filePath.replace(/(\.[^.]+)$/, '_thumb$1');
      try {
        await fs.unlink(thumbnailPath);
      } catch (error) {
        // Thumbnail might not exist, ignore error
      }

      logger.info('File deleted', {
        filename: filename,
        userId: req.user?.id
      });

      res.json({ message: 'File deleted successfully' });

    } catch (error) {
      logger.error('File deletion failed', error);
      res.status(500).json({ error: 'File deletion failed' });
    }
  }

  // Generate thumbnail for image
  static async generateThumbnail(imagePath) {
    try {
      // For production, you might want to use sharp or similar library
      // For now, we'll skip thumbnail generation to avoid additional dependencies
      return null;
      
      // Example with sharp (uncomment if you install sharp):
      /*
      const sharp = require('sharp');
      const thumbnailPath = imagePath.replace(/(\.[^.]+)$/, '_thumb$1');
      
      await sharp(imagePath)
        .resize(150, 150)
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);
        
      return thumbnailPath;
      */
    } catch (error) {
      logger.warn('Thumbnail generation failed', { imagePath, error: error.message });
      return null;
    }
  }

  // Get MIME type from filename
  static getMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif'
    };
    
    return mimeTypes[ext] || 'application/octet-stream';
  }
}

module.exports = UploadController;
