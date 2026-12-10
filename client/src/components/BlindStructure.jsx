import React from 'react';
import { formatNumber } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Liste des niveaux de blinds, avec le niveau en cours mis en avant et les pauses entre les niveaux.
// levels : tableau { sb, bb, ante } (ex. tournament.blindStructure.levels)
export default function BlindStructure({ levels = [], currentLevel, breakFrequency, breakMinutes }) {
  const { t } = useLanguage();

  return (
    <div className="card p-4 sm:p-6 overflow-hidden flex flex-col flex-1 min-h-[300px] sm:min-h-0">
      <h2 className="font-display text-lg sm:text-xl md:text-2xl font-bold text-white mb-3 sm:mb-4 pb-2 sm:pb-3 border-b border-white/10">
        {t('common.blindStructure')}
      </h2>
      <div className="flex-1 overflow-y-auto">
        <div className="space-y-1">
          {levels.map((level, index) => {
            const levelNum = index + 1;
            const isCurrent = levelNum === currentLevel;
            const isPast = levelNum < currentLevel;
            const isNext = levelNum === currentLevel + 1;

            return (
              <React.Fragment key={index}>
                <div
                  className={`p-2 sm:p-3 rounded-lg transition-all ${
                    isCurrent
                      ? 'bg-gold-500/20 border-2 border-gold-500/50'
                      : isPast
                        ? 'bg-casino-black/50 opacity-60'
                        : isNext
                          ? 'bg-amber-500/10 border border-amber-500/30'
                          : 'bg-casino-black/30 hover:bg-casino-black/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                      <span className={`font-mono text-sm sm:text-base font-bold flex-shrink-0 ${
                        isCurrent ? 'text-gold-400' : isPast ? 'text-gray-500' : 'text-gray-400'
                      }`}>
                        {levelNum}
                      </span>
                      <div className="font-mono text-sm sm:text-base min-w-0">
                        <span className={isCurrent ? 'text-gold-400 font-bold' : isPast ? 'text-gray-500' : 'text-gray-300'}>
                          {formatNumber(level.sb)}
                        </span>
                        <span className="text-gray-600 mx-1">/</span>
                        <span className={isCurrent ? 'text-gold-300 font-bold' : isPast ? 'text-gray-500' : 'text-gray-300'}>
                          {formatNumber(level.bb)}
                        </span>
                        {level.ante > 0 && (
                          <>
                            <span className="text-gray-600 mx-1">|</span>
                            <span className={`text-xs sm:text-sm ${
                              isCurrent ? 'text-emerald-400' : isPast ? 'text-gray-500' : 'text-gray-400'
                            }`}>
                              A: {formatNumber(level.ante)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {isCurrent && (
                      <span className="text-xs sm:text-sm px-2 py-0.5 bg-gold-500/30 text-gold-300 rounded font-semibold flex-shrink-0">
                        {t('common.current')}
                      </span>
                    )}
                  </div>
                </div>
                {breakFrequency > 0 && levelNum % breakFrequency === 0 && levelNum < levels.length && (
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-dashed border-amber-500/30 text-center text-xs font-semibold tracking-widest text-amber-300">
                    {t('form.breakLabel')} · {t('form.minutes', { n: breakMinutes })}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
