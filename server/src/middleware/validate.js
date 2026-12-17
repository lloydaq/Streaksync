import { z } from 'zod';
import { HttpError } from '../errors.js';

// validate({ body, params, query }) builds a middleware from zod schemas.
// Parsed, typed values go on req.valid; the raw req.body is never passed into a query,
// which also blocks NoSQL operator injection such as { "title": { "$gt": "" } }.
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        const flat = z.flattenError(result.error);
        const fields = Object.fromEntries(Object.entries(flat.fieldErrors).map(([k, v]) => [k, v[0]]));
        const message = Object.values(fields)[0] || flat.formErrors[0] || 'Invalid request';
        return next(new HttpError(400, 'VALIDATION_FAILED', message, fields));
      }
      req.valid[part] = result.data;
    }
    next();
  };
}
