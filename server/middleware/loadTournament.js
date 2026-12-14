import { pool } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { asyncHandler } from './errors.js';

export const loadTournament = asyncHandler(async (req, res, next) => {
  const { rows } = await pool.query('SELECT * FROM tournaments WHERE id = $1', [req.params.id]);
  if (!rows[0]) throw httpError(404, 'Tournament not found');
  req.tournament = rows[0];
  next();
});
