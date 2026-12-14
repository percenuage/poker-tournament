import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeftIcon, ArrowPathIcon, ArrowUturnLeftIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { useTournament } from '../hooks/useTournament';
import {
  updateTournamentStatus,
  advanceLevel,
  skipBreak,
  addEntry,
  deleteEntry,
  recaveEntry,
  cancelRecave,
  recordKnockout,
  formatCurrency,
  formatNumber,
  formatTime,
  exportTournamentSummary
} from '../utils/api';
import { trackTournamentStarted, trackTournamentEnded, trackPlayerEntryAdded, trackKnockoutRecorded } from '../utils/analytics';
import BlindLevel from '../components/BlindLevel';
import Leaderboard from '../components/Leaderboard';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import BadgeStatus from '../components/BadgeStatus';
import BlindStructure from '../components/BlindStructure';
import TournamentInfo from '../components/TournamentInfo';
import KnockoutHistory from '../components/KnockoutHistory';
import KnockoutAction from '../components/KnockoutAction';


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

  const [newPlayerName, setNewPlayerName] = useState('');
  const [showKOModal, setShowKOModal] = useState(false);
  const [koEliminator, setKoEliminator] = useState('');
  const [koEliminated, setKoEliminated] = useState('');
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

  const handleCancelRecave = async (entry) => {
    if (!window.confirm(t('game.confirmCancelRecave', { name: entry.player_name }))) return;

    setActionLoading(true);
    try {
      await cancelRecave(id, entry.id, token);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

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

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;

    setActionLoading(true);
    try {
      await addEntry(id, newPlayerName.trim(), token);
      setNewPlayerName('');
      trackPlayerEntryAdded(id);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // AJOUT : re-caver un joueur éliminé (nouvelle entrée avec les données de base)
  const handleRecave = async (entry) => {
    setActionLoading(true);
    try {
      await recaveEntry(id, entry.id, token);
      trackPlayerEntryAdded(id);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // AJOUT : supprimer un joueur de la liste
  const handleDeleteEntry = async (entry) => {
    if (!window.confirm(t('game.confirmRemove', { name: entry.player_name }))) return;

    setActionLoading(true);
    try {
      await deleteEntry(id, entry.id, token);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordKO = async () => {
    if (!koEliminator || !koEliminated) return;

    setActionLoading(true);
    try {
      const result = await recordKnockout(id, koEliminator, koEliminated, token);
      setShowKOModal(false);
      setKoEliminator('');
      setKoEliminated('');
      trackKnockoutRecorded(id);
      refresh();

      if (result.bountyAmount > 0) {
        if (tournament.type === 'pko' && result.immediateReward !== undefined) {
          alert(`${t('game.bountyCollected', { amount: formatCurrency(result.immediateReward) })}\n${t('game.bountyIncreased', { amount: formatCurrency(result.bountyIncrease || 0) })}`);
        } else {
          alert(t('game.bountyCollected', { amount: formatCurrency(result.bountyAmount) }));
        }
      }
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
  const activeEntries = entries.filter(e => !e.is_eliminated);
  const isKO = tournament.type === 'ko' || tournament.type === 'mystery_ko' || tournament.type === 'pko';

  // AJOUT : limites joueurs / recaves
  const normalizeName = (name) => (name || '').trim().toLowerCase();
  const maxPlayers = tournament.max_players;
  const maxRecave = tournament.max_recave ?? 0;
  const playersCount = entries.length;
  const recavesUsed = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const recavesLeft = Math.max(0, maxRecave - recavesUsed);
  const isFull = playersCount >= maxPlayers;
  const isEnded = tournament.status === 'ended';

  // Dernière entrée de chaque joueur (seule celle-ci peut être re-cavée ou supprimée)
  const lastEntryByPlayer = {};
  entries.forEach(e => {
    const key = normalizeName(e.player_name);
    lastEntryByPlayer[key] = Math.max(lastEntryByPlayer[key] || 0, e.entry_number);
  });

  // Entrées qui ont une élimination (tueur ou victime) : suppression impossible
  const entryIdsWithKO = new Set(knockouts.flatMap(k => [k.eliminator_entry_id, k.eliminated_entry_id]));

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
                        {breakNext ? t('form.breakLabel') : t('common.nextLevel')}
                      </div>
                      <BlindLevel level={nextBlindShown} size="normal" />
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
            <div className="card overflow-hidden">
              <div className="p-4 border-b border-white/5 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="font-display text-lg text-white">
                    {t('common.players')} ({playersCount} / {maxPlayers})
                  </h3>
                  {maxRecave > 0 && (
                    <div className="text-xs text-gray-500 mt-0.5">
                      {t('game.recavesLeft', { left: recavesLeft, max: maxRecave })}
                    </div>
                  )}
                </div>

                {/* Add Entry Form */}
                {!isEnded && (
                  <form onSubmit={handleAddEntry} className="flex gap-2">
                    <input
                      type="text"
                      value={newPlayerName}
                      onChange={(e) => setNewPlayerName(e.target.value)}
                      placeholder={isFull ? t('game.maxPlayersReached') : t('game.playerName')}
                      disabled={isFull}
                      className="input py-2 px-3 w-40"
                    />
                    <button
                      type="submit"
                      disabled={actionLoading || isFull || !newPlayerName.trim()}
                      className="btn btn-gold py-2"
                    >
                      {t('game.addEntry')}
                    </button>
                  </form>
                )}
              </div>

              <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                {entries.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    {t('game.noEntries')}
                  </div>
                ) : (
                  entries.map((entry, idx) => {
                    const isLastEntry = entry.entry_number === lastEntryByPlayer[normalizeName(entry.player_name)];
                    const canRecave = !isEnded && entry.is_eliminated && recavesUsed < maxRecave;
                    const canDelete = !isEnded && isLastEntry && !entryIdsWithKO.has(entry.id);
                    const canCancelRecave = !isEnded
                      && entry.recave_count > 0
                      && !entry.is_eliminated
                      && !!entry.last_recave_at
                      && !knockouts.some(k =>
                        (k.eliminator_entry_id === entry.id || k.eliminated_entry_id === entry.id)
                        && new Date(k.created_at) > new Date(entry.last_recave_at)
                      );

                    return (
                      <div key={entry.id} className="p-3 flex items-center justify-between">
                        {/* L'opacité ne s'applique qu'au nom, pas aux boutons d'action */}
                        <div className={`flex items-center gap-3 ${entry.is_eliminated ? 'opacity-50' : ''}`}>
                          <span className="text-gray-600 text-sm w-6">{idx + 1}</span>
                          <span className={entry.is_eliminated ? 'line-through text-gray-500' : 'text-white'}>
                            {entry.player_name}
                          </span>
                          {entry.recave_count >= 1 && (
                            <span
                              className="text-xs px-2 py-0.5 bg-amber-600/30 text-amber-400 rounded"
                              title={t('game.recaveTag', { n: entry.recave_count })}
                            >
                                #{entry.recave_count}
                              </span>
                          )}
                          {entry.entry_number > 1 && (
                            <span className="text-xs px-2 py-0.5 bg-amber-600/30 text-amber-400 rounded">
                              {t('leaderboard.reentry', { n: entry.entry_number })}
                            </span>
                          )}
                          {entry.is_eliminated && (
                            <span className="text-xs px-2 py-0.5 bg-red-600/30 text-red-400 rounded">
                              {t('game.eliminated')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isKO && entry.bounty_collected > 0 && (
                            <span className="text-emerald-400 text-sm">
                              +{formatCurrency(parseFloat(entry.bounty_collected))}
                            </span>
                          )}
                          {canRecave && (
                            <button
                              type="button"
                              onClick={() => handleRecave(entry)}
                              disabled={actionLoading}
                              title={t('game.recave')}
                              aria-label={t('game.recave')}
                              className="p-1.5 rounded text-amber-400 hover:bg-amber-500/10 disabled:opacity-40"
                            >
                              <ArrowPathIcon className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry)}
                              disabled={actionLoading}
                              title={t('game.removePlayer')}
                              aria-label={t('game.removePlayer')}
                              className="p-1.5 rounded text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          )}
                          {canCancelRecave && (
                            <button
                              type="button"
                              onClick={() => handleCancelRecave(entry)}
                              disabled={actionLoading}
                              title={t('game.cancelRecave')}
                              aria-label={t('game.cancelRecave')}
                              className="p-1.5 rounded text-gray-400 hover:bg-white/10 disabled:opacity-40"
                            >
                              <ArrowUturnLeftIcon className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="md:col-span-1 order-3 flex flex-col gap-2">
            <Leaderboard
              leaderboard={tournament.leaderboard}
              tournamentStatus={tournament.status}
              tournamentType={tournament.type}
            />

            <KnockoutAction tournamentStatus={tournament.status} activeEntries={activeEntries} onClick={() => setShowKOModal(true)} />

            <KnockoutHistory knockouts={knockouts} tournamentType={tournament.type}/>

            <TournamentInfo tournament={tournament} />
          </div>
        </div>
      </main>

      {/* KO Modal */}
      {showKOModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6">
            <h2 className="font-display text-2xl gold-text mb-6">{t('game.recordKOTitle')}</h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  {t('game.winner')}
                </label>
                <select
                  value={koEliminator}
                  onChange={(e) => setKoEliminator(e.target.value)}
                  className="select"
                >
                  <option value="">{t('game.selectPlayer')}</option>
                  {activeEntries
                    .filter(e => e.id.toString() !== koEliminated)
                    .map(entry => (
                      <option key={entry.id} value={entry.id}>
                        {entry.player_name} {entry.entry_number > 1 ? `(#${entry.entry_number})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  {t('game.eliminatedPlayer')}
                </label>
                <select
                  value={koEliminated}
                  onChange={(e) => setKoEliminated(e.target.value)}
                  className="select"
                >
                  <option value="">{t('game.selectPlayer')}</option>
                  {activeEntries
                    .filter(e => e.id.toString() !== koEliminator)
                    .map(entry => (
                      <option key={entry.id} value={entry.id}>
                        {entry.player_name} {entry.entry_number > 1 ? `(#${entry.entry_number})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="flex gap-4 mt-6">
              <button
                onClick={() => {
                  setShowKOModal(false);
                  setKoEliminator('');
                  setKoEliminated('');
                }}
                className="btn btn-outline flex-1"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleRecordKO}
                disabled={actionLoading || !koEliminator || !koEliminated}
                className="btn btn-gold flex-1"
              >
                {t('game.confirmKO')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
