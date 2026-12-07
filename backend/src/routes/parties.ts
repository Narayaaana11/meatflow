import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatDateIST, formatNowIST } from '../lib/datetime';
import { buildSaveIdempotencyStatement, getIdempotentResponse } from '../lib/idempotency';
import { nextSequentialCode, normalizeCustomerMatchName, uid } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import { requireAuth, requirePermission } from '../middleware/auth';

export const partiesRoutes = new OpenAPIHono<AppBindings>();
partiesRoutes.use('/market-rates', requireAuth, requirePermission('prices'));
partiesRoutes.use('/market-rates/*', requireAuth, requirePermission('prices'));
partiesRoutes.use('/customers', requireAuth);
partiesRoutes.use('/customers/*', requireAuth);
partiesRoutes.use('/suppliers', requireAuth);
partiesRoutes.use('/suppliers/*', requireAuth);

const updateRatesRoute = createRoute({
  method: 'put',
  path: '/market-rates',
  tags: ['Market Rates'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            rates: z.array(
              z.object({
                id: z.string(),
                product: z.string(),
                marketRef: z.number().optional(),
                shopRetail: z.number(),
                shopWholesale: z.number(),
                source: z.string().optional(),
                dataStatus: z.string().optional(),
                delta: z.string().optional(),
                syncedAt: z.string().optional(),
              })
            ),
          }),
        },
      },
    },
  },
  responses: { 200: { description: 'Market rates & catalog updated' } },
});

partiesRoutes.openapi(updateRatesRoute, async (c) => {
  const auth = c.get('auth');
  const { rates } = c.req.valid('json');
  const db = c.env.DB;
  const stmts: D1PreparedStatement[] = [];
  const nowShort = formatNowIST();

  for (const r of rates) {
    const existing = await db
      .prepare('SELECT market_ref FROM market_rates WHERE shop_id = ? AND id = ?')
      .bind(auth.shopId, r.id)
      .first<{ market_ref: number }>();
    const prevVal = existing ? Number(existing.market_ref || 0) : null;
    const nextRef = r.marketRef !== undefined ? Number(r.marketRef) : prevVal;
    const computedDelta =
      r.delta ??
      (prevVal !== null && nextRef !== null && nextRef !== prevVal
        ? `${nextRef > prevVal ? '+' : '-'}₹${Math.abs(Math.round(nextRef - prevVal))}`
        : null);

    stmts.push(
      db
        .prepare(
          `UPDATE market_rates SET
            shop_retail = ?,
            shop_wholesale = ?,
            prev_ref = CASE WHEN ? IS NOT NULL AND ? != market_ref THEN market_ref ELSE prev_ref END,
            market_ref = COALESCE(?, market_ref),
            source = COALESCE(?, source),
            data_status = COALESCE(?, data_status),
            delta = COALESCE(?, delta),
            synced_at = COALESCE(?, synced_at)
           WHERE shop_id = ? AND id = ?`
        )
        .bind(
          r.shopRetail,
          r.shopWholesale,
          r.marketRef ?? null,
          r.marketRef ?? null,
          r.marketRef ?? null,
          r.source ?? null,
          r.dataStatus ?? null,
          computedDelta,
          r.syncedAt ?? nowShort,
          auth.shopId,
          r.id
        )
    );
    stmts.push(
      db
        .prepare('UPDATE catalog_items SET retail = ?, wholesale = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
        .bind(r.shopRetail, r.shopWholesale, auth.shopId, r.product)
    );
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        auth.shopId,
        `log-${Date.now()}`,
        `${auth.name} (${auth.role})`,
        'verified & updated shop selling rates',
        nowShort
      )
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap }, 200);
});

