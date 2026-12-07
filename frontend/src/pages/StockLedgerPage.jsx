import { useState } from 'react';
import AppShell from '../components/AppShell';
import Pagination, { usePagination } from '../components/Pagination';
import { formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function StockLedgerPage() {
  const { ledger } = useMeatFlow();
  const [filter, setFilter] = useState('All Movements');

  const filtered = ledger.filter((row) => filter === 'All Movements' || row.category === filter);
  const pager = usePagination(filtered, 15);

  const typeBadge = (type) => {
    if (type.includes('Processing') || type.includes('Purchase')) return 'bg-success-soft text-on-success-soft';
    if (type === 'Live Sale') return 'bg-info-soft text-on-info-soft';
    if (type === 'Mortality') return 'bg-danger-soft text-on-danger-soft';
    if (type === 'Adjustment') return 'bg-warning-soft text-on-warning-soft';
    return 'bg-surface-muted text-on-surface';
  };

  return (
    <AppShell
      title="Stock Ledger"
      headerRight={<span className="text-label-md text-on-surface-muted tabular-nums">{formatTodayIST()}</span>}
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Traceable Stock Movement Ledger
            </h1>
            <p className="text-body-sm text-on-surface-muted">
              Complete audit trail of every purchase receipt, processing batch, POS sale, wastage, and manual adjustment
            </p>
          </div>
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border self-start shrink-0">
            {['All Movements', 'Processing (+)', 'Sales (-)', 'Adjustments'].map((tab) => (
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
        </div>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Date &amp; Time</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Reference</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Product / Livestock</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Movement Type</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Change</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Balance After</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">User</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Reason / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {pager.paginatedItems.map((row) => (
                <tr key={row.id} className="hover:bg-surface-muted">
                  <td className="px-md py-md">{row.datetime}</td>
                  <td
                    className={`px-md py-md font-mono text-mono-sm ${
                      row.type === 'Mortality' ? 'text-danger' : 'text-primary'
                    }`}
                  >
                    {row.ref}
                  </td>
                  <td className="px-md py-md font-medium">{row.product}</td>
                  <td className="px-md py-md">
                    <span className={`px-sm py-xs rounded-full text-label-sm ${typeBadge(row.type)}`}>
                      {row.type}
                    </span>
                  </td>
                  <td
                    className={`px-md py-md text-right font-medium ${
                      row.change.startsWith('+')
                        ? 'text-on-success-soft'
                        : row.type === 'Adjustment'
                        ? 'text-on-warning-soft'
                        : 'text-danger'
                    }`}
                  >
                    {row.change}
                  </td>
                  <td className="px-md py-md text-right">{row.balance}</td>
                  <td className="px-md py-md">{row.user}</td>
                  <td className="px-md py-md text-on-surface-muted">{row.notes}</td>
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
    </AppShell>
  );
}
