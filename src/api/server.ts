import express from 'express';
import { config } from '../config/config';
import { corsMiddleware } from '../middleware/cors';
import { authMiddleware } from '../middleware/auth';
import { submissionRateLimiter } from '../middleware/rateLimit';
import { requestIdMiddleware, requestLoggingMiddleware } from '../middleware/logging';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler';

import submissionsRouter from './routes/submissions';
import languagesRouter from './routes/languages';
import metaRouter from './routes/meta';
import statusesRouter from './routes/statuses';
import projectRunsRouter from './routes/projectRuns';

const app = express();

app.use(requestIdMiddleware);
app.use(requestLoggingMiddleware);
app.use(corsMiddleware);
app.use(express.json({ limit: '56mb' }));

// /health, /about, /system_info, /config_info are intentionally not behind
// auth so orchestrators (Docker healthcheck, load balancers) can probe them,
// and so clients can discover server capabilities before authenticating.
app.use('/', metaRouter);

app.use(authMiddleware);

app.use('/submissions', submissionRateLimiter);
app.use('/', submissionsRouter);
app.use('/', languagesRouter);
app.use('/', statusesRouter);
app.use('/', projectRunsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`[api] judge0-clone API listening on port ${config.port}`);
});

export default app;
