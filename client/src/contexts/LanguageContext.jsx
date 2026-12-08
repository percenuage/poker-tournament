import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
// import { translations } from '../i18n/translations';
import { setLocale, translations } from '../utils/locale';

const STORAGE_KEY = 'poker-lang';
const SUPPORTED = ['fr', 'en'];

function detectInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED.includes(saved)) return saved;
  } catch (e) {
  }
  return (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

const LanguageContext = createContext({});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(detectInitialLang);

  // Les formateurs (devise, nombres, dates) lisent cette valeur : on la
  // met à jour avant que les enfants ne s'affichent.
  setLocale(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next) => {
    if (!SUPPORTED.includes(next)) return;
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      // pas grave : le choix ne sera simplement pas mémorisé
    }
  }, []);

  const t = useCallback((key, params) => {
    let text = translations[lang]?.[key] ?? translations.en[key] ?? key;
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.split(`{${name}}`).join(String(value));
      }
    }
    return text;
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
