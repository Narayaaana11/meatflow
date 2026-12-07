import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { MeatFlowProvider, useMeatFlow } from './context/MeatFlowContext';

const AboutPage = lazy(() => import('./pages/AboutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const CrmAnalyticsPage = lazy(() => import('./pages/CrmAnalyticsPage'));
const CustomerOrdersPage = lazy(() => import('./pages/CustomerOrdersPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const CutInventoryPage = lazy(() => import('./pages/CutInventoryPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FeaturesPage = lazy(() => import('./pages/FeaturesPage'));
const LivestockPage = lazy(() => import('./pages/LivestockPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const MarketPricesPage = lazy(() => import('./pages/MarketPricesPage'));
const MobileQuickPOSPage = lazy(() => import('./pages/MobileQuickPOSPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const PendingQrPaymentsPage = lazy(() => import('./pages/PendingQrPaymentsPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const ProcessingPage = lazy(() => import('./pages/ProcessingPage'));
const PurchaseOrdersPage = lazy(() => import('./pages/PurchaseOrdersPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const SmartPOSPage = lazy(() => import('./pages/SmartPOSPage'));
const SolutionsPage = lazy(() => import('./pages/SolutionsPage'));
const StaffPermissionsPage = lazy(() => import('./pages/StaffPermissionsPage'));
const StockLedgerPage = lazy(() => import('./pages/StockLedgerPage'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'));

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-on-surface-muted text-body-md">
      <div className="flex items-center gap-sm">
        <span className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Loading MeatFlow...</span>
      </div>
    </div>
  );
}

function RequireAuth({ children, permission, adminOnly = false }) {
  const { isAuthenticated, isBootstrapping, hasPermission, isAdmin, currentUser } = useMeatFlow();
  if (isBootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-on-surface-muted text-body-md">
        Loading MeatFlow workspace...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  const denied = (adminOnly && !isAdmin) || (permission && !hasPermission(permission));
  if (denied) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-xl">
        <div className="max-w-md w-full bg-surface border border-border rounded p-xl flex flex-col gap-md text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Access Restricted</h1>
          <p className="text-body-sm text-on-surface-muted">
            Your current role (<strong>{currentUser?.role}</strong>) does not have permission to open this workspace.
          </p>
          <Link
            to={hasPermission('pos') ? '/pos' : hasPermission('process') ? '/processing' : '/dashboard'}
            className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark self-center"
          >
            Go to Permitted Workspace
          </Link>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <MeatFlowProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/solutions" element={<SolutionsPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/crm-analytics" element={<CrmAnalyticsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/pos" element={<RequireAuth permission="pos"><SmartPOSPage /></RequireAuth>} />
          <Route path="/pending-qr-payments" element={<RequireAuth permission="pos"><PendingQrPaymentsPage /></RequireAuth>} />
          <Route path="/orders" element={<RequireAuth><OrdersPage /></RequireAuth>} />
          <Route path="/customer-orders" element={<RequireAuth><CustomerOrdersPage /></RequireAuth>} />
          <Route path="/purchase-orders" element={<RequireAuth><PurchaseOrdersPage /></RequireAuth>} />
          <Route path="/livestock" element={<RequireAuth><LivestockPage /></RequireAuth>} />
          <Route path="/processing" element={<RequireAuth permission="process"><ProcessingPage /></RequireAuth>} />
          <Route path="/cut-inventory" element={<RequireAuth><CutInventoryPage /></RequireAuth>} />
          <Route path="/stock-ledger" element={<RequireAuth><StockLedgerPage /></RequireAuth>} />
          <Route path="/market-prices" element={<RequireAuth permission="prices"><MarketPricesPage /></RequireAuth>} />
          <Route path="/customers" element={<RequireAuth><CustomersPage /></RequireAuth>} />
          <Route path="/suppliers" element={<RequireAuth><SuppliersPage /></RequireAuth>} />
          <Route path="/transactions" element={<RequireAuth><TransactionsPage /></RequireAuth>} />
          <Route path="/reports" element={<RequireAuth permission="reports"><ReportsPage /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="/staff" element={<RequireAuth adminOnly><StaffPermissionsPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth adminOnly><SettingsPage /></RequireAuth>} />
          <Route path="/mobile-pos" element={<RequireAuth permission="pos"><MobileQuickPOSPage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </MeatFlowProvider>
  );
}
