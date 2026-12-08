import fr from '../i18n/fr.js';
import en from '../i18n/en.js';

const CONFIG = {
  fr: { locale: 'fr-FR', currency: 'EUR' },
  en: { locale: 'en-US', currency: 'USD' }
};

let current = 'en';

export const translations = { fr, en }

export function setLocale(lang) {
  if (CONFIG[lang]) current = lang;
}

export function getLocale() {
  return current;
}

export function formatCurrency(amount) {
  const { locale, currency } = CONFIG[current];
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}

export function formatNumber(num) {
  return new Intl.NumberFormat(CONFIG[current].locale).format(num);
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString(CONFIG[current].locale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatClock(date) {
  return date.toLocaleTimeString(CONFIG[current].locale, {
    hour: '2-digit',
    minute: '2-digit'
  });
}
