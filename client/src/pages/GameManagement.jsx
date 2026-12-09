import React, { useState, useCallback, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTournament } from '../hooks/useTournament';
import { useLevelCountdown } from '../hooks/useLevelCountdown';
import {
  updateTournamentStatus,
  advanceLevel,
  skipBreak,
  addEntry,
  recordKnockout,
  formatCurrency,
  exportTournamentSummary
} from '../utils/api';
import { trackTournamentStarted, trackTournamentEnded, trackPlayerEntryAdded, trackKnockoutRecorded } from '../utils/analytics';
import TournamentScreen, { FullscreenButton } from '../components/TournamentScreen';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useLanguage } from '../contexts/LanguageContext';

const KO_TYPES = ['ko', 'mystery_ko', 'pko'];

export default function GameManagement() {
  const { id } = useParams();
  const { token } = useAuth();
  const { t } = useLanguage();
  const { tournament, loading, error, refresh } = useTournament(id, 1000, token);
  const remaining = useLevelCountdown(tournament);

  const [newPlayerName, setNewPlayerName] = useState('');
  const [showKOModal, setShowKOModal] = useState(false);
  const [showReentryModal, setShowReentryModal] = useState(false);
  const [koEliminator, setKoEliminator] = useState('');
  const [koEliminated, setKoEliminated] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Efface l'erreur d'action après 5 secondes
  useEffect(() => {
    if (!actionError) return;
    const timer = setTimeout(() => setActionError(null), 5000);
    return () => clearTimeout(timer);
  }, [actionError]);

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

  // Recave : une nouvelle entrée pour un joueur déjà éliminé (le serveur vérifie le maximum)
  const handleReentry = async (playerName) => {
    setActionLoading(true);
    try {
      await addEntry(id, playerName, token);
      setShowReentryModal(false);
      trackPlayerEntryAdded(id);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Sortant : éliminateur obligatoire seulement pour les formats à bounty
  const handleRecordKO = async () => {
    if (!koEliminated) return;
    if (KO_TYPES.includes(tournament.type) && !koEliminator) return;

    setActionLoading(true);
    try {
      const result = await recordKnockout(id, koEliminator || null, koEliminated, token);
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

  const { status, entries = [] } = tournament;
  const stats = tournament.stats || {};
  const activeEntries = entries.filter(e => !e.is_eliminated);
  const isKO = KO_TYPES.includes(tournament.type);

  // Joueurs éliminés sans entrée active et qui peuvent encore recaver
  const eliminatedNames = [...new Set(entries.filter(e => e.is_eliminated).map(e => e.player_name))];
  const reentryCandidates = eliminatedNames.filter(name => {
    const playerEntries = entries.filter(e => e.player_name === name);
    const stillIn = playerEntries.some(e => !e.is_eliminated);
    return !stillIn && playerEntries.length < tournament.max_reentries + 1;
  });

  const leading = (
    <Link to="/host" className="btn btn-outline py-2">{t('game.back')}</Link>
  );

  const actions = (
    <>
      <Link to={`/host/game/${id}/settings`} className="btn btn-outline py-2">{t('screen.manage')}</Link>
      <Link to={`/display/${id}`} target="_blank" className="btn btn-outline py-2">{t('screen.tvMode')}</Link>
      <FullscreenButton />
      <LanguageSwitcher />
    </>
  );

  const controls = (
    <div className="flex flex-wrap justify-center gap-3">
      {status === 'pending' && (
        <button
          onClick={() => handleStatusChange('running')}
          disabled={actionLoading || entries.length < 2}
          className="btn btn-success"
        >
          {t('game.start')}
        </button>
      )}

      {status === 'running' && (
        <>
          <button onClick={() => handleStatusChange('paused')} disabled={actionLoading} className="btn btn-outline">
            {t('game.pause')}
          </button>
          {stats.isBreak ? (
            <button onClick={handleSkipBreak} disabled={actionLoading} className="btn btn-gold">
              {t('game.skipBreak')}
            </button>
          ) : (
            <button onClick={handleNextLevel} disabled={actionLoading} className="btn btn-gold">
              {t('game.nextLevelBtn')}
            </button>
          )}
        </>
      )}

      {status === 'paused' && (
        <button onClick={() => handleStatusChange('running')} disabled={actionLoading} className="btn btn-success">
          {t('game.resume')}
        </button>
      )}

      {(status === 'running' || status === 'paused') && (
        <button onClick={() => handleStatusChange('ended')} disabled={actionLoading} className="btn btn-danger">
          {t('game.end')}
        </button>
      )}

      {status === 'ended' && (
        <button
          onClick={async () => {
            try {
              await exportTournamentSummary(id, token);
            } catch (err) {
              alert(t('game.exportFailed') + err.message);
            }
          }}
          className="btn btn-outline"
        >
          {t('game.export')}
        </button>
      )}
    </div>
  );

  const playerActions = (
    <div className="space-y-3">
      {(status === 'running' || status === 'paused') && (
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setShowReentryModal(true)}
            disabled={reentryCandidates.length === 0}
            className="btn btn-outline py-2 text-sm flex flex-col items-center leading-tight"
          >
            <span>{t('screen.reentry')}</span>
            <span className="text-xs text-gray-500">{formatCurrency(parseFloat(tournament.entry_price))}</span>
          </button>
          <button
            onClick={() => setShowKOModal(true)}
            disabled={activeEntries.length < 2}
            className="btn btn-outline py-2 text-sm flex flex-col items-center leading-tight"
          >
            <span>{t('screen.out')}</span>
            <span className="text-xs text-gray-500">{t('screen.outHint')}</span>
          </button>
        </div>
      )}
      {status !== 'ended' && (
        <form onSubmit={handleAddEntry} className="flex gap-2">
          <input
            type="text"
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            placeholder={t('game.playerName')}
            className="input py-2 px-3 min-w-0"
          />
          <button type="submit" disabled={actionLoading || !newPlayerName.trim()} className="btn btn-gold py-2 whitespace-nowrap">
            {t('game.addEntry')}
          </button>
        </form>
      )}
      {actionError && (
        <div className="p-3 bg-red-900/50 border border-red-500/50 rounded-lg text-red-200 text-sm">
          {actionError}
        </div>
      )}
    </div>
  );

  return (
    <>
      <TournamentScreen
        tournament={tournament}
        remaining={remaining}
        leading={leading}
        actions={actions}
        controls={controls}
        playerActions={playerActions}
      />

      {/* Modale Recave */}
      {showReentryModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6">
            <h2 className="font-display text-2xl gold-text mb-6">{t('screen.reentryTitle')}</h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {reentryCandidates.length === 0 && (
                <p className="text-gray-500 text-center py-4">{t('screen.noReentry')}</p>
              )}
              {reentryCandidates.map(name => (
                <button
                  key={name}
                  onClick={() => handleReentry(name)}
                  disabled={actionLoading}
                  className="w-full p-3 rounded-lg bg-casino-black/50 hover:bg-casino-black text-left text-white border border-white/5 hover:border-gold-500/40"
                >
                  {name}
                </button>
              ))}
            </div>
            <button onClick={() => setShowReentryModal(false)} className="btn btn-outline w-full mt-6">
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Modale Sortant */}
      {showKOModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6">
            <h2 className="font-display text-2xl gold-text mb-6">{t('screen.outTitle')}</h2>

            <div className="space-y-4">
              {isKO && (
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">{t('game.winner')}</label>
                  <select value={koEliminator} onChange={(e) => setKoEliminator(e.target.value)} className="select">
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
              )}

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">{t('game.eliminatedPlayer')}</label>
                <select value={koEliminated} onChange={(e) => setKoEliminated(e.target.value)} className="select">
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
                disabled={actionLoading || !koEliminated || (isKO && !koEliminator)}
                className="btn btn-gold flex-1"
              >
                {t('game.confirmKO')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
