import React, { useState, useRef } from 'react';
import VoiceInput from './VoiceInput';
import ImageUpload from './ImageUpload';

const SymptomInput = ({ onSubmit, language, isOffline, onLocationRequest, locationError, translate }) => {
  const [symptoms, setSymptoms] = useState('');
  const [selectedIcons, setSelectedIcons] = useState([]);
  const [voiceText, setVoiceText] = useState('');
  const [images, setImages] = useState([]);
  const [locationShared, setLocationShared] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const textareaRef = useRef(null);

  const symptomIcons = [
    { key: 'pain', icon: '😣', text: translate('symptoms.pain') },
    { key: 'fever', icon: '🤒', text: translate('symptoms.fever') },
    { key: 'cough', icon: '😷', text: translate('symptoms.cough') },
    { key: 'stomach', icon: '🤢', text: translate('symptoms.stomach') },
    { key: 'headache', icon: '🤕', text: translate('symptoms.headache') },
    { key: 'breathing', icon: '😮‍💨', text: translate('symptoms.breathing') },
    { key: 'injury', icon: '🩹', text: translate('symptoms.injury') },
    { key: 'dizzy', icon: '😵‍💫', text: translate('symptoms.dizzy') }
  ];

  const handleIconSelect = (symptom) => {
    const newSelected = [...selectedIcons];
    const index = newSelected.findIndex(s => s.key === symptom.key);
    
    if (index > -1) {
      newSelected.splice(index, 1);
    } else {
      newSelected.push(symptom);
    }
    
    setSelectedIcons(newSelected);
  };

  const handleLocationRequest = async () => {
    setLoading(true);
    try {
      await onLocationRequest();
      setLocationShared(true);
    } catch (error) {
      console.error('Location request failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceResult = (text) => {
    setVoiceText(text);
    // Append to textarea
    const combined = [symptoms, text].filter(Boolean).join(' ');
    setSymptoms(combined);
  };

  const handleImageUpload = (imageData) => {
    setImages(prev => [...prev, imageData]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Combine all symptom inputs
    const allSymptoms = [
      symptoms,
      selectedIcons.map(icon => icon.text).join(', '),
      voiceText
    ].filter(Boolean).join('. ');

    if (!allSymptoms.trim()) {
      alert(translate('errors.no_symptoms'));
      return;
    }

    const submissionData = {
      symptoms: allSymptoms,
      selectedIcons: selectedIcons.map(icon => icon.key),
      images: images,
      locationRequested: locationShared,
      submittedAt: new Date().toISOString(),
      offline: isOffline
    };

    await onSubmit(submissionData);
    
    // Reset form
    setSymptoms('');
    setSelectedIcons([]);
    setVoiceText('');
    setImages([]);
  };

  const clearAll = () => {
    setSymptoms('');
    setSelectedIcons([]);
    setVoiceText('');
    setImages([]);
  };

  return (
    <form onSubmit={handleSubmit} className="symptom-input-form">
      <div className="form-header">
        <h2>{translate('symptom_input.title')}</h2>
        <p className="form-subtitle">{translate('symptom_input.subtitle')}</p>
      </div>

      {/* Icon-based symptom selection */}
      <div className="symptom-icons-section">
        <h3 className="section-title">{translate('symptom_input.select_icons')}</h3>
        <div className="icon-grid">
          {symptomIcons.map((symptom) => (
            <button
              key={symptom.key}
              type="button"
              className={`symptom-icon ${selectedIcons.find(s => s.key === symptom.key) ? 'selected' : ''}`}
              onClick={() => handleIconSelect(symptom)}
              aria-label={symptom.text}
              aria-pressed={selectedIcons.find(s => s.key === symptom.key) ? 'true' : 'false'}
            >
              <span className="icon" role="img" aria-hidden="true">
                {symptom.icon}
              </span>
              <span className="label">{symptom.text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Text input */}
      <div className="form-group">
        <label htmlFor="symptoms" className="form-label">
          {translate('symptom_input.describe')}
        </label>
        <textarea
          id="symptoms"
          ref={textareaRef}
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder={translate('symptom_input.placeholder')}
          className="form-textarea"
          rows="4"
        />
      </div>

      {/* Voice input component */}
      <VoiceInput
        onResult={handleVoiceResult}
        language={language}
        isOffline={isOffline}
        translate={translate}
      />

      {/* Image upload component */}
      <ImageUpload
        onUpload={handleImageUpload}
        images={images}
        isOffline={isOffline}
        translate={translate}
      />

      {/* Location sharing */}
      <div className="location-section">
        <button
          type="button"
          onClick={handleLocationRequest}
          disabled={loading || locationShared}
          className={`btn btn-outline ${locationShared ? 'btn-success' : ''}`}
        >
          {loading ? (
            <>⏳ {translate('common.loading')}</>
          ) : locationShared ? (
            <>✅ {translate('location.shared')}</>
          ) : (
            <>📍 {translate('location.share')}</>
          )}
        </button>
        
        {locationError && (
          <p className="error-text">{translate('location.error')}</p>
        )}
      </div>

      {/* Offline indicator */}
      {isOffline && (
        <div className="offline-notice">
          📵 {translate('offline.working')}
        </div>
      )}

      {/* Selected summary */}
      {selectedIcons.length > 0 && (
        <div className="selected-summary" aria-live="polite">
          <h4>{translate('symptom_input.selected')}:</h4>
          <div className="selected-icons">
            {selectedIcons.map((icon) => (
              <span key={icon.key} className="selected-icon">
                <span role="img" aria-hidden="true">{symptomIcons.find(s => s.key === icon.key)?.icon}</span>
                {icon.text}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Form actions */}
      <div className="form-actions">
        <button
          type="button"
          onClick={clearAll}
          className="btn btn-outline"
          disabled={!symptoms && selectedIcons.length === 0 && !voiceText}
        >
          {translate('common.clear')}
        </button>
        
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!symptoms.trim() && selectedIcons.length === 0 && !voiceText.trim()}
        >
          <span role="img" aria-hidden="true">🏥</span>
          {translate('symptom_input.get_help')}
        </button>
      </div>
    </form>
  );
};

export default SymptomInput;
