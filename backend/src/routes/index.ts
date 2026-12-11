import { Router } from 'express';
import authRoutes from '../../../src/server/routes/auth.ts';
import saasRoutes from '../../../src/server/routes/saas.ts';
import companyRoutes from '../../../src/server/routes/company.ts';
import usersRoutes from '../../../src/server/routes/users.ts';
import clientsRoutes from '../../../src/server/routes/clients.ts';
import jobsRoutes from '../../../src/server/routes/jobs.ts';
import dashboardRoutes from '../../../src/server/routes/dashboard.ts';
import customsRoutes from '../modules/m07-customs/customs.routes.ts';
import portRoutes from '../modules/m08-port-shipping/port.routes.ts';
import transportRoutes from '../modules/m10-transport/transport.routes.ts';
import invoicesRoutes from '../modules/m13-billing/invoices.routes.ts';
import accountingRoutes from '../modules/m14-accounting/accounting.routes.ts';
import billsRoutes from '../modules/m15-bill-processing/bills.routes.ts';
import workspaceRecordsRoutes from '../../../src/server/routes/workspace-records.ts';
import costsRoutes from '../modules/m16-cost-management/costs.routes.ts';
import vendorsRoutes from '../../../src/server/routes/vendors.ts';
import reportsRoutes from '../../../src/server/routes/reports.ts';
import documentsRoutes from '../../../src/server/routes/documents.ts';

const apiV1 = Router();

apiV1.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ANZ C&F ERP API',
    timezone: 'Asia/Dhaka',
    timestamp: new Date().toISOString(),
  });
});

// Versioned REST API routes for operational and administration features.
apiV1.use('/auth', authRoutes);
apiV1.use('/saas', saasRoutes);
apiV1.use('/company', companyRoutes);
apiV1.use('/', usersRoutes);              // /users, /roles
apiV1.use('/clients', clientsRoutes);
apiV1.use('/jobs', jobsRoutes);
apiV1.use('/customs', customsRoutes);
apiV1.use('/port', portRoutes);
apiV1.use('/transport', transportRoutes);
apiV1.use('/invoices', invoicesRoutes);
apiV1.use('/accounting', accountingRoutes);
apiV1.use('/bills', billsRoutes);
apiV1.use('/workspace-records', workspaceRecordsRoutes);
apiV1.use('/documents', documentsRoutes);
apiV1.use('/costs', costsRoutes);
apiV1.use('/vendors', vendorsRoutes);
apiV1.use('/reports', reportsRoutes);
apiV1.use('/', dashboardRoutes);          // Dashboard, reports and audit routes

export default apiV1;
