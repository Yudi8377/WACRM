import { NextResponse } from "next/server";
import { z } from "zod";
import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";
import {
  findIndustryProvisionForTenant,
  listAllIndustryProvisions,
  upsertIndustryProvision,
} from "@/lib/industry-provisioning-store";
import { verifyPublisherSyncSecret } from "@/lib/publisher-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ProvisionPayloadSchema = z.object({
  id: z.string().min(3).max(120),
  tenantId: z.string().min(1).max(120),
  tenantEmail: z.string().email().optional(),
  companyName: z.string().max(180).optional(),
  templateId: z.string().min(2).max(120),
  templateCode: z.string().min(2).max(60),
  templateName: z.string().min(2).max(180),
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
  paymentRef: z.string().max(120).optional(),
  licenseKey: z.string().max(120).optional(),
  includedTools: z.array(z.string().max(160)).default([]),
  documentTemplates: z.array(z.string().max(160)).default([]),
  customCategories: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        groupCode: z.string().optional(),
        defaultRack: z.string().optional(),
        defaultUnit: z.string().optional(),
        defaultShelfLifeDays: z.number().optional(),
        requiresExpiry: z.boolean().optional(),
        badgeColorHex: z.string().optional(),
      }),
    )
    .optional(),
  customUnits: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
      }),
    )
    .optional(),
  aiPromptContext: z.string().max(2000).optional(),
  provisionedBy: z.string().max(120).default("Publisher HQ"),
  provisionedAt: z.string().optional(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isPublisher = verifyPublisherSyncSecret(request);

  if (isPublisher && url.searchParams.get("all") === "1") {
    const provisions = await listAllIndustryProvisions(250);
    return NextResponse.json({ ok: true, provisions });
  }

  const tenantId = url.searchParams.get("tenantId");
  const email = url.searchParams.get("email");
  const licenseKey = url.searchParams.get("licenseKey");

  if (!tenantId && !email && !licenseKey) {
    return NextResponse.json(
      { ok: false, error: "Sertakan tenantId, email, atau licenseKey." },
      { status: 400 },
    );
  }

  const pack = await findIndustryProvisionForTenant({ tenantId, email, licenseKey });
  return NextResponse.json({ ok: true, provisionedPack: pack });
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

  const saved = await upsertIndustryProvision({
    ...parsed.data,
    provisionedAt: parsed.data.provisionedAt || new Date().toISOString(),
  } as ProvisionedIndustryPack);

  return NextResponse.json({ ok: true, provisionedPack: saved }, { status: 201 });
}
