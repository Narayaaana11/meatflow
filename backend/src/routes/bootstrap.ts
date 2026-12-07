import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { DEMO_SHOP_ID } from '../lib/seedData';
import { loadShopBootstrap, resetDemoShopData } from '../lib/shopState';
import { getRolePermissionsMap, requireAdminRole, requireAuth } from '../middleware/auth';

export const bootstrapRoutes = new OpenAPIHono<AppBindings>();
bootstrapRoutes.use('/bootstrap', requireAuth);
bootstrapRoutes.use('/shop', requireAuth, requireAdminRole);
bootstrapRoutes.use('/shop/branch', requireAuth, requireAdminRole);
bootstrapRoutes.use('/shop/reset-demo', requireAuth, requireAdminRole);

const bootstrapRoute = createRoute({
  method: 'get',
  path: '/bootstrap',
  tags: ['Shop'],
  responses: {
    200: { description: 'Complete shop state for client startup' },
    404: { description: 'Shop not found' },
  },
});

bootstrapRoutes.openapi(bootstrapRoute, async (c) => {
  const auth = c.get('auth');
  const [data, permissionsMap] = await Promise.all([
    loadShopBootstrap(c.env.DB, auth.shopId),
    getRolePermissionsMap(c.env.DB, auth.shopId, auth.role),
  ]);
  if (!data) {
    return c.json({ error: 'Shop not found' }, 404);
  }
  return c.json(
    {
      ...data,
      currentUser: {
        id: auth.userId,
        name: auth.name,
        role: auth.role,
        mobile: auth.mobile,
        permissions: permissionsMap,
      },
    },
    200
  );
});

const updateShopRoute = createRoute({
  method: 'patch',
  path: '/shop',
  tags: ['Shop'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            name: z.string().optional(),
            owner: z.string().optional(),
            mobile: z.string().optional(),
            email: z.string().optional(),
            address: z.string().optional(),
            state: z.string().optional(),
            district: z.string().optional(),
            city: z.string().optional(),
            pin: z.string().optional(),
            gstin: z.string().optional(),
            language: z.string().optional(),
            receiptWidth: z.string().optional(),
            branch: z.string().optional(),
            branches: z.array(z.string()).optional(),
            rules: z.record(z.any()).optional(),
            categories: z.array(z.string()).optional(),
            operations: z.array(z.string()).optional(),
            chickenApiDismissed: z.boolean().optional(),
            upiVpa: z.string().optional(),
            upiPayeeName: z.string().optional(),
            autoPrintUpi: z.boolean().optional(),
            upiProvider: z
              .enum(['DIRECT_VPA', 'BANK_DYNAMIC_WEBHOOK', 'PHONEPE_DYNAMIC', 'PAYTM_DYNAMIC', 'RAZORPAY_QR'])
              .optional(),
            upiMerchantId: z.string().optional(),
            upiApiKey: z.string().optional(),
            upiApiSecret: z.string().optional(),
            upiSaltIndex: z.string().optional(),
            upiWebhookSecret: z.string().optional(),
            upiEnv: z.enum(['SANDBOX', 'PRODUCTION']).optional(),
            upiUniquePaise: z.boolean().optional(),
            platformFeePerOrder: z.number().nonnegative().optional(),
            clearUpiSecrets: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Shop updated' },
  },
});

