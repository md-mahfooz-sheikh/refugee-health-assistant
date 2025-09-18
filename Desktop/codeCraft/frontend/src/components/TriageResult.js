import React, { useState, useEffect } from 'react';

const TriageResult = ({ result, language, translate }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [speakingResult, setSpeakingResult] = useState(false);

  const { triage, offline, case_id } = result;

  useEffect(() => {
    // Announce result for screen readers
    if (triage) {
      const announcement = `${translate('triage.result_ready')} ${translate(`triage.${triage.severity}`)}`;
      // Create a live region for screen reader announcement
      const liveRegion = document.createElement('div');
      liveRegion.setAttribute('aria-live', 'polite');
      liveRegion.setAttribute('aria-atomic', 'true');
      liveRegion.className = 'sr-only';
      liveRegion.textContent = announcement;
      document.body.appendChild(liveRegion);
      
      setTimeout(() => {
        document.body.removeChild(liveRegion);
      }, 1000);
    }
  }, [triage, translate]);

  const getSeverityColor = (severity) => {
    const colors = {
      emergency: '#ff4444',
      high: '#ff8800',
      medium: '#ffaa00',
      low: '#44aa44'
    };
    return colors[severity] || '#666666';
  };

  const getSeverityIcon = (severity) => {
    const icons = {
      emergency: '🚨',
      high: '⚠️',
      medium: '⚡',
      low: '💡'
    };
    return icons[severity] || '📋';
  };

  const handleSpeakResult = async () => {
    if (!('speechSynthesis' in window)) {
      alert(translate('errors.speech_not_supported'));
      return;
    }

    setSpeakingResult(true);
    
    const textToSpeak = `
      ${translate('triage.severity')}: ${translate(`triage.${triage.severity}`)}.
      ${translate('triage.recommendation')}: ${triage.recommended_action}.
      ${triage.disclaimer}
    `;

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = language === 'ar' ? 'ar-SA' : 'en-US';
    utterance.rate = 0.8;
    
    utterance.onend = () => setSpeakingResult(false);
    utterance.onerror = () => setSpeakingResult(false);
    
    speechSynthesis.speak(utterance);
  };

  const formatConfidence = (confidence) => {
    if (typeof confidence !== 'number') return '';
    return `${Math.round(confidence * 100)}%`;
  };

  if (!triage) {
    return (
      <div className="triage-result error">
        <p>{translate('errors.no_result')}</p>
      </div>
    );
  }

  return (
    <div className="triage-result" role="main" aria-labelledby="triage-title">
      {/* Offline indicator */}
      {offline && (
        <div className="offline-notice" role="status">
          📵 {translate('offline.processed')}
        </div>
      )}

      {/* Case ID (for reference) */}
      {case_id && (
        <div className="case-reference">
          <small>{translate('triage.case_id')}: #{case_id}</small>
        </div>
      )}

      {/* Main result */}
      <div className="result-header">
        <h2 id="triage-title" className="result-title">
          {translate('triage.result_title')}
        </h2>
        
        <button
          onClick={handleSpeakResult}
          className="btn btn-outline btn-sm speak-button"
          disabled={speakingResult}
          aria-label={translate('accessibility.read_aloud')}
        >
          {speakingResult ? '🔊' : '🎵'}
        </button>
      </div>

      {/* Severity indicator */}
      <div className="severity-section">
        <div className="severity-indicator">
          <span
            className="severity-badge"
            style={{ backgroundColor: getSeverityColor(triage.severity) }}
            role="img"
            aria-label={translate(`triage.${triage.severity}`)}
          >
            <span className="severity-icon" aria-hidden="true">
              {getSeverityIcon(triage.severity)}
            </span>
            <span className="severity-text">
              {translate(`triage.${triage.severity}`)}
            </span>
          </span>
        </div>
        
        {triage.confidence && (
          <div className="confidence-indicator">
            <small>
              {translate('triage.confidence')}: {formatConfidence(triage.confidence)}
            </small>
          </div>
        )}
      </div>

      {/* Recommendation */}
      <div className="recommendation-section">
        <h3>{translate('triage.recommendation')}</h3>
        <div className="recommendation-content">
          <p>{triage.recommended_action}</p>
        </div>
        
        {triage.follow_up_in_days !== undefined && (
          <div className="follow-up-info">
            <small>
              {translate('triage.follow_up')}: 
              {triage.follow_up_in_days === 0 
                ? translate('triage.immediately')
                : translate('triage.in_days', { days: triage.follow_up_in_days })
              }
            </small>
          </div>
        )}
      </div>

      {/* Red flags (if any) */}
      {triage.red_flags && triage.red_flags.length > 0 && (
        <div className="red-flags-section" role="alert">
          <h4 className="red-flags-title">
            ⚠️ {translate('triage.red_flags')}
          </h4>
          <ul className="red-flags-list">
            {triage.red_flags.map((flag, index) => (
              <li key={index}>{flag}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Additional details toggle */}
      <div className="details-section">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="btn btn-link details-toggle"
          aria-expanded={showDetails}
          aria-controls="additional-details"
        >
          {showDetails ? '▼' : '▶'} {translate('triage.show_details')}
        </button>
        
        {showDetails && (
          <div id="additional-details" className="additional-details">
            {triage.summary && (
              <div className="detail-item">
                <h5>{translate('triage.summary')}</h5>
                <p>{triage.summary}</p>
              </div>
            )}
            
            {triage.method && (
              <div className="detail-item">
                <h5>{translate('triage.analysis_method')}</h5>
                <p>{translate(`triage.method_${triage.method}`)}</p>
              </div>
            )}
            
            <div className="detail-item">
              <h5>{translate('triage.processed_at')}</h5>
              <p>{new Date().toLocaleString(language === 'ar' ? 'ar-SA' : 'en-US')}</p>
            </div>
          </div>
        )}
      </div>

      {/* Medical disclaimer */}
      <div className="disclaimer-section">
        <div className="disclaimer">
          <p>
            <strong>{translate('common.important')}:</strong> {triage.disclaimer}
          </p>
        </div>
      </div>

      {/* Action buttons */}
      <div className="result-actions">
        <button 
          onClick={() => window.print()} 
          className="btn btn-outline"
        >
          🖨️ {translate('common.print')}
        </button>
        
        <button 
          onClick={() => {
            const text = `${translate('triage.severity')}: ${translate(`triage.${triage.severity}`)}\n${translate('triage.recommendation')}: ${triage.recommended_action}\n\n${triage.disclaimer}`;
            navigator.share ? 
              navigator.share({ title: translate('app.title'), text }) :
              navigator.clipboard.writeText(text);
          }}
          className="btn btn-outline"
        >
          📤 {translate('common.share')}
        </button>
      </div>
    </div>
  );
};

export default TriageResult;
