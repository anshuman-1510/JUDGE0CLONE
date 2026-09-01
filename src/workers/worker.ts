import { Worker, Job } from 'bullmq';
import { connection, SUBMISSION_QUEUE_NAME, SubmissionJobData } from '../queue/queue';
import { PROJECT_QUEUE_NAME, ProjectRunJobData } from '../queue/projectQueue';
import { executeProjectRun } from './projectExecutor';
import { config } from '../config/config';
import { executeSubmission } from './executor';
import * as fs from 'fs';

// Ensure the sandbox scratch root exists (shared path with the Docker host).
fs.mkdirSync(config.sandbox.root, { recursive: true });

const workerId = process.env.WORKER_ID || `worker-${process.pid}`;

const worker = new Worker<SubmissionJobData>(
  SUBMISSION_QUEUE_NAME,
  async (job: Job<SubmissionJobData>) => {
    const { token } = job.data;
    const start = Date.now();
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ worker_id: workerId, token, event: 'start' }));
    try {
      await executeSubmission(token);
    } finally {
      // eslint-disable-next-line no-console
      console.log(
        JSON.stringify({
          worker_id: workerId,
          token,
          event: 'finish',
          duration_ms: Date.now() - start,
        })
      );
    }
  },
  {
    connection,
    concurrency: config.workerConcurrencyPerProcess,
  }
);

const projectWorker = new Worker<ProjectRunJobData>(
  PROJECT_QUEUE_NAME,
  async (job: Job<ProjectRunJobData>) => {
    const start = Date.now();
    console.log(JSON.stringify({ worker_id: workerId, project_run_id: job.data.id, event: 'project_start' }));
    try {
      await executeProjectRun(job.data.id);
    } finally {
      console.log(JSON.stringify({ worker_id: workerId, project_run_id: job.data.id, event: 'project_finish', duration_ms: Date.now() - start }));
    }
  },
  { connection, concurrency: config.workerConcurrencyPerProcess }
);

projectWorker.on('failed', (job, err) => {
  console.error(JSON.stringify({ worker_id: workerId, project_run_id: job?.data?.id, event: 'project_failed', error: err.message }));
});

worker.on('failed', (job, err) => {
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ worker_id: workerId, token: job?.data?.token, event: 'failed', error: err.message }));
});

// eslint-disable-next-line no-console
console.log(`[worker] ${workerId} listening for submissions (concurrency=${config.workerConcurrencyPerProcess})`);

process.on('SIGTERM', async () => {
  await worker.close();
  await projectWorker.close();
  process.exit(0);
});
