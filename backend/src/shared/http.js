import { AppError, normalizeError } from './errors.js';

export function sendSuccess(response, data, { status = 200, meta = {} } = {}) {
  response.locals.publishMutation?.(data);
  return response.status(status).json({
    success: true,
    data,
    meta: { ...meta, requestId: response.locals.requestId },
  });
}

export function notFound(_request, _response, next) {
  next(new AppError('NOT_FOUND'));
}

// This must remain last in the middleware chain, including after module routers.
export function errorHandler(error, _request, response, _next) {
  const normalized = normalizeError(error);
  response.locals.errorCode = normalized.code;
  response.locals.errorStatus = normalized.status;
  if (normalized.status >= 500 && !(error instanceof AppError)) {
    const driverCode = error?.code;
    if (typeof driverCode === 'string' && /^(?:ER_|PROTOCOL_)[A-Z0-9_]{2,63}$/.test(driverCode)) {
      response.locals.driverCode = driverCode;
    }
  }
  if (response.headersSent) {
    // A partial response cannot be replaced with JSON. Close it without passing
    // the raw error to Express's fallback, which would print its stack/message.
    response.destroy();
    return;
  }

  response.set('Cache-Control', 'no-store');
  if (normalized.status === 401) response.set('WWW-Authenticate', 'Bearer');
  return response.status(normalized.status).json({
    success: false,
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details ? { details: normalized.details } : {}),
      ...(normalized.availability ? { availability: normalized.availability } : {}),
    },
    meta: { requestId: response.locals.requestId },
  });
}
