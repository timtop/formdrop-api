import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { currentUser, requireAuth } from '../../middleware/auth.js';
import { submissionsRouter } from '../submissions/submissions.routes.js';
import { createFormSchema, updateFormSchema } from './forms.schemas.js';
import * as forms from './forms.service.js';

export const formsRouter = Router();
formsRouter.use(requireAuth);

formsRouter.get('/', (req, res) => {
  res.json({ forms: forms.listForms(currentUser(req)) });
});

formsRouter.post('/', (req, res) => {
  res.status(201).json({ form: forms.createForm(currentUser(req), parse(createFormSchema, req.body)) });
});

formsRouter.get('/:hashid', (req, res) => {
  res.json({ form: forms.getOwnedForm(currentUser(req), req.params.hashid).form });
});

formsRouter.patch('/:hashid', (req, res) => {
  const changes = parse(updateFormSchema, req.body);
  res.json({ form: forms.updateOwnedForm(currentUser(req), req.params.hashid, changes) });
});

formsRouter.delete('/:hashid', (req, res) => {
  forms.deleteOwnedForm(currentUser(req), req.params.hashid);
  res.status(204).end();
});

formsRouter.use('/:hashid', submissionsRouter);
