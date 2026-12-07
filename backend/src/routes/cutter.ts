import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { formatNowIST } from '../lib/datetime';
import { loadShopBootstrap } from '../lib/shopState';
import { requireAuth } from '../middleware/auth';

export const cutterRoutes = new OpenAPIHono<AppBindings>();
cutterRoutes.use('/cutter/*', requireAuth);

interface CutterTokenRow {
  id: string;
  shop_id: string;
  branch: string;
  token_code: string;
  pickup_secret: string;
  invoice_id: string;
  txn_id: string;
  payment_intent_id: string | null;
  customer_name: string;
  items_json: string;
  total_amount: number;
  payment_mode: string;
  cutter_status: string;
  called_at: string | null;
  handed_over_at: string | null;
  handed_over_by: string | null;
  created_at: string;
}

function mapToken(r: CutterTokenRow) {
  return {
    id: r.id,
    branch: r.branch,
    tokenCode: r.token_code,
    pickupSecret: r.pickup_secret,
    pickupQrPayload: `MEATFLOW:PICKUP:${r.id}:${r.token_code}:${r.pickup_secret}`,
    invoiceId: r.invoice_id,
    txnId: r.txn_id,
    paymentIntentId: r.payment_intent_id,
    customerName: r.customer_name,
    items: JSON.parse(r.items_json || '[]'),
    totalAmount: Number(r.total_amount || 0),
    paymentMode: r.payment_mode,
    cutterStatus: r.cutter_status,
    calledAt: r.called_at,
    handedOverAt: r.handed_over_at,
    handedOverBy: r.handed_over_by,
    createdAt: r.created_at,
  };
}

cutterRoutes.get('/cutter/tokens', async (c) => {
  const auth = c.get('auth');
  const res = await c.env.DB.prepare(
    'SELECT * FROM cutter_tokens WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100'
  )
    .bind(auth.shopId)
    .all<CutterTokenRow>();

  return c.json({ cutterTokens: res.results.map(mapToken) });
});

const updateStatusRoute = createRoute({
  method: 'patch',
  path: '/cutter/tokens/:id/status',
  tags: ['Cutter Queue'],
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            status: z.enum(['QUEUED', 'CUTTING', 'READY', 'CANCELLED']),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Cutter token status updated' },
    404: { description: 'Token not found' },
  },
});

cutterRoutes.openapi(updateStatusRoute, async (c) => {
  const auth = c.get('auth');
  const { id } = c.req.valid('param');
  const { status } = c.req.valid('json');

  const existing = await c.env.DB.prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, id)
    .first<CutterTokenRow>();
  if (!existing) return c.json({ error: 'Token not found' }, 404);
  if (existing.cutter_status === 'HANDED_OVER') {
    return c.json({ error: 'Token already handed over to customer' }, 409);
  }

  const calledAt = status === 'READY' ? new Date().toISOString() : existing.called_at;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE cutter_tokens SET cutter_status = ?, called_at = ? WHERE shop_id = ? AND id = ?').bind(
      status,
      calledAt,
      auth.shopId,
      id
    ),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      `log-${Date.now()}`,
      `${auth.name} (${auth.role})`,
      status === 'READY'
        ? `called token ${existing.token_code} ready for pickup`
        : `updated token ${existing.token_code} to ${status}`,
      formatNowIST()
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, status, bootstrap }, 200);
});

const verifyExchangeRoute = createRoute({
  method: 'post',
  path: '/cutter/tokens/verify-exchange',
  tags: ['Cutter Queue'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            qrPayload: z.string().optional(),
            tokenCode: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'QR bill verified and order handed over' },
    404: { description: 'Token not found' },
    409: { description: 'Already handed over' },
  },
});

cutterRoutes.openapi(verifyExchangeRoute, async (c) => {
  const auth = c.get('auth');
  const { qrPayload, tokenCode } = c.req.valid('json');
  const rawInput = (qrPayload || tokenCode || '').trim();
  if (!rawInput) {
    return c.json({ error: 'Scan a pickup QR code or enter a Token ID (e.g. TOK-001)' }, 400);
  }

  let row: CutterTokenRow | null = null;
  if (rawInput.startsWith('MEATFLOW:PICKUP:')) {
    const parts = rawInput.split(':');
    // MEATFLOW:PICKUP:<tokenId>:<tokenCode>:<pickupSecret>
    const [, , tokenId, , secret] = parts;
    row = await c.env.DB.prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
      .bind(auth.shopId, tokenId || '')
      .first<CutterTokenRow>();
    if (!row || row.pickup_secret !== secret) {
      return c.json({ error: 'Invalid or tampered pickup QR bill' }, 404);
    }
  } else {
    const norm = rawInput.replace(/^#/, '').toUpperCase();
    row = await c.env.DB.prepare(
      'SELECT * FROM cutter_tokens WHERE shop_id = ? AND (UPPER(token_code) = ? OR UPPER(invoice_id) = ?)'
    )
      .bind(auth.shopId, norm, norm)
      .first<CutterTokenRow>();
    if (!row) {
      return c.json({ error: `No paid order found for "${rawInput}"` }, 404);
    }
  }

  if (row.cutter_status === 'HANDED_OVER') {
    return c.json(
      {
        error: `${row.token_code} was already handed over to ${row.customer_name} by ${row.handed_over_by || 'staff'}`,
        code: 'ALREADY_HANDED_OVER',
        token: mapToken(row),
      },
      409
    );
  }
  if (row.cutter_status === 'CANCELLED') {
    return c.json({ error: `${row.token_code} was cancelled/refunded` }, 400);
  }

  const handedOverAt = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE cutter_tokens SET cutter_status = 'HANDED_OVER', handed_over_at = ?, handed_over_by = ? WHERE shop_id = ? AND id = ?"
    ).bind(handedOverAt, auth.name, auth.shopId, row.id),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      `log-${Date.now()}`,
      `${auth.name} (${auth.role})`,
      `verified QR bill & handed over ${row.token_code} (${row.invoice_id})`,
      formatNowIST()
    ),
  ]);

  const [updated, bootstrap] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?')
      .bind(auth.shopId, row.id)
      .first<CutterTokenRow>(),
    loadShopBootstrap(c.env.DB, auth.shopId),
  ]);

  return c.json({ ok: true, token: mapToken(updated!), bootstrap }, 200);
});
