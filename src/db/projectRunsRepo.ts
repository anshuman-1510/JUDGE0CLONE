import { pool } from './pool';

export type ProjectRunStatus = 'IN_QUEUE' | 'PROCESSING' | 'COMPLETED' | 'BUILD_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT_EXCEEDED' | 'INTERNAL_ERROR';

export interface ProjectRunRow {
  id: string;
  language_id: number;
  archive: Buffer;
  setup_command: string | null;
  build_command: string | null;
  run_command: string | null;
  working_directory: string;
  stdin: string;
  enable_network: boolean;
  cpu_time_limit: string;
  wall_time_limit: string;
  memory_limit: number;
  max_processes: number;
  status: ProjectRunStatus;
  build_output: string | null;
  stdout: string | null;
  stderr: string | null;
  exit_code: number | null;
  time: string | null;
  memory: number | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
}

export interface CreateProjectRunInput {
  id: string;
  languageId: number;
  archive: Buffer;
  setupCommand?: string | null;
  buildCommand?: string | null;
  runCommand?: string | null;
  workingDirectory: string;
  stdin: string;
  enableNetwork: boolean;
  cpuTimeLimit: number;
  wallTimeLimit: number;
  memoryLimit: number;
  maxProcesses: number;
}

export async function createProjectRun(input: CreateProjectRunInput): Promise<ProjectRunRow> {
  const r = await pool.query<ProjectRunRow>(
    `INSERT INTO project_runs (
      id, language_id, archive, setup_command, build_command, run_command,
      working_directory, stdin, enable_network, cpu_time_limit, wall_time_limit,
      memory_limit, max_processes, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'IN_QUEUE') RETURNING *`,
    [input.id, input.languageId, input.archive, input.setupCommand ?? null, input.buildCommand ?? null,
      input.runCommand ?? null, input.workingDirectory, input.stdin, input.enableNetwork,
      input.cpuTimeLimit, input.wallTimeLimit, input.memoryLimit, input.maxProcesses]
  );
  return r.rows[0];
}

export async function getProjectRun(id: string): Promise<ProjectRunRow | null> {
  const r = await pool.query<ProjectRunRow>('SELECT * FROM project_runs WHERE id = $1', [id]);
  return r.rows[0] ?? null;
}

export async function markProjectProcessing(id: string): Promise<void> {
  await pool.query(`UPDATE project_runs SET status='PROCESSING', started_at=now() WHERE id=$1`, [id]);
}

export interface FinishProjectRunInput {
  status: ProjectRunStatus;
  buildOutput?: string | null;
  stdout?: string | null;
  stderr?: string | null;
  exitCode?: number | null;
  time?: number | null;
  memory?: number | null;
}

export async function finishProjectRun(id: string, r: FinishProjectRunInput): Promise<ProjectRunRow> {
  const q = await pool.query<ProjectRunRow>(
    `UPDATE project_runs SET status=$1, build_output=$2, stdout=$3, stderr=$4,
      exit_code=$5, time=$6, memory=$7, finished_at=now() WHERE id=$8 RETURNING *`,
    [r.status, r.buildOutput ?? null, r.stdout ?? null, r.stderr ?? null,
      r.exitCode ?? null, r.time ?? null, r.memory ?? null, id]
  );
  return q.rows[0];
}
