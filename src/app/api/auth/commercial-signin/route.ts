import { NextResponse } from "next/server";
import { z } from "zod";
import { federateCommercialSignIn } from "@/lib/auth-federation";
import {
  appendSecurityAuditEvent,
  buildCommercialSessionCookieHeader,
  checkAccountBruteForceLockout,
  clearAccountAuthFailures,
  parseJsonWithLimit,
  recordAccountAuthFailure,
  signCommercialSessionToken,
} from "@/lib/data-security";
import { isDatabaseConfigured } from "@/lib/db";
import { authenticateRegisteredTenant } from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signInSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(160),
  password: z.string().min(6, "Masukkan kata sandi Anda.").max(128),
});

function buildSignedInResponse(
  tenant: { id: string; email: string; editionId: string; [key: string]: unknown },
  extra: Record<string, unknown> = {},
  federatedToken?: string,
) {
  const res = NextResponse.json(
    { ok: true, tenant, ...extra },
    { headers: { "Cache-Control": "no-store, private" } },
  );
  try {
    const sessionToken = federatedToken || signCommercialSessionToken({
      email: tenant.email,
      tenantId: tenant.id,
      editionId: tenant.editionId,
    });
    res.headers.append("Set-Cookie", buildCommercialSessionCookieHeader(sessionToken));
  } catch {
    if (process.env.NODE_ENV === "production") return NextResponse.json({ ok: false, error: "Sesi masuk tidak tersedia. Coba lagi nanti." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return res;
}

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`commercial_signin:${ip}`, 20, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const jsonRes = await parseJsonWithLimit(request, 16 * 1024);
  if (!jsonRes.ok) {
    return NextResponse.json({ ok: false, error: jsonRes.error }, { status: jsonRes.status });
  }

  const parsed = signInSchema.safeParse(jsonRes.data);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Email atau kata sandi tidak valid." },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  // Distributed per-account brute-force lockout (blocks credential stuffing across rotating IPs)
  const lockout = checkAccountBruteForceLockout(normalizedEmail);
  if (lockout.locked) {
    appendSecurityAuditEvent({
      eventType: "auth_account_locked",
      actor: normalizedEmail,
      ip,
      outcome: "deny",
      details: { recentFailures: lockout.recentFailures, retryAfterSeconds: lockout.retryAfterSeconds },
    });
    return NextResponse.json(
      {
        ok: false,
        code: "ACCOUNT_TEMPORARILY_LOCKED",
        error: `Akun dikunci sementara demi keamanan setelah beberapa percobaan gagal. Coba lagi dalam ${lockout.retryAfterSeconds} detik atau klik 'Lupa Sandi'.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(lockout.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // 1. When local Neon PostgreSQL is configured, verify locally first.
  const localAuth = await authenticateRegisteredTenant(normalizedEmail, parsed.data.password);
  if (localAuth.ok && localAuth.tenant) {
    clearAccountAuthFailures(normalizedEmail);
    appendSecurityAuditEvent({
      eventType: "auth_signin_success",
      actor: normalizedEmail,
      tenantId: localAuth.tenant.id,
      ip,
      outcome: "allow",
      details: { federated: false },
    });
    return buildSignedInResponse(
      localAuth.tenant as unknown as { id: string; email: string; editionId: string; [key: string]: unknown },
    );
  }

  // 2. When running on Cloudflare Workers without direct DATABASE_URL (or when an account
  //    was registered on the Neon Cloud backend / Better Auth), federate cleanly over HTTPS.
  if (!isDatabaseConfigured() || localAuth.error?.includes("belum terdaftar")) {
    const federated = await federateCommercialSignIn(
      request,
      normalizedEmail,
      parsed.data.password,
    );
    if (federated.ok && federated.tenant) {
      clearAccountAuthFailures(normalizedEmail);
      appendSecurityAuditEvent({
        eventType: "auth_signin_success",
        actor: normalizedEmail,
        tenantId: federated.tenant.id,
        ip,
        outcome: "allow",
        details: { federated: true },
      });
      return buildSignedInResponse(
        federated.tenant as unknown as { id: string; email: string; editionId: string; [key: string]: unknown },
        { federated: true },
        federated.sessionToken,
      );
    }
    if (federated.attempted && federated.error) {
      const failState = recordAccountAuthFailure(normalizedEmail);
      appendSecurityAuditEvent({
        eventType: failState.locked ? "auth_account_locked" : "auth_signin_failed",
        actor: normalizedEmail,
        ip,
        outcome: "deny",
        details: { federated: true, recentFailures: failState.recentFailures },
      });
      return NextResponse.json(
        { ok: false, error: federated.error },
        { status: federated.status, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const failState = recordAccountAuthFailure(normalizedEmail);
  appendSecurityAuditEvent({
    eventType: failState.locked ? "auth_account_locked" : "auth_signin_failed",
    actor: normalizedEmail,
    ip,
    outcome: "deny",
    details: { federated: false, recentFailures: failState.recentFailures },
  });

  return NextResponse.json(
    { ok: false, error: localAuth.error || "Email atau kata sandi tidak cocok." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
