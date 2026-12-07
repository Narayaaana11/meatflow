import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function PurchaseOrdersPage() {
  const { purchaseOrders, suppliers, cutInventory, createPurchaseOrder, receivePurchaseOrder } = useMeatFlow();
  const pager = usePagination(purchaseOrders, 15);
  const [createOpen, setCreateOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [customSupplierMode, setCustomSupplierMode] = useState(false);

  const poProductOptions = useMemo(() => {
    const liveOptions = [
      'Live Broiler Chicken',
      'Live Goat (Osmanabadi)',
      'Live Sheep (Nellore Jodipi)',
      'Live Duck',
    ];
    const cutNames = cutInventory.map((c) => c.product);
    return Array.from(new Set([...liveOptions, ...cutNames]));
  }, [cutInventory]);

  const [newPo, setNewPo] = useState({
    supplier: suppliers[0]?.name || '',
    product: 'Live Broiler Chicken',
    units: 40,
    expectedWt: 96.0,
    rate: 148,
    delivery: formatTodayIST(),
    terms: 'Pay on Delivery',
  });

  useEffect(() => {
    if (!newPo.supplier && suppliers[0]?.name) {
      setNewPo((prev) => ({ ...prev, supplier: suppliers[0].name }));
    }
  }, [suppliers, newPo.supplier]);

  const [receiveForm, setReceiveForm] = useState({ units: 40, weight: 95.4, damaged: 0 });

  const pendingCount = purchaseOrders.filter((p) => p.status === 'Pending').length;
  const partialCount = purchaseOrders.filter((p) => p.status === 'Partial').length;
  const completedCount = purchaseOrders.filter((p) => p.status === 'Completed').length;
  const payableTotal = suppliers.reduce((acc, s) => acc + s.payable, 0);

  const statusClass = (status) => {
    if (status === 'Completed') return 'bg-success-soft text-on-success-soft';
    if (status === 'Partial') return 'bg-info-soft text-on-info-soft';
    return 'bg-warning-soft text-on-warning-soft';
  };

  return (
    <AppShell
      title="Purchase Orders"
      headerRight={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          + Create Purchase Order
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Supplier Purchase Orders</h1>
          <p className="text-body-sm text-on-surface-muted">
            Only confirmed received weights update livestock or cut inventory
          </p>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-5 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total orders</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{purchaseOrders.length}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Pending</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {pendingCount}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Partially received</span>
            <p className="font-display text-display-sm text-info tabular-nums mt-xs">{partialCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Completed</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">{completedCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Payable balance</span>
            <p className="font-display text-display-sm text-danger tabular-nums mt-xs">
              {formatINR(payableTotal)}
            </p>
          </div>
        </section>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden flex flex-col gap-sm">
          {purchaseOrders.length === 0 ? (
            <div className="bg-surface border border-border rounded p-xl text-center flex flex-col items-center gap-sm">
              <p className="text-body-sm text-on-surface-muted">
                No supplier purchase orders yet. Create one to track expected vs. received weight.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label"
              >
                + Create Purchase Order
              </button>
            </div>
          ) : (
            pager.paginatedItems.map((po) => (
              <div key={po.id} className="bg-surface border border-border rounded p-md flex flex-col gap-sm">
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <span className="font-mono text-mono-sm text-primary">{po.id}</span>
                    <p className="font-medium text-on-surface truncate">{po.supplier}</p>
                    <p className="text-body-sm text-on-surface-muted truncate">{po.product}</p>
                  </div>
                  <span className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${statusClass(po.status)}`}>
                    {po.status}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-xs pt-xs border-t border-border text-label-sm tabular-nums">
                  <div>
                    <span className="text-on-surface-muted block">Expected</span>
                    <strong>{po.expectedWt.toFixed(2)} kg</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Received</span>
                    <strong>{po.receivedWt.toFixed(2)} kg</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Value</span>
                    <strong>{formatINR(po.value)}</strong>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-xs border-t border-border text-label-sm">
                  <span className="text-on-surface-muted">{po.units} units · {po.delivery}</span>
                  {po.status === 'Completed' ? (
                    <span className="text-on-surface-muted">Verified</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReceiveTarget(po);
                        setReceiveForm({
                          units: po.units,
                          weight: +(po.expectedWt - po.receivedWt).toFixed(2),
                          damaged: 0,
                        });
                      }}
                      className="px-md py-xs rounded-xs bg-primary text-on-primary font-label"
                    >
                      Receive
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Order ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Supplier</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Product</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Units</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Expected Wt</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Received Wt</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Value</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Delivery</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {purchaseOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                    No purchase orders yet. Click <strong>+ Create Purchase Order</strong> to log a supplier order.
                  </td>
                </tr>
              ) : (
                pager.paginatedItems.map((po) => (
                  <tr key={po.id} className="hover:bg-surface-muted">
                    <td className="px-md py-md font-mono text-mono-sm text-primary">{po.id}</td>
                    <td className="px-md py-md">{po.supplier}</td>
                    <td className="px-md py-md">{po.product}</td>
                    <td className="px-md py-md text-right">{po.units}</td>
                    <td className="px-md py-md text-right">{po.expectedWt.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right">{po.receivedWt.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right font-medium">{formatINR(po.value)}</td>
                    <td className="px-md py-md">{po.delivery}</td>
                    <td className="px-md py-md">
                      <span className={`px-sm py-xs rounded-full text-label-sm ${statusClass(po.status)}`}>
                        {po.status}
                      </span>
                    </td>
                    <td className="px-md py-md text-right">
                      {po.status === 'Completed' ? (
                        <span className="text-on-surface-muted">Verified</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReceiveTarget(po);
                            setReceiveForm({
                              units: po.units,
                              weight: +(po.expectedWt - po.receivedWt).toFixed(2),
                              damaged: 0,
                            });
                          }}
                          className="text-primary font-label hover:underline"
                        >
                          Receive
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={pager.page}
          totalPages={pager.totalPages}
          totalItems={pager.totalItems}
          pageSize={pager.pageSize}
          onPageChange={pager.setPage}
          onPageSizeChange={pager.setPageSize}
        />
      </main>

      {/* Create Purchase Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <div className="flex items-center justify-between border-b border-border pb-sm">
              <h2 className="font-headline text-headline-md text-on-surface">Create Purchase Order</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-xs text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md text-body-sm">
              <label className="flex flex-col gap-xs sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface">Supplier</span>
                  {suppliers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSupplierMode((v) => !v);
                        setNewPo((prev) => ({
                          ...prev,
                          supplier: !customSupplierMode ? '' : suppliers[0]?.name || '',
                        }));
                      }}
                      className="text-label-sm font-label text-primary hover:underline"
                    >
                      {customSupplierMode ? 'Choose existing supplier' : '+ New supplier'}
                    </button>
                  )}
                </div>
                {suppliers.length > 0 && !customSupplierMode ? (
                  <CustomSelect
                    searchable
                    searchPlaceholder="Search supplier..."
                    value={newPo.supplier}
                    onChange={(val) => setNewPo({ ...newPo, supplier: val })}
                    options={suppliers.map((s) => ({ value: s.name, label: s.name }))}
                  />
                ) : (
                  <input
                    type="text"
                    placeholder="Enter supplier / farm name"
                    value={newPo.supplier}
                    onChange={(e) => setNewPo({ ...newPo, supplier: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border"
                  />
                )}
              </label>
              <label className="flex flex-col gap-xs sm:col-span-2">
                <span className="text-label-md text-on-surface">Livestock / Meat Product</span>
                <CustomSelect
                  searchable
                  searchPlaceholder="Search product..."
                  value={newPo.product}
                  onChange={(val) => setNewPo({ ...newPo, product: val })}
                  options={poProductOptions}
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Expected Units</span>
                <input
                  type="number"
                  value={newPo.units}
                  onChange={(e) => setNewPo({ ...newPo, units: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Expected Weight (kg)</span>
                <input
                  type="number"
                  step="0.5"
                  value={newPo.expectedWt}
                  onChange={(e) => setNewPo({ ...newPo, expectedWt: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Expected Rate (₹/kg)</span>
                <input
                  type="number"
                  value={newPo.rate}
                  onChange={(e) => setNewPo({ ...newPo, rate: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Expected Delivery Date</span>
                <input
                  type="text"
                  value={newPo.delivery}
                  onChange={(e) => setNewPo({ ...newPo, delivery: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Payment Terms</span>
                <CustomSelect
                  value={newPo.terms}
                  onChange={(val) => setNewPo({ ...newPo, terms: val })}
                  options={['Pay on Delivery', '7 Days Credit', 'Advance Paid']}
                />
              </label>
              <div className="flex flex-col justify-end p-sm rounded-sm bg-primary-soft border border-primary/20">
                <span className="text-label-sm text-on-primary-soft">Estimated Total</span>
                <strong className="font-headline text-headline-sm text-primary tabular-nums">
                  {formatINR((Number(newPo.expectedWt) || 0) * (Number(newPo.rate) || 0))}
                </strong>
              </div>
            </div>
            <div className="flex justify-end gap-sm pt-sm border-t border-border">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newPo.supplier.trim() || !(Number(newPo.expectedWt) > 0)}
                onClick={async () => {
                  await createPurchaseOrder({
                    ...newPo,
                    units: Number(newPo.units) || 1,
                    expectedWt: Number(newPo.expectedWt) || 0,
                    rate: Number(newPo.rate) || 0,
                    supplier: newPo.supplier.trim(),
                    value: Math.round((Number(newPo.expectedWt) || 0) * (Number(newPo.rate) || 0)),
                  });
                  setCreateOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save Purchase Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Goods Receiving Modal */}
      {receiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Confirm Goods Receipt ({receiveTarget.id})
            </h2>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Actual Received Units</span>
              <input
                type="number"
                value={receiveForm.units}
                onChange={(e) => setReceiveForm({ ...receiveForm, units: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Actual Received Weight (kg)</span>
              <input
                type="number"
                step="0.1"
                value={receiveForm.weight}
                onChange={(e) => setReceiveForm({ ...receiveForm, weight: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Damaged / Missing Units</span>
              <input
                type="number"
                value={receiveForm.damaged}
                onChange={(e) => setReceiveForm({ ...receiveForm, damaged: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!(Number(receiveForm.weight) > 0)}
                onClick={async () => {
                  await receivePurchaseOrder({
                    poId: receiveTarget.id,
                    receivedUnits: Number(receiveForm.units) || 0,
                    receivedWt: Number(receiveForm.weight) || 0,
                    damagedUnits: Number(receiveForm.damaged) || 0,
                  });
                  setReceiveTarget(null);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Confirm &amp; Update Stock
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
