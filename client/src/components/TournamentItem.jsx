import React from 'react';
import { Link } from 'react-router-dom';
import { TrashIcon, TvIcon } from '@heroicons/react/24/outline';
import BadgeStatus from './BadgeStatus';
import { formatCurrency, formatDateTime } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

// Une ligne de la liste des tournois : infos du tournoi, lien vers l'affichage TV et suppression.
// onDelete(id, event) : appelé au clic sur la corbeille
export default function TournamentItem({ tournament, onDelete }) {
  const { t } = useLanguage();

  return (
    <Link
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
            onClick={(e) => onDelete(tournament.id, e)}
            className="text-gray-600 hover:text-red-500 transition-colors"
          >
            <TrashIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
    </Link>
  );
}
