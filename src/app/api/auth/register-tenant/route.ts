import { NextResponse } from "next/server";
import { z } from "zod";
import { federateTenantRegistration } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import {
  ENTERPRISE_TRIAL_DAYS,
  findRegisteredTenantByEmail,
  getPublisherSyncSecret,
  GROWTH_PRO_TRIAL_DAYS,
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
  platform: z.enum(["web", "android"]).optional(),
  editionId: z.enum(["starter", "pro", "enterprise"]).optional().default("starter"),
  password: z.string().min(8).max(128).optional(),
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
    parsed.data.platform ??
    (/wacrm-android/i.test(ua) ? "android" : "web");

  const existingBeforeRegister = await findRegisteredTenantByEmail(parsed.data.email);

  const resolvedCity = parsed.data.kabupaten || parsed.data.city || "Indonesia";
  let tenant = await recordTenantRegistration({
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
    businessSector: parsed.data.businessSector,
    platform: detectedPlatform,
    editionId: parsed.data.editionId,
    password: parsed.data.password,
  });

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
  }

  // When running on Cloudflare Workers without local DATABASE_URL, persist durably to Neon Cloud Auth Backend
  if (!isDatabaseConfigured()) {
    const federatedTenant = await federateTenantRegistration(request, {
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
      businessSector: parsed.data.businessSector,
      platform: detectedPlatform,
      editionId: parsed.data.editionId,
      password: parsed.data.password,
    });
    if (federatedTenant) {
      tenant = federatedTenant;
    }
  }

  const resolvedTrialDays =
    tenant.editionId === "enterprise"
      ? ENTERPRISE_TRIAL_DAYS
      : tenant.editionId === "pro"
        ? GROWTH_PRO_TRIAL_DAYS
        : 0;

  // Best-effort real-time webhook push to Publisher HQ (non-blocking)
  const publisherUrl = process.env.PUBLISHER_LICENSE_API_URL?.trim().replace(/\/$/, "");
  let syncedToPublisherHq = false;
  if (publisherUrl && /^https?:\/\//i.test(publisherUrl)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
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
