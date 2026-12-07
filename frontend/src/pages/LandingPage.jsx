import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  IndianRupee,
  MapPin,
  Radio,
  Scissors,
  Users,
} from 'lucide-react';
import MarketingLayout, { DemoBookingModal } from '../components/MarketingLayout';

export default function LandingPage() {
  const [billing, setBilling] = useState('monthly');
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoPlan, setDemoPlan] = useState('Growth ERP');

  const prices =
    billing === 'annual'
      ? { starter: '₹799', growth: '₹1,599', enterprise: '₹3,199' }
      : { starter: '₹999', growth: '₹1,999', enterprise: '₹3,999' };

  const openDemo = (plan = 'Growth ERP') => {
    setDemoPlan(plan);
    setDemoOpen(true);
  };

  return (
    <MarketingLayout>
      {/* Hero Section */}
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-2xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-lg">
            <div className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-primary-soft text-on-primary-soft self-start">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-label text-label-md">Built for Poultry &amp; Meat Shops in India</span>
            </div>
            <h1 className="font-display text-display-sm text-on-surface text-balance">
              Run your chicken &amp; mutton shop on one precision platform
            </h1>
            <p className="font-body text-body-md text-on-surface-muted max-w-prose text-pretty">
              Combine 4-second counter POS billing, live livestock &amp; cut-wise yield tracking, daily AP Chicken
              Prices API verification, and wholesale credit CRM—without spreadsheets or guesswork.
            </p>
            <div className="flex flex-wrap items-center gap-md">
              <Link
                to="/onboarding"
                className="inline-flex items-center gap-xs px-xl py-md rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark transition-colors duration-state-change"
              >
                <span>Start 14-day free trial</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => openDemo('Growth ERP')}
                className="inline-flex items-center gap-xs px-xl py-md rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted transition-colors duration-state-change"
              >
                <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Book live demo</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-lg pt-sm text-body-sm text-on-surface-muted">
              <span className="flex items-center gap-xs">
                <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" /> No credit card required
              </span>
              <span className="flex items-center gap-xs">
                <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" /> Works with thermal printers &amp;
                scales
              </span>
              <span className="flex items-center gap-xs">
                <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" /> English &amp; Telugu ready
              </span>
            </div>
          </div>

          {/* Live Product Snapshot Card */}
          <div className="lg:col-span-6 bg-background border border-border rounded-md p-xl flex flex-col gap-lg">
            <div className="flex items-center justify-between pb-md border-b border-border">
              <div className="flex items-center gap-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-success" />
                <span className="font-label text-label-lg text-on-surface">
                  Sri Lakshmi Chicken &amp; Mutton · Live Counter
                </span>
              </div>
              <span className="px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label tabular-nums">
                03 Dec 2026
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-md items-stretch">
              <div className="h-full bg-surface border border-border rounded p-md flex flex-col justify-between gap-xs">
                <span className="text-label-sm font-label text-on-surface-muted">Today&apos;s Revenue</span>
                <p className="font-headline text-headline-md text-on-surface tabular-nums">₹48,920</p>
                <span className="text-label-sm font-label text-on-success-soft tabular-nums">+12.4% vs yesterday</span>
              </div>
              <div className="h-full bg-surface border border-border rounded p-md flex flex-col justify-between gap-xs">
                <span className="text-label-sm font-label text-on-surface-muted">Chicken API Rate</span>
                <p className="font-headline text-headline-md text-primary tabular-nums">₹198/kg</p>
                <span className="text-label-sm font-label text-on-surface-muted">Verified 07:30 AM</span>
              </div>
              <div className="h-full bg-surface border border-border rounded p-md flex flex-col justify-between gap-xs">
                <span className="text-label-sm font-label text-on-surface-muted">Processing Yield</span>
                <p className="font-headline text-headline-md text-on-surface tabular-nums">73.8%</p>
                <span className="text-label-sm font-label text-on-surface-muted">48.50 kg live → cuts</span>
              </div>
            </div>

            <div className="bg-surface border border-border rounded p-md flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <span className="text-label-md font-label text-on-surface">Recent Counter &amp; Wholesale Activity</span>
                <span className="text-label-sm font-label text-primary">POS + CRM Synced</span>
              </div>
              <div className="divide-y divide-border text-body-sm">
                <div className="py-xs flex items-center justify-between">
                  <span className="text-on-surface">INV-1084 · Walk-in (Live Chicken 4.80 kg)</span>
                  <span className="font-mono text-mono-sm text-on-success-soft tabular-nums">₹960 · UPI</span>
                </div>
                <div className="py-xs flex items-center justify-between">
                  <span className="text-on-surface">INV-1083 · Venkateswara Hotel (Mutton + Boneless)</span>
                  <span className="font-mono text-mono-sm text-on-warning-soft tabular-nums">₹8,140 · Credit</span>
                </div>
                <div className="py-xs flex items-center justify-between">
                  <span className="text-on-surface">PO-041 · Srinivasa Poultry (40 Broilers)</span>
                  <span className="font-mono text-mono-sm text-on-info-soft tabular-nums">Due 02:00 PM</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trusted Metrics Strip */}
      <section className="bg-background border-b border-border py-xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-lg text-center">
          <div className="bg-surface border border-border rounded p-lg">
            <p className="font-display text-display-sm text-primary tabular-nums">320+</p>
            <p className="text-body-sm text-on-surface-muted mt-xs">Meat &amp; poultry shops across AP &amp; Telangana</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <p className="font-display text-display-sm text-on-surface tabular-nums">₹42 Cr+</p>
            <p className="text-body-sm text-on-surface-muted mt-xs">Monthly retail &amp; wholesale billing processed</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <p className="font-display text-display-sm text-on-surface tabular-nums">&lt; 4 sec</p>
            <p className="text-body-sm text-on-surface-muted mt-xs">Average counter bill with weight &amp; UPI QR</p>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <p className="font-display text-display-sm text-on-surface tabular-nums">100%</p>
            <p className="text-body-sm text-on-surface-muted mt-xs">Live-to-cut batch traceability &amp; audit trail</p>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section id="features" className="py-2xl px-lg lg:px-2xl bg-surface border-b border-border">
        <div className="max-w-7xl mx-auto flex flex-col gap-xl">
          <div className="max-w-2xl">
            <h2 className="font-headline text-headline-lg text-on-surface">
              Everything a modern meat &amp; poultry business needs
            </h2>
            <p className="font-body text-body-md text-on-surface-muted mt-xs">
              Every module shares one live inventory and ledger—from farm purchase to counter receipt.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg items-stretch">
            {[
              {
                icon: Calculator,
                title: 'Smart POS Counter Billing',
                desc: 'Bill by kg, grams, or live bird count with instant Retail/Wholesale rate switching, UPI QR, Cash, and Credit tabs.',
              },
              {
                icon: Radio,
                title: 'Chicken Prices API Verification',
                desc: 'Review daily AP Poultry rates on dashboard launch, adjust any cut price inline, and push verified rates to all counters.',
              },
              {
                icon: Scissors,
                title: 'Livestock & Cut-Wise Yield',
                desc: 'Track live coops, mortality, and slaughtering batches into Curry Cut, Boneless, Legs, Wings, and Mutton SKUs.',
              },
              {
                icon: Users,
                title: 'Wholesale & Hotel CRM',
                desc: 'Manage hotel, mess, and catering credit limits, recurring orders, and one-click WhatsApp payment reminders.',
              },
              {
                icon: IndianRupee,
                title: 'Payments & Settlements',
                desc: 'Reconcile UPI, Cash drawer, Bank transfers, and supplier payouts in one audit-ready financial ledger.',
              },
              {
                icon: BarChart3,
                title: 'Profit & Margin Analytics',
                desc: 'Compare Chicken vs Mutton margins, branch performance, and GST-ready export reports across any date range.',
              },
            ].map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.title}
                  className="h-full bg-background border border-border rounded p-xl flex flex-col gap-sm"
                >
                  <div className="w-10 h-10 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-headline text-headline-md text-on-surface">{mod.title}</h3>
                  <p className="text-body-sm text-on-surface-muted text-pretty">{mod.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="py-2xl px-lg lg:px-2xl bg-background border-b border-border">
        <div className="max-w-7xl mx-auto flex flex-col gap-xl">
          <div className="max-w-2xl">
            <h2 className="font-headline text-headline-lg text-on-surface">
              Go live in your shop in under 10 minutes
            </h2>
            <p className="font-body text-body-md text-on-surface-muted mt-xs">
              Designed so counter staff can start billing on day one without technical training.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-lg items-stretch">
            <div className="h-full bg-surface border border-border rounded p-xl flex flex-col gap-sm">
              <span className="text-label-md font-label text-primary">Step 1</span>
              <h3 className="font-headline text-headline-md text-on-surface">Configure shop &amp; cuts</h3>
              <p className="text-body-sm text-on-surface-muted">
                Pick Chicken, Mutton, Goat, or Sheep categories and set your initial retail and wholesale ₹/kg rates.
              </p>
            </div>
            <div className="h-full bg-surface border border-border rounded p-xl flex flex-col gap-sm">
              <span className="text-label-md font-label text-primary">Step 2</span>
              <h3 className="font-headline text-headline-md text-on-surface">Verify morning API rates</h3>
              <p className="text-body-sm text-on-surface-muted">
                Open the dashboard each morning, review the Chicken Prices API feed, edit if needed, and accept in one
                click.
              </p>
            </div>
            <div className="h-full bg-surface border border-border rounded p-xl flex flex-col gap-sm">
              <span className="text-label-md font-label text-primary">Step 3</span>
              <h3 className="font-headline text-headline-md text-on-surface">Bill, track &amp; collect</h3>
              <p className="text-body-sm text-on-surface-muted">
                Process retail and hotel orders while stock, credit balances, and gross profit update automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Plans */}
      <section id="pricing" className="py-2xl px-lg lg:px-2xl bg-surface border-b border-border">
        <div className="max-w-7xl mx-auto flex flex-col gap-xl">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-md">
            <div className="max-w-2xl">
              <h2 className="font-headline text-headline-lg text-on-surface">Simple, transparent pricing in INR</h2>
              <p className="font-body text-body-md text-on-surface-muted mt-xs">
                Start with a 14-day free trial. Upgrade or add counters anytime.
              </p>
            </div>
            <div
              className="inline-flex rounded-sm border border-border bg-surface-muted p-xs gap-xs self-start shrink-0"
              role="group"
              aria-label="Billing cycle"
            >
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`shrink-0 px-md py-xs rounded-xs text-label-md font-label ${
                  billing === 'monthly'
                    ? 'bg-surface text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`shrink-0 px-md py-xs rounded-xs text-label-md font-label ${
                  billing === 'annual'
                    ? 'bg-surface text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg items-stretch">
            {/* Starter */}
            <div className="h-full bg-background border border-border rounded p-xl flex flex-col justify-between gap-lg">
              <div className="flex flex-col gap-md">
                <div>
                  <h3 className="font-headline text-headline-md text-on-surface">Starter Shop</h3>
                  <p className="text-body-sm text-on-surface-muted">For single-counter retail chicken or mutton shops</p>
                </div>
                <p className="font-display text-display-sm text-on-surface tabular-nums">
                  {prices.starter}
                  <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
                </p>
                <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> 1 POS Counter + Mobile Quick POS
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Cut-wise inventory &amp; stock alerts
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> UPI, Cash &amp; Thermal receipt print
                  </li>
                </ul>
              </div>
              <Link
                to="/onboarding"
                className="w-full text-center px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
              >
                Start Starter trial
              </Link>
            </div>

            {/* Growth ERP */}
            <div className="h-full bg-surface border-2 border-primary rounded p-xl flex flex-col justify-between gap-lg shadow-sm">
              <div className="flex flex-col gap-md">
                <div className="flex items-center justify-between gap-sm">
                  <h3 className="font-headline text-headline-md text-on-surface">Growth ERP</h3>
                  <span className="px-sm py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm font-label shrink-0">
                    Most popular
                  </span>
                </div>
                <p className="text-body-sm text-on-surface-muted text-balance">
                  Complete livestock, processing, wholesale CRM &amp; API rates
                </p>
                <p className="font-display text-display-sm text-primary tabular-nums">
                  {prices.growth}
                  <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
                </p>
                <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Up to 3 branches &amp; 5 counters
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Live Livestock &amp; Processing Yield
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Daily Chicken Prices API verification
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Wholesale CRM, credit limits &amp; analytics
                  </li>
                </ul>
              </div>
              <Link
                to="/onboarding"
                className="w-full text-center px-lg py-sm rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
              >
                Start Growth trial
              </Link>
            </div>

            {/* Enterprise */}
            <div className="h-full bg-background border border-border rounded p-xl flex flex-col justify-between gap-lg">
              <div className="flex flex-col gap-md">
                <div>
                  <h3 className="font-headline text-headline-md text-on-surface">Wholesale Enterprise</h3>
                  <p className="text-body-sm text-on-surface-muted">For multi-branch yards and hotel supply distributors</p>
                </div>
                <p className="font-display text-display-sm text-on-surface tabular-nums">
                  {prices.enterprise}
                  <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
                </p>
                <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Unlimited counters &amp; staff roles
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Custom supplier POs &amp; GST/Tally export
                  </li>
                  <li className="flex items-center gap-xs">
                    <Check className="w-4 h-4 text-primary shrink-0" /> Dedicated Vijayawada onboarding support
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openDemo('Enterprise')}
                className="w-full text-center px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
              >
                Talk to sales
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-2xl px-lg lg:px-2xl bg-background border-b border-border">
        <div className="max-w-7xl mx-auto flex flex-col gap-xl">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Trusted by shop owners across Andhra Pradesh
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-lg items-stretch">
            <blockquote className="h-full bg-surface border border-border rounded p-xl flex flex-col justify-between gap-md">
              <p className="text-body-md text-on-surface text-pretty">
                &ldquo;Earlier we wrote hotel credit on paper and lost track of ₹15,000 every month. MeatFlow&apos;s CRM
                and POS paid for itself in the first week.&rdquo;
              </p>
              <footer className="pt-md border-t border-border">
                <p className="text-label-lg font-label text-on-surface">Ramesh Babu</p>
                <p className="text-label-sm text-on-surface-muted">Sri Lakshmi Chicken &amp; Mutton · Vijayawada</p>
              </footer>
            </blockquote>
            <blockquote className="h-full bg-surface border border-border rounded p-xl flex flex-col justify-between gap-md">
              <p className="text-body-md text-on-surface text-pretty">
                &ldquo;Every morning at 7:30 AM we verify the AP Chicken API rate right on the dashboard and our three
                counters update immediately.&rdquo;
              </p>
              <footer className="pt-md border-t border-border">
                <p className="text-label-lg font-label text-on-surface">Srinivas Rao</p>
                <p className="text-label-sm text-on-surface-muted">Srinivasa Poultry Mart · Guntur</p>
              </footer>
            </blockquote>
            <blockquote className="h-full bg-surface border border-border rounded p-xl flex flex-col justify-between gap-md">
              <p className="text-body-md text-on-surface text-pretty">
                &ldquo;Separating live goat weight from processed mutton curry cut and boneless stock stopped our
                end-of-day shrinkage completely.&rdquo;
              </p>
              <footer className="pt-md border-t border-border">
                <p className="text-label-lg font-label text-on-surface">Mohammed Irfan</p>
                <p className="text-label-sm text-on-surface-muted">Deccan Mutton House · Eluru</p>
              </footer>
            </blockquote>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-2xl px-lg lg:px-2xl bg-surface border-b border-border">
        <div className="max-w-4xl mx-auto flex flex-col gap-xl">
          <div>
            <h2 className="font-headline text-headline-lg text-on-surface">Frequently asked questions</h2>
            <p className="text-body-md text-on-surface-muted mt-xs">
              Everything shop owners ask before switching from paper or legacy billing.
            </p>
          </div>
          <div className="flex flex-col gap-sm">
            <details open className="bg-background border border-border rounded p-lg">
              <summary className="font-headline text-headline-sm text-on-surface cursor-pointer">
                How does the daily Chicken Prices API verification work?
              </summary>
              <p className="text-body-sm text-on-surface-muted mt-sm">
                Every morning when you open the Main Dashboard, MeatFlow shows the latest AP Poultry feed rates
                alongside your previous shop prices. You can edit any retail or wholesale ₹/kg rate inline before clicking
                Verify &amp; Accept.
              </p>
            </details>
            <details className="bg-background border border-border rounded p-lg">
              <summary className="font-headline text-headline-sm text-on-surface cursor-pointer">
                Can I track both live birds and cut-wise meat in the same shop?
              </summary>
              <p className="text-body-sm text-on-surface-muted mt-sm">
                Yes. Live Livestock tracks units and live weight separately from Processed Cut Inventory (Curry Cut,
                Boneless, Legs, Wings, Mutton), with full processing yield percentages.
              </p>
            </details>
            <details className="bg-background border border-border rounded p-lg">
              <summary className="font-headline text-headline-sm text-on-surface cursor-pointer">
                Does MeatFlow support thermal receipt printers and digital scales?
              </summary>
              <p className="text-body-sm text-on-surface-muted mt-sm">
                Yes. MeatFlow prints 58mm and 80mm thermal receipts with GST details and UPI QR codes, and supports fast
                gram/kg entry at the counter.
              </p>
            </details>
            <details className="bg-background border border-border rounded p-lg">
              <summary className="font-headline text-headline-sm text-on-surface cursor-pointer">
                How do I track leads, subscriptions, and analytics across shops?
              </summary>
              <p className="text-body-sm text-on-surface-muted mt-sm">
                The dedicated SaaS CRM, Payments &amp; Analytics portal tracks landing page demo requests, trial-to-paid
                conversions, Razorpay/UPI subscriptions, and district-level growth.
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-2xl px-lg lg:px-2xl bg-primary text-on-primary">
        <div className="max-w-4xl mx-auto text-center flex flex-col items-center gap-md">
          <h2 className="font-headline text-headline-lg text-balance">
            Ready to modernize your poultry &amp; meat shop?
          </h2>
          <p className="text-body-md text-on-primary/90 max-w-prose">
            Launch your shop profile, set your cuts, and start billing in minutes.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-md pt-sm">
            <Link
              to="/onboarding"
              className="px-xl py-md rounded-sm bg-surface text-primary text-label-lg font-label hover:bg-primary-soft"
            >
              Start free shop setup
            </Link>
            <Link
              to="/crm-analytics"
              className="px-xl py-md rounded-sm border border-on-primary/40 text-on-primary text-label-lg font-label hover:bg-primary-dark"
            >
              Open CRM &amp; Analytics
            </Link>
          </div>
        </div>
      </section>

      <DemoBookingModal
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        defaultPlan={demoPlan}
        source="Landing Page"
      />
    </MarketingLayout>
  );
}
