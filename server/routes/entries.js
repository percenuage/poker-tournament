import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { loadOwnedTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireString } from '../utils/validate.js';
import { addEntry, recave, cancelRecave, removeEntry } from '../services/entries.js';

// Mounted on /api/tournaments/:id/entries
const router = Router({ mergeParams: true });
router.use(verifyToken, loadOwnedTournament);

router.post('/', asyncHandler(async (req, res) => {
  const playerName = requireString(req.body.player_name, 'Player name', 50);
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
