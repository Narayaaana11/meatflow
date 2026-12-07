import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Check, Store, Truck, UtensilsCrossed } from 'lucide-react';
import MarketingLayout, { DemoBookingModal } from '../components/MarketingLayout';

const SOLUTIONS = [
  {
    icon: Store,
    badge: 'Single & Multi-Counter Retail',
    title: 'Retail Chicken & Mutton Shops',
    desc: 'Serve walk-in customers in under 4 seconds with preset gram/kg buttons, live bird weighing, dynamic UPI QR, and 80mm thermal receipts.',
    bullets: [
      'Instant Retail rate switching & daily Chicken API verification',
      'Separate tracking for Live Birds vs Dressed & Curry Cuts',
      'Low-stock alerts before morning or evening rush hours',
    ],
  },
  {
    icon: UtensilsCrossed,
    badge: 'B2B Hotel & Catering Supply',
    title: 'Wholesale & Hotel Meat Suppliers',
    desc: 'Manage daily hotel, hostel, and function-hall deliveries with wholesale ₹/kg tiers, advance bulk orders, and automated credit ledgers.',
    bullets: [
      'Custom credit limits & overdue balance tracking per hotel',
      'Advance order scheduling with partial deposit collection',
      'One-click GST & settlement ledger exports',
    ],
  },
  {
    icon: Truck,
    badge: 'Farm-to-Shop Processing',
    title: 'Poultry Yards & Processing Units',
    desc: 'Track supplier purchase orders from arrival weight to slaughtering yield %, mortality audits, and multi-branch stock transfers.',
    bullets: [
      'Expected vs actual received weight reconciliation on POs',
      'Live-to-cut yield % monitoring across broilers, goats & sheep',
      'Role-based access for Yard Operators, Cutters & Cashiers',
    ],
  },
  {
    icon: Building2,
    badge: 'Multi-Branch Chains',
    title: 'Regional Meat Chains & Franchises',
    desc: 'Standardize selling rates across Vijayawada, Guntur, and Hyderabad branches while monitoring branch-wise revenue and gross margins.',
    bullets: [
      'Centralized branch switcher & unified SaaS analytics',
      'Staff permissions matrix per role (Owner, Cashier, Processor)',
      'Real-time notifications across all active counters',
    ],
  },
];

export default function SolutionsPage() {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <MarketingLayout>
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto flex flex-col gap-md">
          <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md font-label self-start">
            Industry Solutions
          </span>
          <h1 className="font-display text-display-sm text-on-surface max-w-3xl">
            Tailored workflows for every poultry &amp; meat business model
          </h1>
          <p className="text-body-md text-on-surface-muted max-w-2xl">
            Whether you run a neighborhood retail chicken counter or a multi-branch wholesale mutton yard, MeatFlow
            adapts during your 10-minute onboarding.
          </p>
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-background">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-lg">
          {SOLUTIONS.map((sol) => {
            const Icon = sol.icon;
            return (
              <article
                key={sol.title}
                className="bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg"
              >
                <div className="flex flex-col gap-md">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="px-sm py-xs rounded-full bg-surface-muted text-on-surface-muted text-label-sm font-label">
                      {sol.badge}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-md text-on-surface">{sol.title}</h2>
                  <p className="text-body-sm text-on-surface-muted">{sol.desc}</p>
                  <ul className="flex flex-col gap-xs text-body-sm text-on-surface">
                    {sol.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-xs">
                        <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center gap-sm pt-md border-t border-border">
                  <Link
                    to="/onboarding"
                    className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
                  >
                    Configure for my shop
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="px-lg py-sm rounded-sm border border-border text-on-surface text-label-md font-label hover:bg-surface-muted"
                  >
                    Request walkthrough
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <DemoBookingModal open={demoOpen} onClose={() => setDemoOpen(false)} source="Solutions Page" />
    </MarketingLayout>
  );
}
