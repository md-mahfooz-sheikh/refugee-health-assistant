import React, { useState, useEffect } from 'react';

const OfflineIndicator = ({ syncStatus, translate }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(null);

  useEffect(() => {
    // Update last sync time from localStorage
    const stored = localStorage.getItem('lastSyncTime');
    if (stored) {
      setLastSyncTime(new Date(stored));
    }
  }, [syncStatus]);

  const formatLastSync = (date) => {
    if (!date) return translate('offline.never_synced');
    
    const now = new Date();
    const diffMinutes = Math.floor((now - date) / (1000 * 60));
    
    if (diffMinutes < 1) return translate('offline.just_now');
    if (diffMinutes < 60) return translate('offline.minutes_ago', { minutes: diffMinutes });
    
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return translate('offline.hours_ago', { hours: diffHours });
    
    return translate('offline.days_ago', { days: Math.floor(diffHours / 24) });
  };

  const getSyncStatusIcon = (status) => {
    switch (status?.status) {
      case 'syncing':
        return '🔄';
      case 'success':
        return '✅';
      case 'error':
        return '❌';
      default:
        return '📵';
    }
  };

  const getSyncStatusText = (status) => {
    if (!status) return translate('offline.working');
    
    switch (status.status) {
      case 'syncing':
        return translate('offline.syncing');
      case 'success':
        return translate('offline.synced');
      case 'error':
        return translate('offline.sync_failed');
      default:
        return translate('offline.working');
    }
  };

  return (
    <div className="offline-indicator" role="status" aria-live="polite">
      <div className="offline-main">
        <span className="offline-icon" role="img" aria-hidden="true">
          {getSyncStatusIcon(syncStatus)}
        </span>
        <span className="offline-text">
          {getSyncStatusText(syncStatus)}
        </span>
        
        {syncStatus?.pendingCount > 0 && (
          <span className="pending-count">
            ({syncStatus.pendingCount} {translate('offline.pending')})
          </span>
        )}
        
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="offline-toggle"
          aria-expanded={showDetails}
          aria-label={translate('offline.show_details')}
        >
          {showDetails ? '▼' : 'ℹ️'}
        </button>
      </div>

      {showDetails && (
        <div className="offline-details">
          <div className="detail-item">
            <span className="detail-label">{translate('offline.last_sync')}:</span>
            <span className="detail-value">{formatLastSync(lastSyncTime)}</span>
          </div>
          
          {syncStatus?.pendingActions && syncStatus.pendingActions.length > 0 && (
            <div className="detail-item">
              <span className="detail-label">{translate('offline.pending_actions')}:</span>
              <ul className="pending-actions">
                {syncStatus.pendingActions.map((action, index) => (
                  <li key={index}>
                    {translate(`offline.action_${action.type}`)}: {action.timestamp}
                  </li>
                ))}
              </ul>
            </div>
          )}
          
          {syncStatus?.lastError && (
            <div className="detail-item error">
              <span className="detail-label">{translate('offline.last_error')}:</span>
              <span className="detail-value">{syncStatus.lastError}</span>
            </div>
          )}
          
          <div className="offline-tips">
            <h4>{translate('offline.tips_title')}</h4>
            <ul>
              <li>{translate('offline.tip_1')}</li>
              <li>{translate('offline.tip_2')}</li>
              <li>{translate('offline.tip_3')}</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default OfflineIndicator;
