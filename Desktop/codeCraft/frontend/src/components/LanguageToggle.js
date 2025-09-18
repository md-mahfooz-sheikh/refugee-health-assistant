import React, { useState, useRef, useEffect } from 'react';

const LanguageToggle = ({ currentLanguage, onLanguageChange, availableLanguages, translate }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const languages = {
    en: { name: 'English', nativeName: 'English', flag: '🇺🇸' },
    hi: { name: 'Hindi', nativeName: 'हिंदी', flag: '🇮🇳' },
    fr: { name: 'French', nativeName: 'Français', flag: '🇫🇷' },
    es: { name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
    de: { name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Close dropdown on escape key
  useEffect(() => {
    const handleEscapeKey = (event) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscapeKey);
    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [isOpen]);

  const handleLanguageSelect = (languageCode) => {
    onLanguageChange(languageCode);
    setIsOpen(false);
  };

  const handleToggle = () => {
    setIsOpen(!isOpen);
  };

  const currentLang = languages[currentLanguage] || languages.en;
  const availableLangs = availableLanguages.filter(lang => languages[lang]);

  return (
    <div className="language-toggle" ref={dropdownRef}>
      <button
        className="language-toggle-button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={translate ? translate('language.select') : 'Select language'}
      >
        <span className="current-language">
          <span className="language-flag" role="img" aria-hidden="true">
            {currentLang.flag}
          </span>
          <span className="language-name">
            {currentLang.nativeName}
          </span>
          <span className="dropdown-arrow" aria-hidden="true">
            {isOpen ? '▲' : '▼'}
          </span>
        </span>
      </button>

      {isOpen && (
        <div className="language-dropdown" role="listbox">
          {availableLangs.map((langCode) => {
            const lang = languages[langCode];
            const isSelected = langCode === currentLanguage;
            
            return (
              <button
                key={langCode}
                className={`language-option ${isSelected ? 'selected' : ''}`}
                onClick={() => handleLanguageSelect(langCode)}
                role="option"
                aria-selected={isSelected}
                tabIndex={isSelected ? -1 : 0}
              >
                <span className="language-flag" role="img" aria-hidden="true">
                  {lang.flag}
                </span>
                <div className="language-names">
                  <span className="native-name">{lang.nativeName}</span>
                  <span className="english-name">{lang.name}</span>
                </div>
                {isSelected && (
                  <span className="selected-indicator" aria-hidden="true">✓</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LanguageToggle;
