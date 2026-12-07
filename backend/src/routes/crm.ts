import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { uid } from '../lib/sequences';

export const crmRoutes = new OpenAPIHono<AppBindings>();

const demoRequestSchema = z.object({
  shopName: z.string().min(1),
  ownerName: z.string().min(1).default('Shop Owner'),
  mobile: z.string().min(6),
  email: z.string().default(''),
  city: z.string().default(''),
  district: z.string().default(''),
  source: z.string().default('Landing Page'),
  planInterest: z.string().default('Growth ERP'),
  notes: z.string().default(''),
});

const publicDemoRoute = createRoute({
  method: 'post',
  path: '/public/demo-requests',
  tags: ['Marketing & CRM'],
  request: {
    body: {
      content: {
        'application/json': { schema: demoRequestSchema },
      },
    },
  },
  responses: { 201: { description: 'Demo request recorded' } },
});

crmRoutes.openapi(publicDemoRoute, async (c) => {
  const body = c.req.valid('json');
  const id = uid('lead');
  await c.env.DB.prepare(
    `INSERT INTO demo_leads (id, shop_name, owner_name, mobile, email, city, district, source, plan_interest, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', ?)`
  )
    .bind(
      id,
      body.shopName.trim(),
      body.ownerName.trim(),
      body.mobile.trim(),
      body.email.trim(),
      body.city.trim(),
      body.district.trim(),
      body.source.trim(),
      body.planInterest.trim(),
      body.notes.trim()
    )
    .run();

  const lead = await c.env.DB.prepare('SELECT * FROM demo_leads WHERE id = ?').bind(id).first();
  return c.json({ ok: true, lead }, 201);
});

crmRoutes.get('/crm/overview', async (c) => {
  const leadsRes = await c.env.DB.prepare(
    'SELECT * FROM demo_leads ORDER BY created_at DESC, id DESC'
  ).all<Record<string, unknown>>();
  const subsRes = await c.env.DB.prepare(
    'SELECT * FROM saas_subscriptions ORDER BY created_at DESC, id DESC'
  ).all<Record<string, unknown>>();

  const leads = leadsRes.results || [];
  const subscriptions = subsRes.results || [];

  const activeSubs = subscriptions.filter((s) => s.status === 'Active');
  const mrr = activeSubs.reduce((acc, s) => {
    const amt = Number(s.amount || 0);
    return acc + (s.cycle === 'Annual' ? Math.round(amt / 12) : amt);
  }, 0);

  const convertedCount = leads.filter((l) => l.status === 'Converted').length;
  const trialCount = leads.filter((l) => l.status === 'Trial Active').length;
  const conversionRate = leads.length > 0 ? Math.round((convertedCount / leads.length) * 1000) / 10 : 0;

  return c.json({
    kpis: {
      totalLeads: leads.length,
      activeLeads: leads.filter((l) => l.status !== 'Converted' && l.status !== 'Lost').length,
      activeSubscriptions: activeSubs.length,
      mrr,
      trialCount,
      convertedCount,
      conversionRate,
    },
    series: {
      mrr: {
        labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        values: [342000, 389000, 428000, 476000, 524000, Math.max(591680, mrr)],
      },
      leads: {
        labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        values: [68, 84, 96, 112, 128, Math.max(142, leads.length)],
      },
    },
    leads,
    subscriptions,
  });
});

crmRoutes.post('/crm/leads', async (c) => {
  const raw = await c.req.json<Record<string, unknown>>();
  const parsed = demoRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: 'Invalid lead payload', details: parsed.error.flatten() }, 400);
  }
  const body = parsed.data;
  const id = uid('lead');
  const status = typeof raw.status === 'string' && raw.status.trim() ? raw.status.trim() : 'New';

  await c.env.DB.prepare(
    `INSERT INTO demo_leads (id, shop_name, owner_name, mobile, email, city, district, source, plan_interest, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      body.shopName.trim(),
      body.ownerName.trim(),
      body.mobile.trim(),
      body.email.trim(),
      body.city.trim(),
      body.district.trim(),
      body.source.trim(),
      body.planInterest.trim(),
      status,
      body.notes.trim()
    )
    .run();

  const lead = await c.env.DB.prepare('SELECT * FROM demo_leads WHERE id = ?').bind(id).first();
  return c.json({ ok: true, lead }, 201);
});

crmRoutes.patch('/crm/leads/:id', async (c) => {
  const id = c.req.param('id');
  const { status, notes } = await c.req.json<{ status?: string; notes?: string }>();
  const existing = await c.env.DB.prepare('SELECT * FROM demo_leads WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!existing) {
    return c.json({ error: 'Lead not found' }, 404);
  }

  const nextStatus = status?.trim() || String(existing.status);
  const nextNotes = notes !== undefined ? notes.trim() : String(existing.notes || '');
  await c.env.DB.prepare('UPDATE demo_leads SET status = ?, notes = ? WHERE id = ?')
    .bind(nextStatus, nextNotes, id)
    .run();

  const lead = await c.env.DB.prepare('SELECT * FROM demo_leads WHERE id = ?').bind(id).first();
  return c.json({ ok: true, lead });
});

crmRoutes.post('/crm/subscriptions', async (c) => {
  const body = await c.req.json<{
    shopName: string;
    district?: string;
    plan?: string;
    amount?: number;
    cycle?: string;
    paymentMethod?: string;
  }>();
  if (!body.shopName?.trim()) {
    return c.json({ error: 'Shop name is required' }, 400);
  }
  const id = uid('sub');
  await c.env.DB.prepare(
    `INSERT INTO saas_subscriptions (id, shop_name, district, plan, amount, cycle, payment_method, status, next_billing_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', '03 Jan 2027')`
  )
    .bind(
      id,
      body.shopName.trim(),
      (body.district || 'NTR District').trim(),
      (body.plan || 'Growth ERP').trim(),
      Number(body.amount || 1999),
      (body.cycle || 'Monthly').trim(),
      (body.paymentMethod || 'UPI AutoPay').trim()
    )
    .run();

  const subscription = await c.env.DB.prepare('SELECT * FROM saas_subscriptions WHERE id = ?').bind(id).first();
  return c.json({ ok: true, subscription }, 201);
});
