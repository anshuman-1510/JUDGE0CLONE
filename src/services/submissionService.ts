import { getLanguageById } from '../languages/registry';
import { ApiError } from '../middleware/errorHandler';
import { config } from '../config/config';
import { resolveLimits, SubmissionInput } from '../api/validation';
import {
  insertSubmission,
  countQueued,
  SubmissionRow,
  getSubmissionByToken,
} from '../db/submissionsRepo';
import { enqueueSubmission, submissionQueueEvents } from '../queue/queue';

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '0.0.0.0') return true;
  if (/^127\./.test(lower)) return true;
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return true;
  if (lower === '::1' || lower.startsWith('fe80:')) return true;
  if (lower === 'metadata.google.internal' || lower === '169.254.169.254') return true;
  return false;
}

function validateCallbackUrl(url: string | null | undefined) {
  if (!url) return;
  if (!config.enableCallbacks) {
    throw new ApiError(422, 'Callbacks are disabled on this server (ENABLE_CALLBACKS=false)');
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApiError(422, 'callback_url is not a valid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(422, 'callback_url must be http or https');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new ApiError(422, 'callback_url may not point to a private/internal address');
  }
}

export async function createSubmission(
  input: SubmissionInput,
  batchId: string | null = null
): Promise<SubmissionRow> {
  const language = getLanguageById(input.language_id);
  if (!language) {
    throw new ApiError(422, `Unknown language_id: ${input.language_id}`);
  }

  if (input.compiler_options && !config.enableCompilerOptions) {
    throw new ApiError(422, 'compiler_options is disabled on this server');
  }
  if (input.command_line_arguments && !config.enableCommandLineArguments) {
    throw new ApiError(422, 'command_line_arguments is disabled on this server');
  }
  if (input.additional_files && !config.enableAdditionalFiles) {
    throw new ApiError(422, 'additional_files is disabled on this server');
  }

  validateCallbackUrl(input.callback_url);

  const queued = await countQueued();
  if (queued >= config.maxQueueSize) {
    throw new ApiError(429, 'Queue is full, please retry later');
  }

  const limits = resolveLimits(input);

  const row = await insertSubmission({
    languageId: input.language_id,
    sourceCode: input.source_code,
    stdin: input.stdin ?? '',
    expectedOutput: input.expected_output ?? null,
    compilerOptions: input.compiler_options ?? null,
    commandLineArguments: input.command_line_arguments ?? null,
    cpuTimeLimit: limits.cpuTimeLimit,
    cpuExtraTime: limits.cpuExtraTime,
    wallTimeLimit: limits.wallTimeLimit,
    memoryLimit: limits.memoryLimit,
    stackLimit: limits.stackLimit,
    maxProcesses: limits.maxProcesses,
    enableNetwork: input.enable_network ?? config.defaults.enableNetwork,
    redirectStderrToStdout: input.redirect_stderr_to_stdout ?? false,
    additionalFilesBase64: input.additional_files ?? null,
    callbackUrl: input.callback_url ?? null,
    batchId,
  });

  await enqueueSubmission(row.token);
  return row;
}

// Waits for a submission to leave the IN_QUEUE/PROCESSING states, or times out.
export async function waitForResult(token: string, timeoutMs: number): Promise<SubmissionRow> {
  const deadline = Date.now() + timeoutMs;

  // Fast path: poll DB with short backoff. Using polling (rather than only
  // relying on BullMQ job events) keeps this robust even if the token was
  // enqueued under a different job id scheme.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const row = await getSubmissionByToken(token);
    if (!row) throw new ApiError(404, 'Submission not found');

    if (row.status_id !== 1 && row.status_id !== 2) {
      return row;
    }

    if (Date.now() >= deadline) {
      return row; // return current (still queued/processing) state rather than hang forever
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

// Referenced to avoid unused-import lint failures in environments where
// queue events are wired up for push-based waiting in a future iteration.
void submissionQueueEvents;
