import React from 'react';
import { formatCurrency } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

export default function KnockoutHistory({ tournamentType, knockouts }) {
  const { t } = useLanguage();

  if (!knockouts || knockouts.length <= 0) {
    return null;
  }

  return (
    <div className="card p-4">
      <h3 className="font-display text-xl font-bold text-white mb-4">{t('game.recentKOs')}</h3>
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {knockouts.slice(0, 10).map(ko => {
          const bountyAmount = parseFloat(ko.bounty_amount) || 0;
          const isPKO = tournamentType === 'pko';
          const immediateReward = isPKO && bountyAmount > 0 ? Math.ceil(bountyAmount / 2) : bountyAmount;
          const bountyIncrease = isPKO && bountyAmount > 0 ? bountyAmount - immediateReward : 0;

          return (
            <div key={ko.id} className="p-2 bg-casino-black/50 rounded text-sm">
              {ko.eliminator_name ? (
                <>
                  <span className="text-emerald-400">{ko.eliminator_name}</span>
                  <span className="text-gray-500"> {t('game.eliminatedVerb')} </span>
                  <span className="text-red-400">{ko.eliminated_name}</span>
                </>
              ) : (
                <>
                  <span className="text-red-400">{ko.eliminated_name}</span>
                  <span className="text-gray-500 lowercase"> {t('game.eliminated')}</span>
                </>
              )}
              {bountyAmount > 0 && (
                <div className="mt-1 flex flex-col gap-0.5">
                  {isPKO ? (
                    <>
                      <span className="text-gold-400">
                        {t('game.collectedAmount', { amount: formatCurrency(immediateReward) })}
                      </span>
                      {bountyIncrease > 0 && (
                        <span className="text-amber-400 text-xs">
                          {t('game.bountyPlus', { amount: formatCurrency(bountyIncrease) })}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-gold-400">
                      +{formatCurrency(bountyAmount)}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  )
}
