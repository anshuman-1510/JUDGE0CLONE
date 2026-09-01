import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../../middleware/errorHandler';
import { config } from '../../config/config';
import { createAndQueueProjectRun, waitForProjectRun } from '../../services/projectRunService';
import { getProjectRun } from '../../db/projectRunsRepo';

const router = Router();
const schema = z.object({
  language_id: z.number().int().positive(),
  project_archive: z.string().min(10),
  setup_command: z.string().max(4000).optional().nullable(),
  build_command: z.string().max(4000).optional().nullable(),
  run_command: z.string().max(4000).optional().nullable(),
  working_directory: z.string().max(500).optional().default('.'),
  stdin: z.string().max(1_000_000).optional().default(''),
  enable_network: z.boolean().optional().default(false),
});

function serialize(row: any) {
  return {
    id: row.id,
    language_id: row.language_id,
    status: row.status,
    build_output: row.build_output,
    stdout: row.stdout,
    stderr: row.stderr,
    exit_code: row.exit_code,
    time: row.time === null ? null : Number(row.time),
    memory: row.memory,
    created_at: row.created_at,
    started_at: row.started_at,
    finished_at: row.finished_at,
  };
}

router.post('/project-runs', async (req: Request, res: Response) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(422, 'Validation failed', parsed.error.flatten());
  try {
    const created = await createAndQueueProjectRun({
      languageId: parsed.data.language_id,
      archiveBase64: parsed.data.project_archive,
      setupCommand: parsed.data.setup_command,
      buildCommand: parsed.data.build_command,
      runCommand: parsed.data.run_command,
      workingDirectory: parsed.data.working_directory,
      stdin: parsed.data.stdin,
      enableNetwork: parsed.data.enable_network,
    });
    const wait = req.query.wait === 'true';
    if (wait) {
      const row = await waitForProjectRun(created.id, config.waitTimeoutMs);
      if (!row) throw new ApiError(404, 'Project run not found');
      return res.status(201).json(serialize(row));
    }
    return res.status(201).json({ id: created.id });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(422, err instanceof Error ? err.message : String(err));
  }
});

router.get('/project-runs/:id', async (req: Request, res: Response) => {
  const row = await getProjectRun(req.params.id);
  if (!row) throw new ApiError(404, 'Project run not found');
  return res.json(serialize(row));
});

export default router;
