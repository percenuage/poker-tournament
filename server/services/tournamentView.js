import { pool } from '../db/pool.js';
import { buildStructure, isBreakAtLevel, breakEveryOf } from './blinds.js';
import { buildLeaderboard } from './leaderboard.js';
import { resolvePayoutStructure } from './payouts.js';
import { calculateChipDistribution } from '../utils/chipDistribution.js';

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
    ORDER BY k.created_at DESC
  `, [id]);

  const entries = entriesResult.rows;
  const activeEntries = entries.filter(e => !e.is_eliminated).length;
  const totalEntries = entries.length; // players
  const totalRecaves = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
  const totalBuyins = totalEntries + totalRecaves; // players + rebuys
  const totalPrizePool = totalBuyins * parseFloat(tournament.entry_price);
  const averageStack = activeEntries > 0
    ? Math.floor((totalBuyins * tournament.starting_stack) / activeEntries)
    : tournament.starting_stack;

  const structure = buildStructure(tournament);
  let currentBlind = structure.levels[Math.min(tournament.current_level, structure.levels.length) - 1];
  let nextBlind = structure.levels[tournament.current_level] || null;

  // A break is active on a break level once started, unless already completed for this level
  const isBreakLevel = isBreakAtLevel(tournament.current_level, tournament.level_count, breakEveryOf(tournament));
  const isBreak = isBreakLevel &&
                   tournament.break_start_time !== null &&
                   tournament.break_completed_level !== tournament.current_level;

  let timeRemaining = structure.levelMinutes * 60;
  let breakTimeRemaining = 0;

  if (tournament.status === 'running') {
    if (isBreak && tournament.break_start_time) {
      const breakElapsedResult = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - break_start_time))::INTEGER as elapsed
         FROM tournaments WHERE id = $1`,
        [id]
      );
      const breakElapsed = breakElapsedResult.rows[0]?.elapsed || 0;
      breakTimeRemaining = Math.max(0, (structure.breakMinutes * 60) - breakElapsed);

      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.level_elapsed_before_break || 0));

      // Break expired: resume the level timer where it was paused
      if (breakTimeRemaining <= 0) {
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

        const updatedResult = await pool.query(
          'SELECT * FROM tournaments WHERE id = $1',
          [id]
        );
        if (updatedResult.rows.length > 0) {
          tournament = updatedResult.rows[0];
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
      // Entering a break level: freeze the level timer and start the break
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

      const updatedResult = await pool.query(
        'SELECT * FROM tournaments WHERE id = $1',
        [id]
      );
      if (updatedResult.rows.length > 0) {
        tournament = updatedResult.rows[0];
      }

      breakTimeRemaining = structure.breakMinutes * 60;
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - levelElapsed);
    } else if (tournament.level_start_time && !isBreak) {
      const elapsedResult = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
         FROM tournaments WHERE id = $1`,
        [id]
      );
      const elapsed = elapsedResult.rows[0]?.elapsed || 0;
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - elapsed);

      // Keep break_completed_level so the break doesn't restart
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
    if (isBreak && tournament.break_start_time) {
      breakTimeRemaining = Math.max(0, (structure.breakMinutes * 60) - (tournament.elapsed_before_pause || 0));
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.level_elapsed_before_break || 0));
    } else {
      timeRemaining = Math.max(0, (structure.levelMinutes * 60) - (tournament.elapsed_before_pause || 0));
    }
  }

  // Auto-advance when the level timer expires
  if (tournament.status === 'running' && !isBreak && timeRemaining <= 0 && tournament.level_start_time) {
    const timeSinceStartResult = await pool.query(
      `SELECT EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER as elapsed
       FROM tournaments WHERE id = $1`,
      [id]
    );
    const timeSinceStart = timeSinceStartResult.rows[0]?.elapsed || 0;

    if (timeSinceStart >= structure.levelMinutes * 60) {
      if (tournament.current_level < structure.levels.length) {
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

        const updatedResult = await pool.query(
          'SELECT * FROM tournaments WHERE id = $1',
          [id]
        );
        if (updatedResult.rows.length > 0) {
          tournament = updatedResult.rows[0];
          timeRemaining = structure.levelMinutes * 60;
          currentBlind = structure.levels[Math.min(tournament.current_level, structure.levels.length) - 1];
          nextBlind = structure.levels[tournament.current_level] || null;
        }
      }
    }
  }

  const chipDistribution = calculateChipDistribution(
    tournament.starting_stack,
    tournament.max_players,
    structure,
    tournament.max_recave
  );

  const leaderboard = buildLeaderboard(tournament, entries, knockoutsResult.rows);

  return {
    ...tournament,
    entries,
    knockouts: knockoutsResult.rows,
    chipDistribution,
    payoutStructure: resolvePayoutStructure(tournament),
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
    leaderboard
  };
}
