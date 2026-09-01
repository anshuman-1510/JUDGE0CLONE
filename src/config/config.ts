import * as dotenv from 'dotenv';
dotenv.config();

function envInt(name: string, def: number): number {
  const v = process.env[name];
  if (v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function envBool(name: string, def: boolean): boolean {
  const v = process.env[name];
  if (v === undefined) return def;
  return v === 'true' || v === '1';
}

function envStr(name: string, def: string): string {
  return process.env[name] ?? def;
}

export const config = {
  port: envInt('PORT', 2358),

  databaseUrl: envStr(
    'DATABASE_URL',
    'postgres://judge0:judge0@postgres:5432/judge0'
  ),
  redisUrl: envStr('REDIS_URL', 'redis://redis:6379'),

  authEnabled: envBool('AUTH_ENABLED', false),
  // Comma separated list of valid API keys when AUTH_ENABLED=true
  apiKeys: envStr('API_KEYS', '').split(',').filter(Boolean),

  enableWaitResult: envBool('ENABLE_WAIT_RESULT', true),
  enableCompilerOptions: envBool('ENABLE_COMPILER_OPTIONS', true),
  enableCommandLineArguments: envBool('ENABLE_COMMAND_LINE_ARGUMENTS', true),
  enableSubmissionDelete: envBool('ENABLE_SUBMISSION_DELETE', true),
  enableBatchedSubmissions: envBool('ENABLE_BATCHED_SUBMISSIONS', true),
  enableCallbacks: envBool('ENABLE_CALLBACKS', true),
  enableAdditionalFiles: envBool('ENABLE_ADDITIONAL_FILES', true),

  maxQueueSize: envInt('MAX_QUEUE_SIZE', 1000),
  maxSubmissionBatchSize: envInt('MAX_SUBMISSION_BATCH_SIZE', 20),

  // Defaults applied when a client does not specify a value
  defaults: {
    cpuTimeLimit: envInt('CPU_TIME_LIMIT', 2), // seconds
    cpuExtraTime: envInt('CPU_EXTRA_TIME', 1), // seconds
    wallTimeLimit: envInt('WALL_TIME_LIMIT', 5), // seconds
    memoryLimit: envInt('MEMORY_LIMIT', 128000), // KB
    stackLimit: envInt('STACK_LIMIT', 64000), // KB
    maxProcesses: envInt('MAX_PROCESSES', 50),
    outputSizeLimit: envInt('OUTPUT_SIZE_LIMIT', 1024), // KB
    enableNetwork: envBool('ENABLE_NETWORK_DEFAULT', false),
  },

  // Server-enforced hard ceilings. Client-provided values are clamped to these
  // no matter what the client requests.
  maxLimits: {
    cpuTimeLimit: envInt('MAX_CPU_TIME_LIMIT', 15),
    cpuExtraTime: envInt('MAX_CPU_EXTRA_TIME', 5),
    wallTimeLimit: envInt('MAX_WALL_TIME_LIMIT', 20),
    memoryLimit: envInt('MAX_MEMORY_LIMIT', 512000), // KB
    stackLimit: envInt('MAX_STACK_LIMIT', 128000), // KB
    maxProcesses: envInt('MAX_MAX_PROCESSES', 120),
    outputSizeLimit: envInt('MAX_OUTPUT_SIZE_LIMIT', 4096), // KB
  },

  workerCount: envInt('WORKER_COUNT', 2),
  workerConcurrencyPerProcess: envInt('WORKER_CONCURRENCY', 1),

  callbacks: {
    maxTries: envInt('CALLBACKS_MAX_TRIES', 3),
    timeoutMs: envInt('CALLBACKS_TIMEOUT_MS', 5000),
    retryDelayMs: envInt('CALLBACKS_RETRY_DELAY_MS', 2000),
  },

  cors: {
    allowOrigin: envStr('ALLOW_ORIGIN', '*'),
    disallowOrigin: envStr('DISALLOW_ORIGIN', ''),
  },

  rateLimit: {
    windowMs: envInt('RATE_LIMIT_WINDOW_MS', 60_000),
    maxRequests: envInt('RATE_LIMIT_MAX_REQUESTS', 60),
  },

  waitTimeoutMs: envInt('WAIT_TIMEOUT_MS', 25_000),

  projectRuns: {
    maxArchiveBytes: envInt('PROJECT_MAX_ARCHIVE_BYTES', 40 * 1024 * 1024),
    maxCommandLength: envInt('PROJECT_MAX_COMMAND_LENGTH', 4000),
    maxWorkingDirectoryLength: envInt('PROJECT_MAX_WORKING_DIRECTORY_LENGTH', 500),
  },

  sandbox: {
    // Scratch directory used for per-submission sandbox files. This EXACT
    // absolute path must be bind-mounted into the worker container AND must
    // be a real path on the Docker host, because the worker talks to the
    // host's Docker daemon over docker.sock and spawns *sibling* containers
    // (not nested/DinD). Bind-mount sources are resolved by dockerd against
    // the host filesystem, so the worker container and the host must agree
    // on this path -- see docker-compose.yml (same path on both sides of
    // the volume mapping) for how this is wired up.
    root: envStr('SANDBOX_ROOT', '/var/lib/judge0/sandboxes'),
    dockerSocket: envStr('DOCKER_SOCKET', '/var/run/docker.sock'),
    pidsLimit: envInt('SANDBOX_PIDS_LIMIT', 128),
  },

  nodeEnv: envStr('NODE_ENV', 'development'),
};

export type AppConfig = typeof config;
