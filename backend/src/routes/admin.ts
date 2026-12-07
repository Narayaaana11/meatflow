import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import { hashPassword } from '../lib/crypto';
import { formatNowIST } from '../lib/datetime';
import { uid } from '../lib/sequences';
import { loadShopBootstrap } from '../lib/shopState';
import { ROLE_COLUMN_MAP, normalizeRole, requireAdminRole, requireAuth } from '../middleware/auth';

export const adminRoutes = new OpenAPIHono<AppBindings>();
adminRoutes.use('/notifications/*', requireAuth);
adminRoutes.use('/permissions/*', requireAuth, requireAdminRole);
adminRoutes.use('/staff/*', requireAuth, requireAdminRole);

adminRoutes.post('/notifications/read-all', async (c) => {
  const auth = c.get('auth');
  await c.env.DB.prepare('UPDATE notifications SET read = 1 WHERE shop_id = ?').bind(auth.shopId).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

adminRoutes.patch('/permissions/:key', async (c) => {
  const auth = c.get('auth');
  const key = c.req.param('key');
  const { role } = await c.req.json<{ role: string }>();
  const normalized = normalizeRole(role);

  if (normalized === 'Owner') {
    return c.json({ error: 'Owner permissions cannot be modified' }, 400);
  }
  const col = ROLE_COLUMN_MAP[normalized];
  if (!col) {
    return c.json({ error: 'Unknown role' }, 400);
  }

  const row = await c.env.DB.prepare(`SELECT ${col} as val FROM permissions WHERE shop_id = ? AND key = ?`)
    .bind(auth.shopId, key)
    .first<{ val: number }>();

  if (!row) {
    return c.json({ error: 'Permission not found' }, 404);
  }

  const nextVal = row.val ? 0 : 1;
  await c.env.DB.prepare(`UPDATE permissions SET ${col} = ? WHERE shop_id = ? AND key = ?`)
    .bind(nextVal, auth.shopId, key)
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

const inviteStaffRoute = createRoute({
  method: 'post',
  path: '/staff/invite',
  tags: ['Staff'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            name: z.string().min(1),
            mobile: z.string().min(4),
            email: z.string().default(''),
            role: z.string().default('Cashier'),
            password: z.string().min(4).default('meatflow2026'),
          }),
        },
      },
    },
  },
  responses: { 201: { description: 'Staff member invited' } },
});

adminRoutes.openapi(inviteStaffRoute, async (c) => {
  const auth = c.get('auth');
  const body = c.req.valid('json');
  const normalizedRole = normalizeRole(body.role);
  const { hash, salt } = await hashPassword(body.password);
  const id = uid('usr');

  const existingDup = await c.env.DB.prepare(
    "SELECT id FROM users WHERE shop_id = ? AND LOWER(REPLACE(mobile, ' ', '')) = LOWER(REPLACE(?, ' ', ''))"
  )
    .bind(auth.shopId, body.mobile)
    .first();
  if (existingDup) {
    return c.json({ error: 'A staff member with this mobile number already exists in your shop' }, 409);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(id, auth.shopId, body.name, body.mobile, body.email, normalizedRole, hash, salt),
    c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)').bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `invited ${body.name} as ${normalizedRole}`,
      formatNowIST()
    ),
  ]);

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});

adminRoutes.patch('/staff/:id', async (c) => {
  const auth = c.get('auth');
  const staffId = c.req.param('id');
  const body = await c.req.json<{ role?: string; isActive?: boolean; password?: string }>();

  const target = await c.env.DB.prepare('SELECT id, name, role, is_active FROM users WHERE shop_id = ? AND id = ?')
    .bind(auth.shopId, staffId)
    .first<{ id: string; name: string; role: string; is_active: number }>();

  if (!target) return c.json({ error: 'Staff member not found' }, 404);
  if (target.role === 'Owner' && (body.isActive === false || (body.role && body.role !== 'Owner'))) {
    return c.json({ error: 'Owner account cannot be deactivated or demoted' }, 400);
  }
  if (auth.role !== 'Owner' && (target.role === 'Admin' || staffId === auth.userId)) {
    return c.json({ error: 'Only the shop Owner can modify Admin accounts or your own account' }, 403);
  }

  const nextRole = body.role ? normalizeRole(body.role) : target.role;
  const nextActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : target.is_active;

  if (body.password && body.password.length >= 4) {
    const { hash, salt } = await hashPassword(body.password);
    await c.env.DB.prepare(
      'UPDATE users SET role = ?, is_active = ?, password_hash = ?, password_salt = ? WHERE shop_id = ? AND id = ?'
    )
      .bind(nextRole, nextActive, hash, salt, auth.shopId, staffId)
      .run();
  } else {
    await c.env.DB.prepare('UPDATE users SET role = ?, is_active = ? WHERE shop_id = ? AND id = ?')
      .bind(nextRole, nextActive, auth.shopId, staffId)
      .run();
  }

  if (nextActive === 0) {
    await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE shop_id = ? AND user_id = ?")
      .bind(auth.shopId, staffId)
      .run();
  }

  await c.env.DB.prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
    .bind(
      auth.shopId,
      uid('log'),
      `${auth.name} (${auth.role})`,
      `updated staff account ${target.name} (${nextRole}, ${nextActive ? 'active' : 'disabled'})`,
      formatNowIST()
    )
    .run();

  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
