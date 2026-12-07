import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatDateIST, formatNowIST } from '../lib/datetime';
import { buildSaveIdempotencyStatement, getIdempotentResponse } from '../lib/idempotency';
import { uid } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import { requireAdminRole, requireAuth, requirePermission } from '../middleware/auth';

export const inventoryRoutes = new OpenAPIHono<AppBindings>();
inventoryRoutes.use('/inventory/*', requireAuth);
inventoryRoutes.use('/processing/*', requireAuth, requirePermission('process'));
inventoryRoutes.use('/livestock', requireAuth);
inventoryRoutes.use('/livestock/:id/mark-dead', requireAuth);
inventoryRoutes.use('/livestock/:id/mortality-audit', requireAuth, requireAdminRole);
inventoryRoutes.use('/catalog', requireAuth, requirePermission('prices'));
inventoryRoutes.use('/catalog/*', requireAuth, requirePermission('prices'));
inventoryRoutes.use('/cut-inventory/*', requireAuth);

const stockAdjustmentRoute = createRoute({
  method: 'post',
  path: '/inventory/adjustments',
  tags: ['Inventory'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            product: z.string().min(1),
            deltaKg: z.number(),
            reason: z.string().default('Manual stock adjustment'),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Adjustment recorded' } },
});

inventoryRoutes.openapi(stockAdjustmentRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const db = c.env.DB;
  const idemKey = c.req.header('Idempotency-Key');

  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, 'POST', '/api/v1/inventory/adjustments');
  if (cached) return c.json(cached.body, cached.statusCode as 201);

  const [row, shopRow, ledCount] = await Promise.all([
    db
      .prepare('SELECT id, adjustments, available, reorder FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)')
      .bind(auth.shopId, body.product)
      .first<{ id: string; adjustments: number; available: number; reorder: number }>(),
    db.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>(),
    db
      .prepare('SELECT COUNT(*) as cnt FROM stock_ledger WHERE shop_id = ?')
      .bind(auth.shopId)
      .first<{ cnt: number }>(),
  ]);

  const stmts: D1PreparedStatement[] = [];
  if (row) {
    const nextAvail = Math.max(0, +(Number(row.available) + body.deltaKg).toFixed(2));
    const reorderLimit = Number(row.reorder ?? 5);
    stmts.push(
      db
        .prepare(
          `UPDATE cut_inventory
           SET adjustments = ROUND(adjustments + ?, 2),
               available = MAX(0, ROUND(available + ?, 2))
           WHERE shop_id = ? AND id = ?`
        )
        .bind(body.deltaKg, body.deltaKg, auth.shopId, row.id)
    );
    stmts.push(
      db
        .prepare('UPDATE catalog_items SET stock_kg = ?, unit_label = ?, low = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)')
        .bind(nextAvail, `${nextAvail.toFixed(2)} kg`, nextAvail <= reorderLimit ? 1 : 0, auth.shopId, body.product)
    );
  }

  stmts.push(
    db
      .prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Adjustment', 'Adjustments', ?, 'Reconciled', ?, ?, ?)`
      )
      .bind(
        auth.shopId,
        uid('led'),
        formatNowIST(),
        `ADJ-2026-${20 + (ledCount?.cnt || 0)}`,
        body.product,
        `${body.deltaKg >= 0 ? '+' : ''}${body.deltaKg.toFixed(2)} kg`,
        auth.name,
        body.reason || 'Manual stock adjustment',
        shopRow?.branch || 'Main Counter'
      )
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    'POST',
    '/api/v1/inventory/adjustments',
    201,
    resp
  );
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 201);
});