bootstrapRoutes.openapi(updateShopRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');

  const current = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?')
    .bind(auth.shopId)
    .first<Record<string, unknown>>();
  if (!current) return c.json({ error: 'Shop not found' }, 404);

  const nextBranches = body.branches && body.branches.length > 0 ? body.branches : undefined;
  const nextActiveBranch = body.branch ?? (nextBranches && !nextBranches.includes(String(current.branch)) ? nextBranches[0] : undefined);

  const isMasked = (val?: string) => !val || val.includes('••••');
  const nextApiKey = body.clearUpiSecrets
    ? ''
    : body.upiApiKey !== undefined && !isMasked(body.upiApiKey)
      ? body.upiApiKey.trim()
      : (current.upi_api_key ?? '');
  const nextApiSecret = body.clearUpiSecrets
    ? ''
    : body.upiApiSecret !== undefined && !isMasked(body.upiApiSecret)
      ? body.upiApiSecret.trim()
      : (current.upi_api_secret ?? '');
  const nextWebhookSecret = body.clearUpiSecrets
    ? ''
    : body.upiWebhookSecret !== undefined && !isMasked(body.upiWebhookSecret)
      ? body.upiWebhookSecret.trim()
      : (current.upi_webhook_secret ?? '');

  await c.env.DB.prepare(
    `UPDATE shops SET
      name = ?,
      owner_name = ?,
      mobile = ?,
      email = ?,
      address = ?,
      state = ?,
      district = ?,
      city = ?,
      pin = ?,
      gstin = ?,
      language = ?,
      receipt_width = ?,
      branch = ?,
      branches_json = ?,
      rules_json = ?,
      categories_json = ?,
      operations_json = ?,
      chicken_api_dismissed = ?,
      upi_vpa = ?,
      upi_payee_name = ?,
      auto_print_upi = ?,
      upi_provider = ?,
      upi_merchant_id = ?,
      upi_api_key = ?,
      upi_api_secret = ?,
      upi_salt_index = ?,
      upi_webhook_secret = ?,
      upi_env = ?,
      upi_unique_paise = ?,
      platform_fee_per_order = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      body.name ?? current.name,
      body.owner ?? current.owner_name,
      body.mobile ?? current.mobile,
      body.email ?? current.email,
      body.address ?? current.address,
      body.state ?? current.state,
      body.district ?? current.district,
      body.city ?? current.city,
      body.pin ?? current.pin,
      body.gstin ?? current.gstin,
      body.language ?? current.language,
      body.receiptWidth ?? current.receipt_width,
      nextActiveBranch ?? current.branch,
      nextBranches ? JSON.stringify(nextBranches) : current.branches_json,
      body.rules ? JSON.stringify(body.rules) : current.rules_json,
      body.categories ? JSON.stringify(body.categories) : current.categories_json,
      body.operations ? JSON.stringify(body.operations) : current.operations_json,
      body.chickenApiDismissed !== undefined
        ? body.chickenApiDismissed
          ? 1
          : 0
        : current.chicken_api_dismissed,
      body.upiVpa !== undefined ? body.upiVpa : (current.upi_vpa ?? ''),
      body.upiPayeeName !== undefined ? body.upiPayeeName : (current.upi_payee_name ?? ''),
      body.autoPrintUpi !== undefined ? (body.autoPrintUpi ? 1 : 0) : (current.auto_print_upi ?? 1),
      body.upiProvider ?? current.upi_provider ?? 'DIRECT_VPA',
      body.upiMerchantId !== undefined ? body.upiMerchantId.trim() : (current.upi_merchant_id ?? ''),
      nextApiKey,
      nextApiSecret,
      body.upiSaltIndex !== undefined ? body.upiSaltIndex.trim() || '1' : (current.upi_salt_index ?? '1'),
      nextWebhookSecret,
      body.upiEnv ?? current.upi_env ?? 'SANDBOX',
      body.upiUniquePaise !== undefined ? (body.upiUniquePaise ? 1 : 0) : (current.upi_unique_paise ?? 0),
      body.platformFeePerOrder !== undefined
        ? Number(body.platformFeePerOrder)
        : Number(current.platform_fee_per_order ?? 0),
      auth.shopId
    )
    .run();

  const updated = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ shop: updated?.shop, chickenApiDismissed: updated?.chickenApiDismissed }, 200);
});

bootstrapRoutes.patch('/shop/branch', async (c) => {
  const auth = c.get('auth');
  const { branch } = await c.req.json<{ branch: string }>();
  const current = await c.env.DB.prepare('SELECT branches_json FROM shops WHERE id = ?')
    .bind(auth.shopId)
    .first<{ branches_json: string }>();
  if (!current) return c.json({ error: 'Shop not found' }, 404);

  const branches = JSON.parse(current.branches_json || '[]') as string[];
  if (!branch || (branches.length > 0 && !branches.includes(branch))) {
    return c.json({ error: 'Invalid branch selection' }, 400);
  }

  await c.env.DB.prepare("UPDATE shops SET branch = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(branch, auth.shopId)
    .run();

  const updated = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ shop: updated?.shop }, 200);
});

bootstrapRoutes.post('/shop/reset-demo', async (c) => {
  const auth = c.get('auth');
  if (auth.shopId !== DEMO_SHOP_ID) {
    return c.json({ error: 'Only the demo shop can be reset to demo defaults' }, 403);
  }
  await resetDemoShopData(c.env.DB, auth.shopId);
  const data = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json(data, 200);
});
