import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { getIstParts, parseDateSafe } from '../lib/datetime';
import { requireAuth, requirePermission } from '../middleware/auth';
import { normalizeCustomerMatchName } from '../lib/sequences';

export const analyticsRoutes = new OpenAPIHono<AppBindings>();
analyticsRoutes.use('/analytics', requireAuth, requirePermission('reports'));

interface TxnRow {
  txn_id: string;
  customer: string;
  product: string;
  type: string;
  method: string;
  bill_value: number;
  collected: number;
  status: string;
  branch: string;
  items_json: string;
  created_iso: string;
  created_at: string;
  date: string;
}

const analyticsRoute = createRoute({
  method: 'get',
  path: '/analytics',
  tags: ['Analytics'],
  request: {
    query: z.object({
      range: z.enum(['today', 'yesterday', '7d', 'month', 'all']).default('all'),
      branch: z.string().optional(),
    }),
  },
  responses: {
    200: { description: 'Live D1 computed KPIs, breakdowns, and chart series' },
    403: { description: 'Reports permission required' },
  },
});

function parseTxnDate(t: TxnRow): Date {
  return parseDateSafe(t.created_iso) || parseDateSafe(t.created_at) || new Date();
}

function inRange(date: Date, range: string, now: Date): boolean {
  if (range === 'all') return true;
  const dateKey = getIstParts(date).dateKey;
  const todayKey = getIstParts(now).dateKey;
  if (range === 'today') return dateKey === todayKey;
  if (range === 'yesterday') {
    const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return dateKey === getIstParts(yest).dateKey;
  }
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < -60_000) return false;
  const diffDays = diffMs / (24 * 60 * 60 * 1000);
  if (range === '7d') return diffDays <= 7;
  if (range === 'month') return diffDays <= 31;
  return true;
}

function inferCategoryKey(name: string, catLookup: Map<string, string>): 'chicken' | 'mutton' | 'seafood' | 'pork' | 'beef' | 'other' {
  const exact = catLookup.get(name.trim().toLowerCase());
  if (exact === 'chicken' || exact === 'mutton' || exact === 'seafood' || exact === 'pork' || exact === 'beef' || exact === 'other') {
    return exact;
  }
  const lower = name.toLowerCase();
  if (lower.includes('chicken') || lower.includes('broiler') || lower.includes('duck') || lower.includes('egg')) return 'chicken';
  if (lower.includes('mutton') || lower.includes('goat') || lower.includes('sheep') || lower.includes('lamb') || lower.includes('keema')) return 'mutton';
  if (lower.includes('fish') || lower.includes('rohu') || lower.includes('seer') || lower.includes('prawn') || lower.includes('crab') || lower.includes('seafood')) return 'seafood';
  if (lower.includes('pork')) return 'pork';
  if (lower.includes('beef') || lower.includes('buffalo')) return 'beef';
  return 'other';
}

