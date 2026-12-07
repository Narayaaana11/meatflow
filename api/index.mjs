// backend/src/db/mongoD1Adapter.ts
import { MongoClient } from "mongodb";
function toParam(val) {
  if (val === void 0 || val === null) return null;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "number" || typeof val === "string") return val;
  if (typeof val === "bigint") return Number(val);
  return JSON.stringify(val);
}
function nowIsoSql() {
  return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let inSingle = false;
  let current = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== "\\") {
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (!inSingle) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
function splitTopLevelKeyword(str, keyword) {
  const parts = [];
  let depth = 0;
  let inSingle = false;
  let lastIdx = 0;
  const upper = str.toUpperCase();
  const kw = keyword.toUpperCase();
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== "\\") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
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
function stripOuterParens(s) {
  let res = s.trim();
  while (res.startsWith("(") && res.endsWith(")")) {
    let depth = 0;
    let inSingle = false;
    let balanced = true;
    for (let i = 0; i < res.length; i++) {
      const ch = res[i];
      if (ch === "'" && res[i - 1] !== "\\") inSingle = !inSingle;
      if (!inSingle) {
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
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
function parseValueToken(token, params, pIdx) {
  const t = token.trim();
  if (t === "?") return params[pIdx.i++] ?? null;
  if (/^datetime\('now'\)$/i.test(t)) return nowIsoSql();
  if (/^NULL$/i.test(t)) return null;
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function buildWhereFilter(whereSql, params, startIdx = 0) {
  const pIdx = { i: startIdx };
  function parseCondition(expr) {
    const clean = stripOuterParens(expr);
    if (!clean) return {};
    const orParts = splitTopLevelKeyword(clean, "OR");
    if (orParts.length > 1) {
      return { $or: orParts.map((p) => parseCondition(p)) };
    }
    const andParts = splitTopLevelKeyword(clean, "AND");
    if (andParts.length > 1) {
      const filters = andParts.map((p) => parseCondition(p));
      return { $and: filters };
    }
    let m = clean.match(
      /^LOWER\(REPLACE\(([a-zA-Z0-9_]+),\s*' ',\s*''\)\)\s*=\s*(?:LOWER\(REPLACE\((.+),\s*' ',\s*''\)\)|(.+))$/i
    );
    if (m) {
      const col = m[1];
      const rhs = m[2] || m[3];
      const val = String(parseValueToken(rhs, params, pIdx) ?? "").replace(/\s+/g, "");
      const pattern = "^" + val.split("").map((ch) => `${escapeRegex(ch)}\\s*`).join("") + "$";
      return {
        $expr: {
          $regexMatch: {
            input: { $toString: { $ifNull: [`$${col}`, ""] } },
            regex: pattern,
            options: "i"
          }
        }
      };
    }
    m = clean.match(/^LOWER\(([a-zA-Z0-9_]+)\)\s*=\s*(?:LOWER\((.+)\)|(.+))$/i);
    if (m) {
      const col = m[1];
      const rhs = m[2] || m[3];
      const val = String(parseValueToken(rhs, params, pIdx) ?? "");
      return { [col]: { $regex: `^${escapeRegex(val)}$`, $options: "i" } };
    }
    m = clean.match(/^([a-zA-Z0-9_]+)\s+IS\s+NOT\s+NULL$/i);
    if (m) return { [m[1]]: { $ne: null } };
    m = clean.match(/^([a-zA-Z0-9_]+)\s+IS\s+NULL$/i);
    if (m) return { $or: [{ [m[1]]: null }, { [m[1]]: { $exists: false } }] };
    m = clean.match(/^([a-zA-Z0-9_]+)\s+IN\s*\((.+)\)$/i);
    if (m) {
      const col = m[1];
      const items = splitTopLevelCommas(m[2]).map((tok) => parseValueToken(tok, params, pIdx));
      return { [col]: { $in: items } };
    }
    m = clean.match(/^([a-zA-Z0-9_]+)\s*(!=|<>|<=|>=|<|>|=)\s*(.+)$/);
    if (m) {
      const [, col, op, rhs] = m;
      const val = parseValueToken(rhs, params, pIdx);
      if (op === "=") return { [col]: val };
      if (op === "!=" || op === "<>") return { [col]: { $ne: val } };
      if (op === "<") return { [col]: { $lt: val } };
      if (op === "<=") return { [col]: { $lte: val } };
      if (op === ">") return { [col]: { $gt: val } };
      if (op === ">=") return { [col]: { $gte: val } };
    }
    return {};
  }
  return { filter: parseCondition(whereSql), nextParamIdx: pIdx.i };
}
function evalArithmeticExpr(expr, doc, params, pIdx) {
  const t = expr.trim();
  if (t === "?") return params[pIdx.i++] ?? null;
  if (/^datetime\('now'\)$/i.test(t)) return nowIsoSql();
  if (/^NULL$/i.test(t)) return null;
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  let m = t.match(/^COALESCE\(\s*\?\s*,\s*([a-zA-Z0-9_]+)\s*\)$/i);
  if (m) {
    const val = params[pIdx.i++];
    return val !== null && val !== void 0 ? val : doc[m[1]] ?? null;
  }
  m = t.match(
    /^CASE\s+WHEN\s+MAX\(\s*0\s*,\s*ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*\)\s*<=\s*\?\s+THEN\s+1\s+ELSE\s+0\s+END$/i
  );
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const thresh = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    const next = Math.max(0, Number((op === "+" ? cur + delta : cur - delta).toFixed(2)));
    return next <= thresh ? 1 : 0;
  }
  m = t.match(/^CASE\s+WHEN\s+ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*<=\s*\?\s+THEN\s+1\s+ELSE\s+0\s+END$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const thresh = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    const next = Number((op === "+" ? cur + delta : cur - delta).toFixed(2));
    return next <= thresh ? 1 : 0;
  }
  m = t.match(/^MAX\(\s*0\s*,\s*ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)\s*\)$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    return Math.max(0, Number((op === "+" ? cur + delta : cur - delta).toFixed(2)));
  }
  m = t.match(/^MAX\(\s*0\s*,\s*([a-zA-Z0-9_]+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)\s*\)$/i);
  if (m) {
    const [, col, op, rhs] = m;
    const delta = rhs === "?" ? Number(params[pIdx.i++] || 0) : Number(rhs);
    const cur = Number(doc[col] || 0);
    return Math.max(0, op === "+" ? cur + delta : cur - delta);
  }
  m = t.match(/^ROUND\(\s*([a-zA-Z0-9_]+)\s*([+-])\s*\?\s*,\s*2\s*\)$/i);
  if (m) {
    const [, col, op] = m;
    const delta = Number(params[pIdx.i++] || 0);
    const cur = Number(doc[col] || 0);
    return Number((op === "+" ? cur + delta : cur - delta).toFixed(2));
  }
  m = t.match(/^([a-zA-Z0-9_]+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)$/);
  if (m) {
    const [, col, op, rhs] = m;
    const delta = rhs === "?" ? Number(params[pIdx.i++] || 0) : Number(rhs);
    const cur = Number(doc[col] || 0);
    return op === "+" ? cur + delta : cur - delta;
  }
  return t;
}
function stripMongoId(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}
function getTableDefaults(table) {
  const now = nowIsoSql();
  switch (table) {
    case "shops":
      return {
        email: "",
        address: "",
        state: "",
        district: "",
        city: "",
        pin: "",
        gstin: "",
        branch: "Main",
        branches_json: '["Main"]',
        language: "English (India)",
        receipt_width: "80mm Thermal Printer",
        rules_json: '{"requireAdjustmentReason":true,"warnWeightMismatch":true,"protectShopPrices":true}',
        categories_json: "[]",
        enabled_products_json: "[]",
        operations_json: "[]",
        chicken_api_dismissed: 0,
        is_demo: 0,
        created_at: now,
        updated_at: now
      };
    case "users":
      return { email: "", is_active: 1, created_at: now };
    case "sessions":
      return { platform: "web", device_name: "", revoked_at: null, created_at: now };
    case "catalog_items":
      return { stock_kg: 0, unit: null, unit_label: "0.00 kg", low: 0, sort_order: 0 };
    case "cut_inventory":
      return { opening: 0, purchased: 0, processed: 0, sales: 0, wastage: 0, adjustments: 0, available: 0, reorder: 5, sort_order: 0 };
    case "transactions":
      return { branch: "Main Counter", discount: 0, notes: "", items_json: "[]", created_iso: "" };
    case "customer_orders":
    case "purchase_orders":
    case "stock_ledger":
    case "processing_history":
      return { branch: "Main Counter" };
    case "notifications":
      return { read: 0 };
    case "demo_leads":
      return { email: "", city: "", district: "", source: "Landing Page", plan_interest: "Growth ERP", status: "New", notes: "", created_at: now };
    case "saas_subscriptions":
      return { status: "Active", created_at: now };
    default:
      return {};
  }
}
var MongoD1PreparedStatement = class _MongoD1PreparedStatement {
  db;
  query;
  params;
  constructor(db, query, params = []) {
    this.db = db;
    this.query = query.trim().replace(/\s+/g, " ");
    this.params = params;
  }
  bind(...values) {
    return new _MongoD1PreparedStatement(
      this.db,
      this.query,
      values.map((v) => toParam(v))
    );
  }
  async first(colName) {
    const res = await this.all();
    const row = res.results[0];
    if (!row) return null;
    if (colName) return row[colName] ?? null;
    return row;
  }
  async all() {
    const q = this.query;
    if (/^SELECT\s+1$/i.test(q)) {
      return {
        results: [{ "1": 1 }],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
      };
    }
    const selectMatch = q.match(
      /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\?|\d+))?(?:\s+OFFSET\s+(\?|\d+))?$/i
    );
    if (!selectMatch) {
      throw new Error(`MongoD1Adapter unsupported SELECT query: ${q}`);
    }
    const [, colsRaw, table, whereRaw, orderRaw, limitRaw, offsetRaw] = selectMatch;
    const pIdx = { i: 0 };
    let filter = {};
    if (whereRaw) {
      const parsed = buildWhereFilter(whereRaw, this.params, pIdx.i);
      filter = parsed.filter;
      pIdx.i = parsed.nextParamIdx;
    }
    const limitVal = limitRaw ? limitRaw === "?" ? Number(this.params[pIdx.i++] || 0) : Number(limitRaw) : 0;
    const offsetVal = offsetRaw ? offsetRaw === "?" ? Number(this.params[pIdx.i++] || 0) : Number(offsetRaw) : 0;
    const col = this.db.collection(table);
    if (/\b(COUNT|SUM)\s*\(/i.test(colsRaw)) {
      const docs2 = await col.find(filter).toArray();
      const row = {};
      for (const expr of splitTopLevelCommas(colsRaw)) {
        const cntM = expr.match(/^COUNT\(\*\)(?:\s+as\s+([a-zA-Z0-9_]+))?$/i);
        if (cntM) {
          row[cntM[1] || "cnt"] = docs2.length;
          continue;
        }
        const sumM = expr.match(
          /^(?:COALESCE\(\s*)?SUM\(([a-zA-Z0-9_]+)\)(?:\s*,\s*0\s*\))?(?:\s+as\s+([a-zA-Z0-9_]+))?$/i
        );
        if (sumM) {
          const field = sumM[1];
          const alias = sumM[2] || field;
          row[alias] = docs2.reduce((acc, d) => acc + Number(d[field] || 0), 0);
        }
      }
      return {
        results: [row],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
      };
    }
    let cursor = col.find(filter);
    if (orderRaw) {
      const sortObj = {};
      for (const part of splitTopLevelCommas(orderRaw)) {
        const [field, dir] = part.trim().split(/\s+/);
        sortObj[field] = dir && dir.toUpperCase() === "DESC" ? -1 : 1;
      }
      cursor = cursor.sort(sortObj);
    }
    if (offsetVal > 0) cursor = cursor.skip(offsetVal);
    if (limitVal > 0) cursor = cursor.limit(limitVal);
    const docs = await cursor.toArray();
    const cleaned = docs.map((d) => stripMongoId(d));
    if (colsRaw.trim() !== "*") {
      const selectCols = splitTopLevelCommas(colsRaw).map((c) => {
        const asM = c.match(/^([a-zA-Z0-9_]+)\s+as\s+([a-zA-Z0-9_]+)$/i);
        return asM ? { src: asM[1], dest: asM[2] } : { src: c.trim(), dest: c.trim() };
      });
      const projected = cleaned.map((doc) => {
        const out = {};
        for (const { src, dest } of selectCols) {
          out[dest] = doc[src] ?? null;
        }
        return out;
      });
      return {
        results: projected,
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: projected.length, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
      };
    }
    return {
      results: cleaned,
      success: true,
      meta: { duration: 0, size_after: 0, rows_read: cleaned.length, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
    };
  }
  async run() {
    const q = this.query;
    const insertMatch = q.match(
      /^INSERT(?:\s+OR\s+(IGNORE|REPLACE))?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s+VALUES\s*\((.+?)\)(?:\s+ON\s+CONFLICT\s*\(([^)]+)\)\s+DO\s+UPDATE\s+SET\s+(.+))?$/i
    );
    if (insertMatch) {
      const [, orAction, table, colsStr, valsStr, conflictColsStr, onConflictSetStr] = insertMatch;
      const cols = splitTopLevelCommas(colsStr).map((c) => c.trim());
      const valTokens = splitTopLevelCommas(valsStr);
      const pIdx = { i: 0 };
      const doc = getTableDefaults(table);
      for (let i = 0; i < cols.length; i++) {
        doc[cols[i]] = parseValueToken(valTokens[i], this.params, pIdx);
      }
      const collection = this.db.collection(table);
      if (orAction === "REPLACE") {
        const filter = table === "idempotency_keys" ? { shop_id: doc.shop_id, idem_key: doc.idem_key, method: doc.method, path: doc.path } : doc.shop_id !== void 0 && doc.id !== void 0 ? { shop_id: doc.shop_id, id: doc.id } : doc.id !== void 0 ? { id: doc.id } : doc;
        await collection.updateOne(filter, { $set: doc }, { upsert: true });
        return {
          results: [],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 }
        };
      }
      if (conflictColsStr && onConflictSetStr) {
        const conflictCols = splitTopLevelCommas(conflictColsStr).map((c) => c.trim());
        const filter = {};
        for (const cc of conflictCols) filter[cc] = doc[cc];
        const updateDoc = { ...doc };
        for (const assign of splitTopLevelCommas(onConflictSetStr)) {
          const eqIdx = assign.indexOf("=");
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
          results: [],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 }
        };
      }
      try {
        await collection.insertOne(doc);
        return {
          results: [],
          success: true,
          meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 1, last_row_id: 0, changed_db: true, changes: 1 }
        };
      } catch (err) {
        const code = err?.code;
        if (orAction === "IGNORE" && code === 11e3) {
          return {
            results: [],
            success: true,
            meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
          };
        }
        throw err;
      }
    }
    const updateMatch = q.match(/^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i);
    if (updateMatch) {
      const [, table, setStr, whereRaw] = updateMatch;
      const assignments = splitTopLevelCommas(setStr);
      let setParamCount = 0;
      for (const a of assignments) {
        const rhs = a.slice(a.indexOf("=") + 1);
        const matches = rhs.match(/\?/g);
        if (matches) setParamCount += matches.length;
      }
      const filter = whereRaw ? buildWhereFilter(whereRaw, this.params, setParamCount).filter : {};
      const collection = this.db.collection(table);
      const targets = await collection.find(filter).toArray();
      let changes = 0;
      for (const doc of targets) {
        const pIdx = { i: 0 };
        const patch = {};
        for (const a of assignments) {
          const eqIdx = a.indexOf("=");
          const lhs = a.slice(0, eqIdx).trim();
          const rhs = a.slice(eqIdx + 1).trim();
          patch[lhs] = evalArithmeticExpr(rhs, doc, this.params, pIdx);
        }
        await collection.updateOne({ _id: doc._id }, { $set: patch });
        changes++;
      }
      return {
        results: [],
        success: true,
        meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: changes, last_row_id: 0, changed_db: changes > 0, changes }
      };
    }
    const deleteMatch = q.match(/^DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?$/i);
    if (deleteMatch) {
      const [, table, whereRaw] = deleteMatch;
      const filter = whereRaw ? buildWhereFilter(whereRaw, this.params, 0).filter : {};
      const res = await this.db.collection(table).deleteMany(filter);
      return {
        results: [],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: res.deletedCount,
          last_row_id: 0,
          changed_db: res.deletedCount > 0,
          changes: res.deletedCount
        }
      };
    }
    throw new Error(`MongoD1Adapter unsupported run query: ${q}`);
  }
  async raw() {
    const all = await this.all();
    return all.results.map((r) => Object.values(r));
  }
};
var DEFAULT_CRM_LEADS = [
  {
    id: "lead-1",
    shop_name: "Godavari Fresh Chicken",
    owner_name: "Venkatesh Rao",
    mobile: "98481 33445",
    email: "venkatesh@godavarimeats.in",
    city: "Rajahmundry",
    district: "East Godavari",
    source: "Landing Page",
    plan_interest: "Growth ERP",
    status: "Demo Scheduled",
    notes: "Needs 2 counter POS + AP Chicken API sync",
    created_at: "2026-12-01 09:00:00"
  },
  {
    id: "lead-2",
    shop_name: "Deccan Mutton & Halal",
    owner_name: "Mohammed Irfan",
    mobile: "99490 77881",
    email: "irfan@deccanmutton.in",
    city: "Eluru",
    district: "Eluru",
    source: "Pricing Page",
    plan_interest: "Enterprise",
    status: "Trial Active",
    notes: "Multi-branch mutton & goat tracking",
    created_at: "2026-12-02 10:15:00"
  },
  {
    id: "lead-3",
    shop_name: "Kanakadurga Poultry Mart",
    owner_name: "Suresh Babu",
    mobile: "97012 44556",
    email: "",
    city: "Tenali",
    district: "Guntur",
    source: "Landing Page",
    plan_interest: "Starter Shop",
    status: "New",
    notes: "Single counter retail chicken shop",
    created_at: "2026-12-03 11:30:00"
  },
  {
    id: "lead-4",
    shop_name: "Sri Sai Wholesale Meats",
    owner_name: "Prasad Reddy",
    mobile: "98660 11229",
    email: "prasad@srisaiwholesale.in",
    city: "Tirupati",
    district: "Tirupati",
    source: "Contact Form",
    plan_interest: "Growth ERP",
    status: "Converted",
    notes: "Converted via UPI AutoPay",
    created_at: "2026-12-03 14:20:00"
  }
];
var DEFAULT_SAAS_SUBS = [
  {
    id: "sub-1",
    shop_name: "Sri Lakshmi Chicken & Mutton",
    district: "NTR District",
    plan: "Growth ERP",
    amount: 1999,
    cycle: "Monthly",
    payment_method: "UPI AutoPay",
    status: "Active",
    next_billing_date: "03 Jan 2027",
    created_at: "2026-12-01 08:00:00"
  },
  {
    id: "sub-2",
    shop_name: "Srinivasa Poultry Mart",
    district: "Guntur",
    plan: "Growth ERP",
    amount: 19190,
    cycle: "Annual",
    payment_method: "Bank Transfer",
    status: "Active",
    next_billing_date: "15 Nov 2027",
    created_at: "2026-12-01 09:00:00"
  },
  {
    id: "sub-3",
    shop_name: "Sri Sai Wholesale Meats",
    district: "Tirupati",
    plan: "Growth ERP",
    amount: 1999,
    cycle: "Monthly",
    payment_method: "UPI AutoPay",
    status: "Active",
    next_billing_date: "01 Jan 2027",
    created_at: "2026-12-02 10:00:00"
  },
  {
    id: "sub-4",
    shop_name: "NTR Mutton House",
    district: "Vijayawada",
    plan: "Enterprise",
    amount: 3999,
    cycle: "Monthly",
    payment_method: "Card",
    status: "Active",
    next_billing_date: "10 Jan 2027",
    created_at: "2026-12-02 12:00:00"
  },
  {
    id: "sub-5",
    shop_name: "Amaravati Broilers",
    district: "Guntur",
    plan: "Starter Shop",
    amount: 999,
    cycle: "Monthly",
    payment_method: "UPI AutoPay",
    status: "Past Due",
    next_billing_date: "28 Nov 2026",
    created_at: "2026-12-03 07:00:00"
  }
];
async function getMongoD1Database(uri, dbName = "meatflow") {
  if (!globalThis.__meatflowMongoClients) {
    globalThis.__meatflowMongoClients = /* @__PURE__ */ new Map();
  }
  if (!globalThis.__meatflowMongoInitDone) {
    globalThis.__meatflowMongoInitDone = /* @__PURE__ */ new Set();
  }
  let clientPromise = globalThis.__meatflowMongoClients.get(uri);
  if (!clientPromise) {
    const client2 = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8e3
    });
    clientPromise = client2.connect().catch((err) => {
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
      db.collection("shops").createIndex({ id: 1 }, { unique: true }),
      db.collection("users").createIndex({ id: 1 }, { unique: true }),
      db.collection("users").createIndex({ shop_id: 1, mobile: 1 }, { unique: true }),
      db.collection("sessions").createIndex({ refresh_token_hash: 1 }, { unique: true }),
      db.collection("idempotency_keys").createIndex(
        { shop_id: 1, idem_key: 1, method: 1, path: 1 },
        { unique: true }
      ),
      db.collection("catalog_items").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("cut_inventory").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("livestock").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("customers").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("suppliers").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("transactions").createIndex({ shop_id: 1, txn_id: 1 }, { unique: true }),
      db.collection("payment_intents").createIndex({ shop_id: 1, id: 1 }, { unique: true }),
      db.collection("permissions").createIndex({ shop_id: 1, key: 1 }, { unique: true }),
      db.collection("demo_leads").createIndex({ id: 1 }, { unique: true }),
      db.collection("saas_subscriptions").createIndex({ id: 1 }, { unique: true })
    ]);
    const leadCount = await db.collection("demo_leads").countDocuments();
    if (leadCount === 0) {
      await db.collection("demo_leads").insertMany(DEFAULT_CRM_LEADS);
    }
    const subCount = await db.collection("saas_subscriptions").countDocuments();
    if (subCount === 0) {
      await db.collection("saas_subscriptions").insertMany(DEFAULT_SAAS_SUBS);
    }
    globalThis.__meatflowMongoInitDone.add(initKey);
  }
  const d1 = {
    prepare(query) {
      return new MongoD1PreparedStatement(db, query);
    },
    async batch(statements) {
      const results = [];
      for (const stmt of statements) {
        const s = stmt;
        results.push(await s.run());
      }
      return results;
    },
    async exec() {
      return { count: 0, duration: 0 };
    },
    async dump() {
      return new ArrayBuffer(0);
    }
  };
  return { d1, db, client };
}

// backend/src/index.ts
import { OpenAPIHono as OpenAPIHono13 } from "@hono/zod-openapi";
import { cors } from "hono/cors";

// backend/src/routes/admin.ts
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";