const processingBatchRoute = createRoute({
  method: 'post',
  path: '/processing/batches',
  tags: ['Processing'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            batchId: z.string().min(1),
            animalIds: z.array(z.string()).min(1),
            inputKg: z.number().nonnegative(),
            cutsOutput: z.array(
              z.object({
                matchKey: z.string().min(1),
                kg: z.number().nonnegative(),
              })
            ),
            yieldPct: z.number().nonnegative(),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Processing batch confirmed' } },
});

inventoryRoutes.openapi(processingBatchRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const db = c.env.DB;
  const idemKey = c.req.header('Idempotency-Key');

  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, 'POST', '/api/v1/processing/batches');
  if (cached) return c.json(cached.body, cached.statusCode as 201);

  const shopRow = await db.prepare('SELECT branch FROM shops WHERE id = ?').bind(auth.shopId).first<{ branch: string }>();
  const activeBranch = shopRow?.branch || 'Main Counter';

  // Validate all selected animals exist and are Available
  const placeholders = body.animalIds.map(() => '?').join(',');
  const animalsRes = await db
    .prepare(`SELECT id, category, status FROM livestock WHERE shop_id = ? AND id IN (${placeholders})`)
    .bind(auth.shopId, ...body.animalIds)
    .all<{ id: string; category: string; status: string }>();

  const availAnimals = animalsRes.results.filter((a) => a.status === 'Available');
  if (availAnimals.length !== body.animalIds.length) {
    return c.json({ error: 'One or more selected livestock units are missing or not Available for processing' }, 400);
  }

  const distinctCats = Array.from(new Set(availAnimals.map((a) => a.category)));
  const batchCategory =
    distinctCats.length === 1
      ? distinctCats[0] === 'Chicken'
        ? 'Chicken (Broiler)'
        : distinctCats[0]
      : distinctCats.join(' + ');

  const totalSaleable = body.cutsOutput.reduce((acc, item) => acc + item.kg, 0);
  const stmts: D1PreparedStatement[] = [];

  for (const animalId of body.animalIds) {
    stmts.push(
      db.prepare("UPDATE livestock SET status = 'Processed' WHERE shop_id = ? AND id = ? AND status = 'Available'").bind(auth.shopId, animalId)
    );
  }

  const cutRes = await db
    .prepare('SELECT id, product, category, processed, available, reorder FROM cut_inventory WHERE shop_id = ?')
    .bind(auth.shopId)
    .all<{ id: string; product: string; category: string; processed: number; available: number; reorder: number }>();

  const primaryCat = distinctCats[0]?.toLowerCase() || '';

  for (const co of body.cutsOutput) {
    if (co.kg <= 0) continue;
    const mk = co.matchKey.trim().toLowerCase();
    // Exact product match first; if not exact, match within the batch's meat category only
    let targetRow = cutRes.results.find((r) => r.product.trim().toLowerCase() === mk);
    if (!targetRow) {
      targetRow = cutRes.results.find((r) => {
        const prod = r.product.trim().toLowerCase();
        const cat = r.category.trim().toLowerCase();
        const sameCat = !primaryCat || cat === primaryCat || prod.includes(primaryCat);
        return sameCat && prod.includes(mk);
      });
    }
    if (!targetRow) continue;

    const nextAvail = +(Number(targetRow.available) + co.kg).toFixed(2);
    const reorderLimit = Number(targetRow.reorder ?? 5);
    stmts.push(
      db
        .prepare(
          `UPDATE cut_inventory
           SET processed = ROUND(processed + ?, 2),
               available = ROUND(available + ?, 2)
           WHERE shop_id = ? AND id = ?`
        )
        .bind(co.kg, co.kg, auth.shopId, targetRow.id)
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
        .bind(co.kg, `${nextAvail.toFixed(2)} kg`, co.kg, reorderLimit, auth.shopId, targetRow.product)
    );
  }

  stmts.push(
    db
      .prepare(
        `INSERT INTO processing_history (shop_id, id, date, category, units, input_kg, output_kg, yield_pct, operator, status, branch)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?)`
      )
      .bind(
        auth.shopId,
        body.batchId,
        formatDateIST(),
        batchCategory,
        body.animalIds.length,
        body.inputKg,
        +totalSaleable.toFixed(2),
        +body.yieldPct.toFixed(1),
        auth.name,
        activeBranch
      )
  );

  stmts.push(
    db
      .prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Processing (+)', 'Processing (+)', ?, 'Reconciled', ?, ?, ?)`
      )
      .bind(
        auth.shopId,
        uid('led'),
        formatNowIST(),
        body.batchId,
        `${batchCategory} Cuts`,
        `+${totalSaleable.toFixed(2)} kg`,
        auth.name,
        `From ${body.animalIds.length} units (${body.yieldPct.toFixed(1)}% yield)`,
        activeBranch
      )
  );

  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, batchId: body.batchId, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    'POST',
    '/api/v1/processing/batches',
    201,
    resp
  );
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 201);
});

