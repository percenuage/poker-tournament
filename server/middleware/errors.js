import { HttpError } from '../utils/httpError.js';

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Expected errors (HttpError, body-parser 4xx) are sent as-is; anything else is logged as a 500
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError || err.expose) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
