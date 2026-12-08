# Jnanavahini Koppa — Platform v2 Operations & Zero-Downtime Cutover Runbook

## 1. Legacy Protection Guarantee
- Live v1 Worker (`yellow-night-aaf6`) and D1 (`jnanavahini-db`) are **never modified**.
- Keep `yellow-night-aaf6` and `jnanavahini-db` intact for **30 days** after cutover as an instant 1-click fallback.

## 2. Production Secrets Setup (One-Time Before Cutover)
Run each command for `--env production`:
```cmd
npx wrangler secret put SESSION_PEPPER --env production
npx wrangler secret put TURNSTILE_SECRET --env production
npx wrangler secret put MAIL_API_KEY --env production
npx wrangler secret put ANALYTICS_SALT_SEED --env production
npx wrangler secret put AI_GATEWAY_ID --env production
npx wrangler secret put TOTP_ENC_KEY --env production
```

## 3. Zero-Downtime Cutover Checklist (v1 -> v2)
1. **Freeze edits on v1** (`jnanavahinikoppa.in`) for 15 minutes.
2. **Export v1 backup JSON:** Sign in as `owner` on v1 and download `/api/admin/backup` -> save as `v1-backup.json`.
3. **Apply v2 migrations to production D1 (`jnanavahini-db-v2`):**
   ```cmd
   npx wrangler d1 migrations apply jnanavahini-db-v2 --remote --env production
   ```
4. **Convert & import v1 data:**
   ```cmd
   npx tsx scripts/migrate-v1.ts v1-backup.json v1-migrated.sql
   npx wrangler d1 execute jnanavahini-db-v2 --remote --env production --file=v1-migrated.sql
   ```
5. **Deploy production via Git tag (human approval in GitHub Actions):**
   - Uncomment the `jnanavahinikoppa.in` custom domain route in `wrangler.jsonc` (`env.production`), commit, and push tag:
   ```cmd
   git tag v2.0.0
   git push origin v2.0.0
   ```
6. **Switch Custom Domain in Cloudflare Dashboard:** Move `jnanavahinikoppa.in` from `yellow-night-aaf6` to `jnanavahini-v2`.
7. **Post-Cutover Smoke Test:**
   - Verify `https://jnanavahinikoppa.in/api/health` (`d1: true`, `r2: true`, `ai: true`).
   - Verify 301 redirects: `/puc`, `/navachetana`, `/admissions`, `/donate`, `/events`, `/about`, `/contact`.
   - Test JnanaMitra AI + Voice Input (`microphone=(self)`), Admissions form + WhatsApp CTA, and Alumni 10-field form.
8. **SEO Refresh:** Submit `https://jnanavahinikoppa.in/sitemap.xml` in Google Search Console.

## 4. Emergency Rollback & Point-in-Time Recovery
- **Instant Worker Rollback:** Re-attach `jnanavahinikoppa.in` Custom Domain to `yellow-night-aaf6` in Cloudflare Dashboard (or `npx wrangler rollback --env production`).
- **D1 Time Travel Restore:**
  ```cmd
  npx wrangler d1 time-travel restore jnanavahini-db-v2 --timestamp=YYYY-MM-DDTHH:MM:SSZ
  ```
- **Nightly R2 Backups:** Stored under `backups/d1/YYYY-MM-DD/*.jsonl` in `jnanavahini-media` and viewable at `/admin/backups`.
