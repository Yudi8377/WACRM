import {
  buildNotificationLogEntry,
  generateWacrmClientMultiAgentReply,
  type ClientChatChannel,
  type ClientChatThread,
  type ClientLiveContext,
  type ClientNotificationType,
  type ClientWhatsappNotificationLog,
  type MultiAgentClientReplyResult,
  type PublisherWhatsappGatewayConfig,
} from "./publisher-client-ai-engine";
import { buildWhatsappDeepLink, normalizeWhatsappNumber, type PublisherAiAgentId } from "./publisher-ai-agents";
import type { EditionId } from "./publisher-types";
import { WACRM_APP_URL } from "@/lib/public-urls";

interface RemoteNeonTenant {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  city: string;
  businessSubSectorName?: string;
  editionId: EditionId;
  licenseStatus: string;
  trialEndsAt?: string | null;
  licenseKey?: string | null;
}

const gStore = globalThis as unknown as {
  __publisherClientChatThreads?: Map<string, ClientChatThread>;
  __publisherWaNotificationLogs?: ClientWhatsappNotificationLog[];
  __publisherWaAutoReplyGlobal?: boolean;
};

export function getClientChatStore(): Map<string, ClientChatThread> {
  if (!gStore.__publisherClientChatThreads) {
    gStore.__publisherClientChatThreads = new Map();
  }
  return gStore.__publisherClientChatThreads;
}

export function getNotificationLogStore(): ClientWhatsappNotificationLog[] {
  if (!gStore.__publisherWaNotificationLogs) {
    gStore.__publisherWaNotificationLogs = [];
  }
  return gStore.__publisherWaNotificationLogs;
}

export function isGlobalClientAutoReplyEnabled(): boolean {
  return gStore.__publisherWaAutoReplyGlobal ?? true;
}

export function setGlobalClientAutoReplyEnabled(enabled: boolean): void {
  gStore.__publisherWaAutoReplyGlobal = enabled;
}

function getClientApiBaseUrl(): string {
  return (
    process.env.WACRM_CLIENT_API_URL?.trim() ||
    WACRM_APP_URL
  ).replace(/\/$/, "");
}

function getSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") return configured && configured !== insecureDefault ? configured : "";
  return configured || insecureDefault;
}

/**
 * Fetches live registered tenants from WACRM Neon DB so Multi-Agent AI knows the
 * exact live edition, expiry date, and license key of any chatting client.
 */
