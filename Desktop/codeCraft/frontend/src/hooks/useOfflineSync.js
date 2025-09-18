import { useState, useEffect, useCallback } from 'react';
import BackgroundSyncManager from '../services/backgroundSync';

export const useOfflineSync = () => {
  const [syncManager] = useState(() => new BackgroundSyncManager());
  const [syncStatus, setSyncStatus] = useState({
    status: 'idle', // idle, syncing, success, error
    pendingCount: 0,
    lastSyncTime: null,
    lastError: null
  });

  useEffect(() => {
    const initSync = async () => {
      try {
        await syncManager.init();
        updateSyncStatus();
      } catch (error) {
        console.error('Failed to initialize sync manager:', error);
      }
    };

    initSync();
  }, [syncManager]);

  const updateSyncStatus = useCallback(async () => {
    try {
      const status = await syncManager.getQueueStatus();
      const lastSyncTime = localStorage.getItem('lastSyncTime');
      
      setSyncStatus(prev => ({
        ...prev,
        pendingCount: status.pending,
        lastSyncTime: lastSyncTime ? new Date(lastSyncTime) : null
      }));
    } catch (error) {
      console.error('Failed to update sync status:', error);
    }
  }, [syncManager]);

  const queueAction = useCallback(async (actionType, data, priority = 'normal') => {
    try {
      await syncManager.queueAction(actionType, data, priority);
      updateSyncStatus();
    } catch (error) {
      console.error('Failed to queue action:', error);
      throw error;
    }
  }, [syncManager, updateSyncStatus]);

  const forcSync = useCallback(async () => {
    try {
      setSyncStatus(prev => ({ ...prev, status: 'syncing' }));
      await syncManager.processQueue();
      
      setSyncStatus(prev => ({ 
        ...prev, 
        status: 'success',
        lastError: null
      }));
      
      localStorage.setItem('lastSyncTime', new Date().toISOString());
      updateSyncStatus();
      
    } catch (error) {
      setSyncStatus(prev => ({ 
        ...prev, 
        status: 'error',
        lastError: error.message
      }));
      throw error;
    }
  }, [syncManager, updateSyncStatus]);

  // Listen for network changes
  useEffect(() => {
    const handleNetworkChange = (event) => {
      if (event.detail.isOnline) {
        forcSync().catch(console.error);
      }
    };

    window.addEventListener('networkStatusChange', handleNetworkChange);
    return () => {
      window.removeEventListener('networkStatusChange', handleNetworkChange);
    };
  }, [forcSync]);

  // Periodic sync status updates
  useEffect(() => {
    const interval = setInterval(updateSyncStatus, 30000); // Every 30 seconds
    return () => clearInterval(interval);
  }, [updateSyncStatus]);

  return {
    syncStatus,
    queueAction,
    forcSync,
    updateSyncStatus
  };
};
