import { MongoClient, type Db, type Document } from 'mongodb';

type ParamVal = string | number | boolean | null;

function toParam(val: unknown): ParamVal {
  if (val === undefined || val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number' || typeof val === 'string') return val;
  if (typeof val === 'bigint') return Number(val);
  return JSON.stringify(val);
}

function nowIsoSql(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let current = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function splitTopLevelKeyword(str: string, keyword: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let lastIdx = 0;
  const upper = str.toUpperCase();
  const kw = keyword.toUpperCase();
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && upper.startsWith(kw, i)) {
        const beforeOk = i === 0 || /\s|\)/.test(str[i - 1]);
        const afterOk = i + kw.length === str.length || /\s|\(/.test(str[i + kw.length]);
        if (beforeOk && afterOk) {
          parts.push(str.slice(lastIdx, i).trim());
          lastIdx = i + kw.length;
          i += kw.length - 1;
        }
      }
    }
  }
  parts.push(str.slice(lastIdx).trim());
  return parts.filter(Boolean);
}

function stripOuterParens(s: string): string {
  let res = s.trim();
  while (res.startsWith('(') && res.endsWith(')')) {
    let depth = 0;
    let inSingle = false;
    let balanced = true;
    for (let i = 0; i < res.length; i++) {
      const ch = res[i];
      if (ch === "'" && res[i - 1] !== '\\') inSingle = !inSingle;
      if (!inSingle) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth === 0 && i < res.length - 1) {
          balanced = false;
          break;
        }
      }
    }
    if (!balanced) break;
    res = res.slice(1, -1).trim();
  }
  return res;
}

interface ParsedWhere {
  filter: Document;
  nextParamIdx: number;
}

