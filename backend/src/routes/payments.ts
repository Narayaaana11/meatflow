import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AppBindings } from '../types';
import { prepareSaleSettlement, type SaleItemInput } from '../lib/saleSettlement';
import { nextSequentialCode } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import {
  allocatePayableAmount,
  buildShopUpiConfig,
  checkProviderStatus,
  computeUpiEconomics,
  createDynamicQr,
  verifyWebhookAuth,
  type UpiProviderId,
} from '../lib/upiAdapters';
import { requireAdminRole, requireAuth, requirePermission } from '../middleware/auth';

export const paymentRoutes = new OpenAPIHono<AppBindings>();
paymentRoutes.use('/payments/upi-qr', requireAuth, requirePermission('pos'));
paymentRoutes.use('/payments/upi-qr/test-connection', requireAuth, requireAdminRole);
paymentRoutes.use('/payments/upi-qr/:id/status', requireAuth, requirePermission('pos'));
paymentRoutes.use('/payments/upi-qr/:id/simulate-paid', requireAuth, requirePermission('pos'));
paymentRoutes.use('/payments/upi-qr/:id/reopen', requireAuth, requirePermission('pos'));
paymentRoutes.use('/payments/upi-qr/:id/cancel', requireAuth, requirePermission('pos'));
paymentRoutes.use('/payments/upi-ledger', requireAuth);

interface PaymentIntentRow {
  id: string;
  shop_id: string;
  branch: string;
  customer_name: string;
  items_json: string;
  discount: number;
  notes: string;
  animal_ids_json: string;
  amount: number;
  base_amount?: number;
  payable_amount?: number;
  upi_vpa: string;
  upi_uri: string;
  provider?: string;
  provider_ref_id?: string;
  mdr_fee?: number;
  estimated_savings?: number;
  platform_commission?: number;
  last_provider_check_at?: string | null;
  provider_raw_json?: string;
  status: string;
  utr_ref: string;
  invoice_id: string;
  txn_id: string;
  token_id: string;
  token_code: string;
  expires_at: string;
  paid_at: string | null;
  created_by: string;
  created_at: string;
}

function mapIntent(row: PaymentIntentRow) {
  const amount = Number(row.amount || 0);
  const payableAmount = Number(row.payable_amount || amount);
  return {
    id: row.id,
    shopId: row.shop_id,
    branch: row.branch,
    customerName: row.customer_name,
    items: JSON.parse(row.items_json || '[]') as SaleItemInput[],
    discount: Number(row.discount || 0),
    notes: row.notes || '',
    amount,
    baseAmount: Number(row.base_amount || amount),
    payableAmount,
    upiVpa: row.upi_vpa,
    upiUri: row.upi_uri,
    provider: row.provider || 'DIRECT_VPA',
    providerRefId: row.provider_ref_id || row.id,
    mdrFee: Number(row.mdr_fee || 0),
    estimatedSavings: Number(row.estimated_savings || 0),
    platformCommission: Number(row.platform_commission || 0),
    status: row.status,
    utrRef: row.utr_ref,
    invoiceId: row.invoice_id,
    txnId: row.txn_id,
    tokenId: row.token_id,
    tokenCode: row.token_code,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    createdBy: row.created_by,
  };
}

