import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

// Joueurs encore en jeu / nombre total d'entrées.
export default function TilePlayers({ active = 0, total = 0, className = '' }) {
  const { t } = useLanguage();

  return (
    <div className={`card p-4 sm:p-5 text-center ${className}`.trim()}>
      <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.players')}</div>
      <div className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold">
        <span className="text-gold-400">{active}</span>
        <span className="text-gray-600 mx-1">/</span>
        <span className="text-gray-400">{total}</span>
      </div>
    </div>
  );
}
