// Central exports for all locales
import en from './en.json';
import hi from './hi.json';

export const locales = {
  en,
  hi
};

export const supportedLanguages = ['en', 'hi'];

export const languageNames = {
  en: 'English',
  hi: 'हिंदी'
};

export const rtlLanguages = []; // Hindi is LTR

export default locales;
