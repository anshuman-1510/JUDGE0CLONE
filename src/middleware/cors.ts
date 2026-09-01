import cors from 'cors';
import { config } from '../config/config';

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    const { allowOrigin, disallowOrigin } = config.cors;

    if (disallowOrigin && origin && new RegExp(disallowOrigin).test(origin)) {
      return callback(new Error('Origin not allowed'));
    }

    if (allowOrigin === '*') return callback(null, true);

    if (origin && allowOrigin.split(',').map((o) => o.trim()).includes(origin)) {
      return callback(null, true);
    }

    // Allow non-browser requests (no Origin header, e.g. curl/server-to-server)
    if (!origin) return callback(null, true);

    return callback(null, false);
  },
});
