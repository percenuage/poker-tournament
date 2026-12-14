import React, { useState } from 'react';
import {UserMinusIcon, TrashIcon, ArrowPathIcon, ArrowUturnLeftIcon} from '@heroicons/react/24/outline';
import {
  addEntry,
  deleteEntry,
  recaveEntry,
  cancelRecave,
  recordKnockout,
  formatCurrency
} from '../utils/api';
import { trackPlayerEntryAdded, trackKnockoutRecorded } from '../utils/analytics';
import { useLanguage } from '../contexts/LanguageContext';

// Liste des joueurs d'un tournoi : ajout, élimination (KO), recave, annulation de recave, suppression.
// Props :
//   tournament : le tournoi complet renvoyé par l'API
//   token      : jeton d'authentification
//   onChange   : appelé après chaque action réussie (rafraîchit le tournoi)
//   onError    : appelé avec un message quand une action échoue
export default function PlayersList({ tournament, token, onChange, onError }) {
  const { t } = useLanguage();

  const [newPlayerName, setNewPlayerName] = useState('');
  const [loading, setLoading] = useState(false);
  const [koTarget, setKoTarget] = useState(null); // joueur en cours d'élimination (KO / PKO / Mystery KO)
  const [koEliminator, setKoEliminator] = useState('');

  const { id, entries = [], knockouts = [] } = tournament;

  // Limites joueurs / recaves
  const maxPlayers = tournament.max_players;
  const maxRecave = tournament.max_recave ?? 0;
  const playersCount = entries.length;
  const recavesUsed = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const recavesLeft = Math.max(0, maxRecave - recavesUsed);
  const isFull = playersCount >= maxPlayers;

  // État du tournoi
  const isEnded = tournament.status === 'ended';
  const isLive = tournament.status === 'running' || tournament.status === 'paused';
  const isICM = tournament.type === 'icm';
  const isKO = ['ko', 'mystery_ko', 'pko'].includes(tournament.type);

  const activeEntries = entries.filter(e => !e.is_eliminated);

  // Joueurs qui ont une élimination (tueur ou victime) : suppression impossible
  const entryIdsWithKO = new Set(knockouts.flatMap(k => [k.eliminator_entry_id, k.eliminated_entry_id]));

  // Exécute une action API : gère le chargement, les erreurs et le rafraîchissement.
  // Retourne le résultat de l'action, ou undefined en cas d'erreur.
  const run = async (action) => {
    setLoading(true);
    try {
      const result = await action();
      onChange();
      return result;
    } catch (err) {
      onError(err.message);
      return undefined;
    } finally {
      setLoading(false);
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    const name = newPlayerName.trim();
    if (!name) return;

    const result = await run(() => addEntry(id, name, token));
    if (result) {
      setNewPlayerName('');
      trackPlayerEntryAdded(id);
    }
  };

  const handleRecave = async (entry) => {
    const result = await run(() => recaveEntry(id, entry.id, token));
    if (result) trackPlayerEntryAdded(id);
  };

  const handleCancelRecave = async (entry) => {
    if (!window.confirm(t('game.confirmCancelRecave', { name: entry.player_name }))) return;
    await run(() => cancelRecave(id, entry.id, token));
  };

  const handleDeleteEntry = async (entry) => {
    if (!window.confirm(t('game.confirmRemove', { name: entry.player_name }))) return;
    await run(() => deleteEntry(id, entry.id, token));
  };

  // Enregistre l'élimination d'un joueur (eliminatorId = null en ICM)
  const submitKnockout = async (entry, eliminatorId) => {
    const result = await run(() => recordKnockout(id, eliminatorId || null, entry.id, token));
    if (!result) return;

    setKoTarget(null);
    setKoEliminator('');
    trackKnockoutRecorded(id);

    if (result.bountyAmount > 0) {
      if (tournament.type === 'pko' && result.immediateReward !== undefined) {
        alert(`${t('game.bountyCollected', { amount: formatCurrency(result.immediateReward) })}\n${t('game.bountyIncreased', { amount: formatCurrency(result.bountyIncrease || 0) })}`);
      } else {
        alert(t('game.bountyCollected', { amount: formatCurrency(result.bountyAmount) }));
      }
    }
  };

  // ICM : simple élimination après confirmation. KO / PKO : on demande qui a éliminé le joueur.
  const handleEliminate = (entry) => {
    if (isICM) {
      if (!window.confirm(t('game.confirmEliminate', { name: entry.player_name }))) return;
      submitKnockout(entry, null);
    } else {
      setKoTarget(entry);
      setKoEliminator('');
    }
  };

  const closeKoModal = () => {
    setKoTarget(null);
    setKoEliminator('');
  };

  return (
    <>
      <div className="card overflow-hidden">
        {/* En-tête : compteurs + formulaire d'ajout */}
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
                disabled={loading || isFull || !newPlayerName.trim()}
                className="btn btn-gold py-2"
              >
                {t('game.addEntry')}
              </button>
            </form>
          )}
        </div>

        {/* Lignes */}
        <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              {t('game.noEntries')}
            </div>
          ) : (
            entries.map((entry, idx) => {
              const canEliminate = isLive && !entry.is_eliminated && activeEntries.length >= 2;
              const canRecave = !isEnded && entry.is_eliminated && recavesLeft > 0;
              const canDelete = !isEnded && !entryIdsWithKO.has(entry.id);
              // Annulation possible : joueur re-cavé, en jeu, sans élimination (tueur ou victime) depuis sa recave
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
                    {entry.recave_count > 0 && (
                      <span
                        className="text-xs px-2 py-0.5 bg-amber-600/30 text-amber-400 rounded"
                        title={t('game.recaveTag', { n: entry.recave_count })}
                      >
                        #{entry.recave_count}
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
                    {canEliminate && (
                      <button
                        type="button"
                        onClick={() => handleEliminate(entry)}
                        disabled={loading}
                        title={t('game.eliminate')}
                        aria-label={t('game.eliminate')}
                        className="p-1.5 rounded text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                      >
                        <UserMinusIcon className="w-4 h-4" />
                      </button>
                    )}
                    {canRecave && (
                      <button
                        type="button"
                        onClick={() => handleRecave(entry)}
                        disabled={loading}
                        title={t('game.recave')}
                        aria-label={t('game.recave')}
                        className="p-1.5 rounded text-amber-400 hover:bg-amber-500/10 disabled:opacity-40"
                      >
                        <ArrowPathIcon className="w-4 h-4" />
                      </button>
                    )}
                    {canCancelRecave && (
                      <button
                        type="button"
                        onClick={() => handleCancelRecave(entry)}
                        disabled={loading}
                        title={t('game.cancelRecave')}
                        aria-label={t('game.cancelRecave')}
                        className="p-1.5 rounded text-gray-400 hover:bg-white/10 disabled:opacity-40"
                      >
                        <ArrowUturnLeftIcon className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry)}
                        disabled={loading}
                        title={t('game.removePlayer')}
                        aria-label={t('game.removePlayer')}
                        className="p-1.5 rounded text-gray-500 hover:bg-white/10 hover:text-red-400 disabled:opacity-40"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal d'élimination (KO / PKO / Mystery KO) : on choisit qui a éliminé le joueur */}
      {koTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6">
            <h2 className="font-display text-2xl gold-text mb-6">
              {t('game.eliminateTitle', { name: koTarget.player_name })}
            </h2>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                {t('game.eliminatedBy')}
              </label>
              <select
                value={koEliminator}
                onChange={(e) => setKoEliminator(e.target.value)}
                className="select"
              >
                <option value="">{t('game.selectPlayer')}</option>
                {activeEntries
                  .filter(e => e.id !== koTarget.id)
                  .map(e => (
                    <option key={e.id} value={e.id}>
                      {e.player_name}{e.recave_count > 0 ? ` (#${e.recave_count})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex gap-4 mt-6">
              <button onClick={closeKoModal} className="btn btn-outline flex-1">
                {t('common.cancel')}
              </button>
              <button
                onClick={() => submitKnockout(koTarget, koEliminator)}
                disabled={loading || !koEliminator}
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
