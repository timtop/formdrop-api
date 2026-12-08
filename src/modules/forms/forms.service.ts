import { randomId } from '../../lib/crypto.js';
import { notFound } from '../../lib/errors.js';
import type { User } from '../users/users.repository.js';
import {
  deleteForm,
  findFormForUser,
  hashidExists,
  insertForm,
  listFormsForUser,
  updateForm,
  type FormUpdate,
} from './forms.repository.js';

export const listForms = (user: User) => listFormsForUser(user.id);

/** Loads a form owned by `user` or throws 404. Returns the internal id alongside the public shape. */
export function getOwnedForm(user: User, hashid: string) {
  const found = findFormForUser(hashid, user.id);
  if (!found) throw notFound('Form not found');
  return found;
}

export function createForm(user: User, input: { name: string; notifyEmail?: string | null }) {
  let hashid = randomId(8);
  while (hashidExists(hashid)) hashid = randomId(8);
  insertForm({ userId: user.id, hashid, name: input.name, notifyEmail: input.notifyEmail ?? user.email });
  return getOwnedForm(user, hashid).form;
}

export function updateOwnedForm(user: User, hashid: string, changes: FormUpdate) {
  const { id } = getOwnedForm(user, hashid);
  updateForm(id, changes);
  return getOwnedForm(user, hashid).form;
}

export function deleteOwnedForm(user: User, hashid: string) {
  deleteForm(getOwnedForm(user, hashid).id);
}
