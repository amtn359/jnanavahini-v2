export interface RateLimitOutcome {
  success: boolean;
}

export interface RateLimiterBinding {
  limit(options: { key: string }): Promise<RateLimitOutcome>;
}

export interface Env {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  AI: Ai;
  ASSETS: Fetcher;
  RATE_LIMITER?: RateLimiterBinding;
  ANALYTICS?: AnalyticsEngineDataset;

  ENVIRONMENT: 'development' | 'staging' | 'production';
  SITE_URL: string;
  ENABLE_PAID_FEATURES: 'true' | 'false';

  // Secrets (configured via `wrangler secret put`)
  SESSION_PEPPER: string;
  TURNSTILE_SECRET: string;
  TURNSTILE_SITE_KEY?: string;
  MAIL_API_KEY: string;
  ANALYTICS_SALT_SEED: string;
  AI_GATEWAY_ID: string;
  TOTP_ENC_KEY: string;
}
