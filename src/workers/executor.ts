import { getLanguageById } from '../languages/registry';
import { runInSandbox } from '../sandbox/dockerRunner';
import { STATUS, statusForExit } from '../types/status';
import {
  getSubmissionByToken,
  markProcessing,
  finishSubmission,
  SubmissionRow,
} from '../db/submissionsRepo';
import { deliverCallback } from './callback';

function normalizeForComparison(s: string): string {
  // Judge0-style comparison: ignore trailing whitespace on each line and
  // trailing blank lines, but preserve meaningful internal whitespace.
  return s
    .split('\n')
    .map((line) => line.replace(/[ \t\r]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export async function executeSubmission(token: string): Promise<SubmissionRow | null> {
  const submission = await getSubmissionByToken(token);
  if (!submission) return null;

  await markProcessing(token);

  const language = getLanguageById(submission.language_id);
  if (!language) {
    return finishSubmission(token, {
      statusId: STATUS.INTERNAL_ERROR.id,
      message: `Unknown language_id ${submission.language_id} at execution time`,
    });
  }

  try {
    const result = await runInSandbox({
      token,
      language,
      sourceCode: submission.source_code,
      stdin: submission.stdin ?? '',
      compilerOptions: submission.compiler_options,
      commandLineArguments: submission.command_line_arguments,
      cpuTimeLimitSec: Number(submission.cpu_time_limit),
      cpuExtraTimeSec: Number(submission.cpu_extra_time),
      wallTimeLimitSec: Number(submission.wall_time_limit),
      memoryLimitKb: submission.memory_limit,
      stackLimitKb: submission.stack_limit,
      maxProcesses: submission.max_processes_and_or_threads,
      enableNetwork: submission.enable_network,
      additionalFiles: submission.additional_files,
    });

    if (result.internalError) {
      return finishSubmission(token, {
        statusId: STATUS.INTERNAL_ERROR.id,
        message: result.internalError,
      });
    }

    if (result.compileExitCode !== null && result.compileExitCode !== 0) {
      return finishSubmission(token, {
        statusId: STATUS.COMPILATION_ERROR.id,
        compileOutput: result.compileOutput,
      });
    }

    if (result.timedOut) {
      return finishSubmission(token, {
        statusId: STATUS.TIME_LIMIT_EXCEEDED.id,
        compileOutput: result.compileOutput,
        stdout: result.stdout,
        stderr: result.stderr,
        time: result.cpuTimeSec,
        wallTime: result.wallTimeSec,
        memory: result.memoryKb,
      });
    }

    if (submission.memory_limit && result.memoryKb > submission.memory_limit) {
      return finishSubmission(token, {
        statusId: STATUS.RUNTIME_ERROR_OTHER.id,
        message: 'Memory limit exceeded',
        compileOutput: result.compileOutput,
        stdout: result.stdout,
        stderr: result.stderr,
        time: result.cpuTimeSec,
        wallTime: result.wallTimeSec,
        memory: result.memoryKb,
      });
    }

    const exitCode = result.runExitCode;
    const signal = exitCode !== null && exitCode > 128 ? exitCode - 128 : null;
    let statusDef = statusForExit(exitCode, signal);

    const stdoutForOutput = submission.redirect_stderr_to_stdout
      ? `${result.stdout}${result.stderr}`
      : result.stdout;

    if (statusDef.id === STATUS.ACCEPTED.id && submission.expected_output != null) {
      const matches =
        normalizeForComparison(stdoutForOutput) ===
        normalizeForComparison(submission.expected_output);
      statusDef = matches ? STATUS.ACCEPTED : STATUS.WRONG_ANSWER;
    }

    return finishSubmission(token, {
      statusId: statusDef.id,
      compileOutput: result.compileOutput,
      stdout: stdoutForOutput,
      stderr: submission.redirect_stderr_to_stdout ? '' : result.stderr,
      exitCode,
      exitSignal: signal,
      time: result.cpuTimeSec,
      wallTime: result.wallTimeSec,
      memory: result.memoryKb,
    });
  } catch (err) {
    return finishSubmission(token, {
      statusId: STATUS.INTERNAL_ERROR.id,
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    const finalRow = await getSubmissionByToken(token);
    if (finalRow?.callback_url) {
      deliverCallback(finalRow).catch(() => undefined);
    }
  }
}
