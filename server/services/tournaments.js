import { pool } from '../db/pool.js';
import { DEFAULT } from '../utils/parameters.js';
import { calculateChipDistribution } from '../utils/chipDistribution.js';
import { calculateStartingStack } from './stack.js';
import { normalizeBlindSettings, generateBlindStructure, formatPlaytime } from './blinds.js';

function parseMaxRecave(value) {
  const parsed = parseInt(value);
  return Number.isNaN(parsed) ? DEFAULT.MAX_RECAVE : Math.max(0, parsed);
}

export async function listTournaments(ownerId) {
  const { rows } = await pool.query(
    'SELECT * FROM tournaments WHERE owner = $1 ORDER BY created_at DESC',
    [ownerId]
  );
  return rows;
}

export async function createTournament(body, ownerId) {
  const { name, max_players, type, entry_price, icm_payout_structure } = body;
  const maxRecave = parseMaxRecave(body.max_recave);
  const startingStack = parseInt(body.starting_stack) || calculateStartingStack(max_players, maxRecave);
  const { startSb, levelCount, levelMinutes, breakEvery, breakMinutes, breaksEnabled, blindSpeed, bbaStartLevel } = normalizeBlindSettings(body);
  const payoutStructure = icm_payout_structure || 'standard';
  // Custom split only applies where a payout structure is chosen (Mystery KO is winner takes all)
  const customPayout = ['icm', 'ko', 'pko'].includes(type) ? body.custom_payout || null : null;

  const { rows } = await pool.query(
    `INSERT INTO tournaments (name, speed, max_players, max_recave, type, entry_price, starting_stack, bba_start_level, icm_payout_structure, owner, start_sb, level_count, level_minutes, break_every, break_minutes, blind_speed, breaks_enabled, custom_payout)
     VALUES ($1, 'normal', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING *`,
    [name, max_players, maxRecave, type, entry_price, startingStack, bbaStartLevel, payoutStructure, ownerId, startSb, levelCount, levelMinutes, breakEvery, breakMinutes, blindSpeed, breaksEnabled, customPayout]
  );
  return rows[0];
}

export function previewTournament(body) {
  const { max_players, entry_price } = body;
  const maxRecave = parseMaxRecave(body.max_recave);
  const startingStack = parseInt(body.starting_stack) || calculateStartingStack(max_players, maxRecave);
  const structure = generateBlindStructure(normalizeBlindSettings(body));

  return {
    startingStack,
    levelMinutes: structure.levelMinutes,
    breakFrequency: structure.breakFrequency,
    breakMinutes: structure.breakMinutes,
    blindLevels: structure.levels,
    chipDistribution: calculateChipDistribution(startingStack, max_players, structure, maxRecave),
    estimatedDuration: formatPlaytime(structure),
    prizePool: (max_players + maxRecave) * entry_price
  };
}

export async function deleteTournament(id) {
  await pool.query('DELETE FROM tournaments WHERE id = $1', [id]);
}
