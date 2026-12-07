import { Link } from 'react-router-dom';
import { Award, MapPin, ShieldCheck, Users } from 'lucide-react';
import MarketingLayout from '../components/MarketingLayout';

export default function AboutPage() {
  return (
    <MarketingLayout>
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-5xl mx-auto flex flex-col gap-md">
          <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md font-label self-start">
            Our Mission
          </span>
          <h1 className="font-display text-display-sm text-on-surface">
            Built in Vijayawada for India&apos;s poultry &amp; meat entrepreneurs
          </h1>
          <p className="text-body-md text-on-surface-muted max-w-3xl">
            Generic retail billing software breaks down when you sell live birds by count and weight, process batches
            into 10+ meat cuts, and manage daily fluctuating AP Poultry rates alongside hotel credit. MeatFlow was
            engineered from the counter floor up to solve this exact operational reality.
          </p>
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-background border-b border-border">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-lg">
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-sm">
            <MapPin className="w-6 h-6 text-primary" />
            <h2 className="font-headline text-headline-md text-on-surface">Rooted in AP &amp; Telangana</h2>
            <p className="text-body-sm text-on-surface-muted">
              Headquartered near Benz Circle, Vijayawada, our field team works directly with poultry farms, wholesale
              mandis, and retail counters across NTR, Guntur, Krishna, and East Godavari districts.
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-sm">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <h2 className="font-headline text-headline-md text-on-surface">100% Traceable Ledger</h2>
            <p className="text-body-sm text-on-surface-muted">
              Every gram of processed cut inventory reconciles back to live livestock batches and supplier purchase
              orders, eliminating end-of-day shrinkage guesswork.
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-sm">
            <Users className="w-6 h-6 text-primary" />
            <h2 className="font-headline text-headline-md text-on-surface">Zero-Training Counter UX</h2>
            <p className="text-body-sm text-on-surface-muted">
              Cashiers and processing operators get clean, role-scoped workspaces in English with Telugu-ready labels,
              large touch targets, and 80mm thermal receipt printing.
            </p>
          </div>
          <div className="bg-surface border border-border rounded p-xl flex flex-col gap-sm">
            <Award className="w-6 h-6 text-primary" />
            <h2 className="font-headline text-headline-md text-on-surface">Direct UPI Zero-MDR</h2>
            <p className="text-body-sm text-on-surface-muted">
              Dynamic UPI QR codes settle straight into your shop bank account with automated payment queue tracking and
              reconciliation.
            </p>
          </div>
        </div>
      </section>

      <section className="py-2xl px-lg lg:px-2xl bg-surface">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-md p-xl rounded border border-border bg-background">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">See MeatFlow in action</h2>
            <p className="text-body-sm text-on-surface-muted">
              Explore the interactive shop demo or set up your own shop in 10 minutes.
            </p>
          </div>
          <div className="flex items-center gap-sm">
            <Link
              to="/login"
              className="px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-md font-label hover:bg-surface-muted"
            >
              Try Demo Login
            </Link>
            <Link
              to="/onboarding"
              className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
            >
              Start Free Setup
            </Link>
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