function parseValueToken(token: string, params: ParamVal[], pIdx: { i: number }): ParamVal {
  const t = token.trim();
  if (t === '?') return params[pIdx.i++] ?? null;
  if (/^datetime\('now'\)$/i.test(t)) return nowIsoSql();
  if (/^NULL$/i.test(t)) return null;
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWhereFilter(whereSql: string, params: ParamVal[], startIdx = 0): ParsedWhere {
  const pIdx = { i: startIdx };

  function parseCondition(expr: string): Document {
    const clean = stripOuterParens(expr);
    if (!clean) return {};

    const orParts = splitTopLevelKeyword(clean, 'OR');
    if (orParts.length > 1) {
      return { $or: orParts.map((p) => parseCondition(p)) };
    }

    const andParts = splitTopLevelKeyword(clean, 'AND');
    if (andParts.length > 1) {
      const filters = andParts.map((p) => parseCondition(p));
      return { $and: filters };
    }

    // Handle LOWER(REPLACE(col, ' ', '')) = LOWER(REPLACE(?, ' ', '')) OR LOWER(REPLACE(col, ' ', '')) = ?
    let m = clean.match(
      /^LOWER\(REPLACE\(([a-zA-Z0-9_]+),\s*' ',\s*''\)\)\s*=\s*(?:LOWER\(REPLACE\((.+),\s*' ',\s*''\)\)|(.+))$/i
    );
    if (m) {
      const col = m[1];
      const rhs = m[2] || m[3];
      const val = String(parseValueToken(rhs, params, pIdx) ?? '').replace(/\s+/g, '');
      const pattern = '^' + val.split('').map((ch) => `${escapeRegex(ch)}\\s*`).join('') + '$';
      return {
        $expr: {
          $regexMatch: {
            input: { $toString: { $ifNull: [`$${col}`, ''] } },
            regex: pattern,
            options: 'i',
          },
        },
      };
    }

    // Handle LOWER(col) = LOWER(?) OR LOWER(col) = ?
    m = clean.match(/^LOWER\(([a-zA-Z0-9_]+)\)\s*=\s*(?:LOWER\((.+)\)|(.+))$/i);
    if (m) {
      const col = m[1];
      const rhs = m[2] || m[3];
      const val = String(parseValueToken(rhs, params, pIdx) ?? '');
      return { [col]: { $regex: `^${escapeRegex(val)}$`, $options: 'i' } };
    }

    // Handle col IS NULL / IS NOT NULL
    m = clean.match(/^([a-zA-Z0-9_]+)\s+IS\s+NOT\s+NULL$/i);
    if (m) return { [m[1]]: { $ne: null } };

    m = clean.match(/^([a-zA-Z0-9_]+)\s+IS\s+NULL$/i);
    if (m) return { $or: [{ [m[1]]: null }, { [m[1]]: { $exists: false } }] };

    // Handle col IN (?, ?, ...)
    m = clean.match(/^([a-zA-Z0-9_]+)\s+IN\s*\((.+)\)$/i);
    if (m) {
      const col = m[1];
      const items = splitTopLevelCommas(m[2]).map((tok) => parseValueToken(tok, params, pIdx));
      return { [col]: { $in: items } };
    }

    // Handle col != ? / <= / >= / < / > / =
    m = clean.match(/^([a-zA-Z0-9_]+)\s*(!=|<>|<=|>=|<|>|=)\s*(.+)$/);
    if (m) {
      const [, col, op, rhs] = m;
      const val = parseValueToken(rhs, params, pIdx);
      if (op === '=') return { [col]: val };
      if (op === '!=' || op === '<>') return { [col]: { $ne: val } };
      if (op === '<') return { [col]: { $lt: val } };
      if (op === '<=') return { [col]: { $lte: val } };
      if (op === '>') return { [col]: { $gt: val } };
      if (op === '>=') return { [col]: { $gte: val } };
    }

    return {};
  }

  return { filter: parseCondition(whereSql), nextParamIdx: pIdx.i };
}

function evalArithmeticExpr(expr: string, doc: Document, params: ParamVal[], pIdx: { i: number }): ParamVal {
  const t = expr.trim();
  if (t === '?') return params[pIdx.i++] ?? null;
  if (/^datetime\('now'\)$/i.test(t)) return nowIsoSql();
  if (/^NULL$/i.test(t)) return null;
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);

  // COALESCE(?, col)
  let m = t.match(/^COALESCE\(\s*\?\s*,\s*([a-zA-Z0-9_]+)\s*\)$/i);
  if (m) {
    const val = params[pIdx.i++];
    return val !== null && val !== undefined ? val : (doc[m[1]] ?? null);
  }

  // CASE WHEN MAX(0, ROUND(col - ?, 2)) <= ? THEN 1 ELSE 0 END
  m = t.match(
    /^CASE\s+WHEN\s+MAX\(\s*0\s*,\s*ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*\)\s*<=\s*\?\s+THEN\s+1\s+ELSE\s+0\s+END$/i
  );
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const thresh = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    const next = Math.max(0, Number((op === '+' ? cur + delta : cur - delta).toFixed(2)));
    return next <= thresh ? 1 : 0;
  }

  // CASE WHEN ROUND(col + ?, 2) <= ? THEN 1 ELSE 0 END
  m = t.match(/^CASE\s+WHEN\s+ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*<=\s*\?\s+THEN\s+1\s+ELSE\s+0\s+END$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const thresh = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    const next = Number((op === '+' ? cur + delta : cur - delta).toFixed(2));
    return next <= thresh ? 1 : 0;
  }

  // MAX(0, ROUND(col - ?, 2)) or MAX(0, col - ?)
  m = t.match(/^MAX\(\s*0\s*,\s*ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*\)$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    return Math.max(0, Number((op === '+' ? cur + delta : cur - delta).toFixed(2)));
  }

  m = t.match(/^MAX\(\s*0\s*,\s*([a-zA-Z0-9_]+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)\s*\)$/i);
  if (m) {
    const [, col, op, rhs] = m;
    const delta = rhs === '?' ? Number(params[pIdx.i++] || 0) : Number(rhs);
    const cur = Number(doc[col] || 0);
    return Math.max(0, op === '+' ? cur + delta : cur - delta);
  }

  // ROUND(col + ?, 2)
  m = t.match(/^ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    return Number((op === '+' ? cur + delta : cur - delta).toFixed(2));
  }

  // col + ? / col - ? / col + 1
  m = t.match(/^([a-zA-Z0-9_]+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)$/);
  if (m) {
    const [, col, op, rhs] = m;
    const delta = rhs === '?' ? Number(params[pIdx.i++] || 0) : Number(rhs);
    const cur = Number(doc[col] || 0);
    return op === '+' ? cur + delta : cur - delta;
  }

  return t;
}

