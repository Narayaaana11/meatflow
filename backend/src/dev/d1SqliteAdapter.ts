import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function toSqliteParam(val: unknown): string | number | bigint | Uint8Array | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'bigint') return val;
  if (val instanceof Uint8Array) return val;
  return JSON.stringify(val);
}

class SqliteD1PreparedStatement {
  private readonly db: DatabaseSync;
  private readonly query: string;
  private params: Array<string | number | bigint | Uint8Array | null>;

  constructor(
    db: DatabaseSync,
    query: string,
    params: Array<string | number | bigint | Uint8Array | null> = []
  ) {
    this.db = db;
    this.query = query;
    this.params = params;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqliteD1PreparedStatement(
      this.db,
      this.query,
      values.map((v) => toSqliteParam(v))
    ) as unknown as D1PreparedStatement;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.query);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] ?? null) as T | null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.db.prepare(this.query);
    const results = stmt.all(...this.params) as T[];
    return {
      results,
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: results.length,
        rows_written: 0,
        last_row_id: 0,
        changed_db: false,
        changes: 0,
      },
    } as D1Result<T>;
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.db.prepare(this.query);
    const info = stmt.run(...this.params);
    return {
      results: [] as T[],
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: 0,
        rows_written: Number(info.changes || 0),
        last_row_id: Number(info.lastInsertRowid || 0),
        changed_db: Number(info.changes || 0) > 0,
        changes: Number(info.changes || 0),
      },
    } as D1Result<T>;
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const all = await this.all<Record<string, unknown>>();
    return all.results.map((r) => Object.values(r)) as T[];
  }
}

export function createSqliteD1Database(dbPath: string): {
  d1: D1Database;
  rawDb: DatabaseSync;
  applyMigrations: (migrationsDir: string) => void;
} {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const rawDb = new DatabaseSync(dbPath);
  rawDb.exec('PRAGMA foreign_keys = ON;');

  const d1 = {
    prepare(query: string) {
      return new SqliteD1PreparedStatement(rawDb, query) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      rawDb.exec('BEGIN IMMEDIATE;');
      try {
        const results: D1Result<T>[] = [];
        for (const stmt of statements) {
          const s = stmt as unknown as SqliteD1PreparedStatement;
          results.push(await s.run<T>());
        }
        rawDb.exec('COMMIT;');
        return results;
      } catch (err) {
        rawDb.exec('ROLLBACK;');
        throw err;
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      rawDb.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      throw new Error('dump() not implemented in local SQLite adapter');
    },
    withSession() {
      return d1 as unknown as D1DatabaseSession;
    },
  } as unknown as D1Database;

  function applyMigrations(migrationsDir: string) {
    rawDb.exec(
      'CREATE TABLE IF NOT EXISTS _meatflow_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime(\'now\')))'
    );
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const existing = rawDb
        .prepare('SELECT 1 FROM _meatflow_migrations WHERE name = ?')
        .get(file);
      if (existing) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      rawDb.exec(sql);
      rawDb.prepare('INSERT INTO _meatflow_migrations (name) VALUES (?)').run(file);
    }
  }

  return { d1, rawDb, applyMigrations };
}
