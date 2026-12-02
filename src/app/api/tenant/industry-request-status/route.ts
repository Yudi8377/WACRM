import { NextResponse } from "next/server";
import { isCommercialSessionAccountActive } from "@/lib/publisher-sync";
import { getCommercialSessionFromRequest } from "@/lib/data-security";
import { getIndustryRequestStatus } from "@/lib/tenant-change-log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = getCommercialSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Masuk untuk melihat status pengajuan." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase();
  if (!email || email !== session.email) {
    return NextResponse.json({ ok: false, error: "Akses ditolak." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (!(await isCommercialSessionAccountActive(session))) {
    return NextResponse.json({ ok: false, error: "Akun tidak aktif." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const status = await getIndustryRequestStatus(email);
    return NextResponse.json({ ok: true, ...status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Status pengajuan belum dapat dimuat." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
