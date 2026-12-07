import { useState } from 'react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

export default function CustomersPage() {
  const { customers, addCustomer, collectCustomerPayment } = useMeatFlow();
  const [addOpen, setAddOpen] = useState(false);
  const [collectTarget, setCollectTarget] = useState(null);
  const [collectAmt, setCollectAmt] = useState(0);
  const [collectMethod, setCollectMethod] = useState('UPI');
  const [form, setForm] = useState({ name: '', mobile: '', category: 'Retail' });

  const totalOutstanding = customers.reduce((acc, c) => acc + c.pending, 0);
  const wholesaleCount = customers.filter((c) => c.category === 'Wholesale').length;
  const retailCount = customers.filter((c) => c.category === 'Retail').length;
  const activeCount = customers.filter((c) => c.orders > 0).length;
  const pager = usePagination(customers, 15);

  return (
    <AppShell
      title="Customers"
      headerRight={
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          + Add Customer
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Customer Directory &amp; Credit Accounts
        </h1>

        <section className="grid grid-cols-2 sm:grid-cols-5 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total customers</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{customers.length}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Active</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">{activeCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Retail</span>
            <p className="font-display text-display-sm tabular-nums mt-xs">{retailCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Wholesale</span>
            <p className="font-display text-display-sm text-info tabular-nums mt-xs">{wholesaleCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Outstanding</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {formatINR(totalOutstanding)}
            </p>
          </div>
        </section>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Customer Name</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Mobile</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Category</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Orders</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Total Purchases</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Pending</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Last Purchase</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {pager.paginatedItems.map((c) => (
                <tr key={c.id} className="hover:bg-surface-muted">
                  <td className="px-md py-md font-medium">{c.name}</td>
                  <td className="px-md py-md">{c.mobile}</td>
                  <td className="px-md py-md">
                    <span
                      className={`px-sm py-xs rounded-full text-label-sm ${
                        c.category === 'Wholesale'
                          ? 'bg-info-soft text-on-info-soft'
                          : 'bg-surface-muted text-on-surface-muted'
                      }`}
                    >
                      {c.category}
                    </span>
                  </td>
                  <td className="px-md py-md text-right">{c.orders}</td>
                  <td className="px-md py-md text-right font-medium">{formatINR(c.totalPurchases)}</td>
                  <td
                    className={`px-md py-md text-right font-medium ${
                      c.pending > 0 ? 'text-on-warning-soft' : 'text-on-success-soft'
                    }`}
                  >
                    {formatINR(c.pending)}
                  </td>
                  <td className="px-md py-md">{c.lastPurchase}</td>
                  <td className="px-md py-md text-right">
                    {c.pending > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCollectTarget(c);
                          setCollectAmt(c.pending);
                        }}
                        className="text-primary font-label hover:underline"
                      >
                        Collect
                      </button>
                    ) : (
                      <span className="text-on-surface-muted">Settled</span>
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
            <h2 className="font-headline text-headline-md text-on-surface">Add Customer Account</h2>
            <input
              type="text"
              placeholder="Full name or Hotel / Catering name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <input
              type="tel"
              placeholder="Mobile number (e.g. 98480 55667)"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
            />
            <CustomSelect
              value={form.category}
              onChange={(val) => setForm({ ...form, category: val })}
              options={['Retail', 'Wholesale']}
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
                  await addCustomer(form);
                  setForm({ name: '', mobile: '', category: 'Retail' });
                  setAddOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save Customer
              </button>
            </div>
          </div>
        </div>
      )}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-sm max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Collect Credit · {collectTarget.name}
            </h2>
            <p className="text-body-sm text-on-surface-muted tabular-nums">
              Outstanding balance: {formatINR(collectTarget.pending)}
            </p>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Amount (₹)</span>
              <input
                type="number"
                min="1"
                max={collectTarget.pending}
                value={collectAmt}
                onChange={(e) => setCollectAmt(e.target.value)}
                className="px-md py-sm rounded-sm border border-border tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Method</span>
              <CustomSelect
                value={collectMethod}
                onChange={(val) => setCollectMethod(val)}
                options={[
                  { value: 'UPI', label: 'UPI' },
                  { value: 'Cash', label: 'Cash' },
                  { value: 'Bank', label: 'Bank Transfer' },
                ]}
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!(Number(collectAmt) > 0) || Number(collectAmt) > Number(collectTarget.pending)}
                onClick={async () => {
                  await collectCustomerPayment(collectTarget.id, collectAmt, collectMethod);
                  setCollectTarget(null);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Record Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