function stripMongoId(doc: Document | null): Record<string, unknown> | null {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

function getTableDefaults(table: string): Document {
  const now = nowIsoSql();
  switch (table) {
    case 'shops':
      return {
        email: '',
        address: '',
        state: '',
        district: '',
        city: '',
        pin: '',
        gstin: '',
        branch: 'Main',
        branches_json: '["Main"]',
        language: 'English (India)',
        receipt_width: '80mm Thermal Printer',
        rules_json: '{"requireAdjustmentReason":true,"warnWeightMismatch":true,"protectShopPrices":true}',
        categories_json: '[]',
        enabled_products_json: '[]',
        operations_json: '[]',
        chicken_api_dismissed: 0,
        is_demo: 0,
        created_at: now,
        updated_at: now,
      };
    case 'users':
      return { email: '', is_active: 1, created_at: now };
    case 'sessions':
      return { platform: 'web', device_name: '', revoked_at: null, created_at: now };
    case 'catalog_items':
      return { stock_kg: 0, unit: null, unit_label: '0.00 kg', low: 0, sort_order: 0 };
    case 'cut_inventory':
      return { opening: 0, purchased: 0, processed: 0, sales: 0, wastage: 0, adjustments: 0, available: 0, reorder: 5, sort_order: 0 };
    case 'transactions':
      return { branch: 'Main Counter', discount: 0, notes: '', items_json: '[]', created_iso: '' };
    case 'customer_orders':
    case 'purchase_orders':
    case 'stock_ledger':
    case 'processing_history':
      return { branch: 'Main Counter' };
    case 'notifications':
      return { read: 0 };
    case 'demo_leads':
      return { email: '', city: '', district: '', source: 'Landing Page', plan_interest: 'Growth ERP', status: 'New', notes: '', created_at: now };
    case 'saas_subscriptions':
      return { status: 'Active', created_at: now };
    default:
      return {};
  }
}

class MongoD1PreparedStatement {
  private readonly db: Db;
  private readonly query: string;
  private readonly params: ParamVal[];

  constructor(db: Db, query: string, params: ParamVal[] = []) {
    this.db = db;
    this.query = query.trim().replace(/\s+/g, ' ');
    this.params = params;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new MongoD1PreparedStatement(
      this.db,
      this.query,
      values.map((v) => toParam(v))
    ) as unknown as D1PreparedStatement;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const res = await this.all<Record<string, unknown>>();
    const row = res.results[0];
    if (!row) return null;
    if (colName) return (row[colName] ?? null) as T | null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const q = this.query;

    if (/^SELECT\s+1$/i.test(q)) {
      return {
        results: [{ '1': 1 }] as unknown as T[],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 },
      } as D1Result<T>;
    }

    const selectMatch = q.match(
      /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\?|\d+))?(?:\s+OFFSET\s+(\?|\d+))?$/i
    );
    if (!selectMatch) {
      throw new Error(`MongoD1Adapter unsupported SELECT query: ${q}`);
    }

    const [, colsRaw, table, whereRaw, orderRaw, limitRaw, offsetRaw] = selectMatch;
    const pIdx = { i: 0 };
    let filter: Document = {};
    if (whereRaw) {
      const parsed = buildWhereFilter(whereRaw, this.params, pIdx.i);
      filter = parsed.filter;
      pIdx.i = parsed.nextParamIdx;
    }

    const limitVal = limitRaw ? (limitRaw === '?' ? Number(this.params[pIdx.i++] || 0) : Number(limitRaw)) : 0;
    const offsetVal = offsetRaw ? (offsetRaw === '?' ? Number(this.params[pIdx.i++] || 0) : Number(offsetRaw)) : 0;

    const col = this.db.collection(table);

    // Aggregate: COUNT(*) / COALESCE(SUM(col), 0)
    if (/\b(COUNT|SUM)\s*\(/i.test(colsRaw)) {
      const docs = await col.find(filter).toArray();
      const row: Record<string, unknown> = {};
      for (const expr of splitTopLevelCommas(colsRaw)) {
        const cntM = expr.match(/^COUNT\(\*\)(?:\s+as\s+([a-zA-Z0-9_]+))?$/i);
        if (cntM) {
          row[cntM[1] || 'cnt'] = docs.length;
          continue;
        }
        const sumM = expr.match(
          /^(?:COALESCE\(\s*)?SUM\(([a-zA-Z0-9_]+)\)(?:\s*,\s*0\s*\))?(?:\s+as\s+([a-zA-Z0-9_]+))?$/i
        );
        if (sumM) {
          const field = sumM[1];
          const alias = sumM[2] || field;
          row[alias] = docs.reduce((acc, d) => acc + Number(d[field] || 0), 0);
        }
      }
      return {
        results: [row] as unknown as T[],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 },
      } as D1Result<T>;
    }

    let cursor = col.find(filter);
    if (orderRaw) {
      const sortObj: Record<string, 1 | -1> = {};
      for (const part of splitTopLevelCommas(orderRaw)) {
        const [field, dir] = part.trim().split(/\s+/);
        sortObj[field] = dir && dir.toUpperCase() === 'DESC' ? -1 : 1;
      }
      cursor = cursor.sort(sortObj);
    }
    if (offsetVal > 0) cursor = cursor.skip(offsetVal);
    if (limitVal > 0) cursor = cursor.limit(limitVal);

    const docs = await cursor.toArray();
    const cleaned = docs.map((d) => stripMongoId(d)!);

    if (colsRaw.trim() !== '*') {
      const selectCols = splitTopLevelCommas(colsRaw).map((c) => {
        const asM = c.match(/^([a-zA-Z0-9_]+)\s+as\s+([a-zA-Z0-9_]+)$/i);
        return asM ? { src: asM[1], dest: asM[2] } : { src: c.trim(), dest: c.trim() };
      });
      const projected = cleaned.map((doc) => {
        const out: Record<string, unknown> = {};
        for (const { src, dest } of selectCols) {
          out[dest] = doc[src] ?? null;
        }
        return out;
      });
      return {
        results: projected as unknown as T[],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: projected.length, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 },
      } as D1Result<T>;
    }

    return {
      results: cleaned as unknown as T[],
      success: true,
      meta: { duration: 0, size_after: 0, rows_read: cleaned.length, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 },
    } as D1Result<T>;
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const q = this.query;

    // INSERT
    const insertMatch = q.match(
      /^INSERT(?:\s+OR\s+(IGNORE|REPLACE))?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s+VALUES\s*\((.+?)\)(?:\s+ON\s+CONFLICT\s*\(([^)]+)\)\s+DO\s+UPDATE\s+SET\s+(.+))?$/i
    );
    if (insertMatch) {
      const [, orAction, table, colsStr, valsStr, conflictColsStr, onConflictSetStr] = insertMatch;
      const cols = splitTopLevelCommas(colsStr).map((c) => c.trim());
      const valTokens = splitTopLevelCommas(valsStr);
      const pIdx = { i: 0 };
      const doc: Document = getTableDefaults(table);
      for (let i = 0; i < cols.length; i++) {
        doc[cols[i]] = parseValueToken(valTokens[i], this.params, pIdx);
      }

      const collection = this.db.collection(table);

      if (orAction === 'REPLACE') {
        const filter: Document =
          table === 'idempotency_keys'
            ? { shop_id: doc.shop_id, idem_key: doc.idem_key, method: doc.method, path: doc.path }
            : doc.shop_id !== undefined && doc.id !== undefined
            ? { shop_id: doc.shop_id, id: doc.id }
            : doc.id !== undefined
            ? { id: doc.id }
            : doc;
        await collection.updateOne(filter, { $set: doc }, { upsert: true });
        return {
          results: [] as T[],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 },
        } as D1Result<T>;
      }

      if (conflictColsStr && onConflictSetStr) {
        const conflictCols = splitTopLevelCommas(conflictColsStr).map((c) => c.trim());
        const filter: Document = {};
        for (const cc of conflictCols) filter[cc] = doc[cc];

        const updateDoc: Document = { ...doc };
        for (const assign of splitTopLevelCommas(onConflictSetStr)) {
          const eqIdx = assign.indexOf('=');
          if (eqIdx === -1) continue;
          const lhs = assign.slice(0, eqIdx).trim();
          const rhs = assign.slice(eqIdx + 1).trim();
          const exclM = rhs.match(/^excluded\.([a-zA-Z0-9_]+)$/i);
          if (exclM) {
            updateDoc[lhs] = doc[exclM[1]];
          } else {
            updateDoc[lhs] = parseValueToken(rhs, this.params, pIdx);
          }
        }
        await collection.updateOne(filter, { $set: updateDoc }, { upsert: true });
        return {
          results: [] as T[],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 },
        } as D1Result<T>;
      }

      try {
        await collection.insertOne(doc);
        return {
          results: [] as T[],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 },
        } as D1Result<T>;
      } catch (err: unknown) {
        const code = (err as { code?: number })?.code;
        if (orAction === 'IGNORE' && code === 11000) {
          return {
            results: [] as T[],
            success: true,
            meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 },
          } as D1Result<T>;
        }
        throw err;
      }
    }

    // UPDATE
    const updateMatch = q.match(/^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i);
    if (updateMatch) {
      const [, table, setStr, whereRaw] = updateMatch;
      const assignments = splitTopLevelCommas(setStr);

      // Count how many '?' are in SET to locate WHERE params
      let setParamCount = 0;
      for (const a of assignments) {
        const rhs = a.slice(a.indexOf('=') + 1);
        const matches = rhs.match(/\?/g);
        if (matches) setParamCount += matches.length;
      }

      const filter = whereRaw ? buildWhereFilter(whereRaw, this.params, setParamCount).filter : {};
      const collection = this.db.collection(table);
      const targets = await collection.find(filter).toArray();

      let changes = 0;
      for (const doc of targets) {
        const pIdx = { i: 0 };
        const patch: Document = {};
        for (const a of assignments) {
          const eqIdx = a.indexOf('=');
          const lhs = a.slice(0, eqIdx).trim();
          const rhs = a.slice(eqIdx + 1).trim();
          patch[lhs] = evalArithmeticExpr(rhs, doc, this.params, pIdx);
        }
        await collection.updateOne({ _id: doc._id }, { $set: patch });
        changes++;
      }

      return {
        results: [] as T[],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: changes, last_row_id: 0, changed_db: changes > 0, changes },
      } as D1Result<T>;
    }

    // DELETE
    const deleteMatch = q.match(/^DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?$/i);
    if (deleteMatch) {
      const [, table, whereRaw] = deleteMatch;
      const filter = whereRaw ? buildWhereFilter(whereRaw, this.params, 0).filter : {};
      const res = await this.db.collection(table).deleteMany(filter);
      return {
        results: [] as T[],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: res.deletedCount,
          last_row_id: 0,
          changed_db: res.deletedCount > 0,
          changes: res.deletedCount,
        },
      } as D1Result<T>;
    }

    throw new Error(`MongoD1Adapter unsupported run query: ${q}`);
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const all = await this.all<Record<string, unknown>>();
    return all.results.map((r) => Object.values(r)) as T[];
  }
}

