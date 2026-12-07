import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calculator, LayoutDashboard, Package, Receipt } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { formatINR, isCategoryEnabled, useMeatFlow } from '../context/MeatFlowContext';

const WEIGHTS = [
  { label: '250g', value: 0.25 },
  { label: '500g', value: 0.5 },
  { label: '1 kg', value: 1.0 },
  { label: '2 kg', value: 2.0 },
];

function computeNextInvoiceId(transactions = []) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  let maxNum = 0;
  for (const t of transactions) {
    const raw = String(t.invoiceId || '');
    if (!raw.startsWith(prefix)) continue;
    const n = Number.parseInt(raw.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export default function MobileQuickPOSPage() {
  const { shop, catalog, cutInventory, marketRates, completePosSale, transactions } = useMeatFlow();

  const enabledTabs = useMemo(() => {
    const list = [
      ...(isCategoryEnabled(shop.categories, 'Chicken') && (catalog.chicken || []).length > 0 ? ['Chicken'] : []),
      ...(isCategoryEnabled(shop.categories, 'Mutton') && (catalog.mutton || []).length > 0 ? ['Mutton'] : []),
      ...(isCategoryEnabled(shop.categories, 'Seafood') && (catalog.seafood || []).length > 0 ? ['Seafood'] : []),
      ...(isCategoryEnabled(shop.categories, 'Pork') && (catalog.pork || []).length > 0 ? ['Pork'] : []),
      ...(isCategoryEnabled(shop.categories, 'Beef') && (catalog.beef || []).length > 0 ? ['Beef'] : []),
      ...((catalog.other || []).length > 0 ? ['Other'] : []),
      'Livestock',
    ];
    return list;
  }, [shop.categories, catalog]);

  const [tab, setTab] = useState(enabledTabs[0] || 'Chicken');
  const activeTab = enabledTabs.includes(tab) ? tab : enabledTabs[0] || 'Livestock';

  const getTabProducts = (tabName) => {
    if (tabName === 'Chicken') return catalog.chicken || [];
    if (tabName === 'Mutton') return catalog.mutton || [];
    if (tabName === 'Seafood') return catalog.seafood || [];
    if (tabName === 'Pork') return catalog.pork || [];
    if (tabName === 'Beef') return catalog.beef || [];
    if (tabName === 'Other') return catalog.other || [];
    const liveChickenRate =
      marketRates.find((r) => r.product.toLowerCase().includes('live chicken'))?.shopRetail || 200;
    const liveGoatRate =
      marketRates.find((r) => r.product.toLowerCase().includes('live goat'))?.shopRetail || 460;
    return [
      { id: 'ls1', name: 'Live Chicken', retail: liveChickenRate, image: '/images/live-chicken.jpg' },
      { id: 'ls2', name: 'Live Goat', retail: liveGoatRate, image: '/images/live-goat.jpg' },
    ];
  };

  const tabProducts = getTabProducts(activeTab);

  const [selectedCut, setSelectedCut] = useState(null);
  const [weight, setWeight] = useState(0.5);
  const [submitting, setSubmitting] = useState(false);
  const [completedInvoiceId, setCompletedInvoiceId] = useState(null);

  useEffect(() => {
    if (!selectedCut && tabProducts.length > 0) {
      const first = tabProducts[0];
      setSelectedCut({
        name: first.name,
        rate: Number(first.retail || 0),
        unit: first.unit || 'kg',
        stockKg: Number(first.stockKg ?? 0),
        image: first.image || '/images/chicken-curry-cut.jpg',
      });
    }
  }, [selectedCut, tabProducts]);

  const activeCut = selectedCut || {
    name: tabProducts[0]?.name || 'Custom Cut',
    rate: Number(tabProducts[0]?.retail || 280),
    unit: tabProducts[0]?.unit || 'kg',
    stockKg: Number(tabProducts[0]?.stockKg ?? 0),
    image: tabProducts[0]?.image || '/images/chicken-curry-cut.jpg',
  };

  const totalCutKg = cutInventory.reduce((acc, c) => acc + Number(c.available || 0), 0);
  const lowCount = cutInventory.filter((c) => Number(c.available || 0) <= Number(c.reorder || 0)).length;
  const lineTotal = Math.round(activeCut.rate * weight);
  const invoiceId = useMemo(() => computeNextInvoiceId(transactions), [transactions]);
  const liveSales = transactions.filter((t) => t.status !== 'Refunded' && t.type !== 'Credit settlement');
  const liveMobileRev = liveSales.reduce((acc, t) => acc + Number(t.billValue || 0), 0);

  const handleComplete = async () => {
    if (submitting) return;
    setSubmitting(true);
    const targetInv = invoiceId;
    try {
      await completePosSale({
        invoiceId: targetInv,
        customerName: 'Walk-in Customer (Mobile)',
        items: [
          {
            id: `mob-${Date.now()}`,
            name: activeCut.name,
            weight,
            rate: activeCut.rate,
            unit: activeCut.unit,
            isLivestock: activeTab === 'Livestock',
            units: activeTab === 'Livestock' || activeCut.unit === 'tray' ? Math.max(1, Math.round(weight)) : 0,
          },
        ],
        grandTotal: lineTotal,
        amountReceived: lineTotal,
        paymentMode: 'UPI',
      });
      setCompletedInvoiceId(targetInv);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-muted px-sm sm:px-lg py-md sm:py-lg flex flex-col items-center justify-start gap-md">
      <div className="w-full max-w-[390px] flex items-center justify-between px-xs">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-xs text-label-md font-label text-on-surface-muted hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Desktop ERP</span>
        </Link>
        <span className="text-label-sm text-on-surface-muted">Mobile Preview · 390px</span>
      </div>

      <div className="w-full max-w-[390px] min-h-[calc(100vh-5rem)] sm:min-h-[780px] flex flex-col bg-background border border-border rounded-lg overflow-hidden shadow-md">
        <header className="sticky top-0 z-20 h-14 bg-surface border-b border-border px-lg flex items-center justify-between">
          <BrandLogo
            className="w-8 h-8 shrink-0"
            showWordmark
            subtitle={`${shop.name || 'MeatFlow'} · ${shop.city || shop.state || 'Counter'}`}
          />
          <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label truncate max-w-[120px]">
            {shop.branch || 'Main Counter'}
          </span>
        </header>

        <main className="flex-1 p-lg flex flex-col gap-lg">
          <section className="grid grid-cols-2 gap-sm">
            <div className="bg-surface border border-border rounded p-md">
              <span className="text-label-sm text-on-surface-muted">Recorded Revenue</span>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-xs">{formatINR(liveMobileRev)}</p>
              <span className="text-label-sm text-on-success-soft">{liveSales.length} bills</span>
            </div>
            <div className="bg-surface border border-border rounded p-md">
              <span className="text-label-sm text-on-surface-muted">Available Stock</span>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-xs">
                {totalCutKg.toFixed(2)} kg
              </p>
              <span className="text-label-sm text-on-warning-soft">{lowCount} cuts low stock</span>
            </div>
          </section>

          <section className="bg-surface border border-border rounded p-lg flex flex-col gap-md">
            <div className="flex items-center justify-between">
              <h1 className="font-headline text-headline-sm text-on-surface">Quick POS Billing</h1>
              <span className="font-mono text-mono-sm text-on-surface-muted">#{invoiceId}</span>
            </div>

            <div className="grid grid-cols-3 gap-xs p-xs rounded-sm bg-surface-muted border border-border text-center">
              {enabledTabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTab(t);
                    setCompletedInvoiceId(null);
                    const nextList = getTabProducts(t);
                    const next = nextList[0];
                    if (next) {
                      setSelectedCut({
                        name: next.name,
                        rate: Number(next.retail || 0),
                        unit: next.unit || 'kg',
                        stockKg: Number(next.stockKg ?? 0),
                        image: next.image || '/images/chicken-curry-cut.jpg',
                      });
                    }
                  }}
                  className={
                    activeTab === t
                      ? 'py-xs rounded-xs bg-surface text-primary text-label-sm font-label shadow-sm'
                      : 'py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                  }
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-sm">
              {tabProducts.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedCut({
                      name: p.name,
                      rate: Number(p.retail || 0),
                      unit: p.unit || 'kg',
                      stockKg: Number(p.stockKg ?? 0),
                      image: p.image || '/images/chicken-curry-cut.jpg',
                    });
                    setCompletedInvoiceId(null);
                  }}
                  className={`text-left p-sm rounded-sm border bg-background flex flex-col gap-xs ${
                    activeCut.name === p.name ? 'border-primary bg-primary-soft/50' : 'border-border'
                  }`}
                >
                  {p.image && (
                    <img
                      src={p.image}
                      alt={p.name}
                      className="w-full h-20 rounded-xs object-cover border border-border bg-surface"
                    />
                  )}
                  <span className="text-label-md text-on-surface block truncate">{p.name}</span>
                  <span className="text-label-lg font-headline text-primary tabular-nums">
                    ₹{p.retail}/{p.unit === 'tray' ? 'tray' : 'kg'}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-xs">
              {WEIGHTS.map((w) => (
                <button
                  key={w.label}
                  type="button"
                  onClick={() => {
                    setWeight(w.value);
                    setCompletedInvoiceId(null);
                  }}
                  className={
                    weight === w.value
                      ? 'py-xs rounded-xs border border-primary bg-primary-soft text-on-primary-soft text-label-sm font-label'
                      : 'py-xs rounded-xs border border-border text-label-sm'
                  }
                >
                  {w.label}
                </button>
              ))}
            </div>

            <div className="p-md rounded-sm bg-background border border-border flex items-center justify-between gap-sm text-body-sm">
              <div className="flex items-center gap-sm min-w-0">
                {activeCut.image && (
                  <img
                    src={activeCut.image}
                    alt={activeCut.name}
                    className="w-10 h-10 rounded-xs object-cover border border-border shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-medium text-on-surface truncate">{activeCut.name}</p>
                  <p className="text-on-surface-muted tabular-nums">
                    {weight.toFixed(2)} {activeCut.unit === 'tray' ? 'tray' : 'kg'} @ ₹{activeCut.rate}/{activeCut.unit === 'tray' ? 'tray' : 'kg'}
                  </p>
                </div>
              </div>
              <span className="font-headline text-headline-sm text-primary tabular-nums shrink-0">
                {formatINR(lineTotal)}
              </span>
            </div>

            {activeTab !== 'Livestock' && activeCut.stockKg <= 0 && (
              <p className="text-center text-label-sm text-on-warning-soft bg-warning-soft/50 rounded-xs py-xs px-sm">
                Warning: 0 stock on hand — billing will proceed and clamp at 0.
              </p>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleComplete}
              className="w-full py-md px-lg rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark disabled:opacity-60"
            >
              {submitting ? 'Completing...' : `Complete UPI / Cash · ${formatINR(lineTotal)}`}
            </button>

            {completedInvoiceId && (
              <p className="text-center text-body-sm text-on-success-soft font-medium">
                Invoice #{completedInvoiceId} completed!
              </p>
            )}
          </section>
        </main>

        <nav
          aria-label="Mobile navigation"
          className="sticky bottom-0 z-20 h-14 bg-surface border-t border-border grid grid-cols-4 text-center"
        >
          <Link to="/dashboard" className="flex flex-col items-center justify-center text-on-surface-muted">
            <LayoutDashboard className="w-4 h-4" />
            <span className="text-label-sm">Home</span>
          </Link>
          <Link to="/mobile-pos" className="flex flex-col items-center justify-center text-primary">
            <Calculator className="w-4 h-4" />
            <span className="text-label-sm font-label">POS</span>
          </Link>
          <Link to="/cut-inventory" className="flex flex-col items-center justify-center text-on-surface-muted">
            <Package className="w-4 h-4" />
            <span className="text-label-sm">Stock</span>
          </Link>
          <Link to="/transactions" className="flex flex-col items-center justify-center text-on-surface-muted">
            <Receipt className="w-4 h-4" />
            <span className="text-label-sm">Bills</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
