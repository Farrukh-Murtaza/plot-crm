import { prisma } from './prisma.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env, isProduction } from '../config/env.js';
import { AppError } from './errors.js';

export interface Mail {
    to: string;
    subject: string;
    text: string;
    html?: string;
    attachments?: { filename: string; content: Buffer; contentType: string }[];
    replyTo?: string;
}

const smtp = env.SMTP_HOST
    ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE,
          auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
          // Only what we hand it: never let message fields read files or URLs.
          disableFileAccess: true,
          disableUrlAccess: true,
      })
    : null;

/** Builds the raw message without sending it (development outbox). */
const toEml = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix', disableFileAccess: true, disableUrlAccess: true });

/**
 * Sends an email through SMTP. Without SMTP in development, saves it as an
 * .eml file in OUTBOX_DIR so it can be opened and checked; in production
 * that's an error, so a slip is never silently "sent" nowhere.
 */
export async function sendMail(mail: Mail): Promise<{ delivered: 'smtp' } | { delivered: 'outbox'; file: string }> {
    // Without MAIL_FROM, send as the society's own name.
    const name = (await prisma.settings.findUnique({ where: { id: 1 }, select: { siteTitle: true, companyName: true } }).catch(() => null));
    const display = (name?.siteTitle || name?.companyName || 'Housing Society').replace(/["<>]/g, '');
    const from = env.MAIL_FROM ?? (env.SMTP_USER ? `"${display}" <${env.SMTP_USER}>` : `"${display}" <no-reply@localhost>`);
    const message = { from, ...mail };

    if (smtp) {
        try {
            await smtp.sendMail(message);
        } catch (err) {
            console.error('Email failed:', err);
            throw new AppError(502, "The email server didn't accept the message. Check the SMTP settings and try again.");
        }
        return { delivered: 'smtp' };
    }

    if (isProduction) throw new AppError(503, 'Email is not set up on the server (SMTP_HOST)');

    const built = await toEml.sendMail(message);
    const dir = path.resolve(env.OUTBOX_DIR);
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${mail.to.replace(/[^\w@.-]/g, '_')}.eml`);
    await writeFile(file, built.message as Buffer);
    console.log(`[dev] email to ${mail.to} saved to ${file}`);
    return { delivered: 'outbox', file };
}
