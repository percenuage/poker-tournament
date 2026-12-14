import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { useTournament } from '../hooks/useTournament';
import {
  updateTournamentStatus,
  advanceLevel,
  skipBreak,
  exportTournamentSummary
} from '../utils/api';
import { trackTournamentStarted, trackTournamentEnded } from '../utils/analytics';
import Leaderboard from '../components/Leaderboard';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import BadgeStatus from '../components/BadgeStatus';
import BlindStructure from '../components/BlindStructure';
import TournamentInfo from '../components/TournamentInfo';
import KnockoutHistory from '../components/KnockoutHistory';
import PlayersList from '../components/PlayersList';
import GameStatusCard from '../components/GameStatusCard';
import GameControls from '../components/GameControls';
import GameStats from '../components/GameStats';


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

  const handleExport = async () => {
    try {
      await exportTournamentSummary(id, token);
    } catch (err) {
      alert(t('game.exportFailed') + err.message);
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
            <GameStatusCard
              tournament={tournament}
              timeRemaining={tournament.status === 'running' ? localTimeRemaining : (stats?.timeRemaining || 0)}
            >
              <GameControls
                status={tournament.status}
                isBreak={!!stats?.isBreak}
                canStart={entries.length >= 2}
                disabled={actionLoading}
                onStatusChange={handleStatusChange}
                onNextLevel={handleNextLevel}
                onSkipBreak={handleSkipBreak}
                onExport={handleExport}
              />
            </GameStatusCard>

            <GameStats stats={stats} startingStack={tournament.starting_stack} />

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
