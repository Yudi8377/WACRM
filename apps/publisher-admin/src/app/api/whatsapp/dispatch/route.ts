import { NextResponse } from "next/server";
import { z } from "zod";
import {
  composeClientRightsWhatsappMessage,
  type ClientNotificationType,
} from "@/lib/publisher-client-ai-engine";
import {
  getAutonomousPolicy,
  getLastAutonomousPatrol,
  hydrateAutonomousStateFromNeon,
} from "@/lib/publisher-autonomous-engine";
import {
  dispatchWhatsappTextServer,
  getActiveGatewayStatusSummary,
  getNotificationLogStore,
  recordServerNotificationLog,
} from "@/lib/publisher-whatsapp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gatewayOverrideSchema = z
  .object({
    provider: z.enum(["auto", "meta_cloud", "evolution", "deeplink_only"]).optional(),
    metaPhoneNumberId: z.string().optional(),
    metaAccessToken: z.string().optional(),
    metaGraphVersion: z.string().optional(),
    evolutionBaseUrl: z.string().optional(),
    evolutionApiKey: z.string().optional(),
    evolutionInstanceName: z.string().optional(),
  })
  .optional();

const itemSchema = z.object({
  tenantId: z.string().trim().min(1),
  clientName: z.string().trim().min(1),
  companyName: z.string().trim().min(1),
  email: z.string().trim().default(""),
  whatsapp: z.string().trim().min(6),
  type: z.enum([
    "license_expiry_warning",
    "license_status_change",
    "profile_data_change",
    "industry_pack_provisioned",
    "billing_invoice_notice",
    "client_rights_welcome",
    "system_update_notice",
  ]),
  editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]).optional(),
  licenseKey: z.string().nullable().optional(),
  licenseStatus: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
  daysRemaining: z.number().nullable().optional(),
  changedFieldsSummary: z.string().optional(),
  provisionedSectorName: z.string().optional(),
  invoiceNumber: z.string().optional(),
  amountIdr: z.number().optional(),
  customNote: z.string().optional(),
  customMessageOverride: z.string().trim().max(4000).optional(),
  dedupeKey: z.string().trim().max(200).optional(),
});

const requestSchema = z.object({
  items: z.array(itemSchema).min(1).max(100),
  gatewayOverride: gatewayOverrideSchema,
});

/**
 * GET /api/whatsapp/dispatch
 * Returns WhatsApp notification delivery logs and current gateway readiness status.
 */
export async function GET() {
  await hydrateAutonomousStateFromNeon();
  return NextResponse.json({
    ok: true,
    gateway: getActiveGatewayStatusSummary(),
    autonomousPolicy: getAutonomousPolicy(),
    lastPatrol: getLastAutonomousPatrol(),
    logs: getNotificationLogStore(),
  });
}

/**
 * POST /api/whatsapp/dispatch
 * Dispatches one or more Multi-Agent AI Client Rights & Expiry WhatsApp notifications
 * (via Meta Cloud API / Evolution API automatically when configured, or verified `wa.me` queue).
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  // Support both single-object payload and `{ items: [...] }` batch payload
  const normalizedBody =
    body && typeof body === "object" && !Array.isArray((body as { items?: unknown }).items)
      ? { items: [body], gatewayOverride: (body as { gatewayOverride?: unknown }).gatewayOverride }
      : body;

  const parsed = requestSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload notifikasi WhatsApp klien tidak valid." },
      { status: 400 },
    );
  }

  const results = [];
  for (const item of parsed.data.items) {
    const composed = composeClientRightsWhatsappMessage({
      type: item.type as ClientNotificationType,
      clientName: item.clientName,
      companyName: item.companyName,
      editionId: item.editionId,
      licenseKey: item.licenseKey,
      licenseStatus: item.licenseStatus,
      expiresAt: item.expiresAt,
      daysRemaining: item.daysRemaining,
      changedFieldsSummary: item.changedFieldsSummary,
      provisionedSectorName: item.provisionedSectorName,
      invoiceNumber: item.invoiceNumber,
      amountIdr: item.amountIdr,
      customNote: item.customNote,
    });

    const finalMessage = item.customMessageOverride?.trim() || composed.message;
    const sendResult = await dispatchWhatsappTextServer({
      to: item.whatsapp,
      text: finalMessage,
      gatewayOverride: parsed.data.gatewayOverride,
    });

    const logEntry = recordServerNotificationLog({
      tenantId: item.tenantId,
      clientName: item.clientName,
      companyName: item.companyName,
      email: item.email,
      whatsapp: item.whatsapp,
      type: item.type,
      title: composed.title,
      message: finalMessage,
      agentId: composed.agentId,
      agentName: composed.agentName,
      result: sendResult,
      dedupeKey: item.dedupeKey,
    });

    results.push(logEntry);
  }

  const sentApiCount = results.filter((r) => r.deliveryStatus === "sent_api").length;
  const queuedDeeplinkCount = results.filter((r) => r.deliveryStatus === "queued_deeplink").length;

  return NextResponse.json({
    ok: true,
    dispatchedCount: results.length,
    sentApiCount,
    queuedDeeplinkCount,
    gateway: getActiveGatewayStatusSummary(),
    logs: results,
  });
}
