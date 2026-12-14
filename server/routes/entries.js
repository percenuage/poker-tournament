import { Router } from 'express';
import { verifyToken, verifyTournamentOwner } from '../middleware/auth.js';
import { loadTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { httpError } from '../utils/httpError.js';
import { addEntry, recave, cancelRecave, removeEntry } from '../services/entries.js';

// Mounted on /api/tournaments/:id/entries
const router = Router({ mergeParams: true });
router.use(verifyToken, verifyTournamentOwner, loadTournament);

router.post('/', asyncHandler(async (req, res) => {
  const playerName = String(req.body.player_name || '').trim();
  if (!playerName) throw httpError(400, 'Player name is required');
  res.json(await addEntry(req.tournament, playerName));
}));

router.post('/:entryId/recave', asyncHandler(async (req, res) => {
  res.json(await recave(req.tournament, req.params.entryId));
}));

router.delete('/:entryId/recave', asyncHandler(async (req, res) => {
  res.json(await cancelRecave(req.tournament, req.params.entryId));
}));

router.delete('/:entryId', asyncHandler(async (req, res) => {
  await removeEntry(req.tournament, req.params.entryId);
  res.json({ success: true });
}));

export default router;
