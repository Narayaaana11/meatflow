import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import MobileQuickPOSPage from './MobileQuickPOSPage';
import { formatINR, formatTodayIST, isCategoryEnabled, useMeatFlow } from '../context/MeatFlowContext';
import {
  generateQrDataUrl,
  printPrePaymentQrSlip,
  printThermalReceipt,
  shareReceiptWhatsApp,
} from '../lib/printReceipt';

const WEIGHT_PRESETS = [
  { label: '250g', value: 0.25 },
  { label: '500g', value: 0.5 },
  { label: '750g', value: 0.75 },
  { label: '1 kg', value: 1.0 },
  { label: '1.5 kg', value: 1.5 },
  { label: '2 kg', value: 2.0 },
];

const BASE_LIVESTOCK_TYPES = [
  { name: 'Live Chicken', defaultRate: 200, category: 'Chicken' },
  { name: 'Live Goat', defaultRate: 460, category: 'Goat' },
  { name: 'Live Sheep', defaultRate: 440, category: 'Sheep' },
  { name: 'Live Duck', defaultRate: 280, category: 'Duck' },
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

export default function SmartPOSPage() {
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e) => setIsMobileViewport(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  if (isMobileViewport) {
    return <MobileQuickPOSPage />;
  }

  return <DesktopSmartPOSPage />;
}

function DesktopSmartPOSPage() {
  const {
    shop,
    catalog,
    livestock,
    marketRates,
    customers,
    addCustomer,
    transactions,
    completePosSale,
    createUpiQrIntent,
    pendingUpiBills,
    setPendingUpiBills,
    checkUpiQrStatus,
    simulateUpiQrPaid,
    finalizePaidUpiBill,
    heldBills,
    saveHeldBill,
    deleteHeldBill,
    posPreload,
    setPosPreload,
    showToast,
  } = useMeatFlow();

  const livestockTypes = useMemo(
    () =>
      BASE_LIVESTOCK_TYPES.map((lt) => {
        const mr = marketRates.find(
          (r) => r.product.toLowerCase() === lt.name.toLowerCase() || r.product.toLowerCase().includes(lt.name.toLowerCase())
        );
        return {
          ...lt,
          rate: Number(mr?.shopRetail || mr?.marketRef || lt.defaultRate),
        };
      }),
    [marketRates]
  );

  const [tab, setTab] = useState('chicken');
  const [search, setSearch] = useState('');
  const [quickWeight, setQuickWeight] = useState(0.5);
  const [priceTier, setPriceTier] = useState('retail');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [selectedCustomer, setSelectedCustomer] = useState('Walk-in Customer');
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [activeHeldBillId, setActiveHeldBillId] = useState(null);
  const [heldDropdownOpen, setHeldDropdownOpen] = useState(false);

  const [cart, setCart] = useState([]);

  const [selectedLivestockType, setSelectedLivestockType] = useState(livestockTypes[0]);
  const [checkedAnimals, setCheckedAnimals] = useState([]);
  const [lsUnits, setLsUnits] = useState(1);
  const [lsWeight, setLsWeight] = useState(2.0);
  const [lsRate, setLsRate] = useState(livestockTypes[0].rate);
  const [skipStockDeduction, setSkipStockDeduction] = useState(false);
  const [linkedOrderId, setLinkedOrderId] = useState(null);

  const [successReceipt, setSuccessReceipt] = useState(null);
  const [activeUpiModal, setActiveUpiModal] = useState(null);
  const [upiUtrInput, setUpiUtrInput] = useState('');
  const [upiBusy, setUpiBusy] = useState(false);

  useEffect(() => {
    if (!activeUpiModal) return;
    const stillPending = (pendingUpiBills || []).some((b) => b.intent.id === activeUpiModal.intent.id);
    if (!stillPending) {
      setActiveUpiModal(null);
      setUpiUtrInput('');
    }
  }, [pendingUpiBills, activeUpiModal]);
  const [showAddCustModal, setShowAddCustModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');

  const invoiceId = useMemo(() => computeNextInvoiceId(transactions), [transactions]);

  const subtotal = cart.reduce((acc, i) => acc + Math.round(i.weight * i.rate), 0);
  const grandTotal = Math.max(0, subtotal - (Number(discount) || 0));
  const [amountReceived, setAmountReceived] = useState(0);

  useEffect(() => {
    if (paymentMode !== 'Credit') {
      setAmountReceived(grandTotal);
    }
  }, [grandTotal, paymentMode]);

  useEffect(() => {
    if (posPreload) {
      const matchedCust = customers.find(
        (c) => c.name.trim().toLowerCase() === String(posPreload.customer || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()
      );
      setSelectedCustomer(
        matchedCust
          ? matchedCust.category === 'Wholesale'
            ? `${matchedCust.name} (Wholesale)`
            : `${matchedCust.name} (${matchedCust.mobile})`
          : posPreload.customer || 'Walk-in Customer'
      );
      const allCuts = [
        ...(catalog.chicken || []),
        ...(catalog.mutton || []),
        ...(catalog.seafood || []),
        ...(catalog.pork || []),
        ...(catalog.beef || []),
        ...(catalog.other || []),
      ];
      const parsedCart = [];
      const parts = String(posPreload.items || '').split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const m = part.match(/^(.+?)\s*\((\d+(?:\.\d+)?)\s*(kg|tray)\)$/i);
        if (!m) continue;
        const cutName = m[1].trim();
        const qty = Number(m[2]);
        const unit = m[3].toLowerCase();
        const matchedCut = allCuts.find((c) => c.name.toLowerCase() === cutName.toLowerCase());
        if (matchedCut && qty > 0) {
          parsedCart.push({
            id: `ord-${matchedCut.id}-${Date.now()}-${parsedCart.length}`,
            name: matchedCut.name,
            weight: qty,
            rate: Number(matchedCut.wholesale || matchedCut.retail || 0),
            unit: matchedCut.unit || unit,
            stockKg: Number(matchedCut.stockKg ?? 0),
            isLivestock: false,
            units: unit === 'tray' ? Math.max(1, Math.round(qty)) : 0,
          });
        }
      }

      if (parsedCart.length > 0 && Number(posPreload.total || 0) > 0) {
        const parsedSubtotal = parsedCart.reduce((acc, item) => acc + Math.round(item.weight * item.rate), 0);
        const targetBalance = Number(posPreload.balance ?? posPreload.total ?? 0);
        const effectiveDiscount = Math.max(0, parsedSubtotal - targetBalance);
        setCart(parsedCart);
        setDiscount(effectiveDiscount);
        setNotes(
          posPreload.advance > 0
            ? `Order ${posPreload.id} · Advance ₹${posPreload.advance} already paid`
            : `Order ${posPreload.id}`
        );
        setSkipStockDeduction(false);
        showToast(`Loaded ${posPreload.id} (${parsedCart.length} cuts, balance ${formatINR(targetBalance)})`);
      } else {
        setCart([
          {
            id: `ord-${Date.now()}`,
            name: posPreload.items,
            weight: 1,
            rate: posPreload.balance,
            isLivestock: false,
            units: 0,
          },
        ]);
        setDiscount(0);
        setSkipStockDeduction(true);
        showToast(`Loaded ${posPreload.id} into POS`);
      }
      setLinkedOrderId(posPreload.id);
      setPosPreload(null);
    }
  }, [posPreload, customers, setPosPreload, showToast]);

  const remainingBalance = Math.max(0, grandTotal - (Number(amountReceived) || 0));

  const availableLiveAnimals = livestock.filter(
    (a) => a.status === 'Available' && a.category === selectedLivestockType.category
  );

  const toggleAnimal = (animal) => {
    const nextIds = checkedAnimals.includes(animal.id)
      ? checkedAnimals.filter((id) => id !== animal.id)
      : [...checkedAnimals, animal.id];
    setCheckedAnimals(nextIds);
    const chosen = availableLiveAnimals.filter((a) => nextIds.includes(a.id));
    setLsUnits(chosen.length || 1);
    setLsWeight(+chosen.reduce((acc, a) => acc + a.weight, 0).toFixed(2));
  };

  const getItemRate = (item) =>
    priceTier === 'bulk'
      ? item.bulk ?? Math.max(0, item.wholesale - 15)
      : priceTier === 'wholesale'
      ? item.wholesale
      : item.retail;

  const addCutToCart = (item) => {
    const rate = getItemRate(item);
    const isTray = item.unit === 'tray';
    const w = isTray ? Math.max(1, Math.round(Number(quickWeight) || 1)) : Number(quickWeight) || 0.5;
    setCart((prev) => [
      ...prev,
      {
        id: `${item.id}-${Date.now()}`,
        name: item.name,
        weight: w,
        rate,
        unit: item.unit || 'kg',
        stockKg: Number(item.stockKg ?? 0),
        isLivestock: false,
        units: isTray ? w : 0,
      },
    ]);
  };

  const addLivestockToCart = () => {
    setCart((prev) => [
      ...prev,
      {
        id: `ls-${Date.now()}`,
        name: selectedLivestockType.name,
        weight: Number(lsWeight) || 1,
        rate: Number(lsRate) || selectedLivestockType.rate || 200,
        isLivestock: true,
        units: Number(lsUnits) || 1,
        animalIds: checkedAnimals.filter((id) =>
          availableLiveAnimals.some((a) => a.id === id)
        ),
      },
    ]);
  };

  const handleCompleteSale = async (channel) => {
    if (cart.length === 0) {
      showToast('Add at least one item to complete a bill');
      return;
    }

    const cartAnimalIds = Array.from(
      new Set(cart.flatMap((c) => (c.isLivestock && Array.isArray(c.animalIds) ? c.animalIds : [])))
    );

    if (paymentMode === 'UPI' && grandTotal > 0) {
      setUpiBusy(true);
      try {
        const res = await createUpiQrIntent({
          customerName: selectedCustomer,
          items: cart,
          grandTotal,
          discount: Number(discount) || 0,
          notes,
          animalIds: cartAnimalIds,
        });
        const qrDataUrl = await generateQrDataUrl(res.upiUri, 240);
        const pendingBill = {
          intent: res.intent,
          upiUri: res.upiUri,
          qrDataUrl,
          usingFallbackVpa: res.usingFallbackVpa,
          items: cart,
          discount: Number(discount) || 0,
          notes,
          customerName: selectedCustomer,
          grandTotal,
          linkedOrderId,
        };
        setPendingUpiBills((prev) => [...prev, pendingBill]);
        setActiveUpiModal(pendingBill);
        if (channel === 'print') {
          await printPrePaymentQrSlip({ shop, intent: res.intent, qrDataUrl });
        }
        // Clear active cart immediately so counter can bill the next customer right away
        setCart([]);
        setCheckedAnimals([]);
        setDiscount(0);
        setNotes('');
        setSkipStockDeduction(false);
        setLinkedOrderId(null);
        setActiveHeldBillId(null);
        setSelectedCustomer('Walk-in Customer');
        showToast(
          `UPI QR (${res.intent.id}) ready — scan to pay`
        );
        return res;
      } catch (err) {
        showToast(err?.message || 'Failed to generate UPI QR slip');
        return null;
      } finally {
        setUpiBusy(false);
      }
    }

    const received = Number(amountReceived) || 0;
    const res = await completePosSale({
      invoiceId,
      customerName: selectedCustomer,
      items: cart,
      grandTotal,
      amountReceived: received,
      paymentMode,
      discount: Number(discount) || 0,
      notes,
      animalIds: cartAnimalIds,
      skipStockDeduction,
      linkedOrderId,
      heldBillId: activeHeldBillId,
      sendToCutterQueue: false,
    });
    const receiptSnapshot = {
      shop,
      invoiceId: res?.invoiceId || invoiceId,
      customerName: selectedCustomer,
      items: cart,
      discount: Number(discount) || 0,
      total: grandTotal,
      grandTotal,
      paid: received,
      amountReceived: received,
      pending: remainingBalance,
      mode: paymentMode,
      paymentMode,
      channel,
    };
    setActiveHeldBillId(null);
    setSuccessReceipt(receiptSnapshot);
    if (channel === 'print') {
      await printThermalReceipt(receiptSnapshot);
    } else if (channel === 'whatsapp') {
      shareReceiptWhatsApp(receiptSnapshot);
    }
    return res;
  };

  const resetForNewBill = () => {
    setSuccessReceipt(null);
    setCart([]);
    setCheckedAnimals([]);
    setDiscount(0);
    setNotes('');
    setSkipStockDeduction(false);
    setLinkedOrderId(null);
    setActiveHeldBillId(null);
  };

  const enabledPosTabs = [
    ...(isCategoryEnabled(shop.categories, 'Chicken') ? [{ id: 'chicken', label: 'Chicken' }] : []),
    ...(isCategoryEnabled(shop.categories, 'Mutton') ? [{ id: 'mutton', label: 'Mutton' }] : []),
    ...(isCategoryEnabled(shop.categories, 'Seafood') ? [{ id: 'seafood', label: 'Seafood' }] : []),
    ...(isCategoryEnabled(shop.categories, 'Pork') ? [{ id: 'pork', label: 'Pork' }] : []),
    ...(isCategoryEnabled(shop.categories, 'Beef') ? [{ id: 'beef', label: 'Beef' }] : []),
    ...(!shop.operations || shop.operations.includes('Livestock sales')
      ? [{ id: 'livestock', label: 'Livestock' }]
      : []),
    { id: 'other', label: 'Other' },
    { id: 'all', label: 'All Cuts' },
  ];

  const allCatalogItems = [
    ...(isCategoryEnabled(shop.categories, 'Chicken') ? catalog.chicken || [] : []),
    ...(isCategoryEnabled(shop.categories, 'Mutton') ? catalog.mutton || [] : []),
    ...(isCategoryEnabled(shop.categories, 'Seafood') ? catalog.seafood || [] : []),
    ...(isCategoryEnabled(shop.categories, 'Pork') ? catalog.pork || [] : []),
    ...(isCategoryEnabled(shop.categories, 'Beef') ? catalog.beef || [] : []),
    ...(catalog.other || []),
  ];

  const activeTab = enabledPosTabs.some((t) => t.id === tab)
    ? tab
    : enabledPosTabs[0]?.id || 'all';

  const products = (activeTab === 'all' ? allCatalogItems : catalog[activeTab] || []).filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell
      headerRight={
        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={resetForNewBill}
            className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary hover:bg-primary-dark transition-colors duration-state-change shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="font-label text-label-md hidden sm:inline">New bill</span>
          </button>
        </div>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl grid grid-cols-1 lg:grid-cols-12 gap-lg items-start overflow-x-hidden pb-24 lg:pb-xl">
        {/* LEFT SECTION (5 Cols): Product Search, Category Tabs, Cuts / Livestock Mode */}
        <section className="lg:col-span-5 bg-surface border border-border rounded p-lg flex flex-col gap-md">
          <div className="flex items-center justify-between gap-sm">
            <h1 className="font-headline text-headline-md text-on-surface">Smart POS Billing</h1>
            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface-muted text-on-surface-muted text-label-sm font-label">
              {shop.branch || 'Main Counter'}
            </span>
          </div>

          <div className="relative flex items-center">
            <span aria-hidden="true" className="absolute left-md text-on-surface-muted pointer-events-none">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chicken, mutton, or live animals..."
              className="w-full pl-2xl pr-md py-sm rounded-sm border border-border bg-background text-body-md text-on-surface placeholder:text-on-surface-muted focus:bg-surface focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border" role="tablist">
            {enabledPosTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                onClick={() => setTab(t.id)}
                className={
                  activeTab === t.id
                    ? 'flex-1 min-w-[70px] py-xs px-xs rounded-xs bg-surface text-primary text-label-md font-label shadow-sm text-center whitespace-nowrap'
                    : 'flex-1 min-w-[70px] py-xs px-xs rounded-xs text-on-surface-muted hover:text-on-surface text-label-md font-label text-center whitespace-nowrap'
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab !== 'livestock' ? (
            <>
              <div className="flex flex-col gap-xs p-md rounded-sm bg-background border border-border">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface-muted">Quick weight for next tap</span>
                  <div className="flex items-center gap-xs">
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      value={quickWeight}
                      onChange={(e) => setQuickWeight(e.target.value)}
                      className="w-20 px-sm py-xs rounded-xs border border-border bg-surface text-body-sm text-on-surface tabular-nums text-right"
                    />
                    <span className="text-label-sm text-on-surface-muted">kg</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-xs">
                  {WEIGHT_PRESETS.map((w) => (
                    <button
                      key={w.label}
                      type="button"
                      onClick={() => setQuickWeight(w.value)}
                      className={
                        quickWeight === w.value
                          ? 'py-xs rounded-xs border border-primary bg-primary-soft text-label-sm font-label text-on-primary-soft'
                          : 'py-xs rounded-xs border border-border bg-surface text-label-sm font-label text-on-surface hover:border-primary'
                      }
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                {products.map((p) => {
                  const rate = getItemRate(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addCutToCart(p)}
                      className="text-left p-sm rounded-sm border border-border bg-background hover:border-primary hover:bg-primary-soft transition-colors duration-state-change flex items-center gap-sm"
                    >
                      {p.image && (
                        <img
                          src={p.image}
                          alt={p.name}
                          className="w-14 h-14 rounded-xs object-cover border border-border bg-surface shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-xs">
                        <div className="flex items-start justify-between gap-xs w-full">
                          <span className="text-label-md font-label text-on-surface leading-snug line-clamp-2">
                            {p.name}
                          </span>
                          {p.low && (
                            <span className="px-xs py-0.5 rounded-full bg-warning-soft text-on-warning-soft text-label-sm shrink-0">
                              Low
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between w-full">
                          <span className="text-headline-sm font-headline text-primary tabular-nums">
                            ₹{rate}/{p.unit === 'tray' ? 'tray' : 'kg'}
                          </span>
                          <span className="text-label-sm text-on-surface-muted tabular-nums">{p.unitLabel}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-md p-md rounded-sm bg-background border border-border">
              <div className="flex items-center justify-between">
                <span className="text-label-lg font-label text-on-surface">Live Animal Billing Mode</span>
                <span className="px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
                  Units + kg separate
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-xs">
                {livestockTypes.map((lt) => (
                  <button
                    key={lt.name}
                    type="button"
                    onClick={() => {
                      setSelectedLivestockType(lt);
                      setLsRate(lt.rate);
                      const matching = livestock.filter(
                        (a) => a.status === 'Available' && a.category === lt.category
                      );
                      if (matching.length > 0) {
                        setCheckedAnimals([matching[0].id]);
                        setLsUnits(1);
                        setLsWeight(matching[0].weight);
                      } else {
                        setCheckedAnimals([]);
                      }
                    }}
                    className={
                      selectedLivestockType.name === lt.name
                        ? 'py-sm px-sm rounded-xs border border-primary bg-primary-soft text-on-primary-soft text-label-md font-label'
                        : 'py-sm px-sm rounded-xs border border-border bg-surface text-on-surface text-label-md font-label'
                    }
                  >
                    {lt.name}
                    <br />
                    <span className="text-label-sm tabular-nums">₹{lt.rate}/kg</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <span className="text-label-md text-on-surface-muted">
                    Select animals ({availableLiveAnimals.length} available)
                  </span>
                  {availableLiveAnimals.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const n = Math.min(availableLiveAnimals.length, Math.max(1, Number(lsUnits) || 1));
                        const picked = availableLiveAnimals.slice(0, n);
                        setCheckedAnimals(picked.map((a) => a.id));
                        setLsUnits(picked.length);
                        setLsWeight(+picked.reduce((acc, a) => acc + Number(a.weight || 0), 0).toFixed(2));
                      }}
                      className="px-sm py-0.5 rounded-xs border border-primary text-primary text-label-sm font-label hover:bg-primary-soft"
                    >
                      Quick-select {Math.min(availableLiveAnimals.length, Math.max(1, Number(lsUnits) || 1))} unit(s)
                    </button>
                  )}
                </div>
                {availableLiveAnimals.length === 0 ? (
                  <p className="text-body-sm text-on-warning-soft bg-warning-soft/40 border border-border rounded-xs p-sm">
                    No live {selectedLivestockType.category.toLowerCase()} units in stock — billing will warn and proceed without unit deduction.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-xs text-body-sm max-h-40 overflow-y-auto pr-xs">
                    {availableLiveAnimals.map((animal) => (
                      <label
                        key={animal.id}
                        className="flex items-center justify-between p-sm rounded-xs border border-border bg-surface cursor-pointer"
                      >
                        <span className="flex items-center gap-xs">
                          <input
                            type="checkbox"
                            checked={checkedAnimals.includes(animal.id)}
                            onChange={() => toggleAnimal(animal)}
                            className="rounded-xs text-primary focus:ring-primary"
                          />
                          <span className="font-mono text-mono-sm">{animal.shortId}</span>
                        </span>
                        <span className="tabular-nums text-on-surface-muted">{animal.weight.toFixed(2)} kg</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface-muted">Animals (Units)</span>
                  <input
                    type="number"
                    min="1"
                    value={lsUnits}
                    onChange={(e) => setLsUnits(e.target.value)}
                    className="px-sm py-xs rounded-xs border border-border bg-surface text-body-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface-muted">Combined Weight (kg)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    value={lsWeight}
                    onChange={(e) => setLsWeight(e.target.value)}
                    className="px-sm py-xs rounded-xs border border-border bg-surface text-body-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface-muted">Rate (₹/kg)</span>
                  <input
                    type="number"
                    min="1"
                    value={lsRate}
                    onChange={(e) => setLsRate(e.target.value)}
                    className="px-sm py-xs rounded-xs border border-border bg-surface text-body-md tabular-nums"
                  />
                </label>
              </div>

              <div className="p-md rounded-sm bg-primary-soft border border-primary/30 flex flex-wrap items-center justify-between gap-sm">
                <span className="text-label-md font-label text-on-primary-soft tabular-nums">
                  {Number(lsUnits) || 1} Units | {(Number(lsWeight) || 0).toFixed(2)} kg | ₹{Number(lsRate) || 0}/kg |{' '}
                  {formatINR((Number(lsWeight) || 0) * (Number(lsRate) || 0))}
                </span>
                <button
                  type="button"
                  onClick={addLivestockToCart}
                  className="px-md py-xs rounded-xs bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
                >
                  Add to bill
                </button>
              </div>
            </div>
          )}
        </section>

        {/* CENTER SECTION (4 Cols): Current Invoice & Cart Items */}
        <section className="lg:col-span-4 bg-surface border border-border rounded p-lg flex flex-col gap-md">
          <div className="flex items-center justify-between gap-sm pb-md border-b border-border">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Current Invoice</h2>
              <span className="font-mono text-mono-sm text-on-surface-muted">
                #{invoiceId}
                {linkedOrderId ? ` · From ${linkedOrderId}` : ''}
              </span>
            </div>
            <div className="relative flex items-center gap-xs">
              <button
                type="button"
                onClick={async () => {
                  if (cart.length === 0) return;
                  await saveHeldBill({
                    label: `Hold · ${selectedCustomer}`,
                    customerName: selectedCustomer,
                    priceTier,
                    items: cart,
                    discount: Number(discount) || 0,
                    notes,
                  });
                  setCart([]);
                  setCheckedAnimals([]);
                  setActiveHeldBillId(null);
                }}
                className="px-sm py-xs rounded-xs border border-border bg-surface text-label-sm font-label text-on-surface hover:bg-surface-muted"
              >
                Hold bill
              </button>
              <button
                type="button"
                onClick={() => {
                  if (heldBills.length === 0) return;
                  if (heldBills.length === 1) {
                    const first = heldBills[0];
                    setCart(first.items || []);
                    setSelectedCustomer(first.customerName || 'Walk-in Customer');
                    setDiscount(first.discount || 0);
                    setNotes(first.notes || '');
                    setActiveHeldBillId(first.id);
                    showToast(`Retrieved held bill (${first.label})`);
                  } else {
                    setHeldDropdownOpen((v) => !v);
                  }
                }}
                className="px-sm py-xs rounded-xs border border-border bg-surface-muted text-label-sm font-label text-on-surface hover:bg-border tabular-nums"
              >
                Held ({heldBills.length})
              </button>
              {heldDropdownOpen && heldBills.length > 0 && (
                <div className="absolute right-0 top-full mt-xs w-64 bg-surface border border-border rounded shadow-lg py-xs z-30">
                  {heldBills.map((hb) => (
                    <div
                      key={hb.id}
                      className="flex items-center justify-between gap-xs px-sm py-xs hover:bg-surface-muted"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCart(hb.items || []);
                          setSelectedCustomer(hb.customerName || 'Walk-in Customer');
                          setDiscount(hb.discount || 0);
                          setNotes(hb.notes || '');
                          setActiveHeldBillId(hb.id);
                          setHeldDropdownOpen(false);
                          showToast(`Retrieved ${hb.label}`);
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <p className="text-label-sm text-on-surface truncate">{hb.label}</p>
                        <p className="text-label-sm text-on-surface-muted">
                          {(hb.items || []).length} items
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteHeldBill(hb.id);
                          if (activeHeldBillId === hb.id) setActiveHeldBillId(null);
                        }}
                        aria-label="Discard held bill"
                        className="p-xs text-on-surface-muted hover:text-danger"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-sm min-h-[280px]">
            {cart.length === 0 ? (
              <div className="py-2xl text-center text-body-sm text-on-surface-muted">
                No items in bill. Tap a product on the left to start billing.
              </div>
            ) : (
              cart.map((item, idx) => {
                const lineTotal = Math.round(item.weight * item.rate);
                const isTray = item.unit === 'tray';
                const subtitle = item.isLivestock
                  ? `${item.units} Units | ${item.weight.toFixed(2)} kg @ ₹${item.rate}/kg`
                  : isTray
                  ? `${item.weight} tray(s) @ ₹${item.rate}/tray`
                  : `${item.weight.toFixed(2)} kg @ ₹${item.rate}/kg`;
                const step = isTray ? 1 : 0.25;
                const matchedCat = !item.isLivestock ? allCatalogItems.find((ci) => ci.name === item.name) : null;
                const availStock = matchedCat ? Number(matchedCat.stockKg ?? 0) : item.stockKg;
                const showStockWarn = !skipStockDeduction && !item.isLivestock && availStock !== undefined && item.weight > availStock;
                return (
                  <div
                    key={item.id}
                    className="p-md rounded-sm border border-border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-xs">
                        <p className="text-label-lg font-label text-on-surface truncate">{item.name}</p>
                        {showStockWarn && (
                          <span className="px-xs py-0.5 rounded-full bg-warning-soft text-on-warning-soft text-label-sm shrink-0">
                            {availStock <= 0 ? '0 stock' : `Only ${availStock.toFixed(2)} left`}
                          </span>
                        )}
                      </div>
                      <p className="text-body-sm text-on-surface-muted tabular-nums">{subtitle}</p>
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      <div className="flex items-center border border-border rounded-xs bg-surface">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? {
                                      ...c,
                                      weight: Math.max(step, +(c.weight - step).toFixed(2)),
                                      units: isTray ? Math.max(1, Math.round(c.weight - step)) : c.units,
                                    }
                                  : c
                              )
                            )
                          }
                          className="px-sm py-xs text-on-surface-muted hover:text-on-surface"
                        >
                          -
                        </button>
                        <span className="px-xs text-label-sm tabular-nums">
                          {isTray ? item.weight : item.weight.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? {
                                      ...c,
                                      weight: +(c.weight + step).toFixed(2),
                                      units: isTray ? Math.round(c.weight + step) : c.units,
                                    }
                                  : c
                              )
                            )
                          }
                          className="px-sm py-xs text-on-surface-muted hover:text-on-surface"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-label-lg font-label text-on-surface tabular-nums w-16 text-right">
                        {formatINR(lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove item"
                        className="p-xs text-on-surface-muted hover:text-danger"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-md border-t border-border flex items-center justify-between text-body-sm text-on-surface-muted">
            <span className="tabular-nums">
              {cart.length} item{cart.length === 1 ? '' : 's'} in bill
            </span>
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-danger hover:underline text-label-md font-label"
            >
              Clear bill
            </button>
          </div>
        </section>

        {/* RIGHT SECTION (3 Cols): Customer, Tier, Totals & Payment */}
        <section id="pos-checkout-section" className="lg:col-span-3 lg:sticky lg:top-lg bg-surface border border-border rounded p-lg flex flex-col gap-md">
          <div className="flex flex-col gap-sm pb-md border-b border-border">
            <div className="flex items-center justify-between">
              <span className="text-label-md text-on-surface">Customer</span>
              <button
                type="button"
                onClick={() => setShowAddCustModal(true)}
                className="text-label-sm font-label text-primary hover:underline"
              >
                + New customer
              </button>
            </div>
            <CustomSelect
              value={selectedCustomer}
              searchable
              searchPlaceholder="Search name or mobile..."
              emptyText="No matching customer"
              ariaLabel="Select customer"
              onChange={(val) => {
                setSelectedCustomer(val);
                if (val.includes('Wholesale')) setPriceTier('wholesale');
              }}
              options={[
                { value: 'Walk-in Customer', label: 'Walk-in Customer', searchText: 'walk-in customer' },
                ...customers.map((c) => {
                  const val = c.category === 'Wholesale' ? `${c.name} (Wholesale)` : `${c.name} (${c.mobile})`;
                  const lbl = `${c.name} (${c.category === 'Wholesale' ? 'Wholesale' : c.mobile})`;
                  return {
                    value: val,
                    label: lbl,
                    searchText: `${c.name} ${c.mobile || ''} ${c.category || ''}`,
                  };
                }),
              ]}
            />

            <div className="grid grid-cols-3 gap-xs p-xs rounded-sm bg-surface-muted border border-border">
              <button
                type="button"
                onClick={() => setPriceTier('retail')}
                className={
                  priceTier === 'retail'
                    ? 'py-xs rounded-xs bg-surface text-primary text-label-sm font-label shadow-sm'
                    : 'py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                }
              >
                Retail
              </button>
              <button
                type="button"
                onClick={() => setPriceTier('wholesale')}
                className={
                  priceTier === 'wholesale'
                    ? 'py-xs rounded-xs bg-surface text-primary text-label-sm font-label shadow-sm'
                    : 'py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                }
              >
                Wholesale
              </button>
              <button
                type="button"
                onClick={() => setPriceTier('bulk')}
                className={
                  priceTier === 'bulk'
                    ? 'py-xs rounded-xs bg-surface text-primary text-label-sm font-label shadow-sm'
                    : 'py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                }
              >
                Bulk
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-sm pb-md border-b border-border text-body-sm">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-muted">Subtotal</span>
              <span className="text-on-surface tabular-nums font-medium">{formatINR(subtotal)}.00</span>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <span className="text-on-surface-muted">Discount (₹)</span>
              <input
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-24 px-sm py-xs rounded-xs border border-border bg-surface text-right tabular-nums text-body-sm"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-muted">GST (Fresh Meat 0%)</span>
              <span className="text-on-surface tabular-nums">₹0.00</span>
            </div>
            <div className="pt-sm border-t border-border flex items-baseline justify-between">
              <span className="text-headline-sm font-headline text-on-surface">Grand Total</span>
              <span className="font-display text-display-sm text-primary tabular-nums">
                {formatINR(grandTotal)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-sm">
            <span className="text-label-md text-on-surface">Payment method</span>
            <div className="grid grid-cols-3 gap-xs">
              {[
                { id: 'UPI', label: 'UPI' },
                { id: 'Cash', label: 'Cash' },
                { id: 'Card', label: 'Card' },
                { id: 'Bank', label: 'Bank' },
                { id: 'Credit', label: 'Customer Credit', span: 'col-span-2' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPaymentMode(m.id);
                    if (m.id === 'Credit') setAmountReceived(0);
                  }}
                  className={`${m.span || ''} py-sm px-xs rounded-xs border text-label-sm font-label ${
                    paymentMode === m.id
                      ? 'border-primary bg-primary-soft text-on-primary-soft'
                      : 'border-border bg-surface text-on-surface'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-sm mt-xs">
              <label className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface-muted">Amount received (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(e.target.value)}
                  className="px-sm py-xs rounded-xs border border-border bg-surface text-body-md tabular-nums font-medium"
                />
              </label>
              <div className="flex flex-col gap-xs">
                <span className="text-label-sm text-on-surface-muted">Remaining balance</span>
                <p className="px-sm py-xs rounded-xs bg-surface-muted text-body-md tabular-nums font-medium text-on-surface">
                  {formatINR(remainingBalance)}
                </p>
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Invoice notes (optional)..."
              className="w-full px-sm py-xs rounded-xs border border-border bg-background text-body-sm text-on-surface placeholder:text-on-surface-muted"
            />
            {paymentMode === 'UPI' && !shop.upiVpa && (
              <div className="p-sm rounded-xs bg-warning-soft border border-warning/30 text-on-warning-soft text-label-sm flex items-center justify-between gap-xs">
                <span>No Merchant UPI ID set — using fallback.</span>
                <Link to="/settings" className="font-label underline shrink-0">
                  Add UPI ID →
                </Link>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-sm pt-sm">
            <button
              type="button"
              disabled={upiBusy}
              onClick={() => handleCompleteSale('complete')}
              className="w-full py-md px-md rounded-sm bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-md flex items-center justify-center gap-xs transition-colors duration-state-change"
            >
              {paymentMode === 'UPI' ? (
                <QrCode className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                {upiBusy
                  ? 'Creating QR Slip...'
                  : paymentMode === 'UPI'
                    ? 'Generate UPI QR & Print Slip'
                    : 'Complete sale'}{' '}
                · <span className="tabular-nums">{formatINR(grandTotal)}</span>
              </span>
            </button>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => handleCompleteSale('print')}
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => handleCompleteSale('whatsapp')}
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <MessageCircle className="w-3.5 h-3.5 text-success" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Sticky Checkout Summary Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-20 bg-surface border-t border-border px-md py-sm shadow-lg flex items-center justify-between gap-sm">
          <div className="min-w-0">
            <p className="text-label-sm text-on-surface-muted tabular-nums">
              {cart.length} item{cart.length === 1 ? '' : 's'} · {paymentMode}
            </p>
            <p className="font-headline text-headline-sm text-primary tabular-nums">
              {formatINR(grandTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              document.getElementById('pos-checkout-section')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark shrink-0"
          >
            Review &amp; Pay ↓
          </button>
        </div>
      )}

      {/* Instant Scan & Pay UPI QR Modal */}
      {activeUpiModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan and Pay UPI QR"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/60 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && setActiveUpiModal(null)}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-start justify-between gap-md">
              <div>
                <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {activeUpiModal.intent.provider || shop.upiProvider || 'DIRECT_VPA'} · {activeUpiModal.intent.id}
                  </span>
                </span>
                <h3 className="font-headline text-headline-md text-on-surface mt-xs">
                  Scan &amp; Pay{' '}
                  {Number(activeUpiModal.intent.payableAmount || activeUpiModal.intent.amount) % 1 === 0
                    ? formatINR(activeUpiModal.intent.amount)
                    : `₹${Number(activeUpiModal.intent.payableAmount).toFixed(2)}`}
                </h3>
                <p className="text-body-sm text-on-surface-muted">
                  Customer: {activeUpiModal.customerName} · {activeUpiModal.items.length} item(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveUpiModal(null)}
                aria-label="Close QR modal"
                className="p-xs rounded-xs text-on-surface-muted hover:text-on-surface hover:bg-surface-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-background border border-border rounded-sm p-md sm:p-lg flex flex-col items-center gap-sm">
              {activeUpiModal.qrDataUrl && (
                <img
                  src={activeUpiModal.qrDataUrl}
                  alt="UPI Payment QR Code"
                  className="w-48 h-48 rounded-xs border border-border bg-white p-2"
                />
              )}
              <p className="font-mono text-mono-sm text-on-surface text-center break-all">
                UPI ID: <strong>{activeUpiModal.intent.upiVpa}</strong>
              </p>
              {activeUpiModal.usingFallbackVpa && (
                <p className="text-label-sm text-warning text-center">
                  Using shop mobile fallback VPA.{' '}
                  <Link to="/settings" className="underline font-label">
                    Set your UPI ID in Settings
                  </Link>
                </p>
              )}
              <div className="flex items-center gap-xs text-label-sm text-primary font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Auto-checking payment every 2s</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm">
              <a
                href={activeUpiModal.upiUri}
                className="py-sm px-md rounded-sm border border-primary bg-primary-soft text-on-primary-soft hover:opacity-90 text-label-md font-label flex items-center justify-center gap-xs"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Open UPI App</span>
              </a>
              <button
                type="button"
                onClick={() =>
                  printPrePaymentQrSlip({
                    shop,
                    intent: activeUpiModal.intent,
                    qrDataUrl: activeUpiModal.qrDataUrl,
                  })
                }
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Print QR Slip</span>
              </button>
            </div>

            <div className="pt-sm border-t border-border flex flex-col gap-xs">
              <span className="text-label-sm text-on-surface-muted">
                Confirm Payment Received
              </span>
              <div className="flex flex-col sm:flex-row gap-xs">
                <input
                  type="text"
                  value={upiUtrInput}
                  onChange={(e) => setUpiUtrInput(e.target.value)}
                  placeholder="Optional UTR / Ref #"
                  className="flex-1 px-sm py-sm sm:py-xs rounded-xs border border-border bg-background text-body-sm font-mono"
                />
                <button
                  type="button"
                  disabled={upiBusy}
                  onClick={async () => {
                    setUpiBusy(true);
                    try {
                      const res = await simulateUpiQrPaid(
                        activeUpiModal.intent.id,
                        upiUtrInput.trim() || undefined
                      );
                      await finalizePaidUpiBill(res, activeUpiModal);
                      setActiveUpiModal(null);
                      setUpiUtrInput('');
                    } finally {
                      setUpiBusy(false);
                    }
                  }}
                  className="px-md py-sm sm:py-xs rounded-xs bg-success text-on-primary hover:opacity-90 disabled:opacity-50 text-label-md font-label whitespace-nowrap"
                >
                  Mark Credited &amp; Print
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-sm pt-xs">
              <button
                type="button"
                onClick={async () => {
                  const res = await checkUpiQrStatus(activeUpiModal.intent.id);
                  if (res?.status === 'PAID') {
                    await finalizePaidUpiBill(res, activeUpiModal);
                    setActiveUpiModal(null);
                  } else {
                    showToast(`Payment status: ${res?.status || 'PENDING'}`);
                  }
                }}
                className="text-label-sm font-label text-primary hover:underline inline-flex items-center gap-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check Now</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveUpiModal(null)}
                className="px-md py-xs rounded-sm border border-border text-label-md font-label text-on-surface-muted hover:bg-surface-muted"
              >
                Queue &amp; Next Customer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Completed Modal */}
      {successReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-lg">
            <div className="flex items-center gap-md">
              <div className="w-10 h-10 rounded-full bg-success-soft text-on-success-soft flex items-center justify-center">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">Invoice completed</h3>
                <p className="font-mono text-mono-sm text-on-surface-muted">
                  #{successReceipt.invoiceId} · {formatTodayIST()}
                </p>
              </div>
            </div>

            <div className="bg-background border border-border rounded-sm p-lg flex flex-col gap-sm text-body-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Total bill</span>
                <span className="font-medium text-on-surface tabular-nums">
                  {formatINR(successReceipt.total)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Paid amount</span>
                <span className="font-medium text-success tabular-nums">
                  {formatINR(successReceipt.paid)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Pending balance</span>
                <span className="font-medium text-on-surface tabular-nums">
                  {formatINR(successReceipt.pending)}
                </span>
              </div>
              <div className="flex justify-between pt-sm border-t border-border">
                <span className="text-on-surface-muted">Payment mode</span>
                <span className="font-medium text-on-surface">
                  {successReceipt.mode}
                  {successReceipt.utrRef ? ` · ${successReceipt.utrRef}` : ''}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={async () => {
                  await printThermalReceipt(successReceipt);
                  showToast('80mm thermal bill opened for printing');
                }}
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Print bill</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  shareReceiptWhatsApp(successReceipt);
                  showToast('WhatsApp receipt share opened');
                }}
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <Share2 className="w-4 h-4" />
                <span>Share receipt</span>
              </button>
            </div>
            <div className="flex gap-sm">
              <button
                type="button"
                onClick={resetForNewBill}
                className="flex-1 py-sm px-lg rounded-sm bg-primary text-on-primary hover:bg-primary-dark text-label-lg font-label"
              >
                New bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {showAddCustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-sm max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h3 className="font-headline text-headline-md text-on-surface">Quick Add Customer</h3>
            <input
              type="text"
              placeholder="Customer name"
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <input
              type="tel"
              placeholder="Mobile number"
              value={newCustMobile}
              onChange={(e) => setNewCustMobile(e.target.value)}
              className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
            />
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setShowAddCustModal(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const name = newCustName.trim();
                  const mobile = newCustMobile.trim();
                  if (!name) {
                    showToast('Please enter customer name');
                    return;
                  }
                  await addCustomer({
                    name,
                    mobile,
                    category: 'Retail',
                  });
                  setSelectedCustomer(mobile ? `${name} (${mobile})` : `${name} ()`);
                  setNewCustName('');
                  setNewCustMobile('');
                  setShowAddCustModal(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
              >
                Save Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
