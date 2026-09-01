import { v4 as uuidv4 } from 'uuid';
import { getLanguageById } from '../languages/registry';
import { createProjectRun, getProjectRun } from '../db/projectRunsRepo';
import { enqueueProjectRun } from '../queue/projectQueue';
import { config } from '../config/config';

export interface ProjectRunInput {
  languageId: number;
  archiveBase64: string;
  setupCommand?: string | null;
  buildCommand?: string | null;
  runCommand?: string | null;
  workingDirectory?: string;
  stdin?: string;
  enableNetwork?: boolean;
}

export async function createAndQueueProjectRun(input: ProjectRunInput) {
  const language = getLanguageById(input.languageId);
  if (!language) throw new Error(`Unknown language_id ${input.languageId}`);
  const archive = Buffer.from(input.archiveBase64, 'base64');
  if (!archive.length) throw new Error('project_archive must contain a base64 ZIP archive');
  if (archive.length > config.projectRuns.maxArchiveBytes) throw new Error(`Project archive is too large. Max ${config.projectRuns.maxArchiveBytes} bytes`);
  for (const c of [input.setupCommand, input.buildCommand, input.runCommand]) {
    if (c && c.length > config.projectRuns.maxCommandLength) throw new Error('Project command is too long');
  }
  const workingDirectory = input.workingDirectory ?? '.';
  if (workingDirectory.length > config.projectRuns.maxWorkingDirectoryLength) throw new Error('working_directory is too long');
  const id = uuidv4();
  await createProjectRun({
    id, languageId: input.languageId, archive,
    setupCommand: input.setupCommand, buildCommand: input.buildCommand, runCommand: input.runCommand,
    workingDirectory, stdin: input.stdin ?? '', enableNetwork: input.enableNetwork ?? false,
    cpuTimeLimit: Math.min(config.defaults.cpuTimeLimit, config.maxLimits.cpuTimeLimit),
    wallTimeLimit: Math.min(config.defaults.wallTimeLimit, config.maxLimits.wallTimeLimit),
    memoryLimit: Math.min(config.defaults.memoryLimit, config.maxLimits.memoryLimit),
    maxProcesses: Math.min(config.defaults.maxProcesses, config.maxLimits.maxProcesses),
  });
  await enqueueProjectRun(id);
  return { id };
}

export async function waitForProjectRun(id: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const row = await getProjectRun(id);
    if (!row) return null;
    if (row.status !== 'IN_QUEUE' && row.status !== 'PROCESSING') return row;
    await new Promise((r) => setTimeout(r, 150));
  }
  return getProjectRun(id);
}