export async function finalizePaidIntent(
  db: D1Database,
  intent: PaymentIntentRow,
  utrRef: string,
  actorName: string,
  actorRole: string
) {
  if (intent.status === 'PAID') {
    const existingTok = await db
      .prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
      .bind(intent.shop_id, intent.token_id)
      .first<Record<string, unknown>>();
    const bootstrap = await loadShopBootstrap(db, intent.shop_id);
    return {
      alreadyPaid: true,
      intent: mapIntent(intent),
      token: existingTok
        ? {
            id: existingTok.id,
            tokenCode: existingTok.token_code,
            pickupSecret: existingTok.pickup_secret,
            pickupQrPayload: `MEATFLOW:PICKUP:${existingTok.id}:${existingTok.token_code}:${existingTok.pickup_secret}`,
            cutterStatus: existingTok.cutter_status,
          }
        : null,
      bootstrap,
    };
  }

  if (intent.status === 'CANCELLED' || intent.status === 'EXPIRED') {
    throw new Error(`Cannot finalize ${intent.status} payment intent`);
  }

  // Claim the PENDING intent atomically to prevent concurrent poll + webhook double-settlement
  const claim = await db
    .prepare("UPDATE payment_intents SET status = 'PROCESSING' WHERE shop_id = ? AND id = ? AND status = 'PENDING'")
    .bind(intent.shop_id, intent.id)
    .run();

  if (!claim.meta?.changes) {
    const latest = await db
      .prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
      .bind(intent.shop_id, intent.id)
      .first<PaymentIntentRow>();
    if (latest?.status === 'PAID') {
      const existingTok = await db
        .prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
        .bind(latest.shop_id, latest.token_id)
        .first<Record<string, unknown>>();
      const bootstrap = await loadShopBootstrap(db, latest.shop_id);
      return {
        alreadyPaid: true,
        intent: mapIntent(latest),
        token: existingTok
          ? {
              id: existingTok.id,
              tokenCode: existingTok.token_code,
              pickupSecret: existingTok.pickup_secret,
              pickupQrPayload: `MEATFLOW:PICKUP:${existingTok.id}:${existingTok.token_code}:${existingTok.pickup_secret}`,
              cutterStatus: existingTok.cutter_status,
            }
          : null,
        bootstrap,
      };
    }
    throw new Error(`Payment intent is currently ${latest?.status || 'unavailable'}`);
  }

  try {
    const items = JSON.parse(intent.items_json || '[]') as SaleItemInput[];
    const animalIds = JSON.parse(intent.animal_ids_json || '[]') as string[];

    const [fallbackInvoiceId, shopRow] = await Promise.all([
      intent.invoice_id
        ? Promise.resolve(intent.invoice_id)
        : nextSequentialCode(db, 'transactions', 'invoice_id', intent.shop_id, 'INV-2026-', 1, 4),
      db.prepare('SELECT * FROM shops WHERE id = ?').bind(intent.shop_id).first<Record<string, unknown>>(),
    ]);

    const invoiceId = intent.invoice_id || fallbackInvoiceId;
    const providerId = ((intent.provider || shopRow?.upi_provider || 'DIRECT_VPA') as UpiProviderId);
    const econ = computeUpiEconomics(
      Number(intent.amount),
      providerId,
      Number(shopRow?.platform_fee_per_order || 0)
    );

    const settlement = await prepareSaleSettlement({
      db,
      shopId: intent.shop_id,
      actorName,
      actorRole,
      branch: intent.branch,
      invoiceId,
      customerName: intent.customer_name,
      items,
      grandTotal: Number(intent.amount),
      amountReceived: Number(intent.amount),
      paymentMode: 'UPI',
      discount: Number(intent.discount || 0),
      notes: intent.notes || `UPI UTR: ${utrRef}`,
      animalIds,
      paymentIntentId: intent.id,
      createCutterToken: true,
    });

    const paidAt = new Date().toISOString();
    const stmts = [
      ...settlement.statements,
      db
        .prepare(
          `UPDATE payment_intents
           SET status = 'PAID',
               utr_ref = ?,
               invoice_id = ?,
               txn_id = ?,
               token_id = ?,
               token_code = ?,
               mdr_fee = ?,
               estimated_savings = ?,
               platform_commission = ?,
               paid_at = ?
           WHERE shop_id = ? AND id = ? AND status = 'PROCESSING'`
        )
        .bind(
          utrRef,
          settlement.invoiceId,
          settlement.txnId,
          settlement.token?.id || '',
          settlement.token?.tokenCode || '',
          econ.mdrFee,
          econ.estimatedSavings,
          econ.platformCommission,
          paidAt,
          intent.shop_id,
          intent.id
        ),
    ];

    await db.batch(stmts);

    const [updatedIntent, bootstrap] = await Promise.all([
      db
        .prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
        .bind(intent.shop_id, intent.id)
        .first<PaymentIntentRow>(),
      loadShopBootstrap(db, intent.shop_id),
    ]);

    return {
      alreadyPaid: false,
      intent: mapIntent(updatedIntent!),
      token: settlement.token,
      bootstrap,
    };
  } catch (err) {
    await db
      .prepare("UPDATE payment_intents SET status = 'PENDING' WHERE shop_id = ? AND id = ? AND status = 'PROCESSING'")
      .bind(intent.shop_id, intent.id)
      .run()
      .catch(() => {});
    throw err;
  }
}

