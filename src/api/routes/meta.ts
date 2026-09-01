import { Router, Request, Response } from 'express';
import * as os from 'os';
import { config } from '../../config/config';
import { pingDb } from '../../db/pool';
import { pingRedis } from '../../queue/queue';

const router = Router();

router.get('/about', (_req: Request, res: Response) => {
  res.json({
    name: 'judge0-clone',
    version: '1.0.0',
    description:
      'Self-hostable, Judge0-API-compatible online code execution backend (no frontend).',
    homepage: 'https://github.com/judge0/judge0 (reference implementation)',
  });
});

router.get('/system_info', (_req: Request, res: Response) => {
  res.json({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    total_memory_mb: Math.round(os.totalmem() / 1024 / 1024),
    free_memory_mb: Math.round(os.freemem() / 1024 / 1024),
    load_average: os.loadavg(),
    uptime_seconds: os.uptime(),
    node_version: process.version,
  });
});

router.get('/config_info', (_req: Request, res: Response) => {
  res.json({
    auth_enabled: config.authEnabled,
    enable_wait_result: config.enableWaitResult,
    enable_compiler_options: config.enableCompilerOptions,
    enable_command_line_arguments: config.enableCommandLineArguments,
    enable_submission_delete: config.enableSubmissionDelete,
    enable_batched_submissions: config.enableBatchedSubmissions,
    enable_callbacks: config.enableCallbacks,
    enable_additional_files: config.enableAdditionalFiles,
    max_queue_size: config.maxQueueSize,
    max_submission_batch_size: config.maxSubmissionBatchSize,
    defaults: config.defaults,
    max_limits: config.maxLimits,
    worker_count: config.workerCount,
    rate_limit: config.rateLimit,
  });
});

router.get('/health', async (_req: Request, res: Response) => {
  const [dbOk, redisOk] = await Promise.all([pingDb(), pingRedis()]);
  const healthy = dbOk && redisOk;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    postgres: dbOk ? 'up' : 'down',
    redis: redisOk ? 'up' : 'down',
    timestamp: new Date().toISOString(),
  });
});

export default router;
