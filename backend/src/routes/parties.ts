import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatDateIST, formatNowIST } from '../lib/datetime';
import {
  deriveYieldPrice,
  fetchLiveApRates,
  getDefaultYieldRule,
  isPriceWithinGuardrails,
} from '../lib/liveMarketEngine';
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
            synced_at = COALESCE(?, synced_at),
            confidence = CASE WHEN ? IS NOT NULL THEN 'Paper Rate' ELSE confidence END,
            pending_pos_review = 0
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
          r.marketRef ?? null,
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

function parseShopPricingConfig(raw?: string | null) {
  try {
    const p = JSON.parse(raw || '{}');
    return {
      autoApplyPos: Boolean(p.autoApplyPos),
      retailMarkup: Number.isFinite(Number(p.retailMarkup)) ? Number(p.retailMarkup) : 0,
      wholesaleMarkup: Number.isFinite(Number(p.wholesaleMarkup)) ? Number(p.wholesaleMarkup) : -15,
    };
  } catch {
    return { autoApplyPos: false, retailMarkup: 0, wholesaleMarkup: -15 };
  }
}

export async function syncShopMarketRates(
  db: D1Database,
  shopId: string,
  options: { district?: string; feedUrl?: string; actorName?: string; actorRole?: string; fetchImpl?: typeof fetch } = {}
) {
  const [shopRow, ratesRes] = await Promise.all([
    db
      .prepare('SELECT city, state, pricing_config_json FROM shops WHERE id = ?')
      .bind(shopId)
      .first<{ city: string; state: string; pricing_config_json?: string }>(),
    db
      .prepare(
        `SELECT id, category, product, market_ref, shop_retail, shop_wholesale, source, data_status, base_product, yield_ratio, cut_offset
         FROM market_rates WHERE shop_id = ?`
      )
      .bind(shopId)
      .all<{
        id: string;
        category: string;
        product: string;
        market_ref: number;
        shop_retail: number;
        shop_wholesale: number;
        source: string;
        data_status: string;
        base_product: string;
        yield_ratio: number;
        cut_offset: number;
      }>(),
  ]);
  if (!shopRow || ratesRes.results.length === 0) return { updatedCount: 0, sourcesSucceeded: 0, pendingReviewCount: 0 };

  const targetSource = (options.district || shopRow.city || shopRow.state || 'Local Market').trim();
  const pricingConfig = parseShopPricingConfig(shopRow.pricing_config_json);
  const liveFetch = await fetchLiveApRates(targetSource, options.feedUrl, options.fetchImpl);

  const nowShort = formatNowIST();
  const resolvedRefByName = new Map<string, { price: number; confidence: string }>();

  // Pass 1: Direct consensus matches within sanity guardrails
  for (const row of ratesRes.results) {
    const key = row.product.trim().toLowerCase();
    const oldRef = Number(row.market_ref || 0);
    const liveHit = liveFetch.consensusMap.get(key);
    const jumpLimit = liveHit && liveHit.sourcesCount >= 2 ? 0.65 : 0.35;
    if (liveHit && isPriceWithinGuardrails(liveHit.price, oldRef, row.product, row.category, jumpLimit)) {
      resolvedRefByName.set(key, {
        price: liveHit.price,
        confidence: liveHit.sourcesCount >= 2 ? 'Live Consensus' : 'Single Source',
      });
    } else {
      resolvedRefByName.set(key, { price: oldRef, confidence: 'Fallback' });
    }
  }

  // Pass 2: Derive cuts from base products when not directly scraped (or when base updated)
  const stmts: D1PreparedStatement[] = [];
  let pendingReviewCount = 0;

  for (const row of ratesRes.results) {
    const key = row.product.trim().toLowerCase();
    const oldRef = Number(row.market_ref || 0);
    const direct = resolvedRefByName.get(key)!;
    const defaultRule = getDefaultYieldRule(row.product);
    const effectiveBase = (row.base_product || defaultRule?.baseProduct || '').trim();
    const effectiveYield = Number(row.yield_ratio) !== 1 ? Number(row.yield_ratio) : defaultRule?.yieldRatio ?? 1;
    const effectiveOffset = Number(row.cut_offset) !== 0 ? Number(row.cut_offset) : defaultRule?.cutOffset ?? 0;

    let nextRef = direct.price;
    let confidence = direct.confidence;

    if (confidence === 'Fallback' && effectiveBase) {
      const baseEntry = resolvedRefByName.get(effectiveBase.toLowerCase());
      if (baseEntry && baseEntry.confidence !== 'Fallback') {
        const derived = deriveYieldPrice(baseEntry.price, effectiveYield, effectiveOffset);
        if (isPriceWithinGuardrails(derived, oldRef, row.product, row.category)) {
          nextRef = derived;
          confidence = 'Yield Derived';
          resolvedRefByName.set(key, { price: nextRef, confidence });
        }
      }
    }

    const diff = Math.round(nextRef - oldRef);
    const delta = diff === 0 ? '0' : `${diff > 0 ? '+' : '-'}₹${Math.abs(diff)}`;
    const nextStatus =
      confidence === 'Live Consensus' || confidence === 'Single Source'
        ? 'Live Web'
        : confidence === 'Yield Derived'
        ? 'Yield Model'
        : row.data_status || 'Baseline';

    const changed = diff !== 0;
    const autoApplied = changed && pricingConfig.autoApplyPos;
    const nextPending = changed && !autoApplied ? 1 : 0;
    if (nextPending === 1) pendingReviewCount += 1;

    const nextRetail = autoApplied
      ? Math.max(1, Math.round(nextRef + pricingConfig.retailMarkup))
      : Number(row.shop_retail);
    const nextWholesale = autoApplied
      ? Math.max(1, Math.round(nextRef + pricingConfig.wholesaleMarkup))
      : Number(row.shop_wholesale);

    stmts.push(
      db
        .prepare(
          `UPDATE market_rates
           SET prev_ref = ?, market_ref = ?, delta = ?, source = ?, data_status = ?, confidence = ?, source_date = ?, synced_at = ?,
               pending_pos_review = ?, shop_retail = ?, shop_wholesale = ?,
               base_product = ?, yield_ratio = ?, cut_offset = ?
           WHERE shop_id = ? AND id = ?`
        )
        .bind(
          oldRef,
          nextRef,
          delta,
          targetSource,
          nextStatus,
          confidence,
          liveFetch.fetchedDate,
          nowShort,
          nextPending,
          nextRetail,
          nextWholesale,
          effectiveBase,
          effectiveYield,
          effectiveOffset,
          shopId,
          row.id
        )
    );

    if (autoApplied) {
      stmts.push(
        db
          .prepare('UPDATE catalog_items SET retail = ?, wholesale = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
          .bind(nextRetail, nextWholesale, shopId, row.product)
      );
    }
  }

  stmts.push(
    db.prepare('UPDATE shops SET chicken_api_dismissed = 0 WHERE id = ?').bind(shopId),
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        shopId,
        uid('log'),
        options.actorName ? `${options.actorName} (${options.actorRole || 'Staff'})` : 'Daily Market Sync (Cron)',
        `synced ${ratesRes.results.length} rates for ${targetSource} (${liveFetch.sourcesSucceeded}/${liveFetch.sourcesQueried} live sources)`,
        nowShort
      )
  );

  await db.batch(stmts);
  return {
    updatedCount: ratesRes.results.length,
    sourcesSucceeded: liveFetch.sourcesSucceeded,
    sourcesQueried: liveFetch.sourcesQueried,
    pendingReviewCount,
    source: targetSource,
    syncedAt: nowShort,
  };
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

partiesRoutes.post('/market-rates/paper-rate', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json<{
    liveBroiler?: number;
    natuKodi?: number;
    liveGoat?: number;
    muttonBase?: number;
    district?: string;
  }>();
  const db = c.env.DB;

  const [shopRow, ratesRes] = await Promise.all([
    db.prepare('SELECT city, state, pricing_config_json FROM shops WHERE id = ?').bind(auth.shopId).first<{
      city: string;
      state: string;
      pricing_config_json?: string;
    }>(),
    db
      .prepare(
        `SELECT id, category, product, market_ref, shop_retail, shop_wholesale, base_product, yield_ratio, cut_offset
         FROM market_rates WHERE shop_id = ?`
      )
      .bind(auth.shopId)
      .all<{
        id: string;
        category: string;
        product: string;
        market_ref: number;
        shop_retail: number;
        shop_wholesale: number;
        base_product: string;
        yield_ratio: number;
        cut_offset: number;
      }>(),
  ]);

  if (!shopRow) return c.json({ error: 'Shop not found' }, 404);
  const pricingConfig = parseShopPricingConfig(shopRow.pricing_config_json);
  const nowShort = formatNowIST();
  const todayIso = new Date().toISOString().slice(0, 10);
  const targetSource = (body.district || shopRow.city || shopRow.state || 'Mandi Paper Rate').trim();

  const baseOverrides = new Map<string, number>();
  if (Number(body.liveBroiler) > 0) baseOverrides.set('live broiler chicken', Math.round(Number(body.liveBroiler)));
  if (Number(body.natuKodi) > 0) baseOverrides.set('country chicken (natu kodi)', Math.round(Number(body.natuKodi)));
  if (Number(body.liveGoat) > 0) baseOverrides.set('live goat', Math.round(Number(body.liveGoat)));
  if (Number(body.muttonBase) > 0) baseOverrides.set('mutton curry cut', Math.round(Number(body.muttonBase)));

  const resolvedMap = new Map<string, number>();
  for (const r of ratesRes.results) {
    const key = r.product.trim().toLowerCase();
    resolvedMap.set(key, baseOverrides.get(key) ?? Number(r.market_ref || 0));
  }

  const stmts: D1PreparedStatement[] = [];
  let recalculatedCount = 0;

  // Two passes so second-level derivatives (e.g., Mutton Boneless -> Mutton Curry Cut -> Live Goat) resolve cleanly
  for (let pass = 0; pass < 2; pass += 1) {
    for (const r of ratesRes.results) {
      const key = r.product.trim().toLowerCase();
      if (baseOverrides.has(key)) continue;
      const defaultRule = getDefaultYieldRule(r.product);
      const effectiveBase = (r.base_product || defaultRule?.baseProduct || '').trim();
      const effectiveYield = Number(r.yield_ratio) !== 1 ? Number(r.yield_ratio) : defaultRule?.yieldRatio ?? 1;
      const effectiveOffset = Number(r.cut_offset) !== 0 ? Number(r.cut_offset) : defaultRule?.cutOffset ?? 0;

      if (effectiveBase && resolvedMap.has(effectiveBase.toLowerCase())) {
        const baseVal = resolvedMap.get(effectiveBase.toLowerCase())!;
        if (baseVal > 0) {
          resolvedMap.set(key, deriveYieldPrice(baseVal, effectiveYield, effectiveOffset));
        }
      }
    }
  }

  for (const r of ratesRes.results) {
    const key = r.product.trim().toLowerCase();
    const oldRef = Number(r.market_ref || 0);
    const nextRef = resolvedMap.get(key) ?? oldRef;
    const isDirectPaper = baseOverrides.has(key);
    const defaultRule = getDefaultYieldRule(r.product);
    const effectiveBase = (r.base_product || defaultRule?.baseProduct || '').trim();
    const effectiveYield = Number(r.yield_ratio) !== 1 ? Number(r.yield_ratio) : defaultRule?.yieldRatio ?? 1;
    const effectiveOffset = Number(r.cut_offset) !== 0 ? Number(r.cut_offset) : defaultRule?.cutOffset ?? 0;

    if (!isDirectPaper && nextRef === oldRef) continue;
    recalculatedCount += 1;

    const diff = Math.round(nextRef - oldRef);
    const delta = diff === 0 ? '0' : `${diff > 0 ? '+' : '-'}₹${Math.abs(diff)}`;
    const confidence = isDirectPaper ? 'Paper Rate' : 'Yield Derived';
    const dataStatus = isDirectPaper ? 'Paper Rate' : 'Yield Model';

    const autoApplied = pricingConfig.autoApplyPos;
    const nextPending = autoApplied ? 0 : 1;
    const nextRetail = autoApplied ? Math.max(1, Math.round(nextRef + pricingConfig.retailMarkup)) : Number(r.shop_retail);
    const nextWholesale = autoApplied
      ? Math.max(1, Math.round(nextRef + pricingConfig.wholesaleMarkup))
      : Number(r.shop_wholesale);

    stmts.push(
      db
        .prepare(
          `UPDATE market_rates
           SET prev_ref = ?, market_ref = ?, delta = ?, source = ?, data_status = ?, confidence = ?, source_date = ?, synced_at = ?,
               pending_pos_review = ?, shop_retail = ?, shop_wholesale = ?, base_product = ?, yield_ratio = ?, cut_offset = ?
           WHERE shop_id = ? AND id = ?`
        )
        .bind(
          oldRef,
          nextRef,
          delta,
          targetSource,
          dataStatus,
          confidence,
          todayIso,
          nowShort,
          nextPending,
          nextRetail,
          nextWholesale,
          effectiveBase,
          effectiveYield,
          effectiveOffset,
          auth.shopId,
          r.id
        )
    );

    if (autoApplied) {
      stmts.push(
        db
          .prepare('UPDATE catalog_items SET retail = ?, wholesale = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
          .bind(nextRetail, nextWholesale, auth.shopId, r.product)
      );
    }
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        auth.shopId,
        uid('log'),
        `${auth.name} (${auth.role})`,
        `applied morning paper-rate override (${recalculatedCount} cuts recalculated)`,
        nowShort
      )
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, recalculatedCount, bootstrap }, 200);
});