// backend/src/lib/crypto.ts
var DEV_FALLBACK_SECRET = "meatflow-local-dev-jwt-secret-change-in-production-2026";
function getJwtSecret(env) {
  if (env.JWT_SECRET && env.JWT_SECRET.trim().length > 0) {
    return env.JWT_SECRET;
  }
  if (env.ENVIRONMENT === "development" || !env.ENVIRONMENT) {
    return DEV_FALLBACK_SECRET;
  }
  throw new Error("JWT_SECRET must be configured in production");
}
function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
async function hashPassword(password, existingSaltHex) {
  const saltBytes = existingSaltHex ? fromHex(existingSaltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: 1e5,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return {
    hash: toHex(new Uint8Array(derived)),
    salt: toHex(saltBytes)
  };
}
async function verifyPassword(password, expectedHashHex, saltHex) {
  const { hash } = await hashPassword(password, saltHex);
  return timingSafeEqual(fromHex(hash), fromHex(expectedHashHex));
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}
function generateRandomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64Url(bytes);
}
async function getHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}
async function signJwt(payload, secret, ttlSeconds = 3600) {
  const now = Math.floor(Date.now() / 1e3);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds
  };
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await getHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}
async function verifyJwt(token, secret) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const key = await getHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1e3)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// backend/src/lib/datetime.ts
function formatNowIST(date = /* @__PURE__ */ new Date()) {
  const day = date.toLocaleString("en-GB", { day: "2-digit", timeZone: "Asia/Kolkata" });
  const month = date.toLocaleString("en-GB", { month: "short", timeZone: "Asia/Kolkata" });
  const time = date.toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  });
  return `${day} ${month}, ${time}`;
}
function formatDateIST(date = /* @__PURE__ */ new Date()) {
  const day = date.toLocaleString("en-GB", { day: "2-digit", timeZone: "Asia/Kolkata" });
  const month = date.toLocaleString("en-GB", { month: "short", timeZone: "Asia/Kolkata" });
  const year = date.toLocaleString("en-GB", { year: "numeric", timeZone: "Asia/Kolkata" });
  return `${day} ${month} ${year}`;
}
function getIstParts(date = /* @__PURE__ */ new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    weekday: "short"
  });
  const map = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const year = Number(map.year || 2026);
  const month = Number(map.month || 1);
  const day = Number(map.day || 1);
  const rawHour = Number(map.hour || 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    year,
    month,
    day,
    hour,
    weekday: map.weekday || "Mon",
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  };
}
function parseDateSafe(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  const normalized = raw.includes("T") || raw.endsWith("Z") ? raw : `${raw.replace(" ", "T")}Z`;
  const d = new Date(normalized);
  if (!Number.isNaN(d.getTime())) return d;
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

// backend/src/lib/sequences.ts
function uid(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}
async function nextSequentialCode(db, table, column, shopId, prefix, defaultStart, padWidth = 0) {
  const res = await db.prepare(`SELECT ${column} as code FROM ${table} WHERE shop_id = ? AND ${column} LIKE ?`).bind(shopId, `${prefix}%`).all();
  let maxNum = defaultStart - 1;
  for (const row of res.results) {
    const raw = String(row.code || "");
    if (!raw.startsWith(prefix)) continue;
    const tail = raw.slice(prefix.length);
    if (!/^\d+$/.test(tail)) continue;
    const n = Number.parseInt(tail, 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  const next = maxNum + 1;
  return `${prefix}${padWidth > 0 ? String(next).padStart(padWidth, "0") : next}`;
}
function normalizeCustomerMatchName(raw) {
  return String(raw || "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
}

// backend/src/lib/seedData.ts
var DEMO_SHOP_ID = "shop-demo-srilakshmi";
var DEMO_PASSWORD_SALT = "0123456789abcdef0123456789abcdef";
var DEMO_PASSWORD_HASH = "1b17a633aad756e896209dc4f787b982676e7c1e468d343ae52780535ba201a4";
var INITIAL_SHOP = {
  name: "Sri Lakshmi Chicken & Mutton",
  owner: "Ramesh Babu",
  mobile: "98480 22334",
  email: "owner@srilakshmimeats.in",
  address: "42-1-18, Benz Circle Main Road",
  state: "Andhra Pradesh",
  district: "NTR District",
  city: "Vijayawada",
  pin: "520010",
  gstin: "37AABCS1429B1Z5",
  branch: "Benz Circle (Main)",
  branches: ["Benz Circle (Main)", "Patamata Wholesale Yard"],
  language: "English (India)",
  receiptWidth: "80mm Thermal Printer",
  rules: {
    requireAdjustmentReason: true,
    warnWeightMismatch: true,
    protectShopPrices: true
  },
  categories: [
    "Poultry",
    "Chicken",
    "Mutton",
    "Goat",
    "Sheep",
    "Fish & Seafood",
    "Pork",
    "Beef / Buffalo",
    "Wholesale meat",
    "Retail meat"
  ],
  operations: [
    "Retail billing",
    "Wholesale billing",
    "Livestock sales",
    "Processing",
    "UPI",
    "Cash",
    "Credit billing"
  ]
};
var DEMO_USERS = [
  {
    id: "usr-demo-owner",
    name: "Ramesh Babu",
    mobile: "98480 22334",
    email: "owner@srilakshmimeats.in",
    role: "Owner"
  },
  {
    id: "usr-demo-cashier",
    name: "Suresh",
    mobile: "98480 55110",
    email: "cashier@srilakshmimeats.in",
    role: "Cashier"
  },
  {
    id: "usr-demo-processor",
    name: "Kiran",
    mobile: "98480 77442",
    email: "processor@srilakshmimeats.in",
    role: "Processor"
  }
];
var INITIAL_CATALOG = {
  chicken: [
    { id: "c1", name: "Chicken Curry Cut", retail: 280, wholesale: 260, stockKg: 24.5, unitLabel: "24.50 kg", low: false, image: "/images/chicken-curry-cut.jpg" },
    { id: "c2", name: "Chicken Boneless", retail: 380, wholesale: 350, stockKg: 12.75, unitLabel: "12.75 kg", low: true, image: "/images/chicken-boneless.jpg" },
    { id: "c3", name: "Whole Dressed Chicken", retail: 240, wholesale: 220, stockKg: 18.2, unitLabel: "18.20 kg", low: false, image: "/images/whole-chicken.jpg" },
    { id: "c4", name: "Skinless Chicken", retail: 265, wholesale: 245, stockKg: 14, unitLabel: "14.00 kg", low: false, image: "/images/whole-chicken.jpg" },
    { id: "c5", name: "Chicken Breast", retail: 340, wholesale: 315, stockKg: 9.4, unitLabel: "9.40 kg", low: false, image: "/images/chicken-boneless.jpg" },
    { id: "c6", name: "Chicken Legs & Drumsticks", retail: 290, wholesale: 270, stockKg: 8.4, unitLabel: "8.40 kg", low: false, image: "/images/chicken-curry-cut.jpg" },
    { id: "c7", name: "Chicken Wings", retail: 220, wholesale: 200, stockKg: 5.1, unitLabel: "5.10 kg", low: false, image: "/images/chicken-curry-cut.jpg" },
    { id: "c8", name: "Chicken Liver", retail: 160, wholesale: 140, stockKg: 3.8, unitLabel: "3.80 kg", low: false, image: "/images/chicken-curry-cut.jpg" }
  ],
  mutton: [
    { id: "m1", name: "Mutton Curry Cut", retail: 780, wholesale: 740, stockKg: 32.8, unitLabel: "32.80 kg", low: false, image: "/images/mutton-curry-cut.jpg" },
    { id: "m2", name: "Mutton Boneless", retail: 960, wholesale: 910, stockKg: 8.4, unitLabel: "8.40 kg", low: false, image: "/images/mutton-curry-cut.jpg" },
    { id: "m3", name: "Mutton Bones / Nalli", retail: 420, wholesale: 390, stockKg: 4.2, unitLabel: "4.20 kg", low: true, image: "/images/mutton-curry-cut.jpg" },
    { id: "m4", name: "Mutton Keema (Minced)", retail: 880, wholesale: 830, stockKg: 5.6, unitLabel: "5.60 kg", low: false, image: "/images/mutton-curry-cut.jpg" },
    { id: "m5", name: "Mutton Liver", retail: 620, wholesale: 580, stockKg: 3.1, unitLabel: "3.10 kg", low: false, image: "/images/mutton-curry-cut.jpg" }
  ],
  seafood: [
    { id: "f1", name: "Rohu Fish (Curry Cut)", retail: 240, wholesale: 215, stockKg: 19.5, unitLabel: "19.50 kg", low: false, image: "/images/fish-seafood.jpg" },
    { id: "f2", name: "Seer Fish (Vanjaram Steaks)", retail: 820, wholesale: 770, stockKg: 11.2, unitLabel: "11.20 kg", low: false, image: "/images/fish-seafood.jpg" },
    { id: "f3", name: "Katla Fish Steaks", retail: 260, wholesale: 235, stockKg: 14, unitLabel: "14.00 kg", low: false, image: "/images/fish-seafood.jpg" },
    { id: "f4", name: "Cleaned Prawns (Jhinga)", retail: 540, wholesale: 495, stockKg: 8.6, unitLabel: "8.60 kg", low: false, image: "/images/prawns.jpg" }
  ],
  pork: [
    { id: "p1", name: "Pork Curry Cut", retail: 360, wholesale: 330, stockKg: 16.4, unitLabel: "16.40 kg", low: false, image: "/images/pork-cuts.jpg" },
    { id: "p2", name: "Pork Belly (Skin-On)", retail: 420, wholesale: 390, stockKg: 9.8, unitLabel: "9.80 kg", low: false, image: "/images/pork-cuts.jpg" },
    { id: "p3", name: "Pork Ribs", retail: 380, wholesale: 350, stockKg: 7.5, unitLabel: "7.50 kg", low: false, image: "/images/pork-cuts.jpg" },
    { id: "p4", name: "Pork Boneless", retail: 440, wholesale: 410, stockKg: 6.2, unitLabel: "6.20 kg", low: false, image: "/images/pork-cuts.jpg" }
  ],
  beef: [
    { id: "b1", name: "Buffalo Curry Cut", retail: 340, wholesale: 315, stockKg: 21, unitLabel: "21.00 kg", low: false, image: "/images/beef-cuts.jpg" },
    { id: "b2", name: "Buffalo Boneless", retail: 410, wholesale: 385, stockKg: 15.4, unitLabel: "15.40 kg", low: false, image: "/images/beef-cuts.jpg" },
    { id: "b3", name: "Buffalo Tenderloin", retail: 460, wholesale: 430, stockKg: 8.2, unitLabel: "8.20 kg", low: false, image: "/images/beef-cuts.jpg" },
    { id: "b4", name: "Beef / Buffalo Ribs", retail: 320, wholesale: 295, stockKg: 10.5, unitLabel: "10.50 kg", low: false, image: "/images/beef-cuts.jpg" }
  ],
  other: [
    { id: "o1", name: "Country Chicken (Natu Kodi)", retail: 480, wholesale: 450, stockKg: 11.2, unitLabel: "11.20 kg", low: false, image: "/images/whole-chicken.jpg" },
    { id: "o2", name: "Duck Meat (Curry Cut)", retail: 390, wholesale: 360, stockKg: 6.5, unitLabel: "6.50 kg", low: false, image: "/images/chicken-curry-cut.jpg" },
    { id: "o3", name: "Quail (Bataer Dressed)", retail: 520, wholesale: 480, stockKg: 4.2, unitLabel: "4.20 kg", low: false, image: "/images/whole-chicken.jpg" },
    { id: "o4", name: "Farm Eggs (Tray of 30)", retail: 195, wholesale: 180, stockKg: 24, unitLabel: "24 trays", unit: "tray", low: false, image: "/images/farm-eggs.jpg" }
  ]
};
var INITIAL_LIVESTOCK = [
  { id: "CHK-2026-014", shortId: "CHK-014", category: "Chicken", breed: "Broiler", weight: 2.3, rate: 148, supplier: "Srinivasa Poultry Farm", status: "Available", date: "02 Dec 2026", image: "/images/live-chicken.jpg" },
  { id: "CHK-2026-015", shortId: "CHK-015", category: "Chicken", breed: "Broiler", weight: 2.5, rate: 148, supplier: "Srinivasa Poultry Farm", status: "Available", date: "02 Dec 2026", image: "/images/live-chicken.jpg" },
  { id: "CHK-2026-016", shortId: "CHK-016", category: "Chicken", breed: "Broiler", weight: 2.4, rate: 148, supplier: "Srinivasa Poultry Farm", status: "Available", date: "02 Dec 2026", image: "/images/live-chicken.jpg" },
  { id: "CHK-2026-017", shortId: "CHK-017", category: "Chicken", breed: "Broiler", weight: 2.65, rate: 148, supplier: "Srinivasa Poultry Farm", status: "Available", date: "02 Dec 2026", image: "/images/live-chicken.jpg" },
  { id: "GOT-2026-003", shortId: "GOT-003", category: "Goat", breed: "Osmanabadi", weight: 23.4, rate: 390, supplier: "Krishna Livestock Traders", status: "Available", date: "02 Dec 2026", image: "/images/live-goat.jpg" },
  { id: "GOT-2026-004", shortId: "GOT-004", category: "Goat", breed: "Osmanabadi", weight: 22.8, rate: 390, supplier: "Krishna Livestock Traders", status: "Available", date: "02 Dec 2026", image: "/images/live-goat.jpg" },
  { id: "SHP-2026-002", shortId: "SHP-002", category: "Sheep", breed: "Nellore Jodipi", weight: 22, rate: 370, supplier: "Guntur Mandi Livestock", status: "Available", date: "01 Dec 2026", image: "/images/live-goat.jpg" },
  { id: "DCK-2026-001", shortId: "DCK-001", category: "Duck", breed: "Kuttanad", weight: 2.15, rate: 260, supplier: "Srinivasa Poultry Farm", status: "Available", date: "02 Dec 2026", image: "/images/live-chicken.jpg" },
  { id: "CHK-2026-019", shortId: "CHK-019", category: "Chicken", breed: "Broiler", weight: 2.1, rate: 148, supplier: "Srinivasa Poultry Farm", status: "Dead", date: "03 Dec 2026", image: "/images/live-chicken.jpg" }
];
var INITIAL_CUT_INVENTORY = [
  { id: "cut-1", product: "Chicken Curry Cut", category: "Chicken", opening: 15, purchased: 8, processed: 20, sales: 18, wastage: 0.5, adjustments: 0, available: 24.5, reorder: 12, image: "/images/chicken-curry-cut.jpg" },
  { id: "cut-2", product: "Chicken Boneless", category: "Chicken", opening: 9, purchased: 0, processed: 11.25, sales: 7.2, wastage: 0.3, adjustments: 0, available: 12.75, reorder: 15, image: "/images/chicken-boneless.jpg" },
  { id: "cut-3", product: "Whole Dressed Chicken", category: "Chicken", opening: 12, purchased: 10, processed: 6.2, sales: 10, wastage: 0, adjustments: 0, available: 18.2, reorder: 10, image: "/images/whole-chicken.jpg" },
  { id: "cut-4", product: "Mutton Curry Cut", category: "Mutton", opening: 18.5, purchased: 0, processed: 25.3, sales: 10.5, wastage: 0.5, adjustments: 0, available: 32.8, reorder: 15, image: "/images/mutton-curry-cut.jpg" },
  { id: "cut-5", product: "Mutton Bones / Nalli", category: "Mutton", opening: 5, purchased: 0, processed: 3.2, sales: 4, wastage: 0, adjustments: 0, available: 4.2, reorder: 8, image: "/images/mutton-curry-cut.jpg" },
  { id: "cut-6", product: "Rohu Fish (Curry Cut)", category: "Seafood", opening: 10, purchased: 18, processed: 0, sales: 8.2, wastage: 0.3, adjustments: 0, available: 19.5, reorder: 10, image: "/images/fish-seafood.jpg" },
  { id: "cut-7", product: "Cleaned Prawns (Jhinga)", category: "Seafood", opening: 4, purchased: 9, processed: 0, sales: 4.4, wastage: 0, adjustments: 0, available: 8.6, reorder: 6, image: "/images/prawns.jpg" },
  { id: "cut-8", product: "Pork Curry Cut", category: "Pork", opening: 8, purchased: 12, processed: 0, sales: 3.6, wastage: 0, adjustments: 0, available: 16.4, reorder: 8, image: "/images/pork-cuts.jpg" },
  { id: "cut-9", product: "Buffalo Boneless", category: "Beef", opening: 11, purchased: 14, processed: 0, sales: 9.6, wastage: 0, adjustments: 0, available: 15.4, reorder: 10, image: "/images/beef-cuts.jpg" }
];
var INITIAL_CUSTOMER_ORDERS = [
  { id: "ORD-2026-214", customer: "Sai Caterers (Bulk)", type: "Advance & Bulk", items: "Chicken Curry Cut (25.00 kg), Mutton Curry Cut (10.00 kg)", summary: "Chicken & Mutton (35.00 kg)", total: 13900, advance: 5e3, balance: 8900, schedule: "03 Dec, 05:00 PM", status: "Ready" },
  { id: "ORD-2026-213", customer: "Venkateswara Hotel", type: "Delivery", items: "Chicken Boneless (12.00 kg)", summary: "Chicken Boneless (12.00 kg)", total: 4200, advance: 0, balance: 4200, schedule: "04 Dec, 07:30 AM", status: "Preparing" },
  { id: "ORD-2026-212", customer: "Balaji Function Hall", type: "Advance & Bulk", items: "Mutton Curry Cut (30.00 kg)", summary: "Mutton Curry Cut (30.00 kg)", total: 22200, advance: 1e4, balance: 12200, schedule: "05 Dec, 06:00 AM", status: "Confirmed" },
  { id: "ORD-2026-211", customer: "Annapurna Mess", type: "Pickup", items: "Rohu Fish (Curry Cut) (18.00 kg)", summary: "Rohu Fish (18.00 kg)", total: 3870, advance: 1500, balance: 2370, schedule: "04 Dec, 08:00 AM", status: "Confirmed" },
  { id: "ORD-2026-210", customer: "Srinivas Rao", type: "Pickup", items: "Cleaned Prawns (Jhinga) (4.00 kg)", summary: "Cleaned Prawns (4.00 kg)", total: 2160, advance: 1e3, balance: 1160, schedule: "03 Dec, 06:30 PM", status: "Ready" },
  { id: "ORD-2026-209", customer: "Kanakadurga Catering", type: "Delivery", items: "Buffalo Boneless (25.00 kg)", summary: "Buffalo Boneless (25.00 kg)", total: 9625, advance: 4e3, balance: 5625, schedule: "06 Dec, 05:30 AM", status: "Preparing" }
];
var INITIAL_PURCHASE_ORDERS = [
  { id: "PO-2026-041", supplier: "Srinivasa Poultry Farm", product: "Live Broiler Chicken", units: 40, expectedWt: 96, receivedWt: 0, rate: 148, value: 14208, delivery: "03 Dec 2026", status: "Pending", terms: "Pay on Delivery" },
  { id: "PO-2026-040", supplier: "Krishna Livestock Traders", product: "Live Goat (Osmanabadi)", units: 6, expectedWt: 140, receivedWt: 92.4, rate: 390, value: 54600, delivery: "02 Dec 2026", status: "Partial", terms: "7 Days Credit" },
  { id: "PO-2026-039", supplier: "Godavari Coastal Fisheries", product: "Rohu & Seer Fish Lot", units: 24, expectedWt: 55, receivedWt: 54.6, rate: 185, value: 10101, delivery: "01 Dec 2026", status: "Completed", terms: "Advance Paid" }
];
var INITIAL_LEDGER = [
  { id: "led-1", datetime: "03 Dec, 11:24 AM", ref: "INV-2026-1084", product: "Live Chicken", type: "Live Sale", category: "Sales (-)", change: "-2 units (-4.80 kg)", balance: "20 units (48.50 kg)", user: "Suresh (Cashier)", notes: "POS counter sale" },
  { id: "led-2", datetime: "03 Dec, 09:42 AM", ref: "INV-2026-1082", product: "Chicken Curry Cut", type: "POS Sale", category: "Sales (-)", change: "-0.50 kg", balance: "24.50 kg", user: "Suresh (Cashier)", notes: "Retail counter bill" },
  { id: "led-3", datetime: "03 Dec, 07:45 AM", ref: "PROC-2026-088", product: "Chicken Curry Cut", type: "Processing (+)", category: "Processing (+)", change: "+14.00 kg", balance: "25.00 kg", user: "Kiran (Processor)", notes: "From 12 broilers (71.0% yield)" },
  { id: "led-4", datetime: "03 Dec, 06:15 AM", ref: "CHK-2026-019", product: "Live Chicken", type: "Mortality", category: "Adjustments", change: "-1 unit (-2.10 kg)", balance: "22 units (53.30 kg)", user: "Kiran (Processor)", notes: "Pending owner review" },
  { id: "led-5", datetime: "02 Dec, 06:30 PM", ref: "ADJ-2026-019", product: "Chicken Boneless", type: "Adjustment", category: "Adjustments", change: "-0.30 kg", balance: "12.75 kg", user: "Ramesh Babu", notes: "Chiller trim & moisture loss" }
];
var INITIAL_MARKET_RATES = [
  { id: "mr-1", category: "Chicken", product: "Live Broiler Chicken", sub: "AP Poultry Feed", marketRef: 198, prevRef: 194, delta: "+\u20B94", source: "Vijayawada \xB7 AP Poultry", dataStatus: "Demo Ref", shopRetail: 200, shopWholesale: 188, syncedAt: "03 Dec, 07:30 AM", isChickenApi: true, image: "/images/live-chicken.jpg" },
  { id: "mr-2", category: "Chicken", product: "Whole Dressed Chicken", sub: "Skin-on dressed", marketRef: 235, prevRef: 230, delta: "+\u20B95", source: "Vijayawada \xB7 AP Poultry", dataStatus: "Demo Ref", shopRetail: 240, shopWholesale: 220, syncedAt: "03 Dec, 07:30 AM", isChickenApi: true, image: "/images/whole-chicken.jpg" },
  { id: "mr-3", category: "Chicken", product: "Chicken Curry Cut", sub: "Skinless pieces", marketRef: 275, prevRef: 270, delta: "+\u20B95", source: "Guntur Market \xB7 Local", dataStatus: "Demo Ref", shopRetail: 280, shopWholesale: 260, syncedAt: "03 Dec, 07:30 AM", isChickenApi: true, image: "/images/chicken-curry-cut.jpg" },
  { id: "mr-4", category: "Chicken", product: "Chicken Boneless", sub: "Breast & thigh", marketRef: 370, prevRef: 360, delta: "+\u20B910", source: "Vijayawada \xB7 Local", dataStatus: "Demo Ref", shopRetail: 380, shopWholesale: 350, syncedAt: "03 Dec, 07:30 AM", isChickenApi: true, image: "/images/chicken-boneless.jpg" },
  { id: "mr-5", category: "Chicken", product: "Country Chicken (Natu Kodi)", sub: "Live / dressed avg", marketRef: 420, prevRef: 420, delta: "0", source: "Vijayawada \xB7 Local", dataStatus: "Demo Ref", shopRetail: 480, shopWholesale: 450, syncedAt: "03 Dec, 07:30 AM", isChickenApi: true, image: "/images/whole-chicken.jpg" },
  { id: "mr-6", category: "Mutton", product: "Live Goat", sub: "Osmanabadi live", marketRef: 455, prevRef: 455, delta: "0", source: "Kankipadu Mandi", dataStatus: "Manual", shopRetail: 460, shopWholesale: 440, syncedAt: "03 Dec, 06:45 AM", isChickenApi: false, image: "/images/live-goat.jpg" },
  { id: "mr-7", category: "Mutton", product: "Mutton Curry Cut", sub: "Bone-in curry cut", marketRef: 770, prevRef: 770, delta: "0", source: "Vijayawada Avg", dataStatus: "Manual", shopRetail: 780, shopWholesale: 740, syncedAt: "03 Dec, 06:45 AM", isChickenApi: false, image: "/images/mutton-curry-cut.jpg" },
  { id: "mr-8", category: "Seafood", product: "Rohu Fish (Curry Cut)", sub: "Freshwater steaks", marketRef: 230, prevRef: 225, delta: "+\u20B95", source: "Bhavanipuram Fish Market", dataStatus: "Manual", shopRetail: 240, shopWholesale: 215, syncedAt: "03 Dec, 06:30 AM", isChickenApi: false, image: "/images/fish-seafood.jpg" },
  { id: "mr-9", category: "Seafood", product: "Cleaned Prawns (Jhinga)", sub: "Deveined tail-on", marketRef: 520, prevRef: 510, delta: "+\u20B910", source: "Machilipatnam Coastal", dataStatus: "Manual", shopRetail: 540, shopWholesale: 495, syncedAt: "03 Dec, 06:30 AM", isChickenApi: false, image: "/images/prawns.jpg" },
  { id: "mr-10", category: "Pork", product: "Pork Curry Cut", sub: "Shoulder & leg trim", marketRef: 345, prevRef: 345, delta: "0", source: "Vijayawada Local", dataStatus: "Manual", shopRetail: 360, shopWholesale: 330, syncedAt: "03 Dec, 07:00 AM", isChickenApi: false, image: "/images/pork-cuts.jpg" },
  { id: "mr-11", category: "Beef", product: "Buffalo Boneless", sub: "Lean carabeef cubes", marketRef: 395, prevRef: 390, delta: "+\u20B95", source: "Guntur Wholesale Yard", dataStatus: "Manual", shopRetail: 410, shopWholesale: 385, syncedAt: "03 Dec, 07:00 AM", isChickenApi: false, image: "/images/beef-cuts.jpg" }
];
var INITIAL_CUSTOMERS = [
  { id: "cust-1", name: "Venkateswara Hotel", mobile: "98481 44556", category: "Wholesale", orders: 46, totalPurchases: 284500, pending: 6200, lastPurchase: "03 Dec 2026" },
  { id: "cust-2", name: "Sai Caterers", mobile: "99890 33221", category: "Wholesale", orders: 18, totalPurchases: 142e3, pending: 4850, lastPurchase: "02 Dec 2026" },
  { id: "cust-3", name: "Balaji Mess", mobile: "98492 66110", category: "Wholesale", orders: 21, totalPurchases: 96400, pending: 2400, lastPurchase: "01 Dec 2026" },
  { id: "cust-4", name: "Raju Retail", mobile: "97012 44880", category: "Retail", orders: 12, totalPurchases: 18900, pending: 1200, lastPurchase: "01 Dec 2026" },
  { id: "cust-5", name: "Srinivas Rao", mobile: "98480 11223", category: "Retail", orders: 24, totalPurchases: 14280, pending: 0, lastPurchase: "03 Dec 2026" },
  { id: "cust-6", name: "Padma Devi", mobile: "94401 77889", category: "Retail", orders: 15, totalPurchases: 11450, pending: 0, lastPurchase: "02 Dec 2026" }
];
var INITIAL_SUPPLIERS = [
  { id: "sup-1", name: "Srinivasa Poultry Farm", contact: "98482 10203", category: "Live Broiler & Poultry", totalPurchases: 845e3, paid: 830792, payable: 14208, lastPurchase: "03 Dec 2026", status: "Active" },
  { id: "sup-2", name: "Krishna Livestock Traders", contact: "98660 88990", category: "Live Goats & Buffalo", totalPurchases: 612e3, paid: 583408, payable: 28592, lastPurchase: "02 Dec 2026", status: "Active" },
  { id: "sup-3", name: "Godavari Coastal Fisheries", contact: "94901 22331", category: "Rohu, Seer Fish & Prawns", totalPurchases: 383e3, paid: 383e3, payable: 0, lastPurchase: "01 Dec 2026", status: "Active" }
];
var INITIAL_TRANSACTIONS = [
  {
    txnId: "TXN-9042",
    invoiceId: "INV-2026-1084",
    customer: "Walk-in Customer",
    product: "Live Chicken (4.80 kg)",
    detail: "2 Live Chickens (4.80 kg @ \u20B9200/kg)",
    type: "Full payment",
    method: "UPI",
    billValue: 960,
    collected: 960,
    datetime: "03 Dec, 11:24 AM",
    date: "03 Dec 2026",
    status: "Paid",
    branch: "Benz Circle (Main)",
    discount: 0,
    notes: "",
    items: [{ name: "Live Chicken", weight: 4.8, rate: 200, isLivestock: true, units: 2 }]
  },
  {
    txnId: "TXN-9041",
    invoiceId: "INV-2026-1083",
    customer: "Venkateswara Hotel",
    product: "Mutton & Boneless (13 kg)",
    detail: "Mutton Curry Cut (8.00 kg) + Chicken Boneless (5.00 kg)",
    type: "Partial payment",
    method: "Credit",
    billValue: 8140,
    collected: 4e3,
    datetime: "03 Dec, 10:15 AM",
    date: "03 Dec 2026",
    status: "Partial",
    branch: "Benz Circle (Main)",
    discount: 0,
    notes: "",
    items: [
      { name: "Mutton Curry Cut", weight: 8, rate: 740, isLivestock: false },
      { name: "Chicken Boneless", weight: 5, rate: 350, isLivestock: false }
    ]
  },
  {
    txnId: "TXN-9040",
    invoiceId: "INV-2026-1082",
    customer: "Srinivas Rao",
    product: "Chicken Curry Cut (0.50 kg)",
    detail: "Chicken Curry Cut (0.50 kg @ \u20B9280/kg)",
    type: "Full payment",
    method: "Cash",
    billValue: 140,
    collected: 140,
    datetime: "03 Dec, 09:42 AM",
    date: "03 Dec 2026",
    status: "Paid",
    branch: "Benz Circle (Main)",
    discount: 0,
    notes: "",
    items: [{ name: "Chicken Curry Cut", weight: 0.5, rate: 280, isLivestock: false }]
  },
  {
    txnId: "TXN-9039",
    invoiceId: "INV-2026-1081",
    customer: "Sai Caterers",
    product: "Seer Fish & Prawns (10 kg)",
    detail: "Seer Fish Steaks (6.00 kg) + Cleaned Prawns (4.00 kg)",
    type: "Credit invoice",
    method: "Bank",
    billValue: 6600,
    collected: 0,
    datetime: "02 Dec, 06:20 PM",
    date: "02 Dec 2026",
    status: "Pending",
    branch: "Patamata Wholesale Yard",
    discount: 0,
    notes: "",
    items: [
      { name: "Seer Fish (Vanjaram Steaks)", weight: 6, rate: 770, isLivestock: false },
      { name: "Cleaned Prawns (Jhinga)", weight: 4, rate: 495, isLivestock: false }
    ]
  },
  {
    txnId: "TXN-9038",
    invoiceId: "INV-2026-1080",
    customer: "Padma Devi",
    product: "Mutton Curry Cut (1.50 kg)",
    detail: "Mutton Curry Cut (1.50 kg @ \u20B9780/kg)",
    type: "Full payment",
    method: "UPI",
    billValue: 1170,
    collected: 1170,
    datetime: "02 Dec, 04:15 PM",
    date: "02 Dec 2026",
    status: "Paid",
    branch: "Benz Circle (Main)",
    discount: 0,
    notes: "",
    items: [{ name: "Mutton Curry Cut", weight: 1.5, rate: 780, isLivestock: false }]
  }
];
var INITIAL_HELD_BILLS = [
  {
    id: "held-demo-1",
    branch: "Benz Circle (Main)",
    label: "Counter Hold #1",
    customerName: "Walk-in Customer",
    priceTier: "retail",
    items: [{ id: "held-1", name: "Mutton Curry Cut", weight: 1.5, rate: 780, isLivestock: false, units: 0 }],
    discount: 0,
    notes: "",
    createdBy: "Suresh"
  },
  {
    id: "held-demo-2",
    branch: "Benz Circle (Main)",
    label: "Counter Hold #2",
    customerName: "Walk-in Customer",
    priceTier: "retail",
    items: [{ id: "held-2", name: "Chicken Boneless", weight: 1, rate: 380, isLivestock: false, units: 0 }],
    discount: 0,
    notes: "",
    createdBy: "Suresh"
  }
];
var INITIAL_PROCESSING_HISTORY = [
  { id: "PROC-2026-088", date: "03 Dec 2026", category: "Chicken (Broiler)", units: 12, inputKg: 28.4, outputKg: 20.15, yieldPct: 71, operator: "Kiran", status: "Completed" },
  { id: "PROC-2026-087", date: "02 Dec 2026", category: "Goat (Osmanabadi)", units: 2, inputKg: 46, outputKg: 25.3, yieldPct: 55, operator: "Raju", status: "Completed" }
];
var INITIAL_NOTIFICATIONS = [
  { id: "n-1", type: "Livestock Deaths", badge: "Critical", tone: "danger", title: "Livestock Death Requires Owner Review \u2014 CHK-2026-019", desc: "1 broiler (2.10 kg) marked deceased by Kiran at 06:15 AM.", actionLabel: "Review record", actionPath: "/livestock", read: false },
  { id: "n-2", type: "Low & Critical Stock", badge: "Low stock", tone: "warning", title: "Chicken Boneless Below Reorder Threshold", desc: "12.75 kg remaining vs 15.00 kg reorder level.", actionLabel: "Process batch", actionPath: "/processing", read: false },
  { id: "n-3", type: "Low & Critical Stock", badge: "Low stock", tone: "warning", title: "Mutton Bones / Nalli Below Reorder Threshold", desc: "4.20 kg remaining vs 8.00 kg reorder level.", actionLabel: "View inventory", actionPath: "/cut-inventory", read: false },
  { id: "n-4", type: "Pending Payments", badge: "Purchase", tone: "info", title: "Pending Purchase Receipt \u2014 PO-2026-041", desc: "40 live broilers from Srinivasa Poultry Farm due today.", actionLabel: "Receive goods", actionPath: "/purchase-orders", read: false },
  { id: "n-5", type: "API & Sync", badge: "Price Sync", tone: "info", title: "Chicken Prices API Synced (07:30 AM)", desc: "Vijayawada & Guntur reference rates ready for owner verification.", actionLabel: "Verify rates", actionPath: "/market-prices", read: false }
];
var INITIAL_PERMISSIONS = [
  { key: "pos", label: "Create POS bills", Owner: true, Admin: true, Cashier: true, "Inventory Mgr": false, Processor: false },
  { key: "refunds", label: "Cancel bills & issue refunds", Owner: true, Admin: true, Cashier: false, "Inventory Mgr": false, Processor: false },
  { key: "prices", label: "Edit selling prices", Owner: true, Admin: true, Cashier: false, "Inventory Mgr": false, Processor: false },
  { key: "process", label: "Process livestock batches", Owner: true, Admin: true, Cashier: false, "Inventory Mgr": true, Processor: true },
  { key: "reports", label: "View financial reports", Owner: true, Admin: true, Cashier: false, "Inventory Mgr": false, Processor: false }
];
var INITIAL_ACTIVITY_LOGS = [
  { id: "log-1", actor: "Ramesh Babu (Owner)", action: "approved Mutton Curry Cut rate \u20B9780/kg", time: "03 Dec, 08:10 AM" },
  { id: "log-2", actor: "Kiran (Processor)", action: "completed batch PROC-2026-088 (71.0% yield)", time: "03 Dec, 07:45 AM" },
  { id: "log-3", actor: "Suresh (Cashier)", action: "issued invoice INV-2026-1084 (\u20B9960 via UPI)", time: "03 Dec, 11:24 AM" }
];

// backend/src/lib/shopState.ts
function maskVal(v) {
  const s = (v || "").trim();
  if (!s) return "";
  if (s.length <= 4) return "\u2022\u2022\u2022\u2022";
  return `\u2022\u2022\u2022\u2022\u2022\u2022${s.slice(-4)}`;
}
function mapShopRow(row) {
  const provider = String(row.upi_provider || "DIRECT_VPA");
  return {
    id: row.id,
    name: row.name,
    owner: row.owner_name,
    mobile: row.mobile,
    email: row.email,
    address: row.address,
    state: row.state,
    district: row.district,
    city: row.city,
    pin: row.pin,
    gstin: row.gstin,
    branch: row.branch,
    branches: JSON.parse(row.branches_json || "[]"),
    language: row.language,
    receiptWidth: row.receipt_width,
    rules: JSON.parse(row.rules_json || "{}"),
    categories: JSON.parse(row.categories_json || "[]"),
    enabledProducts: JSON.parse(row.enabled_products_json || "[]"),
    operations: JSON.parse(row.operations_json || "[]"),
    isDemo: Boolean(row.is_demo),
    upiVpa: row.upi_vpa || "",
    upiPayeeName: row.upi_payee_name || row.name,
    autoPrintUpi: row.auto_print_upi !== void 0 ? Boolean(row.auto_print_upi) : true,
    upiProvider: provider,
    upiMerchantId: row.upi_merchant_id || "",
    upiApiKey: maskVal(row.upi_api_key),
    hasUpiApiSecret: Boolean((row.upi_api_secret || "").trim()),
    hasUpiWebhookSecret: Boolean((row.upi_webhook_secret || "").trim()),
    upiSaltIndex: row.upi_salt_index || "1",
    upiEnv: row.upi_env || "SANDBOX",
    upiUniquePaise: Boolean(row.upi_unique_paise),
    platformFeePerOrder: Number(row.platform_fee_per_order || 0)
  };
}
async function loadShopBootstrap(db, shopId) {
  const [
    shopRow,
    catalogRes,
    cutRes,
    livestockRes,
    custOrdersRes,
    poRes,
    ledgerRes,
    ratesRes,
    customersRes,
    suppliersRes,
    txnsRes,
    procRes,
    notifRes,
    permRes,
    logsRes,
    staffRes,
    heldRes,
    tokensRes,
    upiEconRow
  ] = await Promise.all([
    db.prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first(),
    db.prepare("SELECT * FROM catalog_items WHERE shop_id = ? ORDER BY sort_order ASC, name ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM cut_inventory WHERE shop_id = ? ORDER BY sort_order ASC, product ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM livestock WHERE shop_id = ? ORDER BY created_at DESC, id DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM customer_orders WHERE shop_id = ? ORDER BY created_at DESC, id DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM purchase_orders WHERE shop_id = ? ORDER BY created_at DESC, id DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM stock_ledger WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM market_rates WHERE shop_id = ? ORDER BY sort_order ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM customers WHERE shop_id = ? ORDER BY created_at DESC, id ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM suppliers WHERE shop_id = ? ORDER BY created_at DESC, id ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM transactions WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM processing_history WHERE shop_id = ? ORDER BY created_at DESC, id DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM notifications WHERE shop_id = ? ORDER BY created_at DESC, id ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM permissions WHERE shop_id = ? ORDER BY sort_order ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM activity_logs WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100").bind(shopId).all(),
    db.prepare("SELECT id, name, mobile, email, role, is_active, created_at FROM users WHERE shop_id = ? ORDER BY created_at ASC").bind(shopId).all(),
    db.prepare("SELECT * FROM held_bills WHERE shop_id = ? ORDER BY created_at DESC").bind(shopId).all(),
    db.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100").bind(shopId).all(),
    db.prepare(
      `SELECT
          COUNT(*) as upi_orders_count,
          COALESCE(SUM(amount), 0) as total_upi_collected,
          COALESCE(SUM(mdr_fee), 0) as total_mdr_fee,
          COALESCE(SUM(estimated_savings), 0) as total_gateway_savings,
          COALESCE(SUM(platform_commission), 0) as total_platform_commission
         FROM payment_intents WHERE shop_id = ? AND status = 'PAID'`
    ).bind(shopId).first()
  ]);
  if (!shopRow) return null;
  const catalog = {
    chicken: [],
    mutton: [],
    seafood: [],
    pork: [],
    beef: [],
    other: []
  };
  for (const r of catalogRes.results) {
    const key = String(r.category_key || "other");
    if (!catalog[key]) catalog[key] = [];
    catalog[key].push({
      id: r.id,
      name: r.name,
      retail: Number(r.retail),
      wholesale: Number(r.wholesale),
      ...r.bulk !== null && r.bulk !== void 0 ? { bulk: Number(r.bulk) } : {},
      stockKg: Number(r.stock_kg),
      unitLabel: r.unit_label,
      ...r.unit ? { unit: r.unit } : {},
      low: Boolean(r.low),
      image: r.image
    });
  }
  return {
    shop: mapShopRow(shopRow),
    chickenApiDismissed: Boolean(shopRow.chicken_api_dismissed),
    catalog,
    cutInventory: cutRes.results.map((r) => ({
      id: r.id,
      product: r.product,
      category: r.category,
      opening: Number(r.opening),
      purchased: Number(r.purchased),
      processed: Number(r.processed),
      sales: Number(r.sales),
      wastage: Number(r.wastage),
      adjustments: Number(r.adjustments),
      available: Number(r.available),
      reorder: Number(r.reorder),
      image: r.image
    })),
    livestock: livestockRes.results.map((r) => ({
      id: r.id,
      shortId: r.short_id,
      category: r.category,
      breed: r.breed,
      weight: Number(r.weight),
      rate: Number(r.rate),
      supplier: r.supplier,
      status: r.status,
      mortalityReviewed: Boolean(r.mortality_reviewed),
      date: r.date,
      image: r.image
    })),
    customerOrders: custOrdersRes.results.map((r) => ({
      id: r.id,
      customer: r.customer,
      type: r.type,
      items: r.items,
      summary: r.summary,
      total: Number(r.total),
      advance: Number(r.advance),
      balance: Number(r.balance),
      schedule: r.schedule,
      status: r.status,
      branch: r.branch || shopRow.branch
    })),
    purchaseOrders: poRes.results.map((r) => ({
      id: r.id,
      supplier: r.supplier,
      product: r.product,
      units: Number(r.units),
      expectedWt: Number(r.expected_wt),
      receivedWt: Number(r.received_wt),
      rate: Number(r.rate),
      value: Number(r.value),
      delivery: r.delivery,
      status: r.status,
      terms: r.terms,
      branch: r.branch || shopRow.branch
    })),
    ledger: ledgerRes.results.map((r) => ({
      id: r.id,
      datetime: r.datetime,
      ref: r.ref,
      product: r.product,
      type: r.type,
      category: r.category,
      change: r.change,
      balance: r.balance,
      user: r.user_name,
      notes: r.notes,
      branch: r.branch || shopRow.branch
    })),
    marketRates: ratesRes.results.map((r) => ({
      id: r.id,
      category: r.category,
      product: r.product,
      sub: r.sub,
      marketRef: Number(r.market_ref),
      prevRef: Number(r.prev_ref),
      delta: r.delta,
      source: r.source,
      dataStatus: r.data_status,
      shopRetail: Number(r.shop_retail),
      shopWholesale: Number(r.shop_wholesale),
      syncedAt: r.synced_at,
      isChickenApi: Boolean(r.is_chicken_api),
      image: r.image
    })),
    customers: customersRes.results.map((r) => ({
      id: r.id,
      name: r.name,
      mobile: r.mobile,
      category: r.category,
      orders: Number(r.orders),
      totalPurchases: Number(r.total_purchases),
      pending: Number(r.pending),
      lastPurchase: r.last_purchase
    })),
    suppliers: suppliersRes.results.map((r) => ({
      id: r.id,
      name: r.name,
      contact: r.contact,
      category: r.category,
      totalPurchases: Number(r.total_purchases),
      paid: Number(r.paid),
      payable: Number(r.payable),
      lastPurchase: r.last_purchase,
      status: r.status
    })),
    transactions: txnsRes.results.map((r) => ({
      txnId: r.txn_id,
      invoiceId: r.invoice_id,
      customer: r.customer,
      product: r.product,
      detail: r.detail,
      type: r.type,
      method: r.method,
      billValue: Number(r.bill_value),
      collected: Number(r.collected),
      datetime: r.datetime,
      date: r.date,
      status: r.status,
      branch: r.branch || shopRow.branch,
      discount: Number(r.discount || 0),
      notes: r.notes || "",
      items: JSON.parse(String(r.items_json || "[]")),
      animalIds: JSON.parse(String(r.animal_ids_json || "[]")),
      createdIso: r.created_iso || r.created_at || ""
    })),
    processingHistory: procRes.results.map((r) => ({
      id: r.id,
      date: r.date,
      category: r.category,
      units: Number(r.units),
      inputKg: Number(r.input_kg),
      outputKg: Number(r.output_kg),
      yieldPct: Number(r.yield_pct),
      operator: r.operator,
      status: r.status,
      branch: r.branch || shopRow.branch
    })),
    notifications: notifRes.results.map((r) => ({
      id: r.id,
      type: r.type,
      badge: r.badge,
      tone: r.tone,
      title: r.title,
      desc: r.desc,
      actionLabel: r.action_label,
      actionPath: r.action_path,
      read: Boolean(r.read)
    })),
    permissions: permRes.results.map((r) => ({
      key: r.key,
      label: r.label,
      Owner: Boolean(r.owner_allowed),
      Admin: Boolean(r.admin_allowed),
      Cashier: Boolean(r.cashier_allowed),
      "Inventory Mgr": Boolean(r.inventory_mgr_allowed),
      Processor: Boolean(r.processor_allowed)
    })),
    activityLogs: logsRes.results.map((r) => ({
      id: r.id,
      actor: r.actor,
      action: r.action,
      time: r.time
    })),
    staffMembers: staffRes.results.map((r) => ({
      id: r.id,
      name: r.name,
      mobile: r.mobile,
      email: r.email,
      role: r.role === "POS Cashier" ? "Cashier" : r.role,
      isActive: Boolean(r.is_active)
    })),
    heldBills: heldRes.results.map((r) => ({
      id: r.id,
      branch: r.branch,
      label: r.label,
      customerName: r.customer_name,
      priceTier: r.price_tier,
      items: JSON.parse(String(r.items_json || "[]")),
      discount: Number(r.discount || 0),
      notes: String(r.notes || ""),
      createdBy: r.created_by
    })),
    cutterTokens: tokensRes.results.map((r) => ({
      id: r.id,
      branch: r.branch,
      tokenCode: r.token_code,
      pickupSecret: r.pickup_secret,
      pickupQrPayload: `MEATFLOW:PICKUP:${r.id}:${r.token_code}:${r.pickup_secret}`,
      invoiceId: r.invoice_id,
      txnId: r.txn_id,
      paymentIntentId: r.payment_intent_id,
      customerName: r.customer_name,
      items: JSON.parse(String(r.items_json || "[]")),
      totalAmount: Number(r.total_amount || 0),
      paymentMode: r.payment_mode,
      cutterStatus: r.cutter_status,
      calledAt: r.called_at,
      handedOverAt: r.handed_over_at,
      handedOverBy: r.handed_over_by,
      createdAt: r.created_at
    })),
    upiEconomics: {
      upiOrdersCount: Number(upiEconRow?.upi_orders_count || 0),
      totalUpiCollected: Number(upiEconRow?.total_upi_collected || 0),
      totalMdrFee: Number(upiEconRow?.total_mdr_fee || 0),
      totalGatewaySavings: Number(upiEconRow?.total_gateway_savings || 0),
      totalPlatformCommission: Number(upiEconRow?.total_platform_commission || 0)
    }
  };
}
async function resetDemoShopData(db, shopId = DEMO_SHOP_ID) {
  const stmts = [];
  const tables = [
    "idempotency_keys",
    "cutter_tokens",
    "payment_intents",
    "held_bills",
    "catalog_items",
    "cut_inventory",
    "livestock",
    "customer_orders",
    "purchase_orders",
    "stock_ledger",
    "market_rates",
    "customers",
    "suppliers",
    "transactions",
    "processing_history",
    "notifications",
    "permissions",
    "activity_logs"
  ];
  for (const t of tables) {
    stmts.push(db.prepare(`DELETE FROM ${t} WHERE shop_id = ?`).bind(shopId));
  }
  stmts.push(
    db.prepare(
      `INSERT OR REPLACE INTO shops (
          id, name, owner_name, mobile, email, address, state, district, city, pin, gstin,
          branch, branches_json, language, receipt_width, rules_json, categories_json,
          enabled_products_json, operations_json, chicken_api_dismissed, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
    ).bind(
      shopId,
      INITIAL_SHOP.name,
      INITIAL_SHOP.owner,
      INITIAL_SHOP.mobile,
      INITIAL_SHOP.email,
      INITIAL_SHOP.address,
      INITIAL_SHOP.state,
      INITIAL_SHOP.district,
      INITIAL_SHOP.city,
      INITIAL_SHOP.pin,
      INITIAL_SHOP.gstin,
      INITIAL_SHOP.branch,
      JSON.stringify(INITIAL_SHOP.branches),
      INITIAL_SHOP.language,
      INITIAL_SHOP.receiptWidth,
      JSON.stringify(INITIAL_SHOP.rules),
      JSON.stringify(INITIAL_SHOP.categories),
      JSON.stringify([]),
      JSON.stringify(INITIAL_SHOP.operations)
    )
  );
  for (const u of DEMO_USERS) {
    stmts.push(
      db.prepare(
        "INSERT OR IGNORE INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(u.id, shopId, u.name, u.mobile, u.email, u.role, DEMO_PASSWORD_HASH, DEMO_PASSWORD_SALT)
    );
  }
  let sortIdx = 1;
  for (const [catKey, items] of Object.entries(INITIAL_CATALOG)) {
    for (const item of items) {
      stmts.push(
        db.prepare(
          "INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(
          shopId,
          item.id,
          catKey,
          item.name,
          item.retail,
          item.wholesale,
          item.bulk ?? null,
          item.stockKg,
          item.unit ?? null,
          item.unitLabel,
          item.low ? 1 : 0,
          item.image,
          sortIdx++
        )
      );
    }
  }
  for (const a of INITIAL_LIVESTOCK) {
    stmts.push(
      db.prepare(
        "INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, a.id, a.shortId, a.category, a.breed, a.weight, a.rate, a.supplier, a.status, a.date, a.image)
    );
  }
  let cutOrder = 1;
  for (const c of INITIAL_CUT_INVENTORY) {
    stmts.push(
      db.prepare(
        "INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        c.id,
        c.product,
        c.category,
        c.opening,
        c.purchased,
        c.processed,
        c.sales,
        c.wastage,
        c.adjustments,
        c.available,
        c.reorder,
        c.image,
        cutOrder++
      )
    );
  }
  for (const o of INITIAL_CUSTOMER_ORDERS) {
    stmts.push(
      db.prepare(
        "INSERT INTO customer_orders (shop_id, id, customer, type, items, summary, total, advance, balance, schedule, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, o.id, o.customer, o.type, o.items, o.summary, o.total, o.advance, o.balance, o.schedule, o.status)
    );
  }
  for (const po of INITIAL_PURCHASE_ORDERS) {
    stmts.push(
      db.prepare(
        "INSERT INTO purchase_orders (shop_id, id, supplier, product, units, expected_wt, received_wt, rate, value, delivery, status, terms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, po.id, po.supplier, po.product, po.units, po.expectedWt, po.receivedWt, po.rate, po.value, po.delivery, po.status, po.terms)
    );
  }
  for (const l of INITIAL_LEDGER) {
    stmts.push(
      db.prepare(
        "INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, l.id, l.datetime, l.ref, l.product, l.type, l.category, l.change, l.balance, l.user, l.notes)
    );
  }
  let mrOrder = 1;
  for (const mr of INITIAL_MARKET_RATES) {
    stmts.push(
      db.prepare(
        "INSERT INTO market_rates (shop_id, id, category, product, sub, market_ref, prev_ref, delta, source, data_status, shop_retail, shop_wholesale, synced_at, is_chicken_api, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        mr.id,
        mr.category,
        mr.product,
        mr.sub,
        mr.marketRef,
        mr.prevRef,
        mr.delta,
        mr.source,
        mr.dataStatus,
        mr.shopRetail,
        mr.shopWholesale,
        mr.syncedAt,
        mr.isChickenApi ? 1 : 0,
        mr.image,
        mrOrder++
      )
    );
  }
  for (const cust of INITIAL_CUSTOMERS) {
    stmts.push(
      db.prepare(
        "INSERT INTO customers (shop_id, id, name, mobile, category, orders, total_purchases, pending, last_purchase) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, cust.id, cust.name, cust.mobile, cust.category, cust.orders, cust.totalPurchases, cust.pending, cust.lastPurchase)
    );
  }
  for (const sup of INITIAL_SUPPLIERS) {
    stmts.push(
      db.prepare(
        "INSERT INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, sup.id, sup.name, sup.contact, sup.category, sup.totalPurchases, sup.paid, sup.payable, sup.lastPurchase, sup.status)
    );
  }
  for (const txn of INITIAL_TRANSACTIONS) {
    stmts.push(
      db.prepare(
        "INSERT INTO transactions (shop_id, txn_id, invoice_id, customer, product, detail, type, method, bill_value, collected, datetime, date, status, branch, discount, notes, items_json, created_iso) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        txn.txnId,
        txn.invoiceId,
        txn.customer,
        txn.product,
        txn.detail,
        txn.type,
        txn.method,
        txn.billValue,
        txn.collected,
        txn.datetime,
        txn.date,
        txn.status,
        txn.branch || INITIAL_SHOP.branch,
        txn.discount || 0,
        txn.notes || "",
        JSON.stringify(txn.items || []),
        (/* @__PURE__ */ new Date()).toISOString()
      )
    );
  }
  for (const hb of INITIAL_HELD_BILLS) {
    stmts.push(
      db.prepare(
        "INSERT INTO held_bills (shop_id, id, branch, label, customer_name, price_tier, items_json, discount, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        hb.id,
        hb.branch,
        hb.label,
        hb.customerName,
        hb.priceTier,
        JSON.stringify(hb.items),
        hb.discount,
        hb.notes,
        hb.createdBy
      )
    );
  }
  for (const ph of INITIAL_PROCESSING_HISTORY) {
    stmts.push(
      db.prepare(
        "INSERT INTO processing_history (shop_id, id, date, category, units, input_kg, output_kg, yield_pct, operator, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, ph.id, ph.date, ph.category, ph.units, ph.inputKg, ph.outputKg, ph.yieldPct, ph.operator, ph.status)
    );
  }
  for (const n of INITIAL_NOTIFICATIONS) {
    stmts.push(
      db.prepare(
        "INSERT INTO notifications (shop_id, id, type, badge, tone, title, desc, action_label, action_path, read) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(shopId, n.id, n.type, n.badge, n.tone, n.title, n.desc, n.actionLabel, n.actionPath, n.read ? 1 : 0)
    );
  }
  let permOrder = 1;
  for (const p of INITIAL_PERMISSIONS) {
    stmts.push(
      db.prepare(
        "INSERT INTO permissions (shop_id, key, label, owner_allowed, admin_allowed, cashier_allowed, inventory_mgr_allowed, processor_allowed, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        p.key,
        p.label,
        p.Owner ? 1 : 0,
        p.Admin ? 1 : 0,
        p.Cashier ? 1 : 0,
        p["Inventory Mgr"] ? 1 : 0,
        p.Processor ? 1 : 0,
        permOrder++
      )
    );
  }
  for (const log of INITIAL_ACTIVITY_LOGS) {
    stmts.push(
      db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(shopId, log.id, log.actor, log.action, log.time)
    );
  }
  await db.batch(stmts);
}

// backend/src/middleware/auth.ts
var ROLE_COLUMN_MAP = {
  Owner: "owner_allowed",
  Admin: "admin_allowed",
  Cashier: "cashier_allowed",
  "Inventory Mgr": "inventory_mgr_allowed",
  Processor: "processor_allowed"
};
function normalizeRole(role) {
  if (role === "POS Cashier") return "Cashier";
  return role;
}
async function getRolePermissionsMap(db, shopId, rawRole) {
  const role = normalizeRole(rawRole);
  if (role === "Owner") {
    return { pos: true, refunds: true, prices: true, process: true, reports: true };
  }
  const col = ROLE_COLUMN_MAP[role];
  if (!col) {
    return { pos: false, refunds: false, prices: false, process: false, reports: false };
  }
  const rows = await db.prepare(`SELECT key, ${col} as allowed FROM permissions WHERE shop_id = ?`).bind(shopId).all();
  const map = {
    pos: false,
    refunds: false,
    prices: false,
    process: false,
    reports: false
  };
  for (const r of rows.results) {
    map[r.key] = Boolean(r.allowed);
  }
  return map;
}
var requireAuth = async (c, next) => {
  const header = c.req.header("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return c.json({ error: "Authentication required", code: "UNAUTHORIZED" }, 401);
  }
  const secret = getJwtSecret(c.env);
  const payload = await verifyJwt(match[1], secret);
  if (!payload) {
    return c.json({ error: "Invalid or expired access token", code: "TOKEN_INVALID" }, 401);
  }
  const userRow = await c.env.DB.prepare(
    "SELECT name, role, is_active FROM users WHERE shop_id = ? AND id = ?"
  ).bind(payload.shopId, payload.sub).first();
  if (!userRow || !userRow.is_active) {
    return c.json({ error: "Account is disabled or no longer active", code: "USER_DISABLED" }, 401);
  }
  c.set("auth", {
    userId: payload.sub,
    shopId: payload.shopId,
    name: userRow.name || payload.name,
    role: normalizeRole(userRow.role || payload.role),
    mobile: payload.mobile,
    platform: payload.platform || "web"
  });
  await next();
};
function requirePermission(permKey) {
  return async (c, next) => {
    const auth = c.get("auth");
    if (!auth) {
      return c.json({ error: "Authentication required", code: "UNAUTHORIZED" }, 401);
    }
    if (auth.role === "Owner") {
      await next();
      return;
    }
    const perms = await getRolePermissionsMap(c.env.DB, auth.shopId, auth.role);
    if (!perms[permKey]) {
      return c.json(
        {
          error: `Role "${auth.role}" does not have "${permKey}" permission`,
          code: "FORBIDDEN",
          permission: permKey
        },
        403
      );
    }
    await next();
  };
}
var requireAdminRole = async (c, next) => {
  const auth = c.get("auth");
  if (!auth) {
    return c.json({ error: "Authentication required", code: "UNAUTHORIZED" }, 401);
  }
  if (auth.role !== "Owner" && auth.role !== "Admin") {
    return c.json(
      { error: "Only Owner or Admin can perform this action", code: "FORBIDDEN" },
      403
    );
  }
  await next();
};

// backend/src/routes/admin.ts
var adminRoutes = new OpenAPIHono();
adminRoutes.use("/notifications/*", requireAuth);
adminRoutes.use("/permissions/*", requireAuth, requireAdminRole);
adminRoutes.use("/staff/*", requireAuth, requireAdminRole);
adminRoutes.post("/notifications/read-all", async (c) => {
  const auth = c.get("auth");
  await c.env.DB.prepare("UPDATE notifications SET read = 1 WHERE shop_id = ?").bind(auth.shopId).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
adminRoutes.patch("/permissions/:key", async (c) => {
  const auth = c.get("auth");
  const key = c.req.param("key");
  const { role } = await c.req.json();
  const normalized = normalizeRole(role);
  if (normalized === "Owner") {
    return c.json({ error: "Owner permissions cannot be modified" }, 400);
  }
  const col = ROLE_COLUMN_MAP[normalized];
  if (!col) {
    return c.json({ error: "Unknown role" }, 400);
  }
  const row = await c.env.DB.prepare(`SELECT ${col} as val FROM permissions WHERE shop_id = ? AND key = ?`).bind(auth.shopId, key).first();
  if (!row) {
    return c.json({ error: "Permission not found" }, 404);
  }
  const nextVal = row.val ? 0 : 1;
  await c.env.DB.prepare(`UPDATE permissions SET ${col} = ? WHERE shop_id = ? AND key = ?`).bind(nextVal, auth.shopId, key).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
var inviteStaffRoute = createRoute({
  method: "post",
  path: "/staff/invite",
  tags: ["Staff"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            name: z.string().min(1),
            mobile: z.string().min(4),
            email: z.string().default(""),
            role: z.string().default("Cashier"),
            password: z.string().min(4).default("meatflow2026")
          })
        }
      }
    }
  },
  responses: { 201: { description: "Staff member invited" } }
});
adminRoutes.openapi(inviteStaffRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const normalizedRole = normalizeRole(body.role);
  const { hash, salt } = await hashPassword(body.password);
  const id = uid("usr");
  const existingDup = await c.env.DB.prepare(
    "SELECT id FROM users WHERE shop_id = ? AND LOWER(REPLACE(mobile, ' ', '')) = LOWER(REPLACE(?, ' ', ''))"
  ).bind(auth.shopId, body.mobile).first();
  if (existingDup) {
    return c.json({ error: "A staff member with this mobile number already exists in your shop" }, 409);
  }
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, auth.shopId, body.name, body.mobile, body.email, normalizedRole, hash, salt),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `invited ${body.name} as ${normalizedRole}`,
      formatNowIST()
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
adminRoutes.patch("/staff/:id", async (c) => {
  const auth = c.get("auth");
  const staffId = c.req.param("id");
  const body = await c.req.json();
  const target = await c.env.DB.prepare("SELECT id, name, role, is_active FROM users WHERE shop_id = ? AND id = ?").bind(auth.shopId, staffId).first();
  if (!target) return c.json({ error: "Staff member not found" }, 404);
  if (target.role === "Owner" && (body.isActive === false || body.role && body.role !== "Owner")) {
    return c.json({ error: "Owner account cannot be deactivated or demoted" }, 400);
  }
  if (auth.role !== "Owner" && (target.role === "Admin" || staffId === auth.userId)) {
    return c.json({ error: "Only the shop Owner can modify Admin accounts or your own account" }, 403);
  }
  const nextRole = body.role ? normalizeRole(body.role) : target.role;
  const nextActive = body.isActive !== void 0 ? body.isActive ? 1 : 0 : target.is_active;
  if (body.password && body.password.length >= 4) {
    const { hash, salt } = await hashPassword(body.password);
    await c.env.DB.prepare(
      "UPDATE users SET role = ?, is_active = ?, password_hash = ?, password_salt = ? WHERE shop_id = ? AND id = ?"
    ).bind(nextRole, nextActive, hash, salt, auth.shopId, staffId).run();
  } else {
    await c.env.DB.prepare("UPDATE users SET role = ?, is_active = ? WHERE shop_id = ? AND id = ?").bind(nextRole, nextActive, auth.shopId, staffId).run();
  }
  if (nextActive === 0) {
    await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE shop_id = ? AND user_id = ?").bind(auth.shopId, staffId).run();
  }
  await c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
    auth.shopId,
    uid("log"),
    `${auth.name} (${auth.role})`,
    `updated staff account ${target.name} (${nextRole}, ${nextActive ? "active" : "disabled"})`,
    formatNowIST()
  ).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

// backend/src/routes/analytics.ts
import { OpenAPIHono as OpenAPIHono2, createRoute as createRoute2, z as z2 } from "@hono/zod-openapi";
var analyticsRoutes = new OpenAPIHono2();
analyticsRoutes.use("/analytics", requireAuth, requirePermission("reports"));
var analyticsRoute = createRoute2({
  method: "get",
  path: "/analytics",
  tags: ["Analytics"],
  request: {
    query: z2.object({
      range: z2.enum(["today", "yesterday", "7d", "month", "all"]).default("all"),
      branch: z2.string().optional()
    })
  },
  responses: {
    200: { description: "Live D1 computed KPIs, breakdowns, and chart series" },
    403: { description: "Reports permission required" }
  }
});
function parseTxnDate(t) {
  return parseDateSafe(t.created_iso) || parseDateSafe(t.created_at) || /* @__PURE__ */ new Date();
}
function inRange(date, range, now) {
  if (range === "all") return true;
  const dateKey = getIstParts(date).dateKey;
  const todayKey = getIstParts(now).dateKey;
  if (range === "today") return dateKey === todayKey;
  if (range === "yesterday") {
    const yest = new Date(now.getTime() - 24 * 60 * 60 * 1e3);
    return dateKey === getIstParts(yest).dateKey;
  }
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < -6e4) return false;
  const diffDays = diffMs / (24 * 60 * 60 * 1e3);
  if (range === "7d") return diffDays <= 7;
  if (range === "month") return diffDays <= 31;
  return true;
}
function inferCategoryKey(name, catLookup) {
  const exact = catLookup.get(name.trim().toLowerCase());
  if (exact === "chicken" || exact === "mutton" || exact === "seafood" || exact === "pork" || exact === "beef" || exact === "other") {
    return exact;
  }
  const lower = name.toLowerCase();
  if (lower.includes("chicken") || lower.includes("broiler") || lower.includes("duck") || lower.includes("egg")) return "chicken";
  if (lower.includes("mutton") || lower.includes("goat") || lower.includes("sheep") || lower.includes("lamb") || lower.includes("keema")) return "mutton";
  if (lower.includes("fish") || lower.includes("rohu") || lower.includes("seer") || lower.includes("prawn") || lower.includes("crab") || lower.includes("seafood")) return "seafood";
  if (lower.includes("pork")) return "pork";
  if (lower.includes("beef") || lower.includes("buffalo")) return "beef";
  return "other";
}
analyticsRoutes.openapi(analyticsRoute, async (c) => {
  const auth = c.get("auth");
  const { range, branch } = c.req.valid("query");
  const db = c.env.DB;
  const [txnsRes, poRes, custRes, cutRes, liveRes, procRes, catRes, ratesRes, upiEconRow] = await Promise.all([
    db.prepare("SELECT * FROM transactions WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT product, rate, received_wt, value, status, branch, created_at FROM purchase_orders WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT name, category, pending FROM customers WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT product, category, available, reorder FROM cut_inventory WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT category, weight, rate, status FROM livestock WHERE shop_id = ? AND status = 'Available'").bind(auth.shopId).all(),
    db.prepare("SELECT input_kg, output_kg, yield_pct, created_at FROM processing_history WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT name, category_key, retail FROM catalog_items WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare("SELECT product, category, market_ref FROM market_rates WHERE shop_id = ?").bind(auth.shopId).all(),
    db.prepare(
      `SELECT
          COUNT(*) as upi_orders_count,
          COALESCE(SUM(amount), 0) as total_upi_collected,
          COALESCE(SUM(mdr_fee), 0) as total_mdr_fee,
          COALESCE(SUM(estimated_savings), 0) as total_gateway_savings,
          COALESCE(SUM(platform_commission), 0) as total_platform_commission
         FROM payment_intents WHERE shop_id = ? AND status = 'PAID'`
    ).bind(auth.shopId).first().catch(() => null)
  ]);
  const now = /* @__PURE__ */ new Date();
  const wholesaleNames = new Set(
    custRes.results.filter((cu) => cu.category === "Wholesale").map((cu) => cu.name.trim().toLowerCase())
  );
  const priceLookup = new Map(catRes.results.map((ci) => [ci.name.trim().toLowerCase(), Number(ci.retail)]));
  const catLookup = new Map(catRes.results.map((ci) => [ci.name.trim().toLowerCase(), String(ci.category_key || "other")]));
  const marketRefLookup = new Map(ratesRes.results.map((mr) => [mr.product.trim().toLowerCase(), Number(mr.market_ref || 0)]));
  const poAvgByCat = /* @__PURE__ */ new Map();
  for (const po of poRes.results) {
    if (po.status === "Cancelled" || Number(po.rate || 0) <= 0) continue;
    const cat = inferCategoryKey(po.product || "", catLookup);
    const prev = poAvgByCat.get(cat) || { sum: 0, cnt: 0 };
    prev.sum += Number(po.rate);
    prev.cnt += 1;
    poAvgByCat.set(cat, prev);
  }
  for (const a of liveRes.results) {
    if (Number(a.rate || 0) <= 0) continue;
    const cat = inferCategoryKey(a.category || "", catLookup);
    const prev = poAvgByCat.get(cat) || { sum: 0, cnt: 0 };
    prev.sum += Number(a.rate);
    prev.cnt += 1;
    poAvgByCat.set(cat, prev);
  }
  const branchFilter = branch && branch !== "All" ? branch : null;
  const activeSales = txnsRes.results.filter((t) => {
    if (t.status === "Refunded") return false;
    if (branchFilter && (t.branch || "") !== branchFilter) return false;
    return inRange(parseTxnDate(t), range, now);
  });
  const salesInvoices = activeSales.filter((t) => t.type !== "Credit settlement");
  let revenue = 0;
  let collected = 0;
  let retailRevenue = 0;
  let wholesaleRevenue = 0;
  const categorySplit = {
    chicken: 0,
    mutton: 0,
    seafood: 0,
    pork: 0,
    beef: 0,
    other: 0
  };
  const paymentBreakdown = {
    UPI: 0,
    Cash: 0,
    Card: 0,
    Bank: 0,
    Credit: 0
  };
  const productPerf = /* @__PURE__ */ new Map();
  let itemCogsSum = 0;
  let hasRecordedItemCost = false;
  for (const t of salesInvoices) {
    const val = Number(t.bill_value || 0);
    revenue += val;
    const normCust = normalizeCustomerMatchName(t.customer);
    const isWholesale = wholesaleNames.has(normCust) || t.customer.toLowerCase().includes("(wholesale)") || normCust.includes("hotel") || normCust.includes("caterer") || normCust.includes("mess");
    if (isWholesale) wholesaleRevenue += val;
    else retailRevenue += val;
    const items = JSON.parse(t.items_json || "[]");
    if (items.length > 0) {
      const rawLines = items.map((item) => {
        const w = Number(item.weight || 0);
        const r = Number(item.rate || 0);
        return {
          name: item.name || "",
          weight: w,
          rate: r,
          lineRev: w * r,
          cat: inferCategoryKey(item.name || "", catLookup)
        };
      });
      const rawTotal = rawLines.reduce((acc, l) => acc + l.lineRev, 0);
      const scale = rawTotal > 0 ? val / rawTotal : 1;
      for (const line of rawLines) {
        const scaledRev = Math.round(line.lineRev * scale);
        categorySplit[line.cat] += scaledRev;
        const prev = productPerf.get(line.name) || { name: line.name, revenue: 0, weightKg: 0 };
        prev.revenue += scaledRev;
        prev.weightKg = +(prev.weightKg + line.weight).toFixed(2);
        productPerf.set(line.name, prev);
        const catAvg = poAvgByCat.get(line.cat);
        const mktRef = marketRefLookup.get(line.name.trim().toLowerCase()) || 0;
        if (catAvg && catAvg.cnt > 0) {
          hasRecordedItemCost = true;
          const unitCost = catAvg.sum / catAvg.cnt;
          const effectiveCost = unitCost < line.rate * 0.85 ? unitCost / 0.78 : unitCost;
          itemCogsSum += line.weight * Math.min(line.rate, effectiveCost);
        } else if (mktRef > 0 && mktRef < line.rate) {
          hasRecordedItemCost = true;
          itemCogsSum += line.weight * mktRef;
        } else {
          itemCogsSum += line.weight * line.rate * 0.806;
        }
      }
    } else if (t.product) {
      const cat = inferCategoryKey(t.product, catLookup);
      categorySplit[cat] += val;
      const prev = productPerf.get(t.product) || { name: t.product, revenue: 0, weightKg: 0 };
      prev.revenue += val;
      productPerf.set(t.product, prev);
      itemCogsSum += val * 0.806;
    }
  }
  for (const t of salesInvoices) {
    const col = Math.min(Number(t.bill_value || 0), Number(t.collected || 0));
    collected += col;
    const method = t.method || "Cash";
    if (col > 0) {
      paymentBreakdown[method] = (paymentBreakdown[method] || 0) + col;
    }
    const unpaid = Math.max(0, Number(t.bill_value || 0) - col);
    if (unpaid > 0) {
      paymentBreakdown.Credit = (paymentBreakdown.Credit || 0) + unpaid;
    }
  }
  const periodPos = poRes.results.filter((po) => {
    if (po.status === "Cancelled") return false;
    if (branchFilter && (po.branch || "") !== branchFilter) return false;
    const poDate = parseDateSafe(po.created_at) || now;
    return inRange(poDate, range, now);
  });
  const purchaseCosts = periodPos.reduce((acc, po) => {
    const recCost = Number(po.received_wt || 0) > 0 ? Number(po.received_wt) * Number(po.rate || 0) : Number(po.value || 0);
    return acc + recCost;
  }, 0);
  const pendingReceivables = custRes.results.reduce((acc, cu) => acc + Number(cu.pending || 0), 0);
  const dueAccounts = custRes.results.filter((cu) => Number(cu.pending || 0) > 0).length;
  const livestockValue = Math.round(
    liveRes.results.reduce((acc, a) => acc + Number(a.weight || 0) * Number(a.rate || 0), 0)
  );
  const totalCutKg = +cutRes.results.reduce((acc, c2) => acc + Number(c2.available || 0), 0).toFixed(2);
  let cutStockValue = 0;
  let cutRetailValue = 0;
  let usedCostValuation = false;
  for (const cItem of cutRes.results) {
    const qty = Number(cItem.available || 0);
    if (qty <= 0) continue;
    const key = cItem.product.trim().toLowerCase();
    const retailRate = priceLookup.get(key) ?? 320;
    cutRetailValue += qty * retailRate;
    const cat = inferCategoryKey(cItem.product, catLookup);
    const catAvg = poAvgByCat.get(cat);
    const mktRef = marketRefLookup.get(key) || 0;
    if (catAvg && catAvg.cnt > 0) {
      usedCostValuation = true;
      const unitCost = catAvg.sum / catAvg.cnt;
      cutStockValue += qty * Math.min(retailRate, unitCost < retailRate * 0.85 ? unitCost / 0.78 : unitCost);
    } else if (mktRef > 0 && mktRef < retailRate) {
      usedCostValuation = true;
      cutStockValue += qty * mktRef;
    } else {
      cutStockValue += qty * retailRate * 0.806;
    }
  }
  cutStockValue = Math.round(cutStockValue);
  cutRetailValue = Math.round(cutRetailValue);
  const lowStockCount = cutRes.results.filter((c2) => Number(c2.available) <= Number(c2.reorder)).length;
  let estimatedProfit = 0;
  let profitMarginPct = 0;
  let profitBasis = "no_cost_data";
  let cogs = 0;
  if (revenue > 0) {
    if (purchaseCosts > 0 && periodPos.some((p) => Number(p.received_wt || 0) > 0)) {
      cogs = Math.round(itemCogsSum > 0 ? itemCogsSum : purchaseCosts);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +(estimatedProfit / revenue * 100).toFixed(1);
      profitBasis = "po_actual";
    } else if (hasRecordedItemCost) {
      cogs = Math.round(itemCogsSum);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +(estimatedProfit / revenue * 100).toFixed(1);
      profitBasis = "reference_estimate";
    } else {
      cogs = Math.round(revenue * 0.806);
      estimatedProfit = Math.round(revenue - cogs);
      profitMarginPct = +(estimatedProfit / revenue * 100).toFixed(1);
      profitBasis = "no_cost_data";
    }
  }
  const periodProcs = procRes.results.filter((p) => inRange(parseDateSafe(p.created_at) || now, range, now));
  const avgYieldPct = periodProcs.length > 0 ? +(periodProcs.reduce((acc, p) => acc + Number(p.yield_pct || 0), 0) / periodProcs.length).toFixed(1) : 0;
  const weeklyMap = /* @__PURE__ */ new Map([
    ["Mon", 0],
    ["Tue", 0],
    ["Wed", 0],
    ["Thu", 0],
    ["Fri", 0],
    ["Sat", 0],
    ["Sun", 0]
  ]);
  const hourBuckets = [
    { label: "8 AM", min: 0, max: 10, val: 0 },
    { label: "10 AM", min: 10, max: 12, val: 0 },
    { label: "12 PM", min: 12, max: 14, val: 0 },
    { label: "2 PM", min: 14, max: 16, val: 0 },
    { label: "4 PM", min: 16, max: 18, val: 0 },
    { label: "6 PM", min: 18, max: 20, val: 0 },
    { label: "8 PM", min: 20, max: 24, val: 0 }
  ];
  const weekOfMonth = [0, 0, 0, 0];
  const quarters = [0, 0, 0, 0];
  for (const t of salesInvoices) {
    const d = parseTxnDate(t);
    const val = Number(t.bill_value || 0);
    const ist = getIstParts(d);
    const bucket = hourBuckets.find((b) => ist.hour >= b.min && ist.hour < b.max) || hourBuckets[hourBuckets.length - 1];
    bucket.val += val;
    if (weeklyMap.has(ist.weekday)) {
      weeklyMap.set(ist.weekday, (weeklyMap.get(ist.weekday) || 0) + val);
    }
    const wIdx = Math.min(3, Math.floor((ist.day - 1) / 7));
    weekOfMonth[wIdx] += val;
    const qIdx = Math.min(3, Math.floor((ist.month - 1) / 3));
    quarters[qIdx] += val;
  }
  const topProducts = Array.from(productPerf.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
  return c.json(
    {
      range,
      branch: branchFilter || "All",
      summary: {
        revenue,
        collected,
        pendingReceivables,
        dueAccounts,
        purchaseCosts,
        cogs,
        estimatedProfit,
        profitMarginPct,
        profitBasis,
        billsCount: salesInvoices.length,
        livestockValue,
        cutStockValue,
        cutRetailValue,
        cutValuationBasis: usedCostValuation ? "cost_basis" : "estimated_cost",
        totalStockValue: livestockValue + cutStockValue,
        totalCutKg,
        lowStockCount,
        avgYieldPct
      },
      channelBreakdown: {
        retail: retailRevenue,
        wholesale: wholesaleRevenue
      },
      categorySplit,
      paymentBreakdown,
      topProducts,
      upiEconomics: {
        upiOrdersCount: Number(upiEconRow?.upi_orders_count || 0),
        totalUpiCollected: Number(upiEconRow?.total_upi_collected || 0),
        totalMdrFee: Number(upiEconRow?.total_mdr_fee || 0),
        totalGatewaySavings: Number(upiEconRow?.total_gateway_savings || 0),
        totalPlatformCommission: Number(upiEconRow?.total_platform_commission || 0)
      },
      charts: {
        daily: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: hourBuckets.map((b) => b.label),
          values: hourBuckets.map((b) => b.val)
        },
        weekly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: Array.from(weeklyMap.keys()),
          values: Array.from(weeklyMap.values())
        },
        monthly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: ["Wk 1", "Wk 2", "Wk 3", "Wk 4"],
          values: weekOfMonth
        },
        yearly: {
          total: revenue,
          chicken: categorySplit.chicken,
          mutton: categorySplit.mutton,
          retail: retailRevenue,
          wholesale: wholesaleRevenue,
          labels: ["Q1", "Q2", "Q3", "Q4"],
          values: quarters
        }
      }
    },
    200
  );
});

// backend/src/routes/auth.ts
import { OpenAPIHono as OpenAPIHono3, createRoute as createRoute3, z as z3 } from "@hono/zod-openapi";
var authRoutes = new OpenAPIHono3();
var AuthUserSchema = z3.object({
  id: z3.string(),
  shopId: z3.string(),
  name: z3.string(),
  mobile: z3.string(),
  email: z3.string(),
  role: z3.string()
});
var TokenResponseSchema = z3.object({
  accessToken: z3.string(),
  refreshToken: z3.string(),
  expiresIn: z3.number(),
  user: AuthUserSchema,
  shop: z3.any()
});
async function issueSessionTokens(db, env, user, shopRow, platform = "web", deviceName = "") {
  const normalizedRole = normalizeRole(user.role);
  const accessToken = await signJwt(
    {
      sub: user.id,
      shopId: user.shop_id,
      name: user.name,
      role: normalizedRole,
      mobile: user.mobile,
      platform
    },
    getJwtSecret(env),
    3600
  );
  const refreshToken = generateRandomToken();
  const refreshHash = await sha256Hex(refreshToken);
  const sessionId = `sess-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1e3).toISOString();
  await db.prepare(
    "INSERT INTO sessions (id, user_id, shop_id, refresh_token_hash, platform, device_name, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(sessionId, user.id, user.shop_id, refreshHash, platform, deviceName, expiresAt).run();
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
      permissions: permissionsMap
    },
    shop: mapShopRow(shopRow)
  };
}
function normalizePhone(input) {
  return input.replace(/\s+/g, "").trim().toLowerCase();
}
var loginRoute = createRoute3({
  method: "post",
  path: "/login",
  tags: ["Auth"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z3.object({
            identifier: z3.string().optional(),
            password: z3.string().optional(),
            demoRole: z3.string().optional(),
            platform: z3.enum(["web", "desktop", "android", "tablet"]).default("web"),
            deviceName: z3.string().default("")
          })
        }
      }
    }
  },
  responses: {
    200: {
      description: "Authenticated session",
      content: { "application/json": { schema: TokenResponseSchema } }
    },
    401: { description: "Invalid credentials" }
  }
});
authRoutes.openapi(loginRoute, async (c) => {
  const body = c.req.valid("json");
  const db = c.env.DB;
  let user = null;
  if (body.demoRole && c.env.ENVIRONMENT !== "production") {
    const roleCandidates = body.demoRole === "POS Cashier" || body.demoRole === "Cashier" ? ["Cashier", "POS Cashier"] : [body.demoRole];
    user = await db.prepare("SELECT * FROM users WHERE shop_id = ? AND role IN (?, ?) AND is_active = 1 LIMIT 1").bind(DEMO_SHOP_ID, roleCandidates[0], roleCandidates[1] || roleCandidates[0]).first();
  } else if (body.identifier && body.password) {
    const norm = normalizePhone(body.identifier);
    const candidates = await db.prepare(
      `SELECT * FROM users
         WHERE is_active = 1
           AND (LOWER(REPLACE(mobile, ' ', '')) = ? OR LOWER(email) = ?)
         ORDER BY created_at DESC`
    ).bind(norm, norm).all();
    for (const candidate of candidates.results) {
      if (await verifyPassword(body.password, candidate.password_hash, candidate.password_salt)) {
        user = candidate;
        break;
      }
    }
    if (!user) {
      return c.json({ error: "Invalid mobile/email or password" }, 401);
    }
  } else {
    return c.json({ error: "Provide identifier & password or demoRole" }, 401);
  }
  if (!user) {
    return c.json({ error: "User not found" }, 401);
  }
  const shopRow = await db.prepare("SELECT * FROM shops WHERE id = ?").bind(user.shop_id).first();
  if (!shopRow) {
    return c.json({ error: "Shop not found" }, 401);
  }
  const tokens = await issueSessionTokens(db, c.env, user, shopRow, body.platform, body.deviceName);
  return c.json(tokens, 200);
});
var otpSendRoute = createRoute3({
  method: "post",
  path: "/otp/send",
  tags: ["Auth"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z3.object({
            mobile: z3.string().min(4)
          })
        }
      }
    }
  },
  responses: {
    200: { description: "OTP sent" }
  }
});
authRoutes.openapi(otpSendRoute, async (c) => {
  const { mobile } = c.req.valid("json");
  const isDev = c.env.ENVIRONMENT !== "production";
  const testCode = c.env.DEMO_OTP_CODE || "4829";
  return c.json(
    {
      sent: true,
      mobile,
      message: isDev ? `Demo OTP ${testCode} ready for ${mobile}` : `OTP sent to ${mobile}`,
      ...isDev ? { devOtp: testCode } : {}
    },
    200
  );
});
var otpVerifyRoute = createRoute3({
  method: "post",
  path: "/otp/verify",
  tags: ["Auth"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z3.object({
            mobile: z3.string().min(4),
            otp: z3.string().min(4),
            demoRole: z3.string().optional(),
            platform: z3.enum(["web", "desktop", "android", "tablet"]).default("web"),
            deviceName: z3.string().default("")
          })
        }
      }
    }
  },
  responses: {
    200: { description: "OTP verified" },
    401: { description: "Invalid OTP" }
  }
});
authRoutes.openapi(otpVerifyRoute, async (c) => {
  const body = c.req.valid("json");
  const expectedOtp = c.env.DEMO_OTP_CODE || "4829";
  if (c.env.ENVIRONMENT === "production") {
    return c.json({ error: "SMS OTP verification requires production SMS provider setup" }, 401);
  }
  if (body.otp.trim() !== expectedOtp) {
    return c.json({ error: "Invalid OTP code" }, 401);
  }
  const norm = normalizePhone(body.mobile);
  let user = await c.env.DB.prepare(
    `SELECT * FROM users WHERE is_active = 1 AND LOWER(REPLACE(mobile, ' ', '')) = ? ORDER BY created_at DESC LIMIT 1`
  ).bind(norm).first();
  if (!user && body.demoRole) {
    const roleCandidates = body.demoRole === "POS Cashier" || body.demoRole === "Cashier" ? ["Cashier", "POS Cashier"] : [body.demoRole];
    user = await c.env.DB.prepare(
      "SELECT * FROM users WHERE shop_id = ? AND role IN (?, ?) AND is_active = 1 LIMIT 1"
    ).bind(DEMO_SHOP_ID, roleCandidates[0], roleCandidates[1] || roleCandidates[0]).first();
  }
  if (!user) {
    return c.json({ error: "No active account found for that mobile number" }, 401);
  }
  const shopRow = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(user.shop_id).first();
  if (!shopRow) {
    return c.json({ error: "Shop not found" }, 401);
  }
  const tokens = await issueSessionTokens(c.env.DB, c.env, user, shopRow, body.platform, body.deviceName);
  return c.json(tokens, 200);
});
var refreshRoute = createRoute3({
  method: "post",
  path: "/refresh",
  tags: ["Auth"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z3.object({
            refreshToken: z3.string().min(10)
          })
        }
      }
    }
  },
  responses: {
    200: { description: "Refreshed session" },
    401: { description: "Invalid refresh token" }
  }
});
authRoutes.openapi(refreshRoute, async (c) => {
  const { refreshToken } = c.req.valid("json");
  const refreshHash = await sha256Hex(refreshToken);
  const sess = await c.env.DB.prepare(
    `SELECT * FROM sessions WHERE refresh_token_hash = ? AND revoked_at IS NULL`
  ).bind(refreshHash).first();
  if (!sess || new Date(sess.expires_at).getTime() <= Date.now()) {
    return c.json({ error: "Refresh session expired or revoked" }, 401);
  }
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE id = ? AND is_active = 1").bind(sess.user_id).first();
  const shopRow = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(sess.shop_id).first();
  if (!user || !shopRow) {
    return c.json({ error: "Account unavailable" }, 401);
  }
  await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").bind(sess.id).run();
  const tokens = await issueSessionTokens(c.env.DB, c.env, user, shopRow, sess.platform, sess.device_name);
  return c.json(tokens, 200);
});
authRoutes.post("/logout", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  if (body.refreshToken) {
    const hash = await sha256Hex(body.refreshToken);
    await c.env.DB.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE refresh_token_hash = ?").bind(hash).run();
  }
  return c.json({ ok: true });
});
authRoutes.get("/me", requireAuth, async (c) => {
  const auth = c.get("auth");
  const [shopRow, permissionsMap] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(auth.shopId).first(),
    getRolePermissionsMap(c.env.DB, auth.shopId, auth.role)
  ]);
  return c.json({
    user: {
      id: auth.userId,
      shopId: auth.shopId,
      name: auth.name,
      role: auth.role,
      mobile: auth.mobile,
      permissions: permissionsMap
    },
    shop: shopRow ? mapShopRow(shopRow) : null
  });
});

