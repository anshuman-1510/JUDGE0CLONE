import { Request, Response, NextFunction } from 'express';
import { config } from '../config/config';

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!config.authEnabled) return next();

  const key =
    (req.header('X-Auth-Token') as string | undefined) ||
    (req.header('Authorization') as string | undefined)?.replace(/^Bearer\s+/i, '');

  if (!key || !config.apiKeys.includes(key)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}
