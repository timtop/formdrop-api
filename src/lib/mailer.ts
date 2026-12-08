import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string | null;
}

// Without SMTP_URL, messages are rendered but not delivered: logged in
// development and collected in `outbox` for tests.
const transport = env.SMTP_URL
  ? nodemailer.createTransport(env.SMTP_URL)
  : nodemailer.createTransport({ jsonTransport: true });

export const outbox: MailMessage[] = [];

export async function sendMail(message: MailMessage) {
  await transport.sendMail({
    from: env.MAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    replyTo: message.replyTo ?? undefined,
  });
  if (env.SMTP_URL) return;
  if (env.isTest) outbox.push(message);
  else logger.info({ to: message.to, subject: message.subject, text: message.text }, 'email not delivered: SMTP_URL is not set');
}

/** Sends without blocking the request; failures are logged. */
export function sendMailInBackground(message: MailMessage) {
  sendMail(message).catch((err) => logger.error({ err, to: message.to }, 'failed to send email'));
}
