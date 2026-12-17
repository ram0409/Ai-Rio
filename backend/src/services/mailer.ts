import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

const transport = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;

async function send(to: string, subject: string, text: string) {
  if (!transport) {
    // Links are secrets: print them only outside production.
    if (env.isProd) logger.warn({ subject }, 'SMTP_URL is not set, email was not sent');
    else logger.info(`[email to ${to}] ${subject}: ${text}`);
    return;
  }
  try {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
  } catch (err) {
    logger.error({ err }, 'Email delivery failed');
  }
}

export const sendVerification = (to: string, token: string) =>
  send(to, 'Verify your HealthMate AI email', `Open ${env.webOrigins[0]}/verify-email?token=${token} to verify your email.`);

export const sendPasswordReset = (to: string, token: string) =>
  send(to, 'Reset your HealthMate AI password', `Open ${env.webOrigins[0]}/reset-password?token=${token} within 30 minutes. Ignore this if you did not ask for it.`);
