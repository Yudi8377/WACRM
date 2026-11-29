import { NextResponse } from "next/server";
import { z } from "zod";
import { updateRegisteredTenantProfile } from "@/lib/publisher-sync";
import { checkRateLimit, getClientIpFromRequest, sanitizePhoneDigits } from "@/lib/security";
import {
  computeTenantFieldDiffs,
  pushChangeLogToPublisherHq,
  recordTenantChangeLog,
} from "@/lib/tenant-change-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const profileSyncSchema = z.object({
  email: z.string().trim().email("Email akun tidak valid.").max(160),
  businessName: z.string().trim().min(2).max(160),
  fullName: z.string().trim().max(140).optional(),
  phone: z.string().trim().max(40).optional(),
  city: z.string().trim().max(80).optional(),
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
  const cleanPhone = d.phone !== undefined ? sanitizePhoneDigits(d.phone) : undefined;

  const { previous, updated } = await updateRegisteredTenantProfile({
    email: d.email,
    businessName: d.businessName,
    fullName: d.fullName,
    phone: cleanPhone,
    city: d.city,
    npwp: d.npwp,
    address: d.address,
    tagline: d.tagline,
    customDomain: d.customDomain,
  });

  const comparePrev: Record<string, unknown> = previous
    ? {
        businessName: previous.businessName,
        fullName: previous.fullName,
        phone: previous.phone,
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