const DEFAULT_CRM_LEADS = [
  {
    id: 'lead-1',
    shop_name: 'Godavari Fresh Chicken',
    owner_name: 'Venkatesh Rao',
    mobile: '98481 33445',
    email: 'venkatesh@godavarimeats.in',
    city: 'Rajahmundry',
    district: 'East Godavari',
    source: 'Landing Page',
    plan_interest: 'Growth ERP',
    status: 'Demo Scheduled',
    notes: 'Needs 2 counter POS + AP Chicken API sync',
    created_at: '2026-12-01 09:00:00',
  },
  {
    id: 'lead-2',
    shop_name: 'Deccan Mutton & Halal',
    owner_name: 'Mohammed Irfan',
    mobile: '99490 77881',
    email: 'irfan@deccanmutton.in',
    city: 'Eluru',
    district: 'Eluru',
    source: 'Pricing Page',
    plan_interest: 'Enterprise',
    status: 'Trial Active',
    notes: 'Multi-branch mutton & goat tracking',
    created_at: '2026-12-02 10:15:00',
  },
  {
    id: 'lead-3',
    shop_name: 'Kanakadurga Poultry Mart',
    owner_name: 'Suresh Babu',
    mobile: '97012 44556',
    email: '',
    city: 'Tenali',
    district: 'Guntur',
    source: 'Landing Page',
    plan_interest: 'Starter Shop',
    status: 'New',
    notes: 'Single counter retail chicken shop',
    created_at: '2026-12-03 11:30:00',
  },
  {
    id: 'lead-4',
    shop_name: 'Sri Sai Wholesale Meats',
    owner_name: 'Prasad Reddy',
    mobile: '98660 11229',
    email: 'prasad@srisaiwholesale.in',
    city: 'Tirupati',
    district: 'Tirupati',
    source: 'Contact Form',
    plan_interest: 'Growth ERP',
    status: 'Converted',
    notes: 'Converted via UPI AutoPay',
    created_at: '2026-12-03 14:20:00',
  },
];

