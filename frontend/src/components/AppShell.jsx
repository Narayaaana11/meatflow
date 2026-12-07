import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Calculator,
  Calendar,
  ChevronDown,
  ClipboardList,
  FilePlus,
  FileText,
  HelpCircle,
  IndianRupee,
  Info,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  PlusCircle,
  QrCode,
  Receipt,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';
import BrandLogo from './BrandLogo';

export { BrandLogo };

export default function AppShell({ title, headerRight, children }) {
  const {
    shop,
    currentUser,
    customerOrders,
    transactions,
    cutInventory,
    customers,
    pendingUpiBills = [],
    unreadAlertsCount,
    toast,
    showToast,
    logout,
    hasPermission,
    isAdmin,
    switchBranch,
  } = useMeatFlow();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef(null);
  const quickCreateRef = useRef(null);
  const userMenuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setQuickCreateOpen(false);
        setUserMenuOpen(false);
        setSearchQuery('');
      }
    };
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchQuery('');
      }
      if (quickCreateRef.current && !quickCreateRef.current.contains(e.target)) {
        setQuickCreateOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const navGroups = [
    {
      label: 'MAIN',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        ...(hasPermission('pos') ? [{ to: '/pos', label: 'POS Billing', icon: Calculator }] : []),
        ...(hasPermission('pos')
          ? [
              {
                to: '/pending-qr-payments',
                label: 'Pending QR Payments',
                icon: QrCode,
                badge: pendingUpiBills.length || null,
              },
            ]
          : []),
        { to: '/customer-orders', label: 'Customer Orders', icon: ShoppingBag, badge: customerOrders.length },
        { to: '/purchase-orders', label: 'Purchase Orders', icon: FileText },
      ],
    },
    {
      label: 'INVENTORY',
      items: [
        { to: '/livestock', label: 'Live Livestock', icon: Warehouse },
        ...(hasPermission('process') ? [{ to: '/processing', label: 'Processing', icon: Scissors }] : []),
        { to: '/cut-inventory', label: 'Cut Inventory', icon: Package },
        { to: '/stock-ledger', label: 'Stock Ledger', icon: ClipboardList },
      ],
    },
    {
      label: 'BUSINESS',
      items: [
        ...(hasPermission('prices') ? [{ to: '/market-prices', label: 'Market Prices', icon: IndianRupee }] : []),
        { to: '/customers', label: 'Customers', icon: Users },
        { to: '/suppliers', label: 'Suppliers', icon: Truck },
        { to: '/transactions', label: 'Transactions', icon: Receipt },
        ...(hasPermission('reports') ? [{ to: '/reports', label: 'Reports', icon: BarChart3 }] : []),
      ],
    },
    {
      label: 'ADMINISTRATION',
      items: [
        { to: '/notifications', label: 'Alerts Center', icon: Bell, badge: unreadAlertsCount || null },
        ...(isAdmin ? [{ to: '/staff', label: 'Staff & Permissions', icon: ShieldCheck }] : []),
        ...(isAdmin ? [{ to: '/settings', label: 'Settings', icon: Settings }] : []),
      ],
    },
  ];

  const q = searchQuery.trim().toLowerCase();
  const quickSearchTargets = q
    ? [
        ...transactions
          .filter((t) => t.invoiceId.toLowerCase().includes(q) || t.customer.toLowerCase().includes(q))
          .slice(0, 3)
          .map((t) => ({ label: `${t.invoiceId} · ${t.customer}`, to: '/transactions' })),
        ...cutInventory
          .filter((c) => c.product.toLowerCase().includes(q))
          .slice(0, 3)
          .map((c) => ({ label: `${c.product} (${c.available.toFixed(2)} kg)`, to: '/cut-inventory' })),
        ...customers
          .filter((c) => c.name.toLowerCase().includes(q))
          .slice(0, 2)
          .map((c) => ({ label: `Customer: ${c.name}`, to: '/customers' })),
        ...[
          ...(hasPermission('pos')
            ? [
                { label: 'Smart POS Billing', to: '/pos' },
                { label: 'Pending QR Payments', to: '/pending-qr-payments' },
                { label: 'Mobile Quick POS (390px)', to: '/mobile-pos' },
              ]
            : []),
          { label: 'Live Livestock (CHK / GOT / SHP)', to: '/livestock' },
          ...(hasPermission('prices') ? [{ label: 'Market Prices & API Rates', to: '/market-prices' }] : []),
        ].filter((x) => x.label.toLowerCase().includes(q)),
      ].slice(0, 6)
    : [];

  const activeUser = currentUser || { name: shop.owner, role: 'Owner' };
  const initials = activeUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="h-[100dvh] overflow-hidden flex bg-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-on-background/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (250px independent scrollable column on desktop) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[250px] shrink-0 h-full overflow-y-auto bg-surface border-r border-border flex flex-col justify-between transform transition-transform duration-surface-enter ease-surface-enter ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-[60px] px-lg border-b border-border flex items-center justify-between">
            <Link
              to="/dashboard"
              className="flex items-center gap-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
            >
              <BrandLogo className="w-8 h-8 shrink-0" showWordmark subtitle="by IndentDev" />
            </Link>
          </div>

          <nav aria-label="Primary navigation" className="p-md flex flex-col gap-lg">
            {navGroups.map((group) => (
              <div key={group.label}>
                <span className="px-sm font-label text-label-sm text-on-surface-muted uppercase">
                  {group.label}
                </span>
                <ul className="mt-xs flex flex-col gap-xs">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          onClick={() => setSidebarOpen(false)}
                          className={({ isActive }) =>
                            isActive
                              ? 'flex items-center justify-between px-md py-sm rounded-sm bg-primary-soft text-on-primary-soft'
                              : 'flex items-center justify-between px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface transition-colors duration-state-change'
                          }
                        >
                          <span className="flex items-center gap-sm">
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="font-label text-label-lg">{item.label}</span>
                          </span>
                          {item.badge ? (
                            <span className="font-label text-label-sm px-xs rounded-full bg-surface-muted text-on-surface-muted tabular-nums">
                              {item.badge}
                            </span>
                          ) : null}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-md border-t border-border flex flex-col gap-sm">
          {(shop.branches || []).length > 0 && (
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-sm text-on-surface-muted uppercase">Active Branch</span>
              {isAdmin ? (
                <select
                  aria-label="Active Branch"
                  value={shop.branch || ''}
                  onChange={(e) => switchBranch(e.target.value)}
                  className="w-full px-sm py-xs rounded-sm border border-border bg-background text-label-md font-label text-on-surface"
                >
                  {(shop.branches || [shop.branch]).filter(Boolean).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="w-full px-sm py-xs rounded-sm border border-border bg-surface-muted text-label-md font-label text-on-surface">
                  {shop.branch || 'Main Counter'}
                </div>
              )}
            </label>
          )}
          {hasPermission('pos') && (
            <Link
              to="/mobile-pos"
              className="flex items-center justify-between px-sm py-xs rounded-sm border border-border text-label-md font-label text-on-surface-muted hover:bg-surface-muted hover:text-on-surface transition-colors"
            >
              <span className="flex items-center gap-xs">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile Quick POS</span>
              </span>
              <span className="text-label-sm">390px</span>
            </Link>
          )}
          <div className="px-sm py-sm rounded-sm bg-surface-muted flex items-center justify-between gap-sm">
            <div className="flex flex-col">
              <span className="font-label text-label-md text-on-surface">
                {shop.city || 'Shop'}, {shop.state ? shop.state.slice(0, 2).toUpperCase() : 'IN'}
              </span>
              <span className="font-label text-label-sm text-on-surface-muted">
                {shop.language || 'English (India)'}
              </span>
            </div>
            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-success-soft text-on-success-soft">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              <span className="font-label text-label-sm">{shop.isDemo ? 'Demo' : 'Live'}</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Top Navigation Bar (60px locked at top) */}
        <header className="shrink-0 z-20 h-[60px] bg-surface border-b border-border px-md sm:px-lg lg:px-xl flex items-center justify-between gap-sm sm:gap-md">
          <div className="flex items-center gap-sm sm:gap-md min-w-0">
            <button
              type="button"
              className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-sm border border-border text-on-surface hover:bg-surface-muted shrink-0"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-sm min-w-0">
              <span className="font-headline text-label-lg sm:text-headline-sm text-on-surface truncate">
                {title || shop.name}
                {title && shop.name ? <span className="hidden sm:inline font-normal text-on-surface-muted"> · {shop.name}</span> : null}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-sm lg:gap-md shrink-0">
            {headerRight ? (
              headerRight
            ) : (
              <>
                <div ref={searchRef} className="hidden md:flex relative items-center w-44 xl:w-60">
                  <span
                    aria-hidden="true"
                    className="absolute left-md text-on-surface-muted pointer-events-none"
                  >
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search invoices, cuts..."
                    aria-label="Global search"
                    className="w-full pl-2xl pr-md py-xs rounded-sm border border-border bg-background text-body-sm text-on-surface placeholder:text-on-surface-muted focus:bg-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  {quickSearchTargets.length > 0 && (
                    <div className="absolute left-0 top-full mt-xs w-64 bg-surface border border-border rounded shadow-lg py-xs z-30">
                      {quickSearchTargets.map((item, idx) => (
                        <button
                          key={`${item.to}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            navigate(item.to);
                          }}
                          className="w-full text-left px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Create Dropdown */}
                <div ref={quickCreateRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateOpen((v) => !v);
                      setUserMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary hover:bg-primary-dark transition-colors duration-state-change shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="font-label text-label-md hidden sm:inline">Quick create</span>
                    <ChevronDown className="w-3.5 h-3.5 hidden sm:inline shrink-0" aria-hidden="true" />
                  </button>
                  {quickCreateOpen && (
                    <div className="absolute right-0 mt-xs w-56 bg-surface border border-border rounded shadow-lg py-xs z-30">
                      {hasPermission('pos') && (
                        <Link
                          to="/pos"
                          onClick={() => setQuickCreateOpen(false)}
                          className="flex items-center gap-sm px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                        >
                          <Calculator className="w-4 h-4 text-primary" />
                          <span>New POS bill</span>
                        </Link>
                      )}
                      <Link
                        to="/livestock"
                        onClick={() => setQuickCreateOpen(false)}
                        className="flex items-center gap-sm px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                      >
                        <PlusCircle className="w-4 h-4 text-primary" />
                        <span>Record livestock purchase</span>
                      </Link>
                      {hasPermission('process') && (
                        <Link
                          to="/processing"
                          onClick={() => setQuickCreateOpen(false)}
                          className="flex items-center gap-sm px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                        >
                          <Scissors className="w-4 h-4 text-primary" />
                          <span>Start processing batch</span>
                        </Link>
                      )}
                      <Link
                        to="/purchase-orders"
                        onClick={() => setQuickCreateOpen(false)}
                        className="flex items-center gap-sm px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                      >
                        <FilePlus className="w-4 h-4 text-primary" />
                        <span>New purchase order</span>
                      </Link>
                    </div>
                  )}
                </div>

                <div className="hidden 2xl:flex items-center gap-xs px-sm py-xs rounded-sm bg-surface-muted text-on-surface-muted shrink-0">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="font-label text-label-md tabular-nums">{formatTodayIST()}</span>
                </div>

                <Link
                  to="/notifications"
                  aria-label={`View ${unreadAlertsCount} stock alerts and notifications`}
                  className="relative shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-sm bg-surface text-on-surface-muted border border-border hover:bg-surface-muted hover:text-on-surface transition-colors duration-state-change"
                >
                  <Bell className="w-4 h-4" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-4 h-4 px-xs rounded-full bg-danger text-on-primary text-label-sm tabular-nums">
                      {unreadAlertsCount}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => showToast('Tip: Use Quick Create or Ctrl+K in POS for fast billing')}
                  aria-label="Help"
                  className="hidden sm:inline-flex shrink-0 items-center justify-center w-9 h-9 rounded-sm bg-surface text-on-surface-muted border border-border hover:bg-surface-muted hover:text-on-surface transition-colors duration-state-change"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </>
            )}

            {/* User Profile */}
            <div ref={userMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setQuickCreateOpen(false);
                }}
                className="flex items-center gap-sm pl-xs pr-sm py-xs rounded-sm border border-border hover:bg-surface-muted transition-colors duration-state-change"
              >
                <div className="w-7 h-7 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                  <span className="font-label text-label-md">{initials}</span>
                </div>
                <div className="hidden xl:flex flex-col text-left shrink-0">
                  <span className="font-label text-label-md text-on-surface leading-tight">
                    {activeUser.name}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted leading-tight">
                    {activeUser.role}
                  </span>
                </div>
                <ChevronDown
                  className="w-3.5 h-3.5 text-on-surface-muted hidden md:inline shrink-0"
                  aria-hidden="true"
                />
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 mt-xs w-52 bg-surface border border-border rounded shadow-lg py-xs z-30">
                  <div className="px-md py-sm border-b border-border">
                    <p className="text-label-md text-on-surface">{activeUser.name}</p>
                    <p className="text-label-sm text-on-surface-muted truncate">{activeUser.role} · {shop.name}</p>
                  </div>
                  {isAdmin && (
                    <>
                      <Link
                        to="/settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                      >
                        Shop settings
                      </Link>
                      <Link
                        to="/staff"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                      >
                        Manage staff
                      </Link>
                    </>
                  )}
                  <Link
                    to="/onboarding"
                    onClick={() => setUserMenuOpen(false)}
                    className="block px-md py-sm text-body-sm text-on-surface hover:bg-surface-muted"
                  >
                    Shop onboarding wizard
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await logout();
                      navigate('/login');
                    }}
                    className="w-full text-left block px-md py-sm text-body-sm text-danger hover:bg-danger-soft"
                  >
                    Sign out / Switch user
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
          {children}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-lg right-lg left-lg sm:left-auto sm:max-w-md z-50 flex items-center gap-sm bg-on-surface text-surface px-lg py-md rounded-sm shadow-lg">
          <Info className="w-4 h-4 text-primary-soft shrink-0" aria-hidden="true" />
          <span className="text-body-sm">{toast}</span>
        </div>
      )}
    </div>
  );
}
