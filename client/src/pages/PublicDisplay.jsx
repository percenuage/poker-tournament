import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useTournament, useTimer } from '../hooks/useTournament';
import { formatCurrency, formatNumber, formatTime, advanceLevel } from '../utils/api';
import Leaderboard from '../components/Leaderboard';
import { formatClock } from '../utils/locale';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import BlindStructure from '../components/BlindStructure';
import TileTimer from '../components/TileTimer';
import TileStack from '../components/TileStack';
import TilePlayers from '../components/TilePlayers';
import TileBlinds from '../components/TileBlinds';
import TilePrizePool from '../components/TilePrizePool';

export default function PublicDisplay() {
  const { id } = useParams();
  const { tournament, loading, error, refresh } = useTournament(id, 500, null, true); // Public endpoint, no auth
  const { t } = useLanguage();
  const audioRef = useRef(null);
  const [playedLevelEnd, setPlayedLevelEnd] = useState(false);

  // Calculate local time remaining
  const [localTimeRemaining, setLocalTimeRemaining] = useState(0);
  const countdownIntervalRef = useRef(null);
  const syncIntervalRef = useRef(null);
  const playedLevelEndRef = useRef(false);

  // Initialize timer when level changes, status changes, or break state changes
  useEffect(() => {
    if (!tournament?.stats) return;
    // Reset timer when level changes, status changes, or break state changes
    setLocalTimeRemaining(tournament.stats.timeRemaining);
    setPlayedLevelEnd(false);
    playedLevelEndRef.current = false;
  }, [tournament?.current_level, tournament?.status, tournament?.stats?.isBreak]);

  // Local countdown for smooth display - only when running
  useEffect(() => {
    // Clear any existing interval
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    if (tournament?.status !== 'running' || !tournament?.stats) {
      return;
    }

    // Start countdown
    countdownIntervalRef.current = setInterval(() => {
      setLocalTimeRemaining(prev => {
        const newTime = prev > 0 ? prev - 1 : 0;

        // When timer reaches 0, play sound (only once per level)
        if (newTime === 0 && prev > 0 && !playedLevelEndRef.current) {
          audioRef.current?.play().catch(() => {});
          setPlayedLevelEnd(true);
          playedLevelEndRef.current = true;
          // The server will automatically advance the level when timer expires
        }

        return newTime;
      });
    }, 1000);

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, [tournament?.status, tournament?.current_level, tournament?.stats?.isBreak]);

  // Periodic sync with server to prevent drift (every 10 seconds)
  useEffect(() => {
    // Clear any existing sync interval
    if (syncIntervalRef.current) {
      clearInterval(syncIntervalRef.current);
      syncIntervalRef.current = null;
    }

    if (tournament?.status !== 'running' || !tournament?.stats) {
      return;
    }

    // Sync every 10 seconds to prevent drift
    syncIntervalRef.current = setInterval(() => {
      if (tournament?.stats?.timeRemaining !== undefined) {
        setLocalTimeRemaining(prev => {
          const diff = Math.abs(prev - tournament.stats.timeRemaining);
          // Only sync if difference is more than 3 seconds to avoid interfering with countdown
          if (diff > 3) {
            return tournament.stats.timeRemaining;
          }
          return prev;
        });
      }
    }, 10000); // Sync every 10 seconds

    return () => {
      if (syncIntervalRef.current) {
        clearInterval(syncIntervalRef.current);
        syncIntervalRef.current = null;
      }
    };
  }, [tournament?.status, tournament?.stats?.timeRemaining, tournament?.stats?.isBreak]);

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

  const { stats } = tournament;

  // Pause : le terme apparaît dans le bloc des blinds courantes ; le bloc suivant montre le niveau d'après la pause
  const breakFrequency = tournament.blindStructure?.breakFrequency;
  const levelsCount = tournament.blindStructure?.levels?.length || 0;
  const isLive = tournament.status === 'running' || tournament.status === 'paused';
  const breakNow = !!stats?.isBreak;
  const breakNext = isLive && !breakNow && !!breakFrequency && tournament.current_level % breakFrequency === 0 && tournament.current_level < levelsCount;
  const nextBlindShown = breakNow ? stats?.currentBlind : stats?.nextBlind;
  const isRunning = tournament.status === 'running';
  const isPaused = tournament.status === 'paused';
  const isEnded = tournament.status === 'ended';
  const isPending = tournament.status === 'pending';

  // Calculate timer color based on remaining time
  const timerColor = localTimeRemaining <= 30
    ? 'text-red-500 animate-pulse'
    : localTimeRemaining <= 60
      ? 'text-amber-400'
      : 'text-gold-400';

  const blindStructure = tournament.blindStructure?.levels || [];

  return (
    <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black public-display overflow-hidden">
      {/* Audio for level change */}
      <audio ref={audioRef} src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj2a2teleUUnVo7C3dB6STZjmt7g3Yxma3OOo6qxrJuWkH9gPDpAVnOAenpYQzQAAAAA" />

      {/* Header */}
      <header className="border-b border-white/5 bg-casino-black/50 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 py-3 md:py-4">
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center sm:gap-0">
            <div className="flex-1 min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold gold-text truncate">
                {tournament.name}
              </h1>
            </div>

            <div className="flex items-center gap-4 flex-shrink-0">
              <div className="text-left sm:text-right">
                {isPending && (
                  <div className="text-lg sm:text-xl md:text-2xl text-gray-400 font-display">
                    {t('display.waiting')}
                  </div>
                )}
                {isPaused && (
                  <div className="text-xl sm:text-2xl md:text-3xl text-amber-400 font-display animate-pulse">
                    {t('display.paused')}
                  </div>
                )}
                {isEnded && (
                  <div className="text-xl sm:text-2xl md:text-3xl text-red-400 font-display">
                    {t('display.ended')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content - Split Layout */}
      {/*<main className="w-full px-4 lg:px-6 py-3 lg:py-4 min-h-screen lg:h-[calc(100vh-80px)] grid grid-cols-1 lg:grid-cols-12 gap-4">*/}
      <main className="max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 py-4 sm:py-6 min-h-[calc(100vh-140px)] sm:min-h-[calc(100vh-120px)] md:h-[calc(100vh-100px)] flex flex-col lg:flex-row gap-4">
        {/* Left Side */}
        <div className="flex flex-col gap-4 lg:w-1/3">
          {/* Blind Structure */}
          <BlindStructure
            levels={blindStructure}
            currentLevel={tournament.current_level}
            breakFrequency={tournament.blindStructure.breakFrequency}
            breakMinutes={tournament.blindStructure.breakMinutes}
          />
        </div>
        <div className="flex-1 flex flex-col gap-4 lg:w-2/3">
          {/* Timer - Most Important */}
          <TileTimer time={localTimeRemaining} colorClass={timerColor} />

          {/* Current Blinds - High Importance */}
          <TileBlinds
            level={tournament.current_level}
            blind={stats?.currentBlind}
            nextBlind={nextBlindShown}
            isBreak={breakNow}
            nextIsBreak={breakNext}
          />

          {/* Stats Grid - Medium Importance */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TilePrizePool prizePool={stats?.totalPrizePool || 0} entryPrice={tournament.entry_price}
                           type={tournament.type} totalBountiesPaid={tournament.leaderboard?.totalBountiesPaid} />
            <TilePlayers active={stats?.activeEntries || 0} total={stats?.totalEntries || 0} />
            <TileStack averageStack={stats?.averageStack || tournament.starting_stack} bigBlind={stats?.currentBlind?.bb} />
          </div>
        </div>

        {/* Right Side - Leaderboard */}
        <div className="flex flex-col gap-4 lg:w-1/3">
          {/* Leaderboard */}
          {tournament.leaderboard && (
            <Leaderboard
              leaderboard={tournament.leaderboard}
              tournamentStatus={tournament.status}
              tournamentType={tournament.type}
            />
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 bg-casino-black/50 backdrop-blur-sm">
        <div className="max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 py-2 sm:py-3 flex flex-col sm:flex-row items-center justify-between text-gray-500 text-xs sm:text-sm md:text-base gap-1 sm:gap-0">
          <div className="text-center sm:text-left">♠ ♥ ♦ ♣ {t('display.footer')}</div>
          <div className="font-mono">
            {formatClock(new Date())}
          </div>
        </div>
      </footer>

    </div>
  );
}