const createUpiQrRoute = createRoute({
  method: 'post',
  path: '/payments/upi-qr',
  tags: ['UPI Payments'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            customerName: z.string().default('Walk-in Customer'),
            items: z
              .array(
                z.object({
                  name: z.string().min(1),
                  weight: z.number().nonnegative(),
                  rate: z.number().nonnegative(),
                  units: z.number().optional(),
                  isLivestock: z.boolean().optional(),
                })
              )
              .min(1),
            grandTotal: z.number().positive(),
            discount: z.number().nonnegative().optional().default(0),
            notes: z.string().optional().default(''),
            animalIds: z.array(z.string()).optional().default([]),
            branch: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Merchant Dynamic UPI QR Payment Intent created' },
  },
});

paymentRoutes.openapi(createUpiQrRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const db = c.env.DB;

  const shopRow = await db.prepare('SELECT * FROM shops WHERE id = ?').bind(auth.shopId).first<Record<string, unknown>>();
  if (!shopRow) return c.json({ error: 'Shop not found' }, 404);

  const config = buildShopUpiConfig(shopRow);
  const intentId = `UPI-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { baseAmount, payableAmount } = await allocatePayableAmount(
    db,
    auth.shopId,
    body.grandTotal,
    config.uniquePaise
  );

  const branch = body.branch || String(shopRow.branch || 'Main Counter');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const qrResult = await createDynamicQr(config, {
    intentId,
    payableAmount,
    customerName: body.customerName,
    expiresAt,
  });

  const cleanMobile = (config.mobile || '9848000000').replace(/\s+/g, '');
  const effectiveVpa = config.vpa || `${cleanMobile}@upi`;

  await db
    .prepare(
      `INSERT INTO payment_intents (
        id, shop_id, branch, customer_name, items_json, discount, notes, animal_ids_json,
        amount, base_amount, payable_amount, upi_vpa, upi_uri,
        provider, provider_ref_id, provider_raw_json,
        status, expires_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
    )
    .bind(
      intentId,
      auth.shopId,
      branch,
      body.customerName,
      JSON.stringify(body.items),
      body.discount ?? 0,
      body.notes ?? '',
      JSON.stringify(body.animalIds ?? []),
      baseAmount,
      baseAmount,
      payableAmount,
      effectiveVpa,
      qrResult.qrUri,
      config.provider,
      qrResult.providerRefId,
      JSON.stringify(qrResult.providerRaw || {}),
      expiresAt,
      auth.name
    )
    .run();

  const created = await db
    .prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, intentId)
    .first<PaymentIntentRow>();

  return c.json(
    {
      intent: mapIntent(created!),
      upiUri: qrResult.qrUri,
      usingFallbackVpa: qrResult.usingFallbackVpa,
      sandboxSimulated: qrResult.sandboxSimulated,
    },
    201
  );
});

paymentRoutes.get('/payments/upi-qr', async (c) => {
  const auth = c.get('auth');
  const res = await c.env.DB.prepare(
    "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PENDING' ORDER BY created_at ASC, rowid ASC LIMIT 50"
  )
    .bind(auth.shopId)
    .all<PaymentIntentRow>();

  const now = Date.now();
  const pending: ReturnType<typeof mapIntent>[] = [];
  for (const row of res.results) {
    if (new Date(row.expires_at).getTime() <= now) {
      await c.env.DB.prepare("UPDATE payment_intents SET status = 'EXPIRED' WHERE shop_id = ? AND id = ?")
        .bind(auth.shopId, row.id)
        .run();
    } else {
      pending.push(mapIntent(row));
    }
  }

  const [expiredRes, paidRes] = await Promise.all([
    c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'EXPIRED' ORDER BY created_at DESC, rowid DESC LIMIT 20"
    )
      .bind(auth.shopId)
      .all<PaymentIntentRow>(),
    c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PAID' ORDER BY paid_at DESC, created_at DESC, rowid DESC LIMIT 15"
    )
      .bind(auth.shopId)
      .all<PaymentIntentRow>(),
  ]);

  return c.json({
    pending,
    expired: expiredRes.results.map(mapIntent),
    paid: paidRes.results.map(mapIntent),
  });
});

