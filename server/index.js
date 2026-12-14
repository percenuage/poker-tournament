import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import 'dotenv/config'
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { pool } from './db/pool.js';
import { calculateStartingStack } from './services/stack.js';
import { normalizeBlindSettings, generateBlindStructure, isBreakAtLevel, formatPlaytime } from './services/blinds.js';
import { calculateICMPayouts } from './services/payouts.js';
import { getTournamentView } from './services/tournamentView.js';
import { calculateChipDistribution } from './utils/chipDistribution.js';
import { buildSummaryText } from './utils/summary.js';
import { calculateBountyAmount, getBountyAsInteger } from './utils/bountyCalculation.js';
import { verifyToken, verifyTournamentOwner } from './middleware/auth.js';
import { DEFAULT } from './utils/parameters.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(morgan('dev'));
app.use(cors());
app.use(express.json());

// Make pool available to middleware
app.set('db', pool);

const normalizeName = (name) => String(name || '').trim().toLowerCase();

// Total de recaves utilisées dans le tournoi
const countRecaves = (entries) => entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);

// Prime de départ d'une entrée (PKO uniquement)
function getInitialBounty(tournament) {
  return tournament.type === 'pko' ? Math.ceil(parseFloat(tournament.entry_price) / 2) : 0;
}

