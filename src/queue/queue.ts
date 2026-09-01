import { Queue, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/config';

export const connection = new IORedis(config.redisUrl, {
  maxRetriesPerRequest: null,
});

export const SUBMISSION_QUEUE_NAME = 'submissions';

export const submissionQueue = new Queue(SUBMISSION_QUEUE_NAME, { connection });

export const submissionQueueEvents = new QueueEvents(SUBMISSION_QUEUE_NAME, { connection });

export interface SubmissionJobData {
  token: string;
}

export async function enqueueSubmission(token: string): Promise<void> {
  await submissionQueue.add(
    'execute',
    { token } as SubmissionJobData,
    {
      removeOnComplete: 1000,
      removeOnFail: 1000,
      attempts: 1,
    }
  );
}

export async function pingRedis(): Promise<boolean> {
  try {
    const pong = await connection.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}