const addLivestockRoute = createRoute({
  method: 'post',
  path: '/livestock',
  tags: ['Livestock'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            id: z.string().min(1),
            shortId: z.string().min(1),
            category: z.string().min(1),
            breed: z.string().min(1),
            weight: z.number().positive(),
            rate: z.number().nonnegative(),
            supplier: z.string().min(1),
            status: z.string().default('Available'),
            date: z.string().optional(),
            image: z.string().default('/images/live-chicken.jpg'),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Livestock added' } },
});

inventoryRoutes.openapi(addLivestockRoute, async (c) => {
  const auth = c.get('auth');
  const a = c.req.valid('json');
  await c.env.DB.prepare(
    'INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      auth.shopId,
      a.id,
      a.shortId,
      a.category,
      a.breed,
      a.weight,
      a.rate,
      a.supplier,
      a.status,
      a.date || formatDateIST(),
      a.image
    )
    .run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap }, 201);
});

inventoryRoutes.post('/livestock/:id/mark-dead', async (c) => {
  const auth = c.get('auth');
  const animalId = c.req.param('id');
  const db = c.env.DB;

  const animal = await db
    .prepare('SELECT * FROM livestock WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, animalId)
    .first<{ id: string; category: string; weight: number; status: string }>();

  if (!animal) return c.json({ error: 'Livestock record not found' }, 404);
  if (animal.status !== 'Available') {
    return c.json({ error: `Cannot mark ${animal.status} animal as Dead` }, 400);
  }

  const nowShort = formatNowIST();
  await db.batch([
    db.prepare("UPDATE livestock SET status = 'Dead', mortality_reviewed = 0 WHERE shop_id = ? AND id = ?").bind(auth.shopId, animalId),
    db
      .prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes)
         VALUES (?, ?, ?, ?, ?, 'Mortality', 'Adjustments', ?, 'Pending Audit', ?, 'Reported mortality awaiting owner review')`
      )
      .bind(
        auth.shopId,
        uid('led-dead'),
        nowShort,
        animalId,
        `Live ${animal.category}`,
        `-1 unit (-${Number(animal.weight).toFixed(2)} kg)`,
        auth.name
      ),
    db
      .prepare(
        `INSERT INTO notifications (shop_id, id, type, badge, tone, title, desc, action_label, action_path, read)
         VALUES (?, ?, 'Livestock Deaths', 'Critical', 'danger', ?, ?, 'Review record', '/livestock', 0)`
      )
      .bind(
        auth.shopId,
        uid('notif-dead'),
        `Livestock Death Requires Owner Review — ${animalId}`,
        `1 ${animal.category} (${Number(animal.weight).toFixed(2)} kg) marked deceased by ${auth.name}.`
      ),
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(auth.shopId, uid('log'), `${auth.name} (${auth.role})`, `logged mortality for ${animalId}`, nowShort),
  ]);

  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

inventoryRoutes.post('/livestock/:id/mortality-audit', async (c) => {
  const auth = c.get('auth');
  const animalId = c.req.param('id');
  const nowShort = formatNowIST();

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE livestock SET status = 'Audit Closed', mortality_reviewed = 1 WHERE shop_id = ? AND id = ?").bind(
      auth.shopId,
      animalId
    ),
    c.env.DB.prepare('UPDATE notifications SET read = 1 WHERE shop_id = ? AND title LIKE ?').bind(
      auth.shopId,
      `%${animalId}%`
    ),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `reviewed & closed mortality audit for ${animalId}`,
      nowShort
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

// Catalog & Cut Inventory CRUD
const createCatalogSchema = z.object({
  name: z.string().min(1),
  categoryKey: z.enum(['chicken', 'mutton', 'seafood', 'pork', 'beef', 'other']).default('chicken'),
  retail: z.number().nonnegative(),
  wholesale: z.number().nonnegative(),
  bulk: z.number().nonnegative().optional(),
  stockKg: z.number().nonnegative().default(10),
  reorder: z.number().nonnegative().default(5),
  unit: z.string().optional(),
  image: z.string().default('/images/chicken-curry-cut.jpg'),
});

const CATEGORY_LABEL_MAP: Record<string, string> = {
  chicken: 'Chicken',
  mutton: 'Mutton',
  seafood: 'Seafood',
  pork: 'Pork',
  beef: 'Beef',
  other: 'Other',
};

inventoryRoutes.post('/catalog', async (c) => {
  const auth = c.get('auth');
  const parsed = createCatalogSchema.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: 'Invalid catalog item payload', details: parsed.error.flatten() }, 400);
  }
  const b = parsed.data;
  const catId = `sku-${crypto.randomUUID().slice(0, 8)}`;
  const cutId = `cut-${crypto.randomUUID().slice(0, 8)}`;
  const unitLabel = b.unit === 'tray' ? `${b.stockKg} trays` : `${b.stockKg.toFixed(2)} kg`;

  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 99)'
    ).bind(
      auth.shopId,
      catId,
      b.categoryKey,
      b.name,
      b.retail,
      b.wholesale,
      b.bulk ?? b.wholesale,
      b.stockKg,
      b.unit ?? null,
      unitLabel,
      b.stockKg <= b.reorder ? 1 : 0,
      b.image
    ),
    c.env.DB.prepare(
      'INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, ?, 99)'
    ).bind(
      auth.shopId,
      cutId,
      b.name,
      CATEGORY_LABEL_MAP[b.categoryKey] || 'Chicken',
      b.stockKg,
      b.stockKg,
      b.reorder,
      b.image
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id: catId, bootstrap }, 201);
});

inventoryRoutes.patch('/catalog/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const body = await c.req.json<{
    name?: string;
    retail?: number;
    wholesale?: number;
    bulk?: number;
    stockKg?: number;
  }>();

  const existing = await c.env.DB.prepare('SELECT * FROM catalog_items WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<{ name: string; retail: number; wholesale: number; bulk: number | null; stock_kg: number; unit: string | null }>();

  if (!existing) return c.json({ error: 'Catalog item not found' }, 404);

  const cutInfo = await c.env.DB.prepare('SELECT reorder, available FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)')
    .bind(auth.shopId, existing.name)
    .first<{ reorder: number; available: number }>();

  const nextName = body.name ?? existing.name;
  const nextKg = body.stockKg ?? existing.stock_kg;
  const reorderLimit = Number(cutInfo?.reorder ?? 5);
  const unitLabel = existing.unit === 'tray' ? `${Math.round(Number(nextKg))} trays` : `${Number(nextKg).toFixed(2)} kg`;
  const delta = +(Number(nextKg) - Number(existing.stock_kg)).toFixed(2);

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'UPDATE catalog_items SET name = ?, retail = ?, wholesale = ?, bulk = ?, stock_kg = ?, unit_label = ?, low = ? WHERE shop_id = ? AND id = ?'
    ).bind(
      nextName,
      body.retail ?? existing.retail,
      body.wholesale ?? existing.wholesale,
      body.bulk ?? existing.bulk ?? body.wholesale ?? existing.wholesale,
      nextKg,
      unitLabel,
      Number(nextKg) <= reorderLimit ? 1 : 0,
      auth.shopId,
      id
    ),
    c.env.DB.prepare(
      'UPDATE cut_inventory SET product = ?, available = ?, adjustments = ROUND(adjustments + ?, 2) WHERE shop_id = ? AND LOWER(product) = LOWER(?)'
    ).bind(nextName, nextKg, delta, auth.shopId, existing.name),
  ];

  if (delta !== 0) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes)
         VALUES (?, ?, ?, ?, ?, 'Adjustment', 'Adjustments', ?, 'Updated', ?, 'Catalog item stock update')`
      ).bind(
        auth.shopId,
        uid('led'),
        formatNowIST(),
        id,
        nextName,
        `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} kg`,
        auth.name
      )
    );
  }

  await c.env.DB.batch(stmts);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

inventoryRoutes.delete('/catalog/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT name FROM catalog_items WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<{ name: string }>();

  if (!existing) return c.json({ error: 'Catalog item not found' }, 404);

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM catalog_items WHERE shop_id = ? AND id = ?').bind(auth.shopId, id),
    c.env.DB.prepare('DELETE FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)').bind(
      auth.shopId,
      existing.name
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

inventoryRoutes.patch('/cut-inventory/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const body = await c.req.json<{ reorder?: number; wastage?: number }>();

  const existing = await c.env.DB.prepare('SELECT reorder, wastage, available FROM cut_inventory WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<{ reorder: number; wastage: number; available: number }>();

  if (!existing) return c.json({ error: 'Cut inventory item not found' }, 404);

  const nextReorder = body.reorder !== undefined ? Number(body.reorder) : existing.reorder;
  const nextWastage = body.wastage !== undefined ? Number(body.wastage) : existing.wastage;

  await c.env.DB.prepare('UPDATE cut_inventory SET reorder = ?, wastage = ? WHERE shop_id = ? AND id = ?')
    .bind(nextReorder, nextWastage, auth.shopId, id)
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
