import { pool } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { asyncHandler } from './errors.js';

// Must run after verifyToken: sets req.tournament if the user owns it
export const loadOwnedTournament = asyncHandler(async (req, res, next) => {
  if (!req.user?.uid) throw httpError(401, 'Unauthorized');
  const { rows } = await pool.query('SELECT * FROM tournaments WHERE id = $1', [req.params.id]);
  if (!rows[0]) throw httpError(404, 'Tournament not found');
  if (rows[0].owner !== req.user.uid) throw httpError(403, 'Forbidden. You do not own this tournament.');
  req.tournament = rows[0];
  next();
});
