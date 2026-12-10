import React from 'react';
import { formatCurrency } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Prize pool, buy-in et, pour les tournois à bounty, bounty de départ et bounties versées.
// prizePool : montant total | entryPrice : buy-in | type : 'icm' | 'ko' | 'mystery_ko' | 'pko'
// totalBountiesPaid : somme des bounties déjà versées (affichée en PKO)
export default function TilePrizePool({ prizePool = 0, entryPrice, type, totalBountiesPaid = 0, className = '' }) {
  const { t } = useLanguage();
  const isKO = type === 'ko' || type === 'mystery_ko' || type === 'pko';

  return (
    <div className={`card p-4 sm:p-5 text-center ${className}`.trim()}>
      <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.prizePool')}</div>
      <div className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-gold-400 break-words">
        {formatCurrency(prizePool)}
      </div>
      <div className="text-gray-600 text-xs sm:text-sm mt-1">
        {t('common.buyIn')} • {formatCurrency(parseFloat(entryPrice))}
        {isKO && (
          <span className="block mt-1">
            {t(type === 'pko' ? 'display.startingBounty' : 'leaderboard.bounty')} • {formatCurrency(Math.ceil(parseFloat(entryPrice) / 2))}
          </span>
        )}
        {type === 'pko' && totalBountiesPaid > 0 && (
          <span className="block mt-1 text-gold-400">
            {t('display.bountiesPaid')} • {formatCurrency(totalBountiesPaid)}
          </span>
        )}
      </div>
    </div>
  );
}
