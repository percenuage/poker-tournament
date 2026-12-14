import { withTournamentLock } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { getInitialBounty } from '../utils/bountyCalculation.js';

const normalizeName = (name) => String(name || '').trim().toLowerCase();
const countRecaves = (entries) => entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);

function assertNotEnded(tournament) {
  if (tournament.status === 'ended') throw httpError(400, 'Tournament is ended');
}

async function getEntry(db, tournamentId, entryId) {
  const { rows } = await db.query(
    'SELECT * FROM entries WHERE id = $1 AND tournament_id = $2',
    [parseInt(entryId, 10), tournamentId]
  );
  if (!rows[0]) throw httpError(404, 'Entry not found');
  return rows[0];
}

async function getEntries(db, tournamentId) {
  const { rows } = await db.query('SELECT * FROM entries WHERE tournament_id = $1', [tournamentId]);
  return rows;
}

export async function addEntry(tournament, playerName) {
  assertNotEnded(tournament);
  return withTournamentLock(tournament.id, async (db) => {
    const entries = await getEntries(db, tournament.id);

    if (entries.some(e => normalizeName(e.player_name) === normalizeName(playerName))) {
      throw httpError(400, 'Player already registered (use re-buy)');
    }
    if (entries.length >= tournament.max_players) {
      throw httpError(400, 'Max players reached');
    }

    const { rows } = await db.query(
      `INSERT INTO entries (tournament_id, player_name, current_bounty)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [tournament.id, playerName, getInitialBounty(tournament)]
    );
    return rows[0];
  });
}

export async function recave(tournament, entryId) {
  assertNotEnded(tournament);
  return withTournamentLock(tournament.id, async (db) => {
    const entries = await getEntries(db, tournament.id);

    const entry = entries.find(e => e.id === parseInt(entryId, 10));
    if (!entry) throw httpError(404, 'Entry not found');
    if (!entry.is_eliminated) throw httpError(400, 'Player is still in the game');
    if (countRecaves(entries) >= (tournament.max_recave || 0)) {
      throw httpError(400, 'Max re-buys reached');
    }

    const { rows } = await db.query(
      `UPDATE entries
       SET is_eliminated = FALSE,
           eliminated_at = NULL,
           recave_count = recave_count + 1,
           last_recave_at = NOW(),
           current_bounty = $2
       WHERE id = $1
       RETURNING *`,
      [entry.id, getInitialBounty(tournament)]
    );
    return rows[0];
  });
}

export async function cancelRecave(tournament, entryId) {
  assertNotEnded(tournament);
  return withTournamentLock(tournament.id, async (db) => {
    const entry = await getEntry(db, tournament.id, entryId);

    if (!entry.recave_count || entry.recave_count < 1) throw httpError(400, 'No re-buy to cancel');
    if (entry.is_eliminated) throw httpError(400, 'Player was eliminated since the re-buy');
    if (!entry.last_recave_at) throw httpError(400, 'This re-buy cannot be cancelled');

    // Any knockout (as eliminator or eliminated) since the re-buy blocks the cancellation
    const koSince = await db.query(
      `SELECT 1 FROM knockouts
       WHERE tournament_id = $1
         AND (eliminator_entry_id = $2 OR eliminated_entry_id = $2)
         AND created_at > $3
       LIMIT 1`,
      [tournament.id, entry.id, entry.last_recave_at]
    );
    if (koSince.rows.length > 0) throw httpError(400, 'Player has knockouts since the re-buy');

    // Last elimination restores eliminated_at and the PKO bounty
    const lastKoResult = await db.query(
      `SELECT created_at, bounty_amount FROM knockouts
       WHERE tournament_id = $1 AND eliminated_entry_id = $2
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [tournament.id, entry.id]
    );
    const lastKo = lastKoResult.rows[0];
    const restoredBounty = tournament.type === 'pko' && lastKo
      ? parseFloat(lastKo.bounty_amount || 0)
      : 0;

    const { rows } = await db.query(
      `UPDATE entries
       SET is_eliminated = TRUE,
           eliminated_at = COALESCE($2, NOW()),
           recave_count = recave_count - 1,
           last_recave_at = NULL,
           current_bounty = $3
       WHERE id = $1
       RETURNING *`,
      [entry.id, lastKo ? lastKo.created_at : null, restoredBounty]
    );
    return rows[0];
  });
}

export async function removeEntry(tournament, entryId) {
  assertNotEnded(tournament);
  return withTournamentLock(tournament.id, async (db) => {
    const entry = await getEntry(db, tournament.id, entryId);

    const ko = await db.query(
      `SELECT 1 FROM knockouts
       WHERE tournament_id = $1 AND (eliminator_entry_id = $2 OR eliminated_entry_id = $2)
       LIMIT 1`,
      [tournament.id, entry.id]
    );
    if (ko.rows.length > 0) throw httpError(400, 'Player has knockouts and cannot be removed');

    await db.query('DELETE FROM entries WHERE id = $1', [entry.id]);
  });
}
