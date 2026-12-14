import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

export default function GameControls({ status, isBreak, canStart, disabled, onStatusChange, onNextLevel, onSkipBreak, onExport }) {
  const { t } = useLanguage();
  const isLive = status === 'running' || status === 'paused';

  return (
    <div className="flex flex-wrap gap-3 mt-6 pt-6 border-t border-white/5">
      {status === 'pending' && (
        <button onClick={() => onStatusChange('running')} disabled={disabled || !canStart} className="btn btn-success">
          {t('game.start')}
        </button>
      )}

      {status === 'running' && (
        <>
          <button onClick={() => onStatusChange('paused')} disabled={disabled} className="btn btn-outline">
            {t('game.pause')}
          </button>
          {isBreak ? (
            <button onClick={onSkipBreak} disabled={disabled} className="btn btn-gold">
              {t('game.skipBreak')}
            </button>
          ) : (
            <button onClick={onNextLevel} disabled={disabled} className="btn btn-gold">
              {t('game.nextLevelBtn')}
            </button>
          )}
        </>
      )}

      {status === 'paused' && (
        <button onClick={() => onStatusChange('running')} disabled={disabled} className="btn btn-success">
          {t('game.resume')}
        </button>
      )}

      {isLive && (
        <button onClick={() => onStatusChange('ended')} disabled={disabled} className="btn btn-danger ml-auto">
          {t('game.end')}
        </button>
      )}

      {status === 'ended' && (
        <button onClick={onExport} className="btn btn-outline ml-auto">
          {t('game.export')}
        </button>
      )}
    </div>
  );
}
