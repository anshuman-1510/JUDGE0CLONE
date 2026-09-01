import rateLimit from 'express-rate-limit';
import { config } from '../config/config';

export const submissionRateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
  keyGenerator: (req) =>
    (req.header('X-Auth-Token') as string) || req.ip || 'unknown',
});
