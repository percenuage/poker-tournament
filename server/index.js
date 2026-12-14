import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { pool } from './db/pool.js';
import { migrate } from './db/migrate.js';
import { errorHandler } from './middleware/errors.js';
import tournamentsRouter from './routes/tournaments.js';
import entriesRouter from './routes/entries.js';
import knockoutsRouter from './routes/knockouts.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(morgan('dev'));
app.use(cors());
app.use(express.json());
app.set('db', pool); // used by middleware/auth.js

app.use('/api/tournaments/:id/entries', entriesRouter);
app.use('/api/tournaments/:id/knockouts', knockoutsRouter);
app.use('/api/tournaments', tournamentsRouter);

if (process.env.NODE_ENV === 'production') {
  const clientDistPath = join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDistPath));

  // React Router: serve index.html for all non-API routes
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(join(clientDistPath, 'index.html'));
    }
  });

  console.log('Serving static files from:', clientDistPath);
}

app.use(errorHandler);

const PORT = process.env.PORT;

migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
