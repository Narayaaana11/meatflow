import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  LayoutDashboard,
  Scissors,
  ShieldCheck,
  Smartphone,
  Warehouse,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useMeatFlow } from '../context/MeatFlowContext';

const ROLE_PRESETS = [
  {
    id: 'owner',
    label: 'Owner',
    user: '98480 22334',
    person: 'Ramesh Babu',
    dest: '/dashboard',
    destLabel: 'Main Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'cashier',
    label: 'Cashier',
    user: '98480 55110',
    person: 'Suresh (Counter #1)',
    dest: '/pos',
    destLabel: 'Smart POS Billing',
    icon: Calculator,
  },
  {
    id: 'processor',
    label: 'Processor',
    user: '98480 77442',
    person: 'Kiran (Processing)',
    dest: '/processing',
    destLabel: 'Processing Floor',
    icon: Scissors,
  },
];

export default function LoginPage() {
  const { shop, catalog, livestock, cutInventory, hasShops, previewLoaded, loginWithPassword, sendOtp, verifyOtp, showToast } =
    useMeatFlow();
  const navigate = useNavigate();

  const isDemoShop = Boolean(hasShops && shop?.isDemo);
  const [role, setRole] = useState(ROLE_PRESETS[0]);
  const [authMode, setAuthMode] = useState('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableLive = livestock.filter((a) => a.status === 'Available');
  const totalLiveKg = availableLive.reduce((acc, a) => acc + a.weight, 0);
  const totalCutKg = cutInventory.reduce((acc, c) => acc + c.available, 0);

  const meatShowcase = [
    {
      name: 'Chicken',
      rate: catalog.chicken?.[0]?.retail ? `₹${catalog.chicken[0].retail}/kg` : 'Ready',
      sub: `${catalog.chicken?.length || 0} cuts`,
      image: '/images/chicken-curry-cut.jpg',
    },
    {
      name: 'Mutton',
      rate: catalog.mutton?.[0]?.retail ? `₹${catalog.mutton[0].retail}/kg` : 'Ready',
      sub: `${catalog.mutton?.length || 0} cuts`,
      image: '/images/mutton-curry-cut.jpg',
    },
    {
      name: 'Seafood',
      rate: catalog.seafood?.[0]?.retail ? `₹${catalog.seafood[0].retail}/kg` : 'Ready',
      sub: `${catalog.seafood?.length || 0} cuts`,
      image: '/images/fish-seafood.jpg',
    },
    {
      name: 'Pork',
      rate: catalog.pork?.[0]?.retail ? `₹${catalog.pork[0].retail}/kg` : 'Ready',
      sub: `${catalog.pork?.length || 0} cuts`,
      image: '/images/pork-cuts.jpg',
    },
    {
      name: 'Beef',
      rate: catalog.beef?.[0]?.retail ? `₹${catalog.beef[0].retail}/kg` : 'Ready',
      sub: `${catalog.beef?.length || 0} cuts`,
      image: '/images/beef-cuts.jpg',
    },
    {
      name: 'Livestock',
      rate: `${availableLive.length} units`,
      sub: `${totalLiveKg.toFixed(1)} kg live`,
      image: '/images/live-chicken.jpg',
    },
  ];

  const handleSelectRole = (preset) => {
    setRole(preset);
    if (isDemoShop) {
      setIdentifier(preset.user);
      setPassword('meatflow2026');
      setOtp('4829');
    }
    setNotice('');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res =
        authMode === 'otp'
          ? await verifyOtp({ mobile: identifier, otp, remember, ...(isDemoShop ? { demoRole: role.label } : {}) })
          : await loginWithPassword({ identifier, password, remember, ...(isDemoShop && !password ? { demoRole: role.label } : {}) });
      showToast(`Signed in as ${res.user.name} (${res.user.role})`);
      const dest =
        res.user.role === 'Cashier'
          ? '/pos'
          : res.user.role === 'Processor'
          ? '/processing'
          : '/dashboard';
      navigate(dest);
    } catch (err) {
      setErrorMsg(err.message || 'Sign in failed. Please check credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Column: Role-Aware Sign In */}
      <main className="lg:col-span-5 flex flex-col justify-between p-lg sm:p-xl lg:p-2xl bg-surface border-r border-border gap-lg">
        <header className="flex items-center justify-between gap-sm">
          <BrandLogo className="w-9 h-9 shrink-0" showWordmark subtitle="by IndentDev" />
          <span className="px-sm py-xs rounded-full bg-surface-muted text-on-surface-muted text-label-sm font-label shrink-0">
            India · INR (₹)
          </span>
        </header>

        <div className="w-full max-w-md mx-auto my-xl flex flex-col gap-lg">
          <div>
            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm font-label">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Counter &amp; Back-Office Access</span>
            </span>
            <h1 className="font-headline text-headline-lg text-on-surface mt-sm">
              {hasShops && shop?.name ? `Sign in to ${shop.name}` : 'Welcome to MeatFlow'}
            </h1>
            <p className="font-body text-body-sm text-on-surface-muted mt-xs">
              {hasShops
                ? 'Bill retail & wholesale cuts, weigh live animals, and reconcile processing yields from one workspace.'
                : 'Your database is completely fresh. Create your shop account to configure cuts, prices, and start billing.'}
            </p>
          </div>

          {previewLoaded && !hasShops && (
            <div className="p-lg rounded-sm bg-primary-soft border border-primary/30 flex flex-col gap-sm">
              <strong className="text-label-lg text-on-primary-soft">Fresh Installation — No Shops Yet</strong>
              <p className="text-body-sm text-on-primary-soft/80">
                All demo data has been removed. Set up your own shop profile, meat categories, and owner password in under a minute.
              </p>
              <Link
                to="/onboarding"
                className="w-full py-sm px-md rounded-sm bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg text-center"
              >
                Create Your Shop Account →
              </Link>
            </div>
          )}

          {/* Role Preset Switcher (Demo shop only) */}
          {isDemoShop && (
            <div className="flex flex-col gap-xs">
              <span className="font-label text-label-sm text-on-surface-muted uppercase">
                Sign in as role
              </span>
              <div className="grid grid-cols-3 gap-xs p-xs rounded-sm bg-surface-muted border border-border">
                {ROLE_PRESETS.map((preset) => {
                  const Icon = preset.icon;
                  const active = role.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectRole(preset)}
                      className={`flex items-center justify-center gap-xs py-sm px-xs rounded-xs text-label-md font-label transition-colors duration-state-change ${
                        active
                          ? 'bg-surface text-primary shadow-sm'
                          : 'text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-label-sm text-on-surface-muted">
                Logging in as <strong className="text-on-surface">{role.person}</strong> → Opens{' '}
                <span className="text-primary font-medium">{role.destLabel}</span>
              </p>
            </div>
          )}

          {/* Auth Method Toggle */}
          <div className="flex items-center gap-md border-b border-border text-label-md font-label">
            <button
              type="button"
              onClick={() => setAuthMode('password')}
              className={`pb-sm border-b-2 transition-colors ${
                authMode === 'password'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-muted hover:text-on-surface'
              }`}
            >
              Password Sign-in
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('otp')}
              className={`pb-sm border-b-2 transition-colors flex items-center gap-xs ${
                authMode === 'otp'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-muted hover:text-on-surface'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile OTP</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-md">
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-on-surface">
                {authMode === 'otp' ? 'Registered mobile number' : 'Mobile number or email'}
              </span>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. 98480 22334 or owner@srilakshmimeats.in"
                className="w-full px-md py-sm rounded-sm border border-border bg-surface text-body-md text-on-surface tabular-nums placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            {authMode === 'password' ? (
              <label className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">Password</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNotice('OTP password reset is sent to your registered shop mobile number in production.')
                    }
                    className="text-label-md font-label text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-md pr-2xl py-sm rounded-sm border border-border bg-surface text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Show or hide password"
                    className="absolute right-md text-on-surface-muted hover:text-on-surface"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            ) : (
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">4-Digit Counter OTP</span>
                  <button
                    type="button"
                    onClick={async () => {
                      setOtpSent(true);
                      setErrorMsg('');
                      try {
                        const res = await sendOtp(identifier);
                        setNotice(res.message || `OTP sent to ${identifier}`);
                      } catch (err) {
                        setErrorMsg(err.message || 'Failed to send OTP');
                      }
                    }}
                    className="text-label-md font-label text-primary hover:underline"
                  >
                    {otpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full px-md py-sm rounded-sm border border-border bg-surface text-body-md font-mono tracking-widest text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            )}

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded-xs border-border-strong text-primary focus:ring-primary"
                />
                <span className="text-body-sm text-on-surface">Remember this counter for 14 days</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-md px-lg rounded-sm bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-lg flex items-center justify-center gap-sm transition-colors duration-state-change"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in to MeatFlow'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {errorMsg && (
            <div className="p-md rounded-sm bg-danger-soft text-on-danger-soft text-body-sm">{errorMsg}</div>
          )}

          {notice && (
            <div className="p-md rounded-sm bg-info-soft text-on-info-soft text-body-sm">{notice}</div>
          )}

          <div className="pt-md border-t border-border flex items-center justify-between text-body-sm">
            <span className="text-on-surface-muted">New poultry, seafood, or meat shop?</span>
            <Link to="/onboarding" className="font-label text-label-md text-primary hover:underline">
              Create shop account →
            </Link>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-sm text-label-sm text-on-surface-muted pt-lg border-t border-border">
          <span>© 2026 IndentDev · MeatFlow ERP + POS</span>
          <span>{shop?.city || 'India'} · Multi-language</span>
        </footer>
      </main>

      {/* Right Column: All-Meat ERP + Smart POS Operations Preview */}
      <aside className="hidden lg:flex lg:col-span-7 bg-background p-xl xl:p-2xl flex-col justify-center items-center">
        <div className="w-full max-w-2xl flex flex-col gap-lg">
          {/* Shop Status Header Card */}
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div className="flex items-start justify-between gap-md border-b border-border pb-md">
              <div>
                <span className="text-label-sm text-primary uppercase font-label">
                  All-Meat Operations Platform
                </span>
                <h2 className="font-headline text-headline-lg text-on-surface mt-xs">
                  {hasShops && shop?.name ? shop.name : 'MeatFlow ERP + POS'}
                </h2>
                <p className="text-body-sm text-on-surface-muted mt-xs">
                  Chicken · Mutton · Fish &amp; Seafood · Pork · Beef · Live Livestock
                </p>
              </div>
              <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>{shop?.branch || 'Counter Live'}</span>
              </span>
            </div>

            {/* 6-Category Visual Meat Showcase */}
            <div className="grid grid-cols-3 gap-sm">
              {meatShowcase.map((item) => (
                <div
                  key={item.name}
                  className="p-sm rounded-sm bg-background border border-border flex items-center gap-sm"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-11 h-11 rounded-xs object-cover border border-border shrink-0 bg-surface"
                  />
                  <div className="min-w-0">
                    <p className="text-label-md text-on-surface truncate">{item.name}</p>
                    <p className="text-label-sm font-headline text-primary tabular-nums">{item.rate}</p>
                    <p className="text-label-sm text-on-surface-muted tabular-nums">{item.sub}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* End-to-End Traceable Workflow Strip */}
            <div className="p-md rounded-sm bg-background border border-border flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <span className="text-label-md text-on-surface">End-to-End Shop Workflow</span>
                <span className="text-label-sm text-primary font-label">Zero unverified stock drift</span>
              </div>
              <div className="grid grid-cols-4 gap-sm text-body-sm">
                <div className="p-sm rounded-xs bg-surface border border-border">
                  <div className="flex items-center gap-xs text-on-surface-muted text-label-sm">
                    <Warehouse className="w-3.5 h-3.5 text-primary" />
                    <span>1. Live Stock</span>
                  </div>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                    {availableLive.length} units
                  </p>
                  <span className="text-label-sm text-on-surface-muted tabular-nums">
                    {totalLiveKg.toFixed(1)} kg
                  </span>
                </div>
                <div className="p-sm rounded-xs bg-surface border border-border">
                  <div className="flex items-center gap-xs text-on-surface-muted text-label-sm">
                    <Scissors className="w-3.5 h-3.5 text-primary" />
                    <span>2. Processing</span>
                  </div>
                  <p className="font-headline text-headline-sm text-primary tabular-nums mt-xs">Yield Track</p>
                  <span className="text-label-sm text-on-surface-muted">Batch weight log</span>
                </div>
                <div className="p-sm rounded-xs bg-surface border border-border">
                  <div className="flex items-center gap-xs text-on-surface-muted text-label-sm">
                    <ClipboardList className="w-3.5 h-3.5 text-primary" />
                    <span>3. Cut Stock</span>
                  </div>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                    {totalCutKg.toFixed(1)} kg
                  </p>
                  <span className="text-label-sm text-on-surface-muted">
                    {cutInventory.length} tracked SKUs
                  </span>
                </div>
                <div className="p-sm rounded-xs bg-surface border border-border">
                  <div className="flex items-center gap-xs text-on-surface-muted text-label-sm">
                    <Calculator className="w-3.5 h-3.5 text-primary" />
                    <span>4. Smart POS</span>
                  </div>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                    {hasShops ? `${cutInventory.length} tracked` : 'Fresh setup'}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Assurance Pill */}
            <div className="p-md rounded-sm bg-primary-soft border border-primary/20 flex items-center justify-between gap-md">
              <div className="flex items-center gap-sm">
                <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <span className="text-label-md text-on-primary-soft block">
                    Retail &amp; Wholesale Tiers + Live Animal Billing
                  </span>
                  <p className="text-body-sm text-on-primary-soft/80">
                    UPI, Cash, Card, Bank &amp; Hotel Credit Ledger built for Indian meat counters
                  </p>
                </div>
              </div>
              <Link
                to="/mobile-pos"
                className="px-md py-xs rounded-sm bg-surface border border-border text-label-sm font-label text-on-surface hover:bg-surface-muted shrink-0"
              >
                Mobile POS →
              </Link>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
