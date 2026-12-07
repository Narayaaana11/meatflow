import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatNowIST } from '../lib/datetime';
import { buildSaveIdempotencyStatement, getIdempotentResponse } from '../lib/idempotency';
import { prepareSaleSettlement } from '../lib/saleSettlement';
import { normalizeCustomerMatchName, uid } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import { requireAuth, requirePermission } from '../middleware/auth';

export const posRoutes = new OpenAPIHono<AppBindings>();
posRoutes.use('/pos/*', requireAuth, requirePermission('pos'));
posRoutes.use('/transactions/:txnId/settle', requireAuth, requirePermission('pos'));
posRoutes.use('/transactions/:txnId/refund', requireAuth, requirePermission('refunds'));

const posSaleRoute = createRoute({
  method: 'post',
  path: '/pos/sales',
  tags: ['POS'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            invoiceId: z.string().min(1),
            customerName: z.string().min(1),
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
            grandTotal: z.number().nonnegative(),
            amountReceived: z.number().nonnegative(),
            paymentMode: z.string().min(1),
            branch: z.string().optional(),
            discount: z.number().nonnegative().optional().default(0),
            notes: z.string().optional().default(''),
            animalIds: z.array(z.string()).optional().default([]),
            skipStockDeduction: z.boolean().optional().default(false),
            linkedOrderId: z.string().nullable().optional(),
            heldBillId: z.string().nullable().optional(),
            sendToCutterQueue: z.boolean().optional().default(true),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'POS sale recorded atomically' },
  },
});

posRoutes.openapi(posSaleRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const db = c.env.DB;
  const idemKey = c.req.header('Idempotency-Key');

  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, 'POST', '/api/v1/pos/sales');
  if (cached) {
    return c.json(cached.body, cached.statusCode as 201);
  }

  const shopRow = await db.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>();
  const activeBranch = body.branch || shopRow?.branch || 'Main Counter';

  const settlement = await prepareSaleSettlement({
    db,
    shopId: auth.shopId,
    actorName: auth.name,
    actorRole: auth.role,
    branch: activeBranch,
    invoiceId: body.invoiceId,
    customerName: body.customerName,
    items: body.items,
    grandTotal: body.grandTotal,
    amountReceived: body.amountReceived,
    paymentMode: body.paymentMode,
    discount: body.discount,
    notes: body.notes,
    animalIds: body.animalIds,
    skipStockDeduction: body.skipStockDeduction,
    linkedOrderId: body.linkedOrderId,
    heldBillId: body.heldBillId,
    createCutterToken: body.sendToCutterQueue ?? true,
  });

  await db.batch(settlement.statements);

  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const responseBody = {
    txnId: settlement.txnId,
    invoiceId: settlement.invoiceId,
    status: settlement.status,
    branch: settlement.branch,
    token: settlement.token,
    bootstrap,
  };

  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    'POST',
    '/api/v1/pos/sales',
    201,
    responseBody
  );
  if (idemStmt) await idemStmt.run();

  return c.json(responseBody, 201);
});

posRoutes.get('/pos/held-bills', async (c) => {
  const auth = c.get('auth');
  const res = await c.env.DB.prepare('SELECT * FROM held_bills WHERE shop_id = ? ORDER BY created_at DESC')
    .bind(auth.shopId)
    .all<Record<string, unknown>>();
  return c.json({
    heldBills: res.results.map((r) => ({
      id: r.id,
      branch: r.branch,
      label: r.label,
      customerName: r.customer_name,
      priceTier: r.price_tier,
      items: JSON.parse(String(r.items_json || '[]')),
      discount: Number(r.discount || 0),
      notes: String(r.notes || ''),
      createdBy: r.created_by,
    })),
  });
});