paymentRoutes.post('/payments/upi-qr/test-connection', async (c) => {
  const auth = c.get('auth');
  const shopRow = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?')
    .bind(auth.shopId)
    .first<Record<string, unknown>>();
  if (!shopRow) return c.json({ error: 'Shop not found' }, 404);

  const config = buildShopUpiConfig(shopRow);
  const testId = `TEST-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  try {
    const qrResult = await createDynamicQr(config, {
      intentId: testId,
      payableAmount: 1,
      customerName: 'Diagnostic Test',
      expiresAt,
    });
    const providerSlug =
      config.provider === 'PHONEPE_DYNAMIC'
        ? 'phonepe'
        : config.provider === 'PAYTM_DYNAMIC'
          ? 'paytm'
          : config.provider === 'RAZORPAY_QR'
            ? 'razorpay'
            : 'bank';
    return c.json({
      ok: true,
      provider: config.provider,
      env: config.env,
      sandboxSimulated: qrResult.sandboxSimulated,
      usingFallbackVpa: qrResult.usingFallbackVpa,
      providerRefId: qrResult.providerRefId,
      sampleQrUri: qrResult.qrUri,
      webhookPath: `/api/v1/payments/upi-qr/webhook/${providerSlug}`,
    });
  } catch (err) {
    return c.json(
      {
        ok: false,
        provider: config.provider,
        error: err instanceof Error ? err.message : 'Connection test failed',
      },
      400
    );
  }
});

paymentRoutes.get('/payments/upi-ledger', async (c) => {
  const auth = c.get('auth');
  const [rows, agg] = await Promise.all([
    c.env.DB.prepare(
      'SELECT * FROM payment_intents WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100'
    )
      .bind(auth.shopId)
      .all<PaymentIntentRow>(),
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as upi_orders_count,
        COALESCE(SUM(amount), 0) as total_upi_collected,
        COALESCE(SUM(mdr_fee), 0) as total_mdr_fee,
        COALESCE(SUM(estimated_savings), 0) as total_gateway_savings,
        COALESCE(SUM(platform_commission), 0) as total_platform_commission
       FROM payment_intents WHERE shop_id = ? AND status = 'PAID'`
    )
      .bind(auth.shopId)
      .first<Record<string, unknown>>(),
  ]);

  return c.json({
    intents: rows.results.map(mapIntent),
    upiEconomics: {
      upiOrdersCount: Number(agg?.upi_orders_count || 0),
      totalUpiCollected: Number(agg?.total_upi_collected || 0),
      totalMdrFee: Number(agg?.total_mdr_fee || 0),
      totalGatewaySavings: Number(agg?.total_gateway_savings || 0),
      totalPlatformCommission: Number(agg?.total_platform_commission || 0),
    },
  });
});

