import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';
import { printThermalReceipt } from '../lib/printReceipt';

export default function TransactionsPage() {
  const {
    shop,
    transactions,
    customers,
    upiEconomics = {
      upiOrdersCount: 0,
      totalUpiCollected: 0,
      totalMdrFee: 0,
      totalGatewaySavings: 0,
      totalPlatformCommission: 0,
    },
    settleTransaction,
    refundTransaction,
    hasPermission,
  } = useMeatFlow();
  const [filter, setFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [selectedTxn, setSelectedTxn] = useState(null);

  const branchFiltered = transactions.filter(
    (t) => branchFilter === 'All' || (t.branch || shop.branch) === branchFilter
  );

  const filtered = branchFiltered.filter((t) => {
    if (filter === 'All') return true;
    if (filter === 'Pending') return t.status === 'Pending' || t.status === 'Partial';
    if (filter === 'Refunded') return t.status === 'Refunded';
    return t.method.toLowerCase().includes(filter.toLowerCase());
  });
  const pager = usePagination(filtered, 15);

  const totalOutstanding = customers.reduce((acc, c) => acc + c.pending, 0);
  const nonRefunded = branchFiltered.filter((t) => t.status !== 'Refunded');
  const cashTotal = nonRefunded.filter((t) => t.method === 'Cash').reduce((acc, t) => acc + t.collected, 0);
  const upiTotal = nonRefunded.filter((t) => t.method === 'UPI').reduce((acc, t) => acc + t.collected, 0);
  const cardTotal = nonRefunded.filter((t) => t.method === 'Card').reduce((acc, t) => acc + t.collected, 0);
  const pendingTxnsTotal = nonRefunded
    .filter((t) => t.status === 'Pending' || t.status === 'Partial')
    .reduce((acc, t) => acc + Math.max(0, t.billValue - t.collected), 0);
  const refundedTotal = branchFiltered
    .filter((t) => t.status === 'Refunded')
    .reduce((acc, t) => acc + t.collected, 0);
  const collectedTotal = nonRefunded.reduce((acc, t) => acc + t.collected, 0);

  const badgeClass = (status) => {
    if (status === 'Paid') return 'bg-success-soft text-on-success-soft';
    if (status === 'Partial') return 'bg-warning-soft text-on-warning-soft';
    return 'bg-danger-soft text-on-danger-soft';
  };

  return (
    <AppShell
      title="Transactions & Payments"
      headerRight={<span className="text-label-md text-on-surface-muted tabular-nums">{formatTodayIST()}</span>}
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Transactions &amp; Payment Ledger
          </h1>
          <p className="text-body-sm text-on-surface-muted">
            Click any transaction row to inspect invoice breakdown, settle pending balance, or issue a refund
          </p>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-md">
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Total collected</span>
            <p className="font-headline text-headline-md text-primary tabular-nums mt-xs">
              {formatINR(collectedTotal)}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Cash</span>
            <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(cashTotal)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">UPI</span>
            <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(upiTotal)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Card</span>
            <p className="font-headline text-headline-md tabular-nums mt-xs">{formatINR(cardTotal)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Pending bills</span>
            <p className="font-headline text-headline-md text-on-warning-soft tabular-nums mt-xs">{formatINR(pendingTxnsTotal)}</p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Refunds</span>
            <p className="font-headline text-headline-md text-danger tabular-nums mt-xs">
              {formatINR(refundedTotal)}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-md">
            <span className="text-label-sm text-on-surface-muted">Total outstanding</span>
            <p className="font-headline text-headline-md text-on-warning-soft tabular-nums mt-xs">
              {formatINR(totalOutstanding)}
            </p>
          </div>
        </section>

        <section className="bg-surface border border-border rounded p-md grid grid-cols-2 lg:grid-cols-4 gap-md">
          <div>
            <span className="text-label-sm text-on-surface-muted">Dynamic UPI Provider</span>
            <p className="font-mono text-label-md font-bold text-on-surface mt-xs">
              {shop.upiProvider || 'DIRECT_VPA'} ({upiEconomics.upiOrdersCount} paid)
            </p>
          </div>
          <div>
            <span className="text-label-sm text-on-surface-muted">Gateway MDR Paid</span>
            <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
              ₹{Number(upiEconomics.totalMdrFee || 0).toFixed(2)}
            </p>
          </div>
          <div>
            <span className="text-label-sm text-on-surface-muted">Est. Gateway Fees Saved (vs 2.36%)</span>
            <p className="font-headline text-headline-sm text-success tabular-nums mt-xs">
              ₹{Number(upiEconomics.totalGatewaySavings || 0).toFixed(2)}
            </p>
          </div>
          <div>
            <span className="text-label-sm text-on-surface-muted">Platform Fee Tracked</span>
            <p className="font-headline text-headline-sm text-primary tabular-nums mt-xs">
              ₹{Number(upiEconomics.totalPlatformCommission || 0).toFixed(2)}
            </p>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start">
            {['All', 'Cash', 'UPI', 'Card', 'Pending', 'Refunded'].map((tab) => (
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
                {tab}
              </button>
            ))}
          </div>
          {(shop.branches || []).length > 1 && (
            <CustomSelect
              ariaLabel="Filter transactions by branch"
              size="sm"
              className="min-w-[150px]"
              value={branchFilter}
              onChange={(val) => setBranchFilter(val)}
              options={[
                { value: 'All', label: 'All Branches' },
                ...(shop.branches || []).map((b) => ({ value: b, label: b })),
              ]}
            />
          )}
        </div>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Transaction ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Invoice ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Customer</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Type</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Method</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Bill Value</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Collected</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Date &amp; Time</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-md py-xl text-center text-on-surface-muted">
                    No transactions matching "{filter}".
                  </td>
                </tr>
              ) : (
                pager.paginatedItems.map((t) => (
                  <tr
                    key={t.txnId}
                    onClick={() => setSelectedTxn(t)}
                    className="cursor-pointer hover:bg-surface-muted"
                  >
                    <td className="px-md py-md font-mono text-mono-sm text-primary">{t.txnId}</td>
                    <td className="px-md py-md font-mono text-mono-sm">{t.invoiceId}</td>
                    <td className="px-md py-md">{t.customer}</td>
                    <td className="px-md py-md">{t.type}</td>
                    <td className="px-md py-md">{t.method}</td>
                    <td className="px-md py-md text-right">{formatINR(t.billValue)}</td>
                    <td
                      className={`px-md py-md text-right font-medium ${
                        t.collected >= t.billValue ? 'text-on-success-soft' : 'text-on-warning-soft'
                      }`}
                    >
                      {formatINR(t.collected)}
                    </td>
                    <td className="px-md py-md">{t.datetime}</td>
                    <td className="px-md py-md">
                      <span className={`px-sm py-xs rounded-full text-label-sm ${badgeClass(t.status)}`}>
                        {t.status === 'Paid' ? 'Completed' : t.status}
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
        </div>
      </main>

      {selectedTxn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && setSelectedTxn(null)}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-start justify-between border-b border-border pb-sm">
              <div>
                <span className="font-mono text-mono-sm text-primary">{selectedTxn.txnId}</span>
                <h2 className="font-headline text-headline-md text-on-surface mt-xs">
                  {selectedTxn.invoiceId} · {selectedTxn.customer}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="p-xs text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-body-sm text-on-surface-muted">{selectedTxn.detail}</p>
            <div className="p-md rounded-sm bg-background border border-border text-body-sm flex flex-col gap-xs tabular-nums">
              <div className="flex justify-between">
                <span>Bill Value</span>
                <strong>{formatINR(selectedTxn.billValue)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Collected ({selectedTxn.method})</span>
                <strong className="text-success">{formatINR(selectedTxn.collected)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Status</span>
                <strong>{selectedTxn.status}</strong>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => {
                  printThermalReceipt({
                    shop,
                    invoiceId: selectedTxn.invoiceId,
                    customerName: selectedTxn.customer,
                    items:
                      selectedTxn.items && selectedTxn.items.length > 0
                        ? selectedTxn.items
                        : [{ name: selectedTxn.product, weight: 1, rate: selectedTxn.billValue }],
                    discount: selectedTxn.discount || 0,
                    grandTotal: selectedTxn.billValue,
                    amountReceived: selectedTxn.collected,
                    pending: Math.max(0, selectedTxn.billValue - selectedTxn.collected),
                    paymentMode: selectedTxn.method,
                  });
                }}
                className="px-md py-sm rounded-sm border border-border text-label-md inline-flex items-center gap-xs hover:bg-surface-muted"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              {hasPermission('pos') && selectedTxn.status !== 'Paid' && selectedTxn.status !== 'Refunded' && (
                <button
                  type="button"
                  onClick={async () => {
                    await settleTransaction(selectedTxn.txnId);
                    setSelectedTxn(null);
                  }}
                  className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
                >
                  Mark Settled
                </button>
              )}
              {hasPermission('refunds') && selectedTxn.status !== 'Refunded' && (
                <button
                  type="button"
                  onClick={async () => {
                    await refundTransaction(selectedTxn.txnId);
                    setSelectedTxn(null);
                  }}
                  className="px-md py-sm rounded-sm bg-danger-soft text-on-danger-soft border border-danger text-label-md"
                >
                  Issue Refund
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
