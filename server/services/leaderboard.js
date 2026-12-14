import { getBountyAsInteger } from '../utils/bountyCalculation.js';
import { calculateICMPayouts } from './payouts.js';

// Ranking, bounties and prizes, shared by the live view and the text summary
export function buildLeaderboard(tournament, entries, knockouts) {
  const isPko = tournament.type === 'pko';
  const totalRecaves = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const prizePool = (entries.length + totalRecaves) * parseFloat(tournament.entry_price);

  // PKO: only ceil(bounty/2) is paid out immediately
  const paidBounty = (ko) => {
    const bounty = getBountyAsInteger(ko.bounty_amount);
    return isPko ? Math.ceil(bounty / 2) : bounty;
  };

  // Recomputed from knockouts to avoid rounding drift in entries.bounty_collected
  const bountiesByEntry = {};
  for (const ko of knockouts) {
    if (ko.eliminator_entry_id) {
      bountiesByEntry[ko.eliminator_entry_id] = (bountiesByEntry[ko.eliminator_entry_id] || 0) + paidBounty(ko);
    }
  }
  const totalBountiesPaid = knockouts.reduce((sum, ko) => sum + paidBounty(ko), 0);

  let payouts = [];
  if (tournament.status === 'ended') {
    // Uncollected bounties (e.g. the winner's) stay in the prize pool; Mystery KO is winner takes all
    const structure = ['icm', 'ko', 'pko'].includes(tournament.type)
      ? tournament.icm_payout_structure || 'standard'
      : 'winner_takes_all';
    const available = Math.max(0, prizePool - totalBountiesPaid);
    payouts = calculateICMPayouts(entries.length, structure, available, parseFloat(tournament.entry_price || 0));
  }

  // Ranking: active players by entry time, then eliminated by most recent elimination
  const active = entries.filter(e => !e.is_eliminated)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const eliminated = entries.filter(e => e.is_eliminated)
    .sort((a, b) => new Date(b.eliminated_at || 0) - new Date(a.eliminated_at || 0));

  const rankings = [...active, ...eliminated].map((entry, index) => ({
    position: index + 1,
    entry_id: entry.id,
    player_name: entry.player_name,
    recave_count: entry.recave_count,
    is_eliminated: entry.is_eliminated,
    eliminated_at: entry.eliminated_at,
    // Fall back to the stored value when no knockout is recorded
    bounty_collected: bountiesByEntry[entry.id] || getBountyAsInteger(entry.bounty_collected),
    current_bounty: isPko ? getBountyAsInteger(entry.current_bounty || 0) : 0,
    prize: payouts[index] || 0
  }));

  return { rankings, totalBountiesPaid, prizePool };
}
