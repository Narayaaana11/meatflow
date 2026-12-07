import type { D1Database } from '@cloudflare/workers-types';
import {
  DEMO_PASSWORD_HASH,
  DEMO_PASSWORD_SALT,
  DEMO_SHOP_ID,
  DEMO_USERS,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_CATALOG,
  INITIAL_CUSTOMER_ORDERS,
  INITIAL_CUSTOMERS,
  INITIAL_CUT_INVENTORY,
  INITIAL_HELD_BILLS,
  INITIAL_LEDGER,
  INITIAL_LIVESTOCK,
  INITIAL_MARKET_RATES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PERMISSIONS,
  INITIAL_PROCESSING_HISTORY,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_SHOP,
  INITIAL_SUPPLIERS,
  INITIAL_TRANSACTIONS,
} from './seedData';

export interface ShopRow {
  id: string;
  name: string;
  owner_name: string;
  mobile: string;
  email: string;
  address: string;
  state: string;
  district: string;
  city: string;
  pin: string;
  gstin: string;
  branch: string;
  branches_json: string;
  language: string;
  receipt_width: string;
  rules_json: string;
  categories_json: string;
  enabled_products_json: string;
  operations_json: string;
  chicken_api_dismissed: number;
  is_demo: number;
  upi_vpa?: string;
  upi_payee_name?: string;
  auto_print_upi?: number;
  upi_provider?: string;
  upi_merchant_id?: string;
  upi_api_key?: string;
  upi_api_secret?: string;
  upi_salt_index?: string;
  upi_webhook_secret?: string;
  upi_env?: string;
  upi_unique_paise?: number;
  platform_fee_per_order?: number;
  pricing_config_json?: string;
}

function parsePricingConfig(raw?: string | null) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return {
      autoApplyPos: Boolean(parsed.autoApplyPos),
      retailMarkup: Number.isFinite(Number(parsed.retailMarkup)) ? Number(parsed.retailMarkup) : 0,
      wholesaleMarkup: Number.isFinite(Number(parsed.wholesaleMarkup)) ? Number(parsed.wholesaleMarkup) : -15,
    };
  } catch {
    return { autoApplyPos: false, retailMarkup: 0, wholesaleMarkup: -15 };
  }
}