partiesRoutes.put('/market-rates/yield-config', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json<{
    pricingConfig?: { autoApplyPos?: boolean; retailMarkup?: number; wholesaleMarkup?: number };
    rules?: Array<{ id: string; baseProduct: string; yieldRatio: number; cutOffset: number }>;
  }>();
  const db = c.env.DB;
  const stmts: D1PreparedStatement[] = [];

  if (body.pricingConfig) {
    const cleanConfig = {
      autoApplyPos: Boolean(body.pricingConfig.autoApplyPos),
      retailMarkup: Number(body.pricingConfig.retailMarkup || 0),
      wholesaleMarkup: Number(body.pricingConfig.wholesaleMarkup ?? -15),
    };
    stmts.push(
      db
        .prepare('UPDATE shops SET pricing_config_json = ? WHERE id = ?')
        .bind(JSON.stringify(cleanConfig), auth.shopId)
    );
  }

  if (Array.isArray(body.rules)) {
    for (const rule of body.rules) {
      stmts.push(
        db
          .prepare(
            'UPDATE market_rates SET base_product = ?, yield_ratio = ?, cut_offset = ? WHERE shop_id = ? AND id = ?'
          )
          .bind(
            String(rule.baseProduct || '').trim(),
            Math.max(0.1, Math.min(10, Number(rule.yieldRatio || 1))),
            Number(rule.cutOffset || 0),
            auth.shopId,
            rule.id
          )
      );
    }
  }

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap }, 200);
});

