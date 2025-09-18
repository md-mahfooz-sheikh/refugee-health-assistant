import { useState, useEffect } from 'react';

export const useNetworkStatus = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Trigger sync when coming back online
      window.dispatchEvent(new CustomEvent('networkStatusChange', { 
        detail: { isOnline: true } 
      }));
    };

    const handleOffline = () => {
      setIsOnline(false);
      window.dispatchEvent(new CustomEvent('networkStatusChange', { 
        detail: { isOnline: false } 
      }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Also listen for connection type changes (mobile data, wifi, etc.)
    if ('connection' in navigator) {
      const connection = navigator.connection;
      
      const handleConnectionChange = () => {
        // Update online status based on connection quality
        const effectiveType = connection.effectiveType;
        const isSlowConnection = effectiveType === 'slow-2g' || effectiveType === '2g';
        
        window.dispatchEvent(new CustomEvent('connectionQualityChange', {
          detail: { 
            effectiveType,
            isSlowConnection,
            downlink: connection.downlink
          }
        }));
      };

      connection.addEventListener('change', handleConnectionChange);
      
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        connection.removeEventListener('change', handleConnectionChange);
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
};
