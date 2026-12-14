import { Router } from 'express';
import { verifyToken, verifyTournamentOwner } from '../middleware/auth.js';
import { loadTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { recordKnockout } from '../services/knockouts.js';

// Mounted on /api/tournaments/:id/knockouts
const router = Router({ mergeParams: true });
router.use(verifyToken, verifyTournamentOwner, loadTournament);

router.post('/', asyncHandler(async (req, res) => {
  res.json(await recordKnockout(req.tournament, req.body));
}));

export default router;
