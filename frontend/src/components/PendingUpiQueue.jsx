import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Printer, QrCode, RefreshCw, X } from 'lucide-react';
import { formatINR } from '../context/MeatFlowContext';
import {
  generateQrDataUrl,
  printPrePaymentQrSlip,
  printThermalReceipt,
} from '../lib/printReceipt';

export default function PendingUpiQueue({
  shop,
  pendingUpiBills,
  setPendingUpiBills,
  expiredUpiBills = [],
  recentPaidBills,
  setRecentPaidBills,
  upiBusy,
  setUpiBusy,
  onFinalizePaidBill,
  checkUpiQrStatus,
  simulateUpiQrPaid,
  reopenUpiQrIntent,
  cancelUpiQrIntent,
  showToast,
}) {
  const [inspectUpiBill, setInspectUpiBill] = useState(null);
  const [upiUtrInput, setUpiUtrInput] = useState('');

  useEffect(() => {
    if (!inspectUpiBill) return;
    const stillPending = pendingUpiBills.some((b) => b.intent.id === inspectUpiBill.intent.id);
    if (!stillPending) {
      setInspectUpiBill(null);
      setUpiUtrInput('');
    }
  }, [pendingUpiBills, inspectUpiBill]);

  return (
    <>
      <section className="bg-surface border border-border rounded overflow-x-auto">
        <div className="px-lg py-md border-b border-border flex flex-wrap items-center justify-between gap-sm">
          <span className="inline-flex items-center gap-xs text-label-md font-label text-primary">
            <RefreshCw className={`w-3.5 h-3.5 ${pendingUpiBills.length > 0 ? 'animate-spin' : ''}`} />
            <span>
              Pending UPI QR Slips ({pendingUpiBills.length}) — checking automatically while you bill
            </span>
          </span>
          <Link to="/pos" className="text-label-sm font-label text-primary hover:underline">
            Back to POS Billing →
          </Link>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-border">
          {pendingUpiBills.length === 0 ? (
            <div className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
              No pending UPI QR slips right now. Generate a UPI QR bill in POS Billing to track it here.
            </div>
          ) : (
            pendingUpiBills.map((bill) => {
              const payableDisplay =
                Number(bill.intent.payableAmount || bill.grandTotal) % 1 === 0
                  ? formatINR(bill.grandTotal)
                  : `₹${Number(bill.intent.payableAmount).toFixed(2)}`;
              return (
                <div key={bill.intent.id} className="p-md flex flex-col gap-sm">
                  <div className="flex items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <span className="font-mono text-mono-sm font-bold text-primary">{bill.intent.id}</span>
                      <p className="font-medium text-on-surface truncate">{bill.customerName}</p>
                      <p className="text-label-sm text-on-surface-muted font-mono truncate">
                        {bill.items?.length || 0} item(s){bill.intent.upiVpa ? ` · ${bill.intent.upiVpa}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-primary tabular-nums">{payableDisplay}</p>
                      <span className="inline-block px-sm py-0.5 rounded-full bg-warning-soft text-on-warning-soft text-label-sm">
                        {bill.intent.status || 'PENDING'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        const qr = bill.qrDataUrl || (await generateQrDataUrl(bill.upiUri, 240));
                        setInspectUpiBill({ ...bill, qrDataUrl: qr });
                      }}
                      className="flex-1 min-w-[110px] py-xs px-sm rounded-xs border border-border bg-surface text-label-sm font-label inline-flex items-center justify-center gap-xs"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR / Confirm</span>
                    </button>
                    <button
                      type="button"
                      disabled={upiBusy}
                      onClick={async () => {
                        setUpiBusy(true);
                        try {
                          const res = await simulateUpiQrPaid(bill.intent.id);
                          await onFinalizePaidBill(res, bill);
                        } finally {
                          setUpiBusy(false);
                        }
                      }}
                      className="flex-1 min-w-[110px] py-xs px-sm rounded-xs bg-success text-on-primary text-label-sm font-label disabled:opacity-50"
                    >
                      Mark Credited
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await cancelUpiQrIntent(bill.intent.id).catch(() => {});
                        setPendingUpiBills((prev) => prev.filter((b) => b.intent.id !== bill.intent.id));
                      }}
                      className="p-xs rounded-xs border border-border text-on-surface-muted hover:text-danger hover:bg-danger-soft"
                      aria-label={`Cancel ${bill.intent.id}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <table className="hidden md:table w-full text-left border-collapse text-body-sm">
          <thead className="bg-surface-muted border-b border-border">
            <tr>
              <th className="px-md py-md text-label-md text-on-surface-muted">Intent ID</th>
              <th className="px-md py-md text-label-md text-on-surface-muted">Customer</th>
              <th className="px-md py-md text-label-md text-on-surface-muted">Items</th>
              <th className="px-md py-md text-label-md text-on-surface-muted text-right">Amount</th>
              <th className="px-md py-md text-label-md text-on-surface-muted">Provider / VPA</th>
              <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
              <th className="px-md py-md text-label-md text-on-surface-muted text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {pendingUpiBills.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                  No pending UPI QR slips right now. Generate a UPI QR bill in POS Billing to track it here.
                </td>
              </tr>
            ) : (
              pendingUpiBills.map((bill) => {
                const payableDisplay =
                  Number(bill.intent.payableAmount || bill.grandTotal) % 1 === 0
                    ? formatINR(bill.grandTotal)
                    : `₹${Number(bill.intent.payableAmount).toFixed(2)}`;
                return (
                  <tr key={bill.intent.id} className="hover:bg-surface-muted">
                    <td className="px-md py-md font-mono text-mono-sm font-bold text-primary">
                      {bill.intent.id}
                    </td>
                    <td className="px-md py-md font-medium text-on-surface">{bill.customerName}</td>
                    <td className="px-md py-md text-on-surface-muted">
                      {bill.items?.length || 0} item(s)
                    </td>
                    <td className="px-md py-md text-right font-bold text-primary">
                      {payableDisplay}
                    </td>
                    <td className="px-md py-md">
                      <span className="px-xs py-0.5 rounded-xs bg-surface-muted text-label-sm text-on-surface-muted font-mono">
                        {bill.intent.provider || shop.upiProvider || 'DIRECT_VPA'}
                      </span>
                      {bill.intent.upiVpa && (
                        <span className="block text-label-sm text-on-surface-muted font-mono mt-0.5">
                          {bill.intent.upiVpa}
                        </span>
                      )}
                    </td>
                    <td className="px-md py-md">
                      <span className="px-sm py-xs rounded-full bg-warning-soft text-on-warning-soft text-label-sm">
                        {bill.intent.status || 'PENDING'}
                      </span>
                    </td>
                    <td className="px-md py-md text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            const qr =
                              bill.qrDataUrl || (await generateQrDataUrl(bill.upiUri, 240));
                            setInspectUpiBill({ ...bill, qrDataUrl: qr });
                          }}
                          className="px-sm py-xs rounded-xs border border-border bg-surface text-label-sm font-label hover:bg-surface-muted inline-flex items-center gap-xs"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR / Confirm</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const qr =
                              bill.qrDataUrl || (await generateQrDataUrl(bill.upiUri, 240));
                            await printPrePaymentQrSlip({
                              shop,
                              intent: bill.intent,
                              qrDataUrl: qr,
                            });
                          }}
                          className="px-sm py-xs rounded-xs border border-border bg-surface text-label-sm font-label hover:bg-surface-muted inline-flex items-center gap-xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Reprint QR</span>
                        </button>
                        <button
                          type="button"
                          disabled={upiBusy}
                          onClick={async () => {
                            setUpiBusy(true);
                            try {
                              const res = await simulateUpiQrPaid(bill.intent.id);
                              await onFinalizePaidBill(res, bill);
                            } finally {
                              setUpiBusy(false);
                            }
                          }}
                          className="px-sm py-xs rounded-xs bg-success text-on-primary text-label-sm font-label hover:opacity-90 disabled:opacity-50"
                        >
                          Mark Credited
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await cancelUpiQrIntent(bill.intent.id).catch(() => {});
                            setPendingUpiBills((prev) =>
                              prev.filter((b) => b.intent.id !== bill.intent.id)
                            );
                          }}
                          className="p-xs rounded-xs text-on-surface-muted hover:text-danger hover:bg-danger-soft"
                          title="Cancel QR Slip"
                          aria-label={`Cancel ${bill.intent.id}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      {expiredUpiBills.length > 0 && (
        <section className="bg-surface border border-border rounded overflow-x-auto">
          <div className="px-lg py-md border-b border-border flex flex-wrap items-center justify-between gap-sm">
            <span className="inline-flex items-center gap-xs text-label-md font-label text-on-surface-muted">
              <Clock className="w-3.5 h-3.5 text-warning" />
              <span>
                Expired QR Slips ({expiredUpiBills.length}) — reopen to accept payment or dismiss
              </span>
            </span>
          </div>
          {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-border">
          {pendingUpiBills.length === 0 ? (
            <div className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
              No pending UPI QR slips right now. Generate a UPI QR bill in POS Billing to track it here.
            </div>
          ) : (
            pendingUpiBills.map((bill) => {
              const payableDisplay =
                Number(bill.intent.payableAmount || bill.grandTotal) % 1 === 0
                  ? formatINR(bill.grandTotal)
                  : `₹${Number(bill.intent.payableAmount).toFixed(2)}`;
              return (
                <div key={bill.intent.id} className="p-md flex flex-col gap-sm">
                  <div className="flex items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <span className="font-mono text-mono-sm font-bold text-primary">{bill.intent.id}</span>
                      <p className="font-medium text-on-surface truncate">{bill.customerName}</p>
                      <p className="text-label-sm text-on-surface-muted font-mono truncate">
                        {bill.items?.length || 0} item(s){bill.intent.upiVpa ? ` · ${bill.intent.upiVpa}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-primary tabular-nums">{payableDisplay}</p>
                      <span className="inline-block px-sm py-0.5 rounded-full bg-warning-soft text-on-warning-soft text-label-sm">
                        {bill.intent.status || 'PENDING'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        const qr = bill.qrDataUrl || (await generateQrDataUrl(bill.upiUri, 240));
                        setInspectUpiBill({ ...bill, qrDataUrl: qr });
                      }}
                      className="flex-1 min-w-[110px] py-xs px-sm rounded-xs border border-border bg-surface text-label-sm font-label inline-flex items-center justify-center gap-xs"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR / Confirm</span>
                    </button>
                    <button
                      type="button"
                      disabled={upiBusy}
                      onClick={async () => {
                        setUpiBusy(true);
                        try {
                          const res = await simulateUpiQrPaid(bill.intent.id);
                          await onFinalizePaidBill(res, bill);
                        } finally {
                          setUpiBusy(false);
                        }
                      }}
                      className="flex-1 min-w-[110px] py-xs px-sm rounded-xs bg-success text-on-primary text-label-sm font-label disabled:opacity-50"
                    >
                      Mark Credited
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await cancelUpiQrIntent(bill.intent.id).catch(() => {});
                        setPendingUpiBills((prev) => prev.filter((b) => b.intent.id !== bill.intent.id));
                      }}
                      className="p-xs rounded-xs border border-border text-on-surface-muted hover:text-danger hover:bg-danger-soft"
                      aria-label={`Cancel ${bill.intent.id}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <table className="hidden md:table w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Intent ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Customer</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Items</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Amount</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {expiredUpiBills.map((bill) => {
                const payableDisplay =
                  Number(bill.intent.payableAmount || bill.grandTotal) % 1 === 0
                    ? formatINR(bill.grandTotal)
                    : `₹${Number(bill.intent.payableAmount).toFixed(2)}`;
                return (
                  <tr key={bill.intent.id} className="hover:bg-surface-muted">
                    <td className="px-md py-md font-mono text-mono-sm font-bold text-on-surface">
                      {bill.intent.id}
                    </td>
                    <td className="px-md py-md font-medium text-on-surface">{bill.customerName}</td>
                    <td className="px-md py-md text-on-surface-muted">
                      {bill.items?.length || 0} item(s)
                    </td>
                    <td className="px-md py-md text-right font-bold text-on-surface">
                      {payableDisplay}
                    </td>
                    <td className="px-md py-md">
                      <span className="px-sm py-xs rounded-full bg-surface-muted text-on-surface-muted text-label-sm">
                        EXPIRED
                      </span>
                    </td>
                    <td className="px-md py-md text-right">
                      <div className="inline-flex items-center justify-end gap-xs">
                        {reopenUpiQrIntent && (
                          <button
                            type="button"
                            disabled={upiBusy}
                            onClick={async () => {
                              setUpiBusy(true);
                              try {
                                await reopenUpiQrIntent(bill.intent.id);
                                showToast(`Reopened UPI QR slip ${bill.intent.id}`);
                              } finally {
                                setUpiBusy(false);
                              }
                            }}
                            className="px-sm py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label hover:bg-primary-dark disabled:opacity-50 inline-flex items-center gap-xs"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Reopen QR</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await cancelUpiQrIntent(bill.intent.id).catch(() => {});
                            showToast(`Dismissed ${bill.intent.id}`);
                          }}
                          className="px-sm py-xs rounded-xs border border-border text-on-surface-muted hover:text-danger hover:bg-danger-soft text-label-sm"
                        >
                          Dismiss
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {recentPaidBills.length > 0 && (
        <section className="bg-surface border border-border rounded p-md flex flex-wrap items-center gap-sm">
          <span className="text-label-sm font-label text-success">
            Paid UPI Bills:
          </span>
          {recentPaidBills.map((paid) => (
            <div
              key={paid.intentId || paid.invoiceId}
              className="inline-flex items-center gap-xs px-sm py-xs rounded-sm border border-success/40 bg-success-soft text-on-success-soft text-label-sm"
            >
              <span className="font-mono font-bold">#{paid.invoiceId || paid.intentId}</span>
              <span>
                {paid.customerName} ({formatINR(paid.grandTotal)})
              </span>
              <button
                type="button"
                onClick={() => printThermalReceipt({ ...paid, shop: paid.shop?.name ? paid.shop : shop })}
                className="px-xs py-0.5 rounded-xs bg-surface border border-border text-on-surface hover:bg-surface-muted inline-flex items-center gap-xs"
              >
                <Printer className="w-3 h-3" />
                <span>Reprint Bill</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setRecentPaidBills((prev) =>
                    prev.filter((p) => (p.intentId || p.invoiceId) !== (paid.intentId || paid.invoiceId))
                  )
                }
                className="text-on-success-soft hover:opacity-70"
                title="Dismiss"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Inspect QR / Confirm Modal */}
      {inspectUpiBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/60 p-md sm:p-lg"
          onClick={(e) => e.target === e.currentTarget && setInspectUpiBill(null)}
        >
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-start justify-between gap-md">
              <div>
                <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {inspectUpiBill.intent.provider || shop.upiProvider || 'DIRECT_VPA'} · {inspectUpiBill.intent.id}
                  </span>
                </span>
                <h3 className="font-headline text-headline-md text-on-surface mt-xs">
                  Scan &amp; Pay{' '}
                  {Number(inspectUpiBill.intent.payableAmount || inspectUpiBill.intent.amount) % 1 === 0
                    ? formatINR(inspectUpiBill.intent.amount)
                    : `₹${Number(inspectUpiBill.intent.payableAmount).toFixed(2)}`}
                </h3>
                <p className="text-body-sm text-on-surface-muted">
                  Customer: {inspectUpiBill.customerName} · {inspectUpiBill.items.length} item(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectUpiBill(null)}
                className="p-xs rounded-xs text-on-surface-muted hover:text-on-surface hover:bg-surface-muted"
                aria-label="Close Preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-background border border-border rounded-sm p-lg flex flex-col items-center gap-sm">
              {inspectUpiBill.qrDataUrl && (
                <img
                  src={inspectUpiBill.qrDataUrl}
                  alt="UPI QR Code"
                  className="w-48 h-48 rounded-xs border border-border bg-white p-2"
                />
              )}
              <p className="font-mono text-mono-sm text-on-surface">
                UPI ID: <strong>{inspectUpiBill.intent.upiVpa}</strong>
              </p>
              {inspectUpiBill.usingFallbackVpa && (
                <p className="text-label-sm text-warning text-center">
                  Using shop mobile fallback VPA. Set your exact merchant UPI ID in Settings.
                </p>
              )}
              <div className="flex items-center gap-xs text-label-sm text-primary font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Auto-checking bank credit every 2s</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() =>
                  printPrePaymentQrSlip({
                    shop,
                    intent: inspectUpiBill.intent,
                    qrDataUrl: inspectUpiBill.qrDataUrl,
                  })
                }
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Reprint QR Slip</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await checkUpiQrStatus(inspectUpiBill.intent.id);
                  if (res?.status === 'PAID') {
                    await onFinalizePaidBill(res, inspectUpiBill);
                  } else {
                    showToast(`Payment status: ${res?.status || 'PENDING'}`);
                  }
                }}
                className="py-sm px-md rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label flex items-center justify-center gap-xs"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Check Now</span>
              </button>
            </div>

            <div className="pt-sm border-t border-border flex flex-col gap-xs">
              <span className="text-label-sm text-on-surface-muted">
                Manual / Test Credit Confirmation
              </span>
              <div className="flex flex-col sm:flex-row gap-xs">
                <input
                  type="text"
                  value={upiUtrInput}
                  onChange={(e) => setUpiUtrInput(e.target.value)}
                  placeholder="Optional UTR / Ref #"
                  className="flex-1 px-sm py-sm sm:py-xs rounded-xs border border-border bg-background text-body-sm font-mono"
                />
                <button
                  type="button"
                  disabled={upiBusy}
                  onClick={async () => {
                    setUpiBusy(true);
                    try {
                      const res = await simulateUpiQrPaid(
                        inspectUpiBill.intent.id,
                        upiUtrInput.trim() || undefined
                      );
                      await onFinalizePaidBill(res, inspectUpiBill);
                    } finally {
                      setUpiBusy(false);
                    }
                  }}
                  className="px-md py-sm sm:py-xs rounded-xs bg-success text-on-primary hover:opacity-90 disabled:opacity-50 text-label-md font-label whitespace-nowrap"
                >
                  Mark Credited &amp; Print Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
