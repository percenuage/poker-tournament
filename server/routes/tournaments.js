import { Router } from 'express';
import { verifyToken, verifyTournamentOwner } from '../middleware/auth.js';
import { loadTournament } from '../middleware/loadTournament.js';
import { asyncHandler } from '../middleware/errors.js';
import { httpError } from '../utils/httpError.js';
import { listTournaments, createTournament, previewTournament, deleteTournament } from '../services/tournaments.js';
import { getTournamentView } from '../services/tournamentView.js';
import { setStatus, skipBreak, nextLevel } from '../services/timer.js';
import { buildTournamentSummary } from '../services/tournamentSummary.js';

const router = Router();
const owner = [verifyToken, verifyTournamentOwner];

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  res.json(await listTournaments(req.user.uid));
}));

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  res.json(await createTournament(req.body, req.user.uid));
}));

router.post('/preview', (req, res) => {
  res.json(previewTournament(req.body));
});

const sendView = asyncHandler(async (req, res) => {
  const view = await getTournamentView(req.params.id);
  if (!view) throw httpError(404, 'Tournament not found');
  res.json(view);
});

router.get('/:id/public', sendView);
router.get('/:id', ...owner, sendView);

router.patch('/:id/status', ...owner, loadTournament, asyncHandler(async (req, res) => {
  res.json(await setStatus(req.tournament, req.body.status));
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
