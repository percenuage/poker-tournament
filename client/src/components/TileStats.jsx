import React from 'react';
import TilePrizePool from './TilePrizePool';
import TilePlayers from './TilePlayers';
import TileStack from './TileStack';

// Les trois tuiles de statistiques côte à côte : prize pool, joueurs, stack moyen.
// Pour les placer séparément dans la page, utiliser directement TilePrizePool, TilePlayers et TileStack.
export default function TileStats({ tournament, stats = tournament?.stats, className = '' }) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 ${className}`.trim()}>
      <TilePrizePool
        prizePool={stats?.totalPrizePool || 0}
        entryPrice={tournament.entry_price}
        type={tournament.type}
        totalBountiesPaid={tournament.leaderboard?.totalBountiesPaid}
      />
      <TilePlayers
        active={stats?.activeEntries || 0}
        total={stats?.totalEntries || 0}
      />
      <TileStack
        averageStack={stats?.averageStack || tournament.starting_stack}
        bigBlind={stats?.currentBlind?.bb}
      />
    </div>
  );
}
