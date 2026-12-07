import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calculator,
  ClipboardList,
  IndianRupee,
  Printer,
  Radio,
  Scissors,
  ShieldCheck,
  Users,
  Warehouse,
} from 'lucide-react';
import MarketingLayout, { DemoBookingModal } from '../components/MarketingLayout';

const MODULES = [
  {
    icon: Calculator,
    tag: 'Counter Speed',
    title: 'Smart POS Billing (Retail + Wholesale)',
    points: [
      'Instant weight presets (250g, 500g, 1kg, 2kg) & live animal billing',
      'One-tap Retail vs Wholesale tier switching with credit limit enforcement',
      'Held bills queue, split payments, and dynamic UPI QR generation',
    ],
  },
  {
    icon: Radio,
    tag: 'Morning Sync',
    title: 'Daily Chicken Prices API Verification',
    points: [
      'Automatic morning AP Poultry feed rate comparison',
      'Inline Retail & Wholesale ₹/kg editing before pushing to counters',
      'Shop price protection so unapproved API changes never overwrite rates',
    ],
  },
  {
    icon: Warehouse,
    tag: 'Live Stock',
    title: 'Live Livestock & Coop Management',
    points: [
      'Track birds, goats, and sheep by both unit count and live kg weight',
      'Batch mortality logging with owner sign-off audit trail',
      'Direct live-bird sales or transfer to slaughtering & processing floor',
    ],
  },
  {
    icon: Scissors,
    tag: 'Yield Control',
    title: 'Processing & Cut-Wise Yield Ledger',
    points: [
      'Convert live batch input weight into Curry Cut, Boneless, Wings, and Liver',
      'Real-time processing yield % calculation and wastage variance alerts',
      'Full forward and backward traceability from invoice to supplier PO',
    ],
  },
  {
    icon: Users,
    tag: 'Wholesale CRM',
    title: 'Hotel, Catering & Credit Accounts',
    points: [
      'Track pending receivables, credit limits, and partial settlements',
      'Advance bulk customer orders with scheduled pickup/delivery slots',
      'One-click WhatsApp payment reminders & statement history',
    ],
  },
  {
    icon: Printer,
    tag: 'Hardware Ready',
    title: '58mm / 80mm Thermal Prints & QR Slips',
    points: [
      'Crisp GST-ready thermal bills with shop header and UPI QR code',
      'Pending QR payment queue with auto-verification & manual confirm',
      'Dedicated Mobile Quick POS mode for delivery and counter helpers',
    ],
  },
];

export default function FeaturesPage() {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <MarketingLayout>
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto flex flex-col gap-md">
          <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md font-label self-start">
            Platform Capabilities
          </span>
          <h1 className="font-display text-display-sm text-on-surface max-w-3xl">
            Every workflow from farm arrival to counter receipt
          </h1>
          <p className="text-body-md text-on-surface-muted max-w-2xl">
            MeatFlow connects live livestock purchasing, processing floor yields, cut inventory, Smart POS billing, and
            financial settlements into one unified ERP.
          </p>
          <div className="flex flex-wrap gap-md pt-sm">
            <Link
              to="/onboarding"
              className="px-xl py-md rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
            >
              Start free setup
            </Link>
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              className="px-xl py-md rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
            >
              Book live demo
            </button>
          </div>
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-background border-b border-border">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <article key={m.title} className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="px-sm py-xs rounded-full bg-surface-muted text-on-surface-muted text-label-sm font-label">
                    {m.tag}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-on-surface">{m.title}</h2>
                <ul className="flex flex-col gap-xs text-body-sm text-on-surface-muted list-disc pl-lg">
                  {m.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-surface">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-md">
          {[
            { icon: ClipboardList, title: 'Stock Ledger', desc: 'Immutable movement audit for every gram.' },
            { icon: IndianRupee, title: 'Transactions', desc: 'UPI, Cash, Bank, and Credit reconciliation.' },
            { icon: BarChart3, title: 'Profit Reports', desc: 'Gross margin by cut, category, and branch.' },
            { icon: ShieldCheck, title: 'Role Permissions', desc: 'Owner, Cashier, and Processor access control.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="p-lg rounded border border-border bg-background flex flex-col gap-xs">
                <Icon className="w-5 h-5 text-primary" />
                <h3 className="font-headline text-headline-sm text-on-surface mt-xs">{item.title}</h3>
                <p className="text-body-sm text-on-surface-muted">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <DemoBookingModal open={demoOpen} onClose={() => setDemoOpen(false)} source="Features Page" />
    </MarketingLayout>
  );
}