analyticsRoutes.openapi(analyticsRoute, async (c) => {
  const auth = c.get('auth');
  const { range, branch } = c.req.valid('query');
  const db = c.env.DB;

  const [txnsRes, poRes, custRes, cutRes, liveRes, procRes, catRes, ratesRes, upiEconRow] = await Promise.all([
    db.prepare('SELECT * FROM transactions WHERE shop_id = ?').bind(auth.shopId).all<TxnRow>(),
    db.prepare('SELECT product, rate, received_wt, value, status, branch, created_at FROM purchase_orders WHERE shop_id = ?').bind(auth.shopId).all<{
      product: string;
      rate: number;
      received_wt: number;
      value: number;
      status: string;
      branch: string;
      created_at: string;
    }>(),
    db.prepare('SELECT name, category, pending FROM customers WHERE shop_id = ?').bind(auth.shopId).all<{
      name: string;
      category: string;
      pending: number;
    }>(),
    db.prepare('SELECT product, category, available, reorder FROM cut_inventory WHERE shop_id = ?').bind(auth.shopId).all<{
      product: string;
      category: string;
      available: number;
      reorder: number;
    }>(),
    db.prepare("SELECT category, weight, rate, status FROM livestock WHERE shop_id = ? AND status = 'Available'").bind(auth.shopId).all<{
      category: string;
      weight: number;
      rate: number;
      status: string;
    }>(),
    db.prepare('SELECT input_kg, output_kg, yield_pct, created_at FROM processing_history WHERE shop_id = ?').bind(auth.shopId).all<{
      input_kg: number;
      output_kg: number;
      yield_pct: number;
      created_at: string;
    }>(),
    db.prepare('SELECT name, category_key, retail FROM catalog_items WHERE shop_id = ?').bind(auth.shopId).all<{
      name: string;
      category_key: string;
      retail: number;
    }>(),
    db.prepare('SELECT product, category, market_ref FROM market_rates WHERE shop_id = ?').bind(auth.shopId).all<{
      product: string;
      category: string;
      market_ref: number;
    }>(),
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
      .bind(auth.shopId)
      .first<Record<string, unknown>>()
      .catch(() => null),
  ]);

  const now = new Date();
  const wholesaleNames = new Set(
    custRes.results.filter((cu) => cu.category === 'Wholesale').map((cu) => cu.name.trim().toLowerCase())
  );
  const priceLookup = new Map(catRes.results.map((ci) => [ci.name.trim().toLowerCase(), Number(ci.retail)]));
  const catLookup = new Map(catRes.results.map((ci) => [ci.name.trim().toLowerCase(), String(ci.category_key || 'other')]));
  const marketRefLookup = new Map(ratesRes.results.map((mr) => [mr.product.trim().toLowerCase(), Number(mr.market_ref || 0)]));

  // Average recorded purchase cost per category from POs & live stock
  const poAvgByCat = new Map<string, { sum: number; cnt: number }>();
  for (const po of poRes.results) {
    if (po.status === 'Cancelled' || Number(po.rate || 0) <= 0) continue;
    const cat = inferCategoryKey(po.product || '', catLookup);
    const prev = poAvgByCat.get(cat) || { sum: 0, cnt: 0 };
    prev.sum += Number(po.rate);
    prev.cnt += 1;
    poAvgByCat.set(cat, prev);
  }
  for (const a of liveRes.results) {
    if (Number(a.rate || 0) <= 0) continue;
    const cat = inferCategoryKey(a.category || '', catLookup);
    const prev = poAvgByCat.get(cat) || { sum: 0, cnt: 0 };
    prev.sum += Number(a.rate);
    prev.cnt += 1;
    poAvgByCat.set(cat, prev);
  }

  const branchFilter = branch && branch !== 'All' ? branch : null;

  const activeSales = txnsRes.results.filter((t) => {
    if (t.status === 'Refunded') return false;
    if (branchFilter && (t.branch || '') !== branchFilter) return false;
    return inRange(parseTxnDate(t), range, now);
  });

  const salesInvoices = activeSales.filter((t) => t.type !== 'Credit settlement' && t.type !== 'Advance Order');

  let revenue = 0;
  let collected = 0;
  let retailRevenue = 0;
  let wholesaleRevenue = 0;
  const categorySplit: Record<'chicken' | 'mutton' | 'seafood' | 'pork' | 'beef' | 'other', number> = {
    chicken: 0,
    mutton: 0,
    seafood: 0,
    pork: 0,
    beef: 0,
    other: 0,
  };

  const paymentBreakdown: Record<string, number> = {
    UPI: 0,
    Cash: 0,
    Card: 0,
    Bank: 0,
    Credit: 0,
  };

  const productPerf = new Map<string, { name: string; revenue: number; weightKg: number }>();

  let itemCogsSum = 0;
  let hasRecordedItemCost = false;

  for (const t of salesInvoices) {
    const val = Number(t.bill_value || 0);
    revenue += val;

    const normCust = normalizeCustomerMatchName(t.customer);
    const isWholesale =
      wholesaleNames.has(normCust) ||
      t.customer.toLowerCase().includes('(wholesale)') ||
      normCust.includes('hotel') ||
      normCust.includes('caterer') ||
      normCust.includes('mess');
    if (isWholesale) wholesaleRevenue += val;
    else retailRevenue += val;

    const items = JSON.parse(t.items_json || '[]') as Array<{
      name: string;
      weight: number;
      rate: number;
    }>;

    if (items.length > 0) {
      const rawLines = items.map((item) => {
        const w = Number(item.weight || 0);
        const r = Number(item.rate || 0);
        return {
          name: item.name || '',
          weight: w,
          rate: r,
          lineRev: w * r,
          cat: inferCategoryKey(item.name || '', catLookup),
        };
      });
      const rawTotal = rawLines.reduce((acc, l) => acc + l.lineRev, 0);
      const scale = rawTotal > 0 ? val / rawTotal : 1;

      for (const line of rawLines) {
        const scaledRev = Math.round(line.lineRev * scale);
        categorySplit[line.cat] += scaledRev;

        const prev = productPerf.get(line.name) || { name: line.name, revenue: 0, weightKg: 0 };
        prev.revenue += scaledRev;
        prev.weightKg = +(prev.weightKg + line.weight).toFixed(2);
        productPerf.set(line.name, prev);

        // Estimate item COGS from recorded PO/livestock average or lower market reference rate
        const catAvg = poAvgByCat.get(line.cat);
        const mktRef = marketRefLookup.get(line.name.trim().toLowerCase()) || 0;
        if (catAvg && catAvg.cnt > 0) {
          hasRecordedItemCost = true;
          const unitCost = catAvg.sum / catAvg.cnt;
          // Live rate converts to dressed cut cost (~0.75 yield) if unitCost is notably lower than retail
          const effectiveCost = unitCost < line.rate * 0.85 ? unitCost / 0.78 : unitCost;
          itemCogsSum += line.weight * Math.min(line.rate, effectiveCost);
        } else if (mktRef > 0 && mktRef < line.rate) {
          hasRecordedItemCost = true;
          itemCogsSum += line.weight * mktRef;
        } else {
          itemCogsSum += line.weight * line.rate * 0.806;
        }
      }
    } else if (t.product) {
      const cat = inferCategoryKey(t.product, catLookup);
      categorySplit[cat] += val;
      const prev = productPerf.get(t.product) || { name: t.product, revenue: 0, weightKg: 0 };
      prev.revenue += val;
      productPerf.set(t.product, prev);
      itemCogsSum += val * 0.806;
    }
  }

  for (const t of salesInvoices) {
    const col = Math.min(Number(t.bill_value || 0), Number(t.collected || 0));
    collected += col;
    const method = t.method || 'Cash';
    if (col > 0) {
      paymentBreakdown[method] = (paymentBreakdown[method] || 0) + col;
    }
    const unpaid = Math.max(0, Number(t.bill_value || 0) - col);
    if (unpaid > 0) {
      paymentBreakdown.Credit = (paymentBreakdown.Credit || 0) + unpaid;
    }
  }

  const periodPos = poRes.results.filter((po) => {
    if (po.status === 'Cancelled') return false;
    if (branchFilter && (po.branch || '') !== branchFilter) return false;
    const poDate = parseDateSafe(po.created_at) || now;
    return inRange(poDate, range, now);
  });

  const purchaseCosts = periodPos.reduce((acc, po) => {
    const recCost = Number(po.received_wt || 0) > 0 ? Number(po.received_wt) * Number(po.rate || 0) : Number(po.value || 0);
    return acc + recCost;
  }, 0);

  const pendingReceivables = custRes.results.reduce((acc, cu) => acc + Number(cu.pending || 0), 0);
  const dueAccounts = custRes.results.filter((cu) => Number(cu.pending || 0) > 0).length;

  const livestockValue = Math.round(
    liveRes.results.reduce((acc, a) => acc + Number(a.weight || 0) * Number(a.rate || 0), 0)
  );
  const totalCutKg = +cutRes.results.reduce((acc, c) => acc + Number(c.available || 0), 0).toFixed(2);
  let cutStockValue = 0;
  let cutRetailValue = 0;
  let usedCostValuation = false;

  for (const cItem of cutRes.results) {
    const qty = Number(cItem.available || 0);
    if (qty <= 0) continue;
    const key = cItem.product.trim().toLowerCase();
    const retailRate = priceLookup.get(key) ?? 320;
    cutRetailValue += qty * retailRate;

    const cat = inferCategoryKey(cItem.product, catLookup);
    const catAvg = poAvgByCat.get(cat);
    const mktRef = marketRefLookup.get(key) || 0;
    if (catAvg && catAvg.cnt > 0) {
      usedCostValuation = true;
      const unitCost = catAvg.sum / catAvg.cnt;
      cutStockValue += qty * Math.min(retailRate, unitCost < retailRate * 0.85 ? unitCost / 0.78 : unitCost);
    } else if (mktRef > 0 && mktRef < retailRate) {
      usedCostValuation = true;
      cutStockValue += qty * mktRef;
    } else {
      cutStockValue += qty * retailRate * 0.806;
    }
  }
  cutStockValue = Math.round(cutStockValue);
  cutRetailValue = Math.round(cutRetailValue);

  const lowStockCount = cutRes.results.filter((c) => Number(c.available) <= Number(c.reorder)).length;

  let estimatedProfit = 0;
  let profitMarginPct = 0;
  let profitBasis: 'po_actual' | 'reference_estimate' | 'no_cost_data' = 'no_cost_data';
  let cogs = 0;

  if (revenue > 0) {
    if (purchaseCosts > 0 && periodPos.some((p) => Number(p.received_wt || 0) > 0)) {
      cogs = Math.round(itemCogsSum > 0 ? itemCogsSum : purchaseCosts);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +((estimatedProfit / revenue) * 100).toFixed(1);
      profitBasis = 'po_actual';
    } else if (hasRecordedItemCost) {
      cogs = Math.round(itemCogsSum);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +((estimatedProfit / revenue) * 100).toFixed(1);
      profitBasis = 'reference_estimate';
    } else {
      cogs = Math.round(revenue * 0.806);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +((estimatedProfit / revenue) * 100).toFixed(1);
      profitBasis = 'no_cost_data';
    }
  }

  const periodProcs = procRes.results.filter((p) => inRange(parseDateSafe(p.created_at) || now, range, now));
  const avgYieldPct =
    periodProcs.length > 0
      ? +(periodProcs.reduce((acc, p) => acc + Number(p.yield_pct || 0), 0) / periodProcs.length).toFixed(1)
      : 0;

  const weeklyMap = new Map<string, number>([
    ['Mon', 0],
    ['Tue', 0],
    ['Wed', 0],
    ['Thu', 0],
    ['Fri', 0],
    ['Sat', 0],
    ['Sun', 0],
  ]);
  const hourBuckets = [
    { label: '8 AM', min: 0, max: 10, val: 0 },
    { label: '10 AM', min: 10, max: 12, val: 0 },
    { label: '12 PM', min: 12, max: 14, val: 0 },
    { label: '2 PM', min: 14, max: 16, val: 0 },
    { label: '4 PM', min: 16, max: 18, val: 0 },
    { label: '6 PM', min: 18, max: 20, val: 0 },
    { label: '8 PM', min: 20, max: 24, val: 0 },
  ];
  const weekOfMonth = [0, 0, 0, 0];
  const quarters = [0, 0, 0, 0];

  for (const t of salesInvoices) {
    const d = parseTxnDate(t);
    const val = Number(t.bill_value || 0);
    const ist = getIstParts(d);

    const bucket = hourBuckets.find((b) => ist.hour >= b.min && ist.hour < b.max) || hourBuckets[hourBuckets.length - 1];
    bucket.val += val;

    if (weeklyMap.has(ist.weekday)) {
      weeklyMap.set(ist.weekday, (weeklyMap.get(ist.weekday) || 0) + val);
    }

    const wIdx = Math.min(3, Math.floor((ist.day - 1) / 7));
    weekOfMonth[wIdx] += val;

    const qIdx = Math.min(3, Math.floor((ist.month - 1) / 3));
    quarters[qIdx] += val;
  }

  const topProducts = Array.from(productPerf.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return c.json(
    {
      range,
      branch: branchFilter || 'All',
      summary: {
        revenue,
        collected,
        pendingReceivables,
        dueAccounts,
        purchaseCosts,
        cogs,
        estimatedProfit,
        profitMarginPct,
        profitBasis,
        billsCount: salesInvoices.length,
        livestockValue,
        cutStockValue,
        cutRetailValue,
        cutValuationBasis: usedCostValuation ? 'cost_basis' : 'estimated_cost',
        totalStockValue: livestockValue + cutStockValue,
        totalCutKg,
        lowStockCount,
        avgYieldPct,
      },
      channelBreakdown: {
        retail: retailRevenue,
        wholesale: wholesaleRevenue,
      },
      categorySplit,
      paymentBreakdown,
      topProducts,
      upiEconomics: {
        upiOrdersCount: Number(upiEconRow?.upi_orders_count || 0),
        totalUpiCollected: Number(upiEconRow?.total_upi_collected || 0),
        totalMdrFee: Number(upiEconRow?.total_mdr_fee || 0),
        totalGatewaySavings: Number(upiEconRow?.total_gateway_savings || 0),
        totalPlatformCommission: Number(upiEconRow?.total_platform_commission || 0),
      },
      charts: {
        daily: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: hourBuckets.map((b) => b.label),
          values: hourBuckets.map((b) => b.val),
        },
        weekly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: Array.from(weeklyMap.keys()),
          values: Array.from(weeklyMap.values()),
        },
        monthly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
          values: weekOfMonth,
        },
        yearly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: ['Q1', 'Q2', 'Q3', 'Q4'],
          values: quarters,
        },
      },
    },
    200
  );
});
