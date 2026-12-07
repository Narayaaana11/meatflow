import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

export default function NotificationsPage() {
  const {
    notifications = [],
    cutInventory = [],
    purchaseOrders = [],
    livestock = [],
    customers = [],
    pendingUpiBills = [],
    markAllNotificationsRead,
  } = useMeatFlow();
  const [filter, setFilter] = useState('All');

  const allAlerts = useMemo(() => {
    const live = [];
    for (const c of cutInventory) {
      const avail = Number(c.available || 0);
      const reorder = Number(c.reorder || 0);
      if (avail <= reorder) {
        live.push({
          id: `live-low-${c.id}`,
          type: 'Low & Critical Stock',
          tone: avail <= 0 ? 'danger' : 'warning',
          badge: avail <= 0 ? 'OUT OF STOCK' : 'LOW STOCK',
          title: `${c.product} ${avail <= 0 ? 'is out of stock' : 'stock is low'}`,
          desc: `${avail.toFixed(2)} kg available · Reorder level ${reorder.toFixed(2)} kg`,
          actionPath: '/cut-inventory',
          actionLabel: 'Inspect Stock',
          read: false,
        });
      }
    }
    for (const l of livestock) {
      if (l.status === 'Dead' && !l.mortalityReviewed) {
        live.push({
          id: `live-dead-${l.id}`,
          type: 'Livestock Deaths',
          tone: 'danger',
          badge: 'MORTALITY REVIEW',
          title: `Livestock death requires review (${l.shortId || l.id})`,
          desc: `${l.breed || l.category} · ${Number(l.weight || 0).toFixed(2)} kg · ${l.supplier || 'Supplier'}`,
          actionPath: '/livestock',
          actionLabel: 'Audit Mortality',
          read: false,
        });
      }
    }
    for (const po of purchaseOrders) {
      if (po.status === 'Pending' || po.status === 'Partial') {
        live.push({
          id: `live-po-${po.id}`,
          type: 'Low & Critical Stock',
          tone: 'warning',
          badge: po.status === 'Partial' ? 'PARTIAL PO' : 'PENDING PO',
          title: `Pending purchase receipt (${po.id})`,
          desc: `${po.supplier} · ${po.product} (${Number(po.receivedWt || 0).toFixed(2)} / ${Number(po.expectedWt || 0).toFixed(2)} kg)`,
          actionPath: '/purchase-orders',
          actionLabel: 'Receive Stock',
          read: false,
        });
      }
    }
    for (const cust of customers) {
      if (Number(cust.pending || 0) > 0) {
        live.push({
          id: `live-cust-${cust.id}`,
          type: 'Pending Payments',
          tone: 'warning',
          badge: 'CREDIT DUE',
          title: `Customer credit due: ${cust.name}`,
          desc: `${formatINR(cust.pending)} pending across ${cust.orders || 0} order(s)`,
          actionPath: '/customers',
          actionLabel: 'Collect Payment',
          read: false,
        });
      }
    }
    for (const b of pendingUpiBills) {
      live.push({
        id: `live-upi-${b.intent.id}`,
        type: 'Pending Payments',
        tone: 'info',
        badge: 'UPI QR PENDING',
        title: `Pending UPI QR slip (${b.intent.id})`,
        desc: `${b.customerName} · ${formatINR(b.grandTotal || b.intent.amount || 0)}`,
        actionPath: '/pending-qr-payments',
        actionLabel: 'Review QR Slip',
        read: false,
      });
    }

    const seenTitles = new Set(notifications.map((n) => String(n.title || '').toLowerCase()));
    const dedupedLive = live.filter((item) => !seenTitles.has(item.title.toLowerCase()));
    return [...notifications, ...dedupedLive];
  }, [notifications, cutInventory, purchaseOrders, livestock, customers, pendingUpiBills]);

  const filtered = allAlerts.filter((n) => filter === 'All' || n.type === filter);
  const pager = usePagination(filtered, 15);

  const toneStyles = (tone) => {
    if (tone === 'danger') {
      return {
        border: 'border-danger/40',
        badge: 'bg-danger-soft text-on-danger-soft',
        cta: 'bg-primary text-on-primary',
      };
    }
    if (tone === 'warning') {
      return {
        border: 'border-warning/40',
        badge: 'bg-warning-soft text-on-warning-soft',
        cta: 'border border-border text-on-surface hover:bg-surface-muted',
      };
    }
    return {
      border: 'border-border',
      badge: 'bg-info-soft text-on-info-soft',
      cta: 'border border-border text-on-surface hover:bg-surface-muted',
    };
  };

  return (
    <AppShell
      title="Alerts Center"
      headerRight={
        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="px-md py-xs rounded-sm border border-border text-label-md font-label hover:bg-surface-muted"
        >
          Mark all as read
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Stock Alerts &amp; Operational Notifications
        </h1>

        <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start">
          {['All', 'Low & Critical Stock', 'Livestock Deaths', 'Pending Payments', 'API & Sync'].map(
            (tab) => (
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
                {tab === 'All' ? `All (${allAlerts.length})` : tab}
              </button>
            )
          )}
        </div>

        <div className="flex flex-col gap-md">
          {filtered.length === 0 ? (
            <div className="bg-surface border border-border rounded p-xl text-center text-body-sm text-on-surface-muted">
              No operational alerts in this category right now.
            </div>
          ) : (
            pager.paginatedItems.map((n) => {
              const st = toneStyles(n.tone);
              return (
                <div
                  key={n.id}
                  className={`bg-surface border ${st.border} rounded p-lg flex flex-wrap items-center justify-between gap-md ${
                    n.read ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex items-start gap-md">
                    <span className={`px-sm py-xs rounded-full text-label-sm font-label shrink-0 ${st.badge}`}>
                      {n.badge}
                    </span>
                    <div>
                      <h2 className="text-label-lg font-label text-on-surface">{n.title}</h2>
                      <p className="text-body-sm text-on-surface-muted">{n.desc}</p>
                    </div>
                  </div>
                  <Link
                    to={n.actionPath}
                    className={`px-md py-xs rounded-sm text-label-md font-label shrink-0 ${st.cta}`}
                  >
                    {n.actionLabel}
                  </Link>
                </div>
              );
            })
          )}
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
    </AppShell>
  );
}
