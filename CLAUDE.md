# Project Context
Desktop and mobile app to run poker tournaments among friends (small solo side project).
Priorities: simplicity, maintainable code, smooth real-time behavior (blind timer, eliminations, rebuys, payouts).

# Tech Stack
- **Frontend:** React, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** PostgreSQL

# Key Commands
- Dev: `npm run dev`
- Build: `npm run build`

# Conventions & Architecture
- Language: JavaScript, functional components, custom hooks.
- UI: mobile-first with Tailwind, clear and readable during play (big buttons, high contrast).
- Client business logic (payouts, timer, blind levels) lives in `client/src/utils` or `client/src/services`, never in UI components.
- Always validate API inputs and handle SQL errors cleanly.
- Keep comments to a minimum, and write them in English.

# Backend Architecture (`server/`)
Target layout, being migrated out of `index.js`: create a folder only when moving code into it.
- `index.js`: bootstrap only (express, middlewares, route mounting, listen).
- `routes/`: one file per resource (`tournaments`, `entries`, `knockouts`); short handlers, input validation, no business logic.
- `services/`: business logic and DB access (tournament state/timer, payouts, blinds, stack); no dependency on `req`/`res`.
- `utils/`: pure functions and constants (`parameters.js`, chip calculations, bounty, summary).
- `middleware/`: auth, tournament loading, centralized error handling.
- `db/`: pool, transaction helpers, `migrate.js` and numbered SQL migrations in `db/migrations/` (never edit an applied file: add `00N_*.sql`).
- No new npm dependencies; keep files under ~300 lines.

# Response Rules (Token Economy)
- Reply to the user in French.
- Be extremely concise: no intro or outro filler.
- Only modify the files that need it; show targeted snippets or diffs rather than whole files.
- Don't add needless complex abstractions (no microservices, no over-engineering).
- Run tests only on the modified file, not the whole project.
