import { NextResponse } from "next/server";
import { z } from "zod";
import { federateTenantRegistration } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import {
  checkRegistrationEmailConflict,
  ENTERPRISE_TRIAL_DAYS,
  findRegisteredTenantByEmail,
  getPublisherSyncSecret,
  GROWTH_PRO_TRIAL_DAYS,
  mapBusinessModelToVillageSector,
  recordTenantRegistration,
} from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest, sanitizePhoneDigits } from "@/lib/security";
import {
  computeTenantFieldDiffs,
  pushChangeLogToPublisherHq,
  recordTenantChangeLog,
} from "@/lib/tenant-change-log";
import { autoSyncTenantDomicileToVillage } from "@/lib/village-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registerTenantSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(120),
  businessName: z.string().trim().min(2, "Nama toko/usaha minimal 2 karakter.").max(140),
  email: z.string().trim().email("Format email tidak valid.").max(160),
  phone: z.string().trim().max(40).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(260).optional().default(""),
  villageName: z.string().trim().max(120).optional().default(""),
  dusun: z.string().trim().max(120).optional().default(""),
  kecamatan: z.string().trim().max(100).optional().default(""),
  kabupaten: z.string().trim().max(100).optional().default(""),
  provinsi: z.string().trim().max(100).optional().default(""),
  businessSector: z.string().trim().max(40).optional().default(""),
  businessModel: z.string().trim().max(60).optional().default(""),
  businessSubSectorCode: z.string().trim().max(40).optional().default(""),
  businessSubSectorName: z.string().trim().max(160).optional().default(""),
  registrationSource: z.string().trim().max(60).optional().default(""),
  platform: z.enum(["web", "android"]).optional(),
  editionId: z.enum(["starter", "pro", "enterprise"]).optional().default("starter"),
  password: z.string().min(8).max(128).optional(),
  allowExistingSync: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`tenant_register:${ip}`, 12, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak pendaftaran dari alamat ini. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerTenantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Data pendaftaran tidak valid." },
      { status: 400 },
    );
  }

  const ua = request.headers.get("user-agent") || "";
  const detectedPlatform: "web" | "android" =
    parsed.data.platform ?? (/wacrm-android/i.test(ua) ? "android" : "web");

  const resolvedCity = parsed.data.kabupaten || parsed.data.city || "Indonesia";
  const resolvedSector =
    parsed.data.businessSector ||
    (parsed.data.businessModel
      ? mapBusinessModelToVillageSector(
          parsed.data.businessModel,
          parsed.data.businessSubSectorCode,
        )
      : "");

  const registrationPayload = {
    fullName: parsed.data.fullName,
    businessName: parsed.data.businessName,
    email: parsed.data.email,
    phone: sanitizePhoneDigits(parsed.data.phone),
    city: resolvedCity,
    address: parsed.data.address,
    villageName: parsed.data.villageName,
    dusun: parsed.data.dusun,
    kecamatan: parsed.data.kecamatan,
    kabupaten: parsed.data.kabupaten || resolvedCity,
    provinsi: parsed.data.provinsi,
    businessSector: resolvedSector,
    businessModel: parsed.data.businessModel,
    businessSubSectorCode: parsed.data.businessSubSectorCode,
    businessSubSectorName: parsed.data.businessSubSectorName,
    registrationSource:
      parsed.data.registrationSource ||
      (detectedPlatform === "android" ? "android_apk" : "web_portal"),
    platform: detectedPlatform,
    editionId: parsed.data.editionId,
    password: parsed.data.password,
  };

  // When running on Cloudflare Workers without direct DATABASE_URL, federate FIRST to Neon backend
  // so duplicate detection, Neon persistence, village sync, and Publisher HQ webhook happen authoritatively!
  if (!isDatabaseConfigured()) {
    const federated = await federateTenantRegistration(request, registrationPayload);
    if (federated.attempted) {
      if (federated.status === 409) {
        return NextResponse.json(
          {
            ok: false,
            code: federated.code || "EMAIL_ALREADY_REGISTERED",
            error:
              federated.error ||
              "Email ini sudah terdaftar di WACRM. Silakan klik tab 'Sign In' untuk masuk, atau klik 'Lupa Sandi'.",
          },
          { status: 409 },
        );
      }
      if (federated.tenant) {
        const tenant = federated.tenant;
        const resolvedTrialDays =
          tenant.editionId === "enterprise"
            ? ENTERPRISE_TRIAL_DAYS
            : tenant.editionId === "pro"
              ? GROWTH_PRO_TRIAL_DAYS
              : 0;
        return NextResponse.json(
          {
            ok: true,
            tenant,
            trialDays: resolvedTrialDays,
            isFreeForever: tenant.editionId === "starter",
            trialEndsAt: tenant.trialEndsAt,
            syncedToPublisherHq: Boolean(federated.syncedToPublisherHq),
            federated: true,
          },
          { status: 201 },
        );
      }
    }
  }

  // Prevent overwriting password of an already-registered password-protected account
  if (!parsed.data.allowExistingSync && parsed.data.password) {
    const conflictCheck = await checkRegistrationEmailConflict(
      parsed.data.email,
      parsed.data.password,
    );
    if (conflictCheck.conflict) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_ALREADY_REGISTERED",
          error:
            "Email ini sudah terdaftar di WACRM. Silakan klik tab 'Sign In' untuk masuk dengan kata sandi Anda, atau klik 'Lupa Sandi'.",
        },
        { status: 409 },
      );
    }
  }

  const existingBeforeRegister = await findRegisteredTenantByEmail(parsed.data.email);

  const tenant = await recordTenantRegistration(registrationPayload);

  // Automatically sync business domicile into Publisher HQ village & UMKM census ecosystem
  await autoSyncTenantDomicileToVillage({
    email: tenant.email,
    businessName: tenant.businessName,
    ownerName: tenant.fullName,
    phone: tenant.phone,
    city: tenant.city,
    address: tenant.address,
    villageName: tenant.villageName,
    dusun: tenant.dusun,
    kecamatan: tenant.kecamatan,
    kabupaten: tenant.kabupaten,
    provinsi: tenant.provinsi,
    businessSector: tenant.businessSector,
    editionId: tenant.editionId,
  }).catch(() => null);

  if (existingBeforeRegister) {
    const regDiffs = computeTenantFieldDiffs(
      existingBeforeRegister as unknown as Record<string, unknown>,
      tenant as unknown as Record<string, unknown>,
      [
        { key: "businessName", label: "Nama Usaha / Toko" },
        { key: "fullName", label: "Nama PIC / Pemilik" },
        { key: "phone", label: "No. WhatsApp / Telepon" },
        { key: "businessSubSectorName", label: "Jenis Usaha Spesifik" },
        { key: "villageName", label: "Desa / Kelurahan" },
        { key: "kecamatan", label: "Kecamatan" },
        { key: "kabupaten", label: "Kabupaten / Kota" },
        { key: "provinsi", label: "Provinsi" },
        { key: "city", label: "Kota" },
        { key: "platform", label: "Platform Akses" },
      ],
    );
    if (regDiffs.length > 0) {
      const chg = await recordTenantChangeLog({
        tenantId: tenant.id,
        tenantEmail: tenant.email,
        businessName: tenant.businessName,
        changeType: "registration_updated",
        source: "client_auth",
        summary: `Pelanggan memperbarui identitas akun (${regDiffs.map((f) => f.label).join(", ")}).`,
        changedFields: regDiffs,
      });
      void pushChangeLogToPublisherHq(chg).catch(() => false);
    }
  } else {
    // Emit immediate new-registration notification into Publisher HQ Change Log so admin sees it live!
    const subLabel = tenant.businessSubSectorCode
      ? `[${tenant.businessSubSectorCode}] ${tenant.businessSubSectorName || tenant.businessModel || ""}`.trim()
      : tenant.businessModel || tenant.businessSector || "UMKM";
    const chg = await recordTenantChangeLog({
      tenantId: tenant.id,
      tenantEmail: tenant.email,
      businessName: tenant.businessName,
      changeType: "registration_updated",
      source: "client_auth",
      summary: `Pendaftar baru via ${detectedPlatform === "android" ? "Android APK" : "Website"} (${tenant.businessName} · ${subLabel} · ${tenant.city}).`,
      changedFields: [
        { field: "businessName", label: "Nama Usaha", before: "-", after: tenant.businessName },
        { field: "businessSubSectorName", label: "Bidang Usaha", before: "-", after: subLabel },
        { field: "platform", label: "Platform", before: "-", after: detectedPlatform },
        { field: "city", label: "Kota / Kabupaten", before: "-", after: tenant.city },
      ],
    });
    void pushChangeLogToPublisherHq(chg).catch(() => false);
  }

  const resolvedTrialDays =
    tenant.editionId === "enterprise"
      ? ENTERPRISE_TRIAL_DAYS
      : tenant.editionId === "pro"
        ? GROWTH_PRO_TRIAL_DAYS
        : 0;

  // Best-effort real-time webhook push to Publisher HQ (includes full domicile & 12x54 sub-sector data)
  const publisherUrl = (
    process.env.PUBLISHER_LICENSE_API_URL?.trim() || "https://wacrm-publisher-hq.vercel.app"
  ).replace(/\/$/, "");
  let syncedToPublisherHq = false;
  if (publisherUrl && /^https?:\/\//i.test(publisherUrl) && !process.env.VITEST) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const pushRes = await fetch(`${publisherUrl}/api/tenants`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": getPublisherSyncSecret(),
        },
        body: JSON.stringify({ tenant }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      syncedToPublisherHq = pushRes.ok;
    } catch {
      syncedToPublisherHq = false;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      tenant,
      trialDays: resolvedTrialDays,
      isFreeForever: tenant.editionId === "starter",
      trialEndsAt: tenant.trialEndsAt,
      syncedToPublisherHq,
    },
    { status: 201 },
  );
}
