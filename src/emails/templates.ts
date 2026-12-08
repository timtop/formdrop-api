const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const layout = (body: string) => `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f7f7f5;font-family:system-ui,sans-serif;color:#1c1c1a">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e3e3de;border-radius:10px;padding:24px">
${body}
</div></body></html>`;

export function submissionNotification(input: {
  formName: string;
  subject: string | null;
  data: Record<string, string>;
  dashboardUrl: string;
}) {
  const subject = input.subject || `New submission: ${input.formName}`;
  const entries = Object.entries(input.data);

  const text = [
    `New submission to "${input.formName}"`,
    '',
    ...entries.map(([k, v]) => `${k}: ${v}`),
    '',
    `View all submissions: ${input.dashboardUrl}`,
  ].join('\n');

  const rows = entries
    .map(
      ([k, v]) => `<tr>
  <td style="padding:8px 12px 8px 0;color:#6b6b66;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td>
  <td style="padding:8px 0;white-space:pre-wrap">${escapeHtml(v)}</td>
</tr>`,
    )
    .join('');

  const html = layout(`
<h2 style="margin:0 0 16px;font-size:18px">New submission to “${escapeHtml(input.formName)}”</h2>
<table style="border-collapse:collapse;width:100%;font-size:14px">${rows}</table>
<p style="margin:24px 0 0"><a href="${escapeHtml(input.dashboardUrl)}" style="color:#0f766e">View all submissions</a></p>`);

  return { subject, text, html };
}

export function passwordReset(input: { resetUrl: string; expiresInMinutes: number }) {
  const subject = 'Reset your Formdrop password';
  const text = [
    'Someone asked to reset the password for your Formdrop account.',
    `Open this link within ${input.expiresInMinutes} minutes to choose a new one:`,
    '',
    input.resetUrl,
    '',
    "If you didn't ask for this, ignore this email and your password stays the same.",
  ].join('\n');
  const html = layout(`
<h2 style="margin:0 0 16px;font-size:18px">Reset your password</h2>
<p>Someone asked to reset the password for your Formdrop account. This link works for ${input.expiresInMinutes} minutes.</p>
<p style="margin:24px 0"><a href="${escapeHtml(input.resetUrl)}" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Choose a new password</a></p>
<p style="color:#6b6b66;font-size:13px">If you didn't ask for this, ignore this email and your password stays the same.</p>`);
  return { subject, text, html };
}