// backend/src/routes/bootstrap.ts
import { OpenAPIHono as OpenAPIHono4, createRoute as createRoute4, z as z4 } from "@hono/zod-openapi";
var bootstrapRoutes = new OpenAPIHono4();
bootstrapRoutes.use("/bootstrap", requireAuth);
bootstrapRoutes.use("/shop", requireAuth, requireAdminRole);
bootstrapRoutes.use("/shop/branch", requireAuth, requireAdminRole);
bootstrapRoutes.use("/shop/reset-demo", requireAuth, requireAdminRole);
var bootstrapRoute = createRoute4({
  method: "get",
  path: "/bootstrap",
  tags: ["Shop"],
  responses: {
    200: { description: "Complete shop state for client startup" },
    404: { description: "Shop not found" }
  }
});
bootstrapRoutes.openapi(bootstrapRoute, async (c) => {
  const auth = c.get("auth");
  const [data, permissionsMap] = await Promise.all([
    loadShopBootstrap(c.env.DB, auth.shopId),
    getRolePermissionsMap(c.env.DB, auth.shopId, auth.role)
  ]);
  if (!data) {
    return c.json({ error: "Shop not found" }, 404);
  }
  return c.json(
    {
      ...data,
      currentUser: {
        id: auth.userId,
        name: auth.name,
        role: auth.role,
        mobile: auth.mobile,
        permissions: permissionsMap
      }
    },
    200
  );
});
var updateShopRoute = createRoute4({
  method: "patch",
  path: "/shop",
  tags: ["Shop"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z4.object({
            name: z4.string().optional(),
            owner: z4.string().optional(),
            mobile: z4.string().optional(),
            email: z4.string().optional(),
            address: z4.string().optional(),
            state: z4.string().optional(),
            district: z4.string().optional(),
            city: z4.string().optional(),
            pin: z4.string().optional(),
            gstin: z4.string().optional(),
            language: z4.string().optional(),
            receiptWidth: z4.string().optional(),
            branch: z4.string().optional(),
            branches: z4.array(z4.string()).optional(),
            rules: z4.record(z4.any()).optional(),
            categories: z4.array(z4.string()).optional(),
            operations: z4.array(z4.string()).optional(),
            chickenApiDismissed: z4.boolean().optional(),
            upiVpa: z4.string().optional(),
            upiPayeeName: z4.string().optional(),
            autoPrintUpi: z4.boolean().optional(),
            upiProvider: z4.enum(["DIRECT_VPA", "BANK_DYNAMIC_WEBHOOK", "PHONEPE_DYNAMIC", "PAYTM_DYNAMIC", "RAZORPAY_QR"]).optional(),
            upiMerchantId: z4.string().optional(),
            upiApiKey: z4.string().optional(),
            upiApiSecret: z4.string().optional(),
            upiSaltIndex: z4.string().optional(),
            upiWebhookSecret: z4.string().optional(),
            upiEnv: z4.enum(["SANDBOX", "PRODUCTION"]).optional(),
            upiUniquePaise: z4.boolean().optional(),
            platformFeePerOrder: z4.number().nonnegative().optional(),
            clearUpiSecrets: z4.boolean().optional()
          })
        }
      }
    }
  },
  responses: {
    200: { description: "Shop updated" }
  }
});
bootstrapRoutes.openapi(updateShopRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const current = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(auth.shopId).first();
  if (!current) return c.json({ error: "Shop not found" }, 404);
  const nextBranches = body.branches && body.branches.length > 0 ? body.branches : void 0;
  const nextActiveBranch = body.branch ?? (nextBranches && !nextBranches.includes(String(current.branch)) ? nextBranches[0] : void 0);
  const isMasked = (val) => !val || val.includes("\u2022\u2022\u2022\u2022");
  const nextApiKey = body.clearUpiSecrets ? "" : body.upiApiKey !== void 0 && !isMasked(body.upiApiKey) ? body.upiApiKey.trim() : current.upi_api_key ?? "";
  const nextApiSecret = body.clearUpiSecrets ? "" : body.upiApiSecret !== void 0 && !isMasked(body.upiApiSecret) ? body.upiApiSecret.trim() : current.upi_api_secret ?? "";
  const nextWebhookSecret = body.clearUpiSecrets ? "" : body.upiWebhookSecret !== void 0 && !isMasked(body.upiWebhookSecret) ? body.upiWebhookSecret.trim() : current.upi_webhook_secret ?? "";
  await c.env.DB.prepare(
    `UPDATE shops SET
      name = ?,
      owner_name = ?,
      mobile = ?,
      email = ?,
      address = ?,
      state = ?,
      district = ?,
      city = ?,
      pin = ?,
      gstin = ?,
      language = ?,
      receipt_width = ?,
      branch = ?,
      branches_json = ?,
      rules_json = ?,
      categories_json = ?,
      operations_json = ?,
      chicken_api_dismissed = ?,
      upi_vpa = ?,
      upi_payee_name = ?,
      auto_print_upi = ?,
      upi_provider = ?,
      upi_merchant_id = ?,
      upi_api_key = ?,
      upi_api_secret = ?,
      upi_salt_index = ?,
      upi_webhook_secret = ?,
      upi_env = ?,
      upi_unique_paise = ?,
      platform_fee_per_order = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).bind(
    body.name ?? current.name,
    body.owner ?? current.owner_name,
    body.mobile ?? current.mobile,
    body.email ?? current.email,
    body.address ?? current.address,
    body.state ?? current.state,
    body.district ?? current.district,
    body.city ?? current.city,
    body.pin ?? current.pin,
    body.gstin ?? current.gstin,
    body.language ?? current.language,
    body.receiptWidth ?? current.receipt_width,
    nextActiveBranch ?? current.branch,
    nextBranches ? JSON.stringify(nextBranches) : current.branches_json,
    body.rules ? JSON.stringify(body.rules) : current.rules_json,
    body.categories ? JSON.stringify(body.categories) : current.categories_json,
    body.operations ? JSON.stringify(body.operations) : current.operations_json,
    body.chickenApiDismissed !== void 0 ? body.chickenApiDismissed ? 1 : 0 : current.chicken_api_dismissed,
    body.upiVpa !== void 0 ? body.upiVpa : current.upi_vpa ?? "",
    body.upiPayeeName !== void 0 ? body.upiPayeeName : current.upi_payee_name ?? "",
    body.autoPrintUpi !== void 0 ? body.autoPrintUpi ? 1 : 0 : current.auto_print_upi ?? 1,
    body.upiProvider ?? current.upi_provider ?? "DIRECT_VPA",
    body.upiMerchantId !== void 0 ? body.upiMerchantId.trim() : current.upi_merchant_id ?? "",
    nextApiKey,
    nextApiSecret,
    body.upiSaltIndex !== void 0 ? body.upiSaltIndex.trim() || "1" : current.upi_salt_index ?? "1",
    nextWebhookSecret,
    body.upiEnv ?? current.upi_env ?? "SANDBOX",
    body.upiUniquePaise !== void 0 ? body.upiUniquePaise ? 1 : 0 : current.upi_unique_paise ?? 0,
    body.platformFeePerOrder !== void 0 ? Number(body.platformFeePerOrder) : Number(current.platform_fee_per_order ?? 0),
    auth.shopId
  ).run();
  const updated = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ shop: updated?.shop, chickenApiDismissed: updated?.chickenApiDismissed }, 200);
});
bootstrapRoutes.patch("/shop/branch", async (c) => {
  const auth = c.get("auth");
  const { branch } = await c.req.json();
  const current = await c.env.DB.prepare("SELECT branches_json FROM shops WHERE id = ?").bind(auth.shopId).first();
  if (!current) return c.json({ error: "Shop not found" }, 404);
  const branches = JSON.parse(current.branches_json || "[]");
  if (!branch || branches.length > 0 && !branches.includes(branch)) {
    return c.json({ error: "Invalid branch selection" }, 400);
  }
  await c.env.DB.prepare("UPDATE shops SET branch = ?, updated_at = datetime('now') WHERE id = ?").bind(branch, auth.shopId).run();
  const updated = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ shop: updated?.shop }, 200);
});
bootstrapRoutes.post("/shop/reset-demo", async (c) => {
  const auth = c.get("auth");
  if (auth.shopId !== DEMO_SHOP_ID) {
    return c.json({ error: "Only the demo shop can be reset to demo defaults" }, 403);
  }
  await resetDemoShopData(c.env.DB, auth.shopId);
  const data = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json(data, 200);
});

// backend/src/routes/crm.ts
import { OpenAPIHono as OpenAPIHono5, createRoute as createRoute5, z as z5 } from "@hono/zod-openapi";
var crmRoutes = new OpenAPIHono5();
var demoRequestSchema = z5.object({
  shopName: z5.string().min(1),
  ownerName: z5.string().min(1).default("Shop Owner"),
  mobile: z5.string().min(6),
  email: z5.string().default(""),
  city: z5.string().default(""),
  district: z5.string().default(""),
  source: z5.string().default("Landing Page"),
  planInterest: z5.string().default("Growth ERP"),
  notes: z5.string().default("")
});
var publicDemoRoute = createRoute5({
  method: "post",
  path: "/public/demo-requests",
  tags: ["Marketing & CRM"],
  request: {
    body: {
      content: {
        "application/json": { schema: demoRequestSchema }
      }
    }
  },
  responses: { 201: { description: "Demo request recorded" } }
});
crmRoutes.openapi(publicDemoRoute, async (c) => {
  const body = c.req.valid("json");
  const id = uid("lead");
  await c.env.DB.prepare(
    `INSERT INTO demo_leads (id, shop_name, owner_name, mobile, email, city, district, source, plan_interest, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', ?)`
  ).bind(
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
  ).run();
  const lead = await c.env.DB.prepare("SELECT * FROM demo_leads WHERE id = ?").bind(id).first();
  return c.json({ ok: true, lead }, 201);
});
crmRoutes.get("/crm/overview", async (c) => {
  const leadsRes = await c.env.DB.prepare(
    "SELECT * FROM demo_leads ORDER BY created_at DESC, id DESC"
  ).all();
  const subsRes = await c.env.DB.prepare(
    "SELECT * FROM saas_subscriptions ORDER BY created_at DESC, id DESC"
  ).all();
  const leads = leadsRes.results || [];
  const subscriptions = subsRes.results || [];
  const activeSubs = subscriptions.filter((s) => s.status === "Active");
  const mrr = activeSubs.reduce((acc, s) => {
    const amt = Number(s.amount || 0);
    return acc + (s.cycle === "Annual" ? Math.round(amt / 12) : amt);
  }, 0);
  const convertedCount = leads.filter((l) => l.status === "Converted").length;
  const trialCount = leads.filter((l) => l.status === "Trial Active").length;
  const conversionRate = leads.length > 0 ? Math.round(convertedCount / leads.length * 1e3) / 10 : 0;
  return c.json({
    kpis: {
      totalLeads: leads.length,
      activeLeads: leads.filter((l) => l.status !== "Converted" && l.status !== "Lost").length,
      activeSubscriptions: activeSubs.length,
      mrr,
      trialCount,
      convertedCount,
      conversionRate
    },
    series: {
      mrr: {
        labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        values: [342e3, 389e3, 428e3, 476e3, 524e3, Math.max(591680, mrr)]
      },
      leads: {
        labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        values: [68, 84, 96, 112, 128, Math.max(142, leads.length)]
      }
    },
    leads,
    subscriptions
  });
});
crmRoutes.post("/crm/leads", async (c) => {
  const raw = await c.req.json();
  const parsed = demoRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "Invalid lead payload", details: parsed.error.flatten() }, 400);
  }
  const body = parsed.data;
  const id = uid("lead");
  const status = typeof raw.status === "string" && raw.status.trim() ? raw.status.trim() : "New";
  await c.env.DB.prepare(
    `INSERT INTO demo_leads (id, shop_name, owner_name, mobile, email, city, district, source, plan_interest, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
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
  ).run();
  const lead = await c.env.DB.prepare("SELECT * FROM demo_leads WHERE id = ?").bind(id).first();
  return c.json({ ok: true, lead }, 201);
});
crmRoutes.patch("/crm/leads/:id", async (c) => {
  const id = c.req.param("id");
  const { status, notes } = await c.req.json();
  const existing = await c.env.DB.prepare("SELECT * FROM demo_leads WHERE id = ?").bind(id).first();
  if (!existing) {
    return c.json({ error: "Lead not found" }, 404);
  }
  const nextStatus = status?.trim() || String(existing.status);
  const nextNotes = notes !== void 0 ? notes.trim() : String(existing.notes || "");
  await c.env.DB.prepare("UPDATE demo_leads SET status = ?, notes = ? WHERE id = ?").bind(nextStatus, nextNotes, id).run();
  const lead = await c.env.DB.prepare("SELECT * FROM demo_leads WHERE id = ?").bind(id).first();
  return c.json({ ok: true, lead });
});
crmRoutes.post("/crm/subscriptions", async (c) => {
  const body = await c.req.json();
  if (!body.shopName?.trim()) {
    return c.json({ error: "Shop name is required" }, 400);
  }
  const id = uid("sub");
  await c.env.DB.prepare(
    `INSERT INTO saas_subscriptions (id, shop_name, district, plan, amount, cycle, payment_method, status, next_billing_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', '03 Jan 2027')`
  ).bind(
    id,
    body.shopName.trim(),
    (body.district || "NTR District").trim(),
    (body.plan || "Growth ERP").trim(),
    Number(body.amount || 1999),
    (body.cycle || "Monthly").trim(),
    (body.paymentMethod || "UPI AutoPay").trim()
  ).run();
  const subscription = await c.env.DB.prepare("SELECT * FROM saas_subscriptions WHERE id = ?").bind(id).first();
  return c.json({ ok: true, subscription }, 201);
});

