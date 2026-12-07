import { useState } from 'react';
import AppShell from '../components/AppShell';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

export default function SuppliersPage() {
  const { suppliers, addSupplier, paySupplier, purchaseOrders } = useMeatFlow();
  const [addOpen, setAddOpen] = useState(false);
  const [payTarget, setPayTarget] = useState(null);
  const [payAmt, setPayAmt] = useState(0);
  const [form, setForm] = useState({ name: '', contact: '', category: 'Live Broiler & Poultry' });

  const totalPurchases = suppliers.reduce((acc, s) => acc + s.totalPurchases, 0);
  const totalPayable = suppliers.reduce((acc, s) => acc + s.payable, 0);
  const activeSuppliers = suppliers.filter((s) => s.status === 'Active').length;
  const pendingPOs = purchaseOrders.filter((p) => p.status !== 'Completed').length;
  const pager = usePagination(suppliers, 15);

  return (
    <AppShell
      title="Suppliers"
      headerRight={
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          + Add Supplier
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <h1 className="font-headline text-headline-lg text-on-surface">Livestock &amp; Meat Suppliers</h1>

        <section className="grid grid-cols-2 sm:grid-cols-5 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total suppliers</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{suppliers.length}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Active</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">
              {activeSuppliers}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total purchases</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{formatINR(totalPurchases)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Amount payable</span>
            <p className="font-display text-display-sm text-danger tabular-nums mt-xs">
              {formatINR(totalPayable)}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Pending POs</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {pendingPOs}
            </p>
          </div>
        </section>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Supplier Name</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Contact</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Category</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Total Purchases</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Paid</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Payable</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Last Purchase</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {pager.paginatedItems.map((s) => (
                <tr key={s.id} className="hover:bg-surface-muted">
                  <td className="px-md py-md font-medium">{s.name}</td>
                  <td className="px-md py-md">{s.contact}</td>
                  <td className="px-md py-md">{s.category}</td>
                  <td className="px-md py-md text-right">{formatINR(s.totalPurchases)}</td>
                  <td className="px-md py-md text-right">{formatINR(s.paid)}</td>
                  <td
                    className={`px-md py-md text-right font-medium ${
                      s.payable > 0 ? 'text-on-warning-soft' : 'text-on-success-soft'
                    }`}
                  >
                    {formatINR(s.payable)}
                  </td>
                  <td className="px-md py-md">{s.lastPurchase}</td>
                  <td className="px-md py-md">
                    <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm">
                      {s.status}
                    </span>
                  </td>
                  <td className="px-md py-md text-right">
                    {s.payable > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPayTarget(s);
                          setPayAmt(s.payable);
                        }}
                        className="text-primary font-label hover:underline"
                      >
                        Pay
                      </button>
                    ) : (
                      <span className="text-on-surface-muted">Cleared</span>
                    )}
                  </td>
                </tr>
              ))}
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
        </div>
      </main>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Add Supplier</h2>
            <input
              type="text"
              placeholder="Supplier / Farm name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <input
              type="tel"
              placeholder="Contact number"
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
            />
            <input
              type="text"
              placeholder="Supply category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!form.name.trim()}
                onClick={async () => {
                  if (!form.name.trim()) return;
                  await addSupplier(form);
                  setForm({ name: '', contact: '', category: 'Live Broiler & Poultry' });
                  setAddOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save Supplier
              </button>
            </div>
          </div>
        </div>
      )}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-sm max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Pay Supplier · {payTarget.name}
            </h2>
            <p className="text-body-sm text-on-surface-muted tabular-nums">
              Payable balance: {formatINR(payTarget.payable)}
            </p>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Payment Amount (₹)</span>
              <input
                type="number"
                min="1"
                max={payTarget.payable}
                value={payAmt}
                onChange={(e) => setPayAmt(e.target.value)}
                className="px-md py-sm rounded-sm border border-border tabular-nums"
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!(Number(payAmt) > 0) || Number(payAmt) > Number(payTarget.payable)}
                onClick={async () => {
                  await paySupplier(payTarget.id, payAmt);
                  setPayTarget(null);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
