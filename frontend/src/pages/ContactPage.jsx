import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import MarketingLayout from '../components/MarketingLayout';
import { marketingApi } from '../api/client';

export default function ContactPage() {
  const [form, setForm] = useState({
    shopName: '',
    ownerName: '',
    mobile: '',
    email: '',
    city: '',
    planInterest: 'Growth ERP',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedLead, setSubmittedLead] = useState(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await marketingApi.submitDemoRequest({
        ...form,
        district: form.city,
        source: 'Contact Form',
      });
      setSubmittedLead(res.lead);
    } catch (err) {
      setError(err.message || 'Could not submit inquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MarketingLayout>
      <section className="bg-surface border-b border-border py-2xl px-lg lg:px-2xl">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-2xl items-start">
          <div className="lg:col-span-5 flex flex-col gap-lg">
            <span className="px-md py-xs rounded-full bg-primary-soft text-on-primary-soft text-label-md font-label self-start">
              Contact &amp; Live Demo
            </span>
            <h1 className="font-display text-display-sm text-on-surface">
              Talk to our Vijayawada onboarding team
            </h1>
            <p className="text-body-md text-on-surface-muted">
              Schedule an in-shop or video walkthrough of MeatFlow POS billing, thermal receipt printing, and daily
              Chicken Prices API sync.
            </p>

            <div className="flex flex-col gap-md pt-md border-t border-border">
              <div className="flex items-start gap-md">
                <div className="w-9 h-9 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-label-lg font-label text-on-surface">Vijayawada Office</p>
                  <p className="text-body-sm text-on-surface-muted">
                    42-1-18, Benz Circle Main Road, NTR District, Vijayawada, AP 520010
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-md">
                <div className="w-9 h-9 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-label-lg font-label text-on-surface">Sales &amp; Onboarding Support</p>
                  <p className="text-body-sm text-on-surface-muted tabular-nums">+91 98480 22334 (Mon–Sat, 7 AM – 8 PM)</p>
                </div>
              </div>
              <div className="flex items-start gap-md">
                <div className="w-9 h-9 rounded-sm bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-label-lg font-label text-on-surface">Email</p>
                  <p className="text-body-sm text-on-surface-muted">hello@meatflow.in</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-background border border-border rounded-md p-xl">
            {submittedLead ? (
              <div className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <div className="w-10 h-10 rounded-full bg-success-soft text-on-success-soft flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Demo request saved for {submittedLead.shop_name}
                </h2>
                <p className="text-body-sm text-on-surface-muted">
                  Lead ID <span className="font-mono">{submittedLead.id}</span> has been added to the SaaS CRM
                  pipeline. Our team will reach out on <strong>{submittedLead.mobile}</strong>.
                </p>
                <div className="flex flex-wrap gap-sm pt-sm">
                  <Link
                    to="/crm-analytics"
                    className="px-lg py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
                  >
                    Open CRM &amp; Analytics
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedLead(null);
                      setForm({
                        shopName: '',
                        ownerName: '',
                        mobile: '',
                        email: '',
                        city: '',
                        planInterest: 'Growth ERP',
                        notes: '',
                      });
                    }}
                    className="px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-md font-label hover:bg-surface-muted"
                  >
                    Submit another inquiry
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
                <h2 className="font-headline text-headline-md text-on-surface">Request a live demo</h2>
                {error && (
                  <div className="p-sm rounded-sm bg-danger-soft text-on-danger-soft text-body-sm">{error}</div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-md font-label text-on-surface">Shop / Business name</span>
                    <input
                      type="text"
                      required
                      value={form.shopName}
                      onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
                      placeholder="e.g. Sri Sai Chicken Center"
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-md font-label text-on-surface">Owner name</span>
                    <input
                      type="text"
                      required
                      value={form.ownerName}
                      onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                      placeholder="Your full name"
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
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
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-md font-label text-on-surface">Email (optional)</span>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="owner@shop.in"
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-md font-label text-on-surface">City / District</span>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                      placeholder="Vijayawada, Guntur, Eluru..."
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-md font-label text-on-surface">Plan interest</span>
                    <select
                      value={form.planInterest}
                      onChange={(e) => setForm((f) => ({ ...f, planInterest: e.target.value }))}
                      className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
                    >
                      <option value="Starter Shop">Starter Shop (₹999/mo)</option>
                      <option value="Growth ERP">Growth ERP (₹1,999/mo)</option>
                      <option value="Enterprise">Enterprise (₹3,999/mo)</option>
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md font-label text-on-surface">Requirements / Notes</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Number of counters, thermal printer setup, wholesale hotel billing..."
                    className="px-md py-sm rounded-sm border border-border bg-background text-body-md"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-xl py-md rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark disabled:opacity-60 self-start"
                >
                  {submitting ? 'Sending...' : 'Book Live Demo'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
