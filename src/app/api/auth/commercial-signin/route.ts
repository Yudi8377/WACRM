import { NextResponse } from "next/server";
import { z } from "zod";
import { federateCommercialSignIn } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import { authenticateRegisteredTenant } from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signInSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(160),
  password: z.string().min(6, "Masukkan kata sandi Anda.").max(128),
});

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`commercial_signin:${ip}`, 20, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Email atau kata sandi tidak valid." },
      { status: 400 },
    );
  }

  // 1. When local Neon PostgreSQL is configured, verify locally first.
  const localAuth = await authenticateRegisteredTenant(parsed.data.email, parsed.data.password);
  if (localAuth.ok && localAuth.tenant) {
    return NextResponse.json({
      ok: true,
      tenant: localAuth.tenant,
    });
  }

  // 2. When running on Cloudflare Workers without direct DATABASE_URL (or when an account
  //    was registered on the Neon Cloud backend / Better Auth), federate cleanly over HTTPS.
  if (!isDatabaseConfigured() || localAuth.error?.includes("belum terdaftar")) {
    const federated = await federateCommercialSignIn(
      request,
      parsed.data.email,
      parsed.data.password,
    );
    if (federated.ok && federated.tenant) {
      return NextResponse.json({
        ok: true,
        tenant: federated.tenant,
        federated: true,
      });
    }
    if (federated.attempted && federated.error) {
      return NextResponse.json(
        { ok: false, error: federated.error },
        { status: federated.status },
      );
    }
  }

  return NextResponse.json(
    { ok: false, error: localAuth.error || "Email atau kata sandi tidak cocok." },
    { status: 401 },
  );
}
