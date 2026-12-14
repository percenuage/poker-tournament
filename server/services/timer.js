import { withTournamentLock } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { isBreakAtLevel, breakEveryOf } from './blinds.js';

export function setStatus(id, status) {
  return withTournamentLock(id, (db, tournament) => applyStatus(db, tournament, status));
}

async function applyStatus(db, tournament, status) {
  const { id } = tournament;
  const isBreak = isBreakAtLevel(tournament.current_level, tournament.level_count, breakEveryOf(tournament));
  let updateQuery;
  let params = [status, id];

  if (status === 'running') {
    if (tournament.status === 'paused') {
      // Resume: shift the start time back by the elapsed seconds saved at pause
      const column = isBreak && tournament.break_start_time ? 'break_start_time' : 'level_start_time';
      updateQuery = `
        UPDATE tournaments
        SET status = $1,
            ${column} = NOW() - ($3 || ' seconds')::INTERVAL,
            elapsed_before_pause = 0
        WHERE id = $2
        RETURNING *
      `;
      params = [status, id, tournament.elapsed_before_pause || 0];
    } else {
      updateQuery = `
        UPDATE tournaments
        SET status = $1,
            level_start_time = NOW(),
            elapsed_before_pause = 0,
            break_start_time = NULL,
            level_elapsed_before_break = 0,
            break_completed_level = NULL
        WHERE id = $2
        RETURNING *
      `;
    }
  } else if (status === 'paused') {
    const isRunning = tournament.status === 'running';
    let elapsedFrom = null;
    if (isBreak && tournament.break_start_time && isRunning) {
      elapsedFrom = 'break_start_time';
    } else if (tournament.level_start_time && isRunning) {
      elapsedFrom = 'level_start_time';
    }
    // Without a running timer, keep the existing elapsed_before_pause
    const elapsedSet = elapsedFrom
      ? `elapsed_before_pause = EXTRACT(EPOCH FROM (NOW() - ${elapsedFrom}))::INTEGER,`
      : '';
    updateQuery = `
      UPDATE tournaments
      SET status = $1,
          ${elapsedSet}
          pause_time = NOW()
      WHERE id = $2
      RETURNING *
    `;
  } else {
    updateQuery = 'UPDATE tournaments SET status = $1 WHERE id = $2 RETURNING *';
  }

  const { rows } = await db.query(updateQuery, params);
  return rows[0];
}

export function skipBreak(id) {
  return withTournamentLock(id, async (db, tournament) => {
    if (!tournament.break_start_time) {
      throw httpError(400, 'Not currently in a break');
    }
    // Resume the level timer where it was frozen; break_completed_level prevents the break from restarting
    await db.query(
      `UPDATE tournaments
       SET break_start_time = NULL,
           level_start_time = NOW() - ($2 || ' seconds')::INTERVAL,
           level_elapsed_before_break = 0,
           break_completed_level = $3
       WHERE id = $1`,
      [tournament.id, tournament.level_elapsed_before_break || 0, tournament.current_level]
    );
  });
}

export async function nextLevel(id) {
  const { rows } = await withTournamentLock(id, (db) => db.query(
    `UPDATE tournaments
     SET current_level = LEAST(current_level + 1, level_count),
         level_start_time = NOW(),
         elapsed_before_pause = 0,
         break_start_time = NULL,
         level_elapsed_before_break = 0
     WHERE id = $1
     RETURNING *`,
    [id]
  ));
  return rows[0];
}
