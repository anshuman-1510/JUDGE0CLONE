import { pool } from './pool';
import { STATUS } from '../types/status';

export interface CreateSubmissionInput {
  languageId: number;
  sourceCode: string;
  stdin: string;
  expectedOutput?: string | null;
  compilerOptions?: string | null;
  commandLineArguments?: string | null;
  cpuTimeLimit: number;
  cpuExtraTime: number;
  wallTimeLimit: number;
  memoryLimit: number;
  stackLimit: number;
  maxProcesses: number;
  enableNetwork: boolean;
  redirectStderrToStdout: boolean;
  additionalFilesBase64?: string | null;
  callbackUrl?: string | null;
  batchId?: string | null;
}

export interface SubmissionRow {
  id: number;
  token: string;
  language_id: number;
  source_code: string;
  stdin: string;
  expected_output: string | null;
  compiler_options: string | null;
  command_line_arguments: string | null;
  cpu_time_limit: string;
  cpu_extra_time: string;
  wall_time_limit: string;
  memory_limit: number;
  stack_limit: number;
  max_processes_and_or_threads: number;
  enable_network: boolean;
  redirect_stderr_to_stdout: boolean;
  additional_files: Buffer | null;
  callback_url: string | null;
  status_id: number;
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  message: string | null;
  exit_code: number | null;
  exit_signal: number | null;
  time: string | null;
  wall_time: string | null;
  memory: number | null;
  batch_id: string | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
  callback_attempts: number;
  callback_delivered: boolean;
}

export async function insertSubmission(input: CreateSubmissionInput): Promise<SubmissionRow> {
  const result = await pool.query<SubmissionRow>(
    `INSERT INTO submissions (
        language_id, source_code, stdin, expected_output, compiler_options,
        command_line_arguments, cpu_time_limit, cpu_extra_time, wall_time_limit,
        memory_limit, stack_limit, max_processes_and_or_threads, enable_network,
        redirect_stderr_to_stdout, additional_files, callback_url, status_id, batch_id
     ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
     ) RETURNING *`,
    [
      input.languageId,
      input.sourceCode,
      input.stdin ?? '',
      input.expectedOutput ?? null,
      input.compilerOptions ?? null,
      input.commandLineArguments ?? null,
      input.cpuTimeLimit,
      input.cpuExtraTime,
      input.wallTimeLimit,
      input.memoryLimit,
      input.stackLimit,
      input.maxProcesses,
      input.enableNetwork,
      input.redirectStderrToStdout,
      input.additionalFilesBase64 ? Buffer.from(input.additionalFilesBase64, 'base64') : null,
      input.callbackUrl ?? null,
      STATUS.IN_QUEUE.id,
      input.batchId ?? null,
    ]
  );
  return result.rows[0];
}

export async function getSubmissionByToken(token: string): Promise<SubmissionRow | null> {
  const result = await pool.query<SubmissionRow>('SELECT * FROM submissions WHERE token = $1', [
    token,
  ]);
  return result.rows[0] ?? null;
}

export async function getSubmissionsByTokens(tokens: string[]): Promise<SubmissionRow[]> {
  const result = await pool.query<SubmissionRow>(
    'SELECT * FROM submissions WHERE token = ANY($1::uuid[]) ORDER BY created_at DESC',
    [tokens]
  );
  return result.rows;
}

export async function listSubmissions(limit: number, offset: number): Promise<SubmissionRow[]> {
  const result = await pool.query<SubmissionRow>(
    'SELECT * FROM submissions ORDER BY created_at DESC LIMIT $1 OFFSET $2',
    [limit, offset]
  );
  return result.rows;
}

export async function deleteSubmission(token: string): Promise<boolean> {
  const result = await pool.query('DELETE FROM submissions WHERE token = $1', [token]);
  return (result.rowCount ?? 0) > 0;
}

export async function markProcessing(token: string): Promise<void> {
  await pool.query(
    `UPDATE submissions SET status_id = $1, started_at = now() WHERE token = $2`,
    [STATUS.PROCESSING.id, token]
  );
}

export interface FinishResultInput {
  statusId: number;
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  message?: string | null;
  exitCode?: number | null;
  exitSignal?: number | null;
  time?: number | null;
  wallTime?: number | null;
  memory?: number | null;
}

export async function finishSubmission(token: string, r: FinishResultInput): Promise<SubmissionRow> {
  const result = await pool.query<SubmissionRow>(
    `UPDATE submissions SET
        status_id = $1, stdout = $2, stderr = $3, compile_output = $4,
        message = $5, exit_code = $6, exit_signal = $7, time = $8,
        wall_time = $9, memory = $10, finished_at = now()
     WHERE token = $11
     RETURNING *`,
    [
      r.statusId,
      r.stdout ?? null,
      r.stderr ?? null,
      r.compileOutput ?? null,
      r.message ?? null,
      r.exitCode ?? null,
      r.exitSignal ?? null,
      r.time ?? null,
      r.wallTime ?? null,
      r.memory ?? null,
      token,
    ]
  );
  return result.rows[0];
}

export async function incrementCallbackAttempt(token: string, delivered: boolean): Promise<void> {
  await pool.query(
    `UPDATE submissions SET callback_attempts = callback_attempts + 1, callback_delivered = $1 WHERE token = $2`,
    [delivered, token]
  );
}

export async function countQueued(): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*) FROM submissions WHERE status_id IN ($1, $2)`,
    [STATUS.IN_QUEUE.id, STATUS.PROCESSING.id]
  );
  return Number(result.rows[0].count);
}
