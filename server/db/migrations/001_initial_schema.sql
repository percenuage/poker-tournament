-- Full schema as of the switch to numbered migrations
CREATE TABLE IF NOT EXISTS tournaments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  owner VARCHAR(255),
  type VARCHAR(20) NOT NULL DEFAULT 'icm',
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  speed VARCHAR(20) NOT NULL DEFAULT 'normal',
  blind_speed VARCHAR(20) NOT NULL DEFAULT 'medium',
  max_players INTEGER NOT NULL DEFAULT 10,
  max_reentries INTEGER NOT NULL DEFAULT 1,
  max_recave INTEGER NOT NULL DEFAULT 1,
  entry_price DECIMAL(10,2) NOT NULL DEFAULT 10.00,
  starting_stack INTEGER NOT NULL DEFAULT 10000,
  starting_blind_depth INTEGER NOT NULL DEFAULT 50,
  blind_increase_rate DECIMAL(5,2) NOT NULL DEFAULT 1.25,
  bba_start_level INTEGER NOT NULL DEFAULT 6,
  start_sb INTEGER NOT NULL DEFAULT 25,
  level_count INTEGER NOT NULL DEFAULT 15,
  level_minutes INTEGER NOT NULL DEFAULT 20,
  break_every INTEGER NOT NULL DEFAULT 3,
  break_minutes INTEGER NOT NULL DEFAULT 10,
  breaks_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  icm_payout_percentage INTEGER NOT NULL DEFAULT 20,
  icm_payout_structure VARCHAR(20) NOT NULL DEFAULT 'standard',
  custom_payout VARCHAR(40),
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
  recave_count INTEGER NOT NULL DEFAULT 0,
  last_recave_at TIMESTAMP,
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

-- Databases created before this migration: bring them to the same schema
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tournaments' AND column_name = 'max_recave'
  ) THEN
    ALTER TABLE tournaments ADD COLUMN max_recave INTEGER NOT NULL DEFAULT 1;
    UPDATE tournaments SET max_recave = max_players * max_reentries;
  END IF;

  ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS break_completed_level INTEGER;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tournaments' AND column_name = 'break_completed_at'
  ) THEN
    UPDATE tournaments SET break_completed_level = current_level
    WHERE break_completed_at IS NOT NULL AND break_completed_level IS NULL;
    ALTER TABLE tournaments DROP COLUMN break_completed_at;
  END IF;
END $$;

ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS owner VARCHAR(255),
  ADD COLUMN IF NOT EXISTS blind_speed VARCHAR(20) NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS starting_blind_depth INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS blind_increase_rate DECIMAL(5,2) NOT NULL DEFAULT 1.25,
  ADD COLUMN IF NOT EXISTS bba_start_level INTEGER NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS start_sb INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS level_count INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS level_minutes INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS break_every INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS breaks_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS icm_payout_percentage INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS icm_payout_structure VARCHAR(20) NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS custom_payout VARCHAR(40),
  ADD COLUMN IF NOT EXISTS break_start_time TIMESTAMP,
  ADD COLUMN IF NOT EXISTS level_elapsed_before_break INTEGER DEFAULT 0;

ALTER TABLE entries
  ADD COLUMN IF NOT EXISTS current_bounty DECIMAL(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recave_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_recave_at TIMESTAMP;
