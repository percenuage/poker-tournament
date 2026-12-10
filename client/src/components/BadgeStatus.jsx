import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';

const STATUS_COLORS = {
  pending: 'badge-pending',
  running: 'badge-running',
  paused: 'badge-paused',
  ended: 'badge-ended'
};

// Badge du statut d'un tournoi : pending | running | paused | ended
export default function BadgeStatus({ status, className = '' }) {
  const { t } = useLanguage();

  return (
    <span className={`badge ${STATUS_COLORS[status] || ''} ${className}`.trim()}>
      {t('status.' + status)}
    </span>
  );
}
