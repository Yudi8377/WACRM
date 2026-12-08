import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAuthConfigured } from "@/lib/auth";
import { federateForgotPassword } from "@/lib/auth-federation";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import { findRegisteredTenantByEmail, updateRegisteredTenantPassword } from "@/lib/publisher-sync";
import { pushChangeLogToPublisherHq, recordTenantChangeLog } from "@/lib/tenant-change-log";
import {
  checkRateLimit,
  evaluatePasswordStrength,
  getClientIpFromRequest,
} from "@/lib/security";
import { getEffectiveCommercialConfig } from "@/lib/commercial-runtime-config";
import {
  buildPasswordResetOtpEmail,
  detectConfiguredEmailProvider,
  sendTransactionalEmail,
} from "@/lib/transactional-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ResetTokenRecord {
  email: string;
  tokenHash: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
}

const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_VERIFY_ATTEMPTS = 5;

const globalResetStore = globalThis as unknown as {
  __wacrmPasswordResetTokens?: Map<string, ResetTokenRecord>;
};

function getTokenStore(): Map<string, ResetTokenRecord> {
  if (!globalResetStore.__wacrmPasswordResetTokens) {
    globalResetStore.__wacrmPasswordResetTokens = new Map();
  }
  return globalResetStore.__wacrmPasswordResetTokens;
}

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function hashToken(email: string, code: string): string {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    "wacrm-reset-token-pepper-v1";
  return createHmac("sha256", secret)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex");
}

// Production codes must survive serverless instance changes and be consumed atomically.
// Only keyed hashes are stored; a leaked table alone cannot be used to enumerate
// email addresses or brute-force the six-digit codes offline.
function resetKey(email: string): string {
  const secret = process.env.AUTH_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Missing reset secret");
  return createHmac("sha256", secret).update(`reset-account:${email}`).digest("hex");
}

async function ensureResetTable() {
  await getDbPool().query(`CREATE TABLE IF NOT EXISTS wacrm_password_reset_tokens (
    account_key text PRIMARY KEY, token_hash text NOT NULL,
    expires_at timestamptz NOT NULL, attempts integer NOT NULL DEFAULT 0,
    requested_at timestamptz NOT NULL DEFAULT now()
  )`);
}

function secureCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    email: z.string().trim().email().max(160),
  }),
  z.object({
    action: z.literal("confirm"),
    email: z.string().trim().email().max(160),
    code: z.string().trim().regex(/^\d{6}$/, "Kode verifikasi harus 6 digit angka."),
    newPassword: z.string().min(8).max(128),
  }),
]);

