import { config } from '../config/config';
import { SubmissionRow, incrementCallbackAttempt } from '../db/submissionsRepo';
import { serializeSubmission } from '../api/serializers';

function withTimeout(promise: Promise<Response>, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return promise.finally(() => clearTimeout(timer));
}

export async function deliverCallback(submission: SubmissionRow): Promise<void> {
  if (!submission.callback_url || !config.enableCallbacks) return;

  const body = JSON.stringify(serializeSubmission(submission));

  for (let attempt = 1; attempt <= config.callbacks.maxTries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.callbacks.timeoutMs);

      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(submission.callback_url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (res.ok) {
        // eslint-disable-next-line no-await-in-loop
        await incrementCallbackAttempt(submission.token, true);
        return;
      }
      // eslint-disable-next-line no-console
      console.warn(`[callback] non-2xx response (${res.status}) for token ${submission.token}, attempt ${attempt}`);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[callback] delivery failed for token ${submission.token}, attempt ${attempt}:`, err instanceof Error ? err.message : err);
    }

    // eslint-disable-next-line no-await-in-loop
    await incrementCallbackAttempt(submission.token, false);

    if (attempt < config.callbacks.maxTries) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, config.callbacks.retryDelayMs));
    }
  }

  // eslint-disable-next-line no-console
  console.error(`[callback] giving up on token ${submission.token} after ${config.callbacks.maxTries} attempts`);
}

void withTimeout; // reserved helper for future streaming callback support
