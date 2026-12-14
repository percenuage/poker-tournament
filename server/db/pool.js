import 'dotenv/config';
import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Transaction holding a row lock on the tournament: concurrent writes on the same tournament run one after another
export function withTournamentLock(tournamentId, fn) {
  return withTransaction(async (client) => {
    await client.query('SELECT 1 FROM tournaments WHERE id = $1 FOR UPDATE', [tournamentId]);
    return fn(client);
  });
}