// Initialize database
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS tournaments (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        speed VARCHAR(20) NOT NULL DEFAULT 'normal',
        max_players INTEGER NOT NULL DEFAULT 10,
        max_reentries INTEGER NOT NULL DEFAULT 1,
        type VARCHAR(20) NOT NULL DEFAULT 'icm',
        entry_price DECIMAL(10,2) NOT NULL DEFAULT 10.00,
        starting_stack INTEGER NOT NULL DEFAULT 10000,
        starting_blind_depth INTEGER NOT NULL DEFAULT 50,
        blind_increase_rate DECIMAL(5,2) NOT NULL DEFAULT 1.25,
        bba_start_level INTEGER NOT NULL DEFAULT 6,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        current_level INTEGER NOT NULL DEFAULT 1,
        level_start_time TIMESTAMP,
        pause_time TIMESTAMP,
        elapsed_before_pause INTEGER DEFAULT 0,
        break_start_time TIMESTAMP,
        level_elapsed_before_break INTEGER DEFAULT 0,
        break_completed_level INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS entries (
        id SERIAL PRIMARY KEY,
        tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
        player_name VARCHAR(255) NOT NULL,
        entry_number INTEGER NOT NULL DEFAULT 1,
        is_eliminated BOOLEAN DEFAULT FALSE,
        eliminated_at TIMESTAMP,
        bounty_collected DECIMAL(10,2) DEFAULT 0,
        current_bounty DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS knockouts (
        id SERIAL PRIMARY KEY,
        tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
        eliminator_entry_id INTEGER REFERENCES entries(id),
        eliminated_entry_id INTEGER REFERENCES entries(id),
        bounty_amount DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      
      -- Add columns if they don't exist (for existing databases)
      DO \$\$ 
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'starting_blind_depth'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN starting_blind_depth INTEGER NOT NULL DEFAULT 50;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'blind_increase_rate'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN blind_increase_rate DECIMAL(5,2) NOT NULL DEFAULT 1.25;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'bba_start_level'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN bba_start_level INTEGER NOT NULL DEFAULT 6;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'start_sb'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN start_sb INTEGER NOT NULL DEFAULT 25;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'level_count'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN level_count INTEGER NOT NULL DEFAULT 15;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'level_minutes'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN level_minutes INTEGER NOT NULL DEFAULT 20;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'break_every'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN break_every INTEGER NOT NULL DEFAULT 3;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'break_minutes'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN break_minutes INTEGER NOT NULL DEFAULT 10;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'break_start_time'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN break_start_time TIMESTAMP;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'level_elapsed_before_break'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN level_elapsed_before_break INTEGER DEFAULT 0;
        END IF;
        
        -- Migrate break_completed_at to break_completed_level if it exists
        IF EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'break_completed_at'
        ) THEN
          -- If break_completed_at exists, we need to migrate it
          -- For existing data, set break_completed_level to current_level if break_completed_at is set
          UPDATE tournaments 
          SET break_completed_level = current_level 
          WHERE break_completed_at IS NOT NULL AND break_completed_level IS NULL;
          
          ALTER TABLE tournaments DROP COLUMN break_completed_at;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'break_completed_level'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN break_completed_level INTEGER;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'icm_payout_percentage'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN icm_payout_percentage INTEGER NOT NULL DEFAULT 20;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'icm_payout_structure'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN icm_payout_structure VARCHAR(20) NOT NULL DEFAULT 'standard';
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'tournaments' AND column_name = 'owner'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN owner VARCHAR(255);
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'entries' AND column_name = 'current_bounty'
        ) THEN
          ALTER TABLE entries ADD COLUMN current_bounty DECIMAL(10,2) DEFAULT 0;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'blind_speed'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN blind_speed VARCHAR(20) NOT NULL DEFAULT 'medium';
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'tournaments' AND column_name = 'max_recave'
        ) THEN
          ALTER TABLE tournaments ADD COLUMN max_recave INTEGER NOT NULL DEFAULT 1;
          UPDATE tournaments SET max_recave = max_players * max_reentries;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'entries' AND column_name = 'recave_count'
        ) THEN
          ALTER TABLE entries ADD COLUMN recave_count INTEGER NOT NULL DEFAULT 0;
        END IF;
        
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'entries' AND column_name = 'last_recave_at'
        ) THEN
          ALTER TABLE entries ADD COLUMN last_recave_at TIMESTAMP;
        END IF;
      END \$\$;
  
    `);
    console.log('Database initialized');
  } finally {
    client.release();
  }
}

// API Routes

// Get all tournaments (protected - only returns user's tournaments)
app.get('/api/tournaments', verifyToken, async (req, res) => {
  try {
    const userId = req.user.uid;
    const result = await pool.query(
      'SELECT * FROM tournaments WHERE owner = $1 ORDER BY created_at DESC',
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

async function sendTournamentView(req, res) {
  try {
    const view = await getTournamentView(req.params.id);
    if (!view) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    res.json(view);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
}

app.get('/api/tournaments/:id/public', sendTournamentView);
app.get('/api/tournaments/:id', verifyToken, verifyTournamentOwner, sendTournamentView);

// Create tournament (protected - requires authentication)
app.post('/api/tournaments', verifyToken, async (req, res) => {
  try {
    const { name, max_players, type, entry_price, icm_payout_structure } = req.body;
    const parsedRecave = parseInt(req.body.max_recave);
    const maxRecave = Number.isNaN(parsedRecave) ? DEFAULT.MAX_RECAVE : Math.max(0, parsedRecave);
    const userId = req.user.uid;

    const startingStack = parseInt(req.body.starting_stack) || calculateStartingStack(max_players, maxRecave);
    const { startSb, levelCount, levelMinutes, breakEvery, breakMinutes, blindSpeed, bbaStartLevel } = normalizeBlindSettings(req.body);
    const payoutStructure = icm_payout_structure || 'standard'; // Default to standard structure

    const result = await pool.query(
      `INSERT INTO tournaments (name, speed, max_players, max_recave, type, entry_price, starting_stack, bba_start_level, icm_payout_structure, owner, start_sb, level_count, level_minutes, break_every, break_minutes, blind_speed)
       VALUES ($1, 'normal', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [name, max_players, maxRecave, type, entry_price, startingStack, bbaStartLevel, payoutStructure, userId, startSb, levelCount, levelMinutes, breakEvery, breakMinutes, blindSpeed]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get tournament config preview
app.post('/api/tournaments/preview', (req, res) => {
  const { max_players, entry_price } = req.body;
  const parsedRecave = parseInt(req.body.max_recave);
  const maxRecave = Number.isNaN(parsedRecave) ? DEFAULT.MAX_RECAVE : Math.max(0, parsedRecave);

  const startingStack = parseInt(req.body.starting_stack) || calculateStartingStack(max_players, maxRecave);
  const structure = generateBlindStructure(normalizeBlindSettings(req.body));
  const chipDistribution = calculateChipDistribution(startingStack, max_players, structure, maxRecave);

  // Calculate max possible entries for prize pool
  const maxPossibleEntries = max_players + maxRecave;

  res.json({
    startingStack,
    levelMinutes: structure.levelMinutes,
    breakFrequency: structure.breakFrequency,
    breakMinutes: structure.breakMinutes,
    blindLevels: structure.levels,
    chipDistribution,
    estimatedDuration: formatPlaytime(structure),
    prizePool: maxPossibleEntries * entry_price
  });
});

// Update tournament status (protected - owner only)
app.patch('/api/tournaments/:id/status', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const tournament = await pool.query('SELECT * FROM tournaments WHERE id = $1', [id]);
    if (tournament.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const current = tournament.rows[0];
    let updateQuery = '';
    let params = [];

    if (status === 'running') {
      if (current.status === 'paused') {
        // Resume from pause
        // Check if we're resuming during a break or regular level
        const isBreak = isBreakAtLevel(current.current_level, current.level_count, current.break_every);

        if (isBreak && current.break_start_time) {
          // Resuming during a break - restore break timer
          const breakElapsedSeconds = current.elapsed_before_pause || 0;
          updateQuery = `
            UPDATE tournaments 
            SET status = $1, 
                break_start_time = NOW() - ($3 || ' seconds')::INTERVAL,
                elapsed_before_pause = 0
            WHERE id = $2
            RETURNING *
          `;
          params = [status, id, breakElapsedSeconds];
        } else {
          // Resuming during a regular level - restore level timer
          const elapsedSeconds = current.elapsed_before_pause || 0;
          updateQuery = `
            UPDATE tournaments 
            SET status = $1, 
                level_start_time = NOW() - ($3 || ' seconds')::INTERVAL,
                elapsed_before_pause = 0
            WHERE id = $2
            RETURNING *
          `;
          params = [status, id, elapsedSeconds];
        }
      } else {
        // Fresh start
        updateQuery = `
          UPDATE tournaments 
          SET status = $1, 
              level_start_time = NOW(), 
              elapsed_before_pause = 0,
              break_start_time = NULL,
              level_elapsed_before_break = 0,
              break_completed_level = NULL
          WHERE id = $2
          RETURNING *
        `;
        params = [status, id];
      }
    } else if (status === 'paused') {
      // Calculate elapsed time before pause (in seconds)
      // Handle breaks separately from regular levels
      const isBreak = isBreakAtLevel(current.current_level, current.level_count, current.break_every);

      if (isBreak && current.break_start_time && current.status === 'running') {
        // Pausing during a break - save break elapsed time
        updateQuery = `
          UPDATE tournaments 
          SET status = $1, 
              elapsed_before_pause = EXTRACT(EPOCH FROM (NOW() - break_start_time))::INTEGER,
              pause_time = NOW()
          WHERE id = $2
          RETURNING *
        `;
      } else if (current.level_start_time && current.status === 'running') {
        // Pausing during a regular level
        updateQuery = `
          UPDATE tournaments 
          SET status = $1, 
              elapsed_before_pause = EXTRACT(EPOCH FROM (NOW() - level_start_time))::INTEGER,
              pause_time = NOW()
          WHERE id = $2
          RETURNING *
        `;
      } else {
        // If no start time, keep existing elapsed_before_pause
        updateQuery = `
          UPDATE tournaments 
          SET status = $1, 
              pause_time = NOW()
          WHERE id = $2
          RETURNING *
        `;
      }
      params = [status, id];
    } else {
      updateQuery = 'UPDATE tournaments SET status = $1 WHERE id = $2 RETURNING *';
      params = [status, id];
    }

    const result = await pool.query(updateQuery, params);
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Skip break (end break and resume level timer) (protected - owner only)
app.patch('/api/tournaments/:id/skip-break', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;

    // Get tournament to check if in break and get elapsed time
    const tournamentResult = await pool.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = tournamentResult.rows[0];

    // Check if actually in a break
    if (!tournament.break_start_time) {
      return res.status(400).json({ error: 'Not currently in a break' });
    }

    const levelElapsedBeforeBreak = tournament.level_elapsed_before_break || 0;

    // End break and resume level timer from where it was paused
    // Mark break as completed for this level so it doesn't restart
    await pool.query(
      `UPDATE tournaments 
       SET break_start_time = NULL,
           level_start_time = NOW() - ($2 || ' seconds')::INTERVAL,
           level_elapsed_before_break = 0,
           break_completed_level = $3
       WHERE id = $1`,
      [id, levelElapsedBeforeBreak, tournament.current_level]
    );

    // Return success - client will refresh to get updated tournament data
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Advance to next level (protected - owner only)
app.patch('/api/tournaments/:id/next-level', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE tournaments 
           SET current_level = LEAST(current_level + 1, level_count), 
           level_start_time = NOW(),
           elapsed_before_pause = 0,
           break_start_time = NULL,
           level_elapsed_before_break = 0
       WHERE id = $1
       RETURNING *`,
      [id]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/tournaments/:id/entries', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const playerName = String(req.body.player_name || '').trim();
    if (!playerName) {
      return res.status(400).json({ error: 'Player name is required' });
    }

    const tournamentResult = await pool.query('SELECT * FROM tournaments WHERE id = $1', [id]);
    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    const tournament = tournamentResult.rows[0];

    if (tournament.status === 'ended') {
      return res.status(400).json({ error: 'Tournament is ended' });
    }

    const entriesResult = await pool.query('SELECT * FROM entries WHERE tournament_id = $1', [id]);
    const entries = entriesResult.rows;

    if (entries.some(e => normalizeName(e.player_name) === normalizeName(playerName))) {
      return res.status(400).json({ error: 'Player already registered (use re-buy)' });
    }
    if (entries.length >= tournament.max_players) {
      return res.status(400).json({ error: 'Max players reached' });
    }

    const result = await pool.query(
      `INSERT INTO entries (tournament_id, player_name, current_bounty)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [id, playerName, getInitialBounty(tournament)]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/tournaments/:id/entries/:entryId/recave', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id, entryId } = req.params;

    const tournamentResult = await pool.query('SELECT * FROM tournaments WHERE id = $1', [id]);
    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    const tournament = tournamentResult.rows[0];

    if (tournament.status === 'ended') {
      return res.status(400).json({ error: 'Tournament is ended' });
    }

    const entriesResult = await pool.query('SELECT * FROM entries WHERE tournament_id = $1', [id]);
    const entries = entriesResult.rows;

    const entry = entries.find(e => e.id === parseInt(entryId, 10));
    if (!entry) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    if (!entry.is_eliminated) {
      return res.status(400).json({ error: 'Player is still in the game' });
    }
    if (countRecaves(entries) >= (tournament.max_recave || 0)) {
      return res.status(400).json({ error: 'Max re-buys reached' });
    }

    const result = await pool.query(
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

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.delete('/api/tournaments/:id/entries/:entryId/recave', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id, entryId } = req.params;

    const tournamentResult = await pool.query('SELECT * FROM tournaments WHERE id = $1', [id]);
    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    const tournament = tournamentResult.rows[0];

    if (tournament.status === 'ended') {
      return res.status(400).json({ error: 'Tournament is ended' });
    }

    const entryResult = await pool.query(
      'SELECT * FROM entries WHERE id = $1 AND tournament_id = $2',
      [parseInt(entryId, 10), id]
    );
    if (entryResult.rows.length === 0) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    const entry = entryResult.rows[0];

    if (!entry.recave_count || entry.recave_count < 1) {
      return res.status(400).json({ error: 'No re-buy to cancel' });
    }
    if (entry.is_eliminated) {
      return res.status(400).json({ error: 'Player was eliminated since the re-buy' });
    }
    if (!entry.last_recave_at) {
      return res.status(400).json({ error: 'This re-buy cannot be cancelled' });
    }

    // Une élimination (comme tueur ou comme victime) depuis la recave bloque l'annulation
    const koSinceResult = await pool.query(
      `SELECT 1 FROM knockouts
       WHERE tournament_id = $1
         AND (eliminator_entry_id = $2 OR eliminated_entry_id = $2)
         AND created_at > $3
       LIMIT 1`,
      [id, entry.id, entry.last_recave_at]
    );
    if (koSinceResult.rows.length > 0) {
      return res.status(400).json({ error: 'Player has knockouts since the re-buy' });
    }

    // Dernière élimination du joueur : sert à restaurer l'heure d'élimination et la prime (PKO)
    const lastKoResult = await pool.query(
      `SELECT created_at, bounty_amount FROM knockouts
       WHERE tournament_id = $1 AND eliminated_entry_id = $2
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [id, entry.id]
    );
    const lastKo = lastKoResult.rows[0];

    const restoredBounty = tournament.type === 'pko' && lastKo
      ? parseFloat(lastKo.bounty_amount || 0)
      : 0;

    const result = await pool.query(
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

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.delete('/api/tournaments/:id/entries/:entryId', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id, entryId } = req.params;

    const tournamentResult = await pool.query('SELECT * FROM tournaments WHERE id = $1', [id]);
    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    if (tournamentResult.rows[0].status === 'ended') {
      return res.status(400).json({ error: 'Tournament is ended' });
    }

    const entryResult = await pool.query(
      'SELECT * FROM entries WHERE id = $1 AND tournament_id = $2',
      [parseInt(entryId, 10), id]
    );
    if (entryResult.rows.length === 0) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    const entry = entryResult.rows[0];

    const koResult = await pool.query(
      `SELECT 1 FROM knockouts
       WHERE tournament_id = $1 AND (eliminator_entry_id = $2 OR eliminated_entry_id = $2)
       LIMIT 1`,
      [id, entry.id]
    );
    if (koResult.rows.length > 0) {
      return res.status(400).json({ error: 'Player has knockouts and cannot be removed' });
    }

    await pool.query('DELETE FROM entries WHERE id = $1', [entry.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Record knockout (protected - owner only)
app.post('/api/tournaments/:id/knockouts', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const { eliminator_entry_id, eliminated_entry_id } = req.body;

    // Get tournament type for bounty calculation
    const tournamentResult = await pool.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );
    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    const tournament = tournamentResult.rows[0];
    const isICM = tournament.type === 'icm';

    // En KO / PKO / Mystery KO, l'éliminateur est obligatoire. En ICM, le joueur est simplement éliminé.
    if (!isICM && !eliminator_entry_id) {
      return res.status(400).json({ error: 'Eliminator is required' });
    }
    if (eliminator_entry_id && String(eliminator_entry_id) === String(eliminated_entry_id)) {
      return res.status(400).json({ error: 'A player cannot eliminate himself' });
    }

    // Get eliminated entry to check current bounty (for PKO mode)
    const eliminatedEntryResult = await pool.query(
      'SELECT * FROM entries WHERE id = $1 AND tournament_id = $2',
      [eliminated_entry_id, id]
    );

    if (eliminatedEntryResult.rows.length === 0) {
      return res.status(404).json({ error: 'Eliminated entry not found' });
    }

    const eliminatedEntry = eliminatedEntryResult.rows[0];
    if (eliminatedEntry.is_eliminated) {
      return res.status(400).json({ error: 'Player is already eliminated' });
    }
    const entryPrice = parseFloat(tournament.entry_price);

    let bountyAmount = 0;
    let immediateReward = 0;
    let bountyIncrease = 0;

    if (tournament.type === 'pko') {
      // PKO mode: Progressive Knockout
      // Get the eliminated player's current bounty
      const eliminatedBounty = parseFloat(eliminatedEntry.current_bounty || 0);

      // If eliminated player has no bounty yet, initialize it to ceil(entry_price / 2)
      const playerBounty = eliminatedBounty > 0 ? eliminatedBounty : Math.ceil(entryPrice / 2);

      // Calculate immediate reward: ceil(playerBounty / 2)
      immediateReward = Math.ceil(playerBounty / 2);

      // Calculate bounty increase: playerBounty - immediateReward
      bountyIncrease = playerBounty - immediateReward;

      // Total bounty amount for tracking
      bountyAmount = playerBounty;

      // Get eliminator's current entry
      const eliminatorEntryResult = await pool.query(
        'SELECT * FROM entries WHERE id = $1',
        [eliminator_entry_id]
      );

      if (eliminatorEntryResult.rows.length === 0) {
        return res.status(404).json({ error: 'Eliminator entry not found' });
      }

      const eliminatorEntry = eliminatorEntryResult.rows[0];
      const eliminatorCurrentBounty = parseFloat(eliminatorEntry.current_bounty || 0);

      // Initialize eliminator's bounty if needed
      const eliminatorBounty = eliminatorCurrentBounty > 0 ? eliminatorCurrentBounty : Math.ceil(entryPrice / 2);

      // Update eliminator: add immediate reward to bounty_collected, add bounty increase to current_bounty
      await pool.query(
        'UPDATE entries SET bounty_collected = bounty_collected + $1, current_bounty = $2 WHERE id = $3',
        [immediateReward, eliminatorBounty + bountyIncrease, eliminator_entry_id]
      );
    } else {
      // Standard KO or Mystery KO mode
      bountyAmount = isICM ? 0 : calculateBountyAmount(entryPrice, tournament.type);

      // Update bounty collected for eliminator
      if (bountyAmount > 0 && eliminator_entry_id) {
        await pool.query(
          'UPDATE entries SET bounty_collected = bounty_collected + $1 WHERE id = $2',
          [bountyAmount, eliminator_entry_id]
        );
      }
    }

    // Mark entry as eliminated
    await pool.query(
      'UPDATE entries SET is_eliminated = TRUE, eliminated_at = NOW() WHERE id = $1',
      [eliminated_entry_id]
    );

    // Record knockout
    const result = await pool.query(
      `INSERT INTO knockouts (tournament_id, eliminator_entry_id, eliminated_entry_id, bounty_amount)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, eliminator_entry_id, eliminated_entry_id, bountyAmount]
    );

    res.json({
      ...result.rows[0],
      bountyAmount: bountyAmount,
      immediateReward: tournament.type === 'pko' ? immediateReward : bountyAmount,
      bountyIncrease: tournament.type === 'pko' ? bountyIncrease : 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Get tournament summary (text export) (protected - owner only)
app.get('/api/tournaments/:id/summary', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;

    const tournamentResult = await pool.query(
      'SELECT * FROM tournaments WHERE id = $1',
      [id]
    );

    if (tournamentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found' });
    }

    const tournament = tournamentResult.rows[0];

    // Get entries
    const entriesResult = await pool.query(
      'SELECT * FROM entries WHERE tournament_id = $1 ORDER BY created_at',
      [id]
    );

    // Get knockouts with player names
    const knockoutsResult = await pool.query(`
      SELECT k.*, 
             e1.player_name as eliminator_name,
             e2.player_name as eliminated_name
      FROM knockouts k
      LEFT JOIN entries e1 ON k.eliminator_entry_id = e1.id
      LEFT JOIN entries e2 ON k.eliminated_entry_id = e2.id
      WHERE k.tournament_id = $1
      ORDER BY k.created_at ASC
    `, [id]);

    const entries = entriesResult.rows;
    const knockouts = knockoutsResult.rows;
    const totalPlayers = entries.length;
    const totalRecaves = entries.reduce((sum, e) => sum + (e.recave_count || 0), 0);
    const totalPrizePool = (totalPlayers + totalRecaves) * parseFloat(tournament.entry_price);

    // Calculate bounties by entry using utility function
    // For PKO tournaments, only immediate rewards (ceil(bounty/2)) were actually collected
    const bountiesByEntry = {};
    knockouts.forEach(ko => {
      const eliminatorId = ko.eliminator_entry_id;
      if (eliminatorId) {
        const bounty = getBountyAsInteger(ko.bounty_amount);
        // For PKO, only ceil(bounty/2) was actually collected as immediate reward
        const collectedAmount = tournament.type === 'pko' ? Math.ceil(bounty / 2) : bounty;
        bountiesByEntry[eliminatorId] = (bountiesByEntry[eliminatorId] || 0) + collectedAmount;
      }
    });

    // For PKO tournaments, only immediate rewards (ceil(bounty/2)) were actually paid
    const totalBountiesPaid = knockouts.reduce((sum, ko) => {
      const bounty = getBountyAsInteger(ko.bounty_amount);
      // For PKO, only ceil(bounty/2) was actually collected as immediate reward
      const paidAmount = tournament.type === 'pko' ? Math.ceil(bounty / 2) : bounty;
      return sum + paidAmount;
    }, 0);

    // Calculate leaderboard
    const activePlayers = entries.filter(e => !e.is_eliminated)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const eliminatedPlayers = entries.filter(e => e.is_eliminated)
      .sort((a, b) => new Date(b.eliminated_at || 0) - new Date(a.eliminated_at || 0));

    // Calculate ICM payouts if tournament is ended
    let icmPayouts = [];
    if (tournament.status === 'ended') {
      const payoutStructure = tournament.icm_payout_structure || 'standard';
      const entryPrice = parseFloat(tournament.entry_price || 0);

      if (tournament.type === 'icm') {
        const prizePoolAvailable = Math.max(0, totalPrizePool - totalBountiesPaid);
        icmPayouts = calculateICMPayouts(totalPlayers, payoutStructure, prizePoolAvailable, entryPrice);
      } else if (tournament.type === 'ko' || tournament.type === 'pko') {
        const icmPrizePool = Math.max(0, totalPrizePool - totalBountiesPaid);
        icmPayouts = calculateICMPayouts(totalPlayers, payoutStructure, icmPrizePool, entryPrice);
      } else {
        const prizePoolAvailable = Math.max(0, totalPrizePool - totalBountiesPaid);
        icmPayouts = calculateICMPayouts(totalPlayers, 'winner_takes_all', prizePoolAvailable, entryPrice);
      }
    }

    const leaderboard = [...activePlayers, ...eliminatedPlayers].map((entry, index) => {
      const position = index + 1;
      const prize = tournament.status === 'ended' && icmPayouts.length > 0 ? (icmPayouts[position - 1] || 0) : 0;
      const bountyCollected = bountiesByEntry[entry.id] || 0;

      return {
        position,
        player_name: entry.player_name,
        recave_count: entry.recave_count,
        is_eliminated: entry.is_eliminated,
        eliminated_at: entry.eliminated_at,
        bounty_collected: bountyCollected,
        prize: prize
      };
    });

    // Build summary text (format Discord)
    const summary = buildSummaryText({
      tournament,
      leaderboard,
      knockouts,
      totalPrizePool,
      totalBountiesPaid
    });

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tournament-${tournament.name.replace(/[^a-z0-9]/gi, '_')}-summary.txt"`);
    res.send(summary);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate summary' });
  }
});

// Delete tournament (protected - owner only)
app.delete('/api/tournaments/:id', verifyToken, verifyTournamentOwner, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM tournaments WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Serve static files from client/dist in production
if (process.env.NODE_ENV === 'production') {
  const clientDistPath = join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDistPath));

  // Handle React Router - return index.html for all non-API routes
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(join(clientDistPath, 'index.html'));
    }
  });

  console.log('Serving static files from:', clientDistPath);
}

const PORT = process.env.PORT;

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});