// backend/src/routes/cutter.ts
import { OpenAPIHono as OpenAPIHono6, createRoute as createRoute6, z as z6 } from "@hono/zod-openapi";
var cutterRoutes = new OpenAPIHono6();
cutterRoutes.use("/cutter/*", requireAuth);
function mapToken(r) {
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
    items: JSON.parse(r.items_json || "[]"),
    totalAmount: Number(r.total_amount || 0),
    paymentMode: r.payment_mode,
    cutterStatus: r.cutter_status,
    calledAt: r.called_at,
    handedOverAt: r.handed_over_at,
    handedOverBy: r.handed_over_by,
    createdAt: r.created_at
  };
}
cutterRoutes.get("/cutter/tokens", async (c) => {
  const auth = c.get("auth");
  const res = await c.env.DB.prepare(
    "SELECT * FROM cutter_tokens WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100"
  ).bind(auth.shopId).all();
  return c.json({ cutterTokens: res.results.map(mapToken) });
});
var updateStatusRoute = createRoute6({
  method: "patch",
  path: "/cutter/tokens/:id/status",
  tags: ["Cutter Queue"],
  request: {
    params: z6.object({ id: z6.string() }),
    body: {
      content: {
        "application/json": {
          schema: z6.object({
            status: z6.enum(["QUEUED", "CUTTING", "READY", "CANCELLED"])
          })
        }
      }
    }
  },
  responses: {
    200: { description: "Cutter token status updated" },
    404: { description: "Token not found" }
  }
});
cutterRoutes.openapi(updateStatusRoute, async (c) => {
  const auth = c.get("auth");
  const { id } = c.req.valid("param");
  const { status } = c.req.valid("json");
  const existing = await c.env.DB.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!existing) return c.json({ error: "Token not found" }, 404);
  if (existing.cutter_status === "HANDED_OVER") {
    return c.json({ error: "Token already handed over to customer" }, 409);
  }
  const calledAt = status === "READY" ? (/* @__PURE__ */ new Date()).toISOString() : existing.called_at;
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE cutter_tokens SET cutter_status = ?, called_at = ? WHERE shop_id = ? AND id = ?").bind(
      status,
      calledAt,
      auth.shopId,
      id
    ),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      `log-${Date.now()}`,
      `${auth.name} (${auth.role})`,
      status === "READY" ? `called token ${existing.token_code} ready for pickup` : `updated token ${existing.token_code} to ${status}`,
      formatNowIST()
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, status, bootstrap }, 200);
});
var verifyExchangeRoute = createRoute6({
  method: "post",
  path: "/cutter/tokens/verify-exchange",
  tags: ["Cutter Queue"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z6.object({
            qrPayload: z6.string().optional(),
            tokenCode: z6.string().optional()
          })
        }
      }
    }
  },
  responses: {
    200: { description: "QR bill verified and order handed over" },
    404: { description: "Token not found" },
    409: { description: "Already handed over" }
  }
});
cutterRoutes.openapi(verifyExchangeRoute, async (c) => {
  const auth = c.get("auth");
  const { qrPayload, tokenCode } = c.req.valid("json");
  const rawInput = (qrPayload || tokenCode || "").trim();
  if (!rawInput) {
    return c.json({ error: "Scan a pickup QR code or enter a Token ID (e.g. TOK-001)" }, 400);
  }
  let row = null;
  if (rawInput.startsWith("MEATFLOW:PICKUP:")) {
    const parts = rawInput.split(":");
    const [, , tokenId, , secret] = parts;
    row = await c.env.DB.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(auth.shopId, tokenId || "").first();
    if (!row || row.pickup_secret !== secret) {
      return c.json({ error: "Invalid or tampered pickup QR bill" }, 404);
    }
  } else {
    const norm = rawInput.replace(/^#/, "").toUpperCase();
    row = await c.env.DB.prepare(
      "SELECT * FROM cutter_tokens WHERE shop_id = ? AND (UPPER(token_code) = ? OR UPPER(invoice_id) = ?)"
    ).bind(auth.shopId, norm, norm).first();
    if (!row) {
      return c.json({ error: `No paid order found for "${rawInput}"` }, 404);
    }
  }
  if (row.cutter_status === "HANDED_OVER") {
    return c.json(
      {
        error: `${row.token_code} was already handed over to ${row.customer_name} by ${row.handed_over_by || "staff"}`,
        code: "ALREADY_HANDED_OVER",
        token: mapToken(row)
      },
      409
    );
  }
  if (row.cutter_status === "CANCELLED") {
    return c.json({ error: `${row.token_code} was cancelled/refunded` }, 400);
  }
  const handedOverAt = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE cutter_tokens SET cutter_status = 'HANDED_OVER', handed_over_at = ?, handed_over_by = ? WHERE shop_id = ? AND id = ?"
    ).bind(handedOverAt, auth.name, auth.shopId, row.id),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      `log-${Date.now()}`,
      `${auth.name} (${auth.role})`,
      `verified QR bill & handed over ${row.token_code} (${row.invoice_id})`,
      formatNowIST()
    )
  ]);
  const [updated, bootstrap] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(auth.shopId, row.id).first(),
    loadShopBootstrap(c.env.DB, auth.shopId)
  ]);
  return c.json({ ok: true, token: mapToken(updated), bootstrap }, 200);
});

