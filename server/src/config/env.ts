import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

const EnvSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required (see .env.example)'),
    /**
     * Max database connections. Leave unset for a normal Postgres (pg default: 10).
     * Set to 1 for the local `prisma dev` server: it mixes up parameterised queries
     * arriving on several connections at once ("bind message supplies N parameters").
     */
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).optional(),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    /** Set when running behind a reverse proxy (nginx, Railway…) so client IPs are correct. */
    TRUST_PROXY: z.stringbool().default(false),

    /** Signs access tokens. Generate with: openssl rand -base64 48 */
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters (openssl rand -base64 48)'),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    /** Refresh token lifetime with "remember me"; without it, 1 day. */
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    /** Login / password-reset attempts allowed per IP per 15 minutes. */
    AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),

    /** Outgoing email (payment slips). Without SMTP_HOST, development saves emails to OUTBOX_DIR instead. */
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    /** true for port 465 (TLS from the start); false for 587 (STARTTLS). */
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    /** e.g. "Royal Estates <accounts@royalestates.pk>" */
    MAIL_FROM: z.string().optional(),
    OUTBOX_DIR: z.string().default('tmp/outbox'),

    /** Built web app to serve (default ../web/dist). Served only if it exists. */
    WEB_DIST: z.string().optional(),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('Invalid environment variables:\n' + z.prettifyError(parsed.error));
    process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
