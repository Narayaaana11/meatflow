import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function CustomerOrdersPage() {
  const { customerOrders, createCustomerOrder, updateCustomerOrderStatus, customers, setPosPreload } = useMeatFlow();
  const [filter, setFilter] = useState('All');
  const [activeOrder, setActiveOrder] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const navigate = useNavigate();

  const [newOrder, setNewOrder] = useState({
    customer: customers[0]?.name || '',
    items: '',
    type: 'Advance & Bulk',
    schedule: `${formatTodayIST()}, 06:30 PM`,
    total: 0,
    advance: 0,
  });

  useEffect(() => {
    if (!newOrder.customer && customers[0]?.name) {
      setNewOrder((prev) => ({ ...prev, customer: customers[0].name }));
    }
  }, [customers, newOrder.customer]);

  const filtered = customerOrders.filter((o) => filter === 'All' || o.type === filter);

  const badgeClass = (status) => {
    if (status === 'Ready' || status === 'Completed') return 'bg-success-soft text-on-success-soft';
    if (status === 'Cancelled') return 'bg-danger-soft text-on-danger-soft';
    if (status === 'Preparing') return 'bg-info-soft text-on-info-soft';
    return 'bg-warning-soft text-on-warning-soft';
  };

  const handleConvertToPos = (order) => {
    setPosPreload(order);
    setActiveOrder(null);
    navigate('/pos');
  };

  return (
    <AppShell
      title="Customer Orders"
      headerRight={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          + New Bulk / Advance Order
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Customer &amp; Bulk Orders</h1>
            <p className="text-body-sm text-on-surface-muted">
              Manage advance hotel, catering, and scheduled pickup orders without duplicate billing
            </p>
          </div>
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border">
            {['All', 'Advance & Bulk', 'Pickup', 'Delivery'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={
                  filter === tab
                    ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                    : 'px-md py-xs rounded-xs text-on-surface-muted text-label-md font-label hover:text-on-surface'
                }
              >
                {tab === 'All' ? `All (${customerOrders.length})` : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Order ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Customer</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Products &amp; Weight</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Total</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Advance</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Balance</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Pickup / Delivery</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {filtered.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => setActiveOrder(o)}
                  className="cursor-pointer hover:bg-surface-muted"
                >
                  <td className="px-md py-md font-mono text-mono-sm text-primary">{o.id}</td>
                  <td className="px-md py-md font-medium">{o.customer}</td>
                  <td className="px-md py-md">{o.summary}</td>
                  <td className="px-md py-md text-right font-medium">{formatINR(o.total)}</td>
                  <td className="px-md py-md text-right text-on-success-soft">{formatINR(o.advance)}</td>
                  <td className="px-md py-md text-right text-on-warning-soft">{formatINR(o.balance)}</td>
                  <td className="px-md py-md">{o.schedule}</td>
                  <td className="px-md py-md">
                    <span className={`px-sm py-xs rounded-full text-label-sm ${badgeClass(o.status)}`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="px-md py-md text-right text-primary font-label">
                    {o.status === 'Ready' ? 'Convert to POS' : 'View'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {/* Order Detail Drawer */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-on-background/40"
          onClick={(e) => e.target === e.currentTarget && setActiveOrder(null)}
        >
          <div className="w-full max-w-md bg-surface h-full overflow-y-auto border-l border-border p-lg sm:p-xl flex flex-col justify-between gap-lg">
            <div className="flex flex-col gap-md">
              <div className="flex justify-between items-start border-b border-border pb-md">
                <div>
                  <span className="font-mono text-mono-sm text-primary">{activeOrder.id}</span>
                  <h2 className="font-headline text-headline-md mt-xs">{activeOrder.customer}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveOrder(null)}
                  className="p-xs text-on-surface-muted hover:text-on-surface"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-body-sm text-on-surface-muted">{activeOrder.items}</p>
              <div className="p-md rounded-sm bg-background border border-border text-body-sm flex flex-col gap-xs">
                <div className="flex justify-between">
                  <span>Total amount</span>
                  <strong className="tabular-nums">{formatINR(activeOrder.total)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Advance received</span>
                  <strong className="text-success tabular-nums">{formatINR(activeOrder.advance)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Balance due</span>
                  <strong className="text-on-warning-soft tabular-nums">{formatINR(activeOrder.balance)}</strong>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-sm pt-md border-t border-border">
              {activeOrder.status !== 'Completed' && activeOrder.status !== 'Cancelled' && (
                <>
                  <div className="grid grid-cols-3 gap-xs">
                    {['Preparing', 'Ready', 'Cancelled'].map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        disabled={activeOrder.status === nextStatus}
                        onClick={async () => {
                          await updateCustomerOrderStatus(activeOrder.id, nextStatus);
                          setActiveOrder((prev) => (prev ? { ...prev, status: nextStatus } : null));
                        }}
                        className="py-xs px-sm rounded-sm border border-border text-label-sm font-label hover:bg-surface-muted disabled:opacity-50"
                      >
                        Mark {nextStatus}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConvertToPos(activeOrder)}
                    className="w-full py-md px-lg rounded-sm bg-primary text-center text-on-primary text-label-lg font-label hover:bg-primary-dark"
                  >
                    Convert to POS Invoice (No Duplicate Stock Deduction)
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Customer Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <div className="flex items-center justify-between border-b border-border pb-sm">
              <h2 className="font-headline text-headline-md text-on-surface">
                New Bulk / Advance Customer Order
              </h2>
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
                <span className="text-label-md text-on-surface">Customer</span>
                {customers.length > 0 ? (
                  <CustomSelect
                    searchable
                    searchPlaceholder="Search customer name or mobile..."
                    value={newOrder.customer}
                    onChange={(val) => setNewOrder({ ...newOrder, customer: val })}
                    options={customers.map((c) => ({
                      value: c.name,
                      label: c.name,
                      searchText: `${c.name} ${c.mobile || ''}`,
                    }))}
                  />
                ) : (
                  <input
                    type="text"
                    placeholder="Customer or hotel name"
                    value={newOrder.customer}
                    onChange={(e) => setNewOrder({ ...newOrder, customer: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border"
                  />
                )}
              </label>
              <label className="flex flex-col gap-xs sm:col-span-2">
                <span className="text-label-md text-on-surface">Products &amp; Cuts</span>
                <input
                  type="text"
                  value={newOrder.items}
                  onChange={(e) => setNewOrder({ ...newOrder, items: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Order Type</span>
                <CustomSelect
                  value={newOrder.type}
                  onChange={(val) => setNewOrder({ ...newOrder, type: val })}
                  options={[
                    { value: 'Advance & Bulk', label: 'Advance Bulk Order' },
                    { value: 'Pickup', label: 'Scheduled Pickup' },
                    { value: 'Delivery', label: 'Delivery' },
                  ]}
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Pickup / Delivery Time</span>
                <input
                  type="text"
                  value={newOrder.schedule}
                  onChange={(e) => setNewOrder({ ...newOrder, schedule: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Total Amount (₹)</span>
                <input
                  type="number"
                  value={newOrder.total}
                  onChange={(e) => setNewOrder({ ...newOrder, total: Number(e.target.value) })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Advance Received (₹)</span>
                <input
                  type="number"
                  value={newOrder.advance}
                  onChange={(e) => setNewOrder({ ...newOrder, advance: Number(e.target.value) })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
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
                disabled={!newOrder.customer.trim() || !newOrder.items.trim()}
                onClick={async () => {
                  await createCustomerOrder({
                    ...newOrder,
                    customer: newOrder.customer.trim(),
                    items: newOrder.items.trim(),
                    summary: newOrder.items.trim(),
                    balance: Math.max(0, Number(newOrder.total) - Number(newOrder.advance)),
                  });
                  setNewOrder((prev) => ({ ...prev, items: '', total: 0, advance: 0 }));
                  setCreateOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Confirm Customer Order
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
