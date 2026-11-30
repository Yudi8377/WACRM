import { NextResponse } from "next/server";
import { z } from "zod";
import {
  dispatchWhatsappTextServer,
  getActiveGatewayStatusSummary,
  getClientChatStore,
  isGlobalClientAutoReplyEnabled,
  processInboundClientChat,
  setGlobalClientAutoReplyEnabled,
} from "@/lib/publisher-whatsapp-server";
import { hydrateAutonomousStateFromNeon } from "@/lib/publisher-autonomous-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Publisher-Sync-Secret",
};

const postSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  channel: z.enum(["whatsapp", "client_app", "web_portal", "publisher_hq"]).default("client_app"),
  tenantId: z.string().trim().max(120).optional(),
  clientName: z.string().trim().max(160).optional(),
  companyName: z.string().trim().max(200).optional(),
  email: z.string().trim().max(200).optional(),
  whatsapp: z.string().trim().max(40).optional(),
  editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]).optional(),
  licenseStatus: z.string().trim().max(40).optional(),
  licenseKey: z.string().trim().max(120).nullable().optional(),
  expiresAt: z.string().trim().max(60).nullable().optional(),
  forceAutoReply: z.boolean().optional(),
  sendReplyToWhatsapp: z.boolean().optional(),
});

const patchSchema = z.object({
  action: z.enum([
    "admin_reply",
    "approve_credential_decision",
    "toggle_thread_auto_reply",
    "toggle_global_auto_reply",
    "mark_resolved",
  ]),
  threadId: z.string().trim().optional(),
  email: z.string().trim().optional(),
  message: z.string().trim().max(3000).optional(),
  enabled: z.boolean().optional(),
  sendToWhatsapp: z.boolean().optional(),
  gatewayOverride: z
    .object({
      provider: z.enum(["auto", "meta_cloud", "evolution", "deeplink_only"]).optional(),
      metaPhoneNumberId: z.string().optional(),
      metaAccessToken: z.string().optional(),
      metaGraphVersion: z.string().optional(),
      evolutionBaseUrl: z.string().optional(),
      evolutionApiKey: z.string().optional(),
      evolutionInstanceName: z.string().optional(),
    })
    .optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/client-chat
 * Returns all active client chat threads + global Multi-Agent Auto-Reply & WhatsApp Gateway status.
 */
export async function GET(request: Request) {
  await hydrateAutonomousStateFromNeon().catch(() => undefined);
  const url = new URL(request.url);
  const filterEmail = url.searchParams.get("email")?.trim().toLowerCase() || "";
  const store = getClientChatStore();
  let threads = Array.from(store.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  if (filterEmail) {
    threads = threads.filter((t) => t.email.toLowerCase() === filterEmail);
  }
  const credentialPendingCount = threads.filter((t) => t.status === "needs_human").length;
  const autonomousHandledCount = threads.filter((t) => t.status === "ai_handled").length;
  const totalAutonomousInbound = threads.reduce(
    (sum, t) => sum + (t.autonomousInboundCount ?? 0),
    0,
  );
  const totalAutonomousOutbound = threads.reduce(
    (sum, t) => sum + (t.autonomousOutboundCount ?? 0),
    0,
  );

  return NextResponse.json(
    {
      ok: true,
      count: threads.length,
      credentialPendingCount,
      autonomousHandledCount,
      totalAutonomousInbound,
      totalAutonomousOutbound,
      globalAutoReplyEnabled: isGlobalClientAutoReplyEnabled(),
      gateway: getActiveGatewayStatusSummary(),
      threads,
    },
    { headers: CORS_HEADERS },
  );
}

/**
 * POST /api/client-chat
 * Receives an inbound message from a WACRM client (Client App, Web Portal, or WhatsApp),
 * resolves live tenant data from Neon, and triggers instant Multi-Agent AI auto-reply.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload chat klien tidak valid." },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const result = await processInboundClientChat(parsed.data);
  return NextResponse.json(
    {
      ok: true,
      thread: result.thread,
      aiReply: result.aiReply,
      whatsappDelivery: result.whatsappDelivery,
    },
    { status: 201, headers: CORS_HEADERS },
  );
}

/**
 * PATCH /api/client-chat
 * Allows Publisher HQ Admin to reply manually (and optionally send via WA),
 * mark threads resolved, or toggle per-thread / global Auto-Reply 24/7.
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload aksi chat tidak valid." },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const d = parsed.data;
  if (d.action === "toggle_global_auto_reply") {
    const nextEnabled = Boolean(d.enabled);
    setGlobalClientAutoReplyEnabled(nextEnabled);
    return NextResponse.json(
      { ok: true, globalAutoReplyEnabled: nextEnabled },
      { headers: CORS_HEADERS },
    );
  }

  const store = getClientChatStore();
  let foundKey: string | null = null;
  for (const [key, t] of store.entries()) {
    if (
      (d.threadId && t.id === d.threadId) ||
      (d.email && t.email.toLowerCase() === d.email.toLowerCase())
    ) {
      foundKey = key;
      break;
    }
  }

  if (!foundKey) {
    return NextResponse.json(
      { ok: false, error: "Thread percakapan klien tidak ditemukan." },
      { status: 404, headers: CORS_HEADERS },
    );
  }

  const thread = store.get(foundKey)!;
  const now = new Date().toISOString();

  if (d.action === "toggle_thread_auto_reply") {
    const updated = { ...thread, autoReplyEnabled: Boolean(d.enabled), updatedAt: now };
    store.set(foundKey, updated);
    return NextResponse.json({ ok: true, thread: updated }, { headers: CORS_HEADERS });
  }

  if (d.action === "mark_resolved" || d.action === "approve_credential_decision") {
    const decisionNote =
      d.message?.trim() ||
      (d.action === "approve_credential_decision"
        ? "Keputusan kredensial telah diverifikasi & diputuskan oleh Admin Publisher HQ. Mode Auto-Reply Otonom 24/7 kembali aktif penuh."
        : "");
    let whatsappDelivery = null;
    if (d.action === "approve_credential_decision" && d.sendToWhatsapp !== false && thread.whatsapp && decisionNote) {
      whatsappDelivery = await dispatchWhatsappTextServer({
        to: thread.whatsapp,
        text: decisionNote,
        gatewayOverride: d.gatewayOverride,
      });
    }
    const updated = {
      ...thread,
      status: d.action === "mark_resolved" ? ("resolved" as const) : ("ai_handled" as const),
      escalationCategory: null,
      escalationReason: null,
      autoReplyEnabled: true,
      unreadCount: 0,
      lastAgentName:
        d.action === "approve_credential_decision"
          ? "Keputusan Admin Selesai · AI Otonom Aktif"
          : thread.lastAgentName,
      updatedAt: now,
      messages: decisionNote
        ? [
            ...thread.messages,
            {
              id: `cmsg-${Date.now()}-adm-dec`,
              sender: "publisher_admin" as const,
              direction: "outbound_admin" as const,
              agentName: "Admin Publisher HQ (Keputusan Kredensial)",
              text: decisionNote,
              timestamp: now,
              deliveredViaWhatsapp: whatsappDelivery?.deliveryStatus === "sent_api",
            },
          ]
        : thread.messages,
    };
    store.set(foundKey, updated);
    return NextResponse.json({ ok: true, thread: updated, whatsappDelivery }, { headers: CORS_HEADERS });
  }

  if (d.action === "admin_reply" && d.message) {
    let whatsappDelivery = null;
    if (d.sendToWhatsapp && thread.whatsapp) {
      whatsappDelivery = await dispatchWhatsappTextServer({
        to: thread.whatsapp,
        text: d.message,
        gatewayOverride: d.gatewayOverride,
      });
    }
    const updated = {
      ...thread,
      status: "ai_handled" as const,
      escalationCategory: null,
      escalationReason: null,
      unreadCount: 0,
      lastAgentName: "Admin Publisher HQ",
      updatedAt: now,
      messages: [
        ...thread.messages,
        {
          id: `cmsg-${Date.now()}-adm`,
          sender: "publisher_admin" as const,
          direction: "outbound_admin" as const,
          agentName: "Admin Publisher HQ",
          text: d.message,
          timestamp: now,
          deliveredViaWhatsapp: whatsappDelivery?.deliveryStatus === "sent_api",
        },
      ],
    };
    store.set(foundKey, updated);
    return NextResponse.json(
      { ok: true, thread: updated, whatsappDelivery },
      { headers: CORS_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: false, error: "Aksi tidak dikenali." },
    { status: 400, headers: CORS_HEADERS },
  );
}
