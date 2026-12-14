import React from 'react';
import { formatCurrency, formatNumber } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

function StatCard({ label, children }) {
  return (
    <div className="card p-4 text-center">
      <div className="text-xs uppercase tracking-wider text-gray-500">{label}</div>
      <div className="text-2xl font-mono mt-1">{children}</div>
    </div>
  );
}

export default function GameStats({ stats, startingStack }) {
  const { t } = useLanguage();

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      <StatCard label={t('game.activeTotal')}>
        <span className="text-emerald-400">{stats?.activeEntries || 0}</span>
        <span className="text-gray-600"> / </span>
        <span className="text-white">{stats?.totalEntries || 0}</span>
      </StatCard>
      <StatCard label={t('common.prizePool')}>
        <span className="text-gold-400">{formatCurrency(stats?.totalPrizePool || 0)}</span>
      </StatCard>
      <StatCard label={t('common.avgStack')}>
        <span className="text-white">{formatNumber(stats?.averageStack || startingStack)}</span>
      </StatCard>
      <StatCard label={t('common.startingStack')}>
        <span className="text-gray-400">{formatNumber(startingStack)}</span>
      </StatCard>
    </div>
  );
}
