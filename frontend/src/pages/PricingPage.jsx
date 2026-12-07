import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import MarketingLayout, { DemoBookingModal } from '../components/MarketingLayout';

export default function PricingPage() {
  const [billing, setBilling] = useState('monthly');
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoPlan, setDemoPlan] = useState('Enterprise');

  const prices =
    billing === 'annual'
      ? { starter: '₹799', growth: '₹1,599', enterprise: '₹3,199' }
      : { starter: '₹999', growth: '₹1,999', enterprise: '₹3,999' };

  return (
    <MarketingLayout>
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end sm:justify-between gap-md">
          <div>
            <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md font-label">
              Transparent INR Plans
            </span>
            <h1 className="font-display text-display-sm text-on-surface mt-sm">
              Choose the right plan for your shop
            </h1>
            <p className="text-body-md text-on-surface-muted mt-xs">
              Every plan includes a 14-day free trial, zero hidden gateway fees on direct UPI QR, and free data setup.
            </p>
          </div>
          <div className="inline-flex rounded-sm border border-border bg-surface-muted p-xs gap-xs self-start shrink-0">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`px-md py-xs rounded-xs text-label-md font-label ${
                billing === 'monthly' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-muted'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('annual')}
              className={`px-md py-xs rounded-xs text-label-md font-label ${
                billing === 'annual' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-muted'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-background">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-lg items-stretch">
          <div className="bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
            <div className="flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">Starter Shop</h2>
              <p className="text-body-sm text-on-surface-muted">Single-counter retail chicken or mutton shops</p>
              <p className="font-display text-display-sm text-on-surface tabular-nums">
                {prices.starter}
                <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
              </p>
              <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> 1 POS Counter + Mobile Quick POS</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Cut-wise inventory &amp; low stock alerts</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Dynamic UPI QR &amp; 80mm thermal receipts</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Daily cash &amp; UPI settlement summary</li>
              </ul>
            </div>
            <Link
              to="/onboarding"
              className="w-full text-center px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
            >
              Start Starter trial
            </Link>
          </div>

          <div className="bg-surface border-2 border-primary rounded p-xl flex flex-col justify-between gap-lg shadow-sm">
            <div className="flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">Growth ERP</h2>
                <span className="px-sm py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm font-label">
                  Most popular
                </span>
              </div>
              <p className="text-body-sm text-on-surface-muted">
                Complete livestock, processing, wholesale CRM &amp; API rates
              </p>
              <p className="font-display text-display-sm text-primary tabular-nums">
                {prices.growth}
                <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
              </p>
              <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Up to 3 branches &amp; 5 counters</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Live Livestock &amp; Processing Yield %</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Daily Chicken Prices API verification</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Wholesale CRM, credit limits &amp; POs</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Staff roles &amp; permissions matrix</li>
              </ul>
            </div>
            <Link
              to="/onboarding"
              className="w-full text-center px-lg py-sm rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
            >
              Start Growth trial
            </Link>
          </div>

          <div className="bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
            <div className="flex flex-col gap-md">
              <h2 className="font-headline text-headline-md text-on-surface">Wholesale Enterprise</h2>
              <p className="text-body-sm text-on-surface-muted">Multi-branch yards and hotel supply distributors</p>
              <p className="font-display text-display-sm text-on-surface tabular-nums">
                {prices.enterprise}
                <span className="text-body-sm font-body text-on-surface-muted"> / month</span>
              </p>
              <ul className="flex flex-col gap-sm text-body-sm text-on-surface">
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Unlimited counters, branches &amp; staff</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Custom supplier POs &amp; GST/Tally export</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Dedicated Vijayawada onboarding support</li>
                <li className="flex items-center gap-xs"><Check className="w-4 h-4 text-primary" /> Priority phone &amp; WhatsApp support</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => {
                setDemoPlan('Enterprise');
                setDemoOpen(true);
              }}
              className="w-full text-center px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
            >
              Talk to sales
            </button>
          </div>
        </div>
      </section>

      <DemoBookingModal
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        defaultPlan={demoPlan}
        source="Pricing Page"
      />
    </MarketingLayout>
  );
}
