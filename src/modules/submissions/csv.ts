import type { Submission } from './submissions.repository.js';

const cell = (value: unknown) => {
  let s = value == null ? '' : String(value);
  // Stop spreadsheet apps from evaluating submitted values as formulas.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(submissions: Submission[]) {
  const fields = [...new Set(submissions.flatMap((s) => Object.keys(s.data)))];
  const header = ['submitted_at', ...fields];
  const rows = submissions.map((s) => [s.createdAt, ...fields.map((f) => s.data[f])]);
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
