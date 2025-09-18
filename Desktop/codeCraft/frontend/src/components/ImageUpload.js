import React, { useState } from 'react';

const ImageUpload = ({ onUpload, images, isOffline, translate }) => {
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_IMAGES = 3;

  const handleFileSelect = (files) => {
    if (images.length >= MAX_IMAGES) {
      alert(translate('upload.max_images', { max: MAX_IMAGES }));
      return;
    }

    Array.from(files).forEach(processFile);
  };

  const processFile = async (file) => {
    // Validate file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      alert(translate('upload.invalid_type'));
      return;
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      alert(translate('upload.file_too_large'));
      return;
    }

    setUploading(true);

    try {
      // Create compressed version
      const compressedFile = await compressImage(file);
      
      // Generate thumbnail for preview
      const thumbnail = await generateThumbnail(compressedFile);
      
      const imageData = {
        id: Date.now() + Math.random(),
        file: compressedFile,
        thumbnail,
        name: file.name,
        size: compressedFile.size,
        uploadedAt: new Date().toISOString(),
        offline: isOffline
      };

      onUpload(imageData);
    } catch (error) {
      console.error('Image processing failed:', error);
      alert(translate('upload.processing_failed'));
    } finally {
      setUploading(false);
    }
  };

  const compressImage = (file) => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        // Calculate new dimensions (max 800px width/height)
        const maxDimension = 800;
        let { width, height } = img;
        
        if (width > height) {
          if (width > maxDimension) {
            height = (height * maxDimension) / width;
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = (width * maxDimension) / height;
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;

        // Draw and compress
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob(resolve, 'image/jpeg', 0.8); // 80% quality
      };

      img.src = URL.createObjectURL(file);
    });
  };

  const generateThumbnail = (file) => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        canvas.width = 150;
        canvas.height = 150;

        // Calculate crop dimensions for square thumbnail
        const size = Math.min(img.width, img.height);
        const startX = (img.width - size) / 2;
        const startY = (img.height - size) / 2;

        ctx.drawImage(img, startX, startY, size, size, 0, 0, 150, 150);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };

      img.src = URL.createObjectURL(file);
    });
  };

  const removeImage = (imageId) => {
    const updatedImages = images.filter(img => img.id !== imageId);
    onUpload(updatedImages);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFileSelect(e.dataTransfer.files);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="image-upload-section">
      <h3 className="section-title">{translate('upload.title')}</h3>
      
      {images.length < MAX_IMAGES && (
        <div
          className={`upload-dropzone ${dragOver ? 'drag-over' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            type="file"
            id="image-input"
            multiple
            accept="image/*"
            onChange={(e) => handleFileSelect(e.target.files)}
            className="file-input"
            disabled={uploading || images.length >= MAX_IMAGES}
          />
          
          <label htmlFor="image-input" className="upload-label">
            {uploading ? (
              <>
                <div className="upload-spinner"></div>
                {translate('upload.processing')}
              </>
            ) : (
              <>
                <span className="upload-icon" role="img" aria-hidden="true">📷</span>
                <span className="upload-text">
                  {translate('upload.drop_or_click')}
                </span>
                <small className="upload-hint">
                  {translate('upload.file_requirements')}
                </small>
              </>
            )}
          </label>
        </div>
      )}

      {/* Image previews */}
      {images.length > 0 && (
        <div className="image-previews">
          <h4>{translate('upload.uploaded_images')} ({images.length}/{MAX_IMAGES})</h4>
          <div className="preview-grid">
            {images.map((image) => (
              <div key={image.id} className="image-preview">
                <img
                  src={image.thumbnail}
                  alt={translate('upload.preview_alt', { name: image.name })}
                  className="preview-thumbnail"
                />
                <div className="preview-info">
                  <span className="preview-name">{image.name}</span>
                  <span className="preview-size">{formatFileSize(image.size)}</span>
                  {image.offline && (
                    <span className="offline-badge">📵 {translate('offline.indicator')}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  className="remove-image"
                  aria-label={translate('upload.remove', { name: image.name })}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {isOffline && (
        <div className="upload-offline-notice">
          <small>{translate('upload.offline_notice')}</small>
        </div>
      )}
    </div>
  );
};

export default ImageUpload;
