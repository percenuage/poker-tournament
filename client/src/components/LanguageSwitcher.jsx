import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

const LANGS = [
  { code: 'fr', label: 'FR' },
  { code: 'en', label: 'EN' }
];

export default function LanguageSwitcher({ className = '' }) {
  const { lang, setLang, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('lang.label')}
      className={`inline-flex rounded-lg border border-white/10 overflow-hidden ${className}`}
    >
      {LANGS.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          title={t(`lang.${code}`)}
          className={`px-3 py-2 text-sm font-semibold transition-colors ${
            lang === code
              ? 'bg-gold-500 text-casino-black'
              : 'text-gray-400 hover:text-gold-400'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
