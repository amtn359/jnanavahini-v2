export interface RateLimitOutcome {
  success: boolean;
}

export interface RateLimiterBinding {
  limit(options: { key: string }): Promise<RateLimitOutcome>;
}

export interface SendEmailBinding {
  send(message: unknown): Promise<void>;
}

export interface Env {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  AI: Ai;
  ASSETS: Fetcher;
  RATE_LIMITER?: RateLimiterBinding;
  ANALYTICS?: AnalyticsEngineDataset;
  NOTIFY_EMAIL?: SendEmailBinding;

  ENVIRONMENT: 'development' | 'staging' | 'production';
  SITE_URL: string;
  ENABLE_PAID_FEATURES: 'true' | 'false';

  // Native Cloudflare Email Routing / send_email notification & OTP controls
  EMAIL_NOTIFICATIONS_ENABLED?: 'true' | 'false';
  EMAIL_OTP_ENABLED?: 'true' | 'false';
  EMAIL_FROM?: string;
  EMAIL_TEST_OVERRIDE?: string;

  // Secrets (configured via `wrangler secret put`)
  SESSION_PEPPER: string;
  TURNSTILE_SECRET: string;
  TURNSTILE_SITE_KEY?: string;
  MAIL_API_KEY: string;
  ANALYTICS_SALT_SEED: string;
  AI_GATEWAY_ID: string;
  TOTP_ENC_KEY: string;
}

declare module 'cloudflare:email' {
  export class EmailMessage {
    readonly from: string;
    readonly to: string;
    constructor(from: string, to: string, raw: ReadableStream | string);
  }
}
