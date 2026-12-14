import React from 'react';
import { formatCurrency } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

export default function TournamentInfo({ tournament }) {
  const { t } = useLanguage();

  if (!tournament) {
    return null;
  }

  return (
    <div className="card p-4">
      <h3 className="font-display font-bold text-xl text-white mb-4">{t('game.info')}</h3>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-gray-500">{t('common.type')}</dt>
          <dd className="text-white capitalize">{t('type.' + tournament.type)}</dd>
        </div>
        {tournament.payoutStructure && (
          <div className="flex justify-between">
            <dt className="text-gray-500">{t('form.payoutStructure')}</dt>
            <dd className="text-white font-mono">
              {Array.isArray(tournament.payoutStructure)
                ? `${tournament.payoutStructure.join(' / ')} %`
                : t('form.struct.winner_takes_all')}
            </dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-gray-500">{t('form.levelDuration')}</dt>
          <dd className="text-white">{t('form.minutes', { n: tournament.level_minutes })}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">{t('common.buyIn')}</dt>
          <dd className="text-gold-400">{formatCurrency(parseFloat(tournament.entry_price))}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">{t('common.maxPlayers')}</dt>
          <dd className="text-white">{tournament.max_players}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">{t('common.maxRecaves')}</dt>
          <dd className="text-white">{tournament.max_recave}</dd>
        </div>
      </dl>
    </div>
  )
}
