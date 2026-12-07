import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  Radio,
  RotateCcw,
  Truck,
  X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

export default function DashboardPage() {
  const {
    shop,
    livestock,
    cutInventory,
    purchaseOrders,
    notifications,
    transactions,
    customers,
    marketRates,
    analytics,
    fetchAnalytics,
    hasPermission,
    updateMarketRates,
    chickenApiDismissed,
    setChickenApiDismissed,
    showToast,
  } = useMeatFlow();

  const [dateRange, setDateRange] = useState('All');
  const [chartPeriod, setChartPeriod] = useState('daily');
  const [detailModal, setDetailModal] = useState(null);
  const [apiModalOpen, setApiModalOpen] = useState(!chickenApiDismissed && hasPermission('prices'));

  const chickenRows = useMemo(
    () => marketRates.filter((r) => r.isChickenApi || r.category === 'Chicken'),
    [marketRates]
  );

  const [apiEdits, setApiEdits] = useState({});

  useEffect(() => {
    setApiEdits(
      Object.fromEntries(
        chickenRows.map((r) => [r.id, { retail: r.shopRetail, wholesale: r.shopWholesale }])
      )
    );
  }, [chickenRows]);

  const rangeMap = { Today: 'today', '7 days': '7d', 'This month': 'month', All: 'all' };

  const liveChicken = livestock.filter((a) => a.category === 'Chicken' && a.status === 'Available');
  const liveGoats = livestock.filter((a) => a.category === 'Goat' && a.status === 'Available');
  const liveSheep = livestock.filter((a) => a.category === 'Sheep' && a.status === 'Available');
  const chickenKg = liveChicken.reduce((acc, a) => acc + Number(a.weight || 0), 0);
  const goatKg = liveGoats.reduce((acc, a) => acc + Number(a.weight || 0), 0);
  const sheepKg = liveSheep.reduce((acc, a) => acc + Number(a.weight || 0), 0);

  const chickenCuts = cutInventory.filter((c) => c.category === 'Chicken');
  const muttonCuts = cutInventory.filter((c) => c.category === 'Mutton');
  const dressedChickenKg = chickenCuts.reduce((acc, c) => acc + Number(c.available || 0), 0);
  const muttonCutKg = muttonCuts.reduce((acc, c) => acc + Number(c.available || 0), 0);
  const totalCutKg = cutInventory.reduce((acc, c) => acc + Number(c.available || 0), 0);
  const lowStockCuts = cutInventory.filter((c) => Number(c.available || 0) <= Number(c.reorder || 0));
  const lowStockCount = lowStockCuts.length;

  const activeSales = transactions.filter(
    (t) => t.status !== 'Refunded' && t.type !== 'Credit settlement' && t.type !== 'Advance Order'
  );
  const fallbackRevenue = activeSales.reduce((acc, t) => acc + Number(t.billValue || 0), 0);
  const fallbackBills = activeSales.length;
  const fallbackPending = customers.reduce((acc, c) => acc + Number(c.pending || 0), 0);
  const fallbackDueAccounts = customers.filter((c) => Number(c.pending || 0) > 0).length;
  const fallbackLivestockVal = Math.round(
    livestock
      .filter((a) => a.status === 'Available')
      .reduce((acc, a) => acc + Number(a.weight || 0) * Number(a.rate || 0), 0)
  );

  const summary = analytics?.summary;
  const liveRevenue = summary ? summary.revenue : fallbackRevenue;
  const liveBills = summary ? summary.billsCount : fallbackBills;
  const livePending = summary ? summary.pendingReceivables : fallbackPending;
  const dueAccounts = summary ? summary.dueAccounts : fallbackDueAccounts;
  const liveProfit = summary
    ? summary.estimatedProfit
    : liveRevenue > 0
    ? Math.round(liveRevenue * 0.194)
    : 0;
  const profitMarginPct = summary
    ? summary.profitMarginPct
    : liveRevenue > 0
    ? +((liveProfit / liveRevenue) * 100).toFixed(1)
    : 0;
  const profitBasis = summary?.profitBasis || 'no_cost_data';
  const liveStockValue = summary ? summary.totalStockValue : fallbackLivestockVal;

  const rawChart = analytics?.charts?.[chartPeriod];
  const currentChart = rawChart
    ? {
        total: formatINR(rawChart.total),
        chicken: formatINR(rawChart.chicken),
        mutton: formatINR(rawChart.mutton),
        retail: formatINR(rawChart.retail),
        wholesale: formatINR(rawChart.wholesale),
        labels: rawChart.labels,
        values: rawChart.values,
      }
    : {
        total: formatINR(liveRevenue),
        chicken: formatINR(0),
        mutton: formatINR(0),
        retail: formatINR(liveRevenue),
        wholesale: formatINR(0),
        labels: ['8 AM', '10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM'],
        values: [0, 0, 0, 0, 0, 0, liveRevenue],
      };
  const maxBar = Math.max(1, ...currentChart.values);

  const chickenSplitVal = analytics?.categorySplit?.chicken ?? 0;
  const muttonSplitVal = analytics?.categorySplit?.mutton ?? 0;
  const otherCatsVal =
    (analytics?.categorySplit?.seafood ?? 0) +
    (analytics?.categorySplit?.pork ?? 0) +
    (analytics?.categorySplit?.beef ?? 0) +
    (analytics?.categorySplit?.other ?? 0);
  const catTotal = Math.max(1, chickenSplitVal + muttonSplitVal + otherCatsVal);
  const hasCatSales = chickenSplitVal + muttonSplitVal + otherCatsVal > 0;
  const chickenPct = hasCatSales ? Math.round((chickenSplitVal / catTotal) * 100) : 0;
  const muttonPct = hasCatSales ? Math.round((muttonSplitVal / catTotal) * 100) : 0;
  const otherPct = hasCatSales ? Math.max(0, 100 - chickenPct - muttonPct) : 0;

  const retailSplitVal = analytics?.channelBreakdown?.retail ?? liveRevenue;
  const wholesaleSplitVal = analytics?.channelBreakdown?.wholesale ?? 0;
  const chanTotal = Math.max(1, retailSplitVal + wholesaleSplitVal);
  const retailPct = retailSplitVal + wholesaleSplitVal > 0 ? Math.round((retailSplitVal / chanTotal) * 100) : 0;
  const wholesalePct = retailSplitVal + wholesaleSplitVal > 0 ? 100 - retailPct : 0;

  const payBreak = analytics?.paymentBreakdown || { UPI: 0, Cash: 0, Credit: 0 };

  const liveAlerts = useMemo(() => {
    const items = [];
    for (const cut of lowStockCuts.slice(0, 3)) {
      items.push({
        id: `low-${cut.id}`,
        tone: 'warning',
        icon: AlertTriangle,
        title: `Low ${cut.product.toLowerCase()} stock`,
        sub: `${Number(cut.available).toFixed(2)} kg left · Reorder at ${Number(cut.reorder).toFixed(2)} kg`,
        modalTitle: `Low ${cut.product}`,
        modalSubtitle: `${Number(cut.available).toFixed(2)} kg remaining`,
        modalBody: `Reorder threshold is ${Number(cut.reorder).toFixed(2)} kg. Process available livestock, receive a Purchase Order, or adjust stock in Cut Inventory.`,
      });
    }
    for (const po of purchaseOrders.filter((p) => p.status === 'Pending' || p.status === 'Partial').slice(0, 2)) {
      items.push({
        id: `po-${po.id}`,
        tone: 'info',
        icon: Truck,
        title: po.status === 'Partial' ? 'Partial purchase receipt' : 'Pending purchase receipt',
        sub: `${po.id} · ${po.supplier}`,
        modalTitle: `${po.status} Purchase Receipt`,
        modalSubtitle: `${po.id} · ${po.supplier}`,
        modalBody: `Product: ${po.product} (${po.units} units, expected ${Number(po.expectedWt).toFixed(2)} kg, received ${Number(po.receivedWt).toFixed(2)} kg). Delivery: ${po.delivery}.`,
      });
    }
    for (const dead of livestock.filter((a) => a.status === 'Dead' && !a.mortalityReviewed).slice(0, 2)) {
      items.push({
        id: `dead-${dead.id}`,
        tone: 'danger',
        icon: AlertCircle,
        title: 'Livestock death requires review',
        sub: `${dead.shortId || dead.id} · 1 unit (${Number(dead.weight).toFixed(2)} kg)`,
        modalTitle: 'Livestock Death Review',
        modalSubtitle: `${dead.shortId || dead.id} · ${Number(dead.weight).toFixed(2)} kg`,
        modalBody: `${dead.category} (${dead.breed}) reported deceased on ${dead.date}. Review and close mortality audit on the Live Livestock page.`,
      });
    }
    for (const n of notifications.filter((x) => !x.read && x.type !== 'Low Stock' && x.type !== 'Livestock Deaths').slice(0, 2)) {
      items.push({
        id: `notif-${n.id}`,
        tone: n.tone === 'danger' ? 'danger' : n.tone === 'info' ? 'info' : 'warning',
        icon: n.tone === 'danger' ? AlertCircle : AlertTriangle,
        title: n.title,
        sub: n.desc,
        modalTitle: n.title,
        modalSubtitle: n.badge,
        modalBody: n.desc,
      });
    }
    return items;
  }, [lowStockCuts, purchaseOrders, livestock, notifications]);

  const snapshotCards = useMemo(() => {
    return marketRates.slice(0, 6).map((r) => ({
      id: r.id,
      name: r.product,
      tag: r.dataStatus || (r.isChickenApi ? 'Live API' : 'Manual'),
      price: `₹${Number(r.marketRef ?? r.shopRetail ?? 0)}/kg`,
      loc: r.source || shop.city || shop.state || 'Local Market',
      time: r.syncedAt || 'Today',
      image: r.image || '/images/chicken-curry-cut.jpg',
    }));
  }, [marketRates, shop.city, shop.state]);

  const closeApiModal = () => {
    setApiModalOpen(false);
    setChickenApiDismissed(true);
  };

  const handleResetApiRates = () => {
    setApiEdits(
      Object.fromEntries(
        chickenRows.map((r) => [
          r.id,
          { retail: r.marketRef, wholesale: Math.round(Number(r.marketRef || 0) * 0.94) },
        ])
      )
    );
  };

  const handleAcceptApiRates = async () => {
    const updated = marketRates.map((r) =>
      apiEdits[r.id]
        ? { ...r, shopRetail: Number(apiEdits[r.id].retail), shopWholesale: Number(apiEdits[r.id].wholesale) }
        : r
    );
    await updateMarketRates(updated);
    closeApiModal();
  };

  const statusBadgeClass = (status) => {
    if (status === 'Paid') return 'bg-success-soft text-on-success-soft';
    if (status === 'Partial') return 'bg-warning-soft text-on-warning-soft';
    return 'bg-danger-soft text-on-danger-soft';
  };

  const profitBasisLabel =
    profitBasis === 'po_actual'
      ? 'Based on recorded PO purchase costs'
      : profitBasis === 'reference_estimate'
      ? 'Based on reference market rates'
      : liveRevenue > 0
      ? 'Est. benchmark (no PO cost yet)'
      : 'Before operating costs';

  return (
    <AppShell>
      <main className="flex-1 min-w-0 p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        {/* Page Header + Date Range Selector */}
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Good morning, welcome to MeatFlow
            </h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Here&apos;s what&apos;s happening with {shop.name} today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-sm">
            <div
              className="inline-flex rounded-sm border border-border bg-surface p-xs gap-xs"
              role="group"
              aria-label="Date range"
            >
              {['All', 'Today', '7 days', 'This month'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setDateRange(label);
                    if (hasPermission('reports')) {
                      fetchAnalytics({ range: rangeMap[label] || 'all', branch: 'All' });
                    }
                    showToast(`Filter applied: ${label}`);
                  }}
                  className={
                    dateRange === label
                      ? 'px-md py-xs rounded-xs bg-primary-soft text-on-primary-soft text-label-md font-label'
                      : 'px-md py-xs rounded-xs text-on-surface-muted hover:text-on-surface text-label-md font-label'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            {hasPermission('pos') && (
              <Link
                to="/pos"
                className="inline-flex items-center gap-xs px-lg py-sm rounded-sm bg-primary text-on-primary hover:bg-primary-dark transition-colors duration-state-change"
              >
                <Calculator className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-label-lg">Open POS</span>
              </Link>
            )}
          </div>
        </section>

        {/* Top 5 KPI Cards */}
        <section aria-label="Key business metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-md items-stretch">
          <button
            type="button"
            onClick={() =>
              setDetailModal({
                title: 'Revenue Summary',
                subtitle: formatINR(liveRevenue),
                body: `Live total across ${liveBills} bills (${analytics?.branch || 'All branches'}). Updates immediately on every POS sale or refund.`,
              })
            }
            className="text-left h-full bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm hover:border-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-md text-on-surface-muted">
              {dateRange === 'All' ? 'Total Revenue' : `${dateRange} Revenue`}
            </span>
            <div className="flex flex-col gap-xs">
              <div className="flex items-baseline justify-between gap-xs">
                <p className="font-display text-display-sm text-on-surface tabular-nums">{formatINR(liveRevenue)}</p>
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-success-soft text-on-success-soft shrink-0">
                  <span className="font-label text-label-sm tabular-nums">Live D1</span>
                </span>
              </div>
              <p className="font-label text-label-sm text-on-surface-muted">
                Collected: {formatINR(summary?.collected ?? liveRevenue)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setDetailModal({
                title: 'Total Bills',
                subtitle: `${liveBills} bills`,
                body: `Retail ${retailPct}% · Wholesale ${wholesalePct}% across active invoices.`,
              })
            }
            className="text-left h-full bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm hover:border-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-md text-on-surface-muted">Total Bills</span>
            <div className="flex flex-col gap-xs">
              <div className="flex items-baseline justify-between gap-xs">
                <p className="font-display text-display-sm text-on-surface tabular-nums">{liveBills}</p>
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-success-soft text-on-success-soft shrink-0">
                  <span className="font-label text-label-sm tabular-nums">{retailPct}% Retail</span>
                </span>
              </div>
              <p className="font-label text-label-sm text-on-surface-muted">
                {formatINR(retailSplitVal)} Retail · {formatINR(wholesaleSplitVal)} Wholesale
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setDetailModal({
                title: 'Pending Payments',
                subtitle: formatINR(livePending),
                body: `Outstanding credit balance across ${dueAccounts} customer accounts. Collect credit balances directly from the Customers page.`,
              })
            }
            className="text-left h-full bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm hover:border-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-md text-on-surface-muted">Pending Payments</span>
            <div className="flex flex-col gap-xs">
              <div className="flex items-baseline justify-between gap-xs">
                <p className="font-display text-display-sm text-on-surface tabular-nums">{formatINR(livePending)}</p>
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-warning-soft text-on-warning-soft shrink-0">
                  <span className="font-label text-label-sm tabular-nums">{dueAccounts} due</span>
                </span>
              </div>
              <p className="font-label text-label-sm text-on-surface-muted">{dueAccounts} credit accounts</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setDetailModal({
                title: 'Estimated Gross Profit',
                subtitle: `${formatINR(liveProfit)} (${profitMarginPct}%)`,
                body:
                  profitBasis === 'po_actual'
                    ? `Calculated from revenue (${formatINR(liveRevenue)}) minus COGS (${formatINR(summary?.cogs || 0)}) using your recorded Purchase Orders. Operating expenses not yet deducted.`
                    : profitBasis === 'reference_estimate'
                    ? `Estimated using reference market cost rates vs selling rates. Record Purchase Orders to switch to exact PO cost tracking.`
                    : `No purchase costs recorded yet — showing a ~${profitMarginPct}% industry benchmark estimate (${formatINR(liveProfit)}). Record Purchase Orders to see actual gross profit.`,
              })
            }
            className="text-left h-full bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm hover:border-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-md text-on-surface-muted">Est. Gross Profit</span>
            <div className="flex flex-col gap-xs">
              <div className="flex items-baseline justify-between gap-xs">
                <p className="font-display text-display-sm text-on-surface tabular-nums">{formatINR(liveProfit)}</p>
                <span
                  className={`inline-flex items-center px-sm py-xs rounded-full shrink-0 ${
                    profitBasis === 'no_cost_data' && liveRevenue > 0
                      ? 'bg-warning-soft text-on-warning-soft'
                      : 'bg-success-soft text-on-success-soft'
                  }`}
                >
                  <span className="font-label text-label-sm tabular-nums">
                    {profitBasis === 'no_cost_data' && liveRevenue > 0 ? `~${profitMarginPct}%` : `${profitMarginPct}%`}
                  </span>
                </span>
              </div>
              <p className="font-label text-label-sm text-on-surface-muted">{profitBasisLabel}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setDetailModal({
                title: 'Current Inventory Value',
                subtitle: formatINR(liveStockValue),
                body: `Live Livestock: ${liveChicken.length} chickens, ${liveGoats.length} goats, ${liveSheep.length} sheep (${formatINR(summary?.livestockValue ?? fallbackLivestockVal)}). Processed Cut Stock: ${totalCutKg.toFixed(2)} kg (Cost est: ${formatINR(summary?.cutStockValue || 0)} · Retail value: ${formatINR(summary?.cutRetailValue || 0)}).`,
              })
            }
            className="text-left h-full bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm hover:border-primary transition-colors duration-state-change"
          >
            <span className="font-label text-label-md text-on-surface-muted">Inventory Value</span>
            <div className="flex flex-col gap-xs">
              <div className="flex items-baseline justify-between gap-xs">
                <p className="font-display text-display-sm text-on-surface tabular-nums">{formatINR(liveStockValue)}</p>
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-info-soft text-on-info-soft shrink-0">
                  <span className="font-label text-label-sm">Live+Cut</span>
                </span>
              </div>
              <p className="font-label text-label-sm text-on-surface-muted tabular-nums">
                {liveChicken.length + liveGoats.length + liveSheep.length} live · {totalCutKg.toFixed(2)} kg cuts
              </p>
            </div>
          </button>
        </section>

        {/* Sales Analytics & Sales Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-stretch">
          <article className="lg:col-span-8 bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">Sales analytics</h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Total revenue, category split, and retail vs wholesale trends
                </p>
              </div>
              <div className="inline-flex rounded-sm border border-border bg-surface-muted p-xs gap-xs self-start">
                {['daily', 'weekly', 'monthly', 'yearly'].map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setChartPeriod(period)}
                    className={
                      chartPeriod === period
                        ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm capitalize'
                        : 'px-md py-xs rounded-xs text-on-surface-muted hover:text-on-surface text-label-md font-label capitalize'
                    }
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-md pb-md border-b border-border">
              <div>
                <span className="text-label-sm text-on-surface-muted flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-primary" /> Total sales
                </span>
                <p className="text-headline-sm font-headline text-on-surface tabular-nums mt-xs">
                  {currentChart.total}
                </p>
              </div>
              <div>
                <span className="text-label-sm text-on-surface-muted flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-success" /> Chicken
                </span>
                <p className="text-headline-sm font-headline text-on-surface tabular-nums mt-xs">
                  {currentChart.chicken}
                </p>
              </div>
              <div>
                <span className="text-label-sm text-on-surface-muted flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-warning" /> Mutton
                </span>
                <p className="text-headline-sm font-headline text-on-surface tabular-nums mt-xs">
                  {currentChart.mutton}
                </p>
              </div>
              <div>
                <span className="text-label-sm text-on-surface-muted flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-info" /> Retail
                </span>
                <p className="text-headline-sm font-headline text-on-surface tabular-nums mt-xs">
                  {currentChart.retail}
                </p>
              </div>
              <div>
                <span className="text-label-sm text-on-surface-muted flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-on-surface-muted" /> Wholesale
                </span>
                <p className="text-headline-sm font-headline text-on-surface tabular-nums mt-xs">
                  {currentChart.wholesale}
                </p>
              </div>
            </div>

            <div className="w-full">
              <div className="h-52 flex items-end justify-between gap-sm pt-md px-xs border-b border-border">
                {currentChart.values.map((v, idx) => {
                  const pct = Math.max(14, Math.round((v / maxBar) * 100));
                  return (
                    <div
                      key={currentChart.labels[idx]}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-xs group"
                    >
                      <span className="text-label-sm text-on-surface-muted opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                        {formatINR(v)}
                      </span>
                      <div
                        className="w-full max-w-[44px] rounded-t-xs bg-primary/85 group-hover:bg-primary transition-colors"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-sm pt-sm px-xs text-label-sm text-on-surface-muted tabular-nums">
                {currentChart.labels.map((l) => (
                  <span key={l} className="flex-1 text-center">
                    {l}
                  </span>
                ))}
              </div>
            </div>
          </article>

          <article className="lg:col-span-4 bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Sales breakdown</h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Category and channel split for selected period
              </p>
            </div>

            <div className="flex flex-col gap-sm p-lg rounded bg-background border border-border">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface">Category Split</span>
                <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
                  {formatINR(chickenSplitVal + muttonSplitVal + otherCatsVal)} total
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-surface-muted overflow-hidden flex">
                <div className="bg-primary h-full" style={{ width: `${chickenPct}%` }} />
                <div className="bg-warning h-full" style={{ width: `${muttonPct}%` }} />
                {otherPct > 0 && <div className="bg-info h-full" style={{ width: `${otherPct}%` }} />}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-xs text-body-sm">
                <span className="flex items-center gap-xs text-on-surface">
                  <span className="w-2.5 h-2.5 rounded-xs bg-primary" />
                  <span>
                    Chicken <strong>{chickenPct}%</strong> ({formatINR(chickenSplitVal)})
                  </span>
                </span>
                <span className="flex items-center gap-xs text-on-surface">
                  <span className="w-2.5 h-2.5 rounded-xs bg-warning" />
                  <span>
                    Mutton <strong>{muttonPct}%</strong> ({formatINR(muttonSplitVal)})
                  </span>
                </span>
                {otherCatsVal > 0 && (
                  <span className="flex items-center gap-xs text-on-surface">
                    <span className="w-2.5 h-2.5 rounded-xs bg-info" />
                    <span>
                      Other <strong>{otherPct}%</strong> ({formatINR(otherCatsVal)})
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-sm p-lg rounded bg-background border border-border">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface">Retail vs Wholesale</span>
                <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
                  {liveBills} bills
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-surface-muted overflow-hidden flex">
                <div className="bg-info h-full" style={{ width: `${retailPct}%` }} />
                <div className="bg-on-surface-muted h-full" style={{ width: `${wholesalePct}%` }} />
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-xs text-on-surface">
                  <span className="w-2.5 h-2.5 rounded-xs bg-info" />
                  <span>
                    Retail <strong>{retailPct}%</strong> ({formatINR(retailSplitVal)})
                  </span>
                </span>
                <span className="flex items-center gap-xs text-on-surface">
                  <span className="w-2.5 h-2.5 rounded-xs bg-on-surface-muted" />
                  <span>
                    Wholesale <strong>{wholesalePct}%</strong> ({formatINR(wholesaleSplitVal)})
                  </span>
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-sm border-t border-border text-body-sm">
              <span className="text-on-surface-muted">
                UPI: <strong className="text-on-surface tabular-nums">{formatINR(payBreak.UPI)}</strong>
              </span>
              <span className="text-on-surface-muted">
                Cash: <strong className="text-on-surface tabular-nums">{formatINR(payBreak.Cash)}</strong>
              </span>
              <span className="text-on-surface-muted">
                Credit: <strong className="text-on-warning-soft tabular-nums">{formatINR((payBreak.Credit || 0) + (payBreak.Bank || 0))}</strong>
              </span>
            </div>
          </article>
        </section>

        {/* Inventory Overview */}
        <section className="flex flex-col gap-md">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Inventory overview</h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Live livestock (units + kg) tracked separately from processed cut stock
              </p>
            </div>
            <Link to="/stock-ledger" className="text-label-md font-label text-primary hover:underline">
              View full ledger →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-md">
            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Live Chicken Stock',
                  subtitle: `${liveChicken.length} units · ${chickenKg.toFixed(2)} kg`,
                  body:
                    liveChicken.length > 0
                      ? `${liveChicken.length} birds available (${(chickenKg / liveChicken.length).toFixed(2)} kg avg/bird).`
                      : 'No live chicken units currently in stock. Receive a Purchase Order or add livestock.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Live chicken</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {liveChicken.length} units
              </p>
              <span className="text-body-sm text-primary tabular-nums">{chickenKg.toFixed(2)} kg total</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Live Goat Stock',
                  subtitle: `${liveGoats.length} units · ${goatKg.toFixed(2)} kg`,
                  body:
                    liveGoats.length > 0
                      ? `${liveGoats.length} goats available for processing or live sale.`
                      : 'No live goats currently in stock.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Live goats</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {liveGoats.length} units
              </p>
              <span className="text-body-sm text-primary tabular-nums">{goatKg.toFixed(2)} kg total</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Live Sheep Stock',
                  subtitle: `${liveSheep.length} units · ${sheepKg.toFixed(2)} kg`,
                  body:
                    liveSheep.length > 0
                      ? `${liveSheep.length} sheep available for processing or live sale.`
                      : 'No live sheep currently in stock.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Live sheep</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {liveSheep.length} units
              </p>
              <span className="text-body-sm text-primary tabular-nums">{sheepKg.toFixed(2)} kg total</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Dressed Chicken Stock',
                  subtitle: `${dressedChickenKg.toFixed(2)} kg`,
                  body:
                    chickenCuts.length > 0
                      ? chickenCuts.map((c) => `${c.product}: ${Number(c.available).toFixed(2)} kg`).join(' · ')
                      : 'No chicken cuts configured in inventory.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Dressed chicken</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {dressedChickenKg.toFixed(2)} kg
              </p>
              <span className="text-body-sm text-on-surface-muted">
                {dressedChickenKg > 0
                  ? `${chickenCuts.filter((c) => Number(c.available) <= Number(c.reorder)).length} low stock`
                  : 'Needs stock'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Mutton Stock',
                  subtitle: `${muttonCutKg.toFixed(2)} kg`,
                  body:
                    muttonCuts.length > 0
                      ? muttonCuts.map((c) => `${c.product}: ${Number(c.available).toFixed(2)} kg`).join(' · ')
                      : 'No mutton cuts configured in inventory.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Mutton stock</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {muttonCutKg.toFixed(2)} kg
              </p>
              <span className="text-body-sm text-on-surface-muted">
                {muttonCuts.length > 0 ? `${muttonCuts.length} mutton cuts` : 'Not tracked'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  title: 'Cut-wise Inventory',
                  subtitle: `${cutInventory.length} active cuts · ${totalCutKg.toFixed(2)} kg`,
                  body:
                    cutInventory.length > 0
                      ? cutInventory
                          .slice(0, 6)
                          .map((c) => `${c.product} (${Number(c.available).toFixed(2)} kg${Number(c.available) <= Number(c.reorder) ? ' — Low' : ''})`)
                          .join(', ')
                      : 'No cuts configured yet.',
                })
              }
              className="text-left bg-surface border border-border rounded p-lg hover:border-primary transition-colors duration-state-change"
            >
              <span className="text-label-md text-on-surface-muted">Cut-wise SKUs</span>
              <p className="text-headline-md font-headline text-on-surface tabular-nums mt-xs">
                {cutInventory.length} cuts
              </p>
              <span className="text-body-sm text-on-warning-soft tabular-nums">
                {lowStockCount} low stock
              </span>
            </button>
          </div>
        </section>

        {/* Recent Transactions & Stock Alerts */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start min-w-0">
          <article className="lg:col-span-8 min-w-0 bg-surface border border-border rounded overflow-hidden">
            <div className="px-xl py-lg border-b border-border flex items-center justify-between gap-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">Recent transactions</h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Click any invoice row to inspect items and payment history
                </p>
              </div>
              {hasPermission('pos') && (
                <Link to="/pos" className="text-label-md font-label text-primary hover:underline">
                  New invoice →
                </Link>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Invoice ID</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Customer</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Product</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted text-right">Amount</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Payment</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Status</th>
                    <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                        No invoices recorded yet. Create your first sale in POS Billing.
                      </td>
                    </tr>
                  ) : (
                    transactions.slice(0, 6).map((t) => (
                      <tr
                        key={t.txnId || t.invoiceId}
                        onClick={() =>
                          setDetailModal({
                            title: t.invoiceId,
                            subtitle: `${formatINR(t.billValue)} · ${t.status}`,
                            body: `Customer: ${t.customer} | Items: ${t.detail} | Payment mode: ${t.method} | Date: ${t.date}`,
                          })
                        }
                        className="cursor-pointer hover:bg-surface-muted transition-colors duration-state-change"
                      >
                        <td className="px-lg py-md font-mono text-mono-sm text-primary">{t.invoiceId}</td>
                        <td className="px-lg py-md text-body-sm text-on-surface">{t.customer}</td>
                        <td className="px-lg py-md text-body-sm text-on-surface">{t.product}</td>
                        <td className="px-lg py-md text-body-sm font-medium text-on-surface text-right tabular-nums">
                          {formatINR(t.billValue)}
                        </td>
                        <td className="px-lg py-md text-body-sm text-on-surface-muted">{t.method}</td>
                        <td className="px-lg py-md">
                          <span
                            className={`inline-flex items-center px-sm py-xs rounded-full text-label-sm font-label ${statusBadgeClass(
                              t.status
                            )}`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-lg py-md text-body-sm text-on-surface-muted tabular-nums">{t.date}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>

          <article
            id="stock-alerts-section"
            className="lg:col-span-4 bg-surface border border-border rounded p-xl flex flex-col gap-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">Stock alerts</h2>
              <span
                className={`inline-flex items-center px-sm py-xs rounded-full text-label-sm font-label tabular-nums ${
                  liveAlerts.length > 0
                    ? 'bg-danger-soft text-on-danger-soft'
                    : 'bg-success-soft text-on-success-soft'
                }`}
              >
                {liveAlerts.length} active
              </span>
            </div>
            <div className="flex flex-col gap-sm">
              {liveAlerts.length === 0 ? (
                <div className="p-md rounded-sm border border-border bg-success-soft/40 text-body-sm text-on-surface-muted">
                  All cut stock levels, purchase receipts, and livestock audits are healthy.
                </div>
              ) : (
                liveAlerts.map((alert) => {
                  const Icon = alert.icon;
                  const toneClasses =
                    alert.tone === 'danger'
                      ? 'bg-danger-soft/60 hover:border-danger'
                      : alert.tone === 'info'
                      ? 'bg-info-soft/50 hover:border-info'
                      : 'bg-warning-soft/50 hover:border-warning';
                  const iconColor =
                    alert.tone === 'danger'
                      ? 'text-danger'
                      : alert.tone === 'info'
                      ? 'text-info'
                      : 'text-warning';
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() =>
                        setDetailModal({
                          title: alert.modalTitle,
                          subtitle: alert.modalSubtitle,
                          body: alert.modalBody,
                        })
                      }
                      className={`text-left p-md rounded-sm border border-border flex items-start gap-sm transition-colors duration-state-change ${toneClasses}`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 mt-xs ${iconColor}`} />
                      <div className="min-w-0">
                        <p className="text-label-md text-on-surface truncate">{alert.title}</p>
                        <p className="text-body-sm text-on-surface-muted tabular-nums truncate">{alert.sub}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </article>
        </section>

        {/* Market Prices Snapshot */}
        <section className="flex flex-col gap-md min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-sm">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                {shop.state || 'Andhra Pradesh'} market prices snapshot
              </h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Shop reference rates — selling prices remain independent until you approve an update
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-sm self-start">
              <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
                <Radio className="w-3.5 h-3.5" />
                <span>Chicken Prices · Synced {chickenRows[0]?.syncedAt || marketRates[0]?.syncedAt || 'Today'}</span>
              </span>
              {hasPermission('prices') && (
                <button
                  type="button"
                  onClick={() => setApiModalOpen(true)}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-sm border border-primary text-primary hover:bg-primary-soft text-label-sm font-label transition-colors duration-state-change"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verify &amp; Edit API Rates</span>
                </button>
              )}
            </div>
          </div>

          {snapshotCards.length === 0 ? (
            <div className="bg-surface border border-border rounded p-lg text-body-sm text-on-surface-muted">
              No market rates configured yet. Visit <Link to="/market-prices" className="text-primary underline">Market Prices</Link> to add reference rates.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-md">
              {snapshotCards.map((card) => (
                <div
                  key={card.id}
                  className="bg-surface border border-border rounded p-lg flex flex-col gap-xs"
                >
                  <div className="flex items-center gap-sm mb-xs">
                    {card.image && (
                      <img
                        src={card.image}
                        alt={card.name}
                        className="w-11 h-11 rounded-xs object-cover border border-border shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-label-md text-on-surface block truncate">{card.name}</span>
                      <span className="text-label-sm text-on-surface-muted">{card.tag}</span>
                    </div>
                  </div>
                  <p className="text-headline-md font-headline text-primary tabular-nums">{card.price}</p>
                  <p className="text-label-sm text-on-surface-muted truncate">{card.loc}</p>
                  <p className="text-label-sm text-on-surface-muted tabular-nums">{card.time}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Detail Modal */}
      {detailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && setDetailModal(null)}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-start justify-between gap-md">
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">{detailModal.title}</h3>
                <p className="font-display text-display-sm text-primary tabular-nums mt-xs">
                  {detailModal.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                aria-label="Close modal"
                className="p-xs rounded-sm text-on-surface-muted hover:bg-surface-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-body-md text-on-surface-muted">{detailModal.body}</p>
            <div className="pt-md border-t border-border flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Chicken Prices API Verification Modal */}
      {apiModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chicken-api-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/55 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && closeApiModal()}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-3xl max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-lg">
            <div className="flex items-start justify-between gap-md pb-md border-b border-border">
              <div className="flex flex-col gap-xs">
                <div className="flex flex-wrap items-center gap-sm">
                  <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label">
                    <span className="w-1.5 h-1.5 rounded-full bg-success" />
                    <span>Chicken Prices API · Live</span>
                  </span>
                  <span className="text-label-sm font-label text-on-surface-muted tabular-nums">
                    {chickenRows[0]?.syncedAt || 'Today'} · {shop.city || shop.state || 'Local'}
                  </span>
                </div>
                <h3 id="chicken-api-modal-title" className="font-headline text-headline-lg text-on-surface">
                  Verify &amp; accept today&apos;s chicken rates
                </h3>
                <p className="text-body-sm text-on-surface-muted">
                  Review rates below. Edit any retail or wholesale price directly before accepting to POS &amp; Billing.
                </p>
              </div>
              <button
                type="button"
                onClick={closeApiModal}
                aria-label="Close chicken rates modal"
                className="p-xs rounded-sm text-on-surface-muted hover:bg-surface-muted shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto border border-border rounded-sm">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-md py-sm text-label-md font-label text-on-surface-muted">Chicken Product</th>
                    <th className="px-md py-sm text-label-md font-label text-on-surface-muted text-right">Ref Rate</th>
                    <th className="px-md py-sm text-label-md font-label text-on-surface-muted text-right">Previous</th>
                    <th className="px-md py-sm text-label-md font-label text-on-surface-muted text-right">Retail (₹/kg)</th>
                    <th className="px-md py-sm text-label-md font-label text-on-surface-muted text-right">Wholesale (₹/kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-body-sm">
                  {chickenRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-md py-lg text-center text-body-sm text-on-surface-muted">
                        No chicken products found in market rates.
                      </td>
                    </tr>
                  ) : (
                    chickenRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-md py-sm">
                          <p className="text-label-md text-on-surface">{row.product}</p>
                          <span className="text-label-sm text-on-surface-muted">{row.sub || row.category}</span>
                        </td>
                        <td className="px-md py-sm text-right tabular-nums">
                          <span className="font-medium text-on-surface">₹{row.marketRef}</span>
                          <span
                            className={`ml-xs inline-flex px-xs rounded-full text-label-sm font-label ${
                              row.delta === '0'
                                ? 'bg-surface-muted text-on-surface-muted'
                                : 'bg-success-soft text-on-success-soft'
                            }`}
                          >
                            {row.delta}
                          </span>
                        </td>
                        <td className="px-md py-sm text-right text-on-surface-muted tabular-nums">₹{row.prevRef}</td>
                        <td className="px-md py-sm text-right">
                          <input
                            type="number"
                            value={apiEdits[row.id]?.retail ?? row.shopRetail}
                            onChange={(e) =>
                              setApiEdits((prev) => ({
                                ...prev,
                                [row.id]: { ...prev[row.id], retail: e.target.value },
                              }))
                            }
                            className="w-24 text-right px-sm py-xs rounded-xs border border-border bg-surface text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                          />
                        </td>
                        <td className="px-md py-sm text-right">
                          <input
                            type="number"
                            value={apiEdits[row.id]?.wholesale ?? row.shopWholesale}
                            onChange={(e) =>
                              setApiEdits((prev) => ({
                                ...prev,
                                [row.id]: { ...prev[row.id], wholesale: e.target.value },
                              }))
                            }
                            className="w-24 text-right px-sm py-xs rounded-xs border border-border bg-surface text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-md pt-sm border-t border-border">
              <button
                type="button"
                onClick={handleResetApiRates}
                className="inline-flex items-center gap-xs px-md py-sm rounded-sm border border-border bg-surface text-on-surface text-label-md font-label hover:bg-surface-muted transition-colors duration-state-change"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Match All to Ref Rates</span>
              </button>
              <div className="flex items-center gap-sm">
                <button
                  type="button"
                  onClick={closeApiModal}
                  className="px-lg py-sm rounded-sm border border-border bg-surface text-on-surface-muted text-label-md font-label hover:bg-surface-muted transition-colors duration-state-change"
                >
                  Skip for Now
                </button>
                <button
                  type="button"
                  onClick={handleAcceptApiRates}
                  className="inline-flex items-center gap-xs px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark transition-colors duration-state-change"
                >
                  <Check className="w-4 h-4" />
                  <span>Verify &amp; Accept Rates</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
