import type { MiddlewareHandler } from 'hono';
import type { AppBindings } from '../types';
import { getJwtSecret, verifyJwt } from '../lib/crypto';

export type PermissionKey = 'pos' | 'refunds' | 'prices' | 'process' | 'reports';

export const ROLE_COLUMN_MAP: Record<string, string> = {
  Owner: 'owner_allowed',
  Admin: 'admin_allowed',
  Cashier: 'cashier_allowed',
  'Inventory Mgr': 'inventory_mgr_allowed',
  Processor: 'processor_allowed',
};

export function normalizeRole(role: string): string {
  if (role === 'POS Cashier') return 'Cashier';
  return role;
}

export async function getRolePermissionsMap(
  db: D1Database,
  shopId: string,
  rawRole: string
): Promise<Record<PermissionKey, boolean>> {
  const role = normalizeRole(rawRole);
  if (role === 'Owner') {
    return { pos: true, refunds: true, prices: true, process: true, reports: true };
  }
  const col = ROLE_COLUMN_MAP[role];
  if (!col) {
    return { pos: false, refunds: false, prices: false, process: false, reports: false };
  }
  const rows = await db
    .prepare(`SELECT key, ${col} as allowed FROM permissions WHERE shop_id = ?`)
    .bind(shopId)
    .all<{ key: string; allowed: number }>();

  const map: Record<string, boolean> = {
    pos: false,
    refunds: false,
    prices: false,
    process: false,
    reports: false,
  };
  for (const r of rows.results) {
    map[r.key] = Boolean(r.allowed);
  }
  return map as Record<PermissionKey, boolean>;
}

export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  const header = c.req.header('Authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401);
  }

  const secret = getJwtSecret(c.env);
  const payload = await verifyJwt(match[1], secret);
  if (!payload) {
    return c.json({ error: 'Invalid or expired access token', code: 'TOKEN_INVALID' }, 401);
  }

  const userRow = await c.env.DB.prepare(
    'SELECT name, role, is_active FROM users WHERE shop_id = ? AND id = ?'
  )
    .bind(payload.shopId, payload.sub)
    .first<{ name: string; role: string; is_active: number }>();

  if (!userRow || !userRow.is_active) {
    return c.json({ error: 'Account is disabled or no longer active', code: 'USER_DISABLED' }, 401);
  }

  c.set('auth', {
    userId: payload.sub,
    shopId: payload.shopId,
    name: userRow.name || payload.name,
    role: normalizeRole(userRow.role || payload.role),
    mobile: payload.mobile,
    platform: payload.platform || 'web',
  });

  await next();
};

export function requirePermission(permKey: PermissionKey): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!auth) {
      return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401);
    }
    if (auth.role === 'Owner') {
      await next();
      return;
    }
    const perms = await getRolePermissionsMap(c.env.DB, auth.shopId, auth.role);
    if (!perms[permKey]) {
      return c.json(
        {
          error: `Role "${auth.role}" does not have "${permKey}" permission`,
          code: 'FORBIDDEN',
          permission: permKey,
        },
        403
      );
    }
    await next();
  };
}

export const requireAdminRole: MiddlewareHandler<AppBindings> = async (c, next) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401);
  }
  if (auth.role !== 'Owner' && auth.role !== 'Admin') {
    return c.json(
      { error: 'Only Owner or Admin can perform this action', code: 'FORBIDDEN' },
      403
    );
  }
  await next();
};
