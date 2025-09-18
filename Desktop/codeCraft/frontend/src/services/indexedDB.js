class IndexedDBService {
  constructor() {
    this.dbName = 'refugeeHealthDB';
    this.version = 2;
    this.db = null;
  }

  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Cases store
        if (!db.objectStoreNames.contains('cases')) {
          const casesStore = db.createObjectStore('cases', { 
            keyPath: 'id', 
            autoIncrement: true 
          });
          casesStore.createIndex('timestamp', 'timestamp');
          casesStore.createIndex('severity', 'severity');
          casesStore.createIndex('synced', 'synced');
        }
        
        // User preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'key' });
        }
        
        // Cached services store
        if (!db.objectStoreNames.contains('services')) {
          const servicesStore = db.createObjectStore('services', { 
            keyPath: 'id' 
          });
          servicesStore.createIndex('type', 'type');
          servicesStore.createIndex('lastUpdated', 'lastUpdated');
        }
        
        // Images store
        if (!db.objectStoreNames.contains('images')) {
          const imagesStore = db.createObjectStore('images', { 
            keyPath: 'id', 
            autoIncrement: true 
          });
          imagesStore.createIndex('caseId', 'caseId');
          imagesStore.createIndex('uploadStatus', 'uploadStatus');
        }
      };
    });
  }

  // Generic CRUD operations
  async add(storeName, data) {
    const transaction = this.db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.add(data);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async get(storeName, key) {
    const transaction = this.db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getAll(storeName, indexName = null, query = null) {
    const transaction = this.db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    const source = indexName ? store.index(indexName) : store;
    
    return new Promise((resolve, reject) => {
      const request = query ? source.getAll(query) : source.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async update(storeName, data) {
    const transaction = this.db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.put(data);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async delete(storeName, key) {
    const transaction = this.db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Case-specific methods
  async saveCase(caseData) {
    const caseWithMeta = {
      ...caseData,
      timestamp: Date.now(),
      synced: false,
      localId: `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    
    return this.add('cases', caseWithMeta);
  }

  async getCases(options = {}) {
    const { synced, severity, limit } = options;
    let cases = await this.getAll('cases');
    
    // Apply filters
    if (synced !== undefined) {
      cases = cases.filter(c => c.synced === synced);
    }
    
    if (severity) {
      cases = cases.filter(c => c.severity === severity);
    }
    
    // Sort by timestamp (newest first)
    cases.sort((a, b) => b.timestamp - a.timestamp);
    
    // Apply limit
    if (limit) {
      cases = cases.slice(0, limit);
    }
    
    return cases;
  }

  async markCaseSynced(localId, serverId) {
    const cases = await this.getAll('cases');
    const caseToUpdate = cases.find(c => c.localId === localId);
    
    if (caseToUpdate) {
      caseToUpdate.synced = true;
      caseToUpdate.serverId = serverId;
      caseToUpdate.syncedAt = Date.now();
      
      return this.update('cases', caseToUpdate);
    }
  }

  // Preferences methods
  async setPreference(key, value) {
    return this.update('preferences', { key, value, updatedAt: Date.now() });
  }

  async getPreference(key, defaultValue = null) {
    try {
      const result = await this.get('preferences', key);
      return result ? result.value : defaultValue;
    } catch (error) {
      return defaultValue;
    }
  }

  // Services caching methods
  async cacheServices(services, location = null) {
    const cacheData = {
      id: 'services_cache',
      services,
      location,
      lastUpdated: Date.now(),
      expiresAt: Date.now() + (30 * 60 * 1000) // 30 minutes
    };
    
    return this.update('services', cacheData);
  }

  async getCachedServices() {
    try {
      const cached = await this.get('services', 'services_cache');
      
      if (cached && cached.expiresAt > Date.now()) {
        return cached;
      }
      
      return null;
    } catch (error) {
      return null;
    }
  }

  // Image storage methods
  async saveImage(imageData) {
    const imageRecord = {
      ...imageData,
      timestamp: Date.now(),
      uploadStatus: 'pending'
    };
    
    return this.add('images', imageRecord);
  }

  async getPendingImages() {
    return this.getAll('images', 'uploadStatus', 'pending');
  }

  async markImageUploaded(imageId, serverUrl) {
    const image = await this.get('images', imageId);
    if (image) {
      image.uploadStatus = 'uploaded';
      image.serverUrl = serverUrl;
      image.uploadedAt = Date.now();
      
      return this.update('images', image);
    }
  }

  // Cleanup methods
  async clearExpiredData() {
    try {
      const now = Date.now();
      const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
      
      // Clear old synced cases
      const cases = await this.getAll('cases');
      const oldSyncedCases = cases.filter(c => 
        c.synced && c.syncedAt < thirtyDaysAgo
      );
      
      for (const case_ of oldSyncedCases) {
        await this.delete('cases', case_.id);
      }
      
      // Clear expired service cache
      const servicesCache = await this.get('services', 'services_cache');
      if (servicesCache && servicesCache.expiresAt < now) {
        await this.delete('services', 'services_cache');
      }
      
      // Clear uploaded images older than 7 days
      const weekAgo = now - (7 * 24 * 60 * 60 * 1000);
      const images = await this.getAll('images');
      const oldImages = images.filter(img => 
        img.uploadStatus === 'uploaded' && img.uploadedAt < weekAgo
      );
      
      for (const image of oldImages) {
        await this.delete('images', image.id);
      }
      
    } catch (error) {
      console.error('Data cleanup failed:', error);
    }
  }

  // Database statistics
  async getStats() {
    try {
      const cases = await this.getAll('cases');
      const images = await this.getAll('images');
      
      return {
        totalCases: cases.length,
        unsyncedCases: cases.filter(c => !c.synced).length,
        totalImages: images.length,
        pendingImages: images.filter(img => img.uploadStatus === 'pending').length,
        dbSize: await this.estimateDBSize()
      };
    } catch (error) {
      console.error('Failed to get DB stats:', error);
      return null;
    }
  }

  async estimateDBSize() {
    try {
      if ('estimate' in navigator.storage) {
        const estimate = await navigator.storage.estimate();
        return {
          used: estimate.usage,
          available: estimate.quota,
          percentage: (estimate.usage / estimate.quota * 100).toFixed(1)
        };
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  // Backup and restore
  async exportData() {
    try {
      const cases = await this.getAll('cases');
      const preferences = await this.getAll('preferences');
      
      return {
        cases: cases.filter(c => !c.synced), // Only export unsynced cases
        preferences,
        exportDate: new Date().toISOString(),
        version: this.version
      };
    } catch (error) {
      throw new Error('Export failed: ' + error.message);
    }
  }

  async importData(data) {
    try {
      if (data.cases) {
        for (const case_ of data.cases) {
          await this.saveCase(case_);
        }
      }
      
      if (data.preferences) {
        for (const pref of data.preferences) {
          await this.setPreference(pref.key, pref.value);
        }
      }
      
      return true;
    } catch (error) {
      throw new Error('Import failed: ' + error.message);
    }
  }
}

export default IndexedDBService;
