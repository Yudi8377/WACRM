import { NextResponse } from "next/server";
import { federateApiRequest } from "@/lib/auth-federation";
import { getCommercialSessionFromRequest } from "@/lib/data-security";
import { isDatabaseConfigured } from "@/lib/db";
import { findRegisteredTenantByEmail } from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Confirms that a locally cached commercial session still maps to an existing,
// authoritative account. Deleted accounts must not keep working from browser storage.
export async function GET(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`commercial_session_check:${ip}`, 60, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: "Terlalu banyak permintaan." }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  }
  const headers = { "Cache-Control": "no-store, private" };

  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, "/api/auth/commercial-session", {
      method: "GET",
      forwardHeaders: ["cookie", "x-wacrm-session"],
    });
    if (federated) return federated;
    return NextResponse.json({ ok: false, error: "Layanan sesi tidak tersedia." }, { status: 503, headers });
  }

  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() || "";
  const session = getCommercialSessionFromRequest(request);
  const subject = email || session?.email || "";
  if (!subject.includes("@")) {
    return NextResponse.json({ ok: false, code: "SESSION_MISSING" }, { status: 401, headers });
  }

  let tenant;
  try {
    tenant = await findRegisteredTenantByEmail(subject);
  } catch {
    return NextResponse.json({ ok: false, error: "Layanan sesi sementara tidak tersedia." }, { status: 503, headers });
  }
  if (!tenant) {
    return NextResponse.json({ ok: false, code: "ACCOUNT_NOT_FOUND" }, { status: 404, headers });
  }
  if (session && (session.tenantId !== tenant.id || session.email !== tenant.email.toLowerCase())) {
    return NextResponse.json({ ok: false, code: "SESSION_MISMATCH" }, { status: 401, headers });
  }
  return NextResponse.json(
    { ok: true, tenantId: tenant.id, editionId: tenant.editionId, licenseStatus: tenant.licenseStatus },
    { headers },
  );
}
