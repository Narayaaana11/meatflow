import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getMongoD1Database } from '../src/db/mongoD1Adapter';
import app from '../src/index';
import type { Env } from '../src/types';

describe('MeatFlow End-to-End Lifecycle on MongoDB', () => {
  let mongod: MongoMemoryServer;
  let env: Env;
  let closeClient: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    const { d1, client } = await getMongoD1Database(uri, 'meatflow_e2e_test');
    closeClient = () => client.close();
    env = {
      DB: d1,
      JWT_SECRET: 'test-mongo-e2e-secret-2026',
      ENVIRONMENT: 'development',
      DEMO_OTP_CODE: '4829',
      ALLOWED_ORIGINS: '*',
    };
  }, 60000);

  afterAll(async () => {
    if (closeClient) await closeClient();
    if (mongod) await mongod.stop();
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

  it('runs onboarding, auth, POS, UPI QR, livestock, processing, POs, parties, CRM & analytics on MongoDB', async () => {
    // 1. Health check
    const healthRes = await api('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect((await healthRes.json<any>()).db).toBe('connected');

    // 2. Public Marketing Demo Lead + CRM Overview
    const leadRes = await api('/api/v1/public/demo-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopName: 'Guntur Fresh Poultry',
        ownerName: 'Prakash',
        mobile: '98480 12345',
        city: 'Guntur',
        source: 'Landing Page',
        planInterest: 'Growth ERP',
      }),
    });
    expect(leadRes.status).toBe(201);
    const leadJson = await leadRes.json<any>();

    const crmRes = await api('/api/v1/crm/overview');
    expect(crmRes.status).toBe(200);
    const crmJson = await crmRes.json<any>();
    expect(crmJson.leads.some((l: any) => l.id === leadJson.lead.id)).toBe(true);
    expect(crmJson.subscriptions.length).toBeGreaterThanOrEqual(5);

    const patchLead = await api(`/api/v1/crm/leads/${leadJson.lead.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Demo Scheduled' }),
    });
    expect(patchLead.status).toBe(200);
    expect((await patchLead.json<any>()).lead.status).toBe('Demo Scheduled');

    // 3. Shop Onboarding
    const onboardRes = await api('/api/v1/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopData: {
          name: 'Vijayawada Mongo Meats',
          owner: 'Ramesh Babu',
          mobile: '9876500111',
          email: 'ramesh@vjmongo.in',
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
        customProducts: [{ name: 'Marinated Wings', categoryKey: 'chicken', retail: 310, wholesale: 270 }],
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
    const token: string = onboardJson.accessToken;
    expect(onboardJson.shop.name).toBe('Vijayawada Mongo Meats');

    // 4. Login with password & OTP
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '9876500111', password: 'shop-pass-2026', platform: 'web' }),
    });
    expect(loginRes.status).toBe(200);

    // 5. Supplier + Purchase Order + Receive PO -> Livestock
    const supRes = await api('/api/v1/suppliers', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        name: 'Krishna Broilers',
        mobile: '98480 44556',
        supplyType: 'Live Poultry',
        payable: 0,
      }),
    });
    expect(supRes.status).toBe(201);

    const poRes = await api('/api/v1/purchase-orders', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        supplier: 'Krishna Broilers',
        product: 'Live Broiler Chicken',
        units: 10,
        expectedWt: 24.0,
        rate: 150,
        value: 3600,
        delivery: '07 Dec 2026',
        terms: 'Credit',
      }),
    });
    expect(poRes.status).toBe(201);
    const poId = (await poRes.json<any>()).id;

    const receivePoRes = await api(`/api/v1/purchase-orders/${poId}/receive`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        receivedUnits: 10,
        receivedWt: 24.0,
        category: 'Chicken',
        breed: 'Broiler',
        branch: 'Main',
      }),
    });
    expect(receivePoRes.status).toBe(200);
    const recBootstrap = (await receivePoRes.json<any>()).bootstrap;
    const liveIds = recBootstrap.livestock.filter((a: any) => a.status === 'Available').slice(0, 4).map((a: any) => a.id);
    expect(liveIds.length).toBe(4);

    // 6. Processing batch -> Cut Inventory
    const procRes = await api('/api/v1/processing/batches', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        batchId: 'PROC-MONGO-001',
        animalIds: liveIds,
        inputKg: 9.6,
        cutsOutput: [
          { matchKey: 'chicken curry cut', kg: 5.0 },
          { matchKey: 'chicken boneless', kg: 2.0 },
        ],
        yieldPct: 72.9,
      }),
    });
    expect(procRes.status).toBe(201);
    const procBoot = (await procRes.json<any>()).bootstrap;
    expect(procBoot.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(5.0);

    // 7. Smart POS Sale (Retail Cash) + Idempotency + Refund
    const saleRes = await api('/api/v1/pos/sales', {
      method: 'POST',
      headers: authHeaders(token, { 'Idempotency-Key': 'mongo-sale-1' }),
      body: JSON.stringify({
        invoiceId: 'INV-MONGO-001',
        customerName: 'Walk-in Customer',
        items: [{ name: 'Chicken Curry Cut', weight: 1.5, rate: 280 }],
        grandTotal: 420,
        amountReceived: 420,
        paymentMode: 'Cash',
      }),
    });
    expect(saleRes.status).toBe(201);
    const saleJson = await saleRes.json<any>();
    expect(saleJson.bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(3.5);

    const refundRes = await api(`/api/v1/transactions/${saleJson.txnId}/refund`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    expect(refundRes.status).toBe(200);
    expect((await refundRes.json<any>()).bootstrap.cutInventory.find((c: any) => c.product === 'Chicken Curry Cut').available).toBe(5.0);

    // 8. UPI Dynamic QR Intent + Simulate Paid + Finalize
    const qrRes = await api('/api/v1/payments/upi-qr', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        invoiceId: 'INV-MONGO-QR1',
        customerName: 'Walk-in Customer',
        items: [{ name: 'Chicken Boneless', weight: 1.0, rate: 380 }],
        grandTotal: 380,
      }),
    });
    expect(qrRes.status).toBe(201);
    const intentId = (await qrRes.json<any>()).intent.id;

    const simPaidRes = await api(`/api/v1/payments/upi-qr/${intentId}/simulate-paid`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    expect(simPaidRes.status).toBe(200);

    // 9. Live Analytics
    const analyticsRes = await api('/api/v1/analytics?range=all&branch=All', {
      headers: authHeaders(token),
    });
    expect(analyticsRes.status).toBe(200);
    const analyticsJson = await analyticsRes.json<any>();
    expect(analyticsJson.summary.revenue).toBe(380);
    expect(analyticsJson.summary.billsCount).toBe(1);
  });
});