export async function syncShopMarketRates(
  db: D1Database,
  shopId: string,
  options: { district?: string; feedUrl?: string; actorName?: string; actorRole?: string } = {}
) {
  const [shopRow, ratesRes] = await Promise.all([
    db.prepare('SELECT city, state FROM shops WHERE id = ?').bind(shopId).first<{ city: string; state: string }>(),
    db.prepare('SELECT id, product, market_ref, source, data_status FROM market_rates WHERE shop_id = ?').bind(shopId).all<{
      id: string;
      product: string;
      market_ref: number;
      source: string;
      data_status: string;
    }>(),
  ]);
  if (!shopRow || ratesRes.results.length === 0) return { updatedCount: 0 };

  let feedMap: Map<string, number> | null = null;
  if (options.feedUrl) {
    try {
      const resp = await fetch(options.feedUrl, { headers: { Accept: 'application/json' } });
      if (resp.ok) {
        const json = (await resp.json()) as { rates?: Array<{ product: string; marketRef: number }> };
        if (Array.isArray(json?.rates)) {
          feedMap = new Map(
            json.rates
              .filter((x) => x?.product && Number.isFinite(Number(x.marketRef)))
              .map((x) => [x.product.trim().toLowerCase(), Number(x.marketRef)])
          );
        }
      }
    } catch {
      // Fall back to existing reference baseline if external feed is unreachable
    }
  }

  const nowShort = formatNowIST();
  const targetSource = (options.district || shopRow.city || shopRow.state || 'Local Market').trim();
  const stmts: D1PreparedStatement[] = [];

  for (const row of ratesRes.results) {
    const oldRef = Number(row.market_ref || 0);
    const nextRef = feedMap?.get(row.product.trim().toLowerCase()) ?? oldRef;
    const diff = Math.round(nextRef - oldRef);
    const delta = diff === 0 ? '0' : `${diff > 0 ? '+' : '-'}₹${Math.abs(diff)}`;
    const nextStatus = feedMap ? 'Live Feed' : row.data_status || 'API Ready';

    stmts.push(
      db
        .prepare(
          `UPDATE market_rates
           SET prev_ref = ?, market_ref = ?, delta = ?, source = ?, data_status = ?, synced_at = ?
           WHERE shop_id = ? AND id = ?`
        )
        .bind(oldRef, nextRef, delta, targetSource, nextStatus, nowShort, shopId, row.id)
    );
  }

  stmts.push(
    db.prepare('UPDATE shops SET chicken_api_dismissed = 0 WHERE id = ?').bind(shopId),
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        shopId,
        uid('log'),
        options.actorName ? `${options.actorName} (${options.actorRole || 'Staff'})` : 'Daily Market Sync (Cron)',
        `synced ${ratesRes.results.length} market reference rates for ${targetSource}`,
        nowShort
      )
  );

  await db.batch(stmts);
  return { updatedCount: ratesRes.results.length, source: targetSource, syncedAt: nowShort };
}

partiesRoutes.post('/market-rates/sync', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json<{ district?: string }>().catch(() => ({} as { district?: string }));
  const result = await syncShopMarketRates(c.env.DB, auth.shopId, {
    district: body.district,
    feedUrl: c.env.MARKET_RATE_FEED_URL,
    actorName: auth.name,
    actorRole: auth.role,
  });
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, ...result, bootstrap }, 200);
});

