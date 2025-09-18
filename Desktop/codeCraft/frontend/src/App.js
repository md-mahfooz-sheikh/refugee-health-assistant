import React, { useState, useEffect } from 'react';
import './App.css';

// Components
import SymptomInput from './components/SymptomInput';
import TriageResult from './components/TriageResult';
import ServiceFinder from './components/ServiceFinder';
import LanguageToggle from './components/LanguageToggle';
import OfflineIndicator from './components/OfflineIndicator';
import LoadingSpinner from './components/LoadingSpinner';

// Services
import ApiService from './services/api';
import TranslationService from './services/translations';
import BackgroundSyncManager from './services/backgroundSync';

// Hooks
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useGeolocation } from './hooks/useGeolocation';

// Utils
import { SUPPORTED_LANGUAGES } from './utils/constants';

function App() {
  // State management
  const [currentLanguage, setCurrentLanguage] = useState('en');
  const [triageResult, setTriageResult] = useState(null);
  const [nearbyServices, setNearbyServices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Services
  const [apiService] = useState(() => new ApiService());
  const [translationService] = useState(() => new TranslationService());
  const [syncManager] = useState(() => new BackgroundSyncManager());
  
  // Custom hooks
  const isOnline = useNetworkStatus();
  const { location, requestLocation, locationError } = useGeolocation();

  // Initialize app
  useEffect(() => {
    initializeApp();
  }, []);

  // Language change handler
  useEffect(() => {
    translationService.setLanguage(currentLanguage);
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = ['ar', 'he', 'fa'].includes(currentLanguage) ? 'rtl' : 'ltr';
  }, [currentLanguage, translationService]);

  // Location services update
  useEffect(() => {
    if (location) {
      loadNearbyServices(location.latitude, location.longitude);
    }
  }, [location]);

  const initializeApp = async () => {
    try {
      // Auto-detect browser language
      const browserLang = navigator.language.split('-')[0];
      if (SUPPORTED_LANGUAGES.includes(browserLang)) {
        setCurrentLanguage(browserLang);
      }
      
      // Initialize translation service
      await translationService.loadTranslations();
      
      // Initialize background sync
      await syncManager.init();
      
      // Request notification permission
      if ('Notification' in window) {
        await Notification.requestPermission();
      }
      
    } catch (error) {
      console.error('App initialization failed:', error);
    }
  };

  const handleSymptomSubmit = async (symptomData) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await apiService.submitTriage({
        ...symptomData,
        language: currentLanguage,
        location: location ? {
          lat: location.latitude,
          lng: location.longitude
        } : null
      });
      
      setTriageResult(result);
      
    } catch (error) {
      console.error('Triage submission failed:', error);
      setError(translationService.translate('errors.triage_failed'));
    } finally {
      setLoading(false);
    }
  };

  const loadNearbyServices = async (lat, lng) => {
    try {
      const services = await apiService.getNearbyServices(lat, lng);
      setNearbyServices(services);
    } catch (error) {
      console.error('Failed to load nearby services:', error);
    }
  };

  const handleLanguageChange = (languageCode) => {
    setCurrentLanguage(languageCode);
  };

  const translate = (key, variables) => {
    return translationService.translate(key, variables);
  };

  return (
    <div className="App" dir={['ar', 'he', 'fa'].includes(currentLanguage) ? 'rtl' : 'ltr'}>
      {/* Header */}
      <header className="app-header">
        <div className="header-content">
          <h1 className="app-title">
            {translate('app.title')}
          </h1>
          <p className="app-subtitle">
            {translate('app.subtitle')}
          </p>
          
          <LanguageToggle
            currentLanguage={currentLanguage}
            onLanguageChange={handleLanguageChange}
            availableLanguages={SUPPORTED_LANGUAGES}
          />
        </div>
        
        {!isOnline && <OfflineIndicator />}
      </header>

      {/* Main Content */}
      <main className="main-content">
        {loading && <LoadingSpinner message={translate('common.processing')} />}
        
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        {/* Symptom Input Section */}
        <section className="symptom-section">
          <SymptomInput
            onSubmit={handleSymptomSubmit}
            language={currentLanguage}
            isOffline={!isOnline}
            onLocationRequest={requestLocation}
            locationError={locationError}
            translate={translate}
          />
        </section>

        {/* Triage Results */}
        {triageResult && (
          <section className="triage-section">
            <TriageResult
              result={triageResult}
              language={currentLanguage}
              translate={translate}
            />
          </section>
        )}

        {/* Nearby Services */}
        {nearbyServices.length > 0 && (
          <section className="services-section">
            <ServiceFinder
              services={nearbyServices}
              userLocation={location}
              translate={translate}
            />
          </section>
        )}

        {/* App Info Footer */}
        <footer className="app-footer">
          <div className="disclaimer">
            <p>{translate('common.disclaimer')}</p>
          </div>
          
          <div className="app-info">
            <p>{translate('common.app_info')}</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default App;