async function handleForgotPassword(request: Request): Promise<Response> {
  const ip = getClientIpFromRequest(request);
  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message || "Data permintaan reset kata sandi tidak valid.",
      },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    const federatedRes = await federateForgotPassword(request, parsed.data);
    if (federatedRes) return federatedRes;
  }

  const data = parsed.data;
  const emailKey = data.email.trim().toLowerCase();
  const store = getTokenStore();

  // Prune expired records
  const now = Date.now();
  for (const [k, rec] of store.entries()) {
    if (rec.expiresAt <= now || rec.used) {
      store.delete(k);
    }
  }

  if (data.action === "request") {
    const rate = checkRateLimit(`forgot_req:${ip}:${emailKey}`, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Terlalu banyak permintaan reset. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    const runtimeCfg = await getEffectiveCommercialConfig();
    const provider = detectConfiguredEmailProvider(runtimeCfg);
    const isProd = isProductionRuntime();

    // CRITICAL SECURITY LOCK: Never expose OTP in production responses when no email provider is configured.
    if (isProd && provider === "none") {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_PROVIDER_NOT_CONFIGURED",
          error:
            "Demi keamanan akun, reset kata sandi mandiri membutuhkan layanan email OTP (Resend/Brevo gratis). Silakan hubungi Admin Support untuk verifikasi reset manual.",
        },
        { status: 503 },
      );
    }

    const otpCode = String(randomInt(100000, 1000000));

    if (isProd) {
      if (!isDatabaseConfigured() || !(process.env.AUTH_SECRET || process.env.BETTER_AUTH_SECRET)) {
        return NextResponse.json({ ok: false, code: "RESET_STORAGE_UNAVAILABLE", error: "Layanan pemulihan sementara tidak tersedia. Silakan hubungi dukungan resmi WACRM." }, { status: 503 });
      }
      try {
        await ensureResetTable();
        const saved = await getDbPool().query(`INSERT INTO wacrm_password_reset_tokens (account_key, token_hash, expires_at)
          VALUES ($1, $2, now() + interval '15 minutes')
          ON CONFLICT (account_key) DO UPDATE SET token_hash = EXCLUDED.token_hash,
            expires_at = EXCLUDED.expires_at, attempts = 0, requested_at = now()
          WHERE wacrm_password_reset_tokens.requested_at < now() - interval '1 minute'
          RETURNING account_key`, [resetKey(emailKey), hashToken(emailKey, otpCode)]);
        if (!saved.rowCount) return NextResponse.json({ ok: false, error: "Tunggu satu menit sebelum meminta kode baru." }, { status: 429, headers: { "Retry-After": "60" } });
      } catch {
        return NextResponse.json({ ok: false, code: "RESET_STORAGE_UNAVAILABLE", error: "Layanan pemulihan sementara tidak tersedia. Silakan hubungi dukungan resmi WACRM." }, { status: 503 });
      }
    }

    if (provider !== "none") {
      const emailPayload = buildPasswordResetOtpEmail({
        email: emailKey,
        otpCode,
        expiresInMinutes: 15,
      });
      const sent = await sendTransactionalEmail({
        to: emailKey,
        ...emailPayload,
        configOverride: runtimeCfg,
      });
      if (!sent.ok) {
        return NextResponse.json(
          {
            ok: false,
            code: "EMAIL_DELIVERY_FAILED",
            error:
              "Gagal mengirim email OTP saat ini. Silakan coba lagi beberapa saat atau hubungi Admin Support.",
          },
          { status: 502 },
        );
      }

      if (!isProd) store.set(emailKey, {
        email: emailKey,
        tokenHash: hashToken(emailKey, otpCode),
        expiresAt: now + TOKEN_TTL_MS,
        attempts: 0,
        used: false,
      });

      return NextResponse.json({
        ok: true,
        deliveryMethod: "email",
        provider: sent.provider,
        message:
          "Kode verifikasi 6 digit telah dikirim ke email terdaftar Anda (berlaku 15 menit). Periksa folder Inbox atau Spam.",
        expiresInMinutes: 15,
      });
    }

    // Local development / automated test environment ONLY (NODE_ENV !== "production")
    store.set(emailKey, {
      email: emailKey,
      tokenHash: hashToken(emailKey, otpCode),
      expiresAt: now + TOKEN_TTL_MS,
      attempts: 0,
      used: false,
    });

    return NextResponse.json({
      ok: true,
      deliveryMethod: "dev_preview",
      message:
        "Mode pengembangan lokal: kode verifikasi 6 digit berhasil dibuat (berlaku 15 menit).",
      expiresInMinutes: 15,
      verificationCodePreview: otpCode,
    });
  }

  // action === "confirm"
  const rate = checkRateLimit(`forgot_confirm:${ip}:${emailKey}`, 8, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan verifikasi. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const strength = evaluatePasswordStrength(data.newPassword);
  if (strength.score < 2) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Kata sandi baru terlalu lemah. Gunakan minimal 8–12 karakter kombinasi huruf besar, huruf kecil, dan angka.",
      },
      { status: 400 },
    );
  }

  // The code is claimed (marked used) only after the password is actually updated. If the update
  // fails, the claim is released so the user is not forced to request a new code for nothing.
  let claim: { tokenHash: string; previousExpiry: Date } | null = null;
  const releaseClaim = async () => {
    if (!claim) return;
    await getDbPool()
      .query(`UPDATE wacrm_password_reset_tokens SET expires_at = $3 WHERE account_key = $1 AND token_hash = $2`, [
        resetKey(emailKey),
        claim.tokenHash,
        claim.previousExpiry,
      ])
      .catch(() => undefined);
    claim = null;
  };
  const invalidCode = () =>
    NextResponse.json({ ok: false, error: "Kode tidak valid, kedaluwarsa, atau batas percobaan tercapai. Silakan minta kode baru." }, { status: 400 });

  if (isProductionRuntime()) {
    if (!isDatabaseConfigured() || !(process.env.AUTH_SECRET || process.env.BETTER_AUTH_SECRET)) {
      return NextResponse.json({ ok: false, code: "RESET_STORAGE_UNAVAILABLE", error: "Layanan pemulihan sementara tidak tersedia. Silakan hubungi dukungan resmi WACRM." }, { status: 503 });
    }
    try {
      await ensureResetTable();
      // Atomic attempt counter shared across instances; the attempt limit is enforced here.
      const attempt = await getDbPool().query<{ token_hash: string; expires_at: Date }>(
        `UPDATE wacrm_password_reset_tokens SET attempts = attempts + 1
          WHERE account_key = $1 AND expires_at > now() AND attempts < $2
          RETURNING token_hash, expires_at`,
        [resetKey(emailKey), MAX_VERIFY_ATTEMPTS],
      );
      const row = attempt.rows[0];
      if (!row || !secureCompareHex(row.token_hash, hashToken(emailKey, data.code))) return invalidCode();
      // One-time use: only one request can claim the matching row.
      const claimed = await getDbPool().query(
        `UPDATE wacrm_password_reset_tokens SET expires_at = now()
          WHERE account_key = $1 AND token_hash = $2 AND expires_at > now()
          RETURNING account_key`,
        [resetKey(emailKey), row.token_hash],
      );
      if (!claimed.rowCount) return invalidCode();
      claim = { tokenHash: row.token_hash, previousExpiry: new Date(row.expires_at) };
    } catch {
      return NextResponse.json({ ok: false, code: "RESET_STORAGE_UNAVAILABLE", error: "Layanan pemulihan sementara tidak tersedia. Silakan hubungi dukungan resmi WACRM." }, { status: 503 });
    }
  } else {
    const record = store.get(emailKey);
    if (!record || record.used || record.expiresAt <= now) {
      return NextResponse.json({ ok: false, error: "Kode verifikasi sudah kedaluwarsa atau tidak ditemukan. Silakan minta kode baru." }, { status: 400 });
    }
    record.attempts += 1;
    if (record.attempts > MAX_VERIFY_ATTEMPTS) {
      store.delete(emailKey);
      return NextResponse.json({ ok: false, error: "Batas percobaan kode terlampaui. Silakan minta kode baru." }, { status: 429 });
    }
    if (!secureCompareHex(hashToken(emailKey, data.code), record.tokenHash)) {
      return NextResponse.json({ ok: false, error: "Kode verifikasi tidak cocok." }, { status: 400 });
    }
    store.delete(emailKey);
  }

  // If Better Auth / Neon PostgreSQL is configured, sync password update for existing user if present
  let syncedWithCloudDb = false;
  if (isAuthConfigured()) {
    try {
      const pool = getDbPool();
      const userRes = await pool.query(`SELECT id FROM "user" WHERE lower(email) = $1 LIMIT 1`, [
        emailKey,
      ]);
      if (userRes.rows[0]?.id) {
        const { hashPassword } = await import("better-auth/crypto");
        const hashed = await hashPassword(data.newPassword);
        const updateResult = await pool.query(
          `UPDATE "account"
              SET password = $2, "updatedAt" = now()
            WHERE "userId" = $1 AND "providerId" = 'credential'`,
          [String(userRes.rows[0].id), hashed],
        );
        syncedWithCloudDb = (updateResult.rowCount ?? 0) > 0;
      }
    } catch {
      // Non-fatal: client-side commercial accounts still complete reset cleanly
    }
  }

  // Sync new password into Neon commercial tenant registry too
  const commercialUpdated = await updateRegisteredTenantPassword(emailKey, data.newPassword).catch(() => false);
  const matchedTenant = await findRegisteredTenantByEmail(emailKey).catch(() => null);
  if (isProductionRuntime() && !commercialUpdated && !syncedWithCloudDb) {
    await releaseClaim();
    if (!matchedTenant) {
      // The email received a code but has no WACRM account (for example an admin email that was
      // never registered as a tenant). Say so plainly instead of a generic failure.
      return NextResponse.json(
        {
          ok: false,
          code: "RESET_ACCOUNT_NOT_FOUND",
          error: "Email ini belum terdaftar sebagai akun WACRM. Gunakan email yang didaftarkan saat membuat akun, atau hubungi dukungan resmi WACRM.",
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: false, error: "Kata sandi belum dapat diperbarui. Silakan coba lagi beberapa saat atau hubungi dukungan resmi WACRM." }, { status: 503 });
  }

  // Record security audit event for Publisher HQ
  const resetLog = await recordTenantChangeLog({
    tenantId: matchedTenant?.id ?? "",
    tenantEmail: emailKey,
    businessName: matchedTenant?.businessName ?? emailKey,
    changeType: "password_reset",
    source: "client_auth",
    summary: "Pelanggan melakukan reset kata sandi akun melalui verifikasi OTP 6-digit.",
    changedFields: [
      {
        field: "passwordHash",
        label: "Kata Sandi Akun",
        before: "•••••••• (Lama)",
        after: "•••••••• (Diperbarui via OTP)",
      },
    ],
  }).catch(() => null);
  if (resetLog) {
    void pushChangeLogToPublisherHq(resetLog).catch(() => false);
  }

  return NextResponse.json({
    ok: true,
    syncedWithCloudDb,
    message: "Kata sandi Anda berhasil diperbarui! Silakan masuk menggunakan kata sandi baru.",
  });
}

/**
 * Every failure must reach the browser as JSON with a readable message. An unhandled exception
 * would otherwise return an HTML error page, which the sign-in form cannot read.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    return await handleForgotPassword(request);
  } catch (error) {
    console.error("[forgot-password] unhandled error:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      {
        ok: false,
        code: "RESET_INTERNAL_ERROR",
        error: "Layanan reset kata sandi sedang bermasalah. Coba lagi beberapa saat lagi.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
