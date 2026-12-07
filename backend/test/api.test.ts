import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSqliteD1Database } from '../src/dev/d1SqliteAdapter';
import app from '../src/index';
import type { Env } from '../src/types';

describe('MeatFlow Solo Backend API + SQLite/D1', () => {
  let rawDb: ReturnType<typeof createSqliteD1Database>['rawDb'];
  let env: Env;

  beforeAll(() => {
    const adapter = createSqliteD1Database(':memory:');
    rawDb = adapter.rawDb;
    adapter.applyMigrations(path.resolve(__dirname, '../migrations'));
    adapter.applyMigrations(path.resolve(__dirname, '../seeds'));
    env = {
      DB: adapter.d1,
      JWT_SECRET: 'test-jwt-secret-meatflow-2026',
      ENVIRONMENT: 'development',
      DEMO_OTP_CODE: '4829',
      ALLOWED_ORIGINS: '*',
    };
  });

  afterAll(() => {
    rawDb?.close();
  });

  async function api(urlPath: string, init: RequestInit = {}) {
    const req = new Request(`http://localhost${urlPath}`, init);
    return app.fetch(req, env);
  }

  it('returns healthy D1 connection and OpenAPI 3.1 contract', async () => {
    const health = await api('/api/v1/health');
    expect(health.status).toBe(200);
    const healthJson = await health.json<any>();
    expect(healthJson).toMatchObject({ status: 'ok', db: 'connected' });

    const doc = await api('/api/v1/openapi.json');
    expect(doc.status).toBe(200);
    const docJson = await doc.json<any>();
    expect(docJson.openapi).toBe('3.1.0');
    expect(docJson.info.title).toContain('MeatFlow');
    expect(Object.keys(docJson.paths || {})).toContain('/api/v1/pos/sales');
    expect(Object.keys(docJson.paths || {})).toContain('/api/v1/auth/login');
  });

  it('enforces Bearer auth, password verification, OTP flow, and refresh token rotation', async () => {
    const unauth = await api('/api/v1/bootstrap');
    expect(unauth.status).toBe(401);

    const badLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '98480 22334', password: 'wrong-password' }),
    });
    expect(badLogin.status).toBe(401);

    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '98480 22334', password: 'meatflow2026', platform: 'android' }),
    });
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json<any>();
    expect(loginJson.accessToken).toBeTruthy();
    expect(loginJson.refreshToken).toBeTruthy();
    expect(loginJson.user.role).toBe('Owner');

    // Refresh token rotation
    const refreshRes = await api('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: loginJson.refreshToken }),
    });
    expect(refreshRes.status).toBe(200);
    const refreshJson = await refreshRes.json<any>();
    expect(refreshJson.refreshToken).not.toBe(loginJson.refreshToken);

    // Reusing old refresh token must fail
    const replayRefresh = await api('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: loginJson.refreshToken }),
    });
    expect(replayRefresh.status).toBe(401);

    // OTP send + verify
    const otpSend = await api('/api/v1/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '98480 55110' }),
    });
    expect(otpSend.status).toBe(200);

    const otpVerify = await api('/api/v1/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '98480 55110', otp: '4829', platform: 'tablet' }),
    });
    expect(otpVerify.status).toBe(200);
    const otpJson = await otpVerify.json<any>();
    expect(otpJson.user.role).toBe('Cashier');
  });

  it('records atomic POS sale, deducts stock, and prevents duplicate billing via Idempotency-Key', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Cashier', platform: 'web' }),
    });
    const { accessToken } = await loginRes.json<any>();

    const payload = {
      invoiceId: 'INV-2026-9999',
      customerName: 'Venkateswara Hotel',
      items: [{ name: 'Chicken Curry Cut', weight: 2.0, rate: 280 }],
      grandTotal: 560,
      amountReceived: 500,
      paymentMode: 'UPI',
    };

    const sale1 = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'Idempotency-Key': 'idem-pos-9999',
      },
      body: JSON.stringify(payload),
    });
    expect(sale1.status).toBe(201);
    const s1Json = await sale1.json<any>();
    const cutAfter1 = s1Json.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut');
    expect(cutAfter1.available).toBe(22.5);

    // Retry with same Idempotency-Key must return cached result without deducting another 2 kg
    const sale2 = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'Idempotency-Key': 'idem-pos-9999',
      },
      body: JSON.stringify(payload),
    });
    expect(sale2.status).toBe(201);
    const s2Json = await sale2.json<any>();
    expect(s2Json.txnId).toBe(s1Json.txnId);

    const bootstrapRes = await api('/api/v1/bootstrap', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const bJson = await bootstrapRes.json<any>();
    const cutAfter2 = bJson.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut');
    expect(cutAfter2.available).toBe(22.5);
  });

  it('processes livestock batches, purchase receipts, stock adjustments, and market rates', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Owner', platform: 'desktop' }),
    });
    const { accessToken } = await loginRes.json<any>();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    };

    const procRes = await api('/api/v1/processing/batches', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'proc-001' },
      body: JSON.stringify({
        batchId: 'PROC-2026-089',
        animalIds: ['CHK-2026-014', 'CHK-2026-015'],
        inputKg: 4.8,
        cutsOutput: [{ matchKey: 'chicken curry cut', kg: 3.4 }],
        yieldPct: 70.8,
      }),
    });
    expect(procRes.status).toBe(201);
    const procJson = await procRes.json<any>();
    expect(procJson.bootstrap.livestock.find((a: any) => a.id === 'CHK-2026-014').status).toBe('Processed');

    const adjRes = await api('/api/v1/inventory/adjustments', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'adj-001' },
      body: JSON.stringify({
        product: 'Chicken Boneless',
        deltaKg: -0.75,
        reason: 'Chiller trim',
      }),
    });
    expect(adjRes.status).toBe(201);
    const adjJson = await adjRes.json<any>();
    expect(adjJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Boneless').available).toBe(12.0);

    // Purchase orders + receive
    const poRes = await api('/api/v1/purchase-orders', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        supplier: 'Srinivasa Poultry Farm',
        product: 'Live Broiler Chicken',
        units: 20,
        expectedWt: 48,
        rate: 150,
        value: 7200,
        delivery: '04 Dec 2026',
        terms: 'Pay on Delivery',
      }),
    });
    expect(poRes.status).toBe(201);
    const poJson = await poRes.json<any>();
    const recRes = await api(`/api/v1/purchase-orders/${poJson.id}/receive`, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'rec-001' },
      body: JSON.stringify({ receivedUnits: 20, receivedWt: 48 }),
    });
    expect(recRes.status).toBe(200);
    expect((await recRes.json<any>()).status).toBe('Completed');

    // Customer orders, customers, suppliers, market rates, mortality audit, permissions, notifications, reset
    const custOrderRes = await api('/api/v1/customer-orders', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: 'Venkateswara Hotel',
        type: 'Delivery',
        items: 'Chicken Curry Cut (10 kg)',
        summary: 'Chicken Curry Cut (10 kg)',
        total: 2600,
        advance: 1000,
        schedule: '04 Dec, 08:00 AM',
      }),
    });
    expect(custOrderRes.status).toBe(201);

    const payCustRes = await api('/api/v1/customers/cust-1/collect-payment', {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'cust-pay-1' },
      body: JSON.stringify({ amount: 1000, method: 'UPI' }),
    });
    expect(payCustRes.status).toBe(200);

    const paySupRes = await api('/api/v1/suppliers/sup-1/pay', {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 2000 }),
    });
    expect(paySupRes.status).toBe(200);

    const ratesRes = await api('/api/v1/market-rates', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        rates: [{ id: 'mr-3', product: 'Chicken Curry Cut', marketRef: 278, shopRetail: 290, shopWholesale: 265 }],
      }),
    });
    expect(ratesRes.status).toBe(200);
    const ratesJson = await ratesRes.json<any>();
    expect(ratesJson.bootstrap.catalog.chicken.find((i: any) => i.name === 'Chicken Curry Cut').retail).toBe(290);

    const auditRes = await api('/api/v1/livestock/CHK-2026-019/mortality-audit', {
      method: 'POST',
      headers,
    });
    expect(auditRes.status).toBe(200);
    expect((await auditRes.json<any>()).bootstrap.livestock.find((a: any) => a.id === 'CHK-2026-019').status).toBe('Audit Closed');

    const permRes = await api('/api/v1/permissions/refunds', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ role: 'Cashier' }),
    });
    expect(permRes.status).toBe(200);
    expect((await permRes.json<any>()).bootstrap.permissions.find((p: any) => p.key === 'refunds').Cashier).toBe(true);

    const readAllRes = await api('/api/v1/notifications/read-all', { method: 'POST', headers });
    expect(readAllRes.status).toBe(200);
    expect((await readAllRes.json<any>()).bootstrap.notifications.every((n: any) => n.read)).toBe(true);

    const resetRes = await api('/api/v1/shop/reset-demo', { method: 'POST', headers });
    expect(resetRes.status).toBe(200);
    expect((await resetRes.json<any>()).cutInventory.find((c: any) => c.product === 'Chicken Boneless').available).toBe(12.75);
  });

  it('enforces RBAC 403 permissions, supports held bills, refunds stock, logs mortality, and computes live analytics', async () => {
    const ownerLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Owner', platform: 'web' }),
    });
    const { accessToken: ownerToken } = await ownerLogin.json<any>();
    const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };

    const cashierLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Cashier', platform: 'tablet' }),
    });
    const { accessToken: cashierToken } = await cashierLogin.json<any>();
    const cashierHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${cashierToken}` };

    // Cashier cannot view reports, edit prices, invite staff, or issue refunds by default
    expect((await api('/api/v1/analytics', { headers: cashierHeaders })).status).toBe(403);
    expect(
      (
        await api('/api/v1/market-rates', {
          method: 'PUT',
          headers: cashierHeaders,
          body: JSON.stringify({ rates: [] }),
        })
      ).status
    ).toBe(403);
    expect(
      (
        await api('/api/v1/transactions/TXN-9040/refund', {
          method: 'POST',
          headers: cashierHeaders,
        })
      ).status
    ).toBe(403);

    // Held bills CRUD (Cashier has pos permission)
    const holdRes = await api('/api/v1/pos/held-bills', {
      method: 'POST',
      headers: cashierHeaders,
      body: JSON.stringify({
        label: 'Counter Hold Test',
        customerName: 'Srinivas Rao',
        items: [{ name: 'Chicken Curry Cut', weight: 1.0, rate: 280 }],
      }),
    });
    expect(holdRes.status).toBe(201);
    const holdJson = await holdRes.json<any>();

    // Checkout using held bill
    const saleRes = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: { ...cashierHeaders, 'Idempotency-Key': 'rbac-sale-1' },
      body: JSON.stringify({
        invoiceId: 'INV-2026-RBAC',
        customerName: 'Venkateswara Hotel',
        items: [{ name: 'Chicken Curry Cut', weight: 3.0, rate: 260 }],
        grandTotal: 780,
        amountReceived: 280,
        paymentMode: 'Credit',
        heldBillId: holdJson.id,
      }),
    });
    expect(saleRes.status).toBe(201);
    const saleJson = await saleRes.json<any>();
    expect(saleJson.bootstrap.heldBills.some((h: any) => h.id === holdJson.id)).toBe(false);
    expect(saleJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(21.5);

    // Owner toggles refunds permission ON for Cashier, then Cashier refunds the bill and stock restores
    await api('/api/v1/permissions/refunds', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ role: 'Cashier' }),
    });
    const refundRes = await api(`/api/v1/transactions/${saleJson.txnId}/refund`, {
      method: 'POST',
      headers: cashierHeaders,
    });
    expect(refundRes.status).toBe(200);
    const refundJson = await refundRes.json<any>();
    expect(refundJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(24.5);

    // Owner checks live analytics, branch switch, catalog CRUD, order status, mortality log, and staff deactivation
    const analyticsRes = await api('/api/v1/analytics?range=all', { headers: ownerHeaders });
    expect(analyticsRes.status).toBe(200);
    const analyticsJson = await analyticsRes.json<any>();
    expect(analyticsJson.summary.revenue).toBeGreaterThan(0);
    expect(analyticsJson.topProducts.length).toBeGreaterThan(0);

    const branchRes = await api('/api/v1/shop/branch', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ branch: 'Patamata Wholesale Yard' }),
    });
    expect(branchRes.status).toBe(200);
    expect((await branchRes.json<any>()).shop.branch).toBe('Patamata Wholesale Yard');

    const skuRes = await api('/api/v1/catalog', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        name: 'Chicken Keema',
        categoryKey: 'chicken',
        retail: 360,
        wholesale: 335,
        stockKg: 12,
        reorder: 4,
      }),
    });
    expect(skuRes.status).toBe(201);
    const skuJson = await skuRes.json<any>();
    expect(skuJson.bootstrap.catalog.chicken.some((i: any) => i.name === 'Chicken Keema')).toBe(true);

    const ordStatusRes = await api('/api/v1/customer-orders/ORD-2026-212/status', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ status: 'Ready' }),
    });
    expect(ordStatusRes.status).toBe(200);
    expect((await ordStatusRes.json<any>()).bootstrap.customerOrders.find((o: any) => o.id === 'ORD-2026-212').status).toBe('Ready');

    const deadRes = await api('/api/v1/livestock/CHK-2026-016/mark-dead', {
      method: 'POST',
      headers: ownerHeaders,
    });
    expect(deadRes.status).toBe(200);
    const deadJson = await deadRes.json<any>();
    expect(deadJson.bootstrap.livestock.find((a: any) => a.id === 'CHK-2026-016').status).toBe('Dead');
    expect(deadJson.bootstrap.notifications.some((n: any) => n.title.includes('CHK-2026-016'))).toBe(true);

    // Deactivate Cashier -> future login fails
    await api('/api/v1/staff/usr-demo-cashier', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ isActive: false }),
    });
    const disabledLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '98480 55110', password: 'meatflow2026' }),
    });
    expect(disabledLogin.status).toBe(401);

    // Reset demo back to clean state
    await api('/api/v1/shop/reset-demo', { method: 'POST', headers: ownerHeaders });
  });

  it('creates isolated multi-shop accounts via onboarding and supports staff invite login', async () => {
    const onbRes = await api('/api/v1/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopData: {
          name: 'Godavari Fresh Meats',
          owner: 'Prasad Rao',
          mobile: '99112 33445',
          city: 'Rajahmundry',
          state: 'Andhra Pradesh',
        },
        password: 'secret-shop-pass',
        selectedTypes: ['Chicken', 'Mutton'],
        selectedProducts: ['Curry cut', 'Boneless'],
        customProducts: [{ name: 'Natu Kodi Special', retail: 520, wholesale: 490 }],
        prices: [],
        operations: ['Retail billing', 'Cash', 'UPI'],
        platform: 'desktop',
      }),
    });
    expect(onbRes.status).toBe(201);
    const onbJson = await onbRes.json<any>();
    expect(onbJson.shop.name).toBe('Godavari Fresh Meats');
    expect(onbJson.bootstrap.transactions).toHaveLength(0);
    expect(onbJson.bootstrap.catalog.other.some((x: any) => x.name === 'Natu Kodi Special')).toBe(true);
    expect(onbJson.bootstrap.catalog.other.find((x: any) => x.name === 'Natu Kodi Special').stockKg).toBe(0);

    // New onboarded shop starts with ₹0 live analytics (no fake demo baselines)
    const newShopAnalytics = await api('/api/v1/analytics?range=all', {
      headers: { Authorization: `Bearer ${onbJson.accessToken}` },
    });
    expect(newShopAnalytics.status).toBe(200);
    expect((await newShopAnalytics.json<any>()).summary.revenue).toBe(0);

    // Invite staff member in Shop B
    const inviteRes = await api('/api/v1/staff/invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${onbJson.accessToken}`,
      },
      body: JSON.stringify({
        name: 'Anil',
        mobile: '99112 99999',
        role: 'Cashier',
        password: 'anil-pass-2026',
      }),
    });
    expect(inviteRes.status).toBe(201);

    // Invited staff logs in and lands in Shop B, isolated from demo shop
    const staffLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '99112 99999', password: 'anil-pass-2026', platform: 'android' }),
    });
    expect(staffLogin.status).toBe(200);
    const staffJson = await staffLogin.json<any>();
    expect(staffJson.shop.id).toBe(onbJson.shop.id);
    expect(staffJson.user.role).toBe('Cashier');
  });

  it('executes 3-stage UPI QR payment, auto-settlement, cutter queue, and QR exchange workflow', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Owner', platform: 'desktop' }),
    });
    const loginJson = await loginRes.json<any>();
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginJson.accessToken}`,
    };

    // Configure Shop Merchant VPA
    const shopPatch = await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        upiVpa: 'munishachicken@okaxis',
        upiPayeeName: 'Munisha Chicken Center',
        autoPrintUpi: true,
      }),
    });
    expect(shopPatch.status).toBe(200);
    const shopPatchJson = await shopPatch.json<any>();
    expect(shopPatchJson.shop.upiVpa).toBe('munishachicken@okaxis');

    const beforeStock = shopPatchJson.shop ? (await (await api('/api/v1/bootstrap', { headers: ownerHeaders })).json<any>()) : null;
    const beforeCurryKg = beforeStock.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available;
    const beforeTxnCount = beforeStock.transactions.length;

    // Stage 1: Create QR-Only Payment Intent (NO stock deducted yet!)
    const createQr = await api('/api/v1/payments/upi-qr', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        customerName: 'Ramesh Babu',
        items: [{ name: 'Chicken Curry Cut', weight: 1.0, rate: 280 }],
        grandTotal: 280,
      }),
    });
    expect(createQr.status).toBe(201);
    const qrJson = await createQr.json<any>();
    expect(qrJson.intent.status).toBe('PENDING');
    expect(qrJson.upiUri).toContain('upi://pay?');
    expect(qrJson.upiUri).toContain('munishachicken%40okaxis');
    expect(qrJson.usingFallbackVpa).toBe(false);

    // Poll while PENDING -> listed in pending queue, no transaction created and no stock deducted yet
    const listPending = await api('/api/v1/payments/upi-qr', { headers: ownerHeaders });
    expect(listPending.status).toBe(200);
    expect((await listPending.json<any>()).pending.some((p: any) => p.id === qrJson.intent.id)).toBe(true);

    const pollPending = await api(`/api/v1/payments/upi-qr/${qrJson.intent.id}/status`, { headers: ownerHeaders });
    expect(pollPending.status).toBe(200);
    expect((await pollPending.json<any>()).status).toBe('PENDING');

    const midBootstrap = await (await api('/api/v1/bootstrap', { headers: ownerHeaders })).json<any>();
    expect(midBootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(beforeCurryKg);
    expect(midBootstrap.transactions.length).toBe(beforeTxnCount);

    // Stage 2: Credit arrives -> simulate-paid atomically deducts stock, records txn, creates Cutter Token
    const simRes = await api(`/api/v1/payments/upi-qr/${qrJson.intent.id}/simulate-paid`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    expect(simRes.status).toBe(200);
    const simJson = await simRes.json<any>();
    expect(simJson.status).toBe('PAID');
    expect(simJson.alreadyPaid).toBe(false);
    expect(simJson.token.tokenCode).toMatch(/^TOK-\d{3}$/);
    expect(simJson.token.pickupQrPayload).toContain('MEATFLOW:PICKUP:');
    expect(simJson.bootstrap.transactions.length).toBe(beforeTxnCount + 1);
    expect(simJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(
      beforeCurryKg - 1.0
    );

    // Duplicate payment confirmation / poll stays idempotent (no double stock deduction)
    const simAgain = await api(`/api/v1/payments/upi-qr/${qrJson.intent.id}/simulate-paid`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    expect(simAgain.status).toBe(200);
    const simAgainJson = await simAgain.json<any>();
    expect(simAgainJson.alreadyPaid).toBe(true);
    expect(simAgainJson.bootstrap.transactions.length).toBe(beforeTxnCount + 1);

    // Poll after PAID returns token + PAID status for auto-printing Paid Order Bill
    const pollPaid = await api(`/api/v1/payments/upi-qr/${qrJson.intent.id}/status`, { headers: ownerHeaders });
    expect(pollPaid.status).toBe(200);
    const pollPaidJson = await pollPaid.json<any>();
    expect(pollPaidJson.status).toBe('PAID');
    expect(pollPaidJson.token.tokenCode).toBe(simJson.token.tokenCode);

    // Stage 3: Cutter advances QUEUED -> CUTTING -> READY and exchanges customer's QR bill
    const cuttingRes = await api(`/api/v1/cutter/tokens/${simJson.token.id}/status`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ status: 'CUTTING' }),
    });
    expect(cuttingRes.status).toBe(200);

    const readyRes = await api(`/api/v1/cutter/tokens/${simJson.token.id}/status`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ status: 'READY' }),
    });
    expect(readyRes.status).toBe(200);

    // Exchange using customer's printed Pickup QR payload
    const exchangeRes = await api('/api/v1/cutter/tokens/verify-exchange', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ qrPayload: simJson.token.pickupQrPayload }),
    });
    expect(exchangeRes.status).toBe(200);
    const exchangeJson = await exchangeRes.json<any>();
    expect(exchangeJson.ok).toBe(true);
    expect(exchangeJson.token.cutterStatus).toBe('HANDED_OVER');

    // Double scan must fail with 409 ALREADY_HANDED_OVER
    const doubleScan = await api('/api/v1/cutter/tokens/verify-exchange', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ qrPayload: simJson.token.pickupQrPayload }),
    });
    expect(doubleScan.status).toBe(409);

    // Webhook flow test (creates second intent and settles via /payments/upi-qr/webhook)
    const createQr2 = await api('/api/v1/payments/upi-qr', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        customerName: 'Webhook Customer',
        items: [{ name: 'Chicken Boneless Breast', weight: 0.5, rate: 360 }],
        grandTotal: 180,
      }),
    });
    const qr2Json = await createQr2.json<any>();
    // Fail-closed check: unsigned webhook is rejected when no secret is configured
    const unauthWebhookRes = await api('/api/v1/payments/upi-qr/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intentId: qr2Json.intent.id, utrRef: 'UTR9988776655', status: 'PAID' }),
    });
    expect(unauthWebhookRes.status).toBe(401);

    // Configure shop webhook secret and verify signed webhook succeeds
    await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ upiWebhookSecret: 'test-whsec-123' }),
    });
    const webhookRes = await api('/api/v1/payments/upi-qr/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-UPI-Webhook-Secret': 'test-whsec-123' },
      body: JSON.stringify({ intentId: qr2Json.intent.id, utrRef: 'UTR9988776655', status: 'PAID' }),
    });
    expect(webhookRes.status).toBe(200);
    const webhookJson = await webhookRes.json<any>();
    expect(webhookJson.ok).toBe(true);
    expect(webhookJson.tokenCode).toBe('TOK-002');
    await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ clearUpiSecrets: true }),
    });

    // Clean demo state
    await api('/api/v1/shop/reset-demo', { method: 'POST', headers: ownerHeaders });
  });

  it('supports multi-provider Merchant Dynamic UPI API config, secret masking, unique-paise webhooks, and savings ledger', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole: 'Owner', platform: 'desktop' }),
    });
    const loginJson = await loginRes.json<any>();
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginJson.accessToken}`,
    };

    // 1. Configure PhonePe Dynamic UPI in Sandbox + test secret masking & preservation
    const savePhonePe = await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        upiProvider: 'PHONEPE_DYNAMIC',
        upiMerchantId: 'TEST_MEATFLOW_MID',
        upiApiKey: 'rzp_live_secret_9876',
        upiApiSecret: 'test_super_salt_1234',
        upiSaltIndex: '1',
        upiWebhookSecret: 'whsec_meatflow_secret_555',
        upiEnv: 'SANDBOX',
        upiVpa: 'munishachicken@ybl',
        platformFeePerOrder: 0.5,
      }),
    });
    expect(savePhonePe.status).toBe(200);
    const ppShop = (await savePhonePe.json<any>()).shop;
    expect(ppShop.upiProvider).toBe('PHONEPE_DYNAMIC');
    expect(ppShop.upiApiKey).toContain('9876');
    expect(ppShop.upiApiKey).not.toBe('rzp_live_secret_9876');
    expect(ppShop.hasUpiApiSecret).toBe(true);
    expect(ppShop.hasUpiWebhookSecret).toBe(true);
    expect(ppShop.upiApiSecret).toBeUndefined();
    expect(ppShop.platformFeePerOrder).toBe(0.5);

    // Partial update preserving masked key & secret
    const partialPatch = await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ upiApiKey: ppShop.upiApiKey, upiProvider: 'BANK_DYNAMIC_WEBHOOK', upiUniquePaise: true }),
    });
    expect(partialPatch.status).toBe(200);
    const updatedShop = (await partialPatch.json<any>()).shop;
    expect(updatedShop.upiProvider).toBe('BANK_DYNAMIC_WEBHOOK');
    expect(updatedShop.hasUpiWebhookSecret).toBe(true);
    expect(updatedShop.upiUniquePaise).toBe(true);

    // 2. Test Dynamic UPI API Diagnostic Endpoint
    const testConn = await api('/api/v1/payments/upi-qr/test-connection', {
      method: 'POST',
      headers: ownerHeaders,
    });
    expect(testConn.status).toBe(200);
    const testConnJson = await testConn.json<any>();
    expect(testConnJson.ok).toBe(true);
    expect(testConnJson.provider).toBe('BANK_DYNAMIC_WEBHOOK');
    expect(testConnJson.webhookPath).toBe('/api/v1/payments/upi-qr/webhook/bank');

    // 3. Unique-Paise Allocation for two simultaneous ₹280 orders
    const qrA = await (
      await api('/api/v1/payments/upi-qr', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          customerName: 'Customer A',
          items: [{ name: 'Chicken Curry Cut', weight: 1.0, rate: 280 }],
          grandTotal: 280,
        }),
      })
    ).json<any>();
    const qrB = await (
      await api('/api/v1/payments/upi-qr', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          customerName: 'Customer B',
          items: [{ name: 'Chicken Curry Cut', weight: 1.0, rate: 280 }],
          grandTotal: 280,
        }),
      })
    ).json<any>();

    expect(qrA.intent.payableAmount).toBe(280.01);
    expect(qrB.intent.payableAmount).toBe(280.02);
    expect(qrB.upiUri).toContain('am=280.02');

    // 4. Webhook rejects missing/wrong secret with 401
    const badWh = await api('/api/v1/payments/upi-qr/webhook/bank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-UPI-Webhook-Secret': 'wrong-secret' },
      body: JSON.stringify({ shopId: updatedShop.id, payableAmount: 280.02, status: 'PAID' }),
    });
    expect(badWh.status).toBe(401);

    // 5. Valid signed bank webhook settles exact 280.02 order (Customer B) without needing intentId!
    const goodWh = await api('/api/v1/payments/upi-qr/webhook/bank', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-UPI-Webhook-Secret': 'whsec_meatflow_secret_555',
      },
      body: JSON.stringify({
        shopId: updatedShop.id,
        payableAmount: 280.02,
        utrRef: 'HDFC99112233',
        status: 'PAID',
      }),
    });
    expect(goodWh.status).toBe(200);
    const goodWhJson = await goodWh.json<any>();
    expect(goodWhJson.ok).toBe(true);
    expect(goodWhJson.estimatedSavings).toBeGreaterThan(6);

    // Customer A (280.01) stays PENDING, Customer B (280.02) is PAID
    const stA = await (await api(`/api/v1/payments/upi-qr/${qrA.intent.id}/status`, { headers: ownerHeaders })).json<any>();
    const stB = await (await api(`/api/v1/payments/upi-qr/${qrB.intent.id}/status`, { headers: ownerHeaders })).json<any>();
    expect(stA.status).toBe('PENDING');
    expect(stB.status).toBe('PAID');

    // 6. UPI Ledger & Analytics expose MDR savings & platform commission
    const ledgerJson = await (await api('/api/v1/payments/upi-ledger', { headers: ownerHeaders })).json<any>();
    expect(ledgerJson.upiEconomics.upiOrdersCount).toBe(1);
    expect(ledgerJson.upiEconomics.totalMdrFee).toBe(0);
    expect(ledgerJson.upiEconomics.totalGatewaySavings).toBeGreaterThan(6);
    expect(ledgerJson.upiEconomics.totalPlatformCommission).toBe(0.5);

    const analyticsJson = await (await api('/api/v1/analytics?range=all', { headers: ownerHeaders })).json<any>();
    expect(analyticsJson.upiEconomics.totalPlatformCommission).toBe(0.5);

    // Restore clean defaults + clear UPI secrets
    await api('/api/v1/shop', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        upiProvider: 'DIRECT_VPA',
        upiUniquePaise: false,
        platformFeePerOrder: 0,
        clearUpiSecrets: true,
      }),
    });
    await api('/api/v1/shop/reset-demo', { method: 'POST', headers: ownerHeaders });
  });

  it('handles onboarded shop analytics, live PO-to-livestock, isolated processing, and livestock refunds', async () => {
    const obRes = await api('/api/v1/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopData: {
          name: 'Munisha Test Shop',
          owner: 'Shaik Hassian',
          mobile: '99887 11223',
          city: 'Vijayawada',
          state: 'Andhra Pradesh',
        },
        password: 'password123',
        selectedTypes: ['Chicken', 'Mutton', 'Retail meat'],
        selectedProducts: ['Chicken Curry Cut', 'Mutton Curry Cut', 'Farm Eggs (Tray of 30)'],
        prices: [
          { key: 'chicken', name: 'Chicken Curry Cut', retail: 240, wholesale: 220 },
          { key: 'mutton', name: 'Mutton Curry Cut', retail: 760, wholesale: 720 },
          { key: 'chicken', name: 'Farm Eggs (Tray of 30)', retail: 180, wholesale: 165 },
        ],
      }),
    });
    expect(obRes.status).toBe(201);
    const obJson = await obRes.json<any>();
    const shopHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${obJson.accessToken}`,
    };

    // Chicken rate is marked isChickenApi = true
    const chickenMr = obJson.bootstrap.marketRates.find((r: any) => r.product === 'Chicken Curry Cut');
    expect(chickenMr.isChickenApi).toBe(true);

    // Zero-stock POS sale + honest no_cost_data profit margin (never 100% profit)
    const saleRes = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: shopHeaders,
      body: JSON.stringify({
        invoiceId: 'INV-2026-0001',
        customerName: 'Walk-in Customer',
        items: [{ name: 'Chicken Curry Cut', weight: 2.0, rate: 240 }],
        grandTotal: 480,
        amountReceived: 480,
        paymentMode: 'UPI',
      }),
    });
    expect(saleRes.status).toBe(201);

    const an1 = await (await api('/api/v1/analytics?range=all', { headers: shopHeaders })).json<any>();
    expect(an1.summary.revenue).toBe(480);
    expect(an1.summary.profitBasis).toBe('no_cost_data');
    expect(an1.summary.estimatedProfit).toBeLessThan(480);
    expect(an1.summary.profitMarginPct).toBeCloseTo(19.4, 0);

    // Live PO receipt auto-creates livestock units
    const poRes = await (
      await api('/api/v1/purchase-orders', {
        method: 'POST',
        headers: shopHeaders,
        body: JSON.stringify({
          supplier: 'AP Poultry',
          product: 'Live Broiler Chicken',
          units: 4,
          expectedWt: 10.0,
          rate: 150,
          value: 1500,
          delivery: 'Today',
        }),
      })
    ).json<any>();
    expect(poRes.id).toBe('PO-2026-001');

    const recRes = await api(`/api/v1/purchase-orders/${poRes.id}/receive`, {
      method: 'POST',
      headers: shopHeaders,
      body: JSON.stringify({ receivedUnits: 4, receivedWt: 10.0, damagedUnits: 0 }),
    });
    expect(recRes.status).toBe(200);
    const recJson = await recRes.json<any>();
    expect(recJson.bootstrap.livestock.length).toBe(4);
    expect(recJson.bootstrap.livestock[0].shortId).toContain('CHK-2026-');

    // Processing 2 live birds increments Chicken Curry Cut ONLY (not Mutton Curry Cut)
    const twoIds = recJson.bootstrap.livestock.slice(0, 2).map((a: any) => a.id);
    const procRes = await api('/api/v1/processing/batches', {
      method: 'POST',
      headers: shopHeaders,
      body: JSON.stringify({
        batchId: 'PROC-2026-001',
        animalIds: twoIds,
        inputKg: 5.0,
        cutsOutput: [{ matchKey: 'chicken curry cut', kg: 3.6 }],
        yieldPct: 72.0,
      }),
    });
    expect(procRes.status).toBe(201);
    const procJson = await procRes.json<any>();
    expect(procJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(3.6);
    expect(procJson.bootstrap.cutInventory.find((c: any) => c.product === 'Mutton Curry Cut').available).toBe(0);

    // Live animal sale + refund restores animal back to Available
    const sellAnimalId = recJson.bootstrap.livestock[2].id;
    const liveSale = await (
      await api('/api/v1/pos/sales', {
        method: 'POST',
        headers: shopHeaders,
        body: JSON.stringify({
          invoiceId: 'INV-2026-0002',
          customerName: 'Walk-in Customer',
          items: [{ name: 'Live Chicken', weight: 2.5, rate: 200, units: 1, isLivestock: true }],
          grandTotal: 500,
          amountReceived: 500,
          paymentMode: 'Cash',
          animalIds: [sellAnimalId],
        }),
      })
    ).json<any>();
    expect(liveSale.bootstrap.livestock.find((a: any) => a.id === sellAnimalId).status).toBe('Sold');

    const refundLive = await (
      await api(`/api/v1/transactions/${liveSale.txnId}/refund`, {
        method: 'POST',
        headers: shopHeaders,
      })
    ).json<any>();
    expect(refundLive.bootstrap.livestock.find((a: any) => a.id === sellAnimalId).status).toBe('Available');
  });

  it('captures public marketing demo leads and manages SaaS CRM overview & subscriptions', async () => {
    const demoRes = await api('/api/v1/public/demo-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopName: 'Amaravati Fresh Cuts',
        ownerName: 'Kiran Reddy',
        mobile: '98480 99887',
        email: 'kiran@amaravaticuts.in',
        city: 'Guntur',
        district: 'Guntur',
        source: 'Landing Page',
        planInterest: 'Growth ERP',
        notes: 'Interested in thermal printing and UPI QR',
      }),
    });
    expect(demoRes.status).toBe(201);
    const demoJson = await demoRes.json<any>();
    expect(demoJson.ok).toBe(true);
    expect(demoJson.lead.shop_name).toBe('Amaravati Fresh Cuts');
    expect(demoJson.lead.status).toBe('New');

    const overviewRes = await api('/api/v1/crm/overview');
    expect(overviewRes.status).toBe(200);
    const overview = await overviewRes.json<any>();
    expect(overview.leads.some((l: any) => l.id === demoJson.lead.id)).toBe(true);
    expect(overview.subscriptions.length).toBeGreaterThanOrEqual(5);

    const patchRes = await api(`/api/v1/crm/leads/${demoJson.lead.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Demo Scheduled', notes: 'Booked for 4 PM' }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json<any>();
    expect(patchJson.lead.status).toBe('Demo Scheduled');
  });

  it('syncs daily district market rates without overwriting POS selling prices until approved', async () => {
    const login = await (
      await api('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '98480 22334', password: 'meatflow2026' }),
      })
    ).json<any>();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${login.accessToken}`,
    };

    const before = await (await api('/api/v1/bootstrap', { headers: authHeaders })).json<any>();
    const targetRate = before.marketRates.find((r: any) => r.product === 'Chicken Curry Cut');
    expect(targetRate).toBeTruthy();

    const syncRes = await api('/api/v1/market-rates/sync', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ district: 'Bhimavaram' }),
    });
    expect(syncRes.status).toBe(200);
    const syncJson = await syncRes.json<any>();
    expect(syncJson.ok).toBe(true);
    expect(syncJson.source).toBe('Bhimavaram');
    expect(syncJson.updatedCount).toBeGreaterThan(0);

    const syncedRow = syncJson.bootstrap.marketRates.find((r: any) => r.id === targetRate.id);
    expect(syncedRow.source).toBe('Bhimavaram');
    expect(syncedRow.shopRetail).toBe(targetRate.shopRetail);
    expect(syncedRow.shopWholesale).toBe(targetRate.shopWholesale);

    // Explicit approval updates both market_rates and catalog_items
    const putRes = await api('/api/v1/market-rates', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        rates: [
          {
            id: targetRate.id,
            product: targetRate.product,
            marketRef: syncedRow.marketRef + 10,
            shopRetail: targetRate.shopRetail + 15,
            shopWholesale: targetRate.shopWholesale + 10,
          },
        ],
      }),
    });
    expect(putRes.status).toBe(200);
    const putJson = await putRes.json<any>();
    const updatedCut = putJson.bootstrap.catalog.chicken.find((c: any) => c.name === targetRate.product);
    expect(updatedCut.retail).toBe(targetRate.shopRetail + 15);
    expect(updatedCut.wholesale).toBe(targetRate.shopWholesale + 10);
  });
});
