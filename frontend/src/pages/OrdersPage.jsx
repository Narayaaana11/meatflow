import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, MessageCircle, Printer, Search, ShoppingBag, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';
import { printThermalReceipt, shareReceiptWhatsApp } from '../lib/printReceipt';

function parseDateISTKey(rawDate) {
  if (!rawDate) return '';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function matchesDateRange(rawDate, displayDate, range) {
  if (range === 'All') return true;
  const now = new Date();
  const todayKey = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todayDisplay = formatTodayIST();

  const itemKey = parseDateISTKey(rawDate);
  if (range === 'Today') {
    if (itemKey) return itemKey === todayKey;
    return String(displayDate || '').includes(todayDisplay);
  }
  const d = rawDate ? new Date(rawDate) : null;
  if (!d || Number.isNaN(d.getTime())) return true;
  const diffDays = (now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000);
  if (range === '7 days') return diffDays <= 7;
  if (range === 'This month') return diffDays <= 31;
  return true;
}

export default function OrdersPage() {
  const {
    shop,
    transactions = [],
    customerOrders = [],
    pendingUpiBills = [],
    expiredUpiBills = [],
    refreshPendingUpiBills,
    hasPermission,
  } = useMeatFlow();

  useEffect(() => {
    if (hasPermission('pos')) {
      refreshPendingUpiBills();
    }
  }, [hasPermission, refreshPendingUpiBills]);

  const [dateRange, setDateRange] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todayDisplay = formatTodayIST();

  const unifiedOrders = useMemo(() => {
    const list = [];

    for (const t of transactions) {
      if (t.type === 'Credit settlement') continue;
      list.push({
        uid: `pos-${t.txnId || t.invoiceId}`,
        orderId: t.invoiceId || t.txnId,
        source: 'POS Bill',
        customer: t.customer || 'Walk-in Customer',
        itemsSummary: t.detail || t.product || 'POS Order',
        total: Number(t.billValue || 0),
        paid: Number(t.collected || 0),
        due: Math.max(0, Number(t.billValue || 0) - Number(t.collected || 0)),
        paymentMode: t.method || 'Cash',
        status: t.status || 'Paid',
        branch: t.branch || shop.branch || 'Main Counter',
        dateLabel: t.date || todayDisplay,
        rawDate: t.createdIso || t.createdAt || '',
        raw: t,
      });
    }

    for (const b of pendingUpiBills) {
      list.push({
        uid: `upi-pending-${b.intent.id}`,
        orderId: b.intent.id,
        source: 'UPI QR Pending',
        customer: b.customerName || 'Walk-in Customer',
        itemsSummary: (b.items || []).map((i) => `${i.name} (${i.weight}${i.unit === 'tray' ? ' tray' : ' kg'})`).join(', ') || `${b.items?.length || 0} item(s)`,
        total: Number(b.intent?.payableAmount || b.grandTotal || 0),
        paid: 0,
        due: Number(b.intent?.payableAmount || b.grandTotal || 0),
        paymentMode: 'UPI QR',
        status: b.intent?.status || 'PENDING',
        branch: b.intent?.branch || shop.branch || 'Main Counter',
        dateLabel: todayDisplay,
        rawDate: b.intent?.createdAt || new Date().toISOString(),
        raw: b,
      });
    }

    for (const b of expiredUpiBills) {
      list.push({
        uid: `upi-exp-${b.intent.id}`,
        orderId: b.intent.id,
        source: 'UPI QR Pending',
        customer: b.customerName || 'Walk-in Customer',
        itemsSummary: (b.items || []).map((i) => `${i.name}`).join(', ') || `${b.items?.length || 0} item(s)`,
        total: Number(b.intent?.payableAmount || b.grandTotal || 0),
        paid: 0,
        due: Number(b.intent?.payableAmount || b.grandTotal || 0),
        paymentMode: 'UPI QR',
        status: 'EXPIRED',
        branch: b.intent?.branch || shop.branch || 'Main Counter',
        dateLabel: todayDisplay,
        rawDate: b.intent?.createdAt || '',
        raw: b,
      });
    }

    for (const o of customerOrders) {
      list.push({
        uid: `bulk-${o.id}`,
        orderId: o.id,
        source: 'Bulk / Advance',
        customer: o.customer || 'Customer',
        itemsSummary: o.summary || o.items || 'Custom Order',
        total: Number(o.total || 0),
        paid: Number(o.advance || 0),
        due: Number(o.balance || 0),
        paymentMode: o.type || 'Advance & Bulk',
        status: o.status || 'Confirmed',
        branch: o.branch || shop.branch || 'Main Counter',
        dateLabel: o.schedule || todayDisplay,
        rawDate: o.createdAt || '',
        raw: o,
      });
    }

    return list;
  }, [transactions, pendingUpiBills, expiredUpiBills, customerOrders, shop.branch, todayDisplay]);

  const q = search.trim().toLowerCase();
  const filteredOrders = useMemo(() => {
    return unifiedOrders.filter((o) => {
      if (branchFilter !== 'All' && o.branch !== branchFilter) return false;
      if (sourceFilter !== 'All' && o.source !== sourceFilter) return false;
      if (!matchesDateRange(o.rawDate, o.dateLabel, dateRange)) return false;
      if (q) {
        const hay = `${o.orderId} ${o.customer} ${o.itemsSummary} ${o.paymentMode} ${o.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedOrders, branchFilter, sourceFilter, dateRange, q]);

  const pager = usePagination(filteredOrders, 15);

  const todayOrdersCount = useMemo(
    () =>
      unifiedOrders.filter((o) => {
        const k = parseDateISTKey(o.rawDate);
        return k ? k === todayKey : String(o.dateLabel || '').includes(todayDisplay);
      }).length,
    [unifiedOrders, todayKey, todayDisplay]
  );

  const totalOrderValue = filteredOrders
    .filter((o) => o.status !== 'Refunded' && o.status !== 'Cancelled' && o.status !== 'EXPIRED')
    .reduce((acc, o) => acc + o.total, 0);

  const totalPendingDue = filteredOrders
    .filter((o) => o.status !== 'Refunded' && o.status !== 'Cancelled' && o.status !== 'EXPIRED')
    .reduce((acc, o) => acc + o.due, 0);

  const statusBadgeClass = (status) => {
    if (['Paid', 'Completed', 'Ready'].includes(status)) return 'bg-success-soft text-on-success-soft';
    if (['PENDING', 'Partial', 'Pending', 'Confirmed', 'Preparing'].includes(status)) {
      return 'bg-warning-soft text-on-warning-soft';
    }
    return 'bg-danger-soft text-on-danger-soft';
  };

  const sourceBadgeClass = (source) => {
    if (source === 'POS Bill') return 'bg-primary-soft text-on-primary-soft';
    if (source === 'UPI QR Pending') return 'bg-info-soft text-on-info-soft';
    return 'bg-surface-muted text-on-surface';
  };

  return (
    <AppShell
      title="All Orders"
      headerRight={
        hasPermission('pos') ? (
          <Link
            to="/pos"
            className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
          >
            <Calculator className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">New POS Order</span>
            <span className="sm:hidden">POS</span>
          </Link>
        ) : null
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">All Orders (Daily &amp; Complete)</h1>
            <p className="text-body-sm text-on-surface-muted">
              Unified view of daily POS bills, pending UPI QR orders, and advance/bulk customer orders
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-sm">
            <div className="inline-flex flex-wrap rounded-sm border border-border bg-surface p-xs gap-xs">
              {['Today', '7 days', 'This month', 'All'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setDateRange(label)}
                  className={
                    dateRange === label
                      ? 'px-md py-xs rounded-xs bg-primary-soft text-on-primary-soft text-label-md font-label'
                      : 'px-md py-xs rounded-xs text-on-surface-muted hover:text-on-surface text-label-md font-label'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <CustomSelect
              ariaLabel="Filter orders by branch"
              size="sm"
              className="min-w-[145px]"
              value={branchFilter}
              onChange={(val) => setBranchFilter(val)}
              options={[
                { value: 'All', label: 'All Branches' },
                ...(shop.branches || []).map((b) => ({ value: b, label: b })),
              ]}
            />
          </div>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Orders Shown</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {filteredOrders.length}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Today&apos;s Orders</span>
            <p className="font-display text-display-sm text-primary tabular-nums mt-xs">{todayOrdersCount}</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total Value</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">
              {formatINR(totalOrderValue)}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Pending / Due</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {formatINR(totalPendingDue)}
            </p>
          </div>
        </section>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start">
            {['All', 'POS Bill', 'UPI QR Pending', 'Bulk / Advance'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSourceFilter(tab)}
                className={
                  sourceFilter === tab
                    ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                    : 'px-md py-xs rounded-xs text-on-surface-muted text-label-md font-label hover:text-on-surface'
                }
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full md:w-72">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-md pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, customer, cut..."
              className="w-full pl-2xl pr-md py-sm rounded-sm border border-border bg-surface text-body-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden flex flex-col gap-sm">
          {filteredOrders.length === 0 ? (
            <div className="bg-surface border border-border rounded p-xl text-center flex flex-col items-center gap-sm">
              <ShoppingBag className="w-8 h-8 text-on-surface-muted" />
              <p className="text-body-sm text-on-surface-muted">No orders match your current filters.</p>
            </div>
          ) : (
            pager.paginatedItems.map((o) => (
              <button
                key={o.uid}
                type="button"
                onClick={() => setSelectedOrder(o)}
                className="text-left bg-surface border border-border rounded p-md flex flex-col gap-sm hover:border-primary"
              >
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-xs flex-wrap">
                      <span className="font-mono text-mono-sm text-primary">{o.orderId}</span>
                      <span className={`px-xs py-0.5 rounded-xs text-label-sm ${sourceBadgeClass(o.source)}`}>
                        {o.source}
                      </span>
                    </div>
                    <p className="font-medium text-on-surface truncate mt-xs">{o.customer}</p>
                    <p className="text-body-sm text-on-surface-muted line-clamp-2">{o.itemsSummary}</p>
                  </div>
                  <span className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${statusBadgeClass(o.status)}`}>
                    {o.status}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-xs border-t border-border text-body-sm tabular-nums">
                  <span className="text-on-surface-muted">{o.dateLabel} · {o.paymentMode}</span>
                  <strong className="text-on-surface">{formatINR(o.total)}</strong>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Desktop Table View (md+) */}
        <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Order / Invoice ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Type</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Customer</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Items</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Amount</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Payment / Mode</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Date / Schedule</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                    No orders match your current filters.
                  </td>
                </tr>
              ) : (
                pager.paginatedItems.map((o) => (
                  <tr
                    key={o.uid}
                    onClick={() => setSelectedOrder(o)}
                    className="cursor-pointer hover:bg-surface-muted"
                  >
                    <td className="px-md py-md font-mono text-mono-sm text-primary whitespace-nowrap">
                      {o.orderId}
                    </td>
                    <td className="px-md py-md">
                      <span className={`px-sm py-xs rounded-xs text-label-sm whitespace-nowrap ${sourceBadgeClass(o.source)}`}>
                        {o.source}
                      </span>
                    </td>
                    <td className="px-md py-md font-medium text-on-surface">{o.customer}</td>
                    <td className="px-md py-md text-on-surface-muted max-w-xs truncate">{o.itemsSummary}</td>
                    <td className="px-md py-md text-right font-medium text-on-surface">{formatINR(o.total)}</td>
                    <td className="px-md py-md text-on-surface-muted">{o.paymentMode}</td>
                    <td className="px-md py-md text-on-surface-muted whitespace-nowrap">{o.dateLabel}</td>
                    <td className="px-md py-md">
                      <span className={`px-sm py-xs rounded-full text-label-sm ${statusBadgeClass(o.status)}`}>
                        {o.status}
                      </span>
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

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && setSelectedOrder(null)}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-start justify-between border-b border-border pb-sm">
              <div>
                <span className="font-mono text-mono-sm text-primary">{selectedOrder.orderId}</span>
                <h2 className="font-headline text-headline-md text-on-surface mt-xs">
                  {selectedOrder.customer}
                </h2>
                <span className="text-label-sm text-on-surface-muted">
                  {selectedOrder.source} · {selectedOrder.branch}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="p-xs text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-body-sm text-on-surface-muted">{selectedOrder.itemsSummary}</p>

            <div className="p-md rounded-sm bg-background border border-border text-body-sm flex flex-col gap-xs tabular-nums">
              <div className="flex justify-between">
                <span>Total Amount</span>
                <strong>{formatINR(selectedOrder.total)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Paid / Advance</span>
                <strong className="text-success">{formatINR(selectedOrder.paid)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Balance Due</span>
                <strong className="text-on-warning-soft">{formatINR(selectedOrder.due)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Status</span>
                <strong>{selectedOrder.status}</strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-sm pt-sm">
              {selectedOrder.source === 'POS Bill' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      printThermalReceipt({
                        shop,
                        invoiceId: selectedOrder.raw.invoiceId,
                        customerName: selectedOrder.customer,
                        items:
                          selectedOrder.raw.items || [
                            { name: selectedOrder.itemsSummary, weight: 1, rate: selectedOrder.total },
                          ],
                        total: selectedOrder.total,
                        paid: selectedOrder.paid,
                        pending: selectedOrder.due,
                        mode: selectedOrder.paymentMode,
                      })
                    }
                    className="flex-1 py-sm px-md rounded-sm border border-border text-label-md font-label inline-flex items-center justify-center gap-xs hover:bg-surface-muted"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Bill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      shareReceiptWhatsApp({
                        shop,
                        invoiceId: selectedOrder.raw.invoiceId,
                        customerName: selectedOrder.customer,
                        items:
                          selectedOrder.raw.items || [
                            { name: selectedOrder.itemsSummary, weight: 1, rate: selectedOrder.total },
                          ],
                        total: selectedOrder.total,
                        paid: selectedOrder.paid,
                        pending: selectedOrder.due,
                        mode: selectedOrder.paymentMode,
                      })
                    }
                    className="flex-1 py-sm px-md rounded-sm border border-border text-label-md font-label inline-flex items-center justify-center gap-xs hover:bg-surface-muted"
                  >
                    <MessageCircle className="w-4 h-4 text-success" />
                    <span>WhatsApp</span>
                  </button>
                </>
              )}
              {selectedOrder.source === 'UPI QR Pending' && (
                <Link
                  to="/pending-qr-payments"
                  className="w-full py-sm px-md rounded-sm bg-primary text-on-primary text-center text-label-md font-label hover:bg-primary-dark"
                >
                  Open in Pending QR Payments →
                </Link>
              )}
              {selectedOrder.source === 'Bulk / Advance' && (
                <Link
                  to="/customer-orders"
                  className="w-full py-sm px-md rounded-sm bg-primary text-on-primary text-center text-label-md font-label hover:bg-primary-dark"
                >
                  Manage in Customer Orders →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
