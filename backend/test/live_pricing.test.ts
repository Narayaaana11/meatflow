import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSqliteD1Database } from '../src/dev/d1SqliteAdapter';
import app from '../src/index';
import {
  computeMedian,
  deriveYieldPrice,
  isPriceWithinGuardrails,
  parseHtmlMarketRates,
} from '../src/lib/liveMarketEngine';
import { syncShopMarketRates } from '../src/routes/parties';
import type { Env } from '../src/types';

describe('Live Market Pricing Engine (Consensus, Guardrails, Yield, Paper-Rate & Auto-POS)', () => {
  let rawDb: ReturnType<typeof createSqliteD1Database>['rawDb'];
  let env: Env;
  let token = '';
  let shopId = '';

  beforeAll(async () => {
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

    const loginRes = await app.fetch(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner', platform: 'web' }),
      }),
      env
    );
    const loginJson = await loginRes.json<{ accessToken: string; shop: { id: string } }>();
    token = loginJson.accessToken;
    shopId = loginJson.shop.id;
  });

  afterAll(() => {
    rawDb?.close();
  });

  it('parses HTML tables with ranges and single values accurately', () => {
    const sampleHtml = `
      <table>
        <tr><td>Live Chicken (Before Clean)</td><td>1 Kg</td><td>₹150 – ₹160</td></tr>
        <tr><td>Chicken (After Clean / Dressed)</td><td>1 Kg</td><td>₹230 – ₹250</td></tr>
        <tr><td>Skinless Chicken</td><td>1 Kg</td><td>₹260</td></tr>
        <tr><td>Boneless Chicken</td><td>1 Kg</td><td>₹320</td></tr>
        <tr><td>Country Chicken (Natu Kodi)</td><td>1 Kg</td><td>₹480</td></tr>
      </table>
    `;
    const parsed = parseHtmlMarketRates(sampleHtml);
    expect(parsed.get('live broiler chicken')).toBe(155);
    expect(parsed.get('whole dressed chicken')).toBe(240);
    expect(parsed.get('skinless chicken')).toBe(260);
    expect(parsed.get('chicken boneless')).toBe(320);
    expect(parsed.get('country chicken (natu kodi)')).toBe(480);
  });

  it('computes consensus median and enforces min/max & ±35% guardrails', () => {
    expect(computeMedian([150, 155, 160])).toBe(155);
    expect(computeMedian([150, 160])).toBe(155);
    expect(isPriceWithinGuardrails(155, 160, 'Live Broiler Chicken', 'Chicken')).toBe(true);
    expect(isPriceWithinGuardrails(15, 160, 'Live Broiler Chicken', 'Chicken')).toBe(false);
    expect(isPriceWithinGuardrails(260, 160, 'Live Broiler Chicken', 'Chicken')).toBe(false); // +62.5% jump rejected
    expect(deriveYieldPrice(155, 0.72, 15)).toBe(230);
    expect(deriveYieldPrice(155, 0.5, 10)).toBe(320);
  });

  it('recalculates cuts from Morning Paper Rate and supports 1-tap Approve & Push to POS', async () => {
    const paperRes = await app.fetch(
      new Request('http://localhost/api/v1/market-rates/paper-rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ liveBroiler: 155, natuKodi: 480, muttonBase: 800, district: 'Bhimavaram' }),
      }),
      env
    );
    expect(paperRes.status).toBe(200);
    const paperJson = await paperRes.json<any>();
    expect(paperJson.ok).toBe(true);
    expect(paperJson.recalculatedCount).toBeGreaterThan(0);

    const rates: any[] = paperJson.bootstrap.marketRates;
    const broiler = rates.find((r) => r.product === 'Live Broiler Chicken');
    const dressed = rates.find((r) => r.product === 'Whole Dressed Chicken');
    const boneless = rates.find((r) => r.product === 'Chicken Boneless');

    expect(broiler.marketRef).toBe(155);
    expect(broiler.confidence).toBe('Paper Rate');
    expect(broiler.pendingPosReview).toBe(true);
    expect(dressed.marketRef).toBe(230);
    expect(dressed.confidence).toBe('Yield Derived');
    expect(boneless.marketRef).toBe(320);

    const approveRes = await app.fetch(
      new Request('http://localhost/api/v1/market-rates/approve-pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ retailMarkup: 10, wholesaleMarkup: -10 }),
      }),
      env
    );
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json<any>();
    expect(approveJson.approvedCount).toBeGreaterThan(0);

    const updatedBroiler = approveJson.bootstrap.marketRates.find((r: any) => r.product === 'Live Broiler Chicken');
    expect(updatedBroiler.shopRetail).toBe(165);
    expect(updatedBroiler.shopWholesale).toBe(145);
    expect(updatedBroiler.pendingPosReview).toBe(false);
  });

  it('auto-applies POS prices on sync when autoApplyPos is enabled', async () => {
    const cfgRes = await app.fetch(
      new Request('http://localhost/api/v1/market-rates/yield-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          pricingConfig: { autoApplyPos: true, retailMarkup: 15, wholesaleMarkup: -10 },
        }),
      }),
      env
    );
    expect(cfgRes.status).toBe(200);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('feed.example.test')) {
        return new Response(
          JSON.stringify({
            rates: [{ product: 'Live Broiler Chicken', marketRef: 160 }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('<html><body><table><tr><td>Live Chicken</td><td>₹160</td></tr></table></body></html>', {
        status: 200,
      });
    };

    const syncRes = await syncShopMarketRates(env.DB, shopId, {
      district: 'Bhimavaram',
      feedUrl: 'https://feed.example.test/rates.json',
      fetchImpl: mockFetch,
    });
    expect(syncRes.sourcesSucceeded).toBeGreaterThanOrEqual(2);
    expect(syncRes.pendingReviewCount).toBe(0);

    const row = await env.DB.prepare(
      "SELECT market_ref, shop_retail, confidence FROM market_rates WHERE shop_id = ? AND product = 'Live Broiler Chicken'"
    )
      .bind(shopId)
      .first<{ market_ref: number; shop_retail: number; confidence: string }>();
    expect(row?.market_ref).toBe(160);
    expect(row?.shop_retail).toBe(175);
    expect(row?.confidence).toBe('Live Consensus');
  });
});
