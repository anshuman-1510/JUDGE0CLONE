import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { submissionSchema, batchSubmissionSchema } from '../validation';
import { ApiError } from '../../middleware/errorHandler';
import { serializeSubmission } from '../serializers';
import { config } from '../../config/config';
import {
  createSubmission,
  waitForResult,
} from '../../services/submissionService';
import {
  getSubmissionByToken,
  getSubmissionsByTokens,
  listSubmissions,
  deleteSubmission,
} from '../../db/submissionsRepo';

const router = Router();

function parseFields(req: Request): string[] | null {
  const raw = req.query.fields as string | undefined;
  if (!raw) return null;
  return raw.split(',').map((f) => f.trim()).filter(Boolean);
}

router.post('/submissions', async (req: Request, res: Response) => {
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(422, 'Validation failed', parsed.error.flatten());
  }

  const wait = req.query.wait === 'true';
  if (wait && !config.enableWaitResult) {
    throw new ApiError(422, 'wait=true is disabled on this server (ENABLE_WAIT_RESULT=false)');
  }

  const row = await createSubmission(parsed.data);

  if (wait) {
    const finished = await waitForResult(row.token, config.waitTimeoutMs);
    return res.status(201).json(serializeSubmission(finished, parseFields(req)));
  }

  return res.status(201).json({ token: row.token });
});

router.get('/submissions/:token', async (req: Request, res: Response) => {
  const row = await getSubmissionByToken(req.params.token);
  if (!row) throw new ApiError(404, 'Submission not found');
  return res.json(serializeSubmission(row, parseFields(req)));
});

router.get('/submissions', async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);
  const rows = await listSubmissions(limit, offset);
  return res.json({
    submissions: rows.map((r) => serializeSubmission(r, parseFields(req))),
  });
});

router.delete('/submissions/:token', async (req: Request, res: Response) => {
  if (!config.enableSubmissionDelete) {
    throw new ApiError(403, 'Submission deletion is disabled on this server');
  }
  const existing = await getSubmissionByToken(req.params.token);
  if (!existing) throw new ApiError(404, 'Submission not found');
  if (existing.status_id === 1 || existing.status_id === 2) {
    throw new ApiError(400, `Submission cannot be deleted while status is ${existing.status_id}`);
  }
  const ok = await deleteSubmission(req.params.token);
  if (!ok) throw new ApiError(404, 'Submission not found');
  return res.status(204).send();
});

router.post('/submissions/batch', async (req: Request, res: Response) => {
  if (!config.enableBatchedSubmissions) {
    throw new ApiError(403, 'Batch submissions are disabled on this server');
  }
  const parsed = batchSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(422, 'Validation failed', parsed.error.flatten());
  }
  if (parsed.data.submissions.length > config.maxSubmissionBatchSize) {
    throw new ApiError(
      422,
      `Batch too large. Max allowed: ${config.maxSubmissionBatchSize}`
    );
  }

  const batchId = uuidv4();
  const tokens: string[] = [];
  for (const sub of parsed.data.submissions) {
    const row = await createSubmission(sub, batchId);
    tokens.push(row.token);
  }

  return res.status(201).json(tokens.map((t) => ({ token: t })));
});

router.get('/submissions/batch', async (req: Request, res: Response) => {
  const tokensRaw = req.query['tokens[]'] ?? req.query.tokens;
  if (!tokensRaw) throw new ApiError(422, 'tokens[] query parameter is required');
  const tokens = Array.isArray(tokensRaw) ? (tokensRaw as string[]) : String(tokensRaw).split(',');
  const rows = await getSubmissionsByTokens(tokens);
  return res.json({ submissions: rows.map((r) => serializeSubmission(r, parseFields(req))) });
});

export default router;