// backend/src/routes/inventory.ts
import { OpenAPIHono as OpenAPIHono7, createRoute as createRoute7, z as z7 } from "@hono/zod-openapi";

// backend/src/lib/idempotency.ts
async function getIdempotentResponse(db, shopId, idemKey, method, path) {
  if (!idemKey || !idemKey.trim()) return null;
  const row = await db.prepare(
    "SELECT status_code, response_json FROM idempotency_keys WHERE shop_id = ? AND idem_key = ? AND method = ? AND path = ?"
  ).bind(shopId, idemKey.trim(), method, path).first();
  if (!row) return null;
  return {
    statusCode: row.status_code,
    body: JSON.parse(row.response_json)
  };
}
function buildSaveIdempotencyStatement(db, shopId, idemKey, method, path, statusCode, body) {
  if (!idemKey || !idemKey.trim()) return null;
  return db.prepare(
    "INSERT OR REPLACE INTO idempotency_keys (shop_id, idem_key, method, path, status_code, response_json) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(shopId, idemKey.trim(), method, path, statusCode, JSON.stringify(body));
}

// backend/src/routes/inventory.ts
var inventoryRoutes = new OpenAPIHono7();
inventoryRoutes.use("/inventory/*", requireAuth);
inventoryRoutes.use("/processing/*", requireAuth, requirePermission("process"));
inventoryRoutes.use("/livestock", requireAuth);
inventoryRoutes.use("/livestock/:id/mark-dead", requireAuth);
inventoryRoutes.use("/livestock/:id/mortality-audit", requireAuth, requireAdminRole);
inventoryRoutes.use("/catalog", requireAuth, requirePermission("prices"));
inventoryRoutes.use("/catalog/*", requireAuth, requirePermission("prices"));
inventoryRoutes.use("/cut-inventory/*", requireAuth);
var stockAdjustmentRoute = createRoute7({
  method: "post",
  path: "/inventory/adjustments",
  tags: ["Inventory"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z7.object({
            product: z7.string().min(1),
            deltaKg: z7.number(),
            reason: z7.string().default("Manual stock adjustment")
          })
        }
      }
    }
  },
  responses: { 201: { description: "Adjustment recorded" } }
});
inventoryRoutes.openapi(stockAdjustmentRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const db = c.env.DB;
  const idemKey = c.req.header("Idempotency-Key");
  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, "POST", "/api/v1/inventory/adjustments");
  if (cached) return c.json(cached.body, cached.statusCode);
  const [row, shopRow, ledCount] = await Promise.all([
    db.prepare("SELECT id, adjustments, available, reorder FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)").bind(auth.shopId, body.product).first(),
    db.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first(),
    db.prepare("SELECT COUNT(*) as cnt FROM stock_ledger WHERE shop_id = ?").bind(auth.shopId).first()
  ]);
  const stmts = [];
  if (row) {
    const nextAvail = Math.max(0, +(Number(row.available) + body.deltaKg).toFixed(2));
    const reorderLimit = Number(row.reorder ?? 5);
    stmts.push(
      db.prepare(
        `UPDATE cut_inventory
           SET adjustments = ROUND(adjustments + ?, 2),
               available = MAX(0, ROUND(available + ?, 2))
           WHERE shop_id = ? AND id = ?`
      ).bind(body.deltaKg, body.deltaKg, auth.shopId, row.id)
    );
    stmts.push(
      db.prepare("UPDATE catalog_items SET stock_kg = ?, unit_label = ?, low = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)").bind(nextAvail, `${nextAvail.toFixed(2)} kg`, nextAvail <= reorderLimit ? 1 : 0, auth.shopId, body.product)
    );
  }
  stmts.push(
    db.prepare(
      `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Adjustment', 'Adjustments', ?, 'Reconciled', ?, ?, ?)`
    ).bind(
      auth.shopId,
      uid("led"),
      formatNowIST(),
      `ADJ-2026-${20 + (ledCount?.cnt || 0)}`,
      body.product,
      `${body.deltaKg >= 0 ? "+" : ""}${body.deltaKg.toFixed(2)} kg`,
      auth.name,
      body.reason || "Manual stock adjustment",
      shopRow?.branch || "Main Counter"
    )
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    "POST",
    "/api/v1/inventory/adjustments",
    201,
    resp
  );
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 201);
});
var processingBatchRoute = createRoute7({
  method: "post",
  path: "/processing/batches",
  tags: ["Processing"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z7.object({
            batchId: z7.string().min(1),
            animalIds: z7.array(z7.string()).min(1),
            inputKg: z7.number().nonnegative(),
            cutsOutput: z7.array(
              z7.object({
                matchKey: z7.string().min(1),
                kg: z7.number().nonnegative()
              })
            ),
            yieldPct: z7.number().nonnegative()
          })
        }
      }
    }
  },
  responses: { 201: { description: "Processing batch confirmed" } }
});
inventoryRoutes.openapi(processingBatchRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const db = c.env.DB;
  const idemKey = c.req.header("Idempotency-Key");
  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, "POST", "/api/v1/processing/batches");
  if (cached) return c.json(cached.body, cached.statusCode);
  const shopRow = await db.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first();
  const activeBranch = shopRow?.branch || "Main Counter";
  const placeholders = body.animalIds.map(() => "?").join(",");
  const animalsRes = await db.prepare(`SELECT id, category, status FROM livestock WHERE shop_id = ? AND id IN (${placeholders})`).bind(auth.shopId, ...body.animalIds).all();
  const availAnimals = animalsRes.results.filter((a) => a.status === "Available");
  if (availAnimals.length !== body.animalIds.length) {
    return c.json({ error: "One or more selected livestock units are missing or not Available for processing" }, 400);
  }
  const distinctCats = Array.from(new Set(availAnimals.map((a) => a.category)));
  const batchCategory = distinctCats.length === 1 ? distinctCats[0] === "Chicken" ? "Chicken (Broiler)" : distinctCats[0] : distinctCats.join(" + ");
  const totalSaleable = body.cutsOutput.reduce((acc, item) => acc + item.kg, 0);
  const stmts = [];
  for (const animalId of body.animalIds) {
    stmts.push(
      db.prepare("UPDATE livestock SET status = 'Processed' WHERE shop_id = ? AND id = ? AND status = 'Available'").bind(auth.shopId, animalId)
    );
  }
  const cutRes = await db.prepare("SELECT id, product, category, processed, available, reorder FROM cut_inventory WHERE shop_id = ?").bind(auth.shopId).all();
  const primaryCat = distinctCats[0]?.toLowerCase() || "";
  for (const co of body.cutsOutput) {
    if (co.kg <= 0) continue;
    const mk = co.matchKey.trim().toLowerCase();
    let targetRow = cutRes.results.find((r) => r.product.trim().toLowerCase() === mk);
    if (!targetRow) {
      targetRow = cutRes.results.find((r) => {
        const prod = r.product.trim().toLowerCase();
        const cat = r.category.trim().toLowerCase();
        const sameCat = !primaryCat || cat === primaryCat || prod.includes(primaryCat);
        return sameCat && prod.includes(mk);
      });
    }
    if (!targetRow) continue;
    const nextAvail = +(Number(targetRow.available) + co.kg).toFixed(2);
    const reorderLimit = Number(targetRow.reorder ?? 5);
    stmts.push(
      db.prepare(
        `UPDATE cut_inventory
           SET processed = ROUND(processed + ?, 2),
               available = ROUND(available + ?, 2)
           WHERE shop_id = ? AND id = ?`
      ).bind(co.kg, co.kg, auth.shopId, targetRow.id)
    );
    stmts.push(
      db.prepare(
        `UPDATE catalog_items
           SET stock_kg = ROUND(stock_kg + ?, 2),
               unit_label = ?,
               low = CASE WHEN ROUND(stock_kg + ?, 2) <= ? THEN 1 ELSE 0 END
           WHERE shop_id = ? AND LOWER(name) = LOWER(?)`
      ).bind(co.kg, `${nextAvail.toFixed(2)} kg`, co.kg, reorderLimit, auth.shopId, targetRow.product)
    );
  }
  stmts.push(
    db.prepare(
      `INSERT INTO processing_history (shop_id, id, date, category, units, input_kg, output_kg, yield_pct, operator, status, branch)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?)`
    ).bind(
      auth.shopId,
      body.batchId,
      formatDateIST(),
      batchCategory,
      body.animalIds.length,
      body.inputKg,
      +totalSaleable.toFixed(2),
      +body.yieldPct.toFixed(1),
      auth.name,
      activeBranch
    )
  );
  stmts.push(
    db.prepare(
      `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Processing (+)', 'Processing (+)', ?, 'Reconciled', ?, ?, ?)`
    ).bind(
      auth.shopId,
      uid("led"),
      formatNowIST(),
      body.batchId,
      `${batchCategory} Cuts`,
      `+${totalSaleable.toFixed(2)} kg`,
      auth.name,
      `From ${body.animalIds.length} units (${body.yieldPct.toFixed(1)}% yield)`,
      activeBranch
    )
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, batchId: body.batchId, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    "POST",
    "/api/v1/processing/batches",
    201,
    resp
  );
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 201);
});
var addLivestockRoute = createRoute7({
  method: "post",
  path: "/livestock",
  tags: ["Livestock"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z7.object({
            id: z7.string().min(1),
            shortId: z7.string().min(1),
            category: z7.string().min(1),
            breed: z7.string().min(1),
            weight: z7.number().positive(),
            rate: z7.number().nonnegative(),
            supplier: z7.string().min(1),
            status: z7.string().default("Available"),
            date: z7.string().optional(),
            image: z7.string().default("/images/live-chicken.jpg")
          })
        }
      }
    }
  },
  responses: { 201: { description: "Livestock added" } }
});
inventoryRoutes.openapi(addLivestockRoute, async (c) => {
  const auth = c.get("auth");
  const a = c.req.valid("json");
  await c.env.DB.prepare(
    "INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    auth.shopId,
    a.id,
    a.shortId,
    a.category,
    a.breed,
    a.weight,
    a.rate,
    a.supplier,
    a.status,
    a.date || formatDateIST(),
    a.image
  ).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap }, 201);
});
inventoryRoutes.post("/livestock/:id/mark-dead", async (c) => {
  const auth = c.get("auth");
  const animalId = c.req.param("id");
  const db = c.env.DB;
  const animal = await db.prepare("SELECT * FROM livestock WHERE shop_id = ? AND id = ?").bind(auth.shopId, animalId).first();
  if (!animal) return c.json({ error: "Livestock record not found" }, 404);
  if (animal.status !== "Available") {
    return c.json({ error: `Cannot mark ${animal.status} animal as Dead` }, 400);
  }
  const nowShort = formatNowIST();
  await db.batch([
    db.prepare("UPDATE livestock SET status = 'Dead', mortality_reviewed = 0 WHERE shop_id = ? AND id = ?").bind(auth.shopId, animalId),
    db.prepare(
      `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes)
         VALUES (?, ?, ?, ?, ?, 'Mortality', 'Adjustments', ?, 'Pending Audit', ?, 'Reported mortality awaiting owner review')`
    ).bind(
      auth.shopId,
      uid("led-dead"),
      nowShort,
      animalId,
      `Live ${animal.category}`,
      `-1 unit (-${Number(animal.weight).toFixed(2)} kg)`,
      auth.name
    ),
    db.prepare(
      `INSERT INTO notifications (shop_id, id, type, badge, tone, title, desc, action_label, action_path, read)
         VALUES (?, ?, 'Livestock Deaths', 'Critical', 'danger', ?, ?, 'Review record', '/livestock', 0)`
    ).bind(
      auth.shopId,
      uid("notif-dead"),
      `Livestock Death Requires Owner Review \u2014 ${animalId}`,
      `1 ${animal.category} (${Number(animal.weight).toFixed(2)} kg) marked deceased by ${auth.name}.`
    ),
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(auth.shopId, uid("log"), `${auth.name} (${auth.role})`, `logged mortality for ${animalId}`, nowShort)
  ]);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
inventoryRoutes.post("/livestock/:id/mortality-audit", async (c) => {
  const auth = c.get("auth");
  const animalId = c.req.param("id");
  const nowShort = formatNowIST();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE livestock SET status = 'Audit Closed', mortality_reviewed = 1 WHERE shop_id = ? AND id = ?").bind(
      auth.shopId,
      animalId
    ),
    c.env.DB.prepare("UPDATE notifications SET read = 1 WHERE shop_id = ? AND title LIKE ?").bind(
      auth.shopId,
      `%${animalId}%`
    ),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `reviewed & closed mortality audit for ${animalId}`,
      nowShort
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
var createCatalogSchema = z7.object({
  name: z7.string().min(1),
  categoryKey: z7.enum(["chicken", "mutton", "seafood", "pork", "beef", "other"]).default("chicken"),
  retail: z7.number().nonnegative(),
  wholesale: z7.number().nonnegative(),
  bulk: z7.number().nonnegative().optional(),
  stockKg: z7.number().nonnegative().default(10),
  reorder: z7.number().nonnegative().default(5),
  unit: z7.string().optional(),
  image: z7.string().default("/images/chicken-curry-cut.jpg")
});
var CATEGORY_LABEL_MAP = {
  chicken: "Chicken",
  mutton: "Mutton",
  seafood: "Seafood",
  pork: "Pork",
  beef: "Beef",
  other: "Other"
};
inventoryRoutes.post("/catalog", async (c) => {
  const auth = c.get("auth");
  const parsed = createCatalogSchema.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: "Invalid catalog item payload", details: parsed.error.flatten() }, 400);
  }
  const b = parsed.data;
  const catId = `sku-${crypto.randomUUID().slice(0, 8)}`;
  const cutId = `cut-${crypto.randomUUID().slice(0, 8)}`;
  const unitLabel = b.unit === "tray" ? `${b.stockKg} trays` : `${b.stockKg.toFixed(2)} kg`;
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 99)"
    ).bind(
      auth.shopId,
      catId,
      b.categoryKey,
      b.name,
      b.retail,
      b.wholesale,
      b.bulk ?? b.wholesale,
      b.stockKg,
      b.unit ?? null,
      unitLabel,
      b.stockKg <= b.reorder ? 1 : 0,
      b.image
    ),
    c.env.DB.prepare(
      "INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, ?, 99)"
    ).bind(
      auth.shopId,
      cutId,
      b.name,
      CATEGORY_LABEL_MAP[b.categoryKey] || "Chicken",
      b.stockKg,
      b.stockKg,
      b.reorder,
      b.image
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id: catId, bootstrap }, 201);
});
inventoryRoutes.patch("/catalog/:id", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const body = await c.req.json();
  const existing = await c.env.DB.prepare("SELECT * FROM catalog_items WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!existing) return c.json({ error: "Catalog item not found" }, 404);
  const cutInfo = await c.env.DB.prepare("SELECT reorder, available FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)").bind(auth.shopId, existing.name).first();
  const nextName = body.name ?? existing.name;
  const nextKg = body.stockKg ?? existing.stock_kg;
  const reorderLimit = Number(cutInfo?.reorder ?? 5);
  const unitLabel = existing.unit === "tray" ? `${Math.round(Number(nextKg))} trays` : `${Number(nextKg).toFixed(2)} kg`;
  const delta = +(Number(nextKg) - Number(existing.stock_kg)).toFixed(2);
  const stmts = [
    c.env.DB.prepare(
      "UPDATE catalog_items SET name = ?, retail = ?, wholesale = ?, bulk = ?, stock_kg = ?, unit_label = ?, low = ? WHERE shop_id = ? AND id = ?"
    ).bind(
      nextName,
      body.retail ?? existing.retail,
      body.wholesale ?? existing.wholesale,
      body.bulk ?? existing.bulk ?? body.wholesale ?? existing.wholesale,
      nextKg,
      unitLabel,
      Number(nextKg) <= reorderLimit ? 1 : 0,
      auth.shopId,
      id
    ),
    c.env.DB.prepare(
      "UPDATE cut_inventory SET product = ?, available = ?, adjustments = ROUND(adjustments + ?, 2) WHERE shop_id = ? AND LOWER(product) = LOWER(?)"
    ).bind(nextName, nextKg, delta, auth.shopId, existing.name)
  ];
  if (delta !== 0) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes)
         VALUES (?, ?, ?, ?, ?, 'Adjustment', 'Adjustments', ?, 'Updated', ?, 'Catalog item stock update')`
      ).bind(
        auth.shopId,
        uid("led"),
        formatNowIST(),
        id,
        nextName,
        `${delta >= 0 ? "+" : ""}${delta.toFixed(2)} kg`,
        auth.name
      )
    );
  }
  await c.env.DB.batch(stmts);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
inventoryRoutes.delete("/catalog/:id", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare("SELECT name FROM catalog_items WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!existing) return c.json({ error: "Catalog item not found" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM catalog_items WHERE shop_id = ? AND id = ?").bind(auth.shopId, id),
    c.env.DB.prepare("DELETE FROM cut_inventory WHERE shop_id = ? AND LOWER(product) = LOWER(?)").bind(
      auth.shopId,
      existing.name
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
inventoryRoutes.patch("/cut-inventory/:id", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const body = await c.req.json();
  const existing = await c.env.DB.prepare("SELECT reorder, wastage, available FROM cut_inventory WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!existing) return c.json({ error: "Cut inventory item not found" }, 404);
  const nextReorder = body.reorder !== void 0 ? Number(body.reorder) : existing.reorder;
  const nextWastage = body.wastage !== void 0 ? Number(body.wastage) : existing.wastage;
  await c.env.DB.prepare("UPDATE cut_inventory SET reorder = ?, wastage = ? WHERE shop_id = ? AND id = ?").bind(nextReorder, nextWastage, auth.shopId, id).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

// backend/src/routes/onboarding.ts
import { OpenAPIHono as OpenAPIHono8, createRoute as createRoute8, z as z8 } from "@hono/zod-openapi";
var onboardingRoutes = new OpenAPIHono8();
onboardingRoutes.get("/public/demo-preview", async (c) => {
  const existing = await c.env.DB.prepare(
    "SELECT id FROM shops ORDER BY is_demo ASC, created_at DESC LIMIT 1"
  ).first();
  if (!existing) {
    return c.json({
      hasShops: false,
      shop: null,
      catalog: { chicken: [], mutton: [], seafood: [], pork: [], beef: [], other: [] },
      livestock: [],
      cutInventory: []
    });
  }
  const bootstrap = await loadShopBootstrap(c.env.DB, existing.id);
  if (!bootstrap) {
    return c.json({ hasShops: false, shop: null, catalog: { chicken: [], mutton: [], seafood: [], pork: [], beef: [], other: [] }, livestock: [], cutInventory: [] });
  }
  return c.json({
    hasShops: true,
    shop: bootstrap.shop,
    catalog: bootstrap.catalog,
    livestock: bootstrap.livestock,
    cutInventory: bootstrap.cutInventory
  });
});
var onboardingRoute = createRoute8({
  method: "post",
  path: "/onboarding",
  tags: ["Onboarding"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z8.object({
            shopData: z8.object({
              name: z8.string().min(1),
              owner: z8.string().min(1),
              mobile: z8.string().min(4),
              email: z8.string().default(""),
              address: z8.string().default(""),
              state: z8.string().default("Andhra Pradesh"),
              district: z8.string().default(""),
              city: z8.string().default(""),
              pin: z8.string().default(""),
              gstin: z8.string().default(""),
              upiVpa: z8.string().default(""),
              upiPayeeName: z8.string().default("")
            }),
            password: z8.string().min(4).default("meatflow2026"),
            selectedTypes: z8.array(z8.string()).default([]),
            selectedProducts: z8.array(z8.string()).default([]),
            customProducts: z8.array(
              z8.object({
                name: z8.string().min(1),
                categoryKey: z8.enum(["chicken", "mutton", "seafood", "pork", "beef", "other"]).optional().default("other"),
                retail: z8.number(),
                wholesale: z8.number()
              })
            ).default([]),
            prices: z8.array(
              z8.object({
                key: z8.string(),
                name: z8.string(),
                matchNames: z8.array(z8.string()).optional(),
                retail: z8.number(),
                wholesale: z8.number(),
                bulk: z8.number().optional(),
                image: z8.string().optional()
              })
            ).default([]),
            operations: z8.array(z8.string()).default(["Retail billing", "Cash", "UPI"]),
            platform: z8.enum(["web", "desktop", "android", "tablet"]).default("web")
          })
        }
      }
    }
  },
  responses: {
    201: { description: "Shop created and owner authenticated" }
  }
});
onboardingRoutes.openapi(onboardingRoute, async (c) => {
  const { shopData, password, selectedTypes, selectedProducts, customProducts, prices, operations, platform } = c.req.valid("json");
  const db = c.env.DB;
  const shopId = `shop-${crypto.randomUUID().slice(0, 8)}`;
  const ownerUserId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const { hash, salt } = await hashPassword(password);
  const nowShort = formatNowIST();
  const stmts = [];
  stmts.push(
    db.prepare(
      `INSERT INTO shops (
          id, name, owner_name, mobile, email, address, state, district, city, pin, gstin,
          upi_vpa, upi_payee_name,
          branch, branches_json, language, receipt_width, rules_json, categories_json,
          enabled_products_json, operations_json, chicken_api_dismissed, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`
    ).bind(
      shopId,
      shopData.name,
      shopData.owner,
      shopData.mobile,
      shopData.email || "",
      shopData.address || "",
      shopData.state || "",
      shopData.district || "",
      shopData.city || "",
      shopData.pin || "",
      shopData.gstin || "",
      (shopData.upiVpa || "").trim(),
      (shopData.upiPayeeName || shopData.name || "").trim(),
      "Main Counter",
      JSON.stringify(["Main Counter"]),
      "English (India)",
      "80mm Thermal Printer",
      JSON.stringify({ requireAdjustmentReason: true, warnWeightMismatch: true, protectShopPrices: true }),
      JSON.stringify(selectedTypes),
      JSON.stringify(selectedProducts),
      JSON.stringify(operations)
    )
  );
  stmts.push(
    db.prepare(
      "INSERT INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(ownerUserId, shopId, shopData.owner, shopData.mobile, shopData.email || "", "Owner", hash, salt)
  );
  let permOrder = 1;
  for (const p of INITIAL_PERMISSIONS) {
    stmts.push(
      db.prepare(
        "INSERT INTO permissions (shop_id, key, label, owner_allowed, admin_allowed, cashier_allowed, inventory_mgr_allowed, processor_allowed, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        p.key,
        p.label,
        p.Owner ? 1 : 0,
        p.Admin ? 1 : 0,
        p.Cashier ? 1 : 0,
        p["Inventory Mgr"] ? 1 : 0,
        p.Processor ? 1 : 0,
        permOrder++
      )
    );
  }
  let sortIdx = 1;
  let cutOrder = 1;
  let mrOrder = 1;
  const createdNames = /* @__PURE__ */ new Set();
  for (const p of prices) {
    if (createdNames.has(p.name.toLowerCase())) continue;
    createdNames.add(p.name.toLowerCase());
    const rawKey = (p.key || "other").toLowerCase();
    const catKey = ["chicken", "mutton", "seafood", "pork", "beef"].includes(rawKey) ? rawKey : "other";
    const catLabel = catKey === "chicken" ? "Chicken" : catKey === "mutton" ? "Mutton" : catKey === "seafood" ? "Seafood" : catKey === "pork" ? "Pork" : catKey === "beef" ? "Beef" : "Other";
    const isLive = /^live /i.test(p.name);
    const isEgg = /egg/i.test(p.name);
    if (!isLive) {
      stmts.push(
        db.prepare(
          "INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, ?)"
        ).bind(
          shopId,
          `sku-${catKey}-${sortIdx}`,
          catKey,
          p.name,
          p.retail,
          p.wholesale,
          p.bulk ?? p.wholesale,
          isEgg ? "tray" : null,
          isEgg ? "0 trays" : "0.00 kg",
          p.image || "/images/chicken-curry-cut.jpg",
          sortIdx++
        )
      );
      if (!isEgg) {
        stmts.push(
          db.prepare(
            "INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 5, ?, ?)"
          ).bind(shopId, `cut-${cutOrder}`, p.name, catLabel, p.image || "/images/chicken-curry-cut.jpg", cutOrder++)
        );
      }
    }
    const isChickenApi = catKey === "chicken" ? 1 : 0;
    stmts.push(
      db.prepare(
        "INSERT INTO market_rates (shop_id, id, category, product, sub, market_ref, prev_ref, delta, source, data_status, shop_retail, shop_wholesale, synced_at, is_chicken_api, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        shopId,
        `mr-${mrOrder}`,
        catLabel,
        p.name,
        "",
        p.retail,
        p.retail,
        "0",
        shopData.city || "Local",
        isChickenApi ? "API Ready" : "Manual",
        p.retail,
        p.wholesale,
        nowShort,
        isChickenApi,
        p.image || "/images/chicken-curry-cut.jpg",
        mrOrder++
      )
    );
  }
  for (const cp of customProducts) {
    if (createdNames.has(cp.name.toLowerCase())) continue;
    createdNames.add(cp.name.toLowerCase());
    const cpKey = cp.categoryKey || "other";
    const cpLabel = cpKey === "chicken" ? "Chicken" : cpKey === "mutton" ? "Mutton" : cpKey === "seafood" ? "Seafood" : cpKey === "pork" ? "Pork" : cpKey === "beef" ? "Beef" : "Other";
    stmts.push(
      db.prepare(
        "INSERT INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, bulk, stock_kg, unit, unit_label, low, image, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 1, ?, ?)"
      ).bind(
        shopId,
        `custom-${sortIdx}`,
        cpKey,
        cp.name,
        cp.retail,
        cp.wholesale,
        cp.wholesale,
        "0.00 kg",
        "/images/chicken-curry-cut.jpg",
        sortIdx++
      )
    );
    stmts.push(
      db.prepare(
        "INSERT INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 5, ?, ?)"
      ).bind(shopId, `cut-custom-${cutOrder}`, cp.name, cpLabel, "/images/chicken-curry-cut.jpg", cutOrder++)
    );
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      shopId,
      uid("log"),
      `${shopData.owner} (Owner)`,
      `completed shop onboarding for ${shopData.name}`,
      nowShort
    )
  );
  await db.batch(stmts);
  const shopRow = await db.prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first();
  const userRow = await db.prepare("SELECT * FROM users WHERE id = ?").bind(ownerUserId).first();
  const tokens = await issueSessionTokens(db, c.env, userRow, shopRow, platform, "Onboarding Web");
  const bootstrap = await loadShopBootstrap(db, shopId);
  return c.json({ ...tokens, bootstrap }, 201);
});

// backend/src/routes/orders.ts
import { OpenAPIHono as OpenAPIHono9, createRoute as createRoute9, z as z9 } from "@hono/zod-openapi";
var ordersRoutes = new OpenAPIHono9();
ordersRoutes.use("/customer-orders", requireAuth);
ordersRoutes.use("/customer-orders/*", requireAuth);
ordersRoutes.use("/purchase-orders", requireAuth);
ordersRoutes.use("/purchase-orders/*", requireAuth);
var createCustomerOrderRoute = createRoute9({
  method: "post",
  path: "/customer-orders",
  tags: ["Orders"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z9.object({
            customer: z9.string().min(1),
            type: z9.string().min(1),
            items: z9.string().min(1),
            summary: z9.string().min(1),
            total: z9.number().nonnegative(),
            advance: z9.number().nonnegative().default(0),
            balance: z9.number().nonnegative().optional(),
            schedule: z9.string().min(1),
            status: z9.string().default("Confirmed"),
            branch: z9.string().optional()
          })
        }
      }
    }
  },
  responses: { 201: { description: "Customer order created" } }
});
ordersRoutes.openapi(createCustomerOrderRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const [id, shopRow] = await Promise.all([
    nextSequentialCode(c.env.DB, "customer_orders", "id", auth.shopId, "ORD-2026-", 1),
    c.env.DB.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first()
  ]);
  const balance = body.balance ?? Math.max(0, body.total - body.advance);
  const branch = body.branch || shopRow?.branch || "Main Counter";
  await c.env.DB.prepare(
    `INSERT INTO customer_orders (shop_id, id, customer, type, items, summary, total, advance, balance, schedule, status, branch)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    auth.shopId,
    id,
    body.customer,
    body.type,
    body.items,
    body.summary,
    body.total,
    body.advance,
    balance,
    body.schedule,
    body.status,
    branch
  ).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
var updateOrderStatusRoute = createRoute9({
  method: "patch",
  path: "/customer-orders/:id/status",
  tags: ["Orders"],
  request: {
    params: z9.object({ id: z9.string() }),
    body: {
      content: {
        "application/json": {
          schema: z9.object({
            status: z9.enum(["Confirmed", "Preparing", "Ready", "Completed", "Cancelled"])
          })
        }
      }
    }
  },
  responses: {
    200: { description: "Order status updated" },
    404: { description: "Order not found" }
  }
});
ordersRoutes.openapi(updateOrderStatusRoute, async (c) => {
  const auth = c.get("auth");
  const { id } = c.req.valid("param");
  const { status } = c.req.valid("json");
  const existing = await c.env.DB.prepare("SELECT id FROM customer_orders WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!existing) return c.json({ error: "Customer order not found" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE customer_orders SET status = ? WHERE shop_id = ? AND id = ?").bind(
      status,
      auth.shopId,
      id
    ),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `marked order ${id} as ${status}`,
      formatNowIST()
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, status, bootstrap }, 200);
});
var createPurchaseOrderRoute = createRoute9({
  method: "post",
  path: "/purchase-orders",
  tags: ["Purchase Orders"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z9.object({
            supplier: z9.string().min(1),
            product: z9.string().min(1),
            units: z9.number().int().positive(),
            expectedWt: z9.number().positive(),
            rate: z9.number().nonnegative(),
            value: z9.number().nonnegative(),
            delivery: z9.string().min(1),
            terms: z9.string().default("Pay on Delivery"),
            branch: z9.string().optional()
          })
        }
      }
    }
  },
  responses: { 201: { description: "Purchase order created" } }
});
ordersRoutes.openapi(createPurchaseOrderRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const [id, shopRow] = await Promise.all([
    nextSequentialCode(c.env.DB, "purchase_orders", "id", auth.shopId, "PO-2026-", 1, 3),
    c.env.DB.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first()
  ]);
  const branch = body.branch || shopRow?.branch || "Main Counter";
  await c.env.DB.prepare(
    `INSERT INTO purchase_orders (shop_id, id, supplier, product, units, expected_wt, received_wt, rate, value, delivery, status, terms, branch)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'Pending', ?, ?)`
  ).bind(
    auth.shopId,
    id,
    body.supplier,
    body.product,
    body.units,
    body.expectedWt,
    body.rate,
    body.value,
    body.delivery,
    body.terms,
    branch
  ).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
ordersRoutes.post("/purchase-orders/:poId/receive", async (c) => {
  const auth = c.get("auth");
  const poId = c.req.param("poId");
  const db = c.env.DB;
  const idemKey = c.req.header("Idempotency-Key");
  const path = `/api/v1/purchase-orders/${poId}/receive`;
  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, "POST", path);
  if (cached) return c.json(cached.body, cached.statusCode);
  const body = await c.req.json();
  const po = await db.prepare("SELECT * FROM purchase_orders WHERE shop_id = ? AND id = ?").bind(auth.shopId, poId).first();
  if (!po) {
    return c.json({ error: "Purchase order not found" }, 404);
  }
  if (po.status === "Completed") {
    return c.json({ error: "Purchase order is already completed" }, 400);
  }
  const recUnits = Math.max(0, Math.round(Number(body.receivedUnits || 0)));
  const damagedUnits = Math.max(0, Math.round(Number(body.damagedUnits || 0)));
  const recWt = Number(body.receivedWt);
  if (!Number.isFinite(recWt) || recWt <= 0) {
    return c.json({ error: "Received weight must be positive" }, 400);
  }
  const totalRec = +(Number(po.received_wt) + recWt).toFixed(2);
  const status = totalRec >= Number(po.expected_wt) * 0.9 ? "Completed" : "Partial";
  const receiptCost = Math.round(recWt * Number(po.rate || 0));
  const nowShort = formatNowIST();
  const dateLong = formatDateIST();
  const noteText = [
    "Confirmed goods receipt",
    damagedUnits > 0 ? `${damagedUnits} damaged/missing units` : "",
    body.notes ? body.notes.trim() : ""
  ].filter(Boolean).join(" \xB7 ");
  const stmts = [
    db.prepare("UPDATE purchase_orders SET received_wt = ?, status = ? WHERE shop_id = ? AND id = ?").bind(totalRec, status, auth.shopId, poId),
    db.prepare(
      `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
         VALUES (?, ?, ?, ?, ?, 'Purchase (+)', 'Processing (+)', ?, 'Updated', ?, ?, ?)`
    ).bind(
      auth.shopId,
      uid("led"),
      nowShort,
      poId,
      po.product || "Live Broiler Chicken",
      `+${recUnits} units (+${recWt.toFixed(2)} kg)`,
      auth.name,
      noteText,
      po.branch || "Main Counter"
    )
  ];
  const sup = await db.prepare("SELECT id, total_purchases, paid, payable FROM suppliers WHERE shop_id = ? AND LOWER(name) = LOWER(?)").bind(auth.shopId, po.supplier).first();
  if (sup && receiptCost > 0) {
    const isAdvance = (po.terms || "").toLowerCase().includes("advance");
    stmts.push(
      db.prepare(
        `UPDATE suppliers
           SET total_purchases = ROUND(total_purchases + ?, 2),
               paid = ROUND(paid + ?, 2),
               payable = ROUND(payable + ?, 2),
               last_purchase = ?
           WHERE shop_id = ? AND id = ?`
      ).bind(receiptCost, isAdvance ? receiptCost : 0, isAdvance ? 0 : receiptCost, dateLong, auth.shopId, sup.id)
    );
  }
  const prodLower = (po.product || "").toLowerCase();
  const isLivePo = /^live\b/i.test(po.product || "") || /(chicken|broiler|goat|sheep|duck)/i.test(prodLower) && !/(cut|boneless|breast|wing|leg|liver|keema|rib|chops|bone|dressed|whole|tray|egg)/i.test(prodLower);
  if (isLivePo && recUnits > 0) {
    const liveCategory = prodLower.includes("goat") ? "Goat" : prodLower.includes("sheep") ? "Sheep" : prodLower.includes("duck") ? "Duck" : "Chicken";
    const prefix = liveCategory === "Goat" ? "GOT-2026-" : liveCategory === "Sheep" ? "SHP-2026-" : liveCategory === "Duck" ? "DCK-2026-" : "CHK-2026-";
    const firstCode = await nextSequentialCode(db, "livestock", "short_id", auth.shopId, prefix, 1, 3);
    const startNum = Number.parseInt(firstCode.slice(prefix.length), 10) || 1;
    const avgWt = +(recWt / recUnits).toFixed(2);
    const liveImg = liveCategory === "Goat" ? "/images/live-goat.jpg" : liveCategory === "Sheep" ? "/images/live-sheep.jpg" : "/images/live-chicken.jpg";
    const unitsToCreate = Math.min(recUnits, 150);
    for (let i = 0; i < unitsToCreate; i++) {
      const shortId = `${prefix}${String(startNum + i).padStart(3, "0")}`;
      stmts.push(
        db.prepare(
          "INSERT INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, mortality_reviewed, date, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)"
        ).bind(
          auth.shopId,
          `${shortId}-${uid("u").slice(-4)}`,
          shortId,
          liveCategory,
          po.product,
          avgWt,
          Number(po.rate || 0),
          po.supplier,
          "Available",
          dateLong,
          liveImg
        )
      );
    }
  } else {
    const cutRows = await db.prepare("SELECT id, product, purchased, available, reorder FROM cut_inventory WHERE shop_id = ?").bind(auth.shopId).all();
    for (const row of cutRows.results) {
      if (row.product.trim().toLowerCase() === prodLower.trim()) {
        const nextAvail = +(Number(row.available) + recWt).toFixed(2);
        const reorderLimit = Number(row.reorder ?? 5);
        stmts.push(
          db.prepare(
            `UPDATE cut_inventory
               SET purchased = ROUND(purchased + ?, 2),
                   available = ROUND(available + ?, 2)
               WHERE shop_id = ? AND id = ?`
          ).bind(recWt, recWt, auth.shopId, row.id)
        );
        stmts.push(
          db.prepare(
            `UPDATE catalog_items
               SET stock_kg = ROUND(stock_kg + ?, 2),
                   unit_label = ?,
                   low = CASE WHEN ROUND(stock_kg + ?, 2) <= ? THEN 1 ELSE 0 END
               WHERE shop_id = ? AND LOWER(name) = LOWER(?)`
          ).bind(recWt, `${nextAvail.toFixed(2)} kg`, recWt, reorderLimit, auth.shopId, row.product)
        );
      }
    }
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `received ${recWt.toFixed(2)} kg on ${poId} (${status})`,
      nowShort
    )
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, status, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(db, auth.shopId, idemKey, "POST", path, 200, resp);
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 200);
});

