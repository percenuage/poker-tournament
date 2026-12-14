import { Router } from 'express';
import { verifyToken, verifyTournamentOwner } from '../middleware/auth.js';
import { loadTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { httpError } from '../utils/httpError.js';
import { requireString, requireInt, requireNumber, requireOneOf } from '../utils/validate.js';
import { TOURNAMENT_TYPES, TOURNAMENT_STATUSES, PAYOUT_STRUCTURES, MAX_PLAYERS_LIMIT } from '../utils/parameters.js';
import { listTournaments, createTournament, previewTournament, deleteTournament } from '../services/tournaments.js';
import { parseCustomPayout } from '../services/payouts.js';
import { getTournamentView } from '../services/tournamentView.js';
import { setStatus, skipBreak, nextLevel } from '../services/timer.js';
import { buildTournamentSummary } from '../services/tournamentSummary.js';

const router = Router();
const owner = [verifyToken, verifyTournamentOwner];

const parseMaxPlayers = (value) => requireInt(value, 'max_players', { min: 2, max: MAX_PLAYERS_LIMIT });

function optionalBoolean(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw httpError(400, `${field} must be a boolean`);
  return value;
}

// Normalized "xx:yy:zz" string, or null when empty
function optionalCustomPayout(value) {
  if (value == null || String(value).trim() === '') return null;
  const parts = parseCustomPayout(value);
  if (!parts) throw httpError(400, "custom_payout must be 2 to 10 numbers from 1 to 99 separated by ':' with a total of 100");
  return parts.join(':');
}

// Blind settings are normalized (with defaults) by the service
function validateTournament(body) {
  const payout = body.icm_payout_structure;
  return {
    ...body,
    breaks_enabled: optionalBoolean(body.breaks_enabled, 'breaks_enabled'),
    custom_payout: optionalCustomPayout(body.custom_payout),
    name: requireString(body.name, 'name'),
    max_players: parseMaxPlayers(body.max_players),
    type: requireOneOf(body.type, 'type', TOURNAMENT_TYPES),
    entry_price: requireNumber(body.entry_price, 'entry_price', { min: 0 }),
    icm_payout_structure: payout == null || payout === '' ? undefined : requireOneOf(payout, 'icm_payout_structure', PAYOUT_STRUCTURES)
  };
}

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  res.json(await listTournaments(req.user.uid));
}));

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  res.json(await createTournament(validateTournament(req.body), req.user.uid));
}));

// Called while the form is being filled: entry_price may still be empty
router.post('/preview', (req, res) => {
  res.json(previewTournament({
    ...req.body,
    max_players: parseMaxPlayers(req.body.max_players),
    entry_price: Number(req.body.entry_price) || 0,
    breaks_enabled: optionalBoolean(req.body.breaks_enabled, 'breaks_enabled')
  }));
});

const sendView = asyncHandler(async (req, res) => {
  const view = await getTournamentView(req.params.id);
  if (!view) throw httpError(404, 'Tournament not found');
  res.json(view);
});

router.get('/:id/public', sendView);
router.get('/:id', ...owner, sendView);

router.patch('/:id/status', ...owner, loadTournament, asyncHandler(async (req, res) => {
  const status = requireOneOf(req.body.status, 'status', TOURNAMENT_STATUSES);
  res.json(await setStatus(req.tournament, status));
}));

router.patch('/:id/skip-break', ...owner, loadTournament, asyncHandler(async (req, res) => {
  await skipBreak(req.tournament);
  res.json({ success: true });
}));

router.patch('/:id/next-level', ...owner, asyncHandler(async (req, res) => {
  res.json(await nextLevel(req.params.id));
}));

router.get('/:id/summary', ...owner, loadTournament, asyncHandler(async (req, res) => {
  const summary = await buildTournamentSummary(req.tournament);
  const fileName = req.tournament.name.replace(/[^a-z0-9]/gi, '_');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tournament-${fileName}-summary.txt"`);
  res.send(summary);
}));

router.delete('/:id', ...owner, asyncHandler(async (req, res) => {
  await deleteTournament(req.params.id);
  res.json({ success: true });
}));

export default router;
