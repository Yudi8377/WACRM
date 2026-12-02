import { NextResponse } from "next/server";
import { ProvisionPayloadSchema } from "@/lib/industry-provision-schema";
import { federateApiRequest } from "@/lib/auth-federation";
import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";
import { isDatabaseConfigured } from "@/lib/db";
import { getCommercialSessionFromRequest } from "@/lib/data-security";
import {
  findIndustryProvisionForTenant,
  listAllIndustryProvisions,
  upsertIndustryProvision,
} from "@/lib/industry-provisioning-store";
import { isCommercialSessionAccountActive, verifyPublisherSyncSecret } from "@/lib/publisher-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";



export async function GET(request: Request) {
  const url = new URL(request.url);
  const isPublisher = verifyPublisherSyncSecret(request);

  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, `${url.pathname}${url.search}`, {
      method: "GET",
      forwardHeaders: ["cookie", "x-wacrm-session", "x-publisher-sync-secret"],
    });
    if (federated) return federated;
  }

  if (isPublisher && url.searchParams.get("all") === "1") {
    try {
      const provisions = await listAllIndustryProvisions(250);
      return NextResponse.json({ ok: true, provisions }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ ok: false, error: "Penyimpanan provisioning tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }

  const tenantId = url.searchParams.get("tenantId");
  const email = url.searchParams.get("email")?.trim().toLowerCase();
  const licenseKey = url.searchParams.get("licenseKey");
  let pack;
  if (isPublisher) {
    if (!tenantId && !email && !licenseKey) {
      return NextResponse.json({ ok: false, error: "Sertakan identitas tenant." }, { status: 400 });
    }
    try { pack = await findIndustryProvisionForTenant({ tenantId, email, licenseKey }); }
    catch { return NextResponse.json({ ok: false, error: "Penyimpanan provisioning tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
  } else {
    const session = getCommercialSessionFromRequest(request);
    if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk untuk memuat bidang usaha." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    if (email && email !== session.email) return NextResponse.json({ ok: false, error: "Akses ditolak." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    try {
      if (!(await isCommercialSessionAccountActive(session))) {
        return NextResponse.json({ ok: false, error: "Akun ini sudah tidak aktif. Silakan masuk kembali." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
    } catch {
      return NextResponse.json({ ok: false, error: "Penyimpanan provisioning tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    // A workspace id and license supplied by a caller are not proof of ownership.
    // Resolve strictly by the verified session's account, not any OR'ed identifier.
    try { pack = await findIndustryProvisionForTenant({ email: session.email }); }
    catch { return NextResponse.json({ ok: false, error: "Penyimpanan provisioning tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
  }

  return NextResponse.json(
    { ok: true, provisionedPack: pack },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = ProvisionPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Payload provisioning template bidang usaha tidak valid.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  try {
    const saved = await upsertIndustryProvision({
      ...parsed.data,
      provisionedAt: parsed.data.provisionedAt || new Date().toISOString(),
    } as ProvisionedIndustryPack);
    return NextResponse.json({ ok: true, provisionedPack: saved }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: "Provisioning gagal disimpan di database. Coba lagi setelah layanan pulih." }, { status: 503 });
  }
}
