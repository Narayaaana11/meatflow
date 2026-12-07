import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { hashPassword } from '../lib/crypto';
import { formatNowIST } from '../lib/datetime';
import { INITIAL_PERMISSIONS } from '../lib/seedData';
import { loadShopBootstrap, type ShopRow } from '../lib/shopState';
import { uid } from '../lib/sequences';
import { issueSessionTokens } from './auth';

export const onboardingRoutes = new OpenAPIHono<AppBindings>();

onboardingRoutes.get('/public/demo-preview', async (c) => {
  const existing = await c.env.DB.prepare(
    'SELECT id FROM shops ORDER BY is_demo ASC, created_at DESC LIMIT 1'
  ).first<{ id: string }>();

  if (!existing) {
    return c.json({
      hasShops: false,
      shop: null,
      catalog: { chicken: [], mutton: [], seafood: [], pork: [], beef: [], other: [] },
      livestock: [],
      cutInventory: [],
    });
  }

  const bootstrap = await loadShopBootstrap(c.env.DB, existing.id);
  if (!bootstrap) {
    return c.json({ hasShops: false, shop: null, catalog: { chicken: [], mutton: [], seafood: [], pork: [], beef: [], other: [] }, livestock: [], cutInventory: [] });
  }
  return c.json({
    hasShops: true,
    shop: bootstrap.shop,
    catalog: bootstrap.catalog,
    livestock: bootstrap.livestock,
    cutInventory: bootstrap.cutInventory,
  });
});

const onboardingRoute = createRoute({
  method: 'post',
  path: '/onboarding',
  tags: ['Onboarding'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            shopData: z.object({
              name: z.string().min(1),
              owner: z.string().min(1),
              mobile: z.string().min(4),
              email: z.string().default(''),
              address: z.string().default(''),
              state: z.string().default('Andhra Pradesh'),
              district: z.string().default(''),
              city: z.string().default(''),
              pin: z.string().default(''),
              gstin: z.string().default(''),
              upiVpa: z.string().default(''),
              upiPayeeName: z.string().default(''),
            }),
            password: z.string().min(4).default('meatflow2026'),
            selectedTypes: z.array(z.string()).default([]),
            selectedProducts: z.array(z.string()).default([]),
            customProducts: z
              .array(
                z.object({
                  name: z.string().min(1),
                  categoryKey: z.enum(['chicken', 'mutton', 'seafood', 'pork', 'beef', 'other']).optional().default('other'),
                  retail: z.number(),
                  wholesale: z.number(),
                })
              )
              .default([]),
            prices: z
              .array(
                z.object({
                  key: z.string(),
                  name: z.string(),
                  matchNames: z.array(z.string()).optional(),
                  retail: z.number(),
                  wholesale: z.number(),
                  bulk: z.number().optional(),
                  image: z.string().optional(),
                })
              )
              .default([]),
            operations: z.array(z.string()).default(['Retail billing', 'Cash', 'UPI']),
            platform: z.enum(['web', 'desktop', 'android', 'tablet']).default('web'),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Shop created and owner authenticated' },
  },
});

