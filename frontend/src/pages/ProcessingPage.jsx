import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

function computeNextBatchId(processingHistory = []) {
  const year = new Date().getFullYear();
  const prefix = `PROC-${year}-`;
  let maxNum = 0;
  for (const row of processingHistory) {
    const raw = String(row.id || '');
    if (!raw.startsWith(prefix)) continue;
    const n = Number.parseInt(raw.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export default function ProcessingPage() {
  const {
    livestock,
    selectedAnimalIds,
    setSelectedAnimalIds,
    processingHistory,
    confirmProcessingBatch,
    showToast,
  } = useMeatFlow();

  const pager = usePagination(processingHistory, 10);

  const selectedAnimals = livestock.filter((a) => selectedAnimalIds.includes(a.id) && a.status === 'Available');
  const activeAnimals =
    selectedAnimals.length > 0
      ? selectedAnimals
      : livestock.filter((a) => a.status === 'Available').slice(0, 2);

  const inputWeight = activeAnimals.reduce((acc, a) => acc + Number(a.weight || 0), 0);
  const purchaseValue = activeAnimals.reduce((acc, a) => acc + Number(a.weight || 0) * Number(a.rate || 0), 0);
  const primaryCategory = activeAnimals[0]?.category || 'Chicken';
  const isMutton = primaryCategory === 'Goat' || primaryCategory === 'Sheep';
  const catPrefix = isMutton ? 'mutton' : primaryCategory.toLowerCase();

  const [curryCut, setCurryCut] = useState(0);
  const [boneless, setBoneless] = useState(0);
  const [legsWings, setLegsWings] = useState(0);
  const [liver, setLiver] = useState(0);
  const [waste, setWaste] = useState(0);
  const [loss, setLoss] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [savedBatch, setSavedBatch] = useState('');

  useEffect(() => {
    if (inputWeight > 0) {
      setCurryCut(+(inputWeight * 0.44).toFixed(2));
      setBoneless(+(inputWeight * 0.18).toFixed(2));
      setLegsWings(+(inputWeight * 0.1).toFixed(2));
      setLiver(+(inputWeight * 0.04).toFixed(2));
      setWaste(+(inputWeight * 0.21).toFixed(2));
      setLoss(+(inputWeight * 0.03).toFixed(2));
    } else {
      setCurryCut(0);
      setBoneless(0);
      setLegsWings(0);
      setLiver(0);
      setWaste(0);
      setLoss(0);
    }
  }, [inputWeight]);

  const batchId = useMemo(() => computeNextBatchId(processingHistory), [processingHistory]);

  const saleable = +((Number(curryCut) || 0) + (Number(boneless) || 0) + (Number(legsWings) || 0)).toFixed(2);
  const totalWaste = +((Number(waste) || 0) + (Number(loss) || 0)).toFixed(2);
  const diff = +(inputWeight - (saleable + (Number(liver) || 0) + totalWaste)).toFixed(2);
  const yieldPct = inputWeight > 0 ? (saleable / inputWeight) * 100 : 0;
  const mismatch = inputWeight > 0 && Math.abs(diff) > 0.05;

  const handleConfirm = async () => {
    if (activeAnimals.length === 0) {
      showToast('Select or add available live animals before confirming a processing batch');
      return;
    }
    if (saleable <= 0) {
      showToast('Saleable cut output must be greater than 0 kg');
      return;
    }
    setSubmitting(true);
    try {
      const targetBatchId = batchId;
      await confirmProcessingBatch({
        batchId: targetBatchId,
        animalIds: activeAnimals.map((a) => a.id),
        inputKg: +inputWeight.toFixed(2),
        cutsOutput: [
          { matchKey: `${catPrefix} curry cut`, kg: Number(curryCut) || 0 },
          { matchKey: `${catPrefix} boneless`, kg: Number(boneless) || 0 },
          { matchKey: isMutton ? `${catPrefix} ribs` : `${catPrefix} legs`, kg: Number(legsWings) || 0 },
          ...(Number(liver) > 0 ? [{ matchKey: 'liver', kg: Number(liver) || 0 }] : []),
        ],
        yieldPct,
      });
      setSelectedAnimalIds([]);
      setSavedBatch(
        `Batch #${targetBatchId} saved! ${activeAnimals.length} units deducted from Live Stock; ${saleable.toFixed(
          2
        )} kg added to Cut Inventory.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Processing Floor"
      headerRight={
        <span className="font-mono text-mono-sm text-on-surface-muted">Batch #{batchId}</span>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Slaughtering &amp; Processing</h1>
          <p className="text-body-sm text-on-surface-muted">
            Convert live livestock into cut inventory with real-weight yield reconciliation
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Step 1 & 2 */}
          <div className="lg:col-span-7 flex flex-col gap-lg">
            <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">1. Selected Live Stock</h2>
                <span className="px-sm py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm font-label tabular-nums">
                  {activeAnimals.length} Units · {inputWeight.toFixed(2)} kg
                </span>
              </div>
              {activeAnimals.length === 0 ? (
                <div className="p-md rounded-sm bg-warning-soft/50 border border-border flex flex-wrap items-center justify-between gap-sm text-body-sm">
                  <span className="text-on-surface">
                    No available live livestock units to process. Add livestock or receive a Purchase Order first.
                  </span>
                  <Link
                    to="/livestock"
                    className="px-sm py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label"
                  >
                    Go to Live Livestock
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-md text-body-sm">
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Animal IDs ({primaryCategory})</span>
                    <p className="font-mono text-mono-sm text-on-surface mt-xs">
                      {activeAnimals.map((a) => a.shortId).join(', ')}
                    </p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Input Live Weight</span>
                    <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                      {inputWeight.toFixed(2)} kg
                    </p>
                  </div>
                  <div className="p-md rounded-sm bg-background border border-border">
                    <span className="text-label-sm text-on-surface-muted">Purchase Value</span>
                    <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                      {formatINR(purchaseValue)}
                    </p>
                  </div>
                </div>
              )}
            </section>

            <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">
                2. Record Actual Processing Outputs (kg)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-md">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">
                    {isMutton ? 'Mutton Curry Cut (kg)' : 'Chicken Curry Cut (kg)'}
                  </span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={curryCut}
                    onChange={(e) => setCurryCut(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">
                    {isMutton ? 'Mutton Boneless (kg)' : 'Chicken Boneless (kg)'}
                  </span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={boneless}
                    onChange={(e) => setBoneless(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">
                    {isMutton ? 'Mutton Ribs & Chops (kg)' : 'Legs / Wings (kg)'}
                  </span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={legsWings}
                    onChange={(e) => setLegsWings(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Liver (By-product)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={liver}
                    onChange={(e) => setLiver(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Non-saleable Waste</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={waste}
                    onChange={(e) => setWaste(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Processing Loss</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={loss}
                    onChange={(e) => setLoss(e.target.value)}
                    className="px-md py-sm rounded-sm border border-border tabular-nums"
                  />
                </label>
              </div>
            </section>
          </div>

          {/* Step 3 & 4: Weight Reconciliation */}
          <aside className="lg:col-span-5 bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <h2 className="font-headline text-headline-md text-on-surface">3. Weight Reconciliation</h2>
            <div className="flex flex-col gap-sm text-body-sm">
              <div className="flex justify-between py-xs border-b border-border">
                <span className="text-on-surface-muted">Input live weight</span>
                <span className="font-medium tabular-nums">{inputWeight.toFixed(2)} kg</span>
              </div>
              <div className="flex justify-between py-xs border-b border-border">
                <span className="text-on-surface-muted">Saleable cut output</span>
                <span className="font-medium text-primary tabular-nums">{saleable.toFixed(2)} kg</span>
              </div>
              <div className="flex justify-between py-xs border-b border-border">
                <span className="text-on-surface-muted">By-products</span>
                <span className="font-medium tabular-nums">{liver.toFixed(2)} kg</span>
              </div>
              <div className="flex justify-between py-xs border-b border-border">
                <span className="text-on-surface-muted">Waste &amp; moisture loss</span>
                <span className="font-medium tabular-nums">{totalWaste.toFixed(2)} kg</span>
              </div>
              <div className="flex justify-between py-sm">
                <span className="font-label text-label-lg text-on-surface">Unaccounted difference</span>
                <span
                  className={`font-headline text-headline-sm tabular-nums ${
                    mismatch ? 'text-danger' : 'text-on-success-soft'
                  }`}
                >
                  {diff.toFixed(2)} kg
                </span>
              </div>
            </div>

            <div className="p-lg rounded-sm bg-primary-soft border border-primary/20 flex items-center justify-between">
              <div>
                <span className="text-label-md text-on-primary-soft">Processing Yield</span>
                <p className="text-label-sm text-on-primary-soft/80">
                  Saleable output / Input live weight × 100
                </p>
              </div>
              <span className="font-display text-display-sm text-primary tabular-nums">
                {yieldPct.toFixed(1)}%
              </span>
            </div>

            {mismatch && (
              <div className="p-md rounded-sm bg-warning-soft text-on-warning-soft text-body-sm">
                Output weights do not reconcile with {inputWeight.toFixed(2)} kg input weight. Review before saving.
              </div>
            )}

            <button
              type="button"
              disabled={submitting || activeAnimals.length === 0 || saleable <= 0}
              onClick={handleConfirm}
              className="w-full py-md px-lg rounded-sm bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg disabled:opacity-50"
            >
              {submitting ? 'Saving batch...' : '4. Confirm & Update Cut Inventory'}
            </button>

            {savedBatch && <p className="text-body-sm text-success font-medium">{savedBatch}</p>}
          </aside>
        </div>

        {/* Processing History Table */}
        <section className="bg-surface border border-border rounded overflow-x-auto">
          <div className="px-xl py-lg border-b border-border">
            <h2 className="font-headline text-headline-md text-on-surface">Processing History</h2>
          </div>
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-lg py-md text-label-md text-on-surface-muted">Batch #</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted">Date</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted">Category</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted text-right">Units</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted text-right">Input</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted text-right">Output</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted text-right">Yield %</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted">Operator</th>
                <th className="px-lg py-md text-label-md text-on-surface-muted">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {processingHistory.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                    No processing batches recorded yet.
                  </td>
                </tr>
              ) : (
                pager.paginatedItems.map((row) => (
                  <tr key={row.id}>
                    <td className="px-lg py-md font-mono text-mono-sm text-primary">{row.id}</td>
                    <td className="px-lg py-md tabular-nums">{row.date}</td>
                    <td className="px-lg py-md">{row.category}</td>
                    <td className="px-lg py-md text-right tabular-nums">{row.units}</td>
                    <td className="px-lg py-md text-right tabular-nums">{row.inputKg.toFixed(2)} kg</td>
                    <td className="px-lg py-md text-right tabular-nums">{row.outputKg.toFixed(2)} kg</td>
                    <td className="px-lg py-md text-right tabular-nums font-medium">{row.yieldPct.toFixed(1)}%</td>
                    <td className="px-lg py-md">{row.operator}</td>
                    <td className="px-lg py-md">
                      <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm">
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div className="p-sm border-t border-border">
            <Pagination
              page={pager.page}
              totalPages={pager.totalPages}
              totalItems={pager.totalItems}
              pageSize={pager.pageSize}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
            />
          </div>
        </section>
      </main>
    </AppShell>
  );
}
