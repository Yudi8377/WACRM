import { NextResponse } from "next/server";
import { z } from "zod";
import { hasAdminSession, sameOrigin } from "@/lib/admin-session";
import { getRequestedIndustryCode, type CustomerChangeLogRecord } from "@/lib/tenant-change-engine";
import { getSubSectorByCode } from "@/lib/industry-subsectors";
import { buildProvisionRecordForTenant, PUBLISHER_INDUSTRY_TEMPLATES, type TenantIndustryProvisionRecord } from "@/lib/industry-templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ id: z.string().min(3).max(120), email: z.string().email().max(160) });

export async function POST(request: Request) {
  if (!hasAdminSession(request) || !sameOrigin(request)) return NextResponse.json({ ok: false, error: "Akses admin diperlukan." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Permintaan tidak valid." }, { status: 400 });
  const secret = process.env.PUBLISHER_SYNC_SECRET?.trim();
  if (!secret || secret === "wacrm-publisher-sync-v42-default-key") return NextResponse.json({ ok: false, error: "Sinkronisasi Publisher belum dikonfigurasi." }, { status: 503 });
  const base = (process.env.WACRM_CLIENT_API_URL || "https://wacrm-seven-dusky.vercel.app").replace(/\/$/, "");
  if (!base.startsWith("https://")) return NextResponse.json({ ok: false, error: "Alamat backend tidak valid." }, { status: 503 });
  const headers = { "x-publisher-sync-secret": secret, "content-type": "application/json" };
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const read = async (path: string) => {
      const res = await fetch(`${base}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`Backend WACRM HTTP ${res.status}`);
      return await res.json();
    };
    const [history, existing, profileData] = await Promise.all([
      read(`/api/publisher/tenant-changes?email=${encodeURIComponent(email)}&limit=300`),
      read(`/api/publisher/industry-provisioning?email=${encodeURIComponent(email)}`),
      read(`/api/tenant/profile-sync?email=${encodeURIComponent(email)}`),
    ]);
    const changes: CustomerChangeLogRecord[] = Array.isArray(history.changes) ? history.changes : [];
    const change = changes.find((c) => c.id === parsed.data.id && c.tenantEmail.toLowerCase() === email);
    const code = change ? getRequestedIndustryCode(change) : null;
    const sub = getSubSectorByCode(code);
    if (!change || !sub) return NextResponse.json({ ok: false, error: "Pengajuan bidang usaha tidak ditemukan atau kodenya tidak valid." }, { status: 404 });
    const newer = changes.some((item) => item.id !== change.id && item.createdAt > change.createdAt && !!getRequestedIndustryCode(item));
    if (newer) return NextResponse.json({ ok: false, error: "Ada pengajuan bidang usaha yang lebih baru. Tinjau pengajuan terbaru." }, { status: 409 });
    const prior = existing.provisionedPack as TenantIndustryProvisionRecord | null;
    const profile = profileData.profile as { id?: string; email?: string; businessName?: string; editionId?: string; licenseStatus?: string; licenseKey?: string | null } | null;
    if (!prior || !profile || profile.email?.toLowerCase() !== email || prior.tenantEmail?.toLowerCase() !== email ||
      !profile.id || change.tenantId !== profile.id || prior.tenantId !== profile.id || profile.licenseStatus !== "active" ||
      prior.paymentStatus !== "verified_paid" || prior.editionId !== profile.editionId || !prior.licenseKey || prior.licenseKey !== profile.licenseKey) {
      return NextResponse.json({ ok: false, error: "Lisensi aktif dan provisioning terverifikasi belum cocok. Perlu pemeriksaan admin; tidak ada aktivasi yang dilakukan." }, { status: 409 });
    }
    const template = PUBLISHER_INDUSTRY_TEMPLATES.find((item) => item.code === sub.parentTemplateCode && item.modelId === sub.parentModelId);
    if (!template) return NextResponse.json({ ok: false, error: "Template resmi tidak ditemukan." }, { status: 400 });
    const result = buildProvisionRecordForTenant({ tenant: { id: prior.tenantId, companyName: profile.businessName || prior.companyName, picEmail: email }, template, subSectorCode: sub.code, editionId: prior.editionId, licenseKey: prior.licenseKey, paymentRef: prior.paymentRef, provisionedBy: "Publisher HQ" });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    const record = { ...result.record, id: `request-${change.id}`, provisionedAt: new Date().toISOString() };
    const applied = await fetch(`${base}/api/publisher/industry-requests/apply`, { method: "POST", headers, body: JSON.stringify({ changeId: change.id, record }), signal: AbortSignal.timeout(15000) });
    const reply = await applied.json().catch(() => null);
    if (!applied.ok || !reply?.ok) return NextResponse.json({ ok: false, error: reply?.error || "Aktivasi belum terkonfirmasi." }, { status: applied.status === 409 ? 409 : 503 });
    return NextResponse.json({ ok: true, code: sub.code, message: "Template tersimpan dan terverifikasi di WACRM; perangkat pelanggan akan mengambilnya saat sinkronisasi." });
  } catch {
    return NextResponse.json({ ok: false, error: "Aktivasi belum terkonfirmasi. Periksa koneksi lalu coba lagi." }, { status: 503 });
  }
}