onboardingRoutes.openapi(onboardingRoute, async (c) => {
  const { shopData, password, selectedTypes, selectedProducts, customProducts, prices, operations, platform } =
    c.req.valid('json');
  const db = c.env.DB;

  const shopId = `shop-${crypto.randomUUID().slice(0, 8)}`;
  const ownerUserId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const { hash, salt } = await hashPassword(password);
  const nowShort = formatNowIST();

  const stmts: D1PreparedStatement[] = [];

  stmts.push(
    db
      .prepare(
        `INSERT INTO shops (
          id, name, owner_name, mobile, email, address, state, district, city, pin, gstin,
          upi_vpa, upi_payee_name,
          branch, branches_json, language, receipt_width, rules_json, categories_json,
          enabled_products_json, operations_json, chicken_api_dismissed, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`
      )
      .bind(
        shopId,
        shopData.name,
        shopData.owner,
        shopData.mobile,
        shopData.email || '',
        shopData.address || '',
        shopData.state || '',
        shopData.district || '',
        shopData.city || '',
        shopData.pin || '',
        shopData.gstin || '',
        (shopData.upiVpa || '').trim(),
        (shopData.upiPayeeName || shopData.name || '').trim(),
        'Main Counter',
        JSON.stringify(['Main Counter']),
        'English (India)',
        '80mm Thermal Printer',
        JSON.stringify({ requireAdjustmentReason: true, warnWeightMismatch: true, protectShopPrices: true }),
        JSON.stringify(selectedTypes),
        JSON.stringify(selectedProducts),
        JSON.stringify(operations)
      )
  );

  stmts.push(
    db
      .prepare(
        'INSERT INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(ownerUserId, shopId, shopData.owner, shopData.mobile, shopData.email || '', 'Owner', hash, salt)
  );

  let permOrder = 1;
  for (const p of INITIAL_PERMISSIONS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO permissions (shop_id, key, label, owner_allowed, admin_allowed, cashier_allowed, inventory_mgr_allowed, processor_allowed, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          p.key,
          p.label,
          p.Owner ? 1 : 0,
          p.Admin ? 1 : 0,
          p.Cashier ? 1 : 0,
          p['Inventory Mgr'] ? 1 : 0,
          p.Processor ? 1 : 0,
          permOrder++
        )
    );
  }

  let sortIdx = 1;
  let cutOrder = 1;
  let mrOrder = 1;
  const createdNames = new Set<string>();

  for (const p of prices) {
    if (createdNames.has(p.name.toLowerCase())) continue;
    createdNames.add(p.name.toLowerCase());
    const rawKey = (p.key || 'other').toLowerCase();
    const catKey = ['chicken', 'mutton', 'seafood', 'pork', 'beef'].includes(rawKey) ? rawKey : 'other';
    const catLabel =
      catKey === 'chicken'
        ? 'Chicken'
        : catKey === 'mutton'
        ? 'Mutton'
        : catKey === 'seafood'
        ? 'Seafood'
        : catKey === 'pork'
        ? 'Pork'
        : catKey === 'beef'
        ? 'Beef'
        : 'Other';
    const isLive = /^live /i.test(p.name);
    const isEgg = /egg/i.test(p.name);

    if (!isLive) {
      stmts.push(
        db
          .prepare(
            'INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, ?)'
          )
          .bind(
            shopId,
            `sku-${catKey}-${sortIdx}`,
            catKey,
            p.name,
            p.retail,
            p.wholesale,
            p.bulk ?? p.wholesale,
            isEgg ? 'tray' : null,
            isEgg ? '0 trays' : '0.00 kg',
            p.image || '/images/chicken-curry-cut.jpg',
            sortIdx++
          )
      );

      if (!isEgg) {
        stmts.push(
          db
            .prepare(
              'INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 5, ?, ?)'
            )
            .bind(shopId, `cut-${cutOrder}`, p.name, catLabel, p.image || '/images/chicken-curry-cut.jpg', cutOrder++)
        );
      }
    }

    const isChickenApi = catKey === 'chicken' ? 1 : 0;
    stmts.push(
      db
        .prepare(
          'INSERT INTO market_rates (shop_id, id, category, product, sub, market_ref, prev_ref, delta, source, data_status, shop_retail, shop_wholesale, synced_at, is_chicken_api, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          `mr-${mrOrder}`,
          catLabel,
          p.name,
          '',
          p.retail,
          p.retail,
          '0',
          shopData.city || 'Local',
          isChickenApi ? 'API Ready' : 'Manual',
          p.retail,
          p.wholesale,
          nowShort,
          isChickenApi,
          p.image || '/images/chicken-curry-cut.jpg',
          mrOrder++
        )
    );
  }

  for (const cp of customProducts) {
    if (createdNames.has(cp.name.toLowerCase())) continue;
    createdNames.add(cp.name.toLowerCase());
    const cpKey = cp.categoryKey || 'other';
    const cpLabel =
      cpKey === 'chicken'
        ? 'Chicken'
        : cpKey === 'mutton'
        ? 'Mutton'
        : cpKey === 'seafood'
        ? 'Seafood'
        : cpKey === 'pork'
        ? 'Pork'
        : cpKey === 'beef'
        ? 'Beef'
        : 'Other';
    stmts.push(
      db
        .prepare(
          'INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 1, ?, ?)'
        )
        .bind(
          shopId,
          `custom-${sortIdx}`,
          cpKey,
          cp.name,
          cp.retail,
          cp.wholesale,
          cp.wholesale,
          '0.00 kg',
          '/images/chicken-curry-cut.jpg',
          sortIdx++
        )
    );
    stmts.push(
      db
        .prepare(
          'INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 5, ?, ?)'
        )
        .bind(shopId, `cut-custom-${cutOrder}`, cp.name, cpLabel, '/images/chicken-curry-cut.jpg', cutOrder++)
    );
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        shopId,
        uid('log'),
        `${shopData.owner} (Owner)`,
        `completed shop onboarding for ${shopData.name}`,
        nowShort
      )
  );

  await db.batch(stmts);

  const shopRow = await db.prepare('SELECT * FROM shops WHERE id = ?').bind(shopId).first<ShopRow>();
  const userRow = await db.prepare('SELECT * FROM users WHERE id = ?').bind(ownerUserId).first<any>();
  const tokens = await issueSessionTokens(db, c.env, userRow, shopRow!, platform, 'Onboarding Web');
  const bootstrap = await loadShopBootstrap(db, shopId);

  return c.json({ ...tokens, bootstrap }, 201);
});
