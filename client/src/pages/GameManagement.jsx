import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { useTournament } from '../hooks/useTournament';
import {
  updateTournamentStatus,
  advanceLevel,
  skipBreak,
  formatCurrency,
  formatNumber,
  formatTime,
  exportTournamentSummary
} from '../utils/api';
import { trackTournamentStarted, trackTournamentEnded } from '../utils/analytics';
import BlindLevel from '../components/BlindLevel';
import Leaderboard from '../components/Leaderboard';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import BadgeStatus from '../components/BadgeStatus';
import BlindStructure from '../components/BlindStructure';
import TournamentInfo from '../components/TournamentInfo';
import KnockoutHistory from '../components/KnockoutHistory';
import PlayersList from '../components/PlayersList';


const STATUS_COLORS = {
  pending: 'badge-pending',
  running: 'badge-running',
  paused: 'badge-paused',
  ended: 'badge-ended'
};

export default function GameManagement() {
  const { id } = useParams();
  const { user, token, signOut } = useAuth();
  const { t } = useLanguage();
  const { tournament, loading, error, refresh } = useTournament(id, 1000, token);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Local timer state for smooth countdown
  const [localTimeRemaining, setLocalTimeRemaining] = useState(0);

  // Clear action error after 5 seconds
  useEffect(() => {
    if (actionError) {
      const timer = setTimeout(() => setActionError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [actionError]);

  const countdownIntervalRef = useRef(null);
  const syncIntervalRef = useRef(null);

  // Define handleNextLevel for manual advancement
  const handleNextLevel = useCallback(async () => {
    setActionLoading(true);
    try {
      await advanceLevel(id, token);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  }, [id, token, refresh]);

  // Define handleSkipBreak for skipping breaks
  const handleSkipBreak = useCallback(async () => {
    setActionLoading(true);
    try {
      await skipBreak(id, token);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  }, [id, token, refresh]);

  // Initialize timer when level changes, status changes, or break state changes
  useEffect(() => {
    if (!tournament?.stats) return;
    // Reset timer when level changes, status changes, or break state changes
    setLocalTimeRemaining(tournament.stats.timeRemaining);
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
        // Server will automatically advance level when timer expires
        // No need to call handleNextLevel here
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
  }, [tournament?.status, tournament?.stats?.timeRemaining]);

  const handleStatusChange = async (status) => {
    setActionLoading(true);
    try {
      await updateTournamentStatus(id, status, token);
      if (status === 'running') {
        trackTournamentStarted(id);
      } else if (status === 'ended') {
        trackTournamentEnded(id);
      }
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">❌</div>
          <h2 className="text-2xl text-red-400">{error || t('common.tournamentNotFound')}</h2>
          <Link to="/host" className="btn btn-outline mt-4">{t('game.backToDashboard')}</Link>
        </div>
      </div>
    );
  }

  const { stats, entries = [], knockouts = [] } = tournament;

  // Pause : le terme apparaît dans le bloc des blinds courantes ; le bloc suivant montre le niveau d'après la pause
  const breakFrequency = tournament.blindStructure?.breakFrequency;
  const levelsCount = tournament.blindStructure?.levels?.length || 0;
  const isLive = tournament.status === 'running' || tournament.status === 'paused';
  const breakNow = !!stats?.isBreak;
  const breakNext = isLive && !breakNow && !!breakFrequency && tournament.current_level % breakFrequency === 0 && tournament.current_level < levelsCount;
  const nextBlindShown = breakNow ? stats?.currentBlind : stats?.nextBlind;

  return (
    <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black">
      {/* Header */}
      <header className="border-b border-white/5 bg-casino-black/50 sticky top-0 z-40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <Link to="/host" className=" flex items-center gap-1.5 shrink-0 text-gray-500 hover:text-gold-400 transition-colors">
                <ArrowLeftIcon className="w-5 h-5" />
                {t('game.back')}
              </Link>
              <h1 className="min-w-0 truncate font-display text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold gold-text">
                {tournament.name}
              </h1>
              <BadgeStatus status={tournament.status} className="shrink-0" />
            </div>

            <div className="flex items-center gap-3">
              {user && (
                <div className="flex items-center gap-2">
                  {user.photoURL && (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-6 h-6 rounded-full"
                    />
                  )}
                  <span className="text-gray-400 text-sm">{user.displayName || user.email}</span>
                </div>
              )}
              <Link
                to={`/display/${id}`}
                target="_blank"
                className="btn btn-outline"
              >
                {t('game.openDisplay')}
              </Link>
              <LanguageSwitcher />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6">
        {/* Error Alert */}
        {actionError && (
          <div className="mb-6 p-4 bg-red-900/50 border border-red-500/50 rounded-lg text-red-200">
            {actionError}
          </div>
        )}

        <div className="grid md:grid-cols-4 gap-2">
          {/* Blind Structure */}
            <div className="md:col-span-1 md:order-1 order-2">
              <BlindStructure
                levels={tournament.blindStructure.levels}
                currentLevel={tournament.current_level}
                breakFrequency={tournament.blindStructure.breakFrequency}
                breakMinutes={tournament.blindStructure.breakMinutes}
              />
            </div>

          {/* Main Controls Column */}
          <div className="md:col-span-2 space-y-2 md:order-2 order-1">
            {/* Tournament Status Card */}
            <div className="card p-6">
              <div className="grid md:grid-cols-2 gap-6">
                {/* Current Blinds */}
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

                {/* Timer & Stats */}
                <div>
                  <h3 className="text-sm uppercase tracking-wider text-gray-500 mb-3">{t('game.levelTimer')}</h3>
                  <div className="timer-display text-5xl font-bold text-gold-400">
                    {formatTime(tournament?.status === 'running' ? localTimeRemaining : (stats?.timeRemaining || 0))}
                  </div>
                </div>
              </div>

              {/* Control Buttons */}
              <div className="flex flex-wrap gap-3 mt-6 pt-6 border-t border-white/5">
                {tournament.status === 'pending' && (
                  <button
                    onClick={() => handleStatusChange('running')}
                    disabled={actionLoading || entries.length < 2}
                    className="btn btn-success"
                  >
                    {t('game.start')}
                  </button>
                )}

                {tournament.status === 'running' && (
                  <>
                    <button
                      onClick={() => handleStatusChange('paused')}
                      disabled={actionLoading}
                      className="btn btn-outline"
                    >
                      {t('game.pause')}
                    </button>
                    {stats?.isBreak ? (
                      <button
                        onClick={handleSkipBreak}
                        disabled={actionLoading}
                        className="btn btn-gold"
                      >
                        {t('game.skipBreak')}
                      </button>
                    ) : (
                      <button
                        onClick={handleNextLevel}
                        disabled={actionLoading}
                        className="btn btn-gold"
                      >
                        {t('game.nextLevelBtn')}
                      </button>
                    )}
                  </>
                )}

                {tournament.status === 'paused' && (
                  <button
                    onClick={() => handleStatusChange('running')}
                    disabled={actionLoading}
                    className="btn btn-success"
                  >
                    {t('game.resume')}
                  </button>
                )}

                {(tournament.status === 'running' || tournament.status === 'paused') && (
                  <button
                    onClick={() => handleStatusChange('ended')}
                    disabled={actionLoading}
                    className="btn btn-danger ml-auto"
                  >
                    {t('game.end')}
                  </button>
                )}

                {tournament.status === 'ended' && (
                  <button
                    onClick={async () => {
                      try {
                        await exportTournamentSummary(id, token);
                      } catch (err) {
                        alert(t('game.exportFailed') + err.message);
                      }
                    }}
                    className="btn btn-outline ml-auto"
                  >
                    {t('game.export')}
                  </button>
                )}
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="card p-4 text-center">
                <div className="text-xs uppercase tracking-wider text-gray-500">{t('game.activeTotal')}</div>
                <div className="text-2xl font-mono mt-1">
                  <span className="text-emerald-400">{stats?.activeEntries || 0}</span>
                  <span className="text-gray-600"> / </span>
                  <span className="text-white">{stats?.totalEntries || 0}</span>
                </div>
              </div>
              <div className="card p-4 text-center">
                <div className="text-xs uppercase tracking-wider text-gray-500">{t('common.prizePool')}</div>
                <div className="text-2xl font-mono text-gold-400 mt-1">
                  {formatCurrency(stats?.totalPrizePool || 0)}
                </div>
              </div>
              <div className="card p-4 text-center">
                <div className="text-xs uppercase tracking-wider text-gray-500">{t('common.avgStack')}</div>
                <div className="text-2xl font-mono text-white mt-1">
                  {formatNumber(stats?.averageStack || tournament.starting_stack)}
                </div>
              </div>
              <div className="card p-4 text-center">
                <div className="text-xs uppercase tracking-wider text-gray-500">{t('common.startingStack')}</div>
                <div className="text-2xl font-mono text-gray-400 mt-1">
                  {formatNumber(tournament.starting_stack)}
                </div>
              </div>
            </div>

            {/* Players Table */}
            <PlayersList
              tournament={tournament}
              token={token}
              onChange={refresh}
              onError={setActionError}
            />
          </div>

          <div className="md:col-span-1 order-3 flex flex-col gap-2">
            <Leaderboard
              leaderboard={tournament.leaderboard}
              tournamentStatus={tournament.status}
              tournamentType={tournament.type}
            />

            <KnockoutHistory knockouts={knockouts} tournamentType={tournament.type}/>

            <TournamentInfo tournament={tournament} />
          </div>
        </div>
      </main>

    </div>
  );
}
