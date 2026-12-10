import React from 'react';
import { formatTime } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Compte à rebours du niveau (ou de la pause).
// time : secondes restantes | colorClass : classe Tailwind de la couleur du chiffre (ex. 'text-white')
export default function TileTimer({ time, colorClass = 'text-white', className = '' }) {
  const { t } = useLanguage();

  return (
    <div className={`card p-4 sm:p-6 md:p-8 text-center ${className}`.trim()}>
      <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-500 mb-2 sm:mb-3">
        {t('display.timeRemaining')}
      </div>
      <div className={`timer-display text-6xl sm:text-7xl md:text-9xl lg:text-[12rem] font-bold ${colorClass}`}>
        {formatTime(time)}
      </div>
    </div>
  );
}