paymentRoutes.get('/payments/upi-qr/:id/status', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<PaymentIntentRow>();

  if (!row) return c.json({ error: 'Payment intent not found' }, 404);

  if (row.status === 'PENDING' && new Date(row.expires_at).getTime() <= Date.now()) {
    await c.env.DB.prepare("UPDATE payment_intents SET status = 'EXPIRED' WHERE shop_id = ? AND id = ?")
      .bind(auth.shopId, id)
      .run();
    row.status = 'EXPIRED';
  }

  // Hybrid active pull status check against PSP API (throttled to >= 4 seconds)
  if (row.status === 'PENDING') {
    const lastCheckMs = row.last_provider_check_at ? new Date(row.last_provider_check_at).getTime() : 0;
    if (Date.now() - lastCheckMs >= 4000) {
      const shopRow = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?')
        .bind(auth.shopId)
        .first<Record<string, unknown>>();
      if (shopRow) {
        const config = buildShopUpiConfig(shopRow);
        await c.env.DB.prepare('UPDATE payment_intents SET last_provider_check_at = ? WHERE shop_id = ? AND id = ?')
          .bind(new Date().toISOString(), auth.shopId, id)
          .run();
        const remote = await checkProviderStatus(config, row.id, row.provider_ref_id || row.id);
        if (remote.status === 'PAID') {
          const settled = await finalizePaidIntent(
            c.env.DB,
            row,
            remote.utrRef || `PSP${Date.now().toString().slice(-8)}`,
            auth.name,
            auth.role
          );
          return c.json({ status: 'PAID', ...settled });
        }
      }
    }
  }

  if (row.status === 'PAID') {
    const [tok, bootstrap] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
        .bind(auth.shopId, row.token_id)
        .first<Record<string, unknown>>(),
      loadShopBootstrap(c.env.DB, auth.shopId),
    ]);
    return c.json({
      status: 'PAID',
      intent: mapIntent(row),
      token: tok
        ? {
            id: tok.id,
            tokenCode: tok.token_code,
            pickupSecret: tok.pickup_secret,
            pickupQrPayload: `MEATFLOW:PICKUP:${tok.id}:${tok.token_code}:${tok.pickup_secret}`,
            cutterStatus: tok.cutter_status,
          }
        : null,
      bootstrap,
    });
  }

  return c.json({
    status: row.status,
    intent: mapIntent(row),
    token: null,
  });
});

paymentRoutes.post('/payments/upi-qr/:id/simulate-paid', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (c.env.ENVIRONMENT === 'production' && auth.role !== 'Owner' && auth.role !== 'Admin') {
    return c.json({ error: 'Simulated UPI credit is disabled in production for non-admin users' }, 403);
  }

  const row = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<PaymentIntentRow>();

  if (!row) return c.json({ error: 'Payment intent not found' }, 404);
  if (row.status === 'CANCELLED' || row.status === 'EXPIRED') {
    return c.json({ error: `Cannot settle ${row.status} payment intent` }, 400);
  }

  let bodyUtr = '';
  try {
    const body = await c.req.json<{ utrRef?: string }>();
    bodyUtr = (body?.utrRef || '').trim();
  } catch {
    // empty body allowed
  }

  const utrRef = bodyUtr || `UTR${Date.now().toString().slice(-10)}`;
  const result = await finalizePaidIntent(c.env.DB, row, utrRef, auth.name, auth.role);
  return c.json({ status: 'PAID', ...result }, 200);
});

paymentRoutes.post('/payments/upi-qr/:id/reopen', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<PaymentIntentRow>();

  if (!row) return c.json({ error: 'Payment intent not found' }, 404);
  if (row.status === 'PAID') return c.json({ error: 'Already paid' }, 400);
  if (row.status === 'CANCELLED') return c.json({ error: 'Cannot reopen a cancelled QR slip' }, 400);

  const nextExpiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await c.env.DB.prepare("UPDATE payment_intents SET status = 'PENDING', expires_at = ? WHERE shop_id = ? AND id = ?")
    .bind(nextExpiry, auth.shopId, id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<PaymentIntentRow>();
  return c.json({ ok: true, intent: mapIntent(updated!) });
});

paymentRoutes.post('/payments/upi-qr/:id/cancel', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT status FROM payment_intents WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<{ status: string }>();

  if (!row) return c.json({ error: 'Payment intent not found' }, 404);
  if (row.status === 'PAID') return c.json({ error: 'Already paid' }, 400);

  await c.env.DB.prepare("UPDATE payment_intents SET status = 'CANCELLED' WHERE shop_id = ? AND id = ?")
    .bind(auth.shopId, id)
    .run();
  return c.json({ ok: true, status: 'CANCELLED' });
});

