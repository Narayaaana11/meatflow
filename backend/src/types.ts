export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  JWT_SECRET?: string;
  ENVIRONMENT?: string;
  DEMO_OTP_CODE?: string;
  ALLOWED_ORIGINS?: string;
  UPI_WEBHOOK_SECRET?: string;
  MARKET_RATE_FEED_URL?: string;
}

export interface AuthContext {
  userId: string;
  shopId: string;
  name: string;
  role: string;
  mobile: string;
  platform: string;
}

export type AppBindings = {
  Bindings: Env;
  Variables: {
    auth: AuthContext;
  };
};
