import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSqliteD1Database } from '../src/dev/d1SqliteAdapter';
import app from '../src/index';
import type { Env } from '../src/types';

describe('MeatFlow Complete End-to-End Lifecycle (All Flows)', () => {
  let rawDb: ReturnType<typeof createSqliteD1Database>['rawDb'];
  let env: Env;

  beforeAll(() => {
    const adapter = createSqliteD1Database(':memory:');
    rawDb = adapter.rawDb;
    adapter.applyMigrations(path.resolve(__dirname, '../migrations'));
    adapter.applyMigrations(path.resolve(__dirname, '../seeds'));
    env = {
      DB: adapter.d1,
      JWT_SECRET: 'test-e2e-meatflow-secret-2026',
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

  function authHeaders(token: string, extra: Record<string, string> = {}) {
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  it('executes full shop onboarding through POS, QR Payments, Livestock, POs, Parties, Staff & Analytics', async () => {
    // 1. Onboarding
    const onboardRes = await api('/api/v1/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopData: {
          name: 'Vijayawada Fresh Meats',
          owner: 'Ramesh Babu',
          mobile: '9876500111',
          email: 'ramesh@vjfresh.in',
          address: 'MG Road, Benz Circle',
          state: 'Andhra Pradesh',
          district: 'NTR',
          city: 'Vijayawada',
          pin: '520010',
          gstin: '37AABCV1234D1Z5',
        },
        password: 'shop-pass-2026',
        selectedTypes: ['Chicken', 'Mutton'],
        selectedProducts: ['Chicken Curry Cut', 'Chicken Boneless', 'Mutton Curry Cut'],
        customProducts: [
          {
            name: 'Marinated Wings',
            categoryKey: 'chicken',
            retail: 310,
            wholesale: 270,
          },
        ],
        prices: [
          { key: 'chicken', name: 'Chicken Curry Cut', retail: 280, wholesale: 245, bulk: 230 },
          { key: 'chicken', name: 'Chicken Boneless', retail: 380, wholesale: 340, bulk: 325 },
          { key: 'mutton', name: 'Mutton Curry Cut', retail: 780, wholesale: 720, bulk: 700 },
        ],
        operations: ['Retail billing', 'Wholesale', 'Cash', 'UPI'],
        platform: 'web',
      }),
    });
    expect(onboardRes.status).toBe(201);
    const onboardJson = await onboardRes.json<any>();
    let token: string = onboardJson.accessToken;
    const shopId: string = onboardJson.shop.id;
    expect(onboardJson.shop.name).toBe('Vijayawada Fresh Meats');
    expect(onboardJson.bootstrap.catalog.chicken.length).toBeGreaterThanOrEqual(3);
    // Zero-stock onboarded catalog items must have low: true (migration 0006 & onboarding.ts sync)
    for (const item of onboardJson.bootstrap.catalog.chicken) {
      expect(item.stockKg).toBe(0);
      expect(item.low).toBe(true);
    }
    const chickenMarket = onboardJson.bootstrap.marketRates.find((m: any) => m.category === 'Chicken');
    expect(chickenMarket?.isChickenApi).toBe(true);

    // 2. Password login + /me + OTP login
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '9876500111', password: 'shop-pass-2026', platform: 'web' }),
    });
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json<any>();
    token = loginJson.accessToken;

    const meRes = await api('/api/v1/auth/me', { headers: { Authorization: `Bearer ${token}` } });
    expect(meRes.status).toBe(200);
    expect((await meRes.json<any>()).user.name).toBe('Ramesh Babu');

    const otpSend = await api('/api/v1/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500111' }),
    });
    expect(otpSend.status).toBe(200);
    const otpVerify = await api('/api/v1/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500111', otp: '4829', platform: 'web' }),
    });
    expect(otpVerify.status).toBe(200);
    token = (await otpVerify.json<any>()).accessToken;

    // 3. Shop settings (owner, mobile, city, state, UPI config)
    const patchShopRes = await api('/api/v1/shop', {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({
        owner: 'Ramesh Babu K',
        mobile: '9876500111',
        city: 'Vijayawada',
        state: 'Andhra Pradesh',
        upiVpa: 'vjfresh@okaxis',
        upiPayeeName: 'Vijayawada Fresh Meats',
        upiProvider: 'DIRECT_VPA',
        autoPrintUpi: false,
      }),
    });
    expect(patchShopRes.status).toBe(200);
    const patchShopJson = await patchShopRes.json<any>();
    expect(patchShopJson.shop.owner).toBe('Ramesh Babu K');
    expect(patchShopJson.shop.upiVpa).toBe('vjfresh@okaxis');

    // 4. Suppliers & Customers CRUD
    const supRes = await api('/api/v1/suppliers', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ name: 'Srinivasa Poultry Farm', contact: '9900112233', category: 'Live Broiler' }),
    });
    expect(supRes.status).toBe(201);
    const supplierId = (await supRes.json<any>()).id;

    const custRes = await api('/api/v1/customers', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ name: 'Hotel Amaravati', mobile: '9911223344', category: 'Wholesale' }),
    });
    expect(custRes.status).toBe(201);
    const customerId = (await custRes.json<any>()).id;

    // 5. Purchase Orders -> Create & Receive (creates Live Livestock units + payable)
    const poRes = await api('/api/v1/purchase-orders', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        supplier: 'Srinivasa Poultry Farm',
        product: 'Live Broiler Chicken',
        units: 4,
        expectedWt: 8.0,
        rate: 180,
        value: 1440,
        delivery: '04 Dec 2026',
        terms: 'Credit (7 Days)',
      }),
    });
    expect(poRes.status).toBe(201);
    const poId = (await poRes.json<any>()).id;

    // Partial receive 2 units / 4.0 kg, then remaining 2 units / 4.0 kg
    const rec1 = await api(`/api/v1/purchase-orders/${poId}/receive`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ receivedUnits: 2, receivedWt: 4.0 }),
    });
    expect(rec1.status).toBe(200);
    expect((await rec1.json<any>()).status).toBe('Partial');

    const rec2 = await api(`/api/v1/purchase-orders/${poId}/receive`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ receivedUnits: 2, receivedWt: 4.0 }),
    });
    expect(rec2.status).toBe(200);
    const rec2Json = await rec2.json<any>();
    expect(rec2Json.status).toBe('Completed');
    const availableChickens = rec2Json.bootstrap.livestock.filter(
      (l: any) => l.category === 'Chicken' && l.status === 'Available'
    );
    expect(availableChickens.length).toBe(4);
    expect(rec2Json.bootstrap.suppliers[0].payable).toBe(1440);

    // Pay supplier partially
    const supPayRes = await api(`/api/v1/suppliers/${supplierId}/pay`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ amount: 500 }),
    });
    expect(supPayRes.status).toBe(200);
    expect((await supPayRes.json<any>()).bootstrap.suppliers[0].payable).toBe(940);

    // 6. Livestock Add, Mark Dead & Mortality Audit
    const addLsRes = await api('/api/v1/livestock', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        id: 'GOAT-2026-001',
        shortId: 'G-01',
        category: 'Goat',
        breed: 'Osmanabadi Goat',
        weight: 22.5,
        rate: 420,
        supplier: 'Local Mandi',
      }),
    });
    expect(addLsRes.status).toBe(201);

    const deadAnimalId = availableChickens[3].id;
    const markDeadRes = await api(`/api/v1/livestock/${deadAnimalId}/mark-dead`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    });
    expect(markDeadRes.status).toBe(200);
    const deadBootstrap = (await markDeadRes.json<any>()).bootstrap;
    const deadRow = deadBootstrap.livestock.find((l: any) => l.id === deadAnimalId);
    expect(deadRow.status).toBe('Dead');
    expect(deadRow.mortalityReviewed).toBe(false);

    const auditRes = await api(`/api/v1/livestock/${deadAnimalId}/mortality-audit`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    });
    expect(auditRes.status).toBe(200);
    const auditBootstrap = (await auditRes.json<any>()).bootstrap;
    expect(auditBootstrap.livestock.find((l: any) => l.id === deadAnimalId).mortalityReviewed).toBe(true);

    // 7. Processing Batch (2 Chicken units -> Chicken Curry Cut + Chicken Boneless; Mutton untouched)
    const batchAnimals = availableChickens.slice(0, 2).map((a: any) => a.id);
    const procRes = await api('/api/v1/processing/batches', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        batchId: 'BATCH-2026-001',
        animalIds: batchAnimals,
        inputKg: 4.0,
        cutsOutput: [
          { matchKey: 'Chicken Curry Cut', kg: 2.2 },
          { matchKey: 'Chicken Boneless', kg: 1.0 },
        ],
        yieldPct: 80,
      }),
    });
    expect(procRes.status).toBe(201);
    const procBootstrap = (await procRes.json<any>()).bootstrap;
    const curryCut = procBootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut');
    const muttonCut = procBootstrap.cutInventory.find((c: any) => c.product === 'Mutton Curry Cut');
    expect(curryCut.available).toBe(2.2);
    expect(muttonCut.available).toBe(0);

    // 8. Stock Adjustment + Reorder Threshold + Catalog CRUD + Market Rates
    const adjRes = await api('/api/v1/inventory/adjustments', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        product: 'Chicken Curry Cut',
        deltaKg: 6.0,
        reason: 'Opening physical count sync',
      }),
    });
    expect(adjRes.status).toBe(201);
    const adjBootstrap = (await adjRes.json<any>()).bootstrap;
    const curryCatalogAfterAdj = adjBootstrap.catalog.chicken.find((c: any) => c.name === 'Chicken Curry Cut');
    expect(curryCatalogAfterAdj.stockKg).toBe(8.2);
    expect(curryCatalogAfterAdj.low).toBe(false);

    const reorderPatch = await api(`/api/v1/cut-inventory/${curryCut.id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ reorder: 3, wastage: 0.1 }),
    });
    expect(reorderPatch.status).toBe(200);

    const addCatRes = await api('/api/v1/catalog', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        categoryKey: 'chicken',
        name: 'Chicken Tangdi',
        retail: 330,
        wholesale: 295,
        stockKg: 4,
        reorder: 5,
      }),
    });
    expect(addCatRes.status).toBe(201);
    const tangdiId = (await addCatRes.json<any>()).id;

    const patchCatRes = await api(`/api/v1/catalog/${tangdiId}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ retail: 345 }),
    });
    expect(patchCatRes.status).toBe(200);

    const delCatRes = await api(`/api/v1/catalog/${tangdiId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    expect(delCatRes.status).toBe(200);

    const curryMarket = adjBootstrap.marketRates.find((m: any) => m.product === 'Chicken Curry Cut');
    if (curryMarket) {
      const mktRes = await api('/api/v1/market-rates', {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify({
          rates: [
            {
              id: curryMarket.id,
              product: curryMarket.product,
              shopRetail: 290,
              shopWholesale: 255,
            },
          ],
        }),
      });
      expect(mktRes.status).toBe(200);
      const mktBoot = (await mktRes.json<any>()).bootstrap;
      expect(mktBoot.catalog.chicken.find((c: any) => c.name === 'Chicken Curry Cut').retail).toBe(290);
    }

    // 9. Customer Orders Create & Status Update
    const coRes = await api('/api/v1/customer-orders', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        customer: 'Hotel Amaravati',
        type: 'Bulk Order',
        items: 'Chicken Curry Cut (5.00 kg)',
        summary: 'Chicken Curry Cut (5.00 kg)',
        total: 1275,
        advance: 275,
        schedule: 'Today, 07:00 PM',
      }),
    });
    expect(coRes.status).toBe(201);
    const ordId = (await coRes.json<any>()).id;

    const coStatusRes = await api(`/api/v1/customer-orders/${ordId}/status`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ status: 'Ready' }),
    });
    expect(coStatusRes.status).toBe(200);

    // 10. Held Bills + POS Cash Sale + POS Credit Sale + Collect + Settle + Refund
    const holdRes = await api('/api/v1/pos/held-bills', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        customerName: 'Walk-in Customer',
        priceTier: 'retail',
        items: [{ id: 'curry', name: 'Chicken Curry Cut', weight: 1, rate: 290 }],
        discount: 0,
        notes: 'Hold test',
      }),
    });
    expect(holdRes.status).toBe(201);
    const heldId = (await holdRes.json<any>()).id;
    const heldList = await api('/api/v1/pos/held-bills', { headers: { Authorization: `Bearer ${token}` } });
    expect((await heldList.json<any>()).heldBills.length).toBe(1);
    const delHold = await api(`/api/v1/pos/held-bills/${heldId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    expect(delHold.status).toBe(200);

    // Cash sale 2.0 kg Chicken Curry Cut @ 290 = 580
    const cashSaleRes = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        invoiceId: 'INV-2026-1001',
        customerName: 'Walk-in Customer',
        paymentMode: 'Cash',
        items: [{ name: 'Chicken Curry Cut', weight: 2, rate: 290 }],
        grandTotal: 580,
        discount: 0,
        amountReceived: 580,
      }),
    });
    expect(cashSaleRes.status).toBe(201);
    const cashSaleJson = await cashSaleRes.json<any>();
    const cashTxnId = cashSaleJson.txnId;
    expect(cashSaleJson.bootstrap.catalog.chicken.find((c: any) => c.name === 'Chicken Curry Cut').stockKg).toBe(6.2);

    // Credit sale to Hotel Amaravati
    const creditSaleRes = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        invoiceId: 'INV-2026-1002',
        customerName: 'Hotel Amaravati',
        paymentMode: 'Customer Credit',
        items: [{ name: 'Chicken Curry Cut', weight: 2, rate: 255 }],
        grandTotal: 510,
        discount: 0,
        amountReceived: 110,
      }),
    });
    expect(creditSaleRes.status).toBe(201);
    const creditJson = await creditSaleRes.json<any>();
    const creditTxnId = creditJson.txnId;
    expect(creditJson.bootstrap.customers.find((c: any) => c.id === customerId).pending).toBe(400);

    // Partial collect 150 + settle remaining 250
    const collectRes = await api(`/api/v1/customers/${customerId}/collect-payment`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ amount: 150, method: 'UPI' }),
    });
    expect(collectRes.status).toBe(200);
    expect((await collectRes.json<any>()).bootstrap.customers.find((c: any) => c.id === customerId).pending).toBe(250);

    const settleRes = await api(`/api/v1/transactions/${creditTxnId}/settle`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ amount: 250, method: 'Cash' }),
    });
    expect(settleRes.status).toBe(200);
    expect((await settleRes.json<any>()).bootstrap.customers.find((c: any) => c.id === customerId).pending).toBe(0);

    // Refund the Cash sale -> must restore +2.0 kg Chicken Curry Cut (4.2 -> 6.2)
    const refundRes = await api(`/api/v1/transactions/${cashTxnId}/refund`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    });
    expect(refundRes.status).toBe(200);
    const refundBoot = (await refundRes.json<any>()).bootstrap;
    expect(refundBoot.catalog.chicken.find((c: any) => c.name === 'Chicken Curry Cut').stockKg).toBe(6.2);

    // 11. Pending QR Payments: Create -> Expire -> Reopen -> Simulate Paid -> Paid History
    const qrCreateRes = await api('/api/v1/payments/upi-qr', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        customerName: 'Walk-in Customer',
        items: [{ name: 'Chicken Boneless', weight: 0.5, rate: 380 }],
        grandTotal: 190,
        discount: 0,
      }),
    });
    expect(qrCreateRes.status).toBe(201);
    const intentId = (await qrCreateRes.json<any>()).intent.id;

    // Simulate natural expiry in SQLite and verify GET /payments/upi-qr returns it in expired[]
    rawDb.prepare("UPDATE payment_intents SET expires_at = datetime('now', '-5 minutes') WHERE id = ?").run(intentId);
    const expiredListRes = await api('/api/v1/payments/upi-qr', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(expiredListRes.status).toBe(200);
    const expiredListJson = await expiredListRes.json<any>();
    expect(expiredListJson.pending.some((p: any) => p.id === intentId)).toBe(false);
    expect(expiredListJson.expired.some((p: any) => p.id === intentId && p.status === 'EXPIRED')).toBe(true);

    // Reopen the expired QR slip
    const reopenRes = await api(`/api/v1/payments/upi-qr/${intentId}/reopen`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    });
    expect(reopenRes.status).toBe(200);
    expect((await reopenRes.json<any>()).intent.status).toBe('PENDING');

    // Confirm payment via simulate-paid -> verifies Paid list + stock deduction (Chicken Boneless 1.0 -> 0.5)
    const simPaidRes = await api(`/api/v1/payments/upi-qr/${intentId}/simulate-paid`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ utrRef: 'UTR9988776655' }),
    });
    expect(simPaidRes.status).toBe(200);
    const simPaidJson = await simPaidRes.json<any>();
    expect(simPaidJson.status).toBe('PAID');
    expect(simPaidJson.bootstrap.catalog.chicken.find((c: any) => c.name === 'Chicken Boneless').stockKg).toBe(0.5);

    const paidListRes = await api('/api/v1/payments/upi-qr', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const paidListJson = await paidListRes.json<any>();
    const paidEntry = paidListJson.paid.find((p: any) => p.id === intentId);
    expect(paidEntry).toBeTruthy();
    expect(paidEntry.utrRef).toBe('UTR9988776655');
    expect(Array.isArray(paidEntry.items)).toBe(true);

    // 12. Staff Invite, Permission Toggle & 403 Enforcement, Disable Staff
    const inviteRes = await api('/api/v1/staff/invite', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        name: 'Sita Devi',
        mobile: '9876500222',
        email: 'sita@vjfresh.in',
        role: 'Cashier',
        password: 'cashier-pass',
      }),
    });
    expect(inviteRes.status).toBe(201);
    const staffId = (await inviteRes.json<any>()).id;

    // Login as Cashier Sita (shopId disambiguation tested too)
    const staffLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '9876500222', password: 'cashier-pass', shopId }),
    });
    expect(staffLogin.status).toBe(200);
    const staffToken = (await staffLogin.json<any>()).accessToken;

    // Cashier blocked from Admin endpoints & Reports (403)
    const forbiddenStaff = await api('/api/v1/staff/invite', {
      method: 'POST',
      headers: authHeaders(staffToken),
      body: JSON.stringify({ name: 'X', mobile: '9999988888' }),
    });
    expect(forbiddenStaff.status).toBe(403);
    const forbiddenAnalytics = await api('/api/v1/analytics?range=all', {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(forbiddenAnalytics.status).toBe(403);

    // Toggle reports permission for Cashier to allow -> 200
    const permRes = await api('/api/v1/permissions/reports', {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ role: 'Cashier' }),
    });
    expect(permRes.status).toBe(200);
    const allowedAnalytics = await api('/api/v1/analytics?range=all', {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(allowedAnalytics.status).toBe(200);

    // Deactivate staff -> token rejected (401)
    const disableRes = await api(`/api/v1/staff/${staffId}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ isActive: false }),
    });
    expect(disableRes.status).toBe(200);
    const revokedCheck = await api('/api/v1/bootstrap', {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(revokedCheck.status).toBe(401);

    // 13. Analytics ranges + Notifications Read-All
    for (const range of ['today', '7d', 'month', 'all']) {
      const aRes = await api(`/api/v1/analytics?range=${range}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(aRes.status).toBe(200);
      const aJson = await aRes.json<any>();
      expect(aJson.summary.revenue).toBe(700); // 510 settled + 190 UPI (580 cash was refunded)
      expect(aJson.summary.collected).toBe(700);
      expect(aJson.summary.profitBasis).toBe('po_actual');
      expect(aJson.summary.estimatedProfit).toBeGreaterThan(0);
    }

    const readAllRes = await api('/api/v1/notifications/read-all', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({}),
    });
    expect(readAllRes.status).toBe(200);
  });
});
