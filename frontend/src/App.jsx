import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { MeatFlowProvider, useMeatFlow } from './context/MeatFlowContext';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import CrmAnalyticsPage from './pages/CrmAnalyticsPage';
import CustomerOrdersPage from './pages/CustomerOrdersPage';
import CustomersPage from './pages/CustomersPage';
import CutInventoryPage from './pages/CutInventoryPage';
import DashboardPage from './pages/DashboardPage';
import FeaturesPage from './pages/FeaturesPage';
import LandingPage from './pages/LandingPage';
import LivestockPage from './pages/LivestockPage';
import LoginPage from './pages/LoginPage';
import MarketPricesPage from './pages/MarketPricesPage';
import MobileQuickPOSPage from './pages/MobileQuickPOSPage';
import NotificationsPage from './pages/NotificationsPage';
import OnboardingPage from './pages/OnboardingPage';
import PendingQrPaymentsPage from './pages/PendingQrPaymentsPage';
import PricingPage from './pages/PricingPage';
import ProcessingPage from './pages/ProcessingPage';
import PurchaseOrdersPage from './pages/PurchaseOrdersPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import SmartPOSPage from './pages/SmartPOSPage';
import SolutionsPage from './pages/SolutionsPage';
import StaffPermissionsPage from './pages/StaffPermissionsPage';
import StockLedgerPage from './pages/StockLedgerPage';
import SuppliersPage from './pages/SuppliersPage';
import TransactionsPage from './pages/TransactionsPage';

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
        <Routes>
          <Route path="/" element={<LandingPage />} />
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
      </BrowserRouter>
    </MeatFlowProvider>
  );
}
