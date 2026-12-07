import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function ReportsPage() {
  const { showToast, transactions, cutInventory, processingHistory, analytics, fetchAnalytics } =
    useMeatFlow();
  const [tab, setTab] = useState('Sales');
  const [range, setRange] = useState('all');

  useEffect(() => {
    fetchAnalytics({ range, branch: 'All' });
  }, [fetchAnalytics, range]);

  const summary = analytics?.summary;
  const activeSales = transactions.filter(
    (t) => t.status !== 'Refunded' && t.type !== 'Credit settlement' && t.type !== 'Advance Order'
  );
  const revenue = summary?.revenue ?? activeSales.reduce((acc, t) => acc + t.billValue, 0);
  const collected = summary?.collected ?? transactions.filter((t) => t.status !== 'Refunded').reduce((acc, t) => acc + t.collected, 0);
  const purchaseCosts = summary?.purchaseCosts ?? 0;
  const estProfit = summary?.estimatedProfit ?? 0;
  const topProducts = analytics?.topProducts || [];
  const maxProductRev = Math.max(1, ...topProducts.map((p) => p.revenue));
  const maxCutKg = Math.max(1, ...cutInventory.map((c) => Number(c.available || 0)), ...cutInventory.map((c) => Number(c.reorder || 0) * 2));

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

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              {tab === 'Inventory' ? 'Cut Stock Levels (kg)' : 'Product-wise Sales Performance'}
            </h2>
            {tab === 'Inventory' ? (
              <div className="flex flex-col gap-sm text-body-sm">
                {cutInventory.map((c) => (
                  <div key={c.id}>
                    <div className="flex justify-between mb-xs">
                      <span>{c.product}</span>
                      <span className="tabular-nums font-medium">{c.available.toFixed(2)} kg</span>
                    </div>
                    <div className="w-full h-2.5 bg-surface-muted rounded-full">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.min(100, Math.round((c.available / maxCutKg) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : topProducts.length === 0 ? (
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
        </section>
      </main>
    </AppShell>
  );
}
