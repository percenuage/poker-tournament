import { pool } from '../db/pool.js';
import { buildStructure, isBreakAtLevel } from './blinds.js';
import { calculateICMPayouts } from './payouts.js';
import { calculateChipDistribution } from '../utils/chipDistribution.js';
import { getBountyAsInteger } from '../utils/bountyCalculation.js';

// Side effect: persists timer transitions (break start/end, level advance). Returns null if not found.
export async function getTournamentView(id) {
  const tournamentResult = await pool.query(
    'SELECT * FROM tournaments WHERE id = $1',
    [id]
  );

  if (tournamentResult.rows.length === 0) {
    return null;
  }

  let tournament = tournamentResult.rows[0];

  // Get entries
  const entriesResult = await pool.query(
    'SELECT * FROM entries WHERE tournament_id = $1 ORDER BY created_at',
    [id]
  );

  // Get knockouts
  const knockoutsResult = await pool.query(`
    SELECT k.*, 
           e1.player_name as eliminator_name,
           e2.player_name as eliminated_name
    FROM knockouts k
    LEFT JOIN entries e1 ON k.eliminator_entry_id = e1.id
    LEFT JOIN entries e2 ON k.eliminated_entry_id = e2.id
    WHERE k.tournament_id = $1
    ORDER BY k.created_at DESC
  `, [id]);

  // Calculate stats
  const entries = entriesResult.rows;
  const activeEntries = entries.filter(e => !e.is_eliminated).length;
  const totalEntries = entries.length; // joueurs
  const totalRecaves = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const totalBuyins = totalEntries + totalRecaves; // buy-ins payés
  const totalPrizePool = totalBuyins * parseFloat(tournament.entry_price);
  const averageStack = activeEntries > 0
    ? Math.floor((totalBuyins * tournament.starting_stack) / activeEntries)
    : tournament.starting_stack;

  // Get blind structure (generated dynamically based on starting stack, blind depth, increase rate, and BBA start level)
  const structure = buildStructure(tournament);
  let currentBlind = structure.levels[Math.min(tournament.current_level, structure.levels.length) - 1];
  let nextBlind = structure.levels[tournament.current_level] || null;

  // Check if it's break time (break occurs at the START of a break level)
  // A break is active only if we're on a break level AND break_start_time is set AND break hasn't been completed for this level
  const isBreakLevel = isBreakAtLevel(tournament.current_level, tournament.level_count, tournament.break_every);
  const isBreak = isBreakLevel &&
                   tournament.break_start_time !== null &&
                   tournament.break_completed_level !== tournament.current_level;

  // Calculate time remaining - handle breaks separately from regular levels
  let timeRemaining = structure.levelMinutes * 60;
  let breakTimeRemaining = 0;

  if (tournament.status === 'running') {
    if (isBreak && tournament.break_start_time) {
      // We're in a break - show break timer
      const breakElapsedResult = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - break_start_time))::INTEGER as elapsed
         FROM tournaments WHERE id = $1`,
        [id]
      );
      const breakElapsed = breakElapsedResult.rows[0]?.elapsed || 0;
      breakTimeRemaining = Math.max(0, (structure.breakMinutes * 60) - breakElapsed);

      // Level timer is paused during break - use the elapsed time before break started
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.level_elapsed_before_break || 0));

      // Check if break timer has expired - if so, end the break and resume the level
      if (breakTimeRemaining <= 0) {
        // Break is over - resume the level timer from where it was paused
        const levelElapsedBeforeBreak = tournament.level_elapsed_before_break || 0;
        await pool.query(
          `UPDATE tournaments 
           SET break_start_time = NULL,
               level_start_time = NOW() - ($2 || ' seconds')::INTERVAL,
               level_elapsed_before_break = 0,
               break_completed_level = $3
           WHERE id = $1`,
          [id, levelElapsedBeforeBreak, tournament.current_level]
        );

        // Refresh tournament data
        const updatedResult = await pool.query(
          'SELECT * FROM tournaments WHERE id = $1',
          [id]
        );
        if (updatedResult.rows.length > 0) {
          tournament = updatedResult.rows[0];
          // Recalculate time remaining for resumed level
          const elapsedResult = await pool.query(
            `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
             FROM tournaments WHERE id = $1`,
            [id]
          );
          const elapsed = elapsedResult.rows[0]?.elapsed || 0;
          timeRemaining = Math.max(0, (structure.levelMinutes * 60) - elapsed);
          breakTimeRemaining = 0;
        }
      }
    } else if (isBreakLevel && !tournament.break_start_time && tournament.level_start_time && tournament.break_completed_level !== tournament.current_level) {
      // Just entered a break level - pause the level timer and start break timer
      // Only start break if break hasn't been completed for this level
      const levelElapsedResult = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
         FROM tournaments WHERE id = $1`,
        [id]
      );
      const levelElapsed = levelElapsedResult.rows[0]?.elapsed || 0;

      await pool.query(
        `UPDATE tournaments 
         SET break_start_time = NOW(),
             level_elapsed_before_break = $2
         WHERE id = $1`,
        [id, levelElapsed]
      );

      // Refresh tournament data
      const updatedResult = await pool.query(
        'SELECT * FROM tournaments WHERE id = $1',
        [id]
      );
      if (updatedResult.rows.length > 0) {
        tournament = updatedResult.rows[0];
      }

      // Set break timer
      breakTimeRemaining = structure.breakMinutes * 60;
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - levelElapsed);
    } else if (tournament.level_start_time && !isBreak) {
      // Normal level (or break level with break skipped) - calculate time remaining
      const elapsedResult = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
         FROM tournaments WHERE id = $1`,
        [id]
      );
      const elapsed = elapsedResult.rows[0]?.elapsed || 0;
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - elapsed);

      // Clear break_start_time if set (but keep break_completed_level to prevent restart)
      if (tournament.break_start_time) {
        await pool.query(
          `UPDATE tournaments 
           SET break_start_time = NULL
           WHERE id = $1`,
          [id]
        );
      }
    }
  } else if (tournament.status === 'paused') {
    // Tournament is paused - use stored elapsed time
    if (isBreak && tournament.break_start_time) {
      // Paused during break
      breakTimeRemaining = Math.max(0, (structure.breakMinutes * 60) - (tournament.elapsed_before_pause || 0));
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.level_elapsed_before_break || 0));
    } else {
      // Paused during normal level
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.elapsed_before_pause || 0));
    }
  }

  // Automatic level advancement when timer expires (only if tournament is running and NOT in break)
  if (tournament.status === 'running' && !isBreak && timeRemaining <= 0 && tournament.level_start_time) {
    // Verify the level hasn't just been advanced
    const timeSinceStartResult = await pool.query(
      `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
       FROM tournaments WHERE id = $1`,
      [id]
    );
    const timeSinceStart = timeSinceStartResult.rows[0]?.elapsed || 0;

    // Only advance if the level has been running for at least the full duration
    if (timeSinceStart >= structure.levelMinutes * 60) {
      // Check if there are more levels available
      if (tournament.current_level < structure.levels.length) {
        // Automatically advance to next level
        await pool.query(
          `UPDATE tournaments 
           SET current_level = current_level + 1, 
               level_start_time = NOW(),
               elapsed_before_pause = 0,
               break_start_time = NULL,
               level_elapsed_before_break = 0
           WHERE id = $1`,
          [id]
        );

        // Refresh tournament data after advancement
        const updatedResult = await pool.query(
          'SELECT * FROM tournaments WHERE id = $1',
          [id]
        );
        if (updatedResult.rows.length > 0) {
          tournament = updatedResult.rows[0];
          // Recalculate time remaining for new level
          timeRemaining = structure.levelMinutes * 60;
          // Recalculate current and next blinds for the new level
          currentBlind = structure.levels[Math.min(tournament.current_level, structure.levels.length) - 1];
          nextBlind = structure.levels[tournament.current_level] || null;
        }
      }
    }
  }

  // Calculate chip distribution
  const chipDistribution = calculateChipDistribution(
    tournament.starting_stack,
    tournament.max_players,
    structure,
    tournament.max_recave
  );

  // Calculate leaderboard
  // Calculate total bounties paid (sum of all bounty amounts from knockouts)
  // Use utility function to ensure integers
  // For PKO tournaments, only immediate rewards (ceil(bounty/2)) were actually paid
  const totalBountiesPaid = knockoutsResult.rows.reduce((sum, ko) => {
    const bounty = getBountyAsInteger(ko.bounty_amount);
    // For PKO, only ceil(bounty/2) was actually collected as immediate reward
    const paidAmount = tournament.type === 'pko' ? Math.ceil(bounty / 2) : bounty;
    return sum + paidAmount;
  }, 0);

  // Sort entries for leaderboard:
  // 1. Active players first (sorted by entry creation time, earliest first = better rank)
  // 2. Eliminated players (sorted by elimination time, most recent elimination = better rank)
  const activePlayers = entries.filter(e => !e.is_eliminated)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const eliminatedPlayers = entries.filter(e => e.is_eliminated)
    .sort((a, b) => new Date(b.eliminated_at || 0) - new Date(a.eliminated_at || 0));

  // Calculate actual bounties collected per player from knockouts table
  // This ensures accuracy and avoids rounding issues from stored bounty_collected field
  // Use utility function to ensure integers
  // For PKO tournaments, only the immediate reward (ceil(bounty/2)) was collected
  const bountiesByEntry = {};
  knockoutsResult.rows.forEach(ko => {
    const eliminatorId = ko.eliminator_entry_id;
    if (eliminatorId) {
      const bounty = getBountyAsInteger(ko.bounty_amount);
      // For PKO, only ceil(bounty/2) was actually collected as immediate reward
      const collectedAmount = tournament.type === 'pko' ? Math.ceil(bounty / 2) : bounty;
      bountiesByEntry[eliminatorId] = (bountiesByEntry[eliminatorId] || 0) + collectedAmount;
    }
  });

  // Calculate ICM payouts if tournament is ended
  let icmPayouts = [];
  if (tournament.status === 'ended') {
    const payoutStructure = tournament.icm_payout_structure || 'standard';
    const totalPlayers = entries.length;

    const entryPrice = parseFloat(tournament.entry_price || 0);

    if (tournament.type === 'icm') {
      // For ICM tournaments: prize pool minus bounties goes to ICM
      const prizePoolAvailable = Math.max(0, totalPrizePool - totalBountiesPaid);
      icmPayouts = calculateICMPayouts(totalPlayers, payoutStructure, prizePoolAvailable, entryPrice);
    } else if (tournament.type === 'ko' || tournament.type === 'pko') {
      // For KO and PKO tournaments: ICM prize pool = total prize pool - bounties actually paid
      // The winner's bounty (never collected) goes to the ICM pool
      const icmPrizePool = Math.max(0, totalPrizePool - totalBountiesPaid);
      icmPayouts = calculateICMPayouts(totalPlayers, payoutStructure, icmPrizePool, entryPrice);
    } else {
      // For Mystery KO and other types: winner takes all (prize pool minus bounties)
      const prizePoolAvailable = Math.max(0, totalPrizePool - totalBountiesPaid);
      icmPayouts = calculateICMPayouts(totalPlayers, 'winner_takes_all', prizePoolAvailable, entryPrice);
    }
  }

  const leaderboard = [...activePlayers, ...eliminatedPlayers].map((entry, index) => {
    const position = index + 1;
    let prize = 0;

    // Calculate prize based on tournament status
    if (tournament.status === 'ended' && icmPayouts.length > 0) {
      // Assign prize based on position (1-based index, so position - 1 for array)
      prize = icmPayouts[position - 1] || 0;
    }
    // For active tournaments, prize is 0 (or could show estimated prizes)

    // Use calculated bounty from knockouts table, fallback to stored value if needed
    const calculatedBounty = bountiesByEntry[entry.id] || 0;
    const bountyCollected = calculatedBounty > 0 ? calculatedBounty : getBountyAsInteger(entry.bounty_collected);

    // Get current bounty for PKO tournaments
    const currentBounty = tournament.type === 'pko' ? getBountyAsInteger(entry.current_bounty || 0) : 0;

    return {
      position,
      entry_id: entry.id,
      player_name: entry.player_name,
      recave_count: entry.recave_count,
      is_eliminated: entry.is_eliminated,
      eliminated_at: entry.eliminated_at,
      bounty_collected: bountyCollected,
      current_bounty: currentBounty,
      prize: prize
    };
  });

  return {
    ...tournament,
    entries,
    knockouts: knockoutsResult.rows,
    chipDistribution,
    blindStructure: {
      levels: structure.levels,
      levelMinutes: structure.levelMinutes,
      breakFrequency: structure.breakFrequency,
      breakMinutes: structure.breakMinutes
    },
    stats: {
      activeEntries,
      totalEntries,
      totalRecaves,
      totalBuyins,
      totalPrizePool,
      averageStack,
      currentBlind,
      nextBlind,
      timeRemaining: isBreak && breakTimeRemaining > 0 ? breakTimeRemaining : timeRemaining,
      levelTimeRemaining: timeRemaining,
      breakTimeRemaining: breakTimeRemaining,
      levelMinutes: structure.levelMinutes,
      isBreak,
      breakMinutes: structure.breakMinutes
    },
    leaderboard: {
      rankings: leaderboard,
      totalBountiesPaid,
      prizePool: totalPrizePool
    }
  };
}
