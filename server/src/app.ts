import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { brandHtml, getBranding } from './modules/website/branding.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authenticate } from './middleware/auth.js';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { rolesRouter } from './modules/users/roles.routes.js';
import { customersRouter } from './modules/customers/customers.routes.js';
import { propertiesRouter } from './modules/properties/properties.routes.js';
import { salesRouter } from './modules/sales/sales.routes.js';
import { propertyPaymentsRouter, paymentsRouter } from './modules/payments/payments.routes.js';
import { portalRouter } from './modules/portal/portal.routes.js';
import { accountsRouter } from './modules/accounts/accounts.routes.js';
import { journalRouter } from './modules/journal/journal.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { documentsRouter, propertyDocumentsRouter } from './modules/documents/documents.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { periodsRouter } from './modules/periods/periods.routes.js';
import { projectsRouter } from './modules/society/projects.routes.js';
import { billsRouter, vendorsRouter } from './modules/society/expenses.routes.js';
import { duesRouter } from './modules/society/dues.routes.js';
import { publicRouter } from './modules/website/public.routes.js';
import { websiteRouter } from './modules/website/website.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { savedReportsRouter } from './modules/reports/savedReports.routes.js';
import { auditTrail } from './middleware/audit.js';

export function createApp() {
    const app = express();

    app.disable('x-powered-by');
    if (env.TRUST_PROXY) app.set('trust proxy', 1);
    app.use(helmet());
    app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()), credentials: true }));
    app.use(express.json({ limit: '1mb' }));
    app.use(cookieParser());
    app.use(auditTrail);

    // Public
    app.use('/api/health', healthRouter);
    app.use('/api/auth', authRouter);
    app.use('/api/public', publicRouter);

    // Staff (permission checked per route)
    app.use('/api/users', usersRouter);
    app.use('/api/roles', rolesRouter);
    app.use('/api/customers', customersRouter);
    app.use('/api/properties/:propertyId/payments', propertyPaymentsRouter);
    app.use('/api/properties/:propertyId/documents', propertyDocumentsRouter);
    app.use('/api/properties/:propertyId', salesRouter);
    app.use('/api/properties', propertiesRouter);
    app.use('/api/payments', paymentsRouter);
    app.use('/api/documents', documentsRouter);
    app.use('/api/accounts', authenticate, accountsRouter);
    app.use('/api/journal-entries', authenticate, journalRouter);
    app.use('/api/fiscal-periods', periodsRouter);
    app.use('/api/settings', settingsRouter);
    app.use('/api/projects', projectsRouter);
    app.use('/api/vendors', vendorsRouter);
    app.use('/api/bills', billsRouter);
    app.use('/api/dues', duesRouter);
    app.use('/api/website', websiteRouter);
    app.use('/api/audit-logs', auditRouter);
    app.use('/api/saved-reports', savedReportsRouter);
    app.use('/api/reports', authenticate, reportsRouter);

    // Customer portal
    app.use('/api/me', portalRouter);

    // In production the built web app is served from here too: one address, so the
    // sameSite=strict refresh cookie works and no CORS is needed.
    const webDist = env.WEB_DIST ?? path.resolve(process.cwd(), '../web/dist');
    if (existsSync(path.join(webDist, 'index.html'))) {
        const indexHtml = readFileSync(path.join(webDist, 'index.html'), 'utf8');
        const origin = (req: express.Request) => `${req.protocol}://${req.get('host')}`;

        app.get('/robots.txt', (req, res) => {
            res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin(req)}/sitemap.xml\n`);
        });
        app.get('/sitemap.xml', (req, res) => {
            res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin(req)}/</loc></url></urlset>\n`);
        });
        app.use('/assets', express.static(path.join(webDist, 'assets'), { immutable: true, maxAge: '1y' }));
        app.use(express.static(webDist, { index: false, maxAge: '1h' }));
        // Client-side routes (/, /login, /properties/…) all load the app's index.html,
        // with the society's title, favicon and link-preview tags filled in.
        app.get(/^(?!\/api(\/|$)).*/, async (req, res) => {
            res.set('Cache-Control', 'no-cache').type('html').send(brandHtml(indexHtml, await getBranding(), origin(req)));
        });
    }

    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
