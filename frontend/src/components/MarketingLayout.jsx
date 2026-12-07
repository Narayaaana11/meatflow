import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { CheckCircle2, Menu, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { marketingApi } from '../api/client';
import { useMeatFlow } from '../context/MeatFlowContext';

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/solutions', label: 'Solutions' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function DemoBookingModal({ open, onClose, defaultPlan = 'Growth ERP', source = 'Landing Page' }) {
  const [form, setForm] = useState({
    shopName: '',
    ownerName: '',
    mobile: '',
    city: '',
    planInterest: defaultPlan,
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await marketingApi.submitDemoRequest({
        ...form,
        district: form.city,
        source,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Could not submit demo request');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmitted(false);
    setError('');
    setForm({ shopName: '', ownerName: '', mobile: '', city: '', planInterest: defaultPlan, notes: '' });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg"
      onClick={(e) => e.target === e.currentTarget && resetAndClose()}
    >
      <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
        <div className="flex items-start justify-between gap-md">
          <div>
            <h3 id="demo-modal-title" className="font-headline text-headline-md text-on-surface">
              Book a live shop demo
            </h3>
            <p className="text-body-sm text-on-surface-muted mt-xs">
              Our Vijayawada team will walk you through POS &amp; Chicken API sync.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close demo modal"
            className="p-xs rounded-sm text-on-surface-muted hover:bg-surface-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-lg rounded-sm bg-success-soft text-on-success-soft flex flex-col gap-sm">
            <div className="flex items-center gap-sm font-label text-label-lg">
              <CheckCircle2 className="w-5 h-5" />
              <span>Demo request received!</span>
            </div>
            <p className="text-body-sm">
              We logged your request in our CRM pipeline. Our onboarding specialist will call{' '}
              <strong>{form.mobile}</strong> shortly.
            </p>
            <div className="flex items-center justify-end gap-sm pt-sm">
              <Link
                to="/crm-analytics"
                onClick={resetAndClose}
                className="px-md py-xs rounded-sm border border-primary text-primary text-label-md font-label hover:bg-surface"
              >
                View in CRM
              </Link>
              <button
                type="button"
                onClick={resetAndClose}
                className="px-lg py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-sm">
            {error && (
              <div className="p-sm rounded-sm bg-danger-soft text-on-danger-soft text-body-sm">{error}</div>
            )}
            <label className="flex flex-col gap-xs">
              <span className="text-label-md font-label text-on-surface">Shop name</span>
              <input
                type="text"
                required
                value={form.shopName}
                onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
                placeholder="e.g. Sri Venkateswara Poultry"
                className="px-md py-sm rounded-sm border border-border bg-background text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md font-label text-on-surface">Owner name</span>
                <input
                  type="text"
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                  placeholder="e.g. Ramesh Babu"
                  className="px-md py-sm rounded-sm border border-border bg-background text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md font-label text-on-surface">Mobile number</span>
                <input
                  type="tel"
                  required
                  value={form.mobile}
                  onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="98480 00000"
                  className="px-md py-sm rounded-sm border border-border bg-background text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md font-label text-on-surface">City / District</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Vijayawada, AP"
                  className="px-md py-sm rounded-sm border border-border bg-background text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md font-label text-on-surface">Plan interest</span>
                <select
                  value={form.planInterest}
                  onChange={(e) => setForm((f) => ({ ...f, planInterest: e.target.value }))}
                  className="px-md py-sm rounded-sm border border-border bg-background text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="Starter Shop">Starter Shop (₹999/mo)</option>
                  <option value="Growth ERP">Growth ERP (₹1,999/mo)</option>
                  <option value="Enterprise">Enterprise (₹3,999/mo)</option>
                </select>
              </label>
            </div>
            <div className="flex items-center justify-end gap-sm pt-sm border-t border-border mt-xs">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-lg py-sm rounded-sm border border-border text-on-surface-muted text-label-md font-label hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm Demo Request'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function MarketingLayout({ children }) {
  const { isAuthenticated } = useMeatFlow();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background font-body">
      <header className="sticky top-0 z-30 h-[64px] bg-surface border-b border-border px-md sm:px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-md">
          <Link to="/" className="flex items-center gap-sm shrink-0">
            <BrandLogo size={32} />
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm text-on-surface leading-none">MeatFlow</span>
              <span className="font-label text-label-sm text-on-surface-muted">Poultry &amp; Meat ERP</span>
            </div>
          </Link>

          <nav aria-label="Marketing navigation" className="hidden md:flex items-center gap-lg">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-label-lg font-label transition-colors duration-state-change ${
                    isActive ? 'text-primary font-semibold' : 'text-on-surface-muted hover:text-on-surface'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink
              to="/crm-analytics"
              className={({ isActive }) =>
                `text-label-lg font-label transition-colors duration-state-change ${
                  isActive ? 'text-primary-dark font-semibold' : 'text-primary hover:text-primary-dark'
                }`
              }
            >
              CRM &amp; Analytics
            </NavLink>
          </nav>

          <div className="flex items-center gap-sm shrink-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="hidden sm:inline-flex items-center px-md py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted transition-colors duration-state-change"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Sign in'}
            </Link>
            <Link
              to="/onboarding"
              className="inline-flex items-center px-sm sm:px-lg py-sm rounded-sm bg-primary text-on-primary text-label-sm sm:text-label-lg font-label hover:bg-primary-dark transition-colors duration-state-change whitespace-nowrap"
            >
              Start free setup
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {mobileNavOpen && (
        <>
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 z-40 bg-on-surface/40 md:hidden"
          />
          <aside
            aria-label="Mobile navigation"
            className="fixed top-0 right-0 z-50 h-full w-72 bg-surface border-l border-border p-lg flex flex-col justify-between md:hidden"
          >
            <div className="flex flex-col gap-lg">
              <div className="flex items-center justify-between pb-md border-b border-border">
                <span className="font-headline text-headline-sm text-on-surface">MeatFlow Menu</span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-sm text-on-surface-muted hover:bg-surface-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex flex-col gap-xs">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNavOpen(false)}
                    className="min-h-[44px] px-md flex items-center rounded-sm text-label-lg font-label text-on-surface hover:bg-surface-muted"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  to="/crm-analytics"
                  onClick={() => setMobileNavOpen(false)}
                  className="min-h-[44px] px-md flex items-center rounded-sm text-label-lg font-label text-primary hover:bg-primary-soft"
                >
                  CRM &amp; Analytics
                </Link>
              </nav>
            </div>
            <div className="flex flex-col gap-sm pt-md border-t border-border">
              <Link
                to={isAuthenticated ? '/dashboard' : '/login'}
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] px-md flex items-center justify-center rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
              >
                {isAuthenticated ? 'Open Dashboard' : 'Sign in'}
              </Link>
              <Link
                to="/onboarding"
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] px-md flex items-center justify-center rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
              >
                Start free setup
              </Link>
            </div>
          </aside>
        </>
      )}

      <main className="flex-1">{children}</main>

      <footer className="bg-surface border-t border-border py-xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-md text-body-sm text-on-surface-muted">
          <p>© 2026 MeatFlow Technologies · Built in Vijayawada, Andhra Pradesh</p>
          <div className="flex flex-wrap items-center gap-lg">
            <Link to="/login" className="hover:text-on-surface">
              Sign in
            </Link>
            <Link to="/onboarding" className="hover:text-on-surface">
              Onboarding
            </Link>
            <Link to="/dashboard" className="hover:text-on-surface">
              Shop Demo
            </Link>
            <Link to="/crm-analytics" className="hover:text-on-surface">
              CRM &amp; Analytics
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
