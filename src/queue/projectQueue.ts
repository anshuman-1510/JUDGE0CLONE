import { Queue, QueueEvents } from 'bullmq';
import { connection } from './queue';

export const PROJECT_QUEUE_NAME = 'project-runs';
export const projectQueue = new Queue(PROJECT_QUEUE_NAME, { connection });
export const projectQueueEvents = new QueueEvents(PROJECT_QUEUE_NAME, { connection });

export interface ProjectRunJobData { id: string; }

export async function enqueueProjectRun(id: string): Promise<void> {
  await projectQueue.add('execute-project', { id }, {
    removeOnComplete: 500,
    removeOnFail: 500,
    attempts: 1,
  });
}
