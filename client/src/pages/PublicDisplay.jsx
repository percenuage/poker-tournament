import React, { useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useTournament } from '../hooks/useTournament';
import { useLevelCountdown } from '../hooks/useLevelCountdown';
import { formatTime } from '../utils/api';
import TournamentScreen, { FullscreenButton } from '../components/TournamentScreen';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useLanguage } from '../contexts/LanguageContext';

export default function PublicDisplay() {
  const { id } = useParams();
  const { tournament, loading, error } = useTournament(id, 500, null, true); // Public endpoint, no auth
  const { t } = useLanguage();
  const audioRef = useRef(null);

  const playLevelEnd = () => {
    audioRef.current?.play().catch(() => {});
  };
  const remaining = useLevelCountdown(tournament, playLevelEnd);

  if (loading) {
    return (
      <div className="min-h-screen animated-bg flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-12 h-12 sm:w-16 sm:h-16 border-4 border-gold-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-gold-400/70 mt-4 font-display text-xl sm:text-2xl">{t('display.loading')}</p>
        </div>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen animated-bg flex items-center justify-center p-4">
        <div className="text-center">
          <div className="text-6xl sm:text-8xl mb-4">🃏</div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-display text-red-400 px-4">{error || t('common.tournamentNotFound')}</h2>
        </div>
      </div>
    );
  }

  const stats = tournament.stats || {};
  const isRunning = tournament.status === 'running';

  const actions = (
    <>
      <FullscreenButton className="btn btn-outline py-2 opacity-60 hover:opacity-100" />
      <LanguageSwitcher className="opacity-60 hover:opacity-100 transition-opacity" />
    </>
  );

  return (
    <>
      {/* Audio pour la fin de niveau */}
      <audio ref={audioRef} src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj2a2teleUUnVo7C3dB6STZjmt7g3Yxma3OOo6qxrJuWkH9gPDpAVnOAenpYQzQAAAAA" />

      <TournamentScreen
        tournament={tournament}
        remaining={remaining}
        actions={actions}
      />

      {/* Overlay de pause */}
      {stats.isBreak && isRunning && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
          <div className="text-center animate-float">
            <div className="text-6xl sm:text-7xl md:text-9xl mb-4 sm:mb-8">☕</div>
            <h2 className="font-display text-4xl sm:text-5xl md:text-7xl lg:text-9xl gold-text mb-3 sm:mb-4">{t('display.breakOverlay')}</h2>
            <p className="text-2xl sm:text-3xl md:text-4xl text-gray-400">{t('display.breakMinutes', { n: stats.breakMinutes })}</p>
            <div className="timer-display text-6xl sm:text-7xl md:text-9xl font-bold mt-4 sm:mt-8 text-gold-400">
              {formatTime(remaining)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
