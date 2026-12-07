import { useState } from 'react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { useMeatFlow } from '../context/MeatFlowContext';

const ROLES = ['Owner', 'Admin', 'Cashier', 'Inventory Mgr', 'Processor'];

export default function StaffPermissionsPage() {
  const { permissions, togglePermission, activityLogs, staffMembers, inviteStaffMember, updateStaffMember } =
    useMeatFlow();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteMobile, setInviteMobile] = useState('');
  const [invitePassword, setInvitePassword] = useState('meatflow2026');
  const [inviteRole, setInviteRole] = useState('Cashier');
  const logPager = usePagination(activityLogs, 10);

  return (
    <AppShell
      title="Staff & Permissions"
      headerRight={
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          + Invite Staff Member
        </button>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <h1 className="font-headline text-headline-lg text-on-surface">
          Role-Based Access &amp; Audit Logs
        </h1>

        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Permission</th>
                {ROLES.map((role) => (
                  <th key={role} className="px-md py-md text-label-md text-on-surface-muted text-center">
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {permissions.map((row) => (
                <tr key={row.key}>
                  <td className="px-md py-sm font-medium">{row.label}</td>
                  {ROLES.map((role) => (
                    <td key={role} className="px-md py-sm text-center">
                      <input
                        type="checkbox"
                        checked={row[role]}
                        disabled={role === 'Owner'}
                        onChange={() => togglePermission(row.key, role)}
                        className="rounded-xs text-primary"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
          <h2 className="font-headline text-headline-md text-on-surface">Active Staff Accounts ({staffMembers.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
            {staffMembers.map((member) => (
              <div key={member.id} className="p-md rounded-sm border border-border bg-background flex flex-col gap-sm">
                <div className="flex items-center justify-between gap-sm">
                  <strong className="text-body-md text-on-surface">{member.name}</strong>
                  <span
                    className={`px-sm py-xs rounded-full text-label-sm ${
                      member.isActive
                        ? 'bg-primary-soft text-on-primary-soft'
                        : 'bg-danger-soft text-on-danger-soft'
                    }`}
                  >
                    {member.isActive ? member.role : 'Disabled'}
                  </span>
                </div>
                <span className="text-body-sm text-on-surface-muted tabular-nums">{member.mobile}</span>
                {member.role !== 'Owner' && (
                  <div className="flex items-center justify-between gap-xs pt-xs border-t border-border">
                    <CustomSelect
                      ariaLabel={`Role for ${member.name}`}
                      size="sm"
                      className="min-w-[130px]"
                      value={member.role}
                      onChange={(val) => updateStaffMember(member.id, { role: val })}
                      options={ROLES.filter((r) => r !== 'Owner')}
                    />
                    <button
                      type="button"
                      onClick={() => updateStaffMember(member.id, { isActive: !member.isActive })}
                      className="px-xs py-xs rounded-xs border border-border text-label-sm hover:bg-surface-muted"
                    >
                      {member.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
          <h2 className="font-headline text-headline-md text-on-surface">Recent User Activity Logs</h2>
          <ul className="divide-y divide-border text-body-sm">
            {logPager.paginatedItems.map((log) => (
              <li key={log.id} className="py-sm flex justify-between gap-md">
                <span>
                  <strong>{log.actor}</strong> {log.action}
                </span>
                <span className="text-on-surface-muted tabular-nums shrink-0">{log.time}</span>
              </li>
            ))}
          </ul>
          <Pagination
            page={logPager.page}
            totalPages={logPager.totalPages}
            totalItems={logPager.totalItems}
            pageSize={logPager.pageSize}
            onPageChange={logPager.setPage}
            onPageSizeChange={logPager.setPageSize}
          />
        </section>
      </main>

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Invite Staff Member</h2>
            <input
              type="text"
              placeholder="Staff member full name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <input
              type="text"
              placeholder="Mobile number (e.g. 98480 99887)"
              value={inviteMobile}
              onChange={(e) => setInviteMobile(e.target.value)}
              className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
            />
            <input
              type="password"
              placeholder="Initial password (min 4 chars)"
              value={invitePassword}
              onChange={(e) => setInvitePassword(e.target.value)}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <CustomSelect
              value={inviteRole}
              onChange={(val) => setInviteRole(val)}
              options={ROLES.filter((r) => r !== 'Owner')}
            />
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!inviteName.trim() || !inviteMobile.trim()) return;
                  await inviteStaffMember({
                    name: inviteName.trim(),
                    mobile: inviteMobile.trim(),
                    role: inviteRole,
                    password: invitePassword || 'meatflow2026',
                  });
                  setInviteName('');
                  setInviteMobile('');
                  setInvitePassword('meatflow2026');
                  setInviteOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
              >
                Send Invite
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
