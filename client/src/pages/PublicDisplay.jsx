import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useTournament, useTimer } from '../hooks/useTournament';
import { formatCurrency, formatNumber, formatTime, advanceLevel } from '../utils/api';
import Leaderboard from '../components/Leaderboard';
import { formatClock } from '../utils/locale';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';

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
      <main className="max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 py-4 sm:py-6 min-h-[calc(100vh-140px)] sm:min-h-[calc(100vh-120px)] md:h-[calc(100vh-100px)] flex flex-col lg:flex-row gap-4 sm:gap-6">
        {/* Left Side - Main Content */}
        <div className="flex-1 flex flex-col gap-4 sm:gap-6 lg:w-2/3">
          {/* Timer - Most Important */}
          <div className="card p-4 sm:p-6 md:p-8 text-center">
            <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-500 mb-2 sm:mb-3">
              {t('display.timeRemaining')}
            </div>
            <div className={`timer-display text-6xl sm:text-7xl md:text-9xl lg:text-[12rem] font-bold ${timerColor} mb-2`}>
              {formatTime(localTimeRemaining)}
            </div>
            {/*<div className="text-gray-500 text-sm sm:text-base">*/}
            {/*  {stats?.isBreak*/}
            {/*    ? t('display.breakMinutes', { n: stats?.breakMinutes })*/}
            {/*    : t('display.levelMinutes', { n: stats?.levelMinutes })}*/}
            {/*</div>*/}
          </div>

          {/* Current Blinds - High Importance */}
          <div className="card p-4 sm:p-6">
            {breakNow ? (
              <div className="font-display text-4xl sm:text-5xl md:text-6xl font-bold gold-text text-center py-3 sm:py-5">
                {t('form.breakLabel')}
              </div>
            ) : (
              <>
                <div className="text-xs text-center sm:text-sm uppercase tracking-widest text-gray-500 mb-3 sm:mb-4">
                  {t('common.level', { n: tournament.current_level })}
                </div>
                <div className="flex items-baseline gap-2 sm:gap-4 justify-center flex-wrap">
                  <span className="font-mono text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-gold-400">
                    {formatNumber(stats?.currentBlind?.sb || 0)}
                  </span>
                  <span className="text-2xl sm:text-3xl md:text-4xl text-gray-600">/</span>
                  <span className="font-mono text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-gold-300">
                    {formatNumber(stats?.currentBlind?.bb || 0)}
                  </span>
                </div>
                {stats?.currentBlind?.ante > 0 && (
                  <div className="mt-3 sm:mt-4 text-center text-lg sm:text-xl md:text-2xl">
                    <span className="text-gray-500">{t('display.ante')} </span>
                    <span className="font-mono text-emerald-400 font-bold">
                      {formatNumber(stats.currentBlind.ante)}
                    </span>
                  </div>
                )}
              </>
            )}
            {nextBlindShown && (
              <div className="mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-white/5">
                <div className="text-xs text-center sm:text-sm uppercase tracking-widest text-gray-600 mb-3 sm:mb-4">
                  {t('common.nextLevel')}
                </div>
                <div className="flex items-baseline gap-2 sm:gap-3 justify-center opacity-70 flex-wrap">
                  {breakNext ? (
                    <span  className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300 uppercase tracking-widest">
                      {t('form.breakLabel')}
                    </span>
                  ) : (
                    <>
                      <span className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300">
                        {formatNumber(nextBlindShown.sb)}
                      </span>
                      <span className="text-xl sm:text-2xl md:text-3xl text-gray-600">/</span>
                      <span className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-gray-300">
                        {formatNumber(nextBlindShown.bb)}
                      </span>
                    </>
                  )}
                </div>
                {nextBlindShown.ante > 0 && (
                  <div className="mt-2 sm:mt-3 text-center text-base sm:text-lg opacity-70">
                    <span className="text-gray-500">{t('display.ante')} </span>
                    <span className="font-mono text-gray-400 font-bold">
                      {formatNumber(nextBlindShown.ante)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stats Grid - Medium Importance */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="card p-4 sm:p-5 text-center">
              <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.prizePool')}</div>
              <div className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-emerald-400 break-words">
                {formatCurrency(stats?.totalPrizePool || 0)}
              </div>
              <div className="text-gray-600 text-xs sm:text-sm mt-1">
                {t('dashboard.buyIn', { amount: formatCurrency(parseFloat(tournament.entry_price)) })}
                {(tournament.type === 'ko' || tournament.type === 'mystery_ko' || tournament.type === 'pko') && (
                  <span className="block mt-1 text-amber-400">
                    {t(tournament.type === 'pko' ? 'display.startingBounty' : 'display.bounty', { amount: formatCurrency(Math.ceil(parseFloat(tournament.entry_price) / 2)) })}
                  </span>
                )}
                {tournament.type === 'pko' && tournament.leaderboard?.totalBountiesPaid > 0 && (
                  <span className="block mt-1 text-emerald-400">
                    {t('display.bountiesPaid', { amount: formatCurrency(tournament.leaderboard.totalBountiesPaid) })}
                  </span>
                )}
              </div>
            </div>
            <div className="card p-4 sm:p-5 text-center">
              <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.players')}</div>
              <div className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold">
                <span className="text-gold-400">{stats?.activeEntries || 0}</span>
                <span className="text-gray-600 mx-1">/</span>
                <span className="text-gray-400">{stats?.totalEntries || 0}</span>
              </div>
            </div>
            <div className="card p-4 sm:p-5 text-center">
              <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-600 mb-2">{t('common.avgStack')}</div>
              <div className="font-mono text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-white break-words">
                {formatNumber(stats?.averageStack || tournament.starting_stack)}
                {stats?.currentBlind?.bb > 0 && (
                  <span className="text-gold-400 text-xl sm:text-2xl md:text-3xl lg:text-4xl ml-1 sm:ml-2 block sm:inline">
                    ({Math.round((stats?.averageStack || tournament.starting_stack) / stats.currentBlind.bb)}BB)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Blinds Structure & Leaderboard */}
        <div className="flex flex-col gap-4 sm:gap-6 lg:w-1/3">
          {/* Leaderboard */}
          {tournament.leaderboard && (
            <Leaderboard
              leaderboard={tournament.leaderboard}
              tournamentStatus={tournament.status}
              tournamentType={tournament.type}
            />
          )}

          {/* Blind Structure */}
          <div className="card p-4 sm:p-6 overflow-hidden flex flex-col flex-1 min-h-[300px] sm:min-h-0">
            <h2 className="font-display text-lg sm:text-xl md:text-2xl font-bold text-white mb-3 sm:mb-4 pb-2 sm:pb-3 border-b border-white/10">
              {t('common.blindStructure')}
            </h2>
            <div className="flex-1 overflow-y-auto">
              <div className="space-y-1">
                {blindStructure.map((level, index) => {
                  const levelNum = index + 1;
                  const isCurrent = levelNum === tournament.current_level;
                  const isPast = levelNum < tournament.current_level;
                  const isNext = levelNum === tournament.current_level + 1;

                  return (
                    <React.Fragment key={index}>
                    <div
                      key={index}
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
                    {levelNum % tournament.blindStructure.breakFrequency === 0 && levelNum < blindStructure.length && (
                      <div className="p-2 rounded-lg bg-amber-500/10 border border-dashed border-amber-500/30 text-center text-xs font-semibold tracking-widest text-amber-300">
                        {t('form.breakLabel')} · {t('form.minutes', { n: tournament.blindStructure.breakMinutes })}
                      </div>
                    )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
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
