import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function ReportsPage() {
  const { showToast, transactions, cutInventory, processingHistory, suppliers, analytics, fetchAnalytics } =
    useMeatFlow();
  const [tab, setTab] = useState('Sales');
  const [range, setRange] = useState('all');

  useEffect(() => {
    fetchAnalytics({ range, branch: 'All' });
  }, [fetchAnalytics, range]);

  const summary = analytics?.summary;
  const channel = analytics?.channelBreakdown || { retail: 0, wholesale: 0 };
  const categorySplit = analytics?.categorySplit || {};
  const paymentBreakdown = analytics?.paymentBreakdown || {};
  const activeSales = transactions.filter(
    (t) => t.status !== 'Refunded' && t.type !== 'Credit settlement' && t.type !== 'Advance Order'
  );
  const revenue = summary?.revenue ?? activeSales.reduce((acc, t) => acc + t.billValue, 0);
  const collected = summary?.collected ?? transactions.filter((t) => t.status !== 'Refunded').reduce((acc, t) => acc + t.collected, 0);
  const purchaseCosts = summary?.purchaseCosts ?? 0;
  const estProfit = summary?.estimatedProfit ?? 0;
  const cogs = summary?.cogs ?? Math.max(0, revenue - estProfit);
  const marginPct = summary?.profitMarginPct ?? (revenue > 0 ? +((estProfit / revenue) * 100).toFixed(1) : 0);
  const pendingReceivables = summary?.pendingReceivables ?? Math.max(0, revenue - collected);
  const totalPayable = suppliers.reduce((acc, s) => acc + Number(s.payable || 0), 0);
  const topProducts = analytics?.topProducts || [];
  const maxProductRev = Math.max(1, ...topProducts.map((p) => p.revenue));
  const maxCutKg = Math.max(1, ...cutInventory.map((c) => Number(c.available || 0)), ...cutInventory.map((c) => Number(c.reorder || 0) * 2));
  const totalInputKg = processingHistory.reduce((a, b) => a + Number(b.inputKg || 0), 0);
  const totalOutputKg = processingHistory.reduce((a, b) => a + Number(b.outputKg || 0), 0);
  const totalWasteKg = Math.max(0, +(totalInputKg - totalOutputKg).toFixed(2));

  const inSelectedRange = (isoOrDate) => {
    if (range === 'all') return true;
    const d = isoOrDate ? new Date(isoOrDate) : null;
    if (!d || Number.isNaN(d.getTime())) return true;
    const now = new Date();
    const toKey = (x) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
    if (range === 'today') return toKey(d) === toKey(now);
    const diffDays = (now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000);
    if (range === '7d') return diffDays <= 7;
    if (range === 'month') return diffDays <= 31;
    return true;
  };

  const chickenBatches = processingHistory.filter((p) => (p.category || '').toLowerCase().includes('chicken'));
  const muttonBatches = processingHistory.filter(
    (p) => (p.category || '').toLowerCase().includes('goat') || (p.category || '').toLowerCase().includes('mutton')
  );
  const chickenUnits = chickenBatches.reduce((a, b) => a + Number(b.units || 0), 0);
  const muttonUnits = muttonBatches.reduce((a, b) => a + Number(b.units || 0), 0);
  const avgChickenYield =
    chickenBatches.length > 0
      ? (chickenBatches.reduce((a, b) => a + Number(b.yieldPct || 0), 0) / chickenBatches.length).toFixed(1)
      : '0.0';
  const avgMuttonYield =
    muttonBatches.length > 0
      ? (muttonBatches.reduce((a, b) => a + Number(b.yieldPct || 0), 0) / muttonBatches.length).toFixed(1)
      : '0.0';

  const exportCsv = () => {
    let rows = [];
    if (tab === 'Inventory') {
      rows = [
        ['Product', 'Category', 'Opening (kg)', 'Purchased (kg)', 'Processed (kg)', 'Sales (kg)', 'Available (kg)'],
        ...cutInventory.map((c) => [c.product, c.category, c.opening, c.purchased, c.processed, c.sales, c.available]),
      ];
    } else if (tab === 'Processing') {
      rows = [
        ['Batch ID', 'Date', 'Category', 'Units', 'Input (kg)', 'Output (kg)', 'Yield %', 'Operator'],
        ...processingHistory.map((p) => [p.id, p.date, p.category, p.units, p.inputKg, p.outputKg, p.yieldPct, p.operator]),
      ];
    } else {
      rows = [
        ['Invoice ID', 'Branch', 'Customer', 'Method', 'Bill Value', 'Collected', 'Status', 'Date'],
        ...transactions
          .filter((t) => inSelectedRange(t.createdIso))
          .map((t) => [t.invoiceId, t.branch || '', t.customer, t.method, t.billValue, t.collected, t.status, t.date]),
      ];
    }
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meatflow-${tab.toLowerCase()}-report-${formatTodayIST().replace(/\s+/g, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${tab} CSV report`);
  };

  return (
    <AppShell
      title="Reports & BI"
      headerRight={
        <div className="flex gap-sm">
          <button
            type="button"
            onClick={exportCsv}
            className="px-md py-xs rounded-sm border border-border bg-surface text-label-md font-label hover:bg-surface-muted"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              window.print();
              showToast('Print / PDF dialog opened');
            }}
            className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
          >
            Export PDF
          </button>
        </div>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Business Intelligence &amp; Reports
            </h1>
            <p className="text-body-sm text-on-surface-muted">
              Live D1 metrics across sales, collections, purchase orders, inventory, and processing batches
            </p>
          </div>
          <div className="flex flex-wrap gap-sm items-center">
            <CustomSelect
              ariaLabel="Report date range"
              size="sm"
              className="min-w-[140px]"
              value={range}
              onChange={(val) => setRange(val)}
              options={[
                { value: 'all', label: 'All Time' },
                { value: 'today', label: 'Today' },
                { value: '7d', label: 'Last 7 Days' },
                { value: 'month', label: 'This Month' },
              ]}
            />
            <div className="flex gap-xs p-xs rounded-sm bg-surface-muted border border-border">
              {['Sales', 'Financial', 'Inventory', 'Processing'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={
                    tab === t
                      ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                      : 'px-md py-xs rounded-xs text-on-surface-muted text-label-md font-label hover:text-on-surface'
                  }
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Recorded Revenue</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{formatINR(revenue)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Net Collections</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">{formatINR(collected)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Purchase Costs</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{formatINR(purchaseCosts)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Est. Gross Profit</span>
            <p className="font-display text-display-sm text-primary tabular-nums mt-xs">{formatINR(estProfit)}</p>
          </div>
        </section>

        {tab === 'Sales' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">Product-wise Sales Performance</h2>
                {topProducts.length === 0 ? (
                  <p className="text-body-sm text-on-surface-muted">
                    No product sales recorded in this range yet. Complete a POS bill to see product rankings.
                  </p>
                ) : (
                  <div className="flex flex-col gap-sm text-body-sm">
                    {topProducts.map((item, idx) => {
                      const colors = ['bg-primary', 'bg-warning', 'bg-info', 'bg-success', 'bg-primary', 'bg-info'];
                      const pct = Math.max(8, Math.round((item.revenue / maxProductRev) * 100));
                      return (
                        <div key={item.name}>
                          <div className="flex justify-between mb-xs">
                            <span>
                              {item.name} {item.weightKg > 0 ? `(${item.weightKg.toFixed(2)} kg)` : ''}
                            </span>
                            <span className="tabular-nums font-medium">{formatINR(item.revenue)}</span>
                          </div>
                          <div className="w-full h-2.5 bg-surface-muted rounded-full">
                            <div
                              className={`h-full ${colors[idx % colors.length]} rounded-full`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Channel &amp; Category Mix ({summary?.billsCount ?? activeSales.length} bills)
                </h2>
                <div className="grid grid-cols-2 gap-md text-body-sm">
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Retail Sales</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(channel.retail || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Wholesale / Hotel</span>
                    <p className="font-headline text-headline-md text-primary tabular-nums mt-xs">{formatINR(channel.wholesale || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Chicken Revenue</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(categorySplit.chicken || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Mutton Revenue</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(categorySplit.mutton || 0)}</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-surface border border-border rounded overflow-x-auto">
              <div className="px-lg py-md border-b border-border flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">Sales Invoices ({activeSales.filter((t) => inSelectedRange(t.createdIso || t.date)).length})</h2>
              </div>
              <table className="w-full text-left border-collapse text-body-sm">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Invoice ID</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Customer</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Method</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Bill Value</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Collected</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Status</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {activeSales.filter((t) => inSelectedRange(t.createdIso || t.date)).map((t) => (
                    <tr key={t.txnId} className="hover:bg-surface-muted">
                      <td className="px-md py-sm font-medium">{t.invoiceId}</td>
                      <td className="px-md py-sm">{t.customer}</td>
                      <td className="px-md py-sm">{t.method}</td>
                      <td className="px-md py-sm text-right">{formatINR(t.billValue)}</td>
                      <td className="px-md py-sm text-right text-success">{formatINR(t.collected)}</td>
                      <td className="px-md py-sm">{t.status}</td>
                      <td className="px-md py-sm text-on-surface-muted">{t.datetime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {tab === 'Financial' && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
            <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">P&amp;L &amp; Margin Breakdown</h2>
              <div className="flex flex-col gap-sm text-body-sm tabular-nums">
                <div className="flex justify-between py-xs border-b border-border">
                  <span className="text-on-surface-muted">Recorded Sales Revenue</span>
                  <span className="font-medium">{formatINR(revenue)}</span>
                </div>
                <div className="flex justify-between py-xs border-b border-border">
                  <span className="text-on-surface-muted">Estimated COGS (Sold Stock)</span>
                  <span className="font-medium">{formatINR(cogs)}</span>
                </div>
                <div className="flex justify-between py-xs border-b border-border">
                  <span className="text-on-surface-muted">Est. Gross Profit ({marginPct}%)</span>
                  <span className="font-headline text-primary">{formatINR(estProfit)}</span>
                </div>
                <div className="flex justify-between py-xs border-b border-border">
                  <span className="text-on-surface-muted">Total Supplier PO Purchases</span>
                  <span className="font-medium">{formatINR(purchaseCosts)}</span>
                </div>
                <div className="flex justify-between py-xs border-b border-border">
                  <span className="text-on-surface-muted">Pending Customer Receivables</span>
                  <span className="font-medium text-on-warning-soft">{formatINR(pendingReceivables)}</span>
                </div>
                <div className="flex justify-between py-xs">
                  <span className="text-on-surface-muted">Supplier Payables Due</span>
                  <span className="font-medium text-danger">{formatINR(totalPayable)}</span>
                </div>
              </div>
            </div>

            <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">Collections by Payment Method</h2>
              <div className="grid grid-cols-2 gap-md text-body-sm">
                {['UPI', 'Cash', 'Card', 'Credit'].map((m) => {
                  const fromApi = paymentBreakdown[m] ?? paymentBreakdown[m.toLowerCase()];
                  const fallbackAmt = transactions
                    .filter((t) => t.status !== 'Refunded' && t.method === m)
                    .reduce((acc, t) => acc + (m === 'Credit' ? Math.max(0, t.billValue - t.collected) : t.collected), 0);
                  const val = fromApi !== undefined ? Number(fromApi) : fallbackAmt;
                  return (
                    <div key={m} className="p-md rounded-sm bg-background border border-border">
                      <span className="text-label-sm text-on-surface-muted">{m}</span>
                      <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(val)}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {tab === 'Inventory' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">Cut Stock Levels (kg)</h2>
                <div className="flex flex-col gap-sm text-body-sm max-h-[360px] overflow-y-auto pr-xs">
                  {cutInventory.map((c) => (
                    <div key={c.id}>
                      <div className="flex justify-between mb-xs">
                        <span>{c.product}</span>
                        <span className="tabular-nums font-medium">{Number(c.available || 0).toFixed(2)} kg</span>
                      </div>
                      <div className="w-full h-2.5 bg-surface-muted rounded-full">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${Math.min(100, Math.round((Number(c.available || 0) / maxCutKg) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">Stock Valuation Summary</h2>
                <div className="grid grid-cols-2 gap-md text-body-sm">
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Live Livestock Value</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(summary?.livestockValue || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Cut Stock Cost Value</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(summary?.cutStockValue || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Cut Retail Potential</span>
                    <p className="font-headline text-headline-md text-primary tabular-nums mt-xs">{formatINR(summary?.cutRetailValue || 0)}</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Total Cut Stock / Low Cuts</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">
                      {Number(summary?.totalCutKg || 0).toFixed(1)} kg · {summary?.lowStockCount ?? 0} low
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-surface border border-border rounded overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Product</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Category</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Processed (+)</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Sales (-)</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Available</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Reorder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {cutInventory.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-muted">
                      <td className="px-md py-sm font-medium">{c.product}</td>
                      <td className="px-md py-sm">{c.category}</td>
                      <td className="px-md py-sm text-right text-success">+{Number(c.processed || 0).toFixed(2)} kg</td>
                      <td className="px-md py-sm text-right">{Number(c.sales || 0).toFixed(2)} kg</td>
                      <td className="px-md py-sm text-right font-medium">{Number(c.available || 0).toFixed(2)} kg</td>
                      <td className="px-md py-sm text-right text-on-surface-muted">{Number(c.reorder || 0).toFixed(2)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {tab === 'Processing' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Processing Yield Summary ({processingHistory.length} batches)
                </h2>
                <div className="grid grid-cols-2 gap-md text-body-sm">
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Processed Chickens</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{chickenUnits} units</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Avg Chicken Yield</span>
                    <p className="font-headline text-headline-md text-primary tabular-nums mt-xs">{avgChickenYield}%</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Processed Goats / Sheep</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{muttonUnits} units</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Avg Mutton Yield</span>
                    <p className="font-headline text-headline-md text-primary tabular-nums mt-xs">{avgMuttonYield}%</p>
                  </div>
                </div>
              </div>

              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">Live-to-Cut Weight Reconciliation</h2>
                <div className="grid grid-cols-3 gap-md text-body-sm">
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Input Live Weight</span>
                    <p className="font-headline text-headline-md tabular-nums mt-xs">{totalInputKg.toFixed(2)} kg</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Saleable Output</span>
                    <p className="font-headline text-headline-md text-success tabular-nums mt-xs">{totalOutputKg.toFixed(2)} kg</p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Waste &amp; Moisture</span>
                    <p className="font-headline text-headline-md text-on-warning-soft tabular-nums mt-xs">{totalWasteKg.toFixed(2)} kg</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-surface border border-border rounded overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Batch #</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Date</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Category</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Units</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Input (kg)</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Output (kg)</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted text-right">Yield %</th>
                    <th className="px-md py-sm text-label-sm text-on-surface-muted">Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {processingHistory.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-muted">
                      <td className="px-md py-sm font-medium">{p.id}</td>
                      <td className="px-md py-sm text-on-surface-muted">{p.date}</td>
                      <td className="px-md py-sm">{p.category}</td>
                      <td className="px-md py-sm text-right">{p.units}</td>
                      <td className="px-md py-sm text-right">{Number(p.inputKg || 0).toFixed(2)}</td>
                      <td className="px-md py-sm text-right text-success">{Number(p.outputKg || 0).toFixed(2)}</td>
                      <td className="px-md py-sm text-right font-medium text-primary">{Number(p.yieldPct || 0).toFixed(1)}%</td>
                      <td className="px-md py-sm">{p.operator}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
