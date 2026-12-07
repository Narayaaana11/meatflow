import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Menu,
  PieChart,
  Store,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { marketingApi } from '../api/client';
import { formatINR } from '../context/MeatFlowContext';

const LEAD_STATUSES = ['New', 'Demo Scheduled', 'Trial Active', 'Converted', 'Lost'];

const STATUS_BADGE = {
  New: 'bg-info-soft text-on-info-soft',
  'Demo Scheduled': 'bg-warning-soft text-on-warning-soft',
  'Trial Active': 'bg-primary-soft text-on-primary-soft',
  Converted: 'bg-success-soft text-on-success-soft',
  Lost: 'bg-danger-soft text-on-danger-soft',
};

export default function CrmAnalyticsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [seriesMode, setSeriesMode] = useState('mrr');
  const [period, setPeriod] = useState('30 days');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newLead, setNewLead] = useState({
    shopName: '',
    ownerName: '',
    mobile: '',
    city: '',
    source: 'Landing Page',
    planInterest: 'Growth ERP',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await marketingApi.getCrmOverview();
      setData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load CRM data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleStatusChange = async (leadId, status) => {
    try {
      await marketingApi.updateLead(leadId, { status });
      await loadOverview();
      showToast(`Updated lead status to ${status}`);
    } catch (err) {
      showToast(err.message || 'Could not update status');
    }
  };

  const handleAddLead = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await marketingApi.createLead({
        ...newLead,
        district: newLead.city,
      });
      setAddModalOpen(false);
      setNewLead({
        shopName: '',
        ownerName: '',
        mobile: '',
        city: '',
        source: 'Landing Page',
        planInterest: 'Growth ERP',
        notes: '',
      });
      await loadOverview();
      showToast('New lead added to pipeline');
    } catch (err) {
      showToast(err.message || 'Could not create lead');
    } finally {
      setSaving(false);
    }
  };

  const kpis = data?.kpis || {
    totalLeads: 0,
    activeLeads: 0,
    activeSubscriptions: 0,
    mrr: 0,
    trialCount: 0,
    convertedCount: 0,
    conversionRate: 0,
  };
  const leads = data?.leads || [];
  const subscriptions = data?.subscriptions || [];
  const chartSeries = data?.series?.[seriesMode] || {
    labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [342000, 389000, 428000, 476000, 524000, 591680],
  };
  const maxChartVal = Math.max(...chartSeries.values, 1);

  return (
    <div className="h-[100dvh] overflow-hidden flex bg-background text-on-background font-body">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-on-background/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SaaS Growth & CRM Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[250px] shrink-0 h-full overflow-y-auto bg-surface border-r border-border flex flex-col justify-between transform transition-transform duration-surface-enter ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-[60px] px-lg border-b border-border flex items-center justify-between">
            <Link to="/" className="flex items-center gap-sm rounded-sm">
              <BrandLogo size={32} />
              <div className="flex flex-col">
                <span className="font-headline text-headline-sm text-on-surface leading-none">MeatFlow</span>
                <span className="font-label text-label-sm text-on-surface-muted">CRM &amp; Analytics</span>
              </div>
            </Link>
          </div>

          <nav aria-label="SaaS CRM navigation" className="p-md flex flex-col gap-lg">
            <div>
              <span className="px-sm font-label text-label-sm text-on-surface-muted uppercase">GROWTH PORTAL</span>
              <ul className="mt-xs flex flex-col gap-xs">
                <li>
                  <a
                    href="#overview"
                    className="flex items-center justify-between px-md py-sm rounded-sm bg-primary-soft text-on-primary-soft"
                  >
                    <span className="flex items-center gap-sm">
                      <PieChart className="w-4 h-4 shrink-0" />
                      <span className="font-label text-label-lg">Overview</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="#leads-section"
                    className="flex items-center justify-between px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <span className="flex items-center gap-sm">
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span className="font-label text-label-lg">Landing Leads</span>
                    </span>
                    <span className="font-label text-label-sm px-xs rounded-full bg-primary-soft text-on-primary-soft tabular-nums">
                      {kpis.activeLeads}
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="#payments-section"
                    className="flex items-center justify-between px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <span className="flex items-center gap-sm">
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span className="font-label text-label-lg">Subscriptions</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="#funnel-section"
                    className="flex items-center justify-between px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <span className="flex items-center gap-sm">
                      <TrendingUp className="w-4 h-4 shrink-0" />
                      <span className="font-label text-label-lg">Funnel Analytics</span>
                    </span>
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <span className="px-sm font-label text-label-sm text-on-surface-muted uppercase">CONNECTED APPS</span>
              <ul className="mt-xs flex flex-col gap-xs">
                <li>
                  <Link
                    to="/"
                    className="flex items-center gap-sm px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span className="font-label text-label-lg">Marketing Site</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/onboarding"
                    className="flex items-center gap-sm px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <Store className="w-4 h-4 shrink-0" />
                    <span className="font-label text-label-lg">Shop Onboarding</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-sm px-md py-sm rounded-sm text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    <span className="font-label text-label-lg">Shop ERP Demo</span>
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="p-md border-t border-border">
          <div className="px-sm py-sm rounded-sm bg-surface-muted flex items-center justify-between gap-sm">
            <div className="flex flex-col">
              <span className="font-label text-label-md text-on-surface">MeatFlow HQ</span>
              <span className="font-label text-label-sm text-on-surface-muted">AP &amp; Telangana</span>
            </div>
            <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-success-soft text-on-success-soft">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              <span className="font-label text-label-sm">Live</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <header className="shrink-0 z-20 h-[60px] bg-surface border-b border-border px-md sm:px-lg lg:px-xl flex items-center justify-between gap-md">
          <div className="flex items-center gap-md min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-sm rounded-sm border border-border text-on-surface hover:bg-surface-muted"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-sm min-w-0">
              <span className="font-headline text-headline-sm text-on-surface truncate">MeatFlow SaaS Growth</span>
              <span className="text-border-strong">/</span>
              <span className="text-body-sm text-on-surface-muted truncate">
                Marketing CRM, Subscriptions &amp; Analytics
              </span>
            </div>
          </div>

          <div className="flex items-center gap-sm lg:gap-md shrink-0">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-xs px-md py-xs rounded-sm border border-border bg-surface text-on-surface hover:bg-surface-muted text-label-md font-label"
            >
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">Open Shop ERP</span>
              <span className="sm:hidden">ERP</span>
            </Link>
            <div className="flex items-center gap-sm pl-xs pr-sm py-xs rounded-sm border border-border">
              <div className="w-7 h-7 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                <span className="font-label text-label-md">MF</span>
              </div>
              <div className="hidden xl:flex flex-col text-left shrink-0">
                <span className="font-label text-label-md text-on-surface leading-tight">Growth Team</span>
                <span className="font-label text-label-sm text-on-surface-muted leading-tight">SaaS Admin</span>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
        <main id="overview" className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl">
          {/* Header */}
          <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">
                CRM, payments &amp; marketing analytics
              </h1>
              <p className="font-body text-body-md text-on-surface-muted">
                Track landing page demo leads, shop subscriptions, Razorpay/UPI payouts, and conversion funnel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-sm">
              <div className="inline-flex rounded-sm border border-border bg-surface p-xs gap-xs">
                {['7 days', '30 days', 'Quarter'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`px-md py-xs rounded-xs text-label-md font-label ${
                      period === p ? 'bg-primary-soft text-on-primary-soft' : 'text-on-surface-muted'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-xs px-lg py-sm rounded-sm bg-primary text-on-primary hover:bg-primary-dark"
              >
                <UserPlus className="w-4 h-4" />
                <span className="font-label text-label-lg">Add lead</span>
              </button>
            </div>
          </section>

          {/* Top 4 KPIs */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md items-stretch">
            <div className="bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface-muted">Landing Page Leads</span>
              <div>
                <div className="flex items-baseline justify-between gap-xs">
                  <p className="font-display text-display-sm text-on-surface tabular-nums">
                    {loading ? '—' : kpis.totalLeads}
                  </p>
                  <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label tabular-nums">
                    Live DB
                  </span>
                </div>
                <p className="text-label-sm text-on-surface-muted mt-xs">
                  {kpis.activeLeads} active · {kpis.trialCount} in trial
                </p>
              </div>
            </div>

            <div className="bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface-muted">Active Paid Shops</span>
              <div>
                <div className="flex items-baseline justify-between gap-xs">
                  <p className="font-display text-display-sm text-on-surface tabular-nums">
                    {loading ? '—' : kpis.activeSubscriptions}
                  </p>
                  <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label tabular-nums">
                    Active
                  </span>
                </div>
                <p className="text-label-sm text-on-surface-muted mt-xs">UPI AutoPay &amp; Bank transfers</p>
              </div>
            </div>

            <div className="bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface-muted">Monthly Recurring Revenue</span>
              <div>
                <div className="flex items-baseline justify-between gap-xs">
                  <p className="font-display text-display-sm text-primary tabular-nums">
                    {loading ? '—' : formatINR(kpis.mrr)}
                  </p>
                  <span className="px-sm py-xs rounded-full bg-success-soft text-on-success-soft text-label-sm font-label tabular-nums">
                    +16.2%
                  </span>
                </div>
                <p className="text-label-sm text-on-surface-muted mt-xs">97.4% UPI AutoPay success</p>
              </div>
            </div>

            <div className="bg-surface border border-border rounded p-lg flex flex-col justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface-muted">Lead → Paid Conversion</span>
              <div>
                <div className="flex items-baseline justify-between gap-xs">
                  <p className="font-display text-display-sm text-on-surface tabular-nums">
                    {loading ? '—' : `${kpis.conversionRate}%`}
                  </p>
                  <span className="px-sm py-xs rounded-full bg-info-soft text-on-info-soft text-label-sm font-label tabular-nums">
                    {kpis.convertedCount} converted
                  </span>
                </div>
                <p className="text-label-sm text-on-surface-muted mt-xs">Tracked from landing &amp; contact</p>
              </div>
            </div>
          </section>

          {/* Chart + Funnel */}
          <section id="funnel-section" className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-stretch">
            <article className="lg:col-span-7 bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">MRR &amp; conversion analytics</h2>
                  <p className="text-body-sm text-on-surface-muted">Monthly subscription revenue vs landing signups</p>
                </div>
                <div className="inline-flex rounded-sm border border-border bg-surface-muted p-xs gap-xs self-start">
                  <button
                    type="button"
                    onClick={() => setSeriesMode('mrr')}
                    className={`px-md py-xs rounded-xs text-label-md font-label ${
                      seriesMode === 'mrr' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-muted'
                    }`}
                  >
                    MRR (₹)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesMode('leads')}
                    className={`px-md py-xs rounded-xs text-label-md font-label ${
                      seriesMode === 'leads' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-muted'
                    }`}
                  >
                    Leads
                  </button>
                </div>
              </div>

              <div className="w-full">
                <div className="h-48 flex items-end justify-between gap-sm pt-md px-xs border-b border-border">
                  {chartSeries.values.map((v, idx) => {
                    const pct = Math.max(16, Math.round((v / maxChartVal) * 100));
                    return (
                      <div key={chartSeries.labels[idx]} className="flex-1 flex flex-col items-center justify-end h-full gap-xs group">
                        <span className="text-label-sm text-on-surface-muted opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                          {seriesMode === 'mrr' ? formatINR(v) : v}
                        </span>
                        <div
                          className="w-full max-w-[44px] rounded-t-xs bg-primary/85 group-hover:bg-primary transition-colors"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-sm pt-sm px-xs text-label-sm text-on-surface-muted tabular-nums">
                  {chartSeries.labels.map((l) => (
                    <span key={l} className="flex-1 text-center">
                      {l}
                    </span>
                  ))}
                </div>
              </div>
            </article>

            <article className="lg:col-span-5 bg-surface border border-border rounded p-xl flex flex-col justify-between gap-lg">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">Landing page conversion funnel</h2>
                <p className="text-body-sm text-on-surface-muted">
                  From marketing visit to active paid shop subscription
                </p>
              </div>
              <div className="flex flex-col gap-sm">
                <div className="flex items-center justify-between text-body-sm">
                  <span className="text-on-surface">1. Marketing Page Visitors</span>
                  <span className="font-medium text-on-surface tabular-nums">4,820 (100%)</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-muted overflow-hidden">
                  <div className="bg-info h-full w-full" />
                </div>

                <div className="flex items-center justify-between text-body-sm mt-xs">
                  <span className="text-on-surface">2. Demo / Free Trial Leads</span>
                  <span className="font-medium text-on-surface tabular-nums">{kpis.totalLeads} captured</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-muted overflow-hidden">
                  <div className="bg-primary h-full" style={{ width: '52%' }} />
                </div>

                <div className="flex items-center justify-between text-body-sm mt-xs">
                  <span className="text-on-surface">3. Trial Active</span>
                  <span className="font-medium text-on-surface tabular-nums">{kpis.trialCount} shops</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-muted overflow-hidden">
                  <div className="bg-primary h-full" style={{ width: '36%' }} />
                </div>

                <div className="flex items-center justify-between text-body-sm mt-xs">
                  <span className="text-on-surface">4. Converted to Paid Plan</span>
                  <span className="font-medium text-on-success-soft tabular-nums">
                    {kpis.convertedCount} ({kpis.conversionRate}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-muted overflow-hidden">
                  <div className="bg-success h-full" style={{ width: '25%' }} />
                </div>
              </div>
            </article>
          </section>

          {/* Leads Table & Subscriptions */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
            <article id="leads-section" className="lg:col-span-7 bg-surface border border-border rounded overflow-hidden">
              <div className="px-xl py-lg border-b border-border flex items-center justify-between gap-md">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Landing page leads &amp; demo requests
                  </h2>
                  <p className="text-body-sm text-on-surface-muted">
                    Live demo requests submitted from Landing &amp; Contact pages
                  </p>
                </div>
                <span className="px-sm py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-sm font-label tabular-nums">
                  {leads.length} total
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-muted border-b border-border">
                    <tr>
                      <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Shop &amp; Owner</th>
                      <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Source</th>
                      <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Plan</th>
                      <th className="px-lg py-md text-label-md font-label text-on-surface-muted">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-body-sm">
                    {leads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-surface-muted/50">
                        <td className="px-lg py-md">
                          <p className="font-medium text-on-surface">{lead.shop_name}</p>
                          <p className="text-label-sm text-on-surface-muted tabular-nums">
                            {lead.owner_name} · {lead.mobile} {lead.city ? `· ${lead.city}` : ''}
                          </p>
                        </td>
                        <td className="px-lg py-md text-on-surface-muted">{lead.source}</td>
                        <td className="px-lg py-md text-on-surface">{lead.plan_interest}</td>
                        <td className="px-lg py-md">
                          <select
                            aria-label={`Status for ${lead.shop_name}`}
                            value={lead.status}
                            onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                            className={`px-sm py-xs rounded-full text-label-sm font-label border-0 cursor-pointer ${
                              STATUS_BADGE[lead.status] || 'bg-surface-muted text-on-surface'
                            }`}
                          >
                            {LEAD_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article id="payments-section" className="lg:col-span-5 bg-surface border border-border rounded overflow-hidden">
              <div className="px-xl py-lg border-b border-border flex items-center justify-between gap-md">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">Shop subscriptions</h2>
                  <p className="text-body-sm text-on-surface-muted">Active Razorpay / UPI AutoPay accounts</p>
                </div>
              </div>
              <div className="divide-y divide-border">
                {subscriptions.map((sub) => (
                  <div key={sub.id} className="px-xl py-md flex items-center justify-between gap-md">
                    <div className="min-w-0">
                      <p className="text-label-lg font-label text-on-surface truncate">{sub.shop_name}</p>
                      <p className="text-label-sm text-on-surface-muted">
                        {sub.plan} ({sub.cycle}) · {sub.payment_method}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-label-lg font-label text-on-surface tabular-nums">
                        {formatINR(sub.amount)}
                      </p>
                      <span
                        className={`inline-block px-sm py-0.5 rounded-full text-label-sm font-label ${
                          sub.status === 'Active'
                            ? 'bg-success-soft text-on-success-soft'
                            : 'bg-warning-soft text-on-warning-soft'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </main>
        </div>
      </div>

      {/* Add Lead Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl shadow-xl flex flex-col gap-md">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-md text-on-surface">Add new shop lead</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-xs rounded-sm text-on-surface-muted hover:bg-surface-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddLead} className="flex flex-col gap-sm">
              <input
                type="text"
                required
                placeholder="Shop name"
                value={newLead.shopName}
                onChange={(e) => setNewLead((f) => ({ ...f, shopName: e.target.value }))}
                className="px-md py-sm rounded-sm border border-border text-body-md"
              />
              <input
                type="text"
                required
                placeholder="Owner name"
                value={newLead.ownerName}
                onChange={(e) => setNewLead((f) => ({ ...f, ownerName: e.target.value }))}
                className="px-md py-sm rounded-sm border border-border text-body-md"
              />
              <input
                type="tel"
                required
                placeholder="Mobile number"
                value={newLead.mobile}
                onChange={(e) => setNewLead((f) => ({ ...f, mobile: e.target.value }))}
                className="px-md py-sm rounded-sm border border-border text-body-md tabular-nums"
              />
              <input
                type="text"
                placeholder="City / District"
                value={newLead.city}
                onChange={(e) => setNewLead((f) => ({ ...f, city: e.target.value }))}
                className="px-md py-sm rounded-sm border border-border text-body-md"
              />
              <select
                value={newLead.planInterest}
                onChange={(e) => setNewLead((f) => ({ ...f, planInterest: e.target.value }))}
                className="px-md py-sm rounded-sm border border-border text-body-md"
              >
                <option value="Starter Shop">Starter Shop</option>
                <option value="Growth ERP">Growth ERP</option>
                <option value="Enterprise">Enterprise</option>
              </select>
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-lg py-sm rounded-sm border border-border text-label-md font-label"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
                >
                  {saving ? 'Saving...' : 'Save Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-lg right-lg z-50 bg-on-surface text-surface px-lg py-md rounded-sm shadow-lg text-body-sm">
          {toast}
        </div>
      )}
    </div>
  );
}
