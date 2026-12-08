import { NextResponse } from "next/server";
import { z } from "zod";
import type { TenantIndustryProvisionRecord } from "@/lib/industry-templates";
import { handleAutonomousIndustryProvisioned } from "@/lib/publisher-autonomous-engine";
import { WACRM_APP_URL } from "../../../lib/public-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalProvisionHub = globalThis as unknown as {
  __publisherIndustryProvisions?: Map<string, TenantIndustryProvisionRecord>;
};

export function getPublisherProvisionCache(): Map<string, TenantIndustryProvisionRecord> {
  if (!globalProvisionHub.__publisherIndustryProvisions) {
    globalProvisionHub.__publisherIndustryProvisions = new Map();
  }
  return globalProvisionHub.__publisherIndustryProvisions;
}

function getSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") return configured && configured !== insecureDefault ? configured : "";
  return configured || insecureDefault;
}

function getClientApiBaseUrl(): string {
  return (
    process.env.WACRM_CLIENT_API_URL?.trim() ||
    WACRM_APP_URL
  ).replace(/\/$/, "");
}

const ProvisionSchema = z.object({
  id: z.string().min(3).max(120),
  tenantId: z.string().min(1).max(120),
  tenantEmail: z.string().email(),
  companyName: z.string().min(1).max(180),
  templateId: z.string().min(2).max(120),
  templateCode: z.string().min(2).max(60),
  templateName: z.string().min(2).max(180),
  subSectorCode: z.string().max(40).optional(),
  subSectorName: z.string().max(180).optional(),
  reportDocumentNumber: z.string().max(80).optional(),
  blueprintVersion: z.number().int().min(1).default(1),
  modelId: z.enum([
    "retail_trade",
    "media_agency",
    "custom_manufacturing",
    "construction_property",
    "professional_services",
    "clinic_service_booking",
    "rental_hospitality",
    "education_training",
    "travel_logistics",
    "fnb_catering",
    "agribusiness_coop",
    "b2b_distributor",
  ]),
  editionId: z.enum(["pro", "enterprise", "sovereign"]),
  paymentStatus: z.enum(["verified_paid", "trial_authorized"]).default("verified_paid"),
  paymentRef: z.string().max(120).default("VERIFIED-PAID"),
  licenseKey: z.string().max(120).default(""),
  includedTools: z.array(z.string().max(200)).default([]),
  documentTemplates: z.array(z.string().max(200)).default([]),
  customCategories: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        groupCode: z.string(),
        defaultRack: z.string().optional(),
        defaultUnit: z.string().optional(),
        defaultShelfLifeDays: z.number().optional(),
        requiresExpiry: z.boolean().optional(),
        badgeColorHex: z.string().optional(),
      }),
    )
    .default([]),
  customUnits: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
      }),
    )
    .default([]),
  customCouriers: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        serviceType: z.string(),
        baseRate: z.number(),
        estimatedDays: z.string(),
        isActive: z.boolean(),
        codSupported: z.boolean().optional(),
      }),
    )
    .optional(),
  aiPromptContext: z.string().max(2500).default(""),
  systemBlueprint: z.any().optional(),
  provisionedBy: z.string().max(120).default("Publisher HQ"),
  provisionedAt: z.string().optional(),
});

export async function GET() {
  const cache = getPublisherProvisionCache();
  const baseUrl = getClientApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/publisher/industry-provisioning?all=1`, {
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        provisions?: TenantIndustryProvisionRecord[];
      };
      if (Array.isArray(data.provisions)) {
        for (const item of data.provisions) {
          cache.set(item.id, { ...item, syncStatus: "synced_to_wacrm" });
        }
      }
    }
  } catch {
    // Use local cache when remote unreachable
  }

  const provisions = Array.from(cache.values()).sort((a, b) =>
    b.provisionedAt.localeCompare(a.provisionedAt),
  );
  return NextResponse.json({ ok: true, provisions });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = ProvisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Data provisioning template bidang usaha tidak valid.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const record: TenantIndustryProvisionRecord = {
    ...parsed.data,
    provisionedAt: parsed.data.provisionedAt || new Date().toISOString(),
    syncStatus: "saved_locally",
  };

  // Push to live WACRM Client API so the tenant receives their template immediately!
  const baseUrl = getClientApiBaseUrl();
  let syncStatus: "synced_to_wacrm" | "saved_locally" = "saved_locally";
  let syncMessage = "Tersimpan di Publisher HQ; akan disinkronkan saat WACRM online.";

  try {
    const res = await fetch(`${baseUrl}/api/publisher/industry-provisioning`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      syncStatus = "synced_to_wacrm";
      syncMessage = `Tersinkronisasi langsung ke WACRM (${baseUrl}). Template aktif otomatis di workspace pelanggan!`;
    } else {
      const errText = await res.text().catch(() => "");
      syncMessage = `Disimpan lokal Publisher HQ (WACRM HTTP ${res.status}${errText ? `: ${errText.slice(0, 80)}` : ""}).`;
    }
  } catch (err) {
    syncMessage = `Disimpan lokal Publisher HQ (${err instanceof Error ? err.message : "offline"}).`;
  }

  if (syncStatus !== "synced_to_wacrm") {
    return NextResponse.json({ ok: false, syncStatus, error: "Provisioning belum tersimpan di WACRM. Periksa koneksi dan coba lagi.", syncMessage }, { status: 502 });
  }

  const finalRecord: TenantIndustryProvisionRecord = {
    ...record,
    syncStatus,
    syncMessage,
  };
  getPublisherProvisionCache().set(finalRecord.id, finalRecord);

  // Autonomous Multi-Agent AI (AI Onboarding): immediately notify client's WhatsApp that their industry pack is active
  const autonomousWhatsapp = await handleAutonomousIndustryProvisioned(finalRecord).catch(
    () => null,
  );

  return NextResponse.json(
    { ok: true, provision: finalRecord, syncStatus, syncMessage, autonomousWhatsapp },
    { status: 201 },
  );
}
