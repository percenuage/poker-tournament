import React from 'react';
import { formatNumber } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Niveau en cours, blinds actuelles et niveau suivant.
// level       : numéro du niveau en cours
// blind       : { sb, bb, ante } du niveau en cours
// nextBlind   : { sb, bb, ante } du niveau suivant (ou null : la partie « niveau suivant » est masquée)
// isBreak     : true pendant une pause (affiche « Pause » à la place des blinds)
// nextIsBreak : true si la prochaine étape est une pause
export default function TileBlinds({ level, blind, nextBlind, isBreak = false, nextIsBreak = false, className = '' }) {
  const { t } = useLanguage();

  return (
    <div className={`card p-4 sm:p-6 ${className}`.trim()}>
      {isBreak ? (
        <div className="font-display text-4xl sm:text-5xl md:text-6xl font-bold gold-text text-center py-3 sm:py-5">
          {t('form.breakLabel')}
        </div>
      ) : (
        <>
          <div className="text-xs text-center sm:text-sm uppercase tracking-widest text-gray-500 mb-3 sm:mb-4">
            {t('common.level', { n: level })}
          </div>
          <div className="flex items-baseline gap-2 sm:gap-4 justify-center flex-wrap">
            <span className="font-mono text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-gold-400">
              {formatNumber(blind?.sb || 0)}
            </span>
            <span className="text-2xl sm:text-3xl md:text-4xl text-gray-600">/</span>
            <span className="font-mono text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-gold-300">
              {formatNumber(blind?.bb || 0)}
            </span>
          </div>
          {blind?.ante > 0 && (
            <div className="mt-3 sm:mt-4 text-center text-lg sm:text-xl md:text-2xl">
              <span className="text-gray-500">{t('display.ante')} </span>
              <span className="font-mono text-emerald-400 font-bold">
                {formatNumber(blind.ante)}
              </span>
            </div>
          )}
        </>
      )}
      {nextBlind && (
        <div className="mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-white/5">
          <div className="text-xs text-center sm:text-sm uppercase tracking-widest text-gray-600 mb-3 sm:mb-4">
            {t('common.nextLevel')}
          </div>
          <div className="flex items-baseline gap-2 sm:gap-3 justify-center opacity-70 flex-wrap">
            {nextIsBreak ? (
              <span className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300 uppercase tracking-widest">
                {t('form.breakLabel')}
              </span>
            ) : (
              <>
                <span className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300">
                  {formatNumber(nextBlind.sb)}
                </span>
                <span className="text-xl sm:text-2xl md:text-3xl text-gray-600">/</span>
                <span className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300">
                  {formatNumber(nextBlind.bb)}
                </span>
              </>
            )}
          </div>
          {nextBlind.ante > 0 && (
            <div className="mt-2 sm:mt-3 text-center text-base sm:text-lg opacity-70">
              <span className="text-gray-500">{t('display.ante')} </span>
              <span className="font-mono text-gray-400 font-bold">
                {formatNumber(nextBlind.ante)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