async function handleWebhookCallback(c: Context<AppBindings>, providerParam?: string) {
  const rawBody = await c.req.text();
  let parsed: Record<string, any> = {};
  try {
    parsed = JSON.parse(rawBody || '{}');
  } catch {
    return c.json({ error: 'Invalid JSON webhook payload' }, 400);
  }

  // Decode PhonePe base64 response wrapper if present
  if (providerParam === 'phonepe' && typeof parsed.response === 'string') {
    try {
      const decoded = atob(parsed.response);
      parsed = { ...parsed, ...JSON.parse(decoded) };
    } catch {
      return c.json({ error: 'Invalid PhonePe response payload' }, 400);
    }
  }

  // Extract intent identifier / providerRefId / payableAmount across PG & bank webhook shapes
  const intentId =
    parsed.intentId ||
    parsed.merchantTransactionId ||
    parsed.orderId ||
    parsed?.data?.merchantTransactionId ||
    parsed?.payload?.payment?.entity?.notes?.intent_id ||
    '';

  const providerRefId =
    parsed.providerRefId ||
    parsed?.payload?.qr_code?.entity?.id ||
    parsed?.data?.transactionId ||
    '';

  const shopIdHint = parsed.shopId || parsed?.payload?.payment?.entity?.notes?.shop_id || '';
  const payableAmountHint = Number(parsed.payableAmount ?? parsed.amount ?? 0);

  const normalizedStatus = String(
    parsed.status || parsed.code || parsed?.body?.resultInfo?.resultStatus || parsed.event || 'PAID'
  ).toUpperCase();
  const isPaidEvent = [
    'PAID',
    'SUCCESS',
    'COMPLETED',
    'PAYMENT_SUCCESS',
    'TXN_SUCCESS',
    'QR_CODE.CREDITED',
    'PAYMENT.CAPTURED',
  ].includes(normalizedStatus);

  if (!isPaidEvent) {
    return c.json({ ignored: true, status: normalizedStatus });
  }

  let row: PaymentIntentRow | null = null;
  if (intentId) {
    row = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE id = ? OR provider_ref_id = ?')
      .bind(intentId, intentId)
      .first<PaymentIntentRow>();
  } else if (providerRefId) {
    row = await c.env.DB.prepare('SELECT * FROM payment_intents WHERE provider_ref_id = ?')
      .bind(providerRefId)
      .first<PaymentIntentRow>();
  } else if (shopIdHint && payableAmountHint > 0) {
    // Bank / SMS notification listener fallback matching exact PENDING payableAmount in shop
    const candidates = await c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PENDING' AND ABS(payable_amount - ?) < 0.005 ORDER BY created_at ASC"
    )
      .bind(shopIdHint, payableAmountHint)
      .all<PaymentIntentRow>();
    if (candidates.results.length === 1) {
      row = candidates.results[0];
    } else if (candidates.results.length > 1) {
      return c.json({ error: 'Ambiguous amount match — enable Unique Paise in Settings' }, 409);
    }
  }

  if (!row) {
    return c.json({ error: 'Payment intent not found' }, 404);
  }
  if (row.status === 'CANCELLED' || row.status === 'EXPIRED') {
    return c.json({ error: `Cannot settle ${row.status} payment intent` }, 400);
  }

  const shopRow = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?')
    .bind(row.shop_id)
    .first<Record<string, unknown>>();
  const config = shopRow ? buildShopUpiConfig(shopRow) : null;

  const ok = await verifyWebhookAuth(
    providerParam,
    config,
    (c.env.UPI_WEBHOOK_SECRET || '').trim(),
    c.req.raw.headers,
    rawBody
  );
  if (!ok) {
    return c.json({ error: 'Invalid webhook signature or secret' }, 401);
  }

  const utrRef =
    parsed.utrRef ||
    parsed.utr ||
    parsed.bankTxnId ||
    parsed?.data?.paymentInstrument?.utr ||
    parsed?.payload?.payment?.entity?.acquirer_data?.rrn ||
    `PGUTR${Date.now().toString().slice(-10)}`;

  const result = await finalizePaidIntent(
    c.env.DB,
    row,
    String(utrRef),
    row.created_by || 'Dynamic UPI Webhook',
    'Cashier'
  );
  return c.json({
    ok: true,
    status: 'PAID',
    tokenCode: result.token?.tokenCode,
    invoiceId: result.intent.invoiceId,
    estimatedSavings: result.intent.estimatedSavings,
  });
}

paymentRoutes.post('/payments/upi-qr/webhook', async (c) => handleWebhookCallback(c));
paymentRoutes.post('/payments/upi-qr/webhook/:provider', async (c) =>
  handleWebhookCallback(c, c.req.param('provider'))
);
