import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function CustomerOrdersPage() {
  const {
    customerOrders,
    catalog,
    createCustomerOrder,
    updateCustomerOrderStatus,
    customers,
    setPosPreload,
    showToast,
  } = useMeatFlow();
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const navigate = useNavigate();

  const allCatalogItems = useMemo(
    () => [
      ...(catalog.chicken || []),
      ...(catalog.mutton || []),
      ...(catalog.seafood || []),
      ...(catalog.pork || []),
      ...(catalog.beef || []),
      ...(catalog.other || []),
    ],
    [catalog]
  );

  const [quickCutName, setQuickCutName] = useState(allCatalogItems[0]?.name || '');
  const [quickCutKg, setQuickCutKg] = useState(5);

  const [newOrder, setNewOrder] = useState({
    customer: customers[0]?.name || '',
    items: '',
    type: 'Advance & Bulk',
    schedule: `${formatTodayIST()}, 06:30 PM`,
    total: 0,
    advance: 0,
    advanceMethod: 'UPI',
  });

  useEffect(() => {
    if (!newOrder.customer && customers[0]?.name) {
      setNewOrder((prev) => ({ ...prev, customer: customers[0].name }));
    }
  }, [customers, newOrder.customer]);

  useEffect(() => {
    if (!quickCutName && allCatalogItems[0]?.name) {
      setQuickCutName(allCatalogItems[0].name);
    }
  }, [allCatalogItems, quickCutName]);

  const q = search.trim().toLowerCase();
  const filtered = customerOrders.filter((o) => {
    const matchesTab = filter === 'All' || o.type === filter;
    if (!matchesTab) return false;
    if (!q) return true;
    return (
      String(o.id || '').toLowerCase().includes(q) ||
      String(o.customer || '').toLowerCase().includes(q) ||
      String(o.summary || o.items || '').toLowerCase().includes(q)
    );
  });

  const activeOrders = customerOrders.filter((o) => o.status !== 'Completed' && o.status !== 'Cancelled');
  const readyCount = customerOrders.filter((o) => o.status === 'Ready').length;
  const totalReceivable = activeOrders.reduce((acc, o) => acc + Number(o.balance || 0), 0);

  const handleAddCutToOrder = () => {
    const item = allCatalogItems.find((c) => c.name === quickCutName);
    const kg = Number(quickCutKg) || 0;
    if (!item || kg <= 0) return;
    const rate = Number(item.wholesale || item.retail || 0);
    const lineCost = Math.round(kg * rate);
    const snippet = `${item.name} (${kg} ${item.unit === 'tray' ? 'tray' : 'kg'})`;
    setNewOrder((prev) => ({
      ...prev,
      items: prev.items.trim() ? `${prev.items.trim()}, ${snippet}` : snippet,
      total: Math.max(0, Number(prev.total || 0) + lineCost),
    }));
  };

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
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start">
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

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total Orders</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">{customerOrders.length}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Active / Open</span>
            <p className="font-display text-display-sm text-primary tabular-nums mt-xs">{activeOrders.length}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Ready for Pickup</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">{readyCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Balance Receivable</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {formatINR(totalReceivable)}
            </p>
          </div>
        </section>

        <div className="relative flex items-center max-w-md">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-md pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, hotel/customer, or cuts..."
            className="w-full pl-2xl pr-md py-sm rounded-sm border border-border bg-surface text-body-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden flex flex-col gap-sm">
          {filtered.length === 0 ? (
            <div className="bg-surface border border-border rounded p-xl text-center flex flex-col items-center gap-sm">
              <p className="text-body-sm text-on-surface-muted">
                No customer or bulk orders yet. Create an advance hotel, catering, or pickup order.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label"
              >
                + New Bulk / Advance Order
              </button>
            </div>
          ) : (
            filtered.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setActiveOrder(o)}
                className="text-left bg-surface border border-border rounded p-md flex flex-col gap-sm hover:border-primary"
              >
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <span className="font-mono text-mono-sm text-primary">{o.id}</span>
                    <p className="font-medium text-on-surface truncate">{o.customer}</p>
                    <p className="text-body-sm text-on-surface-muted line-clamp-2">{o.summary}</p>
                  </div>
                  <span className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${badgeClass(o.status)}`}>
                    {o.status}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-xs pt-xs border-t border-border text-label-sm tabular-nums">
                  <div>
                    <span className="text-on-surface-muted block">Total</span>
                    <strong>{formatINR(o.total)}</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Advance</span>
                    <strong className="text-success">{formatINR(o.advance)}</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Balance</span>
                    <strong className="text-on-warning-soft">{formatINR(o.balance)}</strong>
                  </div>
                </div>
                <div className="flex items-center justify-between text-label-sm text-on-surface-muted pt-xs border-t border-border">
                  <span>{o.schedule}</span>
                  <span className="text-primary font-label">
                    {o.status === 'Ready' ? 'Convert to POS →' : 'Manage →'}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                    No customer or bulk orders found. Click <strong>+ New Bulk / Advance Order</strong> to add one.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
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
                    <td className="px-md py-md text-right text-primary font-label whitespace-nowrap">
                      {o.status === 'Ready' ? 'Convert to POS' : 'View'}
                    </td>
                  </tr>
                ))
              )}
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
                  {Number(activeOrder.balance || 0) > 0 ? (
                    <button
                      type="button"
                      onClick={() => handleConvertToPos(activeOrder)}
                      className="w-full py-md px-lg rounded-sm bg-primary text-center text-on-primary text-label-lg font-label hover:bg-primary-dark"
                    >
                      Convert to POS Invoice ({formatINR(activeOrder.balance)} due)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateCustomerOrderStatus(activeOrder.id, 'Completed');
                        setActiveOrder((prev) => (prev ? { ...prev, status: 'Completed' } : null));
                      }}
                      className="w-full py-md px-lg rounded-sm bg-success text-center text-on-primary text-label-lg font-label hover:opacity-90"
                    >
                      Mark Completed (Fully Paid)
                    </button>
                  )}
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
              {allCatalogItems.length > 0 && (
                <div className="sm:col-span-2 p-sm rounded-sm bg-background border border-border flex flex-col gap-xs">
                  <span className="text-label-sm text-on-surface-muted">Quick Add Cut from Catalog (auto-calculates total)</span>
                  <div className="flex flex-col sm:flex-row gap-xs">
                    <CustomSelect
                      searchable
                      searchPlaceholder="Search cut..."
                      className="flex-1"
                      value={quickCutName}
                      onChange={(val) => setQuickCutName(val)}
                      options={allCatalogItems.map((c) => ({
                        value: c.name,
                        label: `${c.name} (₹${c.wholesale || c.retail}/${c.unit === 'tray' ? 'tray' : 'kg'})`,
                      }))}
                    />
                    <div className="flex gap-xs">
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={quickCutKg}
                        onChange={(e) => setQuickCutKg(e.target.value)}
                        className="w-20 px-sm py-xs rounded-sm border border-border bg-surface text-right tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddCutToOrder}
                        className="px-md py-xs rounded-sm bg-primary-soft text-on-primary-soft text-label-md font-label inline-flex items-center gap-xs shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <label className="flex flex-col gap-xs sm:col-span-2">
                <span className="text-label-md text-on-surface">Products &amp; Cuts</span>
                <input
                  type="text"
                  placeholder="e.g. Chicken Curry Cut (20 kg), Boneless (5 kg)"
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
                  onChange={(e) => setNewOrder({ ...newOrder, total: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Advance Received (₹)</span>
                <input
                  type="number"
                  value={newOrder.advance}
                  onChange={(e) => setNewOrder({ ...newOrder, advance: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              {Number(newOrder.advance) > 0 && (
                <label className="flex flex-col gap-xs sm:col-span-2">
                  <span className="text-label-md text-on-surface">Advance Payment Mode (logged to Transactions)</span>
                  <CustomSelect
                    value={newOrder.advanceMethod}
                    onChange={(val) => setNewOrder({ ...newOrder, advanceMethod: val })}
                    options={['UPI', 'Cash', 'Card', 'Bank']}
                  />
                </label>
              )}
              <div className="sm:col-span-2 p-sm rounded-sm bg-background border border-border flex items-center justify-between text-body-sm">
                <span className="text-on-surface-muted">Remaining Balance Due on Pickup/Delivery</span>
                <strong className="text-primary tabular-nums">
                  {formatINR(Math.max(0, Number(newOrder.total || 0) - Number(newOrder.advance || 0)))}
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
                disabled={!newOrder.customer.trim() || !newOrder.items.trim()}
                onClick={async () => {
                  await createCustomerOrder({
                    ...newOrder,
                    total: Number(newOrder.total) || 0,
                    advance: Number(newOrder.advance) || 0,
                    customer: newOrder.customer.trim(),
                    items: newOrder.items.trim(),
                    summary: newOrder.items.trim(),
                    balance: Math.max(0, (Number(newOrder.total) || 0) - (Number(newOrder.advance) || 0)),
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