// backend/src/routes/parties.ts
import { OpenAPIHono as OpenAPIHono10, createRoute as createRoute10, z as z10 } from "@hono/zod-openapi";
var partiesRoutes = new OpenAPIHono10();
partiesRoutes.use("/market-rates", requireAuth, requirePermission("prices"));
partiesRoutes.use("/customers", requireAuth);
partiesRoutes.use("/customers/*", requireAuth);
partiesRoutes.use("/suppliers", requireAuth);
partiesRoutes.use("/suppliers/*", requireAuth);
var updateRatesRoute = createRoute10({
  method: "put",
  path: "/market-rates",
  tags: ["Market Rates"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z10.object({
            rates: z10.array(
              z10.object({
                id: z10.string(),
                product: z10.string(),
                marketRef: z10.number().optional(),
                shopRetail: z10.number(),
                shopWholesale: z10.number(),
                source: z10.string().optional(),
                dataStatus: z10.string().optional(),
                delta: z10.string().optional(),
                syncedAt: z10.string().optional()
              })
            )
          })
        }
      }
    }
  },
  responses: { 200: { description: "Market rates & catalog updated" } }
});
partiesRoutes.openapi(updateRatesRoute, async (c) => {
  const auth = c.get("auth");
  const { rates } = c.req.valid("json");
  const db = c.env.DB;
  const stmts = [];
  const nowShort = formatNowIST();
  for (const r of rates) {
    stmts.push(
      db.prepare(
        `UPDATE market_rates SET
            shop_retail = ?,
            shop_wholesale = ?,
            market_ref = COALESCE(?, market_ref),
            source = COALESCE(?, source),
            data_status = COALESCE(?, data_status),
            delta = COALESCE(?, delta),
            synced_at = COALESCE(?, synced_at)
           WHERE shop_id = ? AND id = ?`
      ).bind(
        r.shopRetail,
        r.shopWholesale,
        r.marketRef ?? null,
        r.source ?? null,
        r.dataStatus ?? null,
        r.delta ?? null,
        r.syncedAt ?? nowShort,
        auth.shopId,
        r.id
      )
    );
    stmts.push(
      db.prepare("UPDATE catalog_items SET retail = ?, wholesale = ? WHERE shop_id = ? AND LOWER(name) = LOWER(?)").bind(r.shopRetail, r.shopWholesale, auth.shopId, r.product)
    );
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      `log-${Date.now()}`,
      `${auth.name} (${auth.role})`,
      "verified & updated shop selling rates",
      nowShort
    )
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap }, 200);
});
var addCustomerRoute = createRoute10({
  method: "post",
  path: "/customers",
  tags: ["Customers"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z10.object({
            name: z10.string().min(1),
            mobile: z10.string().default(""),
            category: z10.string().default("Retail")
          })
        }
      }
    }
  },
  responses: { 201: { description: "Customer created" } }
});
partiesRoutes.openapi(addCustomerRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const id = uid("cust");
  await c.env.DB.prepare(
    "INSERT INTO customers (shop_id, id, name, mobile, category, orders, total_purchases, pending, last_purchase) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?)"
  ).bind(auth.shopId, id, body.name, body.mobile, body.category, formatDateIST()).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
partiesRoutes.post("/customers/:id/collect-payment", async (c) => {
  const auth = c.get("auth");
  const customerId = c.req.param("id");
  const db = c.env.DB;
  const idemKey = c.req.header("Idempotency-Key");
  const path = `/api/v1/customers/${customerId}/collect-payment`;
  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, "POST", path);
  if (cached) return c.json(cached.body, cached.statusCode);
  const body = await c.req.json();
  const target = await db.prepare("SELECT id, name, pending FROM customers WHERE shop_id = ? AND id = ?").bind(auth.shopId, customerId).first();
  if (!target || Number(body.amount) <= 0 || Number(target.pending) <= 0) {
    return c.json({ error: "Invalid customer or pending balance is 0" }, 400);
  }
  const paid = Math.min(Number(target.pending), Number(body.amount));
  const method = body.method || "UPI";
  const [txnId, shopRow, openTxns] = await Promise.all([
    nextSequentialCode(db, "transactions", "txn_id", auth.shopId, "TXN-", 1001),
    db.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first(),
    db.prepare(
      "SELECT txn_id, customer, bill_value, collected, status FROM transactions WHERE shop_id = ? AND status IN ('Pending', 'Partial') ORDER BY created_at ASC, rowid ASC"
    ).bind(auth.shopId).all()
  ]);
  const stmts = [
    db.prepare("UPDATE customers SET pending = MAX(0, ROUND(pending - ?, 2)) WHERE shop_id = ? AND id = ?").bind(paid, auth.shopId, customerId),
    db.prepare(
      `INSERT INTO transactions (
          shop_id, txn_id, invoice_id, customer, product, detail, type, method,
          bill_value, collected, datetime, date, status, branch, created_iso
        ) VALUES (?, ?, 'CREDIT-SETTLE', ?, 'Credit Balance Settlement', ?, 'Credit settlement', ?, ?, ?, ?, ?, 'Paid', ?, ?)`
    ).bind(
      auth.shopId,
      txnId,
      target.name,
      `Credit balance collection from ${target.name} via ${method}`,
      method,
      paid,
      paid,
      formatNowIST(),
      formatDateIST(),
      shopRow?.branch || "Main Counter",
      (/* @__PURE__ */ new Date()).toISOString()
    )
  ];
  let remainingToApply = paid;
  const targetNorm = target.name.trim().toLowerCase();
  for (const ot of openTxns.results) {
    if (remainingToApply <= 0) break;
    if (normalizeCustomerMatchName(ot.customer) !== targetNorm) continue;
    const due = Math.max(0, Number(ot.bill_value) - Number(ot.collected));
    if (due <= 0) continue;
    const applied = Math.min(due, remainingToApply);
    const nextCollected = +(Number(ot.collected) + applied).toFixed(2);
    const nextStatus = nextCollected >= Number(ot.bill_value) ? "Paid" : "Partial";
    stmts.push(
      db.prepare("UPDATE transactions SET collected = ?, status = ? WHERE shop_id = ? AND txn_id = ?").bind(nextCollected, nextStatus, auth.shopId, ot.txn_id)
    );
    remainingToApply = +(remainingToApply - applied).toFixed(2);
  }
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const resp = { ok: true, txnId, paid, bootstrap };
  const idemStmt = buildSaveIdempotencyStatement(db, auth.shopId, idemKey, "POST", path, 200, resp);
  if (idemStmt) await idemStmt.run();
  return c.json(resp, 200);
});
var addSupplierRoute = createRoute10({
  method: "post",
  path: "/suppliers",
  tags: ["Suppliers"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z10.object({
            name: z10.string().min(1),
            contact: z10.string().default(""),
            category: z10.string().default("")
          })
        }
      }
    }
  },
  responses: { 201: { description: "Supplier added" } }
});
partiesRoutes.openapi(addSupplierRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const id = uid("sup");
  await c.env.DB.prepare(
    "INSERT INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 'Active')"
  ).bind(auth.shopId, id, body.name, body.contact, body.category, formatDateIST()).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
partiesRoutes.post("/suppliers/:id/pay", async (c) => {
  const auth = c.get("auth");
  const supplierId = c.req.param("id");
  const { amount } = await c.req.json();
  const s = await c.env.DB.prepare("SELECT id, name, paid, payable FROM suppliers WHERE shop_id = ? AND id = ?").bind(auth.shopId, supplierId).first();
  if (!s || Number(amount) <= 0 || Number(s.payable) <= 0) {
    return c.json({ error: "Invalid supplier or payable balance is 0" }, 400);
  }
  const payAmt = Math.min(Number(s.payable), Number(amount));
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE suppliers SET paid = ROUND(paid + ?, 2), payable = MAX(0, ROUND(payable - ?, 2)) WHERE shop_id = ? AND id = ?"
    ).bind(payAmt, payAmt, auth.shopId, supplierId),
    c.env.DB.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `paid \u20B9${Math.round(payAmt).toLocaleString("en-IN")} to supplier ${s.name}`,
      formatNowIST()
    )
  ]);
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, paid: payAmt, bootstrap });
});

