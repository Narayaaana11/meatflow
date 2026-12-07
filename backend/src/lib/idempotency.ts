import type { D1Database } from '@cloudflare/workers-types';

export interface StoredIdempotentResponse {
  statusCode: number;
  body: unknown;
}

export async function getIdempotentResponse(
  db: D1Database,
  shopId: string,
  idemKey: string | undefined,
  method: string,
  path: string
): Promise<StoredIdempotentResponse | null> {
  if (!idemKey || !idemKey.trim()) return null;
  const row = await db
    .prepare(
      'SELECT status_code, response_json FROM idempotency_keys WHERE shop_id = ? AND idem_key = ? AND method = ? AND path = ?'
    )
    .bind(shopId, idemKey.trim(), method, path)
    .first<{ status_code: number; response_json: string }>();

  if (!row) return null;
  return {
    statusCode: row.status_code,
    body: JSON.parse(row.response_json),
  };
}

export function buildSaveIdempotencyStatement(
  db: D1Database,
  shopId: string,
  idemKey: string | undefined,
  method: string,
  path: string,
  statusCode: number,
  body: unknown
): D1PreparedStatement | null {
  if (!idemKey || !idemKey.trim()) return null;
  return db
    .prepare(
      'INSERT OR REPLACE INTO idempotency_keys (shop_id, idem_key, method, path, status_code, response_json) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(shopId, idemKey.trim(), method, path, statusCode, JSON.stringify(body));
}
