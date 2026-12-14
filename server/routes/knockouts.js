import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { loadOwnedTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireInt, optionalInt } from '../utils/validate.js';
import { recordKnockout } from '../services/knockouts.js';

// Mounted on /api/tournaments/:id/knockouts
const router = Router({ mergeParams: true });
router.use(verifyToken, loadOwnedTournament);

router.post('/', asyncHandler(async (req, res) => {
  res.json(await recordKnockout(req.tournament, {
    eliminated_entry_id: requireInt(req.body.eliminated_entry_id, 'eliminated_entry_id', { min: 1 }),
    eliminator_entry_id: optionalInt(req.body.eliminator_entry_id, 'eliminator_entry_id', { min: 1 })
  }));
}));

export default router;