const DEFAULT_SAAS_SUBS = [
  {
    id: 'sub-1',
    shop_name: 'Sri Lakshmi Chicken & Mutton',
    district: 'NTR District',
    plan: 'Growth ERP',
    amount: 1999,
    cycle: 'Monthly',
    payment_method: 'UPI AutoPay',
    status: 'Active',
    next_billing_date: '03 Jan 2027',
    created_at: '2026-12-01 08:00:00',
  },
  {
    id: 'sub-2',
    shop_name: 'Srinivasa Poultry Mart',
    district: 'Guntur',
    plan: 'Growth ERP',
    amount: 19190,
    cycle: 'Annual',
    payment_method: 'Bank Transfer',
    status: 'Active',
    next_billing_date: '15 Nov 2027',
    created_at: '2026-12-01 09:00:00',
  },
  {
    id: 'sub-3',
    shop_name: 'Sri Sai Wholesale Meats',
    district: 'Tirupati',
    plan: 'Growth ERP',
    amount: 1999,
    cycle: 'Monthly',
    payment_method: 'UPI AutoPay',
    status: 'Active',
    next_billing_date: '01 Jan 2027',
    created_at: '2026-12-02 10:00:00',
  },
  {
    id: 'sub-4',
    shop_name: 'NTR Mutton House',
    district: 'Vijayawada',
    plan: 'Enterprise',
    amount: 3999,
    cycle: 'Monthly',
    payment_method: 'Card',
    status: 'Active',
    next_billing_date: '10 Jan 2027',
    created_at: '2026-12-02 12:00:00',
  },
  {
    id: 'sub-5',
    shop_name: 'Amaravati Broilers',
    district: 'Guntur',
    plan: 'Starter Shop',
    amount: 999,
    cycle: 'Monthly',
    payment_method: 'UPI AutoPay',
    status: 'Past Due',
    next_billing_date: '28 Nov 2026',
    created_at: '2026-12-03 07:00:00',
  },
];