function maskVal(v?: string | null) {
  const s = (v || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••••${s.slice(-4)}`;
}

export function mapShopRow(row: ShopRow) {
  const provider = String(row.upi_provider || 'DIRECT_VPA');
  return {
    id: row.id,
    name: row.name,
    owner: row.owner_name,
    mobile: row.mobile,
    email: row.email,
    address: row.address,
    state: row.state,
    district: row.district,
    city: row.city,
    pin: row.pin,
    gstin: row.gstin,
    branch: row.branch,
    branches: JSON.parse(row.branches_json || '[]') as string[],
    language: row.language,
    receiptWidth: row.receipt_width,
    rules: JSON.parse(row.rules_json || '{}'),
    categories: JSON.parse(row.categories_json || '[]') as string[],
    enabledProducts: JSON.parse(row.enabled_products_json || '[]') as string[],
    operations: JSON.parse(row.operations_json || '[]') as string[],
    isDemo: Boolean(row.is_demo),
    upiVpa: row.upi_vpa || '',
    upiPayeeName: row.upi_payee_name || row.name,
    autoPrintUpi: row.auto_print_upi !== undefined ? Boolean(row.auto_print_upi) : true,
    upiProvider: provider,
    upiMerchantId: row.upi_merchant_id || '',
    upiApiKey: maskVal(row.upi_api_key),
    hasUpiApiSecret: Boolean((row.upi_api_secret || '').trim()),
    hasUpiWebhookSecret: Boolean((row.upi_webhook_secret || '').trim()),
    upiSaltIndex: row.upi_salt_index || '1',
    upiEnv: row.upi_env || 'SANDBOX',
    upiUniquePaise: Boolean(row.upi_unique_paise),
    platformFeePerOrder: Number(row.platform_fee_per_order || 0),
    pricingConfig: parsePricingConfig(row.pricing_config_json),
  };
}

export async function loadShopBootstrap(db: D1Database, shopId: string) {
  const [
    shopRow,
    catalogRes,
    cutRes,
    livestockRes,
    custOrdersRes,
    poRes,
    ledgerRes,
    ratesRes,
    customersRes,
    suppliersRes,
    txnsRes,
    procRes,
    notifRes,
    permRes,
    logsRes,
    staffRes,
    heldRes,
    tokensRes,
    upiEconRow,
  ] = await Promise.all([
    db.prepare('SELECT * FROM shops WHERE id = ?').bind(shopId).first<ShopRow>(),
    db.prepare('SELECT * FROM catalog_items WHERE shop_id = ? ORDER BY sort_order ASC, name ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM cut_inventory WHERE shop_id = ? ORDER BY sort_order ASC, product ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM livestock WHERE shop_id = ? ORDER BY created_at DESC, id DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM customer_orders WHERE shop_id = ? ORDER BY created_at DESC, id DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM purchase_orders WHERE shop_id = ? ORDER BY created_at DESC, id DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM stock_ledger WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM market_rates WHERE shop_id = ? ORDER BY sort_order ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM customers WHERE shop_id = ? ORDER BY created_at DESC, id ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM suppliers WHERE shop_id = ? ORDER BY created_at DESC, id ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM transactions WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM processing_history WHERE shop_id = ? ORDER BY created_at DESC, id DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM notifications WHERE shop_id = ? ORDER BY created_at DESC, id ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM permissions WHERE shop_id = ? ORDER BY sort_order ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM activity_logs WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100').bind(shopId).all(),
    db.prepare('SELECT id, name, mobile, email, role, is_active, created_at FROM users WHERE shop_id = ? ORDER BY created_at ASC').bind(shopId).all(),
    db.prepare('SELECT * FROM held_bills WHERE shop_id = ? ORDER BY created_at DESC').bind(shopId).all(),
    db.prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100').bind(shopId).all(),
    db
      .prepare(
        `SELECT
          COUNT(*) as upi_orders_count,
          COALESCE(SUM(amount), 0) as total_upi_collected,
          COALESCE(SUM(mdr_fee), 0) as total_mdr_fee,
          COALESCE(SUM(estimated_savings), 0) as total_gateway_savings,
          COALESCE(SUM(platform_commission), 0) as total_platform_commission
         FROM payment_intents WHERE shop_id = ? AND status = 'PAID'`
      )
      .bind(shopId)
      .first<Record<string, unknown>>(),
  ]);

  if (!shopRow) return null;

  const catalog: Record<string, unknown[]> = {
    chicken: [],
    mutton: [],
    seafood: [],
    pork: [],
    beef: [],
    other: [],
  };

  for (const r of catalogRes.results as Array<Record<string, unknown>>) {
    const key = String(r.category_key || 'other');
    if (!catalog[key]) catalog[key] = [];
    catalog[key].push({
      id: r.id,
      name: r.name,
      retail: Number(r.retail),
      wholesale: Number(r.wholesale),
      ...(r.bulk !== null && r.bulk !== undefined ? { bulk: Number(r.bulk) } : {}),
      stockKg: Number(r.stock_kg),
      unitLabel: r.unit_label,
      ...(r.unit ? { unit: r.unit } : {}),
      low: Boolean(r.low),
      image: r.image,
    });
  }

  return {
    shop: mapShopRow(shopRow),
    chickenApiDismissed: Boolean(shopRow.chicken_api_dismissed),
    catalog,
    cutInventory: (cutRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      product: r.product,
      category: r.category,
      opening: Number(r.opening),
      purchased: Number(r.purchased),
      processed: Number(r.processed),
      sales: Number(r.sales),
      wastage: Number(r.wastage),
      adjustments: Number(r.adjustments),
      available: Number(r.available),
      reorder: Number(r.reorder),
      image: r.image,
    })),
    livestock: (livestockRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      shortId: r.short_id,
      category: r.category,
      breed: r.breed,
      weight: Number(r.weight),
      rate: Number(r.rate),
      supplier: r.supplier,
      status: r.status,
      mortalityReviewed: Boolean(r.mortality_reviewed),
      date: r.date,
      image: r.image,
    })),
    customerOrders: (custOrdersRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      customer: r.customer,
      type: r.type,
      items: r.items,
      summary: r.summary,
      total: Number(r.total),
      advance: Number(r.advance),
      balance: Number(r.balance),
      schedule: r.schedule,
      status: r.status,
      branch: r.branch || shopRow.branch,
    })),
    purchaseOrders: (poRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      supplier: r.supplier,
      product: r.product,
      units: Number(r.units),
      expectedWt: Number(r.expected_wt),
      receivedWt: Number(r.received_wt),
      rate: Number(r.rate),
      value: Number(r.value),
      delivery: r.delivery,
      status: r.status,
      terms: r.terms,
      branch: r.branch || shopRow.branch,
    })),
    ledger: (ledgerRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      datetime: r.datetime,
      ref: r.ref,
      product: r.product,
      type: r.type,
      category: r.category,
      change: r.change,
      balance: r.balance,
      user: r.user_name,
      notes: r.notes,
      branch: r.branch || shopRow.branch,
    })),
    marketRates: (ratesRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      category: r.category,
      product: r.product,
      sub: r.sub,
      marketRef: Number(r.market_ref),
      prevRef: Number(r.prev_ref),
      delta: r.delta,
      source: r.source,
      dataStatus: r.data_status,
      shopRetail: Number(r.shop_retail),
      shopWholesale: Number(r.shop_wholesale),
      syncedAt: r.synced_at,
      isChickenApi: Boolean(r.is_chicken_api),
      image: r.image,
      baseProduct: String(r.base_product || ''),
      yieldRatio: Number(r.yield_ratio || 1),
      cutOffset: Number(r.cut_offset || 0),
      sourceDate: String(r.source_date || ''),
      confidence: String(r.confidence || 'Baseline'),
      pendingPosReview: Boolean(r.pending_pos_review),
    })),
    customers: (customersRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      name: r.name,
      mobile: r.mobile,
      category: r.category,
      orders: Number(r.orders),
      totalPurchases: Number(r.total_purchases),
      pending: Number(r.pending),
      lastPurchase: r.last_purchase,
    })),
    suppliers: (suppliersRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      name: r.name,
      contact: r.contact,
      category: r.category,
      totalPurchases: Number(r.total_purchases),
      paid: Number(r.paid),
      payable: Number(r.payable),
      lastPurchase: r.last_purchase,
      status: r.status,
    })),
    transactions: (txnsRes.results as Array<Record<string, unknown>>).map((r) => ({
      txnId: r.txn_id,
      invoiceId: r.invoice_id,
      customer: r.customer,
      product: r.product,
      detail: r.detail,
      type: r.type,
      method: r.method,
      billValue: Number(r.bill_value),
      collected: Number(r.collected),
      datetime: r.datetime,
      date: r.date,
      status: r.status,
      branch: r.branch || shopRow.branch,
      discount: Number(r.discount || 0),
      notes: r.notes || '',
      items: JSON.parse(String(r.items_json || '[]')),
      animalIds: JSON.parse(String(r.animal_ids_json || '[]')),
      createdIso: r.created_iso || r.created_at || '',
    })),
    processingHistory: (procRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      date: r.date,
      category: r.category,
      units: Number(r.units),
      inputKg: Number(r.input_kg),
      outputKg: Number(r.output_kg),
      yieldPct: Number(r.yield_pct),
      operator: r.operator,
      status: r.status,
      branch: r.branch || shopRow.branch,
    })),
    notifications: (notifRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      type: r.type,
      badge: r.badge,
      tone: r.tone,
      title: r.title,
      desc: r.desc,
      actionLabel: r.action_label,
      actionPath: r.action_path,
      read: Boolean(r.read),
    })),
    permissions: (permRes.results as Array<Record<string, unknown>>).map((r) => ({
      key: r.key,
      label: r.label,
      Owner: Boolean(r.owner_allowed),
      Admin: Boolean(r.admin_allowed),
      Cashier: Boolean(r.cashier_allowed),
      'Inventory Mgr': Boolean(r.inventory_mgr_allowed),
      Processor: Boolean(r.processor_allowed),
    })),
    activityLogs: (logsRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      actor: r.actor,
      action: r.action,
      time: r.time,
    })),
    staffMembers: (staffRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      name: r.name,
      mobile: r.mobile,
      email: r.email,
      role: r.role === 'POS Cashier' ? 'Cashier' : r.role,
      isActive: Boolean(r.is_active),
    })),
    heldBills: (heldRes.results as Array<Record<string, unknown>>).map((r) => ({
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
    cutterTokens: (tokensRes.results as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      branch: r.branch,
      tokenCode: r.token_code,
      pickupSecret: r.pickup_secret,
      pickupQrPayload: `MEATFLOW:PICKUP:${r.id}:${r.token_code}:${r.pickup_secret}`,
      invoiceId: r.invoice_id,
      txnId: r.txn_id,
      paymentIntentId: r.payment_intent_id,
      customerName: r.customer_name,
      items: JSON.parse(String(r.items_json || '[]')),
      totalAmount: Number(r.total_amount || 0),
      paymentMode: r.payment_mode,
      cutterStatus: r.cutter_status,
      calledAt: r.called_at,
      handedOverAt: r.handed_over_at,
      handedOverBy: r.handed_over_by,
      createdAt: r.created_at,
    })),
    upiEconomics: {
      upiOrdersCount: Number(upiEconRow?.upi_orders_count || 0),
      totalUpiCollected: Number(upiEconRow?.total_upi_collected || 0),
      totalMdrFee: Number(upiEconRow?.total_mdr_fee || 0),
      totalGatewaySavings: Number(upiEconRow?.total_gateway_savings || 0),
      totalPlatformCommission: Number(upiEconRow?.total_platform_commission || 0),
    },
  };
}

export async function resetDemoShopData(db: D1Database, shopId = DEMO_SHOP_ID) {
  const stmts: D1PreparedStatement[] = [];

  const tables = [
    'idempotency_keys',
    'cutter_tokens',
    'payment_intents',
    'held_bills',
    'catalog_items',
    'cut_inventory',
    'livestock',
    'customer_orders',
    'purchase_orders',
    'stock_ledger',
    'market_rates',
    'customers',
    'suppliers',
    'transactions',
    'processing_history',
    'notifications',
    'permissions',
    'activity_logs',
  ];
  for (const t of tables) {
    stmts.push(db.prepare(`DELETE FROM ${t} WHERE shop_id = ?`).bind(shopId));
  }

  stmts.push(
    db
      .prepare(
        `INSERT OR REPLACE INTO shops (
          id, name, owner_name, mobile, email, address, state, district, city, pin, gstin,
          branch, branches_json, language, receipt_width, rules_json, categories_json,
          enabled_products_json, operations_json, chicken_api_dismissed, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
      )
      .bind(
        shopId,
        INITIAL_SHOP.name,
        INITIAL_SHOP.owner,
        INITIAL_SHOP.mobile,
        INITIAL_SHOP.email,
        INITIAL_SHOP.address,
        INITIAL_SHOP.state,
        INITIAL_SHOP.district,
        INITIAL_SHOP.city,
        INITIAL_SHOP.pin,
        INITIAL_SHOP.gstin,
        INITIAL_SHOP.branch,
        JSON.stringify(INITIAL_SHOP.branches),
        INITIAL_SHOP.language,
        INITIAL_SHOP.receiptWidth,
        JSON.stringify(INITIAL_SHOP.rules),
        JSON.stringify(INITIAL_SHOP.categories),
        JSON.stringify([]),
        JSON.stringify(INITIAL_SHOP.operations)
      )
  );

  for (const u of DEMO_USERS) {
    stmts.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(u.id, shopId, u.name, u.mobile, u.email, u.role, DEMO_PASSWORD_HASH, DEMO_PASSWORD_SALT)
    );
  }

  let sortIdx = 1;
  for (const [catKey, items] of Object.entries(INITIAL_CATALOG)) {
    for (const item of items) {
      stmts.push(
        db
          .prepare(
            'INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            shopId,
            item.id,
            catKey,
            item.name,
            item.retail,
            item.wholesale,
            item.bulk ?? null,
            item.stockKg,
            item.unit ?? null,
            item.unitLabel,
            item.low ? 1 : 0,
            item.image,
            sortIdx++
          )
      );
    }
  }

  for (const a of INITIAL_LIVESTOCK) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, a.id, a.shortId, a.category, a.breed, a.weight, a.rate, a.supplier, a.status, a.date, a.image)
    );
  }

  let cutOrder = 1;
  for (const c of INITIAL_CUT_INVENTORY) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          c.id,
          c.product,
          c.category,
          c.opening,
          c.purchased,
          c.processed,
          c.sales,
          c.wastage,
          c.adjustments,
          c.available,
          c.reorder,
          c.image,
          cutOrder++
        )
    );
  }

  for (const o of INITIAL_CUSTOMER_ORDERS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO customer_orders (shop_id, id, customer, type, items, summary, total, advance, balance, schedule, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, o.id, o.customer, o.type, o.items, o.summary, o.total, o.advance, o.balance, o.schedule, o.status)
    );
  }

  for (const po of INITIAL_PURCHASE_ORDERS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO purchase_orders (shop_id, id, supplier, product, units, expected_wt, received_wt, rate, value, delivery, status, terms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, po.id, po.supplier, po.product, po.units, po.expectedWt, po.receivedWt, po.rate, po.value, po.delivery, po.status, po.terms)
    );
  }

  for (const l of INITIAL_LEDGER) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, l.id, l.datetime, l.ref, l.product, l.type, l.category, l.change, l.balance, l.user, l.notes)
    );
  }

  let mrOrder = 1;
  for (const mr of INITIAL_MARKET_RATES) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO market_rates (shop_id, id, category, product, sub, market_ref, prev_ref, delta, source, data_status, shop_retail, shop_wholesale, synced_at, is_chicken_api, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          mr.id,
          mr.category,
          mr.product,
          mr.sub,
          mr.marketRef,
          mr.prevRef,
          mr.delta,
          mr.source,
          mr.dataStatus,
          mr.shopRetail,
          mr.shopWholesale,
          mr.syncedAt,
          mr.isChickenApi ? 1 : 0,
          mr.image,
          mrOrder++
        )
    );
  }

  for (const cust of INITIAL_CUSTOMERS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO customers (shop_id, id, name, mobile, category, orders, total_purchases, pending, last_purchase) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, cust.id, cust.name, cust.mobile, cust.category, cust.orders, cust.totalPurchases, cust.pending, cust.lastPurchase)
    );
  }

  for (const sup of INITIAL_SUPPLIERS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, sup.id, sup.name, sup.contact, sup.category, sup.totalPurchases, sup.paid, sup.payable, sup.lastPurchase, sup.status)
    );
  }

  for (const txn of INITIAL_TRANSACTIONS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO transactions (shop_id, txn_id, invoice_id, customer, product, detail, type, method, bill_value, collected, datetime, date, status, branch, discount, notes, items_json, created_iso) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          txn.txnId,
          txn.invoiceId,
          txn.customer,
          txn.product,
          txn.detail,
          txn.type,
          txn.method,
          txn.billValue,
          txn.collected,
          txn.datetime,
          txn.date,
          txn.status,
          txn.branch || INITIAL_SHOP.branch,
          txn.discount || 0,
          txn.notes || '',
          JSON.stringify(txn.items || []),
          new Date().toISOString()
        )
    );
  }

  for (const hb of INITIAL_HELD_BILLS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO held_bills (shop_id, id, branch, label, customer_name, price_tier, items_json, discount, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          shopId,
          hb.id,
          hb.branch,
          hb.label,
          hb.customerName,
          hb.priceTier,
          JSON.stringify(hb.items),
          hb.discount,
          hb.notes,
          hb.createdBy
        )
    );
  }

  for (const ph of INITIAL_PROCESSING_HISTORY) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO processing_history (shop_id, id, date, category, units, input_kg, output_kg, yield_pct, operator, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, ph.id, ph.date, ph.category, ph.units, ph.inputKg, ph.outputKg, ph.yieldPct, ph.operator, ph.status)
    );
  }

  for (const n of INITIAL_NOTIFICATIONS) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO notifications (shop_id, id, type, badge, tone, title, desc, action_label, action_path, read) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(shopId, n.id, n.type, n.badge, n.tone, n.title, n.desc, n.actionLabel, n.actionPath, n.read ? 1 : 0)
    );
  }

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

  for (const log of INITIAL_ACTIVITY_LOGS) {
    stmts.push(
      db
        .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
        .bind(shopId, log.id, log.actor, log.action, log.time)
    );
  }

  await db.batch(stmts);
}
