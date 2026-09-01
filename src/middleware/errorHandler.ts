import { Request, Response, NextFunction } from 'express';
import { config } from '../config/config';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  // Log full detail internally, never leak stack traces to the client.
  // eslint-disable-next-line no-console
  console.error('[unhandled error]', {
    path: req.path,
    method: req.method,
    error: err instanceof Error ? err.stack : err,
  });

  const body: Record<string, unknown> = { error: 'Internal Server Error' };
  if (config.nodeEnv !== 'production' && err instanceof Error) {
    body.message = err.message;
  }
  return res.status(500).json(body);
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: 'Not Found' });
}
