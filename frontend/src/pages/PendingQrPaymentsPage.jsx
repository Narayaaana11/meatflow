import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import AppShell from '../components/AppShell';
import PendingUpiQueue from '../components/PendingUpiQueue';
import { formatINR, useMeatFlow } from '../context/MeatFlowContext';

export default function PendingQrPaymentsPage() {
  const {
    shop,
    upiEconomics = {
      upiOrdersCount: 0,
      totalUpiCollected: 0,
      totalMdrFee: 0,
      totalGatewaySavings: 0,
    },
    pendingUpiBills,
    setPendingUpiBills,
    expiredUpiBills,
    recentPaidBills,
    setRecentPaidBills,
    refreshPendingUpiBills,
    reopenUpiQrIntent,
    finalizePaidUpiBill,
    checkUpiQrStatus,
    simulateUpiQrPaid,
    cancelUpiQrIntent,
    showToast,
  } = useMeatFlow();

  const [upiBusy, setUpiBusy] = useState(false);

  useEffect(() => {
    refreshPendingUpiBills();
  }, [refreshPendingUpiBills]);

  const pendingAmount = pendingUpiBills.reduce(
    (acc, b) => acc + Number(b.intent?.payableAmount || b.grandTotal || 0),
    0
  );

  return (
    <AppShell
      title="Pending QR Payments"
      headerRight={
        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={async () => {
              await refreshPendingUpiBills();
              showToast('Refreshed pending UPI QR payments');
            }}
            className="inline-flex items-center gap-xs px-md py-xs rounded-sm border border-border bg-surface text-on-surface text-label-md font-label hover:bg-surface-muted"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            to="/pos"
            className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
          >
            <Plus className="w-4 h-4" />
            <span>New POS Bill</span>
          </Link>
        </div>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Pending QR Payments</h1>
          <p className="text-body-sm text-on-surface-muted">
            Auto-checks pending UPI QR slips while you bill, inspect QR, reprint slips, or confirm bank credit
          </p>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Pending QR slips</span>
            <p className="font-display text-display-sm text-on-warning-soft tabular-nums mt-xs">
              {pendingUpiBills.length}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Pending amount</span>
            <p className="font-display text-display-sm text-primary tabular-nums mt-xs">
              {formatINR(pendingAmount)}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Paid UPI orders</span>
            <p className="font-display text-display-sm text-success tabular-nums mt-xs">
              {upiEconomics.upiOrdersCount || 0}
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">UPI collected</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {formatINR(upiEconomics.totalUpiCollected || 0)}
            </p>
          </div>
        </section>

        <PendingUpiQueue
          shop={shop}
          pendingUpiBills={pendingUpiBills}
          setPendingUpiBills={setPendingUpiBills}
          expiredUpiBills={expiredUpiBills}
          recentPaidBills={recentPaidBills}
          setRecentPaidBills={setRecentPaidBills}
          upiBusy={upiBusy}
          setUpiBusy={setUpiBusy}
          onFinalizePaidBill={finalizePaidUpiBill}
          checkUpiQrStatus={checkUpiQrStatus}
          simulateUpiQrPaid={simulateUpiQrPaid}
          reopenUpiQrIntent={reopenUpiQrIntent}
          cancelUpiQrIntent={cancelUpiQrIntent}
          showToast={showToast}
        />
      </main>
    </AppShell>
  );
}
