import React, { useState, useEffect } from 'react';

const VoiceInput = ({ onResult, language, isOffline, translate }) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isSupported, setIsSupported] = useState(false);
  const [recognition, setRecognition] = useState(null);

  useEffect(() => {
    // Check if speech recognition is supported
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (SpeechRecognition) {
      const recognitionInstance = new SpeechRecognition();
      
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = false;
      recognitionInstance.maxAlternatives = 1;
      
      // Set language based on current language
      const recognitionLanguages = {
        'en': 'en-US',
        'ar': 'ar-SA',
        'fr': 'fr-FR'
      };
      recognitionInstance.lang = recognitionLanguages[language] || 'en-US';
      
      setRecognition(recognitionInstance);
      setIsSupported(true);
    } else {
      setIsSupported(false);
    }
  }, [language]);

  useEffect(() => {
    if (!recognition) return;

    const handleResult = (event) => {
      const transcript = event.results[0][0].transcript;
      setTranscript(transcript);
      onResult(transcript);
      setIsListening(false);
    };

    const handleError = (event) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      
      // Show user-friendly error messages
      let errorMessage;
      switch (event.error) {
        case 'no-speech':
          errorMessage = translate('voice.no_speech');
          break;
        case 'audio-capture':
          errorMessage = translate('voice.no_microphone');
          break;
        case 'not-allowed':
          errorMessage = translate('voice.permission_denied');
          break;
        case 'network':
          errorMessage = translate('voice.network_error');
          break;
        default:
          errorMessage = translate('voice.error_generic');
      }
      
      // Show error to user (you might want to use a proper notification system)
      alert(errorMessage);
    };

    const handleEnd = () => {
      setIsListening(false);
    };

    recognition.addEventListener('result', handleResult);
    recognition.addEventListener('error', handleError);
    recognition.addEventListener('end', handleEnd);

    return () => {
      recognition.removeEventListener('result', handleResult);
      recognition.removeEventListener('error', handleError);
      recognition.removeEventListener('end', handleEnd);
    };
  }, [recognition, onResult, translate]);

  const startListening = async () => {
    if (!recognition || isListening || isOffline) return;

    try {
      setTranscript('');
      setIsListening(true);
      recognition.start();
    } catch (error) {
      console.error('Failed to start speech recognition:', error);
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (recognition && isListening) {
      recognition.stop();
      setIsListening(false);
    }
  };

  const clearTranscript = () => {
    setTranscript('');
  };

  if (!isSupported) {
    return (
      <div className="voice-input-section">
        <div className="voice-not-supported">
          <p>{translate('voice.not_supported')}</p>
        </div>
      </div>
    );
  }

  if (isOffline) {
    return (
      <div className="voice-input-section">
        <div className="voice-offline">
          <p>{translate('voice.offline_unavailable')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="voice-input-section">
      <h3 className="section-title">{translate('voice.title')}</h3>
      
      <div className="voice-controls">
        <button
          type="button"
          onClick={isListening ? stopListening : startListening}
          disabled={isOffline}
          className={`btn voice-button ${isListening ? 'listening' : ''} ${isListening ? 'btn-secondary' : 'btn-primary'}`}
          aria-label={isListening ? translate('voice.stop') : translate('voice.start')}
        >
          <span className="voice-icon" role="img" aria-hidden="true">
            {isListening ? '⏹️' : '🎤'}
          </span>
          <span className="button-text">
            {isListening ? translate('voice.listening') : translate('voice.start')}
          </span>
          
          {isListening && (
            <span className="listening-indicator">
              <span className="pulse"></span>
            </span>
          )}
        </button>
        
        {transcript && (
          <button
            type="button"
            onClick={clearTranscript}
            className="btn btn-outline btn-sm clear-transcript"
            aria-label={translate('voice.clear')}
          >
            ✕
          </button>
        )}
      </div>

      {transcript && (
        <div className="voice-transcript" role="status" aria-live="polite">
          <h4>{translate('voice.transcript')}</h4>
          <p className="transcript-text">{transcript}</p>
        </div>
      )}

      <div className="voice-help">
        <small>{translate('voice.help_text')}</small>
      </div>
    </div>
  );
};

export default VoiceInput;
