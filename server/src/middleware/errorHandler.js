import { config } from '../config.js';

// Unknown /api path: answer with JSON, not the React page.
export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.originalUrl}` } });
}

// Error-handling middleware has FOUR arguments; Express knows it by that.
// In Express 5 an async handler that throws (or a rejected promise) lands here with no try/catch.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'The request body is not valid JSON' } });
  }
  if (err.status && err.code) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) } });
  }
  if (err.code === 121) {
    // MongoDB "Document failed validation": the $jsonSchema validator in the database said no.
    console.error('[db] document failed validation', JSON.stringify(err.errInfo?.details ?? {}));
    return res.status(400).json({ error: { code: 'DB_VALIDATION', message: 'The database rejected that data' } });
  }
  console.error('[error]', err);
  res.status(500).json({
    error: { code: 'INTERNAL', message: config.isProd ? 'Something went wrong' : err.message },
  });
}
