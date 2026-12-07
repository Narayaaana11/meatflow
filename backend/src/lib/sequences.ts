export function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

/**
 * Generates the next sequential code for a shop by scanning existing codes matching `prefix`.
 * Preserves existing numbering (e.g. Munisha's INV-2026-1087 -> INV-2026-1088) while starting
 * brand-new shops cleanly at `defaultStart` without colliding on deletions.
 */
export async function nextSequentialCode(
  db: D1Database,
  table: string,
  column: string,
  shopId: string,
  prefix: string,
  defaultStart: number,
  padWidth = 0
): Promise<string> {
  const res = await db
    .prepare(`SELECT ${column} as code FROM ${table} WHERE shop_id = ? AND ${column} LIKE ?`)
    .bind(shopId, `${prefix}%`)
    .all<{ code: string }>();

  let maxNum = defaultStart - 1;
  for (const row of res.results) {
    const raw = String(row.code || '');
    if (!raw.startsWith(prefix)) continue;
    const tail = raw.slice(prefix.length);
    if (!/^\d+$/.test(tail)) continue;
    const n = Number.parseInt(tail, 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }

  const next = maxNum + 1;
  return `${prefix}${padWidth > 0 ? String(next).padStart(padWidth, '0') : next}`;
}

/**
 * Normalizes POS display labels like "Sai Caterers (Wholesale)" or "Raju (98480 22334)"
 * to the canonical customer name for exact case-insensitive matching.
 */
export function normalizeCustomerMatchName(raw: string): string {
  return String(raw || '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()
    .toLowerCase();
}
