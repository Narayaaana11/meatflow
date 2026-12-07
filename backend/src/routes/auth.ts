import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '../types';
import {
  generateRandomToken,
  getJwtSecret,
  sha256Hex,
  signJwt,
  verifyPassword,
} from '../lib/crypto';
import { DEMO_SHOP_ID } from '../lib/seedData';
import { mapShopRow, type ShopRow } from '../lib/shopState';
import { getRolePermissionsMap, normalizeRole, requireAuth } from '../middleware/auth';

export const authRoutes = new OpenAPIHono<AppBindings>();

interface UserRow {
  id: string;
  shop_id: string;
  name: string;
  mobile: string;
  email: string;
  role: string;
  password_hash: string;
  password_salt: string;
  is_active: number;
}

const AuthUserSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  name: z.string(),
  mobile: z.string(),
  email: z.string(),
  role: z.string(),
});

const TokenResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number(),
  user: AuthUserSchema,
  shop: z.any(),
});

export async function issueSessionTokens(
  db: D1Database,
  env: { JWT_SECRET?: string; ENVIRONMENT?: string },
  user: UserRow,
  shopRow: ShopRow,
  platform = 'web',
  deviceName = ''
) {
  const normalizedRole = normalizeRole(user.role);
  const accessToken = await signJwt(
    {
      sub: user.id,
      shopId: user.shop_id,
      name: user.name,
      role: normalizedRole,
      mobile: user.mobile,
      platform,
    },
    getJwtSecret(env),
    3600
  );

  const refreshToken = generateRandomToken();
  const refreshHash = await sha256Hex(refreshToken);
  const sessionId = `sess-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, shop_id, refresh_token_hash, platform, device_name, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(sessionId, user.id, user.shop_id, refreshHash, platform, deviceName, expiresAt)
    .run();

  const permissionsMap = await getRolePermissionsMap(db, user.shop_id, normalizedRole);

  return {
    accessToken,
    refreshToken,
    expiresIn: 3600,
    user: {
      id: user.id,
      shopId: user.shop_id,
      name: user.name,
      mobile: user.mobile,
      email: user.email,
      role: normalizedRole,
      permissions: permissionsMap,
    },
    shop: mapShopRow(shopRow),
  };
}

function normalizePhone(input: string): string {
  return input.replace(/\s+/g, '').trim().toLowerCase();
}

const loginRoute = createRoute({
  method: 'post',
  path: '/login',
  tags: ['Auth'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            identifier: z.string().optional(),
            password: z.string().optional(),
            demoRole: z.string().optional(),
            platform: z.enum(['web', 'desktop', 'android', 'tablet']).default('web'),
            deviceName: z.string().default(''),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Authenticated session',
      content: { 'application/json': { schema: TokenResponseSchema } },
    },
    401: { description: 'Invalid credentials' },
  },
});

authRoutes.openapi(loginRoute, async (c) => {
  const body = c.req.valid('json');
  const db = c.env.DB;
  let user: UserRow | null = null;

  if (body.demoRole && c.env.ENVIRONMENT !== 'production') {
    const roleCandidates =
      body.demoRole === 'POS Cashier' || body.demoRole === 'Cashier'
        ? ['Cashier', 'POS Cashier']
        : [body.demoRole];
    user = await db
      .prepare('SELECT * FROM users WHERE shop_id = ? AND role IN (?, ?) AND is_active = 1 LIMIT 1')
      .bind(DEMO_SHOP_ID, roleCandidates[0], roleCandidates[1] || roleCandidates[0])
      .first<UserRow>();
  } else if (body.identifier && body.password) {
    const norm = normalizePhone(body.identifier);
    const candidates = await db
      .prepare(
        `SELECT * FROM users
         WHERE is_active = 1
           AND (LOWER(REPLACE(mobile, ' ', '')) = ? OR LOWER(email) = ?)
         ORDER BY created_at DESC`
      )
      .bind(norm, norm)
      .all<UserRow>();

    for (const candidate of candidates.results) {
      if (await verifyPassword(body.password, candidate.password_hash, candidate.password_salt)) {
        user = candidate;
        break;
      }
    }

    if (!user) {
      return c.json({ error: 'Invalid mobile/email or password' }, 401);
    }
  } else {
    return c.json({ error: 'Provide identifier & password or demoRole' }, 401);
  }

  if (!user) {
    return c.json({ error: 'User not found' }, 401);
  }

  const shopRow = await db.prepare('SELECT * FROM shops WHERE id = ?').bind(user.shop_id).first<ShopRow>();
  if (!shopRow) {
    return c.json({ error: 'Shop not found' }, 401);
  }

  const tokens = await issueSessionTokens(db, c.env, user, shopRow, body.platform, body.deviceName);
  return c.json(tokens, 200);
});

const otpSendRoute = createRoute({
  method: 'post',
  path: '/otp/send',
  tags: ['Auth'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            mobile: z.string().min(4),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'OTP sent' },
  },
});

authRoutes.openapi(otpSendRoute, async (c) => {
  const { mobile } = c.req.valid('json');
  const isDev = c.env.ENVIRONMENT !== 'production';
  const testCode = c.env.DEMO_OTP_CODE || '4829';
  return c.json(
    {
      sent: true,
      mobile,
      message: isDev ? `Demo OTP ${testCode} ready for ${mobile}` : `OTP sent to ${mobile}`,
      ...(isDev ? { devOtp: testCode } : {}),
    },
    200
  );
});

const otpVerifyRoute = createRoute({
  method: 'post',
  path: '/otp/verify',
  tags: ['Auth'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            mobile: z.string().min(4),
            otp: z.string().min(4),
            demoRole: z.string().optional(),
            platform: z.enum(['web', 'desktop', 'android', 'tablet']).default('web'),
            deviceName: z.string().default(''),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'OTP verified' },
    401: { description: 'Invalid OTP' },
  },
});

authRoutes.openapi(otpVerifyRoute, async (c) => {
  const body = c.req.valid('json');
  const expectedOtp = c.env.DEMO_OTP_CODE || '4829';
  if (c.env.ENVIRONMENT === 'production') {
    return c.json({ error: 'SMS OTP verification requires production SMS provider setup' }, 401);
  }
  if (body.otp.trim() !== expectedOtp) {
    return c.json({ error: 'Invalid OTP code' }, 401);
  }

  const norm = normalizePhone(body.mobile);
  let user = await c.env.DB.prepare(
    `SELECT * FROM users WHERE is_active = 1 AND LOWER(REPLACE(mobile, ' ', '')) = ? ORDER BY created_at DESC LIMIT 1`
  )
    .bind(norm)
    .first<UserRow>();

  if (!user && body.demoRole) {
    const roleCandidates =
      body.demoRole === 'POS Cashier' || body.demoRole === 'Cashier'
        ? ['Cashier', 'POS Cashier']
        : [body.demoRole];
    user = await c.env.DB.prepare(
      'SELECT * FROM users WHERE shop_id = ? AND role IN (?, ?) AND is_active = 1 LIMIT 1'
    )
      .bind(DEMO_SHOP_ID, roleCandidates[0], roleCandidates[1] || roleCandidates[0])
      .first<UserRow>();
  }

  if (!user) {
    return c.json({ error: 'No active account found for that mobile number' }, 401);
  }

  const shopRow = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(user.shop_id).first<ShopRow>();
  if (!shopRow) {
    return c.json({ error: 'Shop not found' }, 401);
  }

  const tokens = await issueSessionTokens(c.env.DB, c.env, user, shopRow, body.platform, body.deviceName);
  return c.json(tokens, 200);
});

const refreshRoute = createRoute({
  method: 'post',
  path: '/refresh',
  tags: ['Auth'],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            refreshToken: z.string().min(10),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Refreshed session' },
    401: { description: 'Invalid refresh token' },
  },
});

authRoutes.openapi(refreshRoute, async (c) => {
  const { refreshToken } = c.req.valid('json');
  const refreshHash = await sha256Hex(refreshToken);
  const sess = await c.env.DB.prepare(
    `SELECT * FROM sessions WHERE refresh_token_hash = ? AND revoked_at IS NULL`
  )
    .bind(refreshHash)
    .first<{ id: string; user_id: string; shop_id: string; platform: string; device_name: string; expires_at: string }>();

  if (!sess || new Date(sess.expires_at).getTime() <= Date.now()) {
    return c.json({ error: 'Refresh session expired or revoked' }, 401);
  }

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1')
    .bind(sess.user_id)
    .first<UserRow>();
  const shopRow = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(sess.shop_id).first<ShopRow>();
  if (!user || !shopRow) {
    return c.json({ error: 'Account unavailable' }, 401);
  }

  await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").bind(sess.id).run();
  const tokens = await issueSessionTokens(c.env.DB, c.env, user, shopRow, sess.platform, sess.device_name);
  return c.json(tokens, 200);
});

authRoutes.post('/logout', async (c) => {
  const body = await c.req.json<{ refreshToken?: string }>().catch(() => ({} as { refreshToken?: string }));
  if (body.refreshToken) {
    const hash = await sha256Hex(body.refreshToken);
    await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE refresh_token_hash = ?")
      .bind(hash)
      .run();
  }
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth, async (c) => {
  const auth = c.get('auth');
  const [shopRow, permissionsMap] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(auth.shopId).first<ShopRow>(),
    getRolePermissionsMap(c.env.DB, auth.shopId, auth.role),
  ]);
  return c.json({
    user: {
      id: auth.userId,
      shopId: auth.shopId,
      name: auth.name,
      role: auth.role,
      mobile: auth.mobile,
      permissions: permissionsMap,
    },
    shop: shopRow ? mapShopRow(shopRow) : null,
  });
});
