# Cloudflare-only cutover runbook

Status: PREPARATION ONLY. Production (Vercel) is unchanged until every gate below is checked.

Target: both apps run on Cloudflare Workers.
- WACRM: Worker `wacrm-commercial` (root `wrangler.jsonc`), deployed by job `deploy-wacrm`.
- Publisher HQ: Worker `wacrm-publisher-hq` (`apps/publisher-admin/wrangler.jsonc`), deployed by job `deploy-publisher-hq`.
- Interim public address: `*.workers.dev` (no custom domain yet). Android APK must be rebuilt with the new address.

## Gate 1 — secrets verified (required before any cutover)

Worker `wacrm-commercial` must report `databaseConfigured: true`, `authSecretConfigured: true`,
`encryptionKeyConfigured: true`, and `readyForLiveAuth: true` at `/api/system/status`.
Secrets come from GitHub Actions secrets via the sync step in `deploy-cloudflare.yml`:
`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET`,
`PUBLISHER_SYNC_SECRET`, `PUBLISHER_LICENSE_API_URL`, `RESEND_API_KEY`.

Worker `wacrm-publisher-hq` needs: `CRON_SECRET`, `PUBLISHER_SYNC_SECRET`, `PUBLISHER_ADMIN_EMAILS`,
`PUBLISHER_ADMIN_SESSION_SECRET`.

Do not remove the Vercel federation (Gate 3) while Gate 1 is unverified: without a database,
the Worker forwards auth requests to Vercel and would fail with no fallback.

## Gate 2 — email delivery proven

A reset code is actually received in the inbox (or spam) of a test account, sent by the Worker.

## Gate 3 — cutover steps (in order)

1. Set the Vercel-facing variables in `wrangler.jsonc` to the new workers.dev addresses:
   - `PUBLISHER_LICENSE_API_URL` → HQ workers.dev address.
   - Remove `NEON_AUTH_BACKEND_URL` so the Worker stops forwarding auth to Vercel
     (`src/lib/auth-federation.ts` returns `null` when it is unset).
2. In `apps/publisher-admin/wrangler.jsonc`, set `WACRM_CLIENT_API_URL` to the WACRM workers.dev address.
3. Set `CF_CRON_ENABLED` to `"true"` in `apps/publisher-admin/wrangler.jsonc` and delete
   `apps/publisher-admin/vercel.json`. Do this in the same commit so the patrol never runs twice.
4. Rebuild the Android APK with the new address and publish it. Old APKs keep pointing at Vercel
   until users update, so keep the Vercel project alive until the old APK is retired.
5. Smoke test on the new addresses: sign-in, password reset (code received), HQ sign-in, HQ tenant list,
   one autonomous patrol run (`POST /api/cron/autonomous-ai` with `CRON_SECRET`).
6. Only after all checks pass: pause the Vercel projects `wacrm` and `wacrm-publisher-hq`.

## Gate 4 — hardcoded Vercel addresses to replace

These are in source and must be moved to one configurable constant before cutover.
Some are logic, not text, and must be handled carefully.

Logic (compared against the default domain, so changing the value changes behaviour):
- `apps/publisher-admin/src/lib/publisher-crud.ts` (lines ~88, ~546)
- `apps/publisher-admin/src/lib/tenant-change-engine.ts` (line ~173)

Defaults used when an env var is missing:
- `src/app/api/auth/register-tenant/route.ts` (PUBLISHER_LICENSE_API_URL fallback)
- `apps/publisher-admin/src/app/api/{tenants,intelligence,leads,village,tenant-changes,industry-provisioning,admin-session}/route.ts`
- `apps/publisher-admin/src/lib/{publisher-whatsapp-server,publisher-autonomous-engine,industry-request-activation,publisher-store,reseller-program}.ts`

Display text and links:
- `src/components/seo-growth-view.tsx`, `src/components/qr-scanner-studio.tsx`, `src/components/crm/channels-view.tsx`
- `src/lib/official-activation-report.ts`
- `apps/publisher-admin/src/components/{overview-view,license-manager-view,publisher-ems-app,village-economy-view,publisher-client-auto-reply-panel}.tsx`
- `apps/publisher-admin/src/app/api/leads/route.ts` (publisherPortalUrl)

## Rollback

Vercel projects stay available until Gate 3 step 6. To roll back, restore the Vercel addresses
in `wrangler.jsonc` and redeploy the Worker from the previous commit.
