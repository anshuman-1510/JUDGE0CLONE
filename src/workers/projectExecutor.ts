import { getProjectRun, markProjectProcessing, finishProjectRun } from '../db/projectRunsRepo';
import { getLanguageById } from '../languages/registry';
import { runProjectInSandbox } from '../sandbox/projectRunner';

export async function executeProjectRun(id: string) {
  const row = await getProjectRun(id);
  if (!row) return;
  await markProjectProcessing(id);
  const language = getLanguageById(row.language_id);
  if (!language) return finishProjectRun(id, { status: 'INTERNAL_ERROR', stderr: `Unknown language_id ${row.language_id}` });
  const result = await runProjectInSandbox({
    id, language, archive: row.archive, setupCommand: row.setup_command, buildCommand: row.build_command,
    runCommand: row.run_command, workingDirectory: row.working_directory, stdin: row.stdin,
    enableNetwork: row.enable_network, cpuTimeLimitSec: Number(row.cpu_time_limit),
    wallTimeLimitSec: Number(row.wall_time_limit), memoryLimitKb: row.memory_limit, maxProcesses: row.max_processes,
  });
  return finishProjectRun(id, { status: result.status, buildOutput: result.buildOutput, stdout: result.stdout,
    stderr: result.stderr, exitCode: result.exitCode, time: result.timeSec, memory: result.memoryKb });
}
