import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMongoD1Database } from '../db/mongoD1Adapter';
import app from '../index';
import type { Env } from '../types';
import { createSqliteD1Database } from './d1SqliteAdapter';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = fs.existsSync(path.resolve(__dirname, '../migrations'))
  ? path.resolve(__dirname, '..')
  : path.resolve(__dirname, '../..');
const frontendDist = path.resolve(backendRoot, '../frontend/dist');
const migrationsDir = path.resolve(backendRoot, 'migrations');
const dbFile = path.resolve(backendRoot, '.wrangler/local-node.sqlite');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function readDevVars(): Record<string, string> {
  const varsPath = path.join(backendRoot, '.dev.vars');
  if (!fs.existsSync(varsPath)) return {};
  const result: Record<string, string> = {};
  for (const line of fs.readFileSync(varsPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      result[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return result;
}

const devVars = readDevVars();
const port = Number(process.env.PORT || 8787);
const mongoUri = (process.env.MONGODB_URI || devVars.MONGODB_URI || '').trim();
const mongoDbName = (process.env.MONGODB_DB_NAME || devVars.MONGODB_DB_NAME || 'meatflow').trim();

let d1: D1Database;
let dbBackendLabel = 'SQLite (local-node.sqlite)';
if (mongoUri) {
  const mongo = await getMongoD1Database(mongoUri, mongoDbName);
  d1 = mongo.d1;
  dbBackendLabel = `MongoDB (${mongoDbName})`;
} else {
  const sqlite = createSqliteD1Database(dbFile);
  sqlite.applyMigrations(migrationsDir);
  d1 = sqlite.d1;
}

const assetsFetcher: Fetcher = {
  async fetch(input: RequestInfo | URL): Promise<Response> {
    const reqUrl = typeof input === 'string' ? new URL(input) : input instanceof URL ? input : new URL(input.url);
    const relPath = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
    let targetPath = path.resolve(frontendDist, relPath);

    if (!targetPath.startsWith(frontendDist) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      targetPath = path.join(frontendDist, 'index.html');
    }

    if (!fs.existsSync(targetPath)) {
      return new Response('Frontend dist not built yet. Run npm run build first.', { status: 404 });
    }

    const ext = path.extname(targetPath).toLowerCase();
    const content = fs.readFileSync(targetPath);
    const isHashedAsset = reqUrl.pathname.startsWith('/assets/');
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : ext === '.html'
          ? 'no-cache'
          : 'public, max-age=3600',
      },
    });
  },
} as unknown as Fetcher;

const env: Env = {
  DB: d1,
  ASSETS: assetsFetcher,
  JWT_SECRET: process.env.JWT_SECRET || devVars.JWT_SECRET || 'meatflow-local-dev-jwt-secret-change-in-production-2026',
  ENVIRONMENT: process.env.ENVIRONMENT || devVars.ENVIRONMENT || 'development',
  DEMO_OTP_CODE: process.env.DEMO_OTP_CODE || devVars.DEMO_OTP_CODE || '4829',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || devVars.ALLOWED_ORIGINS || '*',
  UPI_WEBHOOK_SECRET: process.env.UPI_WEBHOOK_SECRET || devVars.UPI_WEBHOOK_SECRET,
};

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || `127.0.0.1:${port}`;
    const url = `http://${host}${req.url || '/'}`;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        v.forEach((item) => headers.append(k, item));
      } else {
        headers.set(k, v);
      }
    }

    const webReq = new Request(url, {
      method: req.method || 'GET',
      headers,
      ...(bodyBuf && req.method !== 'GET' && req.method !== 'HEAD' ? { body: bodyBuf } : {}),
    });

    const webRes = await app.fetch(webReq, env);
    res.statusCode = webRes.status;
    webRes.headers.forEach((val, key) => {
      res.setHeader(key, val);
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.end(outBuf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: String(err) }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[MeatFlow Local Server] Listening on http://127.0.0.1:${port} | DB: ${dbBackendLabel}`);
});
