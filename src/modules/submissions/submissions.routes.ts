import { Router } from 'express';
import { z } from 'zod';
import { notFound, parse } from '../../lib/errors.js';
import { currentUser } from '../../middleware/auth.js';
import { getOwnedForm } from '../forms/forms.service.js';
import { toCsv } from './csv.js';
import {
  allSubmissionsForExport,
  deleteSubmission,
  findSubmission,
  pageSubmissions,
  setSubmissionSpam,
} from './submissions.repository.js';

// Mounted at /api/forms/:hashid behind requireAuth.
export const submissionsRouter = Router({ mergeParams: true });

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  spam: z.enum(['0', '1', 'true', 'false']).default('0').transform((v) => v === '1' || v === 'true'),
});

const idParam = z.object({ id: z.coerce.number({ error: 'Invalid submission id' }).int().positive() });

const formFor = (req: { params: Record<string, string> } & Parameters<typeof currentUser>[0]) =>
  getOwnedForm(currentUser(req), req.params.hashid!);

submissionsRouter.get('/submissions', (req, res) => {
  const { id } = formFor(req);
  res.json(pageSubmissions(id, parse(listQuery, req.query)));
});

submissionsRouter.patch('/submissions/:id', (req, res) => {
  const form = formFor(req);
  const { id } = parse(idParam, req.params);
  const { spam } = parse(z.object({ spam: z.boolean({ error: 'spam must be a boolean' }) }), req.body);
  if (!setSubmissionSpam(form.id, id, spam)) throw notFound('Submission not found');
  res.json({ submission: findSubmission(form.id, id) });
});

submissionsRouter.delete('/submissions/:id', (req, res) => {
  const form = formFor(req);
  const { id } = parse(idParam, req.params);
  if (!deleteSubmission(form.id, id)) throw notFound('Submission not found');
  res.status(204).end();
});

submissionsRouter.get('/export', (req, res) => {
  const { id, form } = formFor(req);
  res
    .type('text/csv')
    .attachment(`${form.hashid}-submissions.csv`)
    .send(toCsv(allSubmissionsForExport(id)));
});