export async function lookupLiveClientContext(match: {
  email?: string;
  whatsapp?: string;
  tenantId?: string;
}): Promise<ClientLiveContext | undefined> {
  const cleanEmail = match.email?.trim().toLowerCase() || "";
  const cleanPhone = normalizeWhatsappNumber(match.whatsapp || "");
  const cleanId = match.tenantId?.trim() || "";
  if (!cleanEmail && !cleanPhone && !cleanId) return undefined;

  try {
    const res = await fetch(`${getClientApiBaseUrl()}/api/publisher/tenants`, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { ok?: boolean; tenants?: RemoteNeonTenant[] };
    const list = Array.isArray(data.tenants) ? data.tenants : [];
    const found = list.find(
      (t) =>
        (cleanId && t.id === cleanId) ||
        (cleanEmail && t.email.trim().toLowerCase() === cleanEmail) ||
        (cleanPhone && normalizeWhatsappNumber(t.phone || "") === cleanPhone),
    );
    if (!found) return undefined;
    return {
      tenantId: found.id,
      clientName: found.fullName,
      companyName: found.businessName,
      email: found.email,
      whatsapp: found.phone,
      city: found.city,
      editionId: found.editionId,
      licenseStatus: found.licenseStatus,
      licenseKey: found.licenseKey ?? null,
      expiresAt: found.trialEndsAt ?? null,
      businessSubSectorName: found.businessSubSectorName,
    };
  } catch {
    return undefined;
  }
}

export interface ServerWhatsappSendResult {
  deliveryMode: ClientWhatsappNotificationLog["deliveryMode"];
  deliveryStatus: ClientWhatsappNotificationLog["deliveryStatus"];
  externalMessageId: string | null;
  whatsappUrl: string;
  errorDetail: string | null;
}

/**
 * Sends a WhatsApp text message via Meta Cloud API or Evolution API when credentials exist
 * (via environment variables OR Publisher HQ gateway settings), and gracefully falls back
 * to a verified `wa.me` deep-link queue when running in Rp 0 zero-gateway mode.
 */
export async function dispatchWhatsappTextServer(params: {
  to: string;
  text: string;
  gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
  fetcher?: typeof fetch;
}): Promise<ServerWhatsappSendResult> {
  const fetcher = params.fetcher ?? fetch;
  const normalizedPhone = normalizeWhatsappNumber(params.to);
  const whatsappUrl = buildWhatsappDeepLink(normalizedPhone || params.to, params.text);

  if (!normalizedPhone || normalizedPhone.length < 9) {
    return {
      deliveryMode: "whatsapp_deeplink",
      deliveryStatus: "failed",
      externalMessageId: null,
      whatsappUrl,
      errorDetail: "Nomor WhatsApp klien belum terisi atau tidak valid.",
    };
  }

  const provider = params.gatewayOverride?.provider ?? "auto";
  const metaToken =
    params.gatewayOverride?.metaAccessToken?.trim() ||
    process.env.PUBLISHER_WA_CLOUD_TOKEN?.trim() ||
    process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() ||
    "";
  const metaPhoneId =
    params.gatewayOverride?.metaPhoneNumberId?.trim() ||
    process.env.PUBLISHER_WA_PHONE_NUMBER_ID?.trim() ||
    process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    "";
  const metaVersion =
    params.gatewayOverride?.metaGraphVersion?.trim() ||
    process.env.META_GRAPH_API_VERSION?.trim() ||
    "v21.0";

  const evoUrl =
    params.gatewayOverride?.evolutionBaseUrl?.trim() ||
    process.env.PUBLISHER_EVOLUTION_BASE_URL?.trim() ||
    "";
  const evoKey =
    params.gatewayOverride?.evolutionApiKey?.trim() ||
    process.env.PUBLISHER_EVOLUTION_API_KEY?.trim() ||
    "";
  const evoInstance =
    params.gatewayOverride?.evolutionInstanceName?.trim() ||
    process.env.PUBLISHER_EVOLUTION_INSTANCE?.trim() ||
    "wacrm-publisher-hq";

  // 1. Try Meta WhatsApp Cloud API
  if (provider !== "evolution" && provider !== "deeplink_only" && metaToken.length >= 10 && /^\d{5,30}$/.test(metaPhoneId)) {
    try {
      const res = await fetcher(
        `https://graph.facebook.com/${metaVersion}/${metaPhoneId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${metaToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: normalizedPhone,
            type: "text",
            text: { preview_url: false, body: params.text.slice(0, 4096) },
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
      const data = (await res.json().catch(() => null)) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      } | null;
      if (res.ok && data?.messages?.[0]?.id) {
        return {
          deliveryMode: "meta_cloud_api",
          deliveryStatus: "sent_api",
          externalMessageId: data.messages[0].id,
          whatsappUrl,
          errorDetail: null,
        };
      }
      return {
        deliveryMode: "meta_cloud_api",
        deliveryStatus: "failed",
        externalMessageId: null,
        whatsappUrl,
        errorDetail: data?.error?.message || `Meta Cloud API HTTP ${res.status}`,
      };
    } catch {
      return {
        deliveryMode: "meta_cloud_api",
        deliveryStatus: "failed",
        externalMessageId: null,
        whatsappUrl,
        errorDetail: "Gagal terhubung ke Meta WhatsApp Cloud API.",
      };
    }
  }

  // 2. Try Evolution API
  if (provider !== "meta_cloud" && provider !== "deeplink_only" && evoUrl && evoKey.length >= 8 && evoInstance) {
    try {
      const endpoint = new URL(
        `/message/sendText/${encodeURIComponent(evoInstance)}`,
        evoUrl,
      ).toString();
      const res = await fetcher(endpoint, {
        method: "POST",
        headers: {
          apikey: evoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          number: normalizedPhone,
          text: params.text.slice(0, 4096),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => null)) as {
        key?: { id?: string };
        data?: { key?: { id?: string } };
      } | null;
      const extId = data?.key?.id || data?.data?.key?.id || `evo-${Date.now()}`;
      if (res.ok) {
        return {
          deliveryMode: "evolution_api",
          deliveryStatus: "sent_api",
          externalMessageId: extId,
          whatsappUrl,
          errorDetail: null,
        };
      }
      return {
        deliveryMode: "evolution_api",
        deliveryStatus: "failed",
        externalMessageId: null,
        whatsappUrl,
        errorDetail: `Evolution API HTTP ${res.status}`,
      };
    } catch {
      return {
        deliveryMode: "evolution_api",
        deliveryStatus: "failed",
        externalMessageId: null,
        whatsappUrl,
        errorDetail: "Gagal terhubung ke Evolution API.",
      };
    }
  }

  // 3. Zero-cost fallback: Verified WhatsApp Deep-Link queue (ready for 1-click WA send)
  return {
    deliveryMode: "whatsapp_deeplink",
    deliveryStatus: "queued_deeplink",
    externalMessageId: null,
    whatsappUrl,
    errorDetail: null,
  };
}

export function getActiveGatewayStatusSummary(): {
  metaConfigured: boolean;
  evolutionConfigured: boolean;
  activeMode: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink";
  globalAutoReplyEnabled: boolean;
} {
  const metaConfigured = Boolean(
    (process.env.PUBLISHER_WA_CLOUD_TOKEN || process.env.META_WHATSAPP_ACCESS_TOKEN) &&
      (process.env.PUBLISHER_WA_PHONE_NUMBER_ID || process.env.META_WHATSAPP_PHONE_NUMBER_ID),
  );
  const evolutionConfigured = Boolean(
    process.env.PUBLISHER_EVOLUTION_BASE_URL && process.env.PUBLISHER_EVOLUTION_API_KEY,
  );
  return {
    metaConfigured,
    evolutionConfigured,
    activeMode: metaConfigured
      ? "meta_cloud_api"
      : evolutionConfigured
        ? "evolution_api"
        : "whatsapp_deeplink",
    globalAutoReplyEnabled: isGlobalClientAutoReplyEnabled(),
  };
}

/**
 * Processes an inbound client chat message from ANY channel (WACRM Client App, WhatsApp Webhook,
 * Web Portal, or Publisher HQ Simulator), resolves live tenant context from Neon, generates an
 * instant Multi-Agent AI auto-reply, persists the thread, and optionally dispatches the reply back
 * to WhatsApp.
 */
export async function processInboundClientChat(input: {
  message: string;
  channel: ClientChatChannel;
  tenantId?: string;
  clientName?: string;
  companyName?: string;
  email?: string;
  whatsapp?: string;
  editionId?: EditionId;
  licenseStatus?: string;
  licenseKey?: string | null;
  expiresAt?: string | null;
  forceAutoReply?: boolean;
  sendReplyToWhatsapp?: boolean;
  gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
  fetcher?: typeof fetch;
}): Promise<{
  thread: ClientChatThread;
  aiReply: MultiAgentClientReplyResult | null;
  whatsappDelivery: ServerWhatsappSendResult | null;
}> {
  const now = new Date().toISOString();
  const remoteCtx = await lookupLiveClientContext({
    tenantId: input.tenantId,
    email: input.email,
    whatsapp: input.whatsapp,
  });

  const mergedCtx: ClientLiveContext = {
    tenantId: input.tenantId || remoteCtx?.tenantId,
    clientName: input.clientName || remoteCtx?.clientName || "Klien WACRM",
    companyName: input.companyName || remoteCtx?.companyName || "Workspace Klien",
    email: (input.email || remoteCtx?.email || "").trim().toLowerCase(),
    whatsapp: input.whatsapp || remoteCtx?.whatsapp || "",
    city: remoteCtx?.city,
    editionId: input.editionId || remoteCtx?.editionId || "starter",
    licenseStatus: input.licenseStatus || remoteCtx?.licenseStatus || "active",
    licenseKey: input.licenseKey !== undefined ? input.licenseKey : (remoteCtx?.licenseKey ?? null),
    expiresAt: input.expiresAt !== undefined ? input.expiresAt : (remoteCtx?.expiresAt ?? null),
    businessSubSectorName: remoteCtx?.businessSubSectorName,
  };

  const threadKey =
    mergedCtx.email ||
    normalizeWhatsappNumber(mergedCtx.whatsapp || "") ||
    mergedCtx.tenantId ||
    `guest-${Date.now()}`;
  const store = getClientChatStore();
  const existing = store.get(threadKey);

  const clientMsg = {
    id: `cmsg-${Date.now()}-u`,
    sender: "client" as const,
    direction: "inbound" as const,
    text: input.message.trim(),
    timestamp: now,
  };

  const autoReplyAllowed =
    input.forceAutoReply ??
    (isGlobalClientAutoReplyEnabled() && (existing ? existing.autoReplyEnabled : true));

  let aiReply: MultiAgentClientReplyResult | null = null;
  let whatsappDelivery: ServerWhatsappSendResult | null = null;
  const nextMessages = [...(existing?.messages ?? []), clientMsg];

  if (autoReplyAllowed) {
    aiReply = generateWacrmClientMultiAgentReply(input.message, mergedCtx);
    let deliveredViaWhatsapp = false;
    // Autonomous Zero-Click Outbound Reply: automatically dispatches back to WhatsApp whenever a phone exists
    // unless caller explicitly opted out with sendReplyToWhatsapp === false.
    const shouldDispatchWa = input.sendReplyToWhatsapp !== false && Boolean(mergedCtx.whatsapp);
    if (shouldDispatchWa) {
      whatsappDelivery = await dispatchWhatsappTextServer({
        to: mergedCtx.whatsapp || "",
        text: aiReply.reply,
        gatewayOverride: input.gatewayOverride,
        fetcher: input.fetcher,
      });
      deliveredViaWhatsapp = whatsappDelivery.deliveryStatus === "sent_api";
    }
    nextMessages.push({
      id: `cmsg-${Date.now()}-ai`,
      sender: "ai_agent",
      direction: "outbound_autonomous",
      agentId: aiReply.agentId,
      agentName: aiReply.agentName,
      intent: aiReply.intent,
      text: aiReply.reply,
      timestamp: new Date().toISOString(),
      deliveredViaWhatsapp,
    });
  }

  const thread: ClientChatThread = {
    id: existing?.id ?? `cthread-${threadKey.replace(/[^a-z0-9]/gi, "").slice(0, 24) || Date.now()}`,
    tenantId: mergedCtx.tenantId,
    clientName: mergedCtx.clientName || "Klien WACRM",
    companyName: mergedCtx.companyName || "Workspace Klien",
    email: mergedCtx.email || "",
    whatsapp: mergedCtx.whatsapp || "",
    editionId: mergedCtx.editionId || "starter",
    licenseStatus: mergedCtx.licenseStatus || "active",
    licenseKey: mergedCtx.licenseKey ?? null,
    expiresAt: mergedCtx.expiresAt ?? null,
    channel: input.channel,
    autoReplyEnabled: existing?.autoReplyEnabled ?? true,
    status: aiReply?.needsHumanEscalation
      ? "needs_human"
      : autoReplyAllowed
        ? "ai_handled"
        : "needs_human",
    escalationCategory: aiReply?.needsHumanEscalation
      ? (aiReply.escalationCategory ?? "explicit_owner_escalation")
      : null,
    escalationReason: aiReply?.needsHumanEscalation
      ? (aiReply.escalationReason ?? "Memerlukan keputusan langsung Admin Publisher HQ.")
      : null,
    autonomousInboundCount: (existing?.autonomousInboundCount ?? 0) + (autoReplyAllowed ? 1 : 0),
    autonomousOutboundCount: existing?.autonomousOutboundCount ?? 0,
    unreadCount: aiReply?.needsHumanEscalation ? (existing?.unreadCount ?? 0) + 1 : 0,
    lastAgentName: aiReply?.agentName ?? existing?.lastAgentName ?? "Menunggu Admin HQ",
    messages: nextMessages.slice(-80),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  store.set(threadKey, thread);
  return { thread, aiReply, whatsappDelivery };
}

/**
 * Mirrors EVERY autonomous outbound message (welcome, expiry alerts, license/status changes,
 * profile updates, industry provisioning, billing reminders) straight into the unified
 * `ClientChatThread` stream so Publisher HQ `Auto-Reply Chat Klien 24/7` displays BOTH
 * autonomous inbound replies AND autonomous outbound client chats in one zero-click timeline.
 */
export function recordAutonomousOutboundToClientThread(input: {
  messageId?: string;
  tenantId?: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  editionId?: EditionId;
  licenseStatus?: string;
  type: ClientNotificationType;
  message: string;
  agentId: PublisherAiAgentId;
  agentName: string;
  deliveredViaWhatsapp: boolean;
  timestamp?: string;
}): ClientChatThread {
  const now = input.timestamp || new Date().toISOString();
  const cleanEmail = (input.email || "").trim().toLowerCase();
  const cleanPhone = normalizeWhatsappNumber(input.whatsapp || "");
  const threadKey = cleanEmail || cleanPhone || input.tenantId || `out-${Date.now()}`;
  const store = getClientChatStore();
  const existing = store.get(threadKey);

  const msgId = input.messageId || `cmsg-${Date.now()}-autoout`;
  if (existing && existing.messages.some((m) => m.id === msgId)) {
    return existing;
  }

  const outboundMsg = {
    id: msgId,
    sender: "ai_agent" as const,
    direction: "outbound_autonomous" as const,
    agentId: input.agentId,
    agentName: input.agentName,
    intent: input.type,
    text: input.message,
    timestamp: now,
    deliveredViaWhatsapp: input.deliveredViaWhatsapp,
  };

  const thread: ClientChatThread = {
    id:
      existing?.id ??
      `cthread-${threadKey.replace(/[^a-z0-9]/gi, "").slice(0, 24) || Date.now()}`,
    tenantId: input.tenantId ?? existing?.tenantId,
    clientName: input.clientName || existing?.clientName || "Klien WACRM",
    companyName: input.companyName || existing?.companyName || "Workspace Klien",
    email: cleanEmail || existing?.email || "",
    whatsapp: input.whatsapp || existing?.whatsapp || "",
    editionId: input.editionId ?? existing?.editionId ?? "starter",
    licenseStatus: input.licenseStatus ?? existing?.licenseStatus ?? "active",
    licenseKey: existing?.licenseKey ?? null,
    expiresAt: existing?.expiresAt ?? null,
    channel: existing?.channel ?? "whatsapp",
    autoReplyEnabled: existing?.autoReplyEnabled ?? true,
    status: existing?.status === "needs_human" ? "needs_human" : "ai_handled",
    escalationCategory: existing?.escalationCategory ?? null,
    escalationReason: existing?.escalationReason ?? null,
    autonomousInboundCount: existing?.autonomousInboundCount ?? 0,
    autonomousOutboundCount: (existing?.autonomousOutboundCount ?? 0) + 1,
    unreadCount: existing?.unreadCount ?? 0,
    lastAgentName: input.agentName,
    messages: [...(existing?.messages ?? []), outboundMsg].slice(-80),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  store.set(threadKey, thread);
  return thread;
}

export function recordServerNotificationLog(input: {
  tenantId: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  type: ClientNotificationType;
  title: string;
  message: string;
  agentId: PublisherAiAgentId;
  agentName: string;
  result: ServerWhatsappSendResult;
  dedupeKey?: string;
}): ClientWhatsappNotificationLog {
  const entry = buildNotificationLogEntry({
    tenantId: input.tenantId,
    clientName: input.clientName,
    companyName: input.companyName,
    email: input.email,
    whatsapp: input.whatsapp,
    type: input.type,
    title: input.title,
    message: input.message,
    agentId: input.agentId,
    agentName: input.agentName,
    deliveryMode: input.result.deliveryMode,
    deliveryStatus: input.result.deliveryStatus,
    externalMessageId: input.result.externalMessageId,
    errorDetail: input.result.errorDetail,
    dedupeKey: input.dedupeKey,
  });
  const logs = getNotificationLogStore();
  logs.unshift(entry);
  if (logs.length > 200) logs.length = 200;

  // Mirror autonomous outbound message into the client's unified Auto-Reply Chat Klien 24/7 thread!
  recordAutonomousOutboundToClientThread({
    messageId: `neon-log-${entry.id}`,
    tenantId: input.tenantId,
    clientName: input.clientName,
    companyName: input.companyName,
    email: input.email,
    whatsapp: input.whatsapp,
    type: input.type,
    message: input.message,
    agentId: input.agentId,
    agentName: input.agentName,
    deliveredViaWhatsapp: input.result.deliveryStatus === "sent_api",
  });

  return entry;
}
