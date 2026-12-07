import type { IncomingMessage, ServerResponse } from 'node:http';
import { getMongoD1Database } from '../backend/src/db/mongoD1Adapter';
import { createApp } from '../backend/src/index';
import type { Env } from '../backend/src/types';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const mongoUri = (process.env.MONGODB_URI || '').trim();
    if (!mongoUri) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'MONGODB_URI environment variable is not configured in Vercel project settings.',
          code: 'MISSING_MONGODB_URI',
        })
      );
      return;
    }

    const dbName = (process.env.MONGODB_DB_NAME || 'meatflow').trim();
    const { d1 } = await getMongoD1Database(mongoUri, dbName);

    const env: Env = {
      DB: d1,
      JWT_SECRET: process.env.JWT_SECRET || 'change-me-in-vercel-env',
      ENVIRONMENT: process.env.ENVIRONMENT || 'production',
      DEMO_OTP_CODE: process.env.DEMO_OTP_CODE || '4829',
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || '*',
      UPI_WEBHOOK_SECRET: process.env.UPI_WEBHOOK_SECRET,
    };

    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost';
    const url = `${proto}://${host}${req.url || '/'}`;

    const chunks: Buffer[] = [];
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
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
      ...(bodyBuf ? { body: bodyBuf } : {}),
    });

    const webRes = await app.fetch(webReq, env);
    res.statusCode = webRes.status;
    webRes.headers.forEach((val, key) => {
      res.setHeader(key, val);
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.end(outBuf);
  } catch (err) {
    console.error('[MeatFlow Vercel API Error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Internal Server Error',
        code: 'VERCEL_HANDLER_ERROR',
      })
    );
  }
}
