import { pool } from '../db/pool.js';
import { getBountyAsInteger } from '../utils/bountyCalculation.js';
import { buildSummaryText } from '../utils/summary.js';
import { calculateICMPayouts } from './payouts.js';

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

  const entries = entriesResult.rows;
  const knockouts = knockoutsResult.rows;
  const totalPlayers = entries.length;
  const totalRecaves = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const totalPrizePool = (totalPlayers + totalRecaves) * parseFloat(tournament.entry_price);

  // PKO: only ceil(bounty/2) is paid out immediately
  const paidBounty = (ko) => {
    const bounty = getBountyAsInteger(ko.bounty_amount);
    return tournament.type === 'pko' ? Math.ceil(bounty / 2) : bounty;
  };

  const bountiesByEntry = {};
  knockouts.forEach(ko => {
    if (ko.eliminator_entry_id) {
      bountiesByEntry[ko.eliminator_entry_id] = (bountiesByEntry[ko.eliminator_entry_id] || 0) + paidBounty(ko);
    }
  });
  const totalBountiesPaid = knockouts.reduce((sum, ko) => sum + paidBounty(ko), 0);

  const activePlayers = entries.filter(e => !e.is_eliminated)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const eliminatedPlayers = entries.filter(e => e.is_eliminated)
    .sort((a, b) => new Date(b.eliminated_at || 0) - new Date(a.eliminated_at || 0));

  let icmPayouts = [];
  if (tournament.status === 'ended') {
    const payoutStructure = ['icm', 'ko', 'pko'].includes(tournament.type)
      ? tournament.icm_payout_structure || 'standard'
      : 'winner_takes_all';
    const prizePoolAvailable = Math.max(0, totalPrizePool - totalBountiesPaid);
    icmPayouts = calculateICMPayouts(totalPlayers, payoutStructure, prizePoolAvailable, parseFloat(tournament.entry_price || 0));
  }

  const leaderboard = [...activePlayers, ...eliminatedPlayers].map((entry, index) => {
    const position = index + 1;
    return {
      position,
      player_name: entry.player_name,
      recave_count: entry.recave_count,
      is_eliminated: entry.is_eliminated,
      eliminated_at: entry.eliminated_at,
      bounty_collected: bountiesByEntry[entry.id] || 0,
      prize: tournament.status === 'ended' && icmPayouts.length > 0 ? (icmPayouts[position - 1] || 0) : 0
    };
  });

  return buildSummaryText({ tournament, leaderboard, knockouts, totalPrizePool, totalBountiesPaid });
}
