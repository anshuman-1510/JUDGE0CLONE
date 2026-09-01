import { SubmissionRow } from '../db/submissionsRepo';
import { STATUS_BY_ID } from '../types/status';

export function serializeSubmission(row: SubmissionRow, fields?: string[] | null) {
  const full: Record<string, unknown> = {
    token: row.token,
    stdout: row.stdout,
    stderr: row.stderr,
    compile_output: row.compile_output,
    message: row.message,
    exit_code: row.exit_code,
    exit_signal: row.exit_signal,

    status: STATUS_BY_ID[row.status_id]
      ? { id: row.status_id, description: STATUS_BY_ID[row.status_id].description }
      : { id: row.status_id, description: 'Unknown' },

    language_id: row.language_id,

    created_at: row.created_at,
    started_at: row.started_at,
    finished_at: row.finished_at,

    time: row.time !== null ? Number(row.time) : null,
    wall_time: row.wall_time !== null ? Number(row.wall_time) : null,
    memory: row.memory,

    stdin: row.stdin,
    expected_output: row.expected_output,

    compiler_options: row.compiler_options,
    command_line_arguments: row.command_line_arguments,

    cpu_time_limit: Number(row.cpu_time_limit),
    cpu_extra_time: Number(row.cpu_extra_time),
    wall_time_limit: Number(row.wall_time_limit),
    memory_limit: row.memory_limit,
    stack_limit: row.stack_limit,
    max_processes_and_or_threads: row.max_processes_and_or_threads,
    enable_network: row.enable_network,

    callback_url: row.callback_url,
    batch_id: row.batch_id,
  };

  if (!fields || fields.length === 0) return full;

  const filtered: Record<string, unknown> = {};
  for (const f of fields) {
    if (f in full) filtered[f] = full[f];
  }
  return filtered;
}
