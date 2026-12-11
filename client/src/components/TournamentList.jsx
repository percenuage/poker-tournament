import React from 'react';
import TournamentItem from './TournamentItem';
import { useLanguage } from '../contexts/LanguageContext';

// Liste des tournois, avec l'état de chargement et l'état « aucun tournoi ».
// tournaments : tableau de tournois | loading : chargement en cours
// onCreate : appelé par le bouton de l'état vide | onDelete(id, event) : suppression d'un tournoi
// creating : désactive le bouton de création pendant qu'un tournoi est en cours de création
export default function TournamentList({ tournaments, loading, onCreate, onDelete, creating = false }) {
  const { t } = useLanguage();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (tournaments.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-6xl mb-4">🎰</div>
        <h2 className="text-2xl font-display text-gray-400 mb-2">{t('dashboard.emptyTitle')}</h2>
        <p className="text-gray-600 mb-6">{t('dashboard.emptyText')}</p>
        <button onClick={onCreate} disabled={creating} className="btn btn-gold">
          {t('dashboard.create')}
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-2">
        {tournaments.map(tournament => (
          <TournamentItem key={tournament.id} tournament={tournament} onDelete={onDelete} />
        ))}
      </div>
      <div className="flex items-center justify-center my-6">
        <button onClick={onCreate} disabled={creating} className="btn btn-gold">
          {t('dashboard.newTournament')}
        </button>
      </div>
    </>


  );
}
