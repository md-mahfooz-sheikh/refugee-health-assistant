class BackgroundSyncManager {
  constructor() {
    this.dbName = 'refugeeHealthSync';
    this.version = 1;
    this.db = null;
    this.syncInProgress = false;
    this.retryDelays = [1000, 5000, 15000, 30000]; // Progressive retry delays
  }

  async init() {
    try {
      this.db = await this.openDB();
      await this.registerServiceWorkerSync();
      this.setupEventListeners();
      
      // Process queue on initialization if online
      if (navigator.onLine) {
        this.processQueue();
      }
    } catch (error) {
      console.error('BackgroundSync initialization failed:', error);
    }
  }

  async openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Sync queue store
        if (!db.objectStoreNames.contains('syncQueue')) {
          const queueStore = db.createObjectStore('syncQueue', { 
            keyPath: 'id', 
            autoIncrement: true 
          });
          queueStore.createIndex('timestamp', 'timestamp');
          queueStore.createIndex('priority', 'priority');
          queueStore.createIndex('actionType', 'actionType');
        }
        
        // Offline cases store
        if (!db.objectStoreNames.contains('offlineCases')) {
          const casesStore = db.createObjectStore('offlineCases', { 
            keyPath: 'id', 
            autoIncrement: true 
          });
          casesStore.createIndex('timestamp', 'timestamp');
          casesStore.createIndex('synced', 'synced');
        }
      };
    });
  }

  async registerServiceWorkerSync() {
    if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
      try {
        const registration = await navigator.serviceWorker.ready;
        // Register background sync
        await registration.sync.register('background-sync');
      } catch (error) {
        console.warn('Background sync registration failed:', error);
      }
    }
  }

  setupEventListeners() {
    // Online event listener
    window.addEventListener('online', () => {
      setTimeout(() => this.processQueue(), 1000);
    });

    // Visibility change listener (when user returns to tab)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) {
        this.processQueue();
      }
    });

    // Custom sync event listener
    window.addEventListener('forceSync', () => {
      this.processQueue();
    });
  }

  async queueAction(actionType, data, priority = 'normal') {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const queueItem = {
      actionType,
      data,
      priority,
      timestamp: Date.now(),
      attempts: 0,
      maxAttempts: 3,
      lastError: null
    };

    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.add(queueItem);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async processQueue() {
    if (this.syncInProgress || !navigator.onLine || !this.db) {
      return;
    }

    this.syncInProgress = true;
    
    try {
      const queueItems = await this.getQueueItems();
      
      for (const item of queueItems) {
        try {
          await this.processQueueItem(item);
          await this.removeFromQueue(item.id);
        } catch (error) {
          console.error('Queue item processing failed:', error);
          await this.handleFailedItem(item, error);
        }
      }
    } catch (error) {
      console.error('Queue processing failed:', error);
    } finally {
      this.syncInProgress = false;
    }
  }

  async getQueueItems() {
    const transaction = this.db.transaction(['syncQueue'], 'readonly');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        // Sort by priority and timestamp
        const items = request.result.sort((a, b) => {
          // High priority first
          if (a.priority === 'high' && b.priority !== 'high') return -1;
          if (b.priority === 'high' && a.priority !== 'high') return 1;
          
          // Then by timestamp (oldest first)
          return a.timestamp - b.timestamp;
        });
        resolve(items);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async processQueueItem(item) {
    const { actionType, data } = item;
    
    switch (actionType) {
      case 'triage':
        return await this.syncTriage(data);
      
      case 'image_upload':
        return await this.syncImageUpload(data);
      
      case 'case_update':
        return await this.syncCaseUpdate(data);
      
      case 'sms_send':
        return await this.syncSMSSend(data);
      
      default:
        throw new Error(`Unknown action type: ${actionType}`);
    }
  }

  async syncTriage(data) {
    const response = await fetch('/api/triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`Triage sync failed: ${response.statusText}`);
    }

    return response.json();
  }

  async syncImageUpload(data) {
    const formData = new FormData();
    formData.append('image', data.file);
    formData.append('metadata', JSON.stringify(data.metadata));

    const response = await fetch('/api/upload/image', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Image upload sync failed: ${response.statusText}`);
    }

    return response.json();
  }

  async syncCaseUpdate(data) {
    const response = await fetch(`/api/cases/${data.caseId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data.updates)
    });

    if (!response.ok) {
      throw new Error(`Case update sync failed: ${response.statusText}`);
    }

    return response.json();
  }

  async syncSMSSend(data) {
    const response = await fetch('/api/sms/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`SMS send sync failed: ${response.statusText}`);
    }

    return response.json();
  }

  async handleFailedItem(item, error) {
    item.attempts++;
    item.lastError = error.message;
    
    if (item.attempts >= item.maxAttempts) {
      // Remove permanently failed items
      await this.removeFromQueue(item.id);
      console.warn(`Permanently failed queue item:`, item);
      return;
    }

    // Update item with new attempt count and retry later
    const delay = this.retryDelays[item.attempts - 1] || 30000;
    
    setTimeout(() => {
      this.updateQueueItem(item);
    }, delay);
  }

  async updateQueueItem(item) {
    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.put(item);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async removeFromQueue(itemId) {
    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.delete(itemId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getQueueStatus() {
    const items = await this.getQueueItems();
    const highPriorityItems = items.filter(item => item.priority === 'high');
    
    return {
      pending: items.length,
      highPriority: highPriorityItems.length,
      oldestItem: items.length > 0 ? items[0].timestamp : null,
      pendingActions: items.map(item => ({
        type: item.actionType,
        timestamp: new Date(item.timestamp).toLocaleString(),
        attempts: item.attempts,
        lastError: item.lastError
      }))
    };
  }

  async clearQueue() {
    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Emergency sync for critical actions
  async queueEmergencyAction(actionType, data) {
    await this.queueAction(actionType, data, 'high');
    
    // Try to process immediately if online
    if (navigator.onLine) {
      setTimeout(() => this.processQueue(), 100);
    }
  }
}

export default BackgroundSyncManager;
