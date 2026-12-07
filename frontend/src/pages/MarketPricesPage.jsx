import { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, MessageCircle, RefreshCw, SlidersHorizontal } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import { formatTodayIST, isCategoryEnabled, useMeatFlow } from '../context/MeatFlowContext';

export default function MarketPricesPage() {
  const {
    shop,
    marketRates,
    updateMarketRates,
    syncMarketRates,
    applyPaperRates,
    saveYieldConfig,
    approvePosRates,
    hasPermission,
    showToast,
  } = useMeatFlow();
  const canEditPrices = hasPermission('prices');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [district, setDistrict] = useState(shop.city || 'Bhimavaram');
  const [syncing, setSyncing] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [yieldOpen, setYieldOpen] = useState(false);
  const [retailMarkup, setRetailMarkup] = useState(String(shop.pricingConfig?.retailMarkup ?? 0));
  const [wholesaleMarkup, setWholesaleMarkup] = useState(String(shop.pricingConfig?.wholesaleMarkup ?? -15));
  const [autoApplyPos, setAutoApplyPos] = useState(Boolean(shop.pricingConfig?.autoApplyPos));
  const [paperForm, setPaperForm] = useState({ liveBroiler: '', natuKodi: '', muttonBase: '' });
  const [yieldEdits, setYieldEdits] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({ retail: 0, wholesale: 0 });
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    product: marketRates[0]?.product || '',
    marketRef: marketRates[0]?.marketRef || 0,
    source: shop.city || shop.state || 'Local Mandi',
  });

  useEffect(() => {
    if (shop.city) setDistrict(shop.city);
  }, [shop.city]);

  useEffect(() => {
    if (shop.pricingConfig) {
      setRetailMarkup(String(shop.pricingConfig.retailMarkup ?? 0));
      setWholesaleMarkup(String(shop.pricingConfig.wholesaleMarkup ?? -15));
      setAutoApplyPos(Boolean(shop.pricingConfig.autoApplyPos));
    }
  }, [shop.pricingConfig]);

  useEffect(() => {
    const broiler = marketRates.find((r) => r.product.toLowerCase().includes('live broiler'));
    const natu = marketRates.find((r) => r.product.toLowerCase().includes('natu kodi'));
    const mutton = marketRates.find((r) => r.product.toLowerCase() === 'mutton curry cut');
    setPaperForm((prev) => ({
      liveBroiler: prev.liveBroiler || (broiler ? String(broiler.marketRef) : '155'),
      natuKodi: prev.natuKodi || (natu ? String(natu.marketRef) : '480'),
      muttonBase: prev.muttonBase || (mutton ? String(mutton.marketRef) : '800'),
    }));
  }, [marketRates]);

  useEffect(() => {
    if (marketRates.length > 0 && !marketRates.some((r) => r.product === manualForm.product)) {
      setManualForm((prev) => ({
        ...prev,
        product: marketRates[0].product,
        marketRef: marketRates[0].marketRef,
      }));
    }
  }, [marketRates, manualForm.product]);

  const enabledCats = [
    'All',
    ...['Chicken', 'Mutton', 'Seafood', 'Pork', 'Beef'].filter((c) =>
      isCategoryEnabled(shop.categories, c)
    ),
  ];

  const startEdit = (row) => {
    setEditingId(row.id);
    setEditValues({ retail: row.shopRetail, wholesale: row.shopWholesale });
  };

  const saveEdit = async (id) => {
    const row = marketRates.find((r) => r.id === id);
    if (!row) return;
    await updateMarketRates([
      { ...row, shopRetail: Number(editValues.retail), shopWholesale: Number(editValues.wholesale) },
    ]);
    setEditingId(null);
  };

  const visibleRows = marketRates.filter(
    (row) =>
      isCategoryEnabled(shop.categories, row.category) &&
      (categoryFilter === 'All' || row.category === categoryFilter)
  );

  const handleSyncNow = async (targetDistrict = district) => {
    if (syncing) return;
    setSyncing(true);
    try {
      await syncMarketRates(targetDistrict);
    } finally {
      setSyncing(false);
    }
  };

  const pendingRows = marketRates.filter((r) => r.pendingPosReview);

  const handlePaperSubmit = async () => {
    await applyPaperRates({
      liveBroiler: paperForm.liveBroiler ? Number(paperForm.liveBroiler) : undefined,
      natuKodi: paperForm.natuKodi ? Number(paperForm.natuKodi) : undefined,
      muttonBase: paperForm.muttonBase ? Number(paperForm.muttonBase) : undefined,
      district,
    });
    setPaperOpen(false);
  };

  const openYieldModal = () => {
    setYieldEdits(
      marketRates.map((r) => ({
        id: r.id,
        product: r.product,
        baseProduct: r.baseProduct || '',
        yieldRatio: r.yieldRatio ?? 1,
        cutOffset: r.cutOffset ?? 0,
      }))
    );
    setYieldOpen(true);
  };

  const handleSaveYieldModal = async () => {
    await saveYieldConfig({
      pricingConfig: {
        autoApplyPos,
        retailMarkup: Number(retailMarkup || 0),
        wholesaleMarkup: Number(wholesaleMarkup ?? -15),
      },
      rules: yieldEdits.map((e) => ({
        id: e.id,
        baseProduct: e.baseProduct,
        yieldRatio: Number(e.yieldRatio || 1),
        cutOffset: Number(e.cutOffset || 0),
      })),
    });
    setYieldOpen(false);
  };

  const handleBulkApply = async () => {
    if (visibleRows.length === 0) return;
    const rAdd = Number(retailMarkup) || 0;
    const wAdd = Number(wholesaleMarkup) || 0;
    const updated = visibleRows.map((row) => ({
      ...row,
      shopRetail: Math.max(1, Math.round(Number(row.marketRef || 0) + rAdd)),
      shopWholesale: Math.max(1, Math.round(Number(row.marketRef || 0) + wAdd)),
    }));
    await updateMarketRates(updated);
    setBulkOpen(false);
  };

  const handleShareWhatsApp = () => {
    const lines = [
      `*${shop.name || 'MeatFlow'} — Today's Rates (${formatTodayIST()})*`,
      `Location: ${district}`,
      '',
      ...visibleRows.map(
        (r) => `• ${r.product}: Retail ₹${r.shopRetail}/kg | Wholesale ₹${r.shopWholesale}/kg`
      ),
    ];
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Opened WhatsApp daily rate card');
  };

  const handleManualEntry = async () => {
    const target = marketRates.find((r) => r.product === manualForm.product);
    if (!target) {
      showToast('Select a valid product first');
      return;
    }
    await updateMarketRates([
      {
        ...target,
        marketRef: Number(manualForm.marketRef),
        source: manualForm.source.trim() || shop.city || 'Local',
        dataStatus: 'Manual',
        syncedAt: formatTodayIST(),
      },
    ]);
    setManualOpen(false);
  };

  return (
    <AppShell
      title="Market Price Management"
      headerRight={
        <span className="px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
          {shop.isDemo ? 'Demo Reference · API Ready' : `${shop.city || shop.state || 'Shop'} Rates`}
        </span>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              {shop.state || 'Andhra Pradesh'} Market Reference &amp; Shop Pricing
            </h1>
            <p className="text-body-sm text-on-surface-muted">
              External market reference prices never overwrite your shop&apos;s selling price without your explicit approval
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-sm">
            <CustomSelect
              size="sm"
              className="min-w-[150px]"
              value={shop.state || 'Andhra Pradesh'}
              onChange={() => {}}
              options={[shop.state || 'Andhra Pradesh']}
            />
            <CustomSelect
              size="sm"
              className="min-w-[175px]"
              value={district}
              onChange={(val) => {
                setDistrict(val);
                if (canEditPrices) handleSyncNow(val);
              }}
              options={[
                ...(shop.city ? [shop.city] : []),
                'Bhimavaram',
                'NTR District · Vijayawada',
                'Guntur',
                'Krishna',
                'Rajahmundry',
                'Visakhapatnam',
              ].filter((v, i, a) => a.indexOf(v) === i)}
            />
            {canEditPrices && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => handleSyncNow(district)}
                className="inline-flex items-center gap-xs px-md py-xs rounded-sm border border-primary text-primary text-label-md font-label hover:bg-primary-soft disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing...' : "Sync Today's Rates"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-md rounded-sm bg-warning-soft border border-warning/30 text-on-warning-soft text-body-sm flex flex-wrap items-center justify-between gap-sm">
          <span>
            Reference rates stay independent from your POS retail &amp; wholesale rates until you edit or approve them.
            {marketRates[0]?.syncedAt ? ` Last synced: ${marketRates[0].syncedAt}` : ''}
          </span>
          <div className="flex flex-wrap items-center gap-xs">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-xs px-md py-xs rounded-xs bg-surface border border-border text-on-surface text-label-sm font-label hover:bg-surface-muted"
            >
              <MessageCircle className="w-3.5 h-3.5 text-success" />
              <span>Share Rate Card</span>
            </button>
            {canEditPrices && (
              <>
                <button
                  type="button"
                  onClick={() => setPaperOpen((v) => !v)}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label hover:bg-primary-dark"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{paperOpen ? 'Close Paper Rate' : 'Morning Paper Rate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBulkOpen((v) => !v)}
                  className="px-md py-xs rounded-xs bg-surface border border-primary text-primary text-label-sm font-label hover:bg-primary-soft"
                >
                  {bulkOpen ? 'Close Bulk Markup' : 'Bulk Apply Ref'}
                </button>
                <button
                  type="button"
                  onClick={openYieldModal}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-xs bg-surface border border-border text-on-surface text-label-sm font-label hover:bg-surface-muted"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Yield Rules</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="px-md py-xs rounded-xs bg-surface border border-border text-on-surface text-label-sm font-label hover:bg-surface-muted"
                >
                  Manual Entry
                </button>
              </>
            )}
          </div>
        </div>

        {pendingRows.length > 0 && canEditPrices && (
          <div className="p-md rounded-sm bg-info-soft border border-info/30 text-on-info-soft flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
            <div className="flex items-center gap-sm text-body-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                <strong>{pendingRows.length} reference rates</strong> updated since your last POS push. Review and push with Retail ({Number(retailMarkup) >= 0 ? `+₹${retailMarkup}` : `-₹${Math.abs(Number(retailMarkup))}`}) / Wholesale ({Number(wholesaleMarkup) >= 0 ? `+₹${wholesaleMarkup}` : `-₹${Math.abs(Number(wholesaleMarkup))}`}).
              </span>
            </div>
            <button
              type="button"
              onClick={() => approvePosRates({ retailMarkup: Number(retailMarkup || 0), wholesaleMarkup: Number(wholesaleMarkup ?? -15) })}
              className="px-md py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label hover:bg-primary-dark shrink-0"
            >
              Approve &amp; Push {pendingRows.length} to POS
            </button>
          </div>
        )}

        {paperOpen && canEditPrices && (
          <div className="bg-surface border border-primary/40 rounded p-md flex flex-col sm:flex-row sm:items-end justify-between gap-md">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-sm text-on-surface-muted">Live Broiler Mandi (₹/kg)</span>
                <input
                  type="number"
                  value={paperForm.liveBroiler}
                  onChange={(e) => setPaperForm({ ...paperForm, liveBroiler: e.target.value })}
                  className="w-full sm:w-36 px-sm py-xs rounded-xs border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-sm text-on-surface-muted">Natu Kodi / Country (₹/kg)</span>
                <input
                  type="number"
                  value={paperForm.natuKodi}
                  onChange={(e) => setPaperForm({ ...paperForm, natuKodi: e.target.value })}
                  className="w-full sm:w-36 px-sm py-xs rounded-xs border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-sm text-on-surface-muted">Mutton Curry Base (₹/kg)</span>
                <input
                  type="number"
                  value={paperForm.muttonBase}
                  onChange={(e) => setPaperForm({ ...paperForm, muttonBase: e.target.value })}
                  className="w-full sm:w-36 px-sm py-xs rounded-xs border border-border tabular-nums"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handlePaperSubmit}
              className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark shrink-0"
            >
              Recalculate All Cuts
            </button>
          </div>
        )}

        {bulkOpen && canEditPrices && (
          <div className="bg-surface border border-primary/40 rounded p-md flex flex-col sm:flex-row sm:items-end justify-between gap-md">
            <div className="grid grid-cols-2 sm:flex sm:items-end gap-md">
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-sm text-on-surface-muted">Retail = Ref + (₹/kg)</span>
                <input
                  type="number"
                  value={retailMarkup}
                  onChange={(e) => setRetailMarkup(e.target.value)}
                  className="w-28 px-sm py-xs rounded-xs border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-sm text-on-surface-muted">Wholesale = Ref + (₹/kg)</span>
                <input
                  type="number"
                  value={wholesaleMarkup}
                  onChange={(e) => setWholesaleMarkup(e.target.value)}
                  className="w-28 px-sm py-xs rounded-xs border border-border tabular-nums"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleBulkApply}
              className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
            >
              Apply &amp; Save to POS ({visibleRows.length} {categoryFilter === 'All' ? 'items' : categoryFilter})
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start">
          {enabledCats.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={
                categoryFilter === cat
                  ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                  : 'px-md py-xs rounded-xs text-on-surface-muted text-label-md font-label hover:text-on-surface'
              }
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden flex flex-col gap-sm">
          {marketRates
            .filter(
              (row) =>
                isCategoryEnabled(shop.categories, row.category) &&
                (categoryFilter === 'All' || row.category === categoryFilter)
            )
            .map((row) => {
              const isEditing = editingId === row.id;
              return (
                <div key={row.id} className="bg-surface border border-border rounded p-md flex flex-col gap-sm">
                  <div className="flex items-center justify-between gap-sm">
                    <div className="flex items-center gap-sm min-w-0">
                      {row.image && (
                        <img
                          src={row.image}
                          alt={row.product}
                          className="w-9 h-9 rounded-xs object-cover border border-border shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-on-surface truncate">{row.product}</p>
                        <p className="text-label-sm text-on-surface-muted truncate">
                          {row.source} · Ref ₹{row.marketRef}/kg
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${
                        row.dataStatus === 'Demo Ref'
                          ? 'bg-info-soft text-on-info-soft'
                          : 'bg-surface-muted text-on-surface-muted'
                      }`}
                    >
                      {row.dataStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-sm pt-xs border-t border-border text-body-sm tabular-nums">
                    <div>
                      <span className="text-label-sm text-on-surface-muted block">Shop Retail (₹/kg)</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editValues.retail}
                          onChange={(e) => setEditValues({ ...editValues, retail: e.target.value })}
                          className="w-full mt-xs px-sm py-xs rounded-xs border border-primary bg-surface tabular-nums"
                        />
                      ) : (
                        <span className="font-headline text-primary">₹{row.shopRetail}/kg</span>
                      )}
                    </div>
                    <div>
                      <span className="text-label-sm text-on-surface-muted block">Shop Wholesale (₹/kg)</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editValues.wholesale}
                          onChange={(e) => setEditValues({ ...editValues, wholesale: e.target.value })}
                          className="w-full mt-xs px-sm py-xs rounded-xs border border-primary bg-surface tabular-nums"
                        />
                      ) : (
                        <span className="font-medium text-on-surface">₹{row.shopWholesale}/kg</span>
                      )}
                    </div>
                  </div>
                  {canEditPrices && (
                    <div className="flex justify-end pt-xs border-t border-border">
                      {isEditing ? (
                        <button
                          type="button"
                          onClick={() => saveEdit(row.id)}
                          className="px-md py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label"
                        >
                          Save Rates
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(row)}
                          className="px-md py-xs rounded-xs border border-primary text-primary text-label-sm font-label"
                        >
                          Edit Rates
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Product</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Market Ref (₹/kg)</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Location / Source</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Data Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Shop Retail (₹/kg)</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Shop Wholesale (₹/kg)</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {marketRates
                .filter(
                  (row) =>
                    isCategoryEnabled(shop.categories, row.category) &&
                    (categoryFilter === 'All' || row.category === categoryFilter)
                )
                .map((row) => {
                const isEditing = editingId === row.id;
                return (
                  <tr key={row.id} className="hover:bg-surface-muted">
                    <td className="px-md py-md font-medium">
                      <div className="flex items-center gap-sm">
                        {row.image && (
                          <img
                            src={row.image}
                            alt={row.product}
                            className="w-8 h-8 rounded-xs object-cover border border-border shrink-0"
                          />
                        )}
                        <span>{row.product}</span>
                      </div>
                    </td>
                    <td className="px-md py-md text-right text-on-surface-muted">
                      <span>₹{row.marketRef}/kg</span>
                      {row.delta && row.delta !== '0' && (
                        <span
                          className={`ml-xs px-xs py-0.5 rounded-full text-label-sm ${
                            String(row.delta).startsWith('+')
                              ? 'bg-warning-soft text-on-warning-soft'
                              : 'bg-success-soft text-on-success-soft'
                          }`}
                        >
                          {row.delta}
                        </span>
                      )}
                    </td>
                    <td className="px-md py-md">{row.source}</td>
                    <td className="px-md py-md">
                      <span
                        className={`px-sm py-xs rounded-full text-label-sm ${
                          row.confidence === 'Live Consensus' || row.confidence === 'Paper Rate'
                            ? 'bg-success-soft text-on-success-soft'
                            : row.confidence === 'Yield Derived' || row.confidence === 'Single Source'
                            ? 'bg-info-soft text-on-info-soft'
                            : 'bg-surface-muted text-on-surface-muted'
                        }`}
                      >
                        {row.confidence && row.confidence !== 'Baseline' ? row.confidence : row.dataStatus}
                      </span>
                    </td>
                    <td className="px-md py-md text-right font-headline text-primary">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editValues.retail}
                          onChange={(e) => setEditValues({ ...editValues, retail: e.target.value })}
                          className="w-20 text-right px-sm py-xs rounded-xs border border-primary bg-surface tabular-nums"
                        />
                      ) : (
                        `₹${row.shopRetail}/kg`
                      )}
                    </td>
                    <td className="px-md py-md text-right">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editValues.wholesale}
                          onChange={(e) => setEditValues({ ...editValues, wholesale: e.target.value })}
                          className="w-20 text-right px-sm py-xs rounded-xs border border-primary bg-surface tabular-nums"
                        />
                      ) : (
                        `₹${row.shopWholesale}/kg`
                      )}
                    </td>
                    <td className="px-md py-md text-right font-label">
                      {!canEditPrices ? (
                        <span className="text-on-surface-muted text-label-sm">View only</span>
                      ) : isEditing ? (
                        <button
                          type="button"
                          onClick={() => saveEdit(row.id)}
                          className="text-primary hover:underline"
                        >
                          Save
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(row)}
                          className="text-primary hover:underline"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      {yieldOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-2xl max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">AP Butcher Yield &amp; 6 AM Auto-Sync Rules</h2>
            <div className="p-md rounded-sm bg-surface-muted border border-border flex flex-wrap items-center justify-between gap-sm text-body-sm">
              <label className="inline-flex items-center gap-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApplyPos}
                  onChange={(e) => setAutoApplyPos(e.target.checked)}
                />
                <span>Auto-apply saved Retail/Wholesale markup to POS at 6:00 AM IST</span>
              </label>
            </div>
            <div className="overflow-x-auto border border-border rounded-sm">
              <table className="w-full text-left text-body-sm border-collapse">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-sm py-xs text-label-sm text-on-surface-muted">Product</th>
                    <th className="px-sm py-xs text-label-sm text-on-surface-muted">Base Product</th>
                    <th className="px-sm py-xs text-label-sm text-on-surface-muted text-right">Yield Ratio</th>
                    <th className="px-sm py-xs text-label-sm text-on-surface-muted text-right">Cut Offset (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {yieldEdits.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="px-sm py-xs font-medium">{item.product}</td>
                      <td className="px-sm py-xs">
                        <input
                          type="text"
                          value={item.baseProduct}
                          placeholder="Independent"
                          onChange={(e) => {
                            const next = [...yieldEdits];
                            next[idx] = { ...next[idx], baseProduct: e.target.value };
                            setYieldEdits(next);
                          }}
                          className="w-full px-xs py-0.5 rounded-xs border border-border text-body-sm"
                        />
                      </td>
                      <td className="px-sm py-xs text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0.1"
                          max="5"
                          value={item.yieldRatio}
                          onChange={(e) => {
                            const next = [...yieldEdits];
                            next[idx] = { ...next[idx], yieldRatio: e.target.value };
                            setYieldEdits(next);
                          }}
                          className="w-20 text-right px-xs py-0.5 rounded-xs border border-border tabular-nums"
                        />
                      </td>
                      <td className="px-sm py-xs text-right">
                        <input
                          type="number"
                          value={item.cutOffset}
                          onChange={(e) => {
                            const next = [...yieldEdits];
                            next[idx] = { ...next[idx], cutOffset: e.target.value };
                            setYieldEdits(next);
                          }}
                          className="w-20 text-right px-xs py-0.5 rounded-xs border border-border tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setYieldOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveYieldModal}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
              >
                Save Yield &amp; Sync Rules
              </button>
            </div>
          </div>
        </div>
      )}

      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Log Manual Market Reference</h2>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Product</span>
              <CustomSelect
                searchable
                searchPlaceholder="Search product..."
                value={manualForm.product}
                onChange={(val) => setManualForm({ ...manualForm, product: val })}
                options={marketRates.map((r) => ({ value: r.product, label: r.product }))}
              />
            </label>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Reference Rate (₹/kg)</span>
              <input
                type="number"
                value={manualForm.marketRef}
                onChange={(e) => setManualForm({ ...manualForm, marketRef: e.target.value })}
                className="px-md py-sm rounded-sm border border-border tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Mandi / Market Source</span>
              <input
                type="text"
                value={manualForm.source}
                onChange={(e) => setManualForm({ ...manualForm, source: e.target.value })}
                className="px-md py-sm rounded-sm border border-border"
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleManualEntry}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
              >
                Save Reference
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
