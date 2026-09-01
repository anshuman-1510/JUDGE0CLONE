import { Router, Request, Response } from 'express';
import { STATUS } from '../../types/status';

const router = Router();

router.get('/statuses', (_req: Request, res: Response) => {
  res.json(Object.values(STATUS));
});

export default router;
