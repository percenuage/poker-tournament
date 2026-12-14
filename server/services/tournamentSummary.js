import { pool } from '../db/pool.js';
import { buildSummaryText } from '../utils/summary.js';
import { buildLeaderboard } from './leaderboard.js';
import { resolvePayoutStructure } from './payouts.js';

// Text export of a tournament (Discord format)
export async function buildTournamentSummary(tournament) {
  const { id } = tournament;

  const entriesResult = await pool.query(
    'SELECT * FROM entries WHERE tournament_id = $1 ORDER BY created_at',
    [id]
  );
  const knockoutsResult = await pool.query(`
    SELECT k.*,
           e1.player_name as eliminator_name,
           e2.player_name as eliminated_name
    FROM knockouts k
    LEFT JOIN entries e1 ON k.eliminator_entry_id = e1.id
    LEFT JOIN entries e2 ON k.eliminated_entry_id = e2.id
    WHERE k.tournament_id = $1
    ORDER BY k.created_at ASC
  `, [id]);

  const knockouts = knockoutsResult.rows;
  const { rankings, totalBountiesPaid, prizePool } = buildLeaderboard(tournament, entriesResult.rows, knockouts);

  return buildSummaryText({
    tournament,
    leaderboard: rankings,
    knockouts,
    totalPrizePool: prizePool,
    totalBountiesPaid,
    payoutStructure: resolvePayoutStructure(tournament)
  });
}
