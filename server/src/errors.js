// One error shape for the whole REST API:
// { "error": { "code": "VALIDATION_FAILED", "message": "...", "fields": { "title": "Required" } } }
export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = (what = 'Not found') => new HttpError(404, 'NOT_FOUND', what);
export const badRequest = (message, fields) => new HttpError(400, 'BAD_REQUEST', message, fields);