// backend/src/routes/payments.ts
import { OpenAPIHono as OpenAPIHono11, createRoute as createRoute11, z as z11 } from "@hono/zod-openapi";

// backend/src/lib/saleSettlement.ts
async function prepareSaleSettlement(params) {
  const {
    db,
    shopId,
    actorName,
    actorRole,
    branch,
    invoiceId,
    customerName,
    items,
    grandTotal,
    amountReceived,
    paymentMode,
    discount = 0,
    notes = "",
    animalIds = [],
    skipStockDeduction = false,
    linkedOrderId = null,
    heldBillId = null,
    paymentIntentId = null,
    createCutterToken = true
  } = params;
  const pending = Math.max(0, grandTotal - amountReceived);
  const status = pending === 0 ? "Paid" : amountReceived > 0 ? "Partial" : "Pending";
  const summaryProduct = items.length === 1 ? `${items[0].name} (${items[0].weight.toFixed(2)} kg)` : `${items[0].name} + ${items.length - 1} more`;
  const [txnId, tokenCode] = await Promise.all([
    nextSequentialCode(db, "transactions", "txn_id", shopId, "TXN-", 1001),
    createCutterToken ? nextSequentialCode(db, "cutter_tokens", "token_code", shopId, "TOK-", 1, 3) : Promise.resolve("")
  ]);
  const nowShort = formatNowIST();
  const dateLong = formatDateIST();
  const createdIso = (/* @__PURE__ */ new Date()).toISOString();
  const detail = items.map((i) => `${i.name} (${i.weight.toFixed(2)} ${i.unit === "tray" ? "trays" : "kg"} @ \u20B9${i.rate}/${i.unit === "tray" ? "tray" : "kg"})`).join(" + ");
  const txnType = pending === 0 ? "Full payment" : amountReceived > 0 ? "Partial payment" : "Credit invoice";
  const stmts = [];
  stmts.push(
    db.prepare(
      `INSERT INTO transactions (
          shop_id, txn_id, invoice_id, customer, product, detail, type, method,
          bill_value, collected, datetime, date, status, branch, discount, notes, items_json, animal_ids_json, created_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      shopId,
      txnId,
      invoiceId,
      customerName,
      summaryProduct,
      detail,
      txnType,
      paymentMode,
      grandTotal,
      amountReceived,
      nowShort,
      dateLong,
      status,
      branch,
      discount,
      notes,
      JSON.stringify(items),
      JSON.stringify(animalIds),
      createdIso
    )
  );
  if (!skipStockDeduction) {
    const [cutRows, catRows] = await Promise.all([
      db.prepare("SELECT id, product, sales, available, reorder FROM cut_inventory WHERE shop_id = ?").bind(shopId).all(),
      db.prepare("SELECT id, name, stock_kg, unit FROM catalog_items WHERE shop_id = ?").bind(shopId).all()
    ]);
    items.forEach((item) => {
      stmts.push(
        db.prepare(
          `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          shopId,
          uid("led"),
          nowShort,
          invoiceId,
          item.name,
          item.isLivestock ? "Live Sale" : "POS Sale",
          "Sales (-)",
          item.isLivestock ? `-${item.units ?? 1} units (-${item.weight.toFixed(2)} kg)` : item.unit === "tray" ? `-${Math.round(item.units ?? item.weight)} trays` : `-${item.weight.toFixed(2)} kg`,
          "Updated",
          `${actorName} (${actorRole})`,
          `POS ${paymentMode} sale`,
          branch
        )
      );
    });
    const reorderByName = /* @__PURE__ */ new Map();
    for (const row of cutRows.results) {
      const key = row.product.trim().toLowerCase();
      reorderByName.set(key, Number(row.reorder ?? 5));
      const sold = items.filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key).reduce((acc, i) => acc + Number(i.weight || 0), 0);
      if (!sold) continue;
      stmts.push(
        db.prepare(
          `UPDATE cut_inventory
             SET sales = ROUND(sales + ?, 2),
                 available = MAX(0, ROUND(available - ?, 2))
             WHERE shop_id = ? AND id = ?`
        ).bind(sold, sold, shopId, row.id)
      );
    }
    for (const cItem of catRows.results) {
      const key = cItem.name.trim().toLowerCase();
      const sold = items.filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key).reduce((acc, i) => acc + (cItem.unit === "tray" ? Number(i.units ?? i.weight ?? 0) : Number(i.weight || 0)), 0);
      if (!sold) continue;
      const nextKg = Math.max(0, +(Number(cItem.stock_kg) - sold).toFixed(2));
      const reorderLimit = reorderByName.get(key) ?? (cItem.unit === "tray" ? 3 : 5);
      const unitLabel = cItem.unit === "tray" ? `${Math.round(nextKg)} trays` : `${nextKg.toFixed(2)} kg`;
      stmts.push(
        db.prepare(
          `UPDATE catalog_items
             SET stock_kg = MAX(0, ROUND(stock_kg - ?, 2)),
                 unit_label = ?,
                 low = CASE WHEN MAX(0, ROUND(stock_kg - ?, 2)) <= ? THEN 1 ELSE 0 END
             WHERE shop_id = ? AND id = ?`
        ).bind(sold, unitLabel, sold, reorderLimit, shopId, cItem.id)
      );
    }
    if (animalIds.length > 0) {
      for (const animalId of animalIds) {
        stmts.push(
          db.prepare("UPDATE livestock SET status = 'Sold' WHERE shop_id = ? AND id = ?").bind(shopId, animalId)
        );
      }
    }
  }
  const normalizedCust = normalizeCustomerMatchName(customerName);
  const custRes = await db.prepare("SELECT id, name FROM customers WHERE shop_id = ?").bind(shopId).all();
  for (const cust of custRes.results) {
    if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
    stmts.push(
      db.prepare(
        `UPDATE customers
           SET orders = orders + 1,
               total_purchases = ROUND(total_purchases + ?, 2),
               pending = ROUND(pending + ?, 2),
               last_purchase = ?
           WHERE shop_id = ? AND id = ?`
      ).bind(grandTotal, pending, dateLong, shopId, cust.id)
    );
  }
  if (linkedOrderId) {
    stmts.push(
      db.prepare("UPDATE customer_orders SET status = 'Completed', balance = ? WHERE shop_id = ? AND id = ?").bind(pending, shopId, linkedOrderId)
    );
  }
  if (heldBillId) {
    stmts.push(db.prepare("DELETE FROM held_bills WHERE shop_id = ? AND id = ?").bind(shopId, heldBillId));
  }
  let tokenResult = null;
  if (createCutterToken) {
    const tokenId = `tok-${crypto.randomUUID().slice(0, 8)}`;
    const pickupSecret = crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
    const pickupQrPayload = `MEATFLOW:PICKUP:${tokenId}:${tokenCode}:${pickupSecret}`;
    stmts.push(
      db.prepare(
        `INSERT INTO cutter_tokens (
            shop_id, id, branch, token_code, pickup_secret, invoice_id, txn_id,
            payment_intent_id, customer_name, items_json, total_amount, payment_mode, cutter_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED')`
      ).bind(
        shopId,
        tokenId,
        branch,
        tokenCode,
        pickupSecret,
        invoiceId,
        txnId,
        paymentIntentId,
        customerName,
        JSON.stringify(items),
        grandTotal,
        paymentMode
      )
    );
    tokenResult = {
      id: tokenId,
      tokenCode,
      pickupSecret,
      pickupQrPayload,
      cutterStatus: "QUEUED"
    };
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      shopId,
      uid("log"),
      `${actorName} (${actorRole})`,
      `issued invoice ${invoiceId}${tokenResult ? ` (${tokenResult.tokenCode})` : ""} (\u20B9${Math.round(grandTotal).toLocaleString("en-IN")} via ${paymentMode}) [${branch}]`,
      nowShort
    )
  );
  return {
    txnId,
    invoiceId,
    status,
    branch,
    token: tokenResult,
    statements: stmts
  };
}

// backend/src/lib/upiAdapters.ts
var enc = new TextEncoder();
async function sha256Hex2(input) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function toBase64(input) {
  const bytes = enc.encode(input);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}
function timingSafeEqualStr(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
function buildShopUpiConfig(row) {
  const rawProvider = String(row.upi_provider || "DIRECT_VPA").toUpperCase();
  const validProviders = [
    "DIRECT_VPA",
    "BANK_DYNAMIC_WEBHOOK",
    "PHONEPE_DYNAMIC",
    "PAYTM_DYNAMIC",
    "RAZORPAY_QR"
  ];
  const provider = validProviders.includes(rawProvider) ? rawProvider : "DIRECT_VPA";
  return {
    shopId: String(row.id || ""),
    shopName: String(row.name || "MeatFlow Shop"),
    mobile: String(row.mobile || "9848000000"),
    vpa: String(row.upi_vpa || "").trim(),
    payeeName: String(row.upi_payee_name || row.name || "MeatFlow Shop").trim(),
    provider,
    merchantId: String(row.upi_merchant_id || "").trim(),
    apiKey: String(row.upi_api_key || "").trim(),
    apiSecret: String(row.upi_api_secret || "").trim(),
    saltIndex: String(row.upi_salt_index || "1").trim() || "1",
    webhookSecret: String(row.upi_webhook_secret || "").trim(),
    env: String(row.upi_env || "SANDBOX").toUpperCase() === "PRODUCTION" ? "PRODUCTION" : "SANDBOX",
    uniquePaise: Boolean(row.upi_unique_paise),
    platformFeePerOrder: Number(row.platform_fee_per_order || 0)
  };
}
function computeUpiEconomics(amount, provider, platformFeePerOrder) {
  const benchmarkGatewayFee = Number((amount * 0.0236).toFixed(2));
  const mdrFee = 0;
  const estimatedSavings = Number(Math.max(0, benchmarkGatewayFee - mdrFee).toFixed(2));
  const platformCommission = Number(Math.max(0, platformFeePerOrder || 0).toFixed(2));
  return {
    provider,
    mdrFee,
    estimatedSavings,
    platformCommission,
    benchmarkGatewayFee
  };
}
async function allocatePayableAmount(db, shopId, baseAmount, uniquePaiseEnabled) {
  const cleanBase = Number(Number(baseAmount).toFixed(2));
  if (!uniquePaiseEnabled) {
    return { baseAmount: cleanBase, payableAmount: cleanBase };
  }
  const pendingRows = await db.prepare("SELECT payable_amount FROM payment_intents WHERE shop_id = ? AND status = 'PENDING'").bind(shopId).all();
  const used = new Set(
    pendingRows.results.map((r) => Number(Number(r.payable_amount || 0).toFixed(2)))
  );
  for (let paise = 1; paise <= 99; paise += 1) {
    const candidate = Number((cleanBase + paise / 100).toFixed(2));
    if (!used.has(candidate)) {
      return { baseAmount: cleanBase, payableAmount: candidate };
    }
  }
  return { baseAmount: cleanBase, payableAmount: cleanBase };
}
function buildNpciUri(vpa, payeeName, amount, intentId) {
  const amountFixed = Number(amount).toFixed(2);
  return `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(payeeName)}&am=${amountFixed}&cu=INR&tr=${encodeURIComponent(intentId)}&tn=${encodeURIComponent(`MeatFlow ${intentId}`)}`;
}
function isLiveApiConfigured(config) {
  if (config.env !== "PRODUCTION") return false;
  if (!config.apiSecret || config.apiSecret.startsWith("test_") || config.apiSecret.startsWith("TEST_")) {
    return false;
  }
  if (config.provider === "RAZORPAY_QR") {
    return Boolean(config.apiKey && !config.apiKey.startsWith("rzp_test_"));
  }
  return Boolean(config.merchantId && !config.merchantId.startsWith("TEST_"));
}
async function createDynamicQr(config, params) {
  const cleanMobile = (config.mobile || "9848000000").replace(/\s+/g, "");
  const fallbackVpa = `${cleanMobile}@upi`;
  const effectiveVpa = config.vpa || fallbackVpa;
  const usingFallbackVpa = !config.vpa;
  const baseUri = buildNpciUri(effectiveVpa, config.payeeName, params.payableAmount, params.intentId);
  if (config.provider === "PHONEPE_DYNAMIC") {
    const payloadObj = {
      merchantId: config.merchantId || "PGTESTPAYUAT",
      merchantTransactionId: params.intentId,
      merchantUserId: `MF_${config.shopId}`,
      amount: Math.round(params.payableAmount * 100),
      paymentInstrument: { type: "UPI_QR" }
    };
    const b64Payload = toBase64(JSON.stringify(payloadObj));
    const salt = config.apiSecret || "sandbox-salt";
    const xVerify = `${await sha256Hex2(`${b64Payload}/pg/v1/pay${salt}`)}###${config.saltIndex}`;
    if (isLiveApiConfigured(config)) {
      const endpoint = "https://api.phonepe.com/apis/hermes/pg/v1/pay";
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-VERIFY": xVerify
        },
        body: JSON.stringify({ request: b64Payload }),
        signal: AbortSignal.timeout(6e3)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`PhonePe Dynamic QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = await resp.json();
      const qrData = data?.data?.instrumentResponse?.qrData || data?.data?.instrumentResponse?.intentUrl;
      return {
        qrUri: String(qrData || baseUri),
        providerRefId: String(data?.data?.merchantTransactionId || params.intentId),
        providerRaw: data,
        usingFallbackVpa,
        sandboxSimulated: false
      };
    }
    return {
      qrUri: baseUri,
      providerRefId: `PP_${params.intentId}`,
      providerRaw: { mode: "SANDBOX_SIMULATED", xVerifyPreview: xVerify.slice(0, 16) + "..." },
      usingFallbackVpa,
      sandboxSimulated: true
    };
  }
  if (config.provider === "PAYTM_DYNAMIC") {
    const body = {
      mid: config.merchantId || "PAYTM_TEST_MID",
      orderId: params.intentId,
      amount: params.payableAmount.toFixed(2),
      businessType: "UPI_QR_CODE",
      posId: config.shopId
    };
    const sig = await hmacSha256Hex(config.apiSecret || "paytm-sandbox-key", JSON.stringify(body));
    if (isLiveApiConfigured(config)) {
      const resp = await fetch("https://securegw.paytm.in/paymentservices/qr/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          head: { clientId: "C11", version: "v1", signature: sig }
        }),
        signal: AbortSignal.timeout(6e3)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Paytm Dynamic QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = await resp.json();
      const qrData = data?.body?.qrData;
      return {
        qrUri: String(qrData || baseUri),
        providerRefId: String(data?.body?.qrCodeId || params.intentId),
        providerRaw: data,
        usingFallbackVpa,
        sandboxSimulated: false
      };
    }
    return {
      qrUri: baseUri,
      providerRefId: `PTM_${params.intentId}`,
      providerRaw: { mode: "SANDBOX_SIMULATED", signaturePreview: sig.slice(0, 16) + "..." },
      usingFallbackVpa,
      sandboxSimulated: true
    };
  }
  if (config.provider === "RAZORPAY_QR") {
    if (isLiveApiConfigured(config)) {
      const authHeader = `Basic ${toBase64(`${config.apiKey}:${config.apiSecret}`)}`;
      const closeBy = Math.floor(new Date(params.expiresAt).getTime() / 1e3);
      const resp = await fetch("https://api.razorpay.com/v1/payments/qr_codes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader
        },
        body: JSON.stringify({
          type: "upi_qr",
          name: `${config.payeeName} ${params.intentId}`,
          usage: "single_use",
          fixed_amount: true,
          payment_amount: Math.round(params.payableAmount * 100),
          description: `MeatFlow ${params.customerName}`,
          close_by: closeBy,
          notes: { intent_id: params.intentId, shop_id: config.shopId }
        }),
        signal: AbortSignal.timeout(6e3)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Razorpay QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = await resp.json();
      return {
        qrUri: baseUri,
        providerRefId: String(data?.id || params.intentId),
        providerRaw: { ...data, qrImageUrl: data?.image_content || data?.qr_code_url || null },
        usingFallbackVpa,
        sandboxSimulated: false
      };
    }
    return {
      qrUri: baseUri,
      providerRefId: `qr_sandbox_${params.intentId}`,
      providerRaw: { mode: "SANDBOX_SIMULATED", keyId: config.apiKey || "rzp_test_sandbox" },
      usingFallbackVpa,
      sandboxSimulated: true
    };
  }
  return {
    qrUri: baseUri,
    providerRefId: params.intentId,
    providerRaw: { mode: config.provider, vpa: effectiveVpa },
    usingFallbackVpa,
    sandboxSimulated: false
  };
}
async function checkProviderStatus(config, intentId, providerRefId) {
  if (!isLiveApiConfigured(config)) {
    return { status: "PENDING" };
  }
  try {
    if (config.provider === "PHONEPE_DYNAMIC") {
      const path = `/pg/v1/status/${config.merchantId}/${intentId}`;
      const xVerify = `${await sha256Hex2(`${path}${config.apiSecret}`)}###${config.saltIndex}`;
      const resp = await fetch(`https://api.phonepe.com/apis/hermes${path}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-VERIFY": xVerify,
          "X-MERCHANT-ID": config.merchantId
        },
        signal: AbortSignal.timeout(5e3)
      });
      if (!resp.ok) return { status: "PENDING" };
      const data = await resp.json();
      if (data?.code === "PAYMENT_SUCCESS" || data?.data?.state === "COMPLETED") {
        return {
          status: "PAID",
          utrRef: String(data?.data?.paymentInstrument?.utr || data?.data?.transactionId || `PP${Date.now()}`),
          providerRaw: data
        };
      }
      return { status: "PENDING", providerRaw: data };
    }
    if (config.provider === "RAZORPAY_QR" && providerRefId) {
      const authHeader = `Basic ${toBase64(`${config.apiKey}:${config.apiSecret}`)}`;
      const resp = await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${providerRefId}/payments`, {
        method: "GET",
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(5e3)
      });
      if (!resp.ok) return { status: "PENDING" };
      const data = await resp.json();
      const captured = (data?.items || []).find((p) => p.status === "captured");
      if (captured) {
        return {
          status: "PAID",
          utrRef: String(captured?.acquirer_data?.rrn || captured?.id || `RZP${Date.now()}`),
          providerRaw: captured
        };
      }
      return { status: "PENDING", providerRaw: data };
    }
    if (config.provider === "PAYTM_DYNAMIC") {
      const body = { mid: config.merchantId, orderId: intentId };
      const sig = await hmacSha256Hex(config.apiSecret, JSON.stringify(body));
      const resp = await fetch("https://securegw.paytm.in/v3/order/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, head: { signature: sig } }),
        signal: AbortSignal.timeout(5e3)
      });
      if (!resp.ok) return { status: "PENDING" };
      const data = await resp.json();
      if (data?.body?.resultInfo?.resultStatus === "TXN_SUCCESS") {
        return {
          status: "PAID",
          utrRef: String(data?.body?.bankTxnId || data?.body?.txnId || `PTM${Date.now()}`),
          providerRaw: data
        };
      }
      return { status: "PENDING", providerRaw: data };
    }
  } catch {
    return { status: "PENDING" };
  }
  return { status: "PENDING" };
}
async function verifyWebhookAuth(providerParam, config, globalWebhookSecret, headers, rawBody) {
  const shopSecret = config?.webhookSecret || "";
  const activeSecret = shopSecret || globalWebhookSecret;
  const headerSecret = headers.get("x-upi-webhook-secret") || "";
  const rzpSig = headers.get("x-razorpay-signature");
  if (providerParam === "razorpay" && rzpSig && activeSecret) {
    const expected = await hmacSha256Hex(activeSecret, rawBody);
    return timingSafeEqualStr(expected, rzpSig);
  }
  const phonePeVerify = headers.get("x-verify");
  if (providerParam === "phonepe" && phonePeVerify && config?.apiSecret) {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed.response) {
        const expected = `${await sha256Hex2(`${parsed.response}${config.apiSecret}`)}###${config.saltIndex}`;
        return timingSafeEqualStr(expected, phonePeVerify);
      }
    } catch {
      return false;
    }
  }
  const hmacHeader = headers.get("x-upi-signature");
  if (hmacHeader && activeSecret) {
    const expected = await hmacSha256Hex(activeSecret, rawBody);
    if (timingSafeEqualStr(expected, hmacHeader)) return true;
  }
  if (activeSecret) {
    return timingSafeEqualStr(activeSecret, headerSecret);
  }
  return false;
}