partiesRoutes.post('/market-rates/approve-pos', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json<{ retailMarkup?: number; wholesaleMarkup?: number; ids?: string[] }>().catch(() => ({} as { retailMarkup?: number; wholesaleMarkup?: number; ids?: string[] }));
  const db = c.env.DB;

  const [shopRow, ratesRes] = await Promise.all([
    db.prepare('SELECT pricing_config_json FROM shops WHERE id = ?').bind(auth.shopId).first<{ pricing_config_json?: string }>(),
    db.prepare('SELECT id, product, market_ref, pending_pos_review FROM market_rates WHERE shop_id = ?').bind(auth.shopId).all<{
      id: string;
      product: string;
      market_ref: number;
      pending_pos_review: number;
    }>(),
  ]);

  const savedConfig = parseShopPricingConfig(shopRow?.pricing_config_json);
  const rAdd = body.retailMarkup !== undefined ? Number(body.retailMarkup) : savedConfig.retailMarkup;
  const wAdd = body.wholesaleMarkup !== undefined ? Number(body.wholesaleMarkup) : savedConfig.wholesaleMarkup;
  const idSet = Array.isArray(body.ids) && body.ids.length > 0 ? new Set(body.ids) : null;

  const targets = ratesRes.results.filter((r) => (idSet ? idSet.has(r.id) : r.pending_pos_review === 1));
  const nowShort = formatNowIST();
  const stmts: D1PreparedStatement[] = [];

  for (const r of targets) {
    const nextRetail = Math.max(1, Math.round(Number(r.market_ref || 0) + rAdd));
    const nextWholesale = Math.max(1, Math.round(Number(r.market_ref || 0) + wAdd));
    stmts.push(
      db
        .prepare('UPDATE market_rates SET shop_retail = ?, shop_wholesale = ?, pending_pos_review = 0 WHERE shop_id = ? AND id = ?')
        .bind(nextRetail, nextWholesale, auth.shopId, r.id),
      db
        .prepare('UPDATE catalog_items SET retail = ?, wholesale = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
        .bind(nextRetail, nextWholesale, auth.shopId, r.product)
    );
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        auth.shopId,
        uid('log'),
        `${auth.name} (${auth.role})`,
        `approved & pushed ${targets.length} market rates to POS`,
        nowShort
      )
  );

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, approvedCount: targets.length, bootstrap }, 200);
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
