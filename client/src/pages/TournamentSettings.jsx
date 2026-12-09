import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchTournament, updateTournament } from '../utils/api';
import TournamentForm from '../components/TournamentForm';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { useLanguage } from '../contexts/LanguageContext';

export default function TournamentSettings() {
  const { id } = useParams();
  const { token } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchTournament(id, token)
      .then(setTournament)
      .catch(err => setError(err.message));
  }, [id, token]);

  const handleSave = async (data) => {
    await updateTournament(id, data, token);
    navigate(`/host/game/${id}`);
  };

  const readOnly = tournament ? tournament.status !== 'pending' : true;

  // La base renvoie les décimaux sous forme de chaînes : on les convertit pour les listes déroulantes
  const initialData = tournament && {
    name: tournament.name,
    speed: tournament.speed,
    max_players: tournament.max_players,
    max_reentries: tournament.max_reentries,
    type: tournament.type,
    entry_price: parseFloat(tournament.entry_price),
    starting_blind_depth: tournament.starting_blind_depth,
    blind_increase_rate: parseFloat(tournament.blind_increase_rate),
    bba_start_level: tournament.bba_start_level,
    icm_payout_percentage: tournament.icm_payout_percentage,
    icm_payout_structure: tournament.icm_payout_structure
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black">
      <header className="border-b border-white/5">
        <div className="max-w-3xl mx-auto px-6 py-6 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold gold-text">{t('settings.title')}</h1>
            {tournament && <p className="text-gray-500 mt-1 truncate">{tournament.name}</p>}
          </div>
          <div className="flex items-center gap-3">
            <Link to={`/host/game/${id}`} className="btn btn-outline">{t('game.back')}</Link>
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8">
        {error && (
          <div className="p-4 bg-red-900/50 border border-red-500/50 rounded-lg text-red-200">{error}</div>
        )}

        {!tournament && !error && (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {tournament && (
          <div className="card p-6">
            {readOnly && (
              <div className="mb-6 p-4 bg-amber-900/30 border border-amber-500/30 rounded-lg text-amber-300">
                {t('settings.lockedNotice')}
              </div>
            )}
            <TournamentForm
              initialData={initialData}
              onSave={handleSave}
              onCancel={() => navigate(`/host/game/${id}`)}
              readOnly={readOnly}
            />
          </div>
        )}
      </main>
    </div>
  );
}