const addCustomerRoute = createRoute({
  method: 'post',
  path: '/customers',
  tags: ['Customers'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            name: z.string().min(1),
            mobile: z.string().default(''),
            category: z.string().default('Retail'),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Customer created' } },
});

partiesRoutes.openapi(addCustomerRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const id = uid('cust');

  await c.env.DB.prepare(
    'INSERT INTO customers (shop_id, id, name, mobile, category, orders, total_purchases, pending, last_purchase) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?)'
  )
    .bind(auth.shopId, id, body.name, body.mobile, body.category, formatDateIST())
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

partiesRoutes.post('/customers/:id/collect-payment', async (c) => {
  const auth = c.get('auth');
  const customerId = c.req.param('id');
  const db = c.env.DB;
  const idemKey = c.req.header('Idempotency-Key');
  const path = `/api/v1/customers/${customerId}/collect-payment`;

  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, 'POST', path);
  if (cached) return c.json(cached.body, cached.statusCode as 200);

  const body = await c.req.json<{ amount: number; method?: string }>();
  const target = await db
    .prepare('SELECT id, name, pending FROM customers WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, customerId)
    .first<{ id: string; name: string; pending: number }>();

  if (!target || Number(body.amount) <= 0 || Number(target.pending) <= 0) {
    return c.json({ error: 'Invalid customer or pending balance is 0' }, 400);
  }

  const paid = Math.min(Number(target.pending), Number(body.amount));
  const method = body.method || 'UPI';
  const [txnId, shopRow, openTxns] = await Promise.all([
    nextSequentialCode(db, 'transactions', 'txn_id', auth.shopId, 'TXN-', 1001),
    db.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>(),
    db
      .prepare(
        "SELECT txn_id, customer, bill_value, collected, status FROM transactions WHERE shop_id = ? AND status IN ('Pending', 'Partial') ORDER BY created_at ASC, rowid ASC"
      )
      .bind(auth.shopId)
      .all<{ txn_id: string; customer: string; bill_value: number; collected: number; status: string }>(),
  ]);

  const stmts: D1PreparedStatement[] = [
    db
      .prepare('UPDATE customers SET pending = MAX(0, ROUND(pending - ?, 2)) WHERE shop_id = ? AND id = ?')
      .bind(paid, auth.shopId, customerId),
    db
      .prepare(
        `INSERT INTO transactions (
          shop_id, txn_id, invoice_id, customer, product, detail, type, method,
          bill_value, collected, datetime, date, status, branch, created_iso
        ) VALUES (?, ?, 'CREDIT-SETTLE', ?, 'Credit Balance Settlement', ?, 'Credit settlement', ?, ?, ?, ?, ?, 'Paid', ?, ?)`
      )
      .bind(
        auth.shopId,
        txnId,
        target.name,
        `Credit balance collection from ${target.name} via ${method}`,
        method,
        paid,
        paid,
        formatNowIST(),
        formatDateIST(),
        shopRow?.branch || 'Main Counter',
        new Date().toISOString()
      ),
  ];

  // Reconcile matching Pending/Partial invoices FIFO
  let remainingToApply = paid;
  const targetNorm = target.name.trim().toLowerCase();
  for (const ot of openTxns.results) {
    if (remainingToApply <= 0) break;
    if (normalizeCustomerMatchName(ot.customer) !== targetNorm) continue;
    const due = Math.max(0, Number(ot.bill_value) - Number(ot.collected));
    if (due <= 0) continue;
    const applied = Math.min(due, remainingToApply);
    const nextCollected = +(Number(ot.collected) + applied).toFixed(2);
    const nextStatus = nextCollected >= Number(ot.bill_value) ? 'Paid' : 'Partial';
    stmts.push(
      db
        .prepare('UPDATE transactions SET collected = ?, status = ? WHERE shop_id = ? AND txn_id = ?')
        .bind(nextCollected, nextStatus, auth.shopId, ot.txn_id)
    );
    remainingToApply = +(remainingToApply - applied).toFixed(2);
  }

  await db.batch(stmts);

  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, txnId, paid, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(db, auth.shopId, idemKey, 'POST', path, 200, resp);
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 200);
});

const addSupplierRoute = createRoute({
  method: 'post',
  path: '/suppliers',
  tags: ['Suppliers'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            name: z.string().min(1),
            contact: z.string().default(''),
            category: z.string().default(''),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Supplier added' } },
});

partiesRoutes.openapi(addSupplierRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const id = uid('sup');

  await c.env.DB.prepare(
    "INSERT INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 'Active')"
  )
    .bind(auth.shopId, id, body.name, body.contact, body.category, formatDateIST())
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

partiesRoutes.post('/suppliers/:id/pay', async (c) => {
  const auth = c.get('auth');
  const supplierId = c.req.param('id');
  const { amount } = await c.req.json<{ amount: number }>();

  const s = await c.env.DB.prepare('SELECT id, name, paid, payable FROM suppliers WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, supplierId)
    .first<{ id: string; name: string; paid: number; payable: number }>();

  if (!s || Number(amount) <= 0 || Number(s.payable) <= 0) {
    return c.json({ error: 'Invalid supplier or payable balance is 0' }, 400);
  }

  const payAmt = Math.min(Number(s.payable), Number(amount));
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE suppliers SET paid = ROUND(paid + ?, 2), payable = MAX(0, ROUND(payable - ?, 2)) WHERE shop_id = ? AND id = ?'
    ).bind(payAmt, payAmt, auth.shopId, supplierId),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `paid ₹${Math.round(payAmt).toLocaleString('en-IN')} to supplier ${s.name}`,
      formatNowIST()
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, paid: payAmt, bootstrap });
});
