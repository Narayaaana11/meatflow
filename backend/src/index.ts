import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import type { AppBindings } from './types';
import { adminRoutes } from './routes/admin';
import { analyticsRoutes } from './routes/analytics';
import { authRoutes } from './routes/auth';
import { bootstrapRoutes } from './routes/bootstrap';
import { crmRoutes } from './routes/crm';
import { cutterRoutes } from './routes/cutter';
import { inventoryRoutes } from './routes/inventory';
import { onboardingRoutes } from './routes/onboarding';
import { ordersRoutes } from './routes/orders';
import { partiesRoutes, syncShopMarketRates } from './routes/parties';
import { paymentRoutes } from './routes/payments';
import { posRoutes } from './routes/pos';

export function createApp() {
  const app = new OpenAPIHono<AppBindings>();

  app.use('/api/*', async (c, next) => {
    const allowed = (c.env.ALLOWED_ORIGINS || '*').trim();
    const middleware = cors({
      origin: allowed === '*' ? '*' : allowed.split(',').map((o) => o.trim()),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Client-Platform'],
      exposeHeaders: ['Content-Length'],
      maxAge: 86400,
    });
    return middleware(c, next);
  });

  app.onError((err, c) => {
    console.error('[MeatFlow API Error]', err);
    return c.json(
      {
        error: err.message || 'Internal Server Error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  });

  app.get('/api/v1/health', async (c) => {
    try {
      await c.env.DB.prepare('SELECT 1').first();
      return c.json({ status: 'ok', service: 'meatflow-solo-backend', db: 'connected' });
    } catch (err) {
      return c.json(
        { status: 'degraded', service: 'meatflow-solo-backend', db: 'error', message: String(err) },
        503
      );
    }
  });

  app.doc('/api/v1/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'MeatFlow ERP + Smart POS Solo API',
      version: '1.0.0',
      description:
        'Single Cloudflare Workers + D1 backend powering Web, Desktop, Android, and Tablet MeatFlow clients.',
    },
  });

  app.route('/api/v1/auth', authRoutes);
  app.route('/api/v1', onboardingRoutes);
  app.route('/api/v1', bootstrapRoutes);
  app.route('/api/v1', analyticsRoutes);
  app.route('/api/v1', paymentRoutes);
  app.route('/api/v1', cutterRoutes);
  app.route('/api/v1', posRoutes);
  app.route('/api/v1', inventoryRoutes);
  app.route('/api/v1', ordersRoutes);
  app.route('/api/v1', partiesRoutes);
  app.route('/api/v1', adminRoutes);
  app.route('/api/v1', crmRoutes);

  app.notFound(async (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'API route not found', code: 'NOT_FOUND' }, 404);
    }
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not Found', 404);
  });

  return app;
}

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: AppBindings['Bindings']) {
    try {
      const shops = await env.DB.prepare('SELECT id FROM shops').all<{ id: string }>();
      for (const s of shops.results) {
        await syncShopMarketRates(env.DB, s.id, { feedUrl: env.MARKET_RATE_FEED_URL }).catch(() => {});
      }
    } catch (err) {
      console.error('[MeatFlow Cron Error]', err);
    }
  },
};
