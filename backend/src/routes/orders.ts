import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatDateIST, formatNowIST } from '../lib/datetime';
import { buildSaveIdempotencyStatement, getIdempotentResponse } from '../lib/idempotency';
import { nextSequentialCode, uid } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import { requireAuth } from '../middleware/auth';

export const ordersRoutes = new OpenAPIHono<AppBindings>();
ordersRoutes.use('/customer-orders', requireAuth);
ordersRoutes.use('/customer-orders/*', requireAuth);
ordersRoutes.use('/purchase-orders', requireAuth);
ordersRoutes.use('/purchase-orders/*', requireAuth);

const createCustomerOrderRoute = createRoute({
  method: 'post',
  path: '/customer-orders',
  tags: ['Orders'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            customer: z.string().min(1),
            type: z.string().min(1),
            items: z.string().min(1),
            summary: z.string().min(1),
            total: z.number().nonnegative(),
            advance: z.number().nonnegative().default(0),
            advanceMethod: z.enum(['UPI', 'Cash', 'Card', 'Bank']).optional().default('UPI'),
            balance: z.number().nonnegative().optional(),
            schedule: z.string().min(1),
            status: z.string().default('Confirmed'),
            branch: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Customer order created' } },
});

ordersRoutes.openapi(createCustomerOrderRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const [id, shopRow] = await Promise.all([
    nextSequentialCode(c.env.DB, 'customer_orders', 'id', auth.shopId, 'ORD-2026-', 1),
    c.env.DB.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>(),
  ]);

  const balance = body.balance ?? Math.max(0, body.total - body.advance);
  const branch = body.branch || shopRow?.branch || 'Main Counter';

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO customer_orders (shop_id, id, customer, type, items, summary, total, advance, balance, schedule, status, branch)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      auth.shopId,
      id,
      body.customer,
      body.type,
      body.items,
      body.summary,
      body.total,
      body.advance,
      balance,
      body.schedule,
      body.status,
      branch
    ),
  ];

  if (body.advance > 0) {
    const txnId = await nextSequentialCode(c.env.DB, 'transactions', 'txn_id', auth.shopId, 'TXN-2026-', 1, 4);
    const dateLong = formatDateIST();
    const nowDt = formatNowIST();
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO transactions (
          shop_id, txn_id, invoice_id, customer, product, detail, type, method,
          bill_value, collected, status, date, datetime, branch, items_json, created_iso
        ) VALUES (?, ?, ?, ?, ?, ?, 'Advance Order', ?, ?, ?, 'Paid', ?, ?, ?, '[]', ?)`
      ).bind(
        auth.shopId,
        txnId,
        id,
        body.customer,
        `Advance · ${body.items.slice(0, 60)}`,
        `Advance received for ${id} (${body.items})`,
        body.advanceMethod || 'UPI',
        body.advance,
        body.advance,
        dateLong,
        nowDt,
        branch,
        new Date().toISOString()
      )
    );
  }

  stmts.push(
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `created customer order ${id} (${body.customer})`,
      formatNowIST()
    )
  );

  await c.env.DB.batch(stmts);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

const updateOrderStatusRoute = createRoute({
  method: 'patch',
  path: '/customer-orders/:id/status',
  tags: ['Orders'],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            status: z.enum(['Confirmed', 'Preparing', 'Ready', 'Completed', 'Cancelled']),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Order status updated' },
    404: { description: 'Order not found' },
  },
});

ordersRoutes.openapi(updateOrderStatusRoute, async (c) => {
  const auth = c.get('auth');
  const { id } = c.req.valid('param');
  const { status } = c.req.valid('json');

  const existing = await c.env.DB.prepare('SELECT id FROM customer_orders WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first();
  if (!existing) return c.json({ error: 'Customer order not found' }, 404);

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE customer_orders SET status = ? WHERE shop_id = ? AND id = ?').bind(
      status,
      auth.shopId,
      id
    ),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `marked order ${id} as ${status}`,
      formatNowIST()
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, status, bootstrap }, 200);
});

const createPurchaseOrderRoute = createRoute({
  method: 'post',
  path: '/purchase-orders',
  tags: ['Purchase Orders'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            supplier: z.string().min(1),
            product: z.string().min(1),
            units: z.number().int().positive(),
            expectedWt: z.number().positive(),
            rate: z.number().nonnegative(),
            value: z.number().nonnegative(),
            delivery: z.string().min(1),
            terms: z.string().default('Pay on Delivery'),
            branch: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Purchase order created' } },
});

ordersRoutes.openapi(createPurchaseOrderRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const supplierName = body.supplier.trim();
  const [id, shopRow, existingSup] = await Promise.all([
    nextSequentialCode(c.env.DB, 'purchase_orders', 'id', auth.shopId, 'PO-2026-', 1, 3),
    c.env.DB.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>(),
    c.env.DB.prepare('SELECT id FROM suppliers WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
      .bind(auth.shopId, supplierName)
      .first<{ id: string }>(),
  ]);
  const branch = body.branch || shopRow?.branch || 'Main Counter';

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO purchase_orders (shop_id, id, supplier, product, units, expected_wt, received_wt, rate, value, delivery, status, terms, branch)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'Pending', ?, ?)`
    ).bind(
      auth.shopId,
      id,
      supplierName,
      body.product,
      body.units,
      body.expectedWt,
      body.rate,
      body.value,
      body.delivery,
      body.terms,
      branch
    ),
  ];

  if (!existingSup && supplierName) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status)
         VALUES (?, ?, ?, '', 'Livestock & Meat', 0, 0, 0, '', 'Active')`
      ).bind(auth.shopId, uid('sup'), supplierName)
    );
  }

  await c.env.DB.batch(stmts);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

ordersRoutes.post('/purchase-orders/:poId/receive', async (c) => {
  const auth = c.get('auth');
  const poId = c.req.param('poId');
  const db = c.env.DB;
  const idemKey = c.req.header('Idempotency-Key');
  const path = `/api/v1/purchase-orders/${poId}/receive`;

  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, 'POST', path);
  if (cached) return c.json(cached.body, cached.statusCode as 200);

  const body = await c.req.json<{ receivedUnits: number; receivedWt: number; damagedUnits?: number; notes?: string }>();
  const po = await db
    .prepare('SELECT * FROM purchase_orders WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, poId)
    .first<{
      supplier: string;
      expected_wt: number;
      received_wt: number;
      rate: number;
      terms: string;
      product: string;
      status: string;
      branch: string;
    }>();

  if (!po) {
    return c.json({ error: 'Purchase order not found' }, 404);
  }
  if (po.status === 'Completed') {
    return c.json({ error: 'Purchase order is already completed' }, 400);
  }

  const recUnits = Math.max(0, Math.round(Number(body.receivedUnits || 0)));
  const damagedUnits = Math.max(0, Math.round(Number(body.damagedUnits || 0)));
  const recWt = Number(body.receivedWt);
  if (!Number.isFinite(recWt) || recWt <= 0) {
    return c.json({ error: 'Received weight must be positive' }, 400);
  }

  const totalRec = +(Number(po.received_wt) + recWt).toFixed(2);
  const status = totalRec >= Number(po.expected_wt) * 0.9 ? 'Completed' : 'Partial';
  const receiptCost = Math.round(recWt * Number(po.rate || 0));
  const nowShort = formatNowIST();
  const dateLong = formatDateIST();

  const noteText = [
    'Confirmed goods receipt',
    damagedUnits > 0 ? `${damagedUnits} damaged/missing units` : '',
    body.notes ? body.notes.trim() : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const stmts: D1PreparedStatement[] = [
    db
      .prepare('UPDATE purchase_orders SET received_wt = ?, status = ? WHERE shop_id = ? AND id = ?')
      .bind(totalRec, status, auth.shopId, poId),
    db
      .prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Purchase (+)', 'Processing (+)', ?, 'Updated', ?, ?, ?)`
      )
      .bind(
        auth.shopId,
        uid('led'),
        nowShort,
        poId,
        po.product || 'Live Broiler Chicken',
        `+${recUnits} units (+${recWt.toFixed(2)} kg)`,
        auth.name,
        noteText,
        po.branch || 'Main Counter'
      ),
  ];

  // Reconcile supplier payable & total purchases
  const sup = await db
    .prepare('SELECT id, total_purchases, paid, payable FROM suppliers WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
    .bind(auth.shopId, po.supplier)
    .first<{ id: string; total_purchases: number; paid: number; payable: number }>();

  if (sup && receiptCost > 0) {
    const isAdvance = (po.terms || '').toLowerCase().includes('advance');
    stmts.push(
      db
        .prepare(
          `UPDATE suppliers
           SET total_purchases = ROUND(total_purchases + ?, 2),
               paid = ROUND(paid + ?, 2),
               payable = ROUND(payable + ?, 2),
               last_purchase = ?
           WHERE shop_id = ? AND id = ?`
        )
        .bind(receiptCost, isAdvance ? receiptCost : 0, isAdvance ? 0 : receiptCost, dateLong, auth.shopId, sup.id)
    );
  }

  // Detect live livestock PO vs dressed cut PO
  const prodLower = (po.product || '').toLowerCase();
  const isLivePo =
    /^live\b/i.test(po.product || '') ||
    (/(chicken|broiler|goat|sheep|duck)/i.test(prodLower) &&
      !/(cut|boneless|breast|wing|leg|liver|keema|rib|chops|bone|dressed|whole|tray|egg)/i.test(prodLower));

  if (isLivePo && recUnits > 0) {
    const liveCategory = prodLower.includes('goat')
      ? 'Goat'
      : prodLower.includes('sheep')
      ? 'Sheep'
      : prodLower.includes('duck')
      ? 'Duck'
      : 'Chicken';
    const prefix =
      liveCategory === 'Goat'
        ? 'GOT-2026-'
        : liveCategory === 'Sheep'
        ? 'SHP-2026-'
        : liveCategory === 'Duck'
        ? 'DCK-2026-'
        : 'CHK-2026-';
    const firstCode = await nextSequentialCode(db, 'livestock', 'short_id', auth.shopId, prefix, 1, 3);
    const startNum = Number.parseInt(firstCode.slice(prefix.length), 10) || 1;
    const avgWt = +(recWt / recUnits).toFixed(2);
    const liveImg =
      liveCategory === 'Goat'
        ? '/images/live-goat.jpg'
        : liveCategory === 'Sheep'
        ? '/images/live-sheep.jpg'
        : '/images/live-chicken.jpg';

    const unitsToCreate = Math.min(recUnits, 150);
    for (let i = 0; i < unitsToCreate; i++) {
      const shortId = `${prefix}${String(startNum + i).padStart(3, '0')}`;
      stmts.push(
        db
          .prepare(
            'INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, mortality_reviewed, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
          )
          .bind(
            auth.shopId,
            `${shortId}-${uid('u').slice(-4)}`,
            shortId,
            liveCategory,
            po.product,
            avgWt,
            Number(po.rate || 0),
            po.supplier,
            'Available',
            dateLong,
            liveImg
          )
      );
    }
  } else {
    // Match exact cut_inventory SKU
    const cutRows = await db
      .prepare('SELECT id, product, purchased, available, reorder FROM cut_inventory WHERE shop_id = ?')
      .bind(auth.shopId)
      .all<{ id: string; product: string; purchased: number; available: number; reorder: number }>();

    for (const row of cutRows.results) {
      if (row.product.trim().toLowerCase() === prodLower.trim()) {
        const nextAvail = +(Number(row.available) + recWt).toFixed(2);
        const reorderLimit = Number(row.reorder ?? 5);
        stmts.push(
          db
            .prepare(
              `UPDATE cut_inventory
               SET purchased = ROUND(purchased + ?, 2),
                   available = ROUND(available + ?, 2)
               WHERE shop_id = ? AND id = ?`
            )
            .bind(recWt, recWt, auth.shopId, row.id)
        );
        stmts.push(
          db
            .prepare(
              `UPDATE catalog_items
               SET stock_kg = ROUND(stock_kg + ?, 2),
                   unit_label = ?,
                   low = CASE WHEN ROUND(stock_kg + ?, 2) <= ? THEN 1 ELSE 0 END
               WHERE shop_id = ? AND LOWER(name) = LOWER(?)`
            )
            .bind(recWt, `${nextAvail.toFixed(2)} kg`, recWt, reorderLimit, auth.shopId, row.product)
        );
      }
    }
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        auth.shopId,
        uid('log'),
        `${auth.name} (${auth.role})`,
        `received ${recWt.toFixed(2)} kg on ${poId} (${status})`,
        nowShort
      )
  );

  await db.batch(stmts);

  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, status, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(db, auth.shopId, idemKey, 'POST', path, 200, resp);
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 200);
});