posRoutes.post('/pos/held-bills', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json<{
    label?: string;
    branch?: string;
    customerName?: string;
    priceTier?: string;
    items: unknown[];
    discount?: number;
    notes?: string;
  }>();
  if (!body.items || body.items.length === 0) {
    return c.json({ error: 'Cannot hold an empty cart' }, 400);
  }
  const id = `held-${crypto.randomUUID().slice(0, 8)}`;
  const shopRow = await c.env.DB.prepare('SELECT branch FROM shops WHERE id = ?')
    .bind(auth.shopId)
    .first<{ branch: string }>();

  await c.env.DB.prepare(
    'INSERT INTO held_bills (shop_id, id, branch, label, customer_name, price_tier, items_json, discount, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      auth.shopId,
      id,
      body.branch || shopRow?.branch || 'Main Counter',
      body.label || `Hold by ${auth.name}`,
      body.customerName || 'Walk-in Customer',
      body.priceTier || 'retail',
      JSON.stringify(body.items),
      body.discount || 0,
      body.notes || '',
      auth.name
    )
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

posRoutes.delete('/pos/held-bills/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM held_bills WHERE shop_id = ? AND id = ?').bind(auth.shopId, id).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

posRoutes.post('/transactions/:txnId/settle', async (c) => {
  const auth = c.get('auth');
  const txnId = c.req.param('txnId');
  const db = c.env.DB;

  const txn = await db
    .prepare('SELECT * FROM transactions WHERE shop_id = ? AND txn_id = ?')
    .bind(auth.shopId, txnId)
    .first<{ customer: string; bill_value: number; collected: number; status: string; invoice_id: string }>();

  if (!txn) return c.json({ error: 'Transaction not found' }, 404);
  if (txn.status === 'Paid' || txn.status === 'Refunded') {
    return c.json({ error: `Transaction already ${txn.status}` }, 400);
  }

  const remaining = Math.max(0, Number(txn.bill_value) - Number(txn.collected));
  const stmts: D1PreparedStatement[] = [
    db
      .prepare("UPDATE transactions SET collected = bill_value, status = 'Paid', type = 'Settled' WHERE shop_id = ? AND txn_id = ?")
      .bind(auth.shopId, txnId),
  ];

  if (remaining > 0) {
    const normalizedCust = normalizeCustomerMatchName(txn.customer);
    const custRes = await db
      .prepare('SELECT id, name FROM customers WHERE shop_id = ?')
      .bind(auth.shopId)
      .all<{ id: string; name: string }>();

    for (const cust of custRes.results) {
      if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
      stmts.push(
        db
          .prepare('UPDATE customers SET pending = MAX(0, ROUND(pending - ?, 2)) WHERE shop_id = ? AND id = ?')
          .bind(remaining, auth.shopId, cust.id)
      );
    }
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(auth.shopId, uid('log'), `${auth.name} (${auth.role})`, `settled ${txn.invoice_id} (${txnId})`, formatNowIST())
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

posRoutes.post('/transactions/:txnId/refund', async (c) => {
  const auth = c.get('auth');
  const txnId = c.req.param('txnId');
  const db = c.env.DB;

  const txn = await db
    .prepare('SELECT * FROM transactions WHERE shop_id = ? AND txn_id = ?')
    .bind(auth.shopId, txnId)
    .first<{
      customer: string;
      bill_value: number;
      collected: number;
      status: string;
      invoice_id: string;
      branch: string;
      items_json: string;
      animal_ids_json?: string;
    }>();

  if (!txn) return c.json({ error: 'Transaction not found' }, 404);
  if (txn.status === 'Refunded') {
    return c.json({ error: 'Transaction already refunded' }, 400);
  }

  const items = JSON.parse(txn.items_json || '[]') as Array<{
    name: string;
    weight: number;
    units?: number;
    unit?: string;
    isLivestock?: boolean;
  }>;
  const animalIds = JSON.parse(txn.animal_ids_json || '[]') as string[];
  const unpaidPortion = Math.max(0, Number(txn.bill_value) - Number(txn.collected));
  const nowShort = formatNowIST();

  const stmts: D1PreparedStatement[] = [
    db
      .prepare("UPDATE transactions SET status = 'Refunded', type = 'Refund' WHERE shop_id = ? AND txn_id = ?")
      .bind(auth.shopId, txnId),
    db
      .prepare("UPDATE cutter_tokens SET cutter_status = 'CANCELLED' WHERE shop_id = ? AND txn_id = ? AND cutter_status != 'HANDED_OVER'")
      .bind(auth.shopId, txnId),
  ];

  if (items.length > 0) {
    const [cutRows, catRows] = await Promise.all([
      db.prepare('SELECT id, product, sales, available, reorder FROM cut_inventory WHERE shop_id = ?').bind(auth.shopId).all(),
      db.prepare('SELECT id, name, stock_kg, unit FROM catalog_items WHERE shop_id = ?').bind(auth.shopId).all(),
    ]);

    const reorderByName = new Map<string, number>();
    for (const row of cutRows.results as Array<{
      id: string;
      product: string;
      sales: number;
      available: number;
      reorder: number;
    }>) {
      const key = row.product.trim().toLowerCase();
      reorderByName.set(key, Number(row.reorder ?? 5));
      const restored = items
        .filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key)
        .reduce((acc, i) => acc + Number(i.weight || 0), 0);
      if (!restored) continue;
      stmts.push(
        db
          .prepare(
            `UPDATE cut_inventory
             SET sales = MAX(0, ROUND(sales - ?, 2)),
                 available = ROUND(available + ?, 2)
             WHERE shop_id = ? AND id = ?`
          )
          .bind(restored, restored, auth.shopId, row.id)
      );
    }

    for (const cItem of catRows.results as Array<{ id: string; name: string; stock_kg: number; unit: string | null }>) {
      const key = cItem.name.trim().toLowerCase();
      const restored = items
        .filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key)
        .reduce((acc, i) => acc + (cItem.unit === 'tray' ? Number(i.units ?? i.weight ?? 0) : Number(i.weight || 0)), 0);
      if (!restored) continue;
      const nextKg = +(Number(cItem.stock_kg) + restored).toFixed(2);
      const reorderLimit = reorderByName.get(key) ?? (cItem.unit === 'tray' ? 3 : 5);
      const unitLabel = cItem.unit === 'tray' ? `${Math.round(nextKg)} trays` : `${nextKg.toFixed(2)} kg`;
      stmts.push(
        db
          .prepare(
            `UPDATE catalog_items
             SET stock_kg = ROUND(stock_kg + ?, 2),
                 unit_label = ?,
                 low = CASE WHEN ROUND(stock_kg + ?, 2) <= ? THEN 1 ELSE 0 END
             WHERE shop_id = ? AND id = ?`
          )
          .bind(restored, unitLabel, restored, reorderLimit, auth.shopId, cItem.id)
      );
    }

    for (const animalId of animalIds) {
      stmts.push(
        db.prepare("UPDATE livestock SET status = 'Available' WHERE shop_id = ? AND id = ? AND status = 'Sold'").bind(auth.shopId, animalId)
      );
    }

    items.forEach((item) => {
      stmts.push(
        db
          .prepare(
            `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
             VALUES (?, ?, ?, ?, ?, 'Stock Return (+)', 'Adjustments', ?, 'Restored', ?, ?, ?)`
          )
          .bind(
            auth.shopId,
            uid('led-ref'),
            nowShort,
            txn.invoice_id,
            item.name,
            item.unit === 'tray' ? `+${Math.round(item.units ?? item.weight ?? 0)} trays` : `+${Number(item.weight || 0).toFixed(2)} kg`,
            `${auth.name} (${auth.role})`,
            `Refund reversal for ${txnId}`,
            txn.branch || 'Main Counter'
          )
      );
    });
  }

  const normalizedCust = normalizeCustomerMatchName(txn.customer);
  const custRes = await db
    .prepare('SELECT id, name FROM customers WHERE shop_id = ?')
    .bind(auth.shopId)
    .all<{ id: string; name: string }>();

  for (const cust of custRes.results) {
    if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
    stmts.push(
      db
        .prepare(
          `UPDATE customers
           SET orders = MAX(0, orders - 1),
               total_purchases = MAX(0, ROUND(total_purchases - ?, 2)),
               pending = MAX(0, ROUND(pending - ?, 2))
           WHERE shop_id = ? AND id = ?`
        )
        .bind(Number(txn.bill_value || 0), unpaidPortion, auth.shopId, cust.id)
    );
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        auth.shopId,
        uid('log'),
        `${auth.name} (${auth.role})`,
        `refunded ${txn.invoice_id} (${txnId}) & restored stock`,
        nowShort
      )
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
