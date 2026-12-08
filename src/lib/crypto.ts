import crypto from 'node:crypto';

export const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Unbiased random id from a lowercase alphanumeric alphabet. */
export function randomId(length = 8) {
  let id = '';
  for (let i = 0; i < length; i++) id += ID_ALPHABET[crypto.randomInt(ID_ALPHABET.length)];
  return id;
}

export const nowIso = () => new Date().toISOString();
export const addMs = (ms: number) => new Date(Date.now() + ms);
