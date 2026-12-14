import { withTournamentLock } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { calculateBountyAmount } from '../utils/bountyCalculation.js';

export async function recordKnockout(tournament, { eliminator_entry_id, eliminated_entry_id }) {
  const { id } = tournament;
  const isICM = tournament.type === 'icm';

  // ICM: the player is simply eliminated. KO / PKO / Mystery KO: an eliminator is required.
  if (!isICM && !eliminator_entry_id) {
    throw httpError(400, 'Eliminator is required');
  }
  if (eliminator_entry_id && String(eliminator_entry_id) === String(eliminated_entry_id)) {
    throw httpError(400, 'A player cannot eliminate himself');
  }

  return withTournamentLock(id, async (db) => {
    const eliminatedResult = await db.query(
      'SELECT * FROM entries WHERE id = $1 AND tournament_id = $2',
      [eliminated_entry_id, id]
    );
    const eliminatedEntry = eliminatedResult.rows[0];
    if (!eliminatedEntry) throw httpError(404, 'Eliminated entry not found');
    if (eliminatedEntry.is_eliminated) throw httpError(400, 'Player is already eliminated');

    const entryPrice = parseFloat(tournament.entry_price);
    let bountyAmount = 0;
    let immediateReward = 0;
    let bountyIncrease = 0;

    if (tournament.type === 'pko') {
      // Half of the eliminated bounty is paid now, the rest goes onto the eliminator's head
      const eliminatedBounty = parseFloat(eliminatedEntry.current_bounty || 0);
      const playerBounty = eliminatedBounty > 0 ? eliminatedBounty : Math.ceil(entryPrice / 2);
      immediateReward = Math.ceil(playerBounty / 2);
      bountyIncrease = playerBounty - immediateReward;
      bountyAmount = playerBounty;

      const eliminatorResult = await db.query('SELECT * FROM entries WHERE id = $1', [eliminator_entry_id]);
      const eliminatorEntry = eliminatorResult.rows[0];
      if (!eliminatorEntry) throw httpError(404, 'Eliminator entry not found');

      const eliminatorCurrentBounty = parseFloat(eliminatorEntry.current_bounty || 0);
      const eliminatorBounty = eliminatorCurrentBounty > 0 ? eliminatorCurrentBounty : Math.ceil(entryPrice / 2);

      await db.query(
        'UPDATE entries SET bounty_collected = bounty_collected + $1, current_bounty = $2 WHERE id = $3',
        [immediateReward, eliminatorBounty + bountyIncrease, eliminator_entry_id]
      );
    } else {
      bountyAmount = isICM ? 0 : calculateBountyAmount(entryPrice, tournament.type);
      if (bountyAmount > 0 && eliminator_entry_id) {
        await db.query(
          'UPDATE entries SET bounty_collected = bounty_collected + $1 WHERE id = $2',
          [bountyAmount, eliminator_entry_id]
        );
      }
    }

    await db.query(
      'UPDATE entries SET is_eliminated = TRUE, eliminated_at = NOW() WHERE id = $1',
      [eliminated_entry_id]
    );

    const { rows } = await db.query(
      `INSERT INTO knockouts (tournament_id, eliminator_entry_id, eliminated_entry_id, bounty_amount)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, eliminator_entry_id, eliminated_entry_id, bountyAmount]
    );

    return {
      ...rows[0],
      bountyAmount,
      immediateReward: tournament.type === 'pko' ? immediateReward : bountyAmount,
      bountyIncrease: tournament.type === 'pko' ? bountyIncrease : 0
    };
  });
}