declare global {
  var __meatflowMongoClients: Map<string, Promise<MongoClient>> | undefined;
  var __meatflowMongoInitDone: Set<string> | undefined;
}

export async function getMongoD1Database(uri: string, dbName = 'meatflow'): Promise<{
  d1: D1Database;
  db: Db;
  client: MongoClient;
}> {
  if (!globalThis.__meatflowMongoClients) {
    globalThis.__meatflowMongoClients = new Map();
  }
  if (!globalThis.__meatflowMongoInitDone) {
    globalThis.__meatflowMongoInitDone = new Set();
  }

  let clientPromise = globalThis.__meatflowMongoClients.get(uri);
  if (!clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    clientPromise = client.connect().catch((err) => {
      globalThis.__meatflowMongoClients?.delete(uri);
      throw err;
    });
    globalThis.__meatflowMongoClients.set(uri, clientPromise);
  }

  const client = await clientPromise;
  const db = client.db(dbName);

  const initKey = `${uri}::${dbName}`;
  if (!globalThis.__meatflowMongoInitDone.has(initKey)) {
    await Promise.all([
      db.collection('shops').createIndex({ id: 1 }, { unique: true }),
      db.collection('users').createIndex({ id: 1 }, { unique: true }),
      db.collection('users').createIndex({ shop_id: 1, mobile: 1 }, { unique: true }),
      db.collection('sessions').createIndex({ refresh_token_hash: 1 }, { unique: true }),
      db.collection('idempotency_keys').createIndex(
        { shop_id: 1, idem_key: 1, method: 1, path: 1 },
        { unique: true }
      ),
      db.collection('catalog_items').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('cut_inventory').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('livestock').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('customers').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('suppliers').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('transactions').createIndex({ shop_id: 1, txn_id: 1 }, { unique: true }),
      db.collection('payment_intents').createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection('permissions').createIndex({ shop_id: 1, key: 1 }, { unique: true }),
      db.collection('demo_leads').createIndex({ id: 1 }, { unique: true }),
      db.collection('saas_subscriptions').createIndex({ id: 1 }, { unique: true }),
    ]);

    const leadCount = await db.collection('demo_leads').countDocuments();
    if (leadCount === 0) {
      await db.collection('demo_leads').insertMany(DEFAULT_CRM_LEADS);
    }
    const subCount = await db.collection('saas_subscriptions').countDocuments();
    if (subCount === 0) {
      await db.collection('saas_subscriptions').insertMany(DEFAULT_SAAS_SUBS);
    }

    globalThis.__meatflowMongoInitDone.add(initKey);
  }

  const d1 = {
    prepare(query: string) {
      return new MongoD1PreparedStatement(db, query) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        const s = stmt as unknown as MongoD1PreparedStatement;
        results.push(await s.run<T>());
      }
      return results;
    },
    async exec(): Promise<D1ExecResult> {
      return { count: 0, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;

  return { d1, db, client };
}
