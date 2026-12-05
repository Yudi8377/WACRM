import { NextResponse } from "next/server";
import { z } from "zod";
import { federateTenantRegistration } from "@/lib/auth-federation";
import {
  appendSecurityAuditEvent,
  buildCommercialSessionCookieHeader,
  parseJsonWithLimit,
  resolveEdgeSessionToken,
  sanitizePlainTextInput,
  signCommercialSessionToken,
} from "@/lib/data-security";
import { isDatabaseConfigured } from "@/lib/db";
import {
  ENTERPRISE_TRIAL_DAYS,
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

  const jsonRes = await parseJsonWithLimit(request, 32 * 1024);
  if (!jsonRes.ok) {
    return NextResponse.json({ ok: false, error: jsonRes.error }, { status: jsonRes.status });
  }
  const parsed = registerTenantSchema.safeParse(jsonRes.data);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Data pendaftaran tidak valid." },
      { status: 400 },
    );
  }

  if (process.env.NODE_ENV === "production" && !parsed.data.password) return NextResponse.json({ ok: false, error: "Kata sandi diperlukan untuk mendaftar." }, { status: 400 });

  const ua = request.headers.get("user-agent") || "";
  const detectedPlatform: "web" | "android" =
    parsed.data.platform ?? (/wacrm-android/i.test(ua) ? "android" : "web");

  const resolvedCity = sanitizePlainTextInput(parsed.data.kabupaten || parsed.data.city || "Indonesia", 80);
  const resolvedSector =
    parsed.data.businessSector ||
    (parsed.data.businessModel
      ? mapBusinessModelToVillageSector(
          parsed.data.businessModel,
          parsed.data.businessSubSectorCode,
        )
      : "");

  const registrationPayload = {
    fullName: sanitizePlainTextInput(parsed.data.fullName, 120),
    businessName: sanitizePlainTextInput(parsed.data.businessName, 140),
    email: parsed.data.email.trim().toLowerCase(),
    phone: sanitizePhoneDigits(parsed.data.phone),
    city: resolvedCity,
    address: sanitizePlainTextInput(parsed.data.address, 260),
    villageName: sanitizePlainTextInput(parsed.data.villageName, 120),
    dusun: sanitizePlainTextInput(parsed.data.dusun, 120),
    kecamatan: sanitizePlainTextInput(parsed.data.kecamatan, 100),
    kabupaten: sanitizePlainTextInput(parsed.data.kabupaten || resolvedCity, 100),
    provinsi: sanitizePlainTextInput(parsed.data.provinsi, 100),
    businessSector: sanitizePlainTextInput(resolvedSector, 40),
    businessModel: sanitizePlainTextInput(parsed.data.businessModel, 60),
    businessSubSectorCode: sanitizePlainTextInput(parsed.data.businessSubSectorCode, 40),
    businessSubSectorName: sanitizePlainTextInput(parsed.data.businessSubSectorName, 160),
    registrationSource:
      sanitizePlainTextInput(parsed.data.registrationSource, 60) ||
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
        const response = NextResponse.json(
          {
            ok: true,
            tenant,
            trialDays: resolvedTrialDays,
            isFreeForever: tenant.editionId === "starter",
            trialEndsAt: tenant.trialEndsAt,
            syncedToPublisherHq: Boolean(federated.syncedToPublisherHq),
            federated: true,
          },
          { status: 201, headers: { "Cache-Control": "no-store, private" } },
        );
        const edgeSession = resolveEdgeSessionToken(
          { email: tenant.email, tenantId: tenant.id, editionId: tenant.editionId },
          federated.sessionToken,
        );
        if (edgeSession) response.headers.append("Set-Cookie", buildCommercialSessionCookieHeader(edgeSession));
        return response;
      }
    }
  }

  // A public signup must never sign a user into an existing account, even if
  // allowExistingSync was supplied. Claiming old accounts requires recovery.
  let tenant;
  try {
    tenant = await recordTenantRegistration({ ...registrationPayload, createOnly: true });
  } catch (error) {
    if (error instanceof Error && error.message === "REGISTRATION_CONFLICT") {
      return NextResponse.json({ ok: false, code: "EMAIL_ALREADY_REGISTERED", error: "Email ini sudah terdaftar. Silakan masuk atau gunakan pemulihan akun." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: false, error: "Pendaftaran belum tersimpan. Silakan coba lagi." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const existingBeforeRegister = null;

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

  appendSecurityAuditEvent({
    eventType: "auth_register_success",
    actor: tenant.email,
    tenantId: tenant.id,
    ip,
    outcome: "allow",
    details: { platform: detectedPlatform, editionId: tenant.editionId },
  });

  const res = NextResponse.json(
    {
      ok: true,
      tenant,
      trialDays: resolvedTrialDays,
      isFreeForever: tenant.editionId === "starter",
      trialEndsAt: tenant.trialEndsAt,
      syncedToPublisherHq,
    },
    { status: 201, headers: { "Cache-Control": "no-store, private" } },
  );
  try {
    const token = signCommercialSessionToken({
      email: tenant.email,
      tenantId: tenant.id,
      editionId: tenant.editionId,
    });
    res.headers.append("Set-Cookie", buildCommercialSessionCookieHeader(token));
  } catch {
    // Non-fatal in minimal environments
  }
  return res;
}
