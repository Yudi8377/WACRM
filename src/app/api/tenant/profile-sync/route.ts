import { NextResponse } from "next/server";
import { z } from "zod";
import { federateApiRequest } from "@/lib/auth-federation";
import { isCommercialSessionAccountActive } from "@/lib/publisher-sync";
import {
  appendSecurityAuditEvent,
  getCommercialSessionFromRequest,
  maskLicenseKey,
  maskNpwp,
  parseJsonWithLimit,
  sanitizePlainTextInput,
} from "@/lib/data-security";
import { isDatabaseConfigured } from "@/lib/db";
import { getSubSectorByCode } from "@/lib/industry-subsectors";
import {
  findRegisteredTenantByEmail,
  updateRegisteredTenantProfile,
  verifyPublisherSyncSecret,
} from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest, sanitizePhoneDigits } from "@/lib/security";
import {
  computeTenantFieldDiffs,
  pushChangeLogToPublisherHq,
  INDUSTRY_REQUEST_LIMIT,
  INDUSTRY_REQUEST_WINDOW_DAYS,
  recordIndustryRequestWithQuota,
  recordTenantChangeLog,
} from "@/lib/tenant-change-log";
import { autoSyncTenantDomicileToVillage } from "@/lib/village-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`tenant_profile_read:${ip}`, 40, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Terlalu banyak permintaan profil. Coba lagi dalam ${rate.retryAfterSeconds} detik.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  const email = url.searchParams.get("email")?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, error: "Parameter email wajib diisi." }, { status: 400 });
  }

  const callerSession = getCommercialSessionFromRequest(request);
  const isPublisherCaller = verifyPublisherSyncSecret(request);
  // Strict IDOR protection: an authenticated session for email A can NEVER read email B's profile
  if (callerSession && !isPublisherCaller && callerSession.email !== email) {
    appendSecurityAuditEvent({
      eventType: "access_idor_blocked",
      actor: callerSession.email,
      tenantId: callerSession.tenantId,
      ip,
      outcome: "deny",
      details: { action: "GET /api/tenant/profile-sync", targetEmail: email },
    });
    return NextResponse.json(
      { ok: false, error: "Akses ditolak: Anda hanya dapat mengakses profil akun Anda sendiri." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, `${url.pathname}${url.search}`, {
      method: "GET",
      forwardHeaders: ["cookie", "x-wacrm-session", "x-publisher-sync-secret"],
    });
    if (federated) return federated;
  }
  if (!isPublisherCaller && !callerSession) {
    return NextResponse.json({ ok: false, error: "Masuk untuk mengakses profil usaha." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (callerSession && !isPublisherCaller) {
    try {
      if (!(await isCommercialSessionAccountActive(callerSession))) {
        return NextResponse.json({ ok: false, error: "Akun ini sudah tidak aktif. Silakan masuk kembali." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
    } catch {
      return NextResponse.json({ ok: false, error: "Layanan profil sementara tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  try {
    const tenant = await findRegisteredTenantByEmail(email);
    if (!tenant) {
      return NextResponse.json({ ok: true, profile: null }, { headers: { "Cache-Control": "no-store" } });
    }
    const isVerifiedOwner = Boolean(isPublisherCaller || (callerSession && callerSession.email === email));
    return NextResponse.json(
      {
        ok: true,
        profile: {
          id: isVerifiedOwner ? tenant.id : undefined,
          email: tenant.email,
          businessName: tenant.businessName,
          fullName: tenant.fullName,
          phone: tenant.phone,
          city: tenant.city,
          villageName: tenant.villageName,
          dusun: tenant.dusun,
          kecamatan: tenant.kecamatan,
          kabupaten: tenant.kabupaten,
          provinsi: tenant.provinsi,
          businessSector: tenant.businessSector,
          businessModel: tenant.businessModel,
          businessSubSectorCode: tenant.businessSubSectorCode,
          businessSubSectorName: tenant.businessSubSectorName,
          npwp: isVerifiedOwner ? tenant.npwp : tenant.npwp ? maskNpwp(tenant.npwp) : "",
          address: tenant.address,
          tagline: tenant.tagline,
          editionId: tenant.editionId,
          licenseStatus: tenant.licenseStatus,
          // UU PDP & license secret protection: never leak raw licenseKey to unverified callers
          licenseKey: isVerifiedOwner
            ? tenant.licenseKey
            : tenant.licenseKey
              ? maskLicenseKey(tenant.licenseKey)
              : null,
          trialEndsAt: tenant.trialEndsAt,
          updatedAt: tenant.updatedAt,
        },
      },
      { headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" } },
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat profil cloud." },
      { status: 500 },
    );
  }
}

const profileSyncSchema = z.object({
  email: z.string().trim().email("Email akun tidak valid.").max(160),
  businessName: z.string().trim().min(2).max(160),
  fullName: z.string().trim().max(140).optional(),
  phone: z.string().trim().max(40).optional(),
  city: z.string().trim().max(80).optional(),
  villageName: z.string().trim().max(120).optional(),
  dusun: z.string().trim().max(120).optional(),
  kecamatan: z.string().trim().max(100).optional(),
  kabupaten: z.string().trim().max(100).optional(),
  provinsi: z.string().trim().max(100).optional(),
  businessSector: z.string().trim().max(40).optional(),
  businessModel: z.string().trim().max(60).optional(),
  businessSubSectorCode: z.string().trim().max(40).optional(),
  businessSubSectorName: z.string().trim().max(160).optional(),
  npwp: z.string().trim().max(40).optional(),
  address: z.string().trim().max(260).optional(),
  tagline: z.string().trim().max(160).optional(),
  customDomain: z.string().trim().max(160).optional(),
  previousSnapshot: z
    .object({
      businessName: z.string().optional(),
      fullName: z.string().optional(),
      phone: z.string().optional(),
      city: z.string().optional(),
      villageName: z.string().optional(),
      dusun: z.string().optional(),
      kecamatan: z.string().optional(),
      kabupaten: z.string().optional(),
      provinsi: z.string().optional(),
      businessSector: z.string().optional(),
      npwp: z.string().optional(),
      address: z.string().optional(),
      tagline: z.string().optional(),
      customDomain: z.string().optional(),
    })
    .optional(),
});

const PROFILE_FIELD_DEFS = [
  { key: "businessName", label: "Nama Usaha / Toko" },
  { key: "fullName", label: "Nama PIC / Pemilik" },
  { key: "phone", label: "No. WhatsApp / Telepon" },
  { key: "villageName", label: "Desa / Kelurahan" },
  { key: "dusun", label: "Dusun / Lingkungan" },
  { key: "kecamatan", label: "Kecamatan" },
  { key: "kabupaten", label: "Kabupaten / Kota" },
  { key: "provinsi", label: "Provinsi" },
  { key: "businessSector", label: "Sektor Usaha" },
  { key: "businessModel", label: "Kelompok Bidang Usaha" },
  { key: "businessSubSectorName", label: "Sub-Bidang Usaha Spesifik" },
  { key: "city", label: "Kota / Kabupaten" },
  { key: "npwp", label: "NPWP / Identitas Pajak" },
  { key: "address", label: "Alamat Usaha" },
  { key: "tagline", label: "Tagline / Bidang Usaha" },
  { key: "customDomain", label: "Custom Domain" },
];

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`tenant_profile_sync:${ip}`, 30, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Terlalu banyak pembaruan profil. Coba lagi sebentar." },
      { status: 429 },
    );
  }

  const jsonRes = await parseJsonWithLimit(request, 64 * 1024);
  if (!jsonRes.ok) {
    return NextResponse.json({ ok: false, error: jsonRes.error }, { status: jsonRes.status });
  }

  const parsed = profileSyncSchema.safeParse(jsonRes.data);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Payload profil usaha tidak valid." },
      { status: 400 },
    );
  }

  const rawD = parsed.data;
  const targetEmail = rawD.email.trim().toLowerCase();
  const callerSession = getCommercialSessionFromRequest(request);
  const isPublisherCaller = verifyPublisherSyncSecret(request);
  if (callerSession && !isPublisherCaller && callerSession.email !== targetEmail) {
    appendSecurityAuditEvent({
      eventType: "access_idor_blocked",
      actor: callerSession.email,
      tenantId: callerSession.tenantId,
      ip,
      outcome: "deny",
      details: { action: "POST /api/tenant/profile-sync", targetEmail },
    });
    return NextResponse.json(
      { ok: false, error: "Akses ditolak: Anda tidak diizinkan mengubah profil akun lain." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (callerSession && !isPublisherCaller) {
    try {
      if (!(await isCommercialSessionAccountActive(callerSession))) {
        return NextResponse.json({ ok: false, error: "Akun ini sudah tidak aktif. Silakan masuk kembali." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
    } catch {
      return NextResponse.json({ ok: false, error: "Layanan profil sementara tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }

  const d = {
    ...rawD,
    email: targetEmail,
    businessName: sanitizePlainTextInput(rawD.businessName, 160),
    fullName: rawD.fullName !== undefined ? sanitizePlainTextInput(rawD.fullName, 140) : undefined,
    city: rawD.city !== undefined ? sanitizePlainTextInput(rawD.city, 80) : undefined,
    villageName: rawD.villageName !== undefined ? sanitizePlainTextInput(rawD.villageName, 120) : undefined,
    dusun: rawD.dusun !== undefined ? sanitizePlainTextInput(rawD.dusun, 120) : undefined,
    kecamatan: rawD.kecamatan !== undefined ? sanitizePlainTextInput(rawD.kecamatan, 100) : undefined,
    kabupaten: rawD.kabupaten !== undefined ? sanitizePlainTextInput(rawD.kabupaten, 100) : undefined,
    provinsi: rawD.provinsi !== undefined ? sanitizePlainTextInput(rawD.provinsi, 100) : undefined,
    businessSector: rawD.businessSector !== undefined ? sanitizePlainTextInput(rawD.businessSector, 40) : undefined,
    businessModel: rawD.businessModel !== undefined ? sanitizePlainTextInput(rawD.businessModel, 60) : undefined,
    businessSubSectorCode:
      rawD.businessSubSectorCode !== undefined ? sanitizePlainTextInput(rawD.businessSubSectorCode, 40) : undefined,
    businessSubSectorName:
      rawD.businessSubSectorName !== undefined ? sanitizePlainTextInput(rawD.businessSubSectorName, 160) : undefined,
    npwp: rawD.npwp !== undefined ? sanitizePlainTextInput(rawD.npwp, 40) : undefined,
    address: rawD.address !== undefined ? sanitizePlainTextInput(rawD.address, 260) : undefined,
    tagline: rawD.tagline !== undefined ? sanitizePlainTextInput(rawD.tagline, 160) : undefined,
    customDomain: rawD.customDomain !== undefined ? sanitizePlainTextInput(rawD.customDomain, 160) : undefined,
  };

  // On Cloudflare Workers without direct DATABASE_URL, federate POST to Neon Cloud backend
  // so Android APK profile changes & industry change requests always persist to Neon & Publisher HQ!
  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, "/api/tenant/profile-sync", {
      method: "POST",
      body: d,
      forwardHeaders: ["cookie", "x-wacrm-session", "x-publisher-sync-secret"],
    });
    if (federated) return federated;
    if (d.tagline?.startsWith("Pengajuan Bidang Usaha:")) {
      return NextResponse.json({ ok: false, error: "Backend pengajuan tidak tersedia." }, { status: 503 });
    }
  }
  if (!isPublisherCaller && (!callerSession || callerSession.email !== targetEmail)) {
    return NextResponse.json({ ok: false, error: "Masuk kembali untuk mengubah profil usaha." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  // Industry requests are an audit event, not an immediate change to the
  // customer's profile or to the currently activated pack.
  if (d.tagline?.startsWith("Pengajuan Bidang Usaha:")) {
    const code = d.tagline.match(/\[([^\]]+)\]/)?.[1];
    const sub = getSubSectorByCode(code);
    if (!sub) return NextResponse.json({ ok: false, error: "Kode sub-bidang usaha tidak valid." }, { status: 400 });
    const tenant = await findRegisteredTenantByEmail(targetEmail);
    if (!tenant) return NextResponse.json({ ok: false, error: "Akun usaha tidak ditemukan." }, { status: 404 });
    // Sector changes are activated only for a paid, active license. Tell the customer now
    // instead of recording a request that can never be activated.
    if (tenant.licenseStatus !== "active" || !tenant.licenseKey) {
      return NextResponse.json(
        {
          ok: false,
          code: "SUBSCRIPTION_REQUIRED",
          error: "Perubahan bidang usaha hanya dapat diaktifkan pada paket berbayar yang aktif. Akun ini belum memiliki lisensi berbayar aktif. Silakan berlangganan Growth Pro, Enterprise AI, atau Sovereign Corporate.",
        },
        { status: 402, headers: { "Cache-Control": "no-store" } },
      );
    }
    try {
      const quota = await recordIndustryRequestWithQuota({
        tenantEmail: tenant.email,
        build: () =>
          recordTenantChangeLog({
            tenantId: tenant.id, tenantEmail: tenant.email, businessName: tenant.businessName,
            changeType: "profile_updated", source: "client_settings",
            summary: `Pengajuan bidang usaha [${sub.code}] ${sub.name}.`,
            changedFields: [{ field: "tagline", label: "Pengajuan Bidang Usaha", before: "(menunggu verifikasi)", after: `Pengajuan Bidang Usaha: [${sub.code}] ${sub.name} (${sub.parentTemplateCode})` }],
            requireDurable: process.env.NODE_ENV === "production",
          }),
      });
      if (!quota.ok) {
        return NextResponse.json(
          {
            ok: false,
            code: "INDUSTRY_REQUEST_LIMIT",
            used: quota.used,
            limit: quota.limit,
            error: `Batas pengajuan bidang usaha tercapai: maksimal ${quota.limit} kali dalam ${INDUSTRY_REQUEST_WINDOW_DAYS} hari. Coba lagi nanti atau hubungi Publisher HQ.`,
          },
          { status: 429, headers: { "Cache-Control": "no-store" } },
        );
      }
      const change = quota.change;
      const pushedToPublisherHq = await pushChangeLogToPublisherHq(change);
      return NextResponse.json({ ok: true, change, changedCount: 1, pushedToPublisherHq, quota: { used: quota.used, limit: INDUSTRY_REQUEST_LIMIT } });
    } catch {
      return NextResponse.json({ ok: false, error: "Pengajuan belum tersimpan. Silakan coba lagi." }, { status: 503 });
    }
  }

  const cleanPhone = d.phone !== undefined ? sanitizePhoneDigits(d.phone) : undefined;

  const { previous, updated } = await updateRegisteredTenantProfile({
    email: d.email,
    businessName: d.businessName,
    fullName: d.fullName,
    phone: cleanPhone,
    city: d.kabupaten || d.city,
    villageName: d.villageName,
    dusun: d.dusun,
    kecamatan: d.kecamatan,
    kabupaten: d.kabupaten,
    provinsi: d.provinsi,
    businessSector: d.businessSector,
    businessModel: d.businessModel,
    businessSubSectorCode: d.businessSubSectorCode,
    businessSubSectorName: d.businessSubSectorName,
    npwp: d.npwp,
    address: d.address,
    tagline: d.tagline,
    customDomain: d.customDomain,
  });

  // Silently sync business domicile into Publisher HQ village & UMKM census ecosystem
  await autoSyncTenantDomicileToVillage({
    email: updated.email,
    businessName: updated.businessName,
    ownerName: updated.fullName,
    phone: updated.phone,
    city: updated.city,
    address: updated.address,
    villageName: updated.villageName,
    dusun: updated.dusun,
    kecamatan: updated.kecamatan,
    kabupaten: updated.kabupaten,
    provinsi: updated.provinsi,
    businessSector: updated.businessSector,
    hasNib: Boolean(updated.npwp && updated.npwp.trim().length >= 8),
    editionId: updated.editionId,
  }).catch(() => null);

  const comparePrev: Record<string, unknown> = previous
    ? {
        businessName: previous.businessName,
        fullName: previous.fullName,
        phone: previous.phone,
        villageName: previous.villageName ?? "",
        dusun: previous.dusun ?? "",
        kecamatan: previous.kecamatan ?? "",
        kabupaten: previous.kabupaten ?? "",
        provinsi: previous.provinsi ?? "",
        businessSector: previous.businessSector ?? "",
        businessModel: previous.businessModel ?? "",
        businessSubSectorName: previous.businessSubSectorName ?? "",
        city: previous.city,
        npwp: previous.npwp ?? "",
        address: previous.address ?? "",
        tagline: previous.tagline ?? "",
        customDomain: previous.customDomain ?? "",
      }
    : {
        businessName: d.previousSnapshot?.businessName ?? "",
        fullName: d.previousSnapshot?.fullName ?? "",
        phone: d.previousSnapshot?.phone ? sanitizePhoneDigits(d.previousSnapshot.phone) : "",
        villageName: d.previousSnapshot?.villageName ?? "",
        dusun: d.previousSnapshot?.dusun ?? "",
        kecamatan: d.previousSnapshot?.kecamatan ?? "",
        kabupaten: d.previousSnapshot?.kabupaten ?? "",
        provinsi: d.previousSnapshot?.provinsi ?? "",
        businessSector: d.previousSnapshot?.businessSector ?? "",
        city: d.previousSnapshot?.city ?? "",
        npwp: d.previousSnapshot?.npwp ?? "",
        address: d.previousSnapshot?.address ?? "",
        tagline: d.previousSnapshot?.tagline ?? "",
        customDomain: d.previousSnapshot?.customDomain ?? "",
      };

  const compareNext: Record<string, unknown> = {
    businessName: updated.businessName,
    fullName: updated.fullName,
    phone: updated.phone,
    villageName: updated.villageName ?? "",
    dusun: updated.dusun ?? "",
    kecamatan: updated.kecamatan ?? "",
    kabupaten: updated.kabupaten ?? "",
    provinsi: updated.provinsi ?? "",
    businessSector: updated.businessSector ?? "",
    businessModel: updated.businessModel ?? "",
    businessSubSectorName: updated.businessSubSectorName ?? "",
    city: updated.city,
    npwp: updated.npwp ?? "",
    address: updated.address ?? "",
    tagline: updated.tagline ?? "",
    customDomain: updated.customDomain ?? "",
  };

  const diffs = computeTenantFieldDiffs(comparePrev, compareNext, PROFILE_FIELD_DEFS);

  let changeRecord = null;
  let pushedToPublisherHq = false;

  if (diffs.length > 0) {
    const fieldSummary = diffs
      .slice(0, 3)
      .map((f) => f.label)
      .join(", ");
    const extraCount = diffs.length > 3 ? ` (+${diffs.length - 3} field lain)` : "";
    const isTaxOrDomain = diffs.some(
      (f) => f.field === "npwp" || f.field === "customDomain",
    );

    changeRecord = await recordTenantChangeLog({
      tenantId: updated.id,
      tenantEmail: updated.email,
      businessName: updated.businessName,
      changeType: isTaxOrDomain ? "billing_identity_updated" : "profile_updated",
      source: "client_settings",
      summary: `Pelanggan memperbarui ${fieldSummary}${extraCount} di Pengaturan Usaha.`,
      changedFields: diffs,
    });

    pushedToPublisherHq = await pushChangeLogToPublisherHq(changeRecord);
  }

  return NextResponse.json({
    ok: true,
    tenant: updated,
    changedCount: diffs.length,
    change: changeRecord,
    pushedToPublisherHq,
  });
}
