import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authenticate, requirePermission } from './middleware/auth.js';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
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

export function createApp() {
    const app = express();

    app.disable('x-powered-by');
    if (env.TRUST_PROXY) app.set('trust proxy', 1);
    app.use(helmet());
    app.use(cors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()), credentials: true }));
    app.use(express.json({ limit: '1mb' }));
    app.use(cookieParser());

    // Public
    app.use('/api/health', healthRouter);
    app.use('/api/auth', authRouter);
    app.use('/api/public', publicRouter);

    // Staff (permission checked per route)
    app.use('/api/users', usersRouter);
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
    app.use('/api/reports', authenticate, requirePermission('reports:read'), reportsRouter);

    // Customer portal
    app.use('/api/me', portalRouter);

    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
