import React from 'react';
import { formatNumber } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Stack moyen, avec son équivalent en big blinds.
// averageStack : stack moyen (ou stack de départ si inconnu) | bigBlind : big blind actuelle (0 ou absent = pas de « BB »)
export default function TileStack({ averageStack = 0, bigBlind = 0, className = '' }) {
  const { t } = useLanguage();

  return (
    <div className={`card p-4 sm:p-5 text-center ${className}`.trim()}>
      <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.avgStack')}</div>
      <div className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-white break-words">
        {formatNumber(averageStack)}
        {bigBlind != 0 && (
          <span className="text-gold-400 text-xl sm:text-2xl md:text-3xl lg:text-4xl ml-1 sm:ml-2 block">
            ({Math.round(averageStack / bigBlind)} BB)
          </span>
        )}
      </div>
    </div>
  );
}
