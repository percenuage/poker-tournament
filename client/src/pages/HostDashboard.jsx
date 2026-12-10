import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TrashIcon, ArrowTopRightOnSquareIcon, TvIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../contexts/AuthContext';
import { fetchTournaments, deleteTournament, formatCurrency, formatDateTime } from '../utils/api';
import TournamentForm from '../components/TournamentForm';
import { trackTournamentCreated } from '../utils/analytics';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import BadgeStatus from "../components/BadgeStatus.jsx";

export default function HostDashboard() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const navigate = useNavigate();
  const { user, token, signOut } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (token) {
      loadTournaments();
    }
  }, [token]);

  const loadTournaments = async () => {
    try {
      const data = await fetchTournaments(token);
      // Filter to only show tournaments owned by current user
      setTournaments(data.filter(t => t.owner === user.uid));
    } catch (err) {
      console.error('Failed to load tournaments:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreated = (tournament) => {
    setShowForm(false);
    trackTournamentCreated(tournament.id, tournament.name);
    navigate(`/host/game/${tournament.id}`);
  };

  const handleDelete = async (id, e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!confirm(t('dashboard.confirmDelete'))) return;

    try {
      await deleteTournament(id, token);
      setTournaments(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error('Failed to delete tournament:', err);
      alert(err.message || t('dashboard.deleteFailed'));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-casino-dark to-casino-black">
      {/* Header */}
      <header className="border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold gold-text">
                ♠ {t('app.title')}
              </h1>
              <p className="text-gray-500 mt-1">{t('dashboard.subtitle')}</p>
            </div>
            <div className="flex items-center gap-4">
              {user && (
                <div className="flex items-center gap-3">
                  {user.photoURL && (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-8 h-8 rounded-full"
                    />
                  )}
                  <span className="text-gray-400 text-sm">{user.displayName || user.email}</span>
                </div>
              )}
              <LanguageSwitcher />
              {token !== 'local' && (
                <button
                  onClick={signOut}
                  className="btn btn-outline"
                >
                  {t('dashboard.logout')}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Create Tournament Modal */}
        {showForm && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="card max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
              <h2 className="font-display text-2xl gold-text mb-6">{t('dashboard.createTitle')}</h2>
              <TournamentForm
                onCreated={handleCreated}
                onCancel={() => setShowForm(false)}
                token={token}
              />
            </div>
          </div>
        )}

        {/* Tournament List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : tournaments.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🎰</div>
            <h2 className="text-2xl font-display text-gray-400 mb-2">{t('dashboard.emptyTitle')}</h2>
            <p className="text-gray-600 mb-6">{t('dashboard.emptyText')}</p>
            <button onClick={() => setShowForm(true)} className="btn btn-gold">
              {t('dashboard.create')}
            </button>
          </div>
        ) : (
          <div className="grid gap-4">
            {tournaments.map(tournament => (
              <Link
                key={tournament.id}
                to={`/host/game/${tournament.id}`}
                className="card card-hover p-5 block group"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-display text-xl text-white group-hover:text-gold-400 transition-colors">
                        {tournament.name}
                      </h3>
                      <BadgeStatus status={tournament.status} />
                    </div>

                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-400">
                      <span className="flex items-center gap-1">
                        <span className="text-gold-500">♦</span>
                        {t('type.' + tournament.type)}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="text-gold-500">👥</span>
                        {t('dashboard.players', { count: tournament.max_players })}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="text-gold-500">💰</span>
                        {t('dashboard.buyIn', { amount: formatCurrency(tournament.entry_price) })}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="text-gold-500">⏱</span>
                        {t('form.minutes', { n: tournament.level_minutes })}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="text-gray-600">📅</span>
                        {formatDateTime(tournament.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Link
                      to={`/display/${tournament.id}`}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="text-gray-500 hover:text-gold-400 transition-colors text-sm"
                    >
                      <TvIcon className="w-5 h-5" />
                    </Link>
                    <button
                      onClick={(e) => handleDelete(tournament.id, e)}
                      className="text-gray-600 hover:text-red-500 transition-colors"
                    >
                      <TrashIcon className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        <div className="flex items-center justify-center">
          <button
            onClick={() => setShowForm(true)}
            className="btn btn-gold"
          >
            {t('dashboard.newTournament')}
          </button>
        </div>

      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 mt-auto">
        <div className="max-w-7xl mx-auto px-6 py-4 text-center text-gray-600 text-sm">
          {t('dashboard.footer')}
        </div>
      </footer>
    </div>
  );
}
