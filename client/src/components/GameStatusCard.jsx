import React from 'react';
import BlindLevel from './BlindLevel';
import { formatTime } from '../utils/api';
import { getBreakState } from '../utils/breaks';
import { useLanguage } from '../contexts/LanguageContext';

// Current blinds, next level and level timer; children render below (control buttons)
export default function GameStatusCard({ tournament, timeRemaining, children }) {
  const { t } = useLanguage();
  const { stats } = tournament;
  const { breakNow, breakNext, nextBlindShown } = getBreakState(tournament);

  return (
    <div className="card p-6">
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <h3 className="text-sm uppercase tracking-wider text-gray-500 mb-3">{t('common.currentBlinds')}</h3>
          <div className="text-xs uppercase tracking-wider text-gray-600 mb-2">
            {t('common.level', { n: tournament.current_level })}
          </div>
          {breakNow ? (
            <div className="font-display text-4xl font-bold gold-text py-4">{t('form.breakLabel')}</div>
          ) : (
            <BlindLevel level={stats?.currentBlind} size="large" />
          )}

          {nextBlindShown && (
            <div className="mt-4 pt-4 border-t border-white/5">
              <div className="text-xs uppercase tracking-wider text-gray-600 mb-1">
                {t('common.nextLevel')}
              </div>
              {breakNext ? (
                <div className="font-display text-2xl font-bold text-gray-300 uppercase tracking-widest">{t('form.breakLabel')}</div>
              ) : (
                <BlindLevel level={nextBlindShown} size="normal" />
              )}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm uppercase tracking-wider text-gray-500 mb-3">{t('game.levelTimer')}</h3>
          <div className="timer-display text-5xl font-bold text-gold-400">
            {formatTime(timeRemaining)}
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
