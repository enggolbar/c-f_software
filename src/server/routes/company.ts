import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, updateAndFetch } from '../../db/index.ts';
import { companies } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { writeAuditLog } from '../lib/audit.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const companyUpdateSchema = z.object({
  registeredName: z.string().min(2).max(200),
  tradeName: z.string().max(200).optional().default(''),
  logoUrl: z.string().url().max(1000).or(z.literal('')).optional().default(''),
  address: z.string().max(500).optional().default(''),
  city: z.string().max(100).optional().default('Chattogram'),
  phone: z.string().max(50).optional().default(''),
  email: z.string().email().or(z.literal('')).optional().default(''),
  website: z.string().max(200).optional().default(''),
  tradeLicenseNo: z.string().max(100).optional().default(''),
  binNumber: z.string().max(100).optional().default(''),
  tinNumber: z.string().max(100).optional().default(''),
  cnfLicenseNo: z.string().max(120).optional().default(''),
  customsRegRef: z.string().max(120).optional().default(''),
  authorizedPerson: z.string().max(150).optional().default(''),
  bankName: z.string().max(150).optional().default(''),
  bankBranch: z.string().max(150).optional().default(''),
  bankAccountNo: z.string().max(80).optional().default(''),
  bankRoutingNo: z.string().max(40).optional().default(''),
  financialYearStart: z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/).optional().default('07-01'),
  invoicePrefix: z.string().max(20).optional().default('INV-'),
  jobPrefixImport: z.string().max(20).optional().default('IMP-'),
  jobPrefixExport: z.string().max(20).optional().default('EXP-'),
  defaultCurrency: z.enum(['BDT', 'USD', 'EUR', 'GBP']).optional().default('BDT'),
});

router.get('/', requirePermission('company:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.tenantId, tenantId))
      .limit(1);

    if (!company) {
      return res.status(404).json({ error: 'Company profile not found for this tenant.' });
    }

    return res.json({ company });
  } catch (error) {
    console.error('Fetch company profile failed:', error);
    return res.status(500).json({ error: 'Unable to fetch company profile.' });
  }
});

router.put('/', requirePermission('company:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = companyUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid company profile data.' });
    }

    const [updated] = await updateAndFetch(db, companies, eq(companies.tenantId, tenantId), {
        ...parsed.data,
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      });

    if (!updated) {
      return res.status(404).json({ error: 'Company profile not found.' });
    }

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'company',
      resourceType: 'company_profile',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: { registeredName: updated.registeredName, binNumber: updated.binNumber },
    });

    return res.json({ company: updated });
  } catch (error) {
    console.error('Update company profile failed:', error);
    return res.status(500).json({ error: 'Unable to update company profile.' });
  }
});

export default router;
