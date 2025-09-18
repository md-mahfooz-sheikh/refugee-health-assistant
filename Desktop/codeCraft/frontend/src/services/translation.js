class TranslationService {
  constructor() {
    this.currentLanguage = 'en';
    this.fallbackLanguage = 'en';
    this.translations = {};
    this.rtlLanguages = []; // Hindi uses LTR script
    this.supportedLanguages = ['en', 'hi', 'fr'];
  }

  async loadTranslations() {
    try {
      // Load all supported language files
      const translationPromises = this.supportedLanguages.map(async (lang) => {
        try {
          const module = await import(`../locales/${lang}.json`);
          this.translations[lang] = module.default || module;
        } catch (error) {
          console.warn(`Failed to load ${lang} translations:`, error);
          if (lang === this.fallbackLanguage) {
            // Provide minimal fallback translations
            this.translations[lang] = this.getMinimalTranslations();
          }
        }
      });

      await Promise.all(translationPromises);
      
      // Auto-detect browser language
      const browserLang = this.detectBrowserLanguage();
      if (this.translations[browserLang]) {
        this.setLanguage(browserLang);
      }
      
    } catch (error) {
      console.error('Failed to load translations:', error);
      this.translations[this.fallbackLanguage] = this.getMinimalTranslations();
    }
  }

  setLanguage(languageCode) {
    if (!this.translations[languageCode]) {
      console.warn(`Language ${languageCode} not available, using fallback`);
      languageCode = this.fallbackLanguage;
    }

    this.currentLanguage = languageCode;
    
    // Update document attributes
    document.documentElement.lang = languageCode;
    document.documentElement.dir = this.rtlLanguages.includes(languageCode) ? 'rtl' : 'ltr';
    
    // Update body class for styling
    document.body.classList.remove('rtl', 'ltr');
    document.body.classList.add(this.rtlLanguages.includes(languageCode) ? 'rtl' : 'ltr');
    
    // Store preference
    localStorage.setItem('preferredLanguage', languageCode);
  }

  translate(key, variables = {}) {
    const translation = this.getTranslation(key, this.currentLanguage) 
                       || this.getTranslation(key, this.fallbackLanguage)
                       || key;

    return this.interpolate(translation, variables);
  }

  getTranslation(key, languageCode) {
    const keys = key.split('.');
    let translation = this.translations[languageCode];

    for (const k of keys) {
      if (!translation || typeof translation !== 'object') {
        return null;
      }
      translation = translation[k];
    }

    return typeof translation === 'string' ? translation : null;
  }

  interpolate(template, variables) {
    if (typeof template !== 'string') return template;
    
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return variables.hasOwnProperty(key) ? variables[key] : match;
    });
  }

  detectBrowserLanguage() {
    // Check stored preference first
    const storedLang = localStorage.getItem('preferredLanguage');
    if (storedLang && this.supportedLanguages.includes(storedLang)) {
      return storedLang;
    }

    // Check browser languages
    const browserLanguages = navigator.languages || [navigator.language];
    
    for (const lang of browserLanguages) {
      const langCode = lang.split('-')[0].toLowerCase();
      if (this.supportedLanguages.includes(langCode)) {
        return langCode;
      }
    }

    return this.fallbackLanguage;
  }

  getAvailableLanguages() {
    return this.supportedLanguages.map(code => ({
      code,
      name: this.translations[code]?.language_name || code,
      nativeName: this.translations[code]?.native_name || code,
      isRTL: this.rtlLanguages.includes(code)
    }));
  }

  getMinimalTranslations() {
    return {
      language_name: 'English',
      native_name: 'English',
      app: {
        title: 'Health Assistant for Refugees',
        subtitle: 'Get medical guidance in your language'
      },
      common: {
        loading: 'Loading...',
        error: 'An error occurred',
        submit: 'Submit',
        cancel: 'Cancel',
        close: 'Close',
        disclaimer: 'This is informational only. Always consult a healthcare professional.'
      },
      symptom_input: {
        title: 'Tell us about your symptoms',
        get_help: 'Get Medical Guidance'
      },
      triage: {
        emergency: 'Emergency',
        high: 'High Priority',
        medium: 'Medium Priority',
        low: 'Low Priority'
      }
    };
  }

  // Utility method for pluralization
  pluralize(count, singular, plural) {
    return count === 1 ? singular : plural;
  }

  // Format numbers according to locale
  formatNumber(number) {
    try {
      return new Intl.NumberFormat(this.currentLanguage).format(number);
    } catch (error) {
      return number.toString();
    }
  }

  // Format dates according to locale
  formatDate(date, options = {}) {
    try {
      const locale = this.currentLanguage === 'hi' ? 'hi-IN' : this.currentLanguage;
      return new Intl.DateTimeFormat(locale, options).format(new Date(date));
    } catch (error) {
      return new Date(date).toLocaleDateString();
    }
  }
}

export default TranslationService;
