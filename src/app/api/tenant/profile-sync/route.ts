import { NextResponse } from "next/server";
import { z } from "zod";
import { federateApiRequest } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import { findRegisteredTenantByEmail, updateRegisteredTenantProfile } from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest, sanitizePhoneDigits } from "@/lib/security";
import {
  computeTenantFieldDiffs,
  pushChangeLogToPublisherHq,
  recordTenantChangeLog,
} from "@/lib/tenant-change-log";
import { autoSyncTenantDomicileToVillage } from "@/lib/village-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = url.searchParams.get("email")?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, error: "Parameter email wajib diisi." }, { status: 400 });
  }
  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, `${url.pathname}${url.search}`, {
      method: "GET",
    });
    if (federated) return federated;
  }
  try {
    const tenant = await findRegisteredTenantByEmail(email);
    if (!tenant) {
      return NextResponse.json({ ok: true, profile: null });
    }
    return NextResponse.json(
      {
        ok: true,
        profile: {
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
          npwp: tenant.npwp,
          address: tenant.address,
          tagline: tenant.tagline,
          editionId: tenant.editionId,
          licenseStatus: tenant.licenseStatus,
          licenseKey: tenant.licenseKey,
          trialEndsAt: tenant.trialEndsAt,
          updatedAt: tenant.updatedAt,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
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

  const body = await request.json().catch(() => null);
  const parsed = profileSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Payload profil usaha tidak valid." },
      { status: 400 },
    );
  }

  const d = parsed.data;

  // On Cloudflare Workers without direct DATABASE_URL, federate POST to Neon Cloud backend
  // so Android APK profile changes & industry change requests always persist to Neon & Publisher HQ!
  if (!isDatabaseConfigured()) {
    const federated = await federateApiRequest(request, "/api/tenant/profile-sync", {
      method: "POST",
      body: d,
    });
    if (federated) return federated;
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