// backend/src/routes/payments.ts
var paymentRoutes = new OpenAPIHono11();
paymentRoutes.use("/payments/upi-qr", requireAuth, requirePermission("pos"));
paymentRoutes.use("/payments/upi-qr/test-connection", requireAuth, requireAdminRole);
paymentRoutes.use("/payments/upi-qr/:id/status", requireAuth, requirePermission("pos"));
paymentRoutes.use("/payments/upi-qr/:id/simulate-paid", requireAuth, requirePermission("pos"));
paymentRoutes.use("/payments/upi-qr/:id/reopen", requireAuth, requirePermission("pos"));
paymentRoutes.use("/payments/upi-qr/:id/cancel", requireAuth, requirePermission("pos"));
paymentRoutes.use("/payments/upi-ledger", requireAuth);
function mapIntent(row) {
  const amount = Number(row.amount || 0);
  const payableAmount = Number(row.payable_amount || amount);
  return {
    id: row.id,
    shopId: row.shop_id,
    branch: row.branch,
    customerName: row.customer_name,
    items: JSON.parse(row.items_json || "[]"),
    discount: Number(row.discount || 0),
    notes: row.notes || "",
    amount,
    baseAmount: Number(row.base_amount || amount),
    payableAmount,
    upiVpa: row.upi_vpa,
    upiUri: row.upi_uri,
    provider: row.provider || "DIRECT_VPA",
    providerRefId: row.provider_ref_id || row.id,
    mdrFee: Number(row.mdr_fee || 0),
    estimatedSavings: Number(row.estimated_savings || 0),
    platformCommission: Number(row.platform_commission || 0),
    status: row.status,
    utrRef: row.utr_ref,
    invoiceId: row.invoice_id,
    txnId: row.txn_id,
    tokenId: row.token_id,
    tokenCode: row.token_code,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    createdBy: row.created_by
  };
}
async function finalizePaidIntent(db, intent, utrRef, actorName, actorRole) {
  if (intent.status === "PAID") {
    const existingTok = await db.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(intent.shop_id, intent.token_id).first();
    const bootstrap = await loadShopBootstrap(db, intent.shop_id);
    return {
      alreadyPaid: true,
      intent: mapIntent(intent),
      token: existingTok ? {
        id: existingTok.id,
        tokenCode: existingTok.token_code,
        pickupSecret: existingTok.pickup_secret,
        pickupQrPayload: `MEATFLOW:PICKUP:${existingTok.id}:${existingTok.token_code}:${existingTok.pickup_secret}`,
        cutterStatus: existingTok.cutter_status
      } : null,
      bootstrap
    };
  }
  if (intent.status === "CANCELLED" || intent.status === "EXPIRED") {
    throw new Error(`Cannot finalize ${intent.status} payment intent`);
  }
  const claim = await db.prepare("UPDATE payment_intents SET status = 'PROCESSING' WHERE shop_id = ? AND id = ? AND status = 'PENDING'").bind(intent.shop_id, intent.id).run();
  if (!claim.meta?.changes) {
    const latest = await db.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(intent.shop_id, intent.id).first();
    if (latest?.status === "PAID") {
      const existingTok = await db.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(latest.shop_id, latest.token_id).first();
      const bootstrap = await loadShopBootstrap(db, latest.shop_id);
      return {
        alreadyPaid: true,
        intent: mapIntent(latest),
        token: existingTok ? {
          id: existingTok.id,
          tokenCode: existingTok.token_code,
          pickupSecret: existingTok.pickup_secret,
          pickupQrPayload: `MEATFLOW:PICKUP:${existingTok.id}:${existingTok.token_code}:${existingTok.pickup_secret}`,
          cutterStatus: existingTok.cutter_status
        } : null,
        bootstrap
      };
    }
    throw new Error(`Payment intent is currently ${latest?.status || "unavailable"}`);
  }
  try {
    const items = JSON.parse(intent.items_json || "[]");
    const animalIds = JSON.parse(intent.animal_ids_json || "[]");
    const [fallbackInvoiceId, shopRow] = await Promise.all([
      intent.invoice_id ? Promise.resolve(intent.invoice_id) : nextSequentialCode(db, "transactions", "invoice_id", intent.shop_id, "INV-2026-", 1, 4),
      db.prepare("SELECT * FROM shops WHERE id = ?").bind(intent.shop_id).first()
    ]);
    const invoiceId = intent.invoice_id || fallbackInvoiceId;
    const providerId = intent.provider || shopRow?.upi_provider || "DIRECT_VPA";
    const econ = computeUpiEconomics(
      Number(intent.amount),
      providerId,
      Number(shopRow?.platform_fee_per_order || 0)
    );
    const settlement = await prepareSaleSettlement({
      db,
      shopId: intent.shop_id,
      actorName,
      actorRole,
      branch: intent.branch,
      invoiceId,
      customerName: intent.customer_name,
      items,
      grandTotal: Number(intent.amount),
      amountReceived: Number(intent.amount),
      paymentMode: "UPI",
      discount: Number(intent.discount || 0),
      notes: intent.notes || `UPI UTR: ${utrRef}`,
      animalIds,
      paymentIntentId: intent.id,
      createCutterToken: true
    });
    const paidAt = (/* @__PURE__ */ new Date()).toISOString();
    const stmts = [
      ...settlement.statements,
      db.prepare(
        `UPDATE payment_intents
           SET status = 'PAID',
               utr_ref = ?,
               invoice_id = ?,
               txn_id = ?,
               token_id = ?,
               token_code = ?,
               mdr_fee = ?,
               estimated_savings = ?,
               platform_commission = ?,
               paid_at = ?
           WHERE shop_id = ? AND id = ? AND status = 'PROCESSING'`
      ).bind(
        utrRef,
        settlement.invoiceId,
        settlement.txnId,
        settlement.token?.id || "",
        settlement.token?.tokenCode || "",
        econ.mdrFee,
        econ.estimatedSavings,
        econ.platformCommission,
        paidAt,
        intent.shop_id,
        intent.id
      )
    ];
    await db.batch(stmts);
    const [updatedIntent, bootstrap] = await Promise.all([
      db.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(intent.shop_id, intent.id).first(),
      loadShopBootstrap(db, intent.shop_id)
    ]);
    return {
      alreadyPaid: false,
      intent: mapIntent(updatedIntent),
      token: settlement.token,
      bootstrap
    };
  } catch (err) {
    await db.prepare("UPDATE payment_intents SET status = 'PENDING' WHERE shop_id = ? AND id = ? AND status = 'PROCESSING'").bind(intent.shop_id, intent.id).run().catch(() => {
    });
    throw err;
  }
}
var createUpiQrRoute = createRoute11({
  method: "post",
  path: "/payments/upi-qr",
  tags: ["UPI Payments"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z11.object({
            customerName: z11.string().default("Walk-in Customer"),
            items: z11.array(
              z11.object({
                name: z11.string().min(1),
                weight: z11.number().nonnegative(),
                rate: z11.number().nonnegative(),
                units: z11.number().optional(),
                isLivestock: z11.boolean().optional()
              })
            ).min(1),
            grandTotal: z11.number().positive(),
            discount: z11.number().nonnegative().optional().default(0),
            notes: z11.string().optional().default(""),
            animalIds: z11.array(z11.string()).optional().default([]),
            branch: z11.string().optional()
          })
        }
      }
    }
  },
  responses: {
    201: { description: "Merchant Dynamic UPI QR Payment Intent created" }
  }
});
paymentRoutes.openapi(createUpiQrRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const db = c.env.DB;
  const shopRow = await db.prepare("SELECT * FROM shops WHERE id = ?").bind(auth.shopId).first();
  if (!shopRow) return c.json({ error: "Shop not found" }, 404);
  const config = buildShopUpiConfig(shopRow);
  const intentId = `UPI-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { baseAmount, payableAmount } = await allocatePayableAmount(
    db,
    auth.shopId,
    body.grandTotal,
    config.uniquePaise
  );
  const branch = body.branch || String(shopRow.branch || "Main Counter");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
  const qrResult = await createDynamicQr(config, {
    intentId,
    payableAmount,
    customerName: body.customerName,
    expiresAt
  });
  const cleanMobile = (config.mobile || "9848000000").replace(/\s+/g, "");
  const effectiveVpa = config.vpa || `${cleanMobile}@upi`;
  await db.prepare(
    `INSERT INTO payment_intents (
        id, shop_id, branch, customer_name, items_json, discount, notes, animal_ids_json,
        amount, base_amount, payable_amount, upi_vpa, upi_uri,
        provider, provider_ref_id, provider_raw_json,
        status, expires_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
  ).bind(
    intentId,
    auth.shopId,
    branch,
    body.customerName,
    JSON.stringify(body.items),
    body.discount ?? 0,
    body.notes ?? "",
    JSON.stringify(body.animalIds ?? []),
    baseAmount,
    baseAmount,
    payableAmount,
    effectiveVpa,
    qrResult.qrUri,
    config.provider,
    qrResult.providerRefId,
    JSON.stringify(qrResult.providerRaw || {}),
    expiresAt,
    auth.name
  ).run();
  const created = await db.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, intentId).first();
  return c.json(
    {
      intent: mapIntent(created),
      upiUri: qrResult.qrUri,
      usingFallbackVpa: qrResult.usingFallbackVpa,
      sandboxSimulated: qrResult.sandboxSimulated
    },
    201
  );
});
paymentRoutes.get("/payments/upi-qr", async (c) => {
  const auth = c.get("auth");
  const res = await c.env.DB.prepare(
    "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PENDING' ORDER BY created_at ASC, rowid ASC LIMIT 50"
  ).bind(auth.shopId).all();
  const now = Date.now();
  const pending = [];
  for (const row of res.results) {
    if (new Date(row.expires_at).getTime() <= now) {
      await c.env.DB.prepare("UPDATE payment_intents SET status = 'EXPIRED' WHERE shop_id = ? AND id = ?").bind(auth.shopId, row.id).run();
    } else {
      pending.push(mapIntent(row));
    }
  }
  const [expiredRes, paidRes] = await Promise.all([
    c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'EXPIRED' ORDER BY created_at DESC, rowid DESC LIMIT 20"
    ).bind(auth.shopId).all(),
    c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PAID' ORDER BY paid_at DESC, created_at DESC, rowid DESC LIMIT 15"
    ).bind(auth.shopId).all()
  ]);
  return c.json({
    pending,
    expired: expiredRes.results.map(mapIntent),
    paid: paidRes.results.map(mapIntent)
  });
});
paymentRoutes.post("/payments/upi-qr/test-connection", async (c) => {
  const auth = c.get("auth");
  const shopRow = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(auth.shopId).first();
  if (!shopRow) return c.json({ error: "Shop not found" }, 404);
  const config = buildShopUpiConfig(shopRow);
  const testId = `TEST-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 5 * 60 * 1e3).toISOString();
  try {
    const qrResult = await createDynamicQr(config, {
      intentId: testId,
      payableAmount: 1,
      customerName: "Diagnostic Test",
      expiresAt
    });
    const providerSlug = config.provider === "PHONEPE_DYNAMIC" ? "phonepe" : config.provider === "PAYTM_DYNAMIC" ? "paytm" : config.provider === "RAZORPAY_QR" ? "razorpay" : "bank";
    return c.json({
      ok: true,
      provider: config.provider,
      env: config.env,
      sandboxSimulated: qrResult.sandboxSimulated,
      usingFallbackVpa: qrResult.usingFallbackVpa,
      providerRefId: qrResult.providerRefId,
      sampleQrUri: qrResult.qrUri,
      webhookPath: `/api/v1/payments/upi-qr/webhook/${providerSlug}`
    });
  } catch (err) {
    return c.json(
      {
        ok: false,
        provider: config.provider,
        error: err instanceof Error ? err.message : "Connection test failed"
      },
      400
    );
  }
});
paymentRoutes.get("/payments/upi-ledger", async (c) => {
  const auth = c.get("auth");
  const [rows, agg] = await Promise.all([
    c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100"
    ).bind(auth.shopId).all(),
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as upi_orders_count,
        COALESCE(SUM(amount), 0) as total_upi_collected,
        COALESCE(SUM(mdr_fee), 0) as total_mdr_fee,
        COALESCE(SUM(estimated_savings), 0) as total_gateway_savings,
        COALESCE(SUM(platform_commission), 0) as total_platform_commission
       FROM payment_intents WHERE shop_id = ? AND status = 'PAID'`
    ).bind(auth.shopId).first()
  ]);
  return c.json({
    intents: rows.results.map(mapIntent),
    upiEconomics: {
      upiOrdersCount: Number(agg?.upi_orders_count || 0),
      totalUpiCollected: Number(agg?.total_upi_collected || 0),
      totalMdrFee: Number(agg?.total_mdr_fee || 0),
      totalGatewaySavings: Number(agg?.total_gateway_savings || 0),
      totalPlatformCommission: Number(agg?.total_platform_commission || 0)
    }
  });
});
paymentRoutes.get("/payments/upi-qr/:id/status", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!row) return c.json({ error: "Payment intent not found" }, 404);
  if (row.status === "PENDING" && new Date(row.expires_at).getTime() <= Date.now()) {
    await c.env.DB.prepare("UPDATE payment_intents SET status = 'EXPIRED' WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).run();
    row.status = "EXPIRED";
  }
  if (row.status === "PENDING") {
    const lastCheckMs = row.last_provider_check_at ? new Date(row.last_provider_check_at).getTime() : 0;
    if (Date.now() - lastCheckMs >= 4e3) {
      const shopRow = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(auth.shopId).first();
      if (shopRow) {
        const config = buildShopUpiConfig(shopRow);
        await c.env.DB.prepare("UPDATE payment_intents SET last_provider_check_at = ? WHERE shop_id = ? AND id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), auth.shopId, id).run();
        const remote = await checkProviderStatus(config, row.id, row.provider_ref_id || row.id);
        if (remote.status === "PAID") {
          const settled = await finalizePaidIntent(
            c.env.DB,
            row,
            remote.utrRef || `PSP${Date.now().toString().slice(-8)}`,
            auth.name,
            auth.role
          );
          return c.json({ status: "PAID", ...settled });
        }
      }
    }
  }
  if (row.status === "PAID") {
    const [tok, bootstrap] = await Promise.all([
      c.env.DB.prepare("SELECT * FROM cutter_tokens WHERE shop_id = ? AND id = ?").bind(auth.shopId, row.token_id).first(),
      loadShopBootstrap(c.env.DB, auth.shopId)
    ]);
    return c.json({
      status: "PAID",
      intent: mapIntent(row),
      token: tok ? {
        id: tok.id,
        tokenCode: tok.token_code,
        pickupSecret: tok.pickup_secret,
        pickupQrPayload: `MEATFLOW:PICKUP:${tok.id}:${tok.token_code}:${tok.pickup_secret}`,
        cutterStatus: tok.cutter_status
      } : null,
      bootstrap
    });
  }
  return c.json({
    status: row.status,
    intent: mapIntent(row),
    token: null
  });
});
paymentRoutes.post("/payments/upi-qr/:id/simulate-paid", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  if (c.env.ENVIRONMENT === "production" && auth.role !== "Owner" && auth.role !== "Admin") {
    return c.json({ error: "Simulated UPI credit is disabled in production for non-admin users" }, 403);
  }
  const row = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!row) return c.json({ error: "Payment intent not found" }, 404);
  if (row.status === "CANCELLED" || row.status === "EXPIRED") {
    return c.json({ error: `Cannot settle ${row.status} payment intent` }, 400);
  }
  let bodyUtr = "";
  try {
    const body = await c.req.json();
    bodyUtr = (body?.utrRef || "").trim();
  } catch {
  }
  const utrRef = bodyUtr || `UTR${Date.now().toString().slice(-10)}`;
  const result = await finalizePaidIntent(c.env.DB, row, utrRef, auth.name, auth.role);
  return c.json({ status: "PAID", ...result }, 200);
});
paymentRoutes.post("/payments/upi-qr/:id/reopen", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!row) return c.json({ error: "Payment intent not found" }, 404);
  if (row.status === "PAID") return c.json({ error: "Already paid" }, 400);
  if (row.status === "CANCELLED") return c.json({ error: "Cannot reopen a cancelled QR slip" }, 400);
  const nextExpiry = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
  await c.env.DB.prepare("UPDATE payment_intents SET status = 'PENDING', expires_at = ? WHERE shop_id = ? AND id = ?").bind(nextExpiry, auth.shopId, id).run();
  const updated = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  return c.json({ ok: true, intent: mapIntent(updated) });
});
paymentRoutes.post("/payments/upi-qr/:id/cancel", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT status FROM payment_intents WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).first();
  if (!row) return c.json({ error: "Payment intent not found" }, 404);
  if (row.status === "PAID") return c.json({ error: "Already paid" }, 400);
  await c.env.DB.prepare("UPDATE payment_intents SET status = 'CANCELLED' WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).run();
  return c.json({ ok: true, status: "CANCELLED" });
});
async function handleWebhookCallback(c, providerParam) {
  const rawBody = await c.req.text();
  let parsed = {};
  try {
    parsed = JSON.parse(rawBody || "{}");
  } catch {
    return c.json({ error: "Invalid JSON webhook payload" }, 400);
  }
  if (providerParam === "phonepe" && typeof parsed.response === "string") {
    try {
      const decoded = atob(parsed.response);
      parsed = { ...parsed, ...JSON.parse(decoded) };
    } catch {
      return c.json({ error: "Invalid PhonePe response payload" }, 400);
    }
  }
  const intentId = parsed.intentId || parsed.merchantTransactionId || parsed.orderId || parsed?.data?.merchantTransactionId || parsed?.payload?.payment?.entity?.notes?.intent_id || "";
  const providerRefId = parsed.providerRefId || parsed?.payload?.qr_code?.entity?.id || parsed?.data?.transactionId || "";
  const shopIdHint = parsed.shopId || parsed?.payload?.payment?.entity?.notes?.shop_id || "";
  const payableAmountHint = Number(parsed.payableAmount ?? parsed.amount ?? 0);
  const normalizedStatus = String(
    parsed.status || parsed.code || parsed?.body?.resultInfo?.resultStatus || parsed.event || "PAID"
  ).toUpperCase();
  const isPaidEvent = [
    "PAID",
    "SUCCESS",
    "COMPLETED",
    "PAYMENT_SUCCESS",
    "TXN_SUCCESS",
    "QR_CODE.CREDITED",
    "PAYMENT.CAPTURED"
  ].includes(normalizedStatus);
  if (!isPaidEvent) {
    return c.json({ ignored: true, status: normalizedStatus });
  }
  let row = null;
  if (intentId) {
    row = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE id = ? OR provider_ref_id = ?").bind(intentId, intentId).first();
  } else if (providerRefId) {
    row = await c.env.DB.prepare("SELECT * FROM payment_intents WHERE provider_ref_id = ?").bind(providerRefId).first();
  } else if (shopIdHint && payableAmountHint > 0) {
    const candidates = await c.env.DB.prepare(
      "SELECT * FROM payment_intents WHERE shop_id = ? AND status = 'PENDING' AND ABS(payable_amount - ?) < 0.005 ORDER BY created_at ASC"
    ).bind(shopIdHint, payableAmountHint).all();
    if (candidates.results.length === 1) {
      row = candidates.results[0];
    } else if (candidates.results.length > 1) {
      return c.json({ error: "Ambiguous amount match \u2014 enable Unique Paise in Settings" }, 409);
    }
  }
  if (!row) {
    return c.json({ error: "Payment intent not found" }, 404);
  }
  if (row.status === "CANCELLED" || row.status === "EXPIRED") {
    return c.json({ error: `Cannot settle ${row.status} payment intent` }, 400);
  }
  const shopRow = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(row.shop_id).first();
  const config = shopRow ? buildShopUpiConfig(shopRow) : null;
  const ok = await verifyWebhookAuth(
    providerParam,
    config,
    (c.env.UPI_WEBHOOK_SECRET || "").trim(),
    c.req.raw.headers,
    rawBody
  );
  if (!ok) {
    return c.json({ error: "Invalid webhook signature or secret" }, 401);
  }
  const utrRef = parsed.utrRef || parsed.utr || parsed.bankTxnId || parsed?.data?.paymentInstrument?.utr || parsed?.payload?.payment?.entity?.acquirer_data?.rrn || `PGUTR${Date.now().toString().slice(-10)}`;
  const result = await finalizePaidIntent(
    c.env.DB,
    row,
    String(utrRef),
    row.created_by || "Dynamic UPI Webhook",
    "Cashier"
  );
  return c.json({
    ok: true,
    status: "PAID",
    tokenCode: result.token?.tokenCode,
    invoiceId: result.intent.invoiceId,
    estimatedSavings: result.intent.estimatedSavings
  });
}
paymentRoutes.post("/payments/upi-qr/webhook", async (c) => handleWebhookCallback(c));
paymentRoutes.post(
  "/payments/upi-qr/webhook/:provider",
  async (c) => handleWebhookCallback(c, c.req.param("provider"))
);

// backend/src/routes/pos.ts
import { OpenAPIHono as OpenAPIHono12, createRoute as createRoute12, z as z12 } from "@hono/zod-openapi";
var posRoutes = new OpenAPIHono12();
posRoutes.use("/pos/*", requireAuth, requirePermission("pos"));
posRoutes.use("/transactions/:txnId/settle", requireAuth, requirePermission("pos"));
posRoutes.use("/transactions/:txnId/refund", requireAuth, requirePermission("refunds"));
var posSaleRoute = createRoute12({
  method: "post",
  path: "/pos/sales",
  tags: ["POS"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z12.object({
            invoiceId: z12.string().min(1),
            customerName: z12.string().min(1),
            items: z12.array(
              z12.object({
                name: z12.string().min(1),
                weight: z12.number().nonnegative(),
                rate: z12.number().nonnegative(),
                units: z12.number().optional(),
                isLivestock: z12.boolean().optional()
              })
            ).min(1),
            grandTotal: z12.number().nonnegative(),
            amountReceived: z12.number().nonnegative(),
            paymentMode: z12.string().min(1),
            branch: z12.string().optional(),
            discount: z12.number().nonnegative().optional().default(0),
            notes: z12.string().optional().default(""),
            animalIds: z12.array(z12.string()).optional().default([]),
            skipStockDeduction: z12.boolean().optional().default(false),
            linkedOrderId: z12.string().nullable().optional(),
            heldBillId: z12.string().nullable().optional(),
            sendToCutterQueue: z12.boolean().optional().default(true)
          })
        }
      }
    }
  },
  responses: {
    201: { description: "POS sale recorded atomically" }
  }
});
posRoutes.openapi(posSaleRoute, async (c) => {
  const auth = c.get("auth");
  const body = c.req.valid("json");
  const db = c.env.DB;
  const idemKey = c.req.header("Idempotency-Key");
  const cached = await getIdempotentResponse(db, auth.shopId, idemKey, "POST", "/api/v1/pos/sales");
  if (cached) {
    return c.json(cached.body, cached.statusCode);
  }
  const shopRow = await db.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first();
  const activeBranch = body.branch || shopRow?.branch || "Main Counter";
  const settlement = await prepareSaleSettlement({
    db,
    shopId: auth.shopId,
    actorName: auth.name,
    actorRole: auth.role,
    branch: activeBranch,
    invoiceId: body.invoiceId,
    customerName: body.customerName,
    items: body.items,
    grandTotal: body.grandTotal,
    amountReceived: body.amountReceived,
    paymentMode: body.paymentMode,
    discount: body.discount,
    notes: body.notes,
    animalIds: body.animalIds,
    skipStockDeduction: body.skipStockDeduction,
    linkedOrderId: body.linkedOrderId,
    heldBillId: body.heldBillId,
    createCutterToken: body.sendToCutterQueue ?? true
  });
  await db.batch(settlement.statements);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  const responseBody = {
    txnId: settlement.txnId,
    invoiceId: settlement.invoiceId,
    status: settlement.status,
    branch: settlement.branch,
    token: settlement.token,
    bootstrap
  };
  const idemStmt = buildSaveIdempotencyStatement(
    db,
    auth.shopId,
    idemKey,
    "POST",
    "/api/v1/pos/sales",
    201,
    responseBody
  );
  if (idemStmt) await idemStmt.run();
  return c.json(responseBody, 201);
});
posRoutes.get("/pos/held-bills", async (c) => {
  const auth = c.get("auth");
  const res = await c.env.DB.prepare("SELECT * FROM held_bills WHERE shop_id = ? ORDER BY created_at DESC").bind(auth.shopId).all();
  return c.json({
    heldBills: res.results.map((r) => ({
      id: r.id,
      branch: r.branch,
      label: r.label,
      customerName: r.customer_name,
      priceTier: r.price_tier,
      items: JSON.parse(String(r.items_json || "[]")),
      discount: Number(r.discount || 0),
      notes: String(r.notes || ""),
      createdBy: r.created_by
    }))
  });
});
posRoutes.post("/pos/held-bills", async (c) => {
  const auth = c.get("auth");
  const body = await c.req.json();
  if (!body.items || body.items.length === 0) {
    return c.json({ error: "Cannot hold an empty cart" }, 400);
  }
  const id = `held-${crypto.randomUUID().slice(0, 8)}`;
  const shopRow = await c.env.DB.prepare("SELECT branch FROM shops WHERE id = ?").bind(auth.shopId).first();
  await c.env.DB.prepare(
    "INSERT INTO held_bills (shop_id, id, branch, label, customer_name, price_tier, items_json, discount, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    auth.shopId,
    id,
    body.branch || shopRow?.branch || "Main Counter",
    body.label || `Hold by ${auth.name}`,
    body.customerName || "Walk-in Customer",
    body.priceTier || "retail",
    JSON.stringify(body.items),
    body.discount || 0,
    body.notes || "",
    auth.name
  ).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ id, bootstrap }, 201);
});
posRoutes.delete("/pos/held-bills/:id", async (c) => {
  const auth = c.get("auth");
  const id = c.req.param("id");
  await c.env.DB.prepare("DELETE FROM held_bills WHERE shop_id = ? AND id = ?").bind(auth.shopId, id).run();
  const bootstrap = await loadShopBootstrap(c.env.DB, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
posRoutes.post("/transactions/:txnId/settle", async (c) => {
  const auth = c.get("auth");
  const txnId = c.req.param("txnId");
  const db = c.env.DB;
  const txn = await db.prepare("SELECT * FROM transactions WHERE shop_id = ? AND txn_id = ?").bind(auth.shopId, txnId).first();
  if (!txn) return c.json({ error: "Transaction not found" }, 404);
  if (txn.status === "Paid" || txn.status === "Refunded") {
    return c.json({ error: `Transaction already ${txn.status}` }, 400);
  }
  const remaining = Math.max(0, Number(txn.bill_value) - Number(txn.collected));
  const stmts = [
    db.prepare("UPDATE transactions SET collected = bill_value, status = 'Paid', type = 'Settled' WHERE shop_id = ? AND txn_id = ?").bind(auth.shopId, txnId)
  ];
  if (remaining > 0) {
    const normalizedCust = normalizeCustomerMatchName(txn.customer);
    const custRes = await db.prepare("SELECT id, name FROM customers WHERE shop_id = ?").bind(auth.shopId).all();
    for (const cust of custRes.results) {
      if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
      stmts.push(
        db.prepare("UPDATE customers SET pending = MAX(0, ROUND(pending - ?, 2)) WHERE shop_id = ? AND id = ?").bind(remaining, auth.shopId, cust.id)
      );
    }
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(auth.shopId, uid("log"), `${auth.name} (${auth.role})`, `settled ${txn.invoice_id} (${txnId})`, formatNowIST())
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});
posRoutes.post("/transactions/:txnId/refund", async (c) => {
  const auth = c.get("auth");
  const txnId = c.req.param("txnId");
  const db = c.env.DB;
  const txn = await db.prepare("SELECT * FROM transactions WHERE shop_id = ? AND txn_id = ?").bind(auth.shopId, txnId).first();
  if (!txn) return c.json({ error: "Transaction not found" }, 404);
  if (txn.status === "Refunded") {
    return c.json({ error: "Transaction already refunded" }, 400);
  }
  const items = JSON.parse(txn.items_json || "[]");
  const animalIds = JSON.parse(txn.animal_ids_json || "[]");
  const unpaidPortion = Math.max(0, Number(txn.bill_value) - Number(txn.collected));
  const nowShort = formatNowIST();
  const stmts = [
    db.prepare("UPDATE transactions SET status = 'Refunded', type = 'Refund' WHERE shop_id = ? AND txn_id = ?").bind(auth.shopId, txnId),
    db.prepare("UPDATE cutter_tokens SET cutter_status = 'CANCELLED' WHERE shop_id = ? AND txn_id = ? AND cutter_status != 'HANDED_OVER'").bind(auth.shopId, txnId)
  ];
  if (items.length > 0) {
    const [cutRows, catRows] = await Promise.all([
      db.prepare("SELECT id, product, sales, available, reorder FROM cut_inventory WHERE shop_id = ?").bind(auth.shopId).all(),
      db.prepare("SELECT id, name, stock_kg, unit FROM catalog_items WHERE shop_id = ?").bind(auth.shopId).all()
    ]);
    const reorderByName = /* @__PURE__ */ new Map();
    for (const row of cutRows.results) {
      const key = row.product.trim().toLowerCase();
      reorderByName.set(key, Number(row.reorder ?? 5));
      const restored = items.filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key).reduce((acc, i) => acc + Number(i.weight || 0), 0);
      if (!restored) continue;
      stmts.push(
        db.prepare(
          `UPDATE cut_inventory
             SET sales = MAX(0, ROUND(sales - ?, 2)),
                 available = ROUND(available + ?, 2)
             WHERE shop_id = ? AND id = ?`
        ).bind(restored, restored, auth.shopId, row.id)
      );
    }
    for (const cItem of catRows.results) {
      const key = cItem.name.trim().toLowerCase();
      const restored = items.filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key).reduce((acc, i) => acc + (cItem.unit === "tray" ? Number(i.units ?? i.weight ?? 0) : Number(i.weight || 0)), 0);
      if (!restored) continue;
      const nextKg = +(Number(cItem.stock_kg) + restored).toFixed(2);
      const reorderLimit = reorderByName.get(key) ?? (cItem.unit === "tray" ? 3 : 5);
      const unitLabel = cItem.unit === "tray" ? `${Math.round(nextKg)} trays` : `${nextKg.toFixed(2)} kg`;
      stmts.push(
        db.prepare(
          `UPDATE catalog_items
             SET stock_kg = ROUND(stock_kg + ?, 2),
                 unit_label = ?,
                 low = CASE WHEN ROUND(stock_kg + ?, 2) <= ? THEN 1 ELSE 0 END
             WHERE shop_id = ? AND id = ?`
        ).bind(restored, unitLabel, restored, reorderLimit, auth.shopId, cItem.id)
      );
    }
    for (const animalId of animalIds) {
      stmts.push(
        db.prepare("UPDATE livestock SET status = 'Available' WHERE shop_id = ? AND id = ? AND status = 'Sold'").bind(auth.shopId, animalId)
      );
    }
    items.forEach((item) => {
      stmts.push(
        db.prepare(
          `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
             VALUES (?, ?, ?, ?, ?, 'Stock Return (+)', 'Adjustments', ?, 'Restored', ?, ?, ?)`
        ).bind(
          auth.shopId,
          uid("led-ref"),
          nowShort,
          txn.invoice_id,
          item.name,
          item.unit === "tray" ? `+${Math.round(item.units ?? item.weight ?? 0)} trays` : `+${Number(item.weight || 0).toFixed(2)} kg`,
          `${auth.name} (${auth.role})`,
          `Refund reversal for ${txnId}`,
          txn.branch || "Main Counter"
        )
      );
    });
  }
  const normalizedCust = normalizeCustomerMatchName(txn.customer);
  const custRes = await db.prepare("SELECT id, name FROM customers WHERE shop_id = ?").bind(auth.shopId).all();
  for (const cust of custRes.results) {
    if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
    stmts.push(
      db.prepare(
        `UPDATE customers
           SET orders = MAX(0, orders - 1),
               total_purchases = MAX(0, ROUND(total_purchases - ?, 2)),
               pending = MAX(0, ROUND(pending - ?, 2))
           WHERE shop_id = ? AND id = ?`
      ).bind(Number(txn.bill_value || 0), unpaidPortion, auth.shopId, cust.id)
    );
  }
  stmts.push(
    db.prepare("INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)").bind(
      auth.shopId,
      uid("log"),
      `${auth.name} (${auth.role})`,
      `refunded ${txn.invoice_id} (${txnId}) & restored stock`,
      nowShort
    )
  );
  await db.batch(stmts);
  const bootstrap = await loadShopBootstrap(db, auth.shopId);
  return c.json({ ok: true, bootstrap });
});

// backend/src/index.ts
function createApp() {
  const app3 = new OpenAPIHono13();
  app3.use("/api/*", async (c, next) => {
    const allowed = (c.env.ALLOWED_ORIGINS || "*").trim();
    const middleware = cors({
      origin: allowed === "*" ? "*" : allowed.split(",").map((o) => o.trim()),
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Client-Platform"],
      exposeHeaders: ["Content-Length"],
      maxAge: 86400
    });
    return middleware(c, next);
  });
  app3.onError((err, c) => {
    console.error("[MeatFlow API Error]", err);
    return c.json(
      {
        error: err.message || "Internal Server Error",
        code: "INTERNAL_ERROR"
      },
      500
    );
  });
  app3.get("/api/v1/health", async (c) => {
    try {
      await c.env.DB.prepare("SELECT 1").first();
      return c.json({ status: "ok", service: "meatflow-solo-backend", db: "connected" });
    } catch (err) {
      return c.json(
        { status: "degraded", service: "meatflow-solo-backend", db: "error", message: String(err) },
        503
      );
    }
  });
  app3.doc("/api/v1/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "MeatFlow ERP + Smart POS Solo API",
      version: "1.0.0",
      description: "Single Cloudflare Workers + D1 backend powering Web, Desktop, Android, and Tablet MeatFlow clients."
    }
  });
  app3.route("/api/v1/auth", authRoutes);
  app3.route("/api/v1", onboardingRoutes);
  app3.route("/api/v1", bootstrapRoutes);
  app3.route("/api/v1", analyticsRoutes);
  app3.route("/api/v1", paymentRoutes);
  app3.route("/api/v1", cutterRoutes);
  app3.route("/api/v1", posRoutes);
  app3.route("/api/v1", inventoryRoutes);
  app3.route("/api/v1", ordersRoutes);
  app3.route("/api/v1", partiesRoutes);
  app3.route("/api/v1", adminRoutes);
  app3.route("/api/v1", crmRoutes);
  app3.notFound(async (c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json({ error: "API route not found", code: "NOT_FOUND" }, 404);
    }
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text("Not Found", 404);
  });
  return app3;
}
var app = createApp();

// api/_handler.ts
var app2 = createApp();
async function handler(req, res) {
  try {
    const mongoUri = (process.env.MONGODB_URI || "").trim();
    if (!mongoUri) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error: "MONGODB_URI environment variable is not configured in Vercel project settings.",
          code: "MISSING_MONGODB_URI"
        })
      );
      return;
    }
    const dbName = (process.env.MONGODB_DB_NAME || "meatflow").trim();
    const { d1 } = await getMongoD1Database(mongoUri, dbName);
    const env = {
      DB: d1,
      JWT_SECRET: process.env.JWT_SECRET || "change-me-in-vercel-env",
      ENVIRONMENT: process.env.ENVIRONMENT || "production",
      DEMO_OTP_CODE: process.env.DEMO_OTP_CODE || "4829",
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || "*",
      UPI_WEBHOOK_SECRET: process.env.UPI_WEBHOOK_SECRET
    };
    const proto = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
    const url = `${proto}://${host}${req.url || "/"}`;
    const chunks = [];
    if (req.method !== "GET" && req.method !== "HEAD") {
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }
    const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : void 0;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === void 0) continue;
      if (Array.isArray(v)) {
        v.forEach((item) => headers.append(k, item));
      } else {
        headers.set(k, v);
      }
    }
    const webReq = new Request(url, {
      method: req.method || "GET",
      headers,
      ...bodyBuf ? { body: bodyBuf } : {}
    });
    const webRes = await app2.fetch(webReq, env);
    res.statusCode = webRes.status;
    webRes.headers.forEach((val, key) => {
      res.setHeader(key, val);
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.end(outBuf);
  } catch (err) {
    console.error("[MeatFlow Vercel API Error]", err);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Internal Server Error",
        code: "VERCEL_HANDLER_ERROR"
      })
    );
  }
}
export {
  handler as default
};
