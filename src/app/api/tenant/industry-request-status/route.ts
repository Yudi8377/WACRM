import { NextResponse } from "next/server";
import { federateApiRequest } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import { isCommercialSessionAccountActive } from "@/lib/publisher-sync";
import { getCommercialSessionFromRequest } from "@/lib/data-security";
import { getIndustryRequestStatus } from "@/lib/tenant-change-log";
import { findIndustryProvisionForTenant } from "@/lib/industry-provisioning-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Without a local database (Cloudflare worker), the source of truth lives on the
  // federated backend, so the request must be forwarded with the session cookie.
  if (!isDatabaseConfigured()) {
    const url = new URL(request.url);
    const federated = await federateApiRequest(request, `${url.pathname}${url.search}`, {
      method: "GET",
      forwardHeaders: ["cookie", "x-wacrm-session"],
    });
    if (federated) return federated;
  }

  const session = getCommercialSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Masuk untuk melihat status pengajuan." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase();
  if (!email || email !== session.email) {
    return NextResponse.json({ ok: false, error: "Akses ditolak." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  try {
    if (!(await isCommercialSessionAccountActive(session))) {
      return NextResponse.json({ ok: false, error: "Akun tidak aktif." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    const status = await getIndustryRequestStatus(email);
    const pack = await findIndustryProvisionForTenant({ email: session.email });
    const serverPack = pack
      ? {
          subSectorCode: pack.subSectorCode ?? null,
          subSectorName: pack.subSectorName ?? null,
          templateName: pack.templateName ?? null,
          provisionedAt: pack.provisionedAt ?? null,
        }
      : null;
    return NextResponse.json({ ok: true, ...status, serverPack }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Status pengajuan belum dapat dimuat." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
