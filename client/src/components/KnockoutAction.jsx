import React from 'react';
import { formatCurrency } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

export default function KnockoutHistory({ tournamentStatus, activeEntries, onClick }) {
  const {t} = useLanguage();

  if (tournamentStatus === 'ended' || tournamentStatus === 'pending') {
    return null;
  }

  return (
    <div className="card p-4">
      <h3 className="font-display text-lg text-white mb-4">{t('game.quickActions')}</h3>
      <div className="space-y-3">
        <button
          onClick={onClick}
          disabled={activeEntries.length < 2}
          className="btn btn-outline w-full"
        >
          {t('game.recordKO')}
        </button>
      </div>
    </div>
  )
}


