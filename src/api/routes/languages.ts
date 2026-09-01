import { Router, Request, Response } from 'express';
import { listLanguages, getLanguageById } from '../../languages/registry';
import { ApiError } from '../../middleware/errorHandler';

const router = Router();

router.get('/languages', (_req: Request, res: Response) => {
  const langs = listLanguages().map((l) => ({
    id: l.id,
    name: l.name,
    version: l.version,
    is_archived: !!l.isArchived,
  }));
  res.json(langs);
});

router.get('/languages/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const lang = getLanguageById(id);
  if (!lang) throw new ApiError(404, 'Language not found');
  res.json({
    id: lang.id,
    name: lang.name,
    version: lang.version,
    source_file: lang.sourceFile,
    file_extension: lang.fileExtension,
    supports_compiler_options: lang.supportsCompilerOptions,
    supports_command_line_arguments: lang.supportsCommandLineArguments,
    is_archived: !!lang.isArchived,
  });
});

export default router;
