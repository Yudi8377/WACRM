import { NextResponse } from "next/server";
import { processInboundClientChat } from "@/lib/publisher-whatsapp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ExtractedInboundWaMessage {
  fromPhone: string;
  senderName?: string;
  text: string;
  provider: "meta_cloud" | "evolution";
}

/**
 * Extracts inbound WhatsApp messages from EITHER Meta WhatsApp Cloud API webhook payload
 * OR Evolution API (`messages.upsert`) webhook payload.
 */
function extractInboundWhatsappMessages(payload: unknown): ExtractedInboundWaMessage[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const results: ExtractedInboundWaMessage[] = [];

  // 1. Meta WhatsApp Cloud API format: { entry: [{ changes: [{ value: { messages, contacts } }] }] }
  if (Array.isArray(root.entry)) {
    for (const entry of root.entry) {
      const changes = (entry as { changes?: unknown[] })?.changes;
      if (!Array.isArray(changes)) continue;
      for (const ch of changes) {
        const val = (ch as { value?: Record<string, unknown> })?.value;
        if (!val || !Array.isArray(val.messages)) continue;
        const contacts = Array.isArray(val.contacts)
          ? (val.contacts as Array<{ wa_id?: string; profile?: { name?: string } }>)
          : [];
        for (const msg of val.messages as Array<{
          from?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
        }>) {
          const fromPhone = typeof msg.from === "string" ? msg.from : "";
          const text =
            msg.text?.body ||
            msg.button?.text ||
            msg.interactive?.button_reply?.title ||
            msg.interactive?.list_reply?.title ||
            "";
          if (!fromPhone || !text.trim()) continue;
          const contact = contacts.find((c) => c.wa_id === fromPhone);
          results.push({
            fromPhone,
            senderName: contact?.profile?.name,
            text: text.trim(),
            provider: "meta_cloud",
          });
        }
      }
    }
    return results;
  }

  // 2. Evolution API format: { event: "messages.upsert", data: { key: { remoteJid, fromMe }, pushName, message: { conversation | extendedTextMessage } } }
  const data = (root.data ?? root) as {
    key?: { remoteJid?: string; fromMe?: boolean };
    pushName?: string;
    message?: { conversation?: string; extendedTextMessage?: { text?: string } };
  };
  if (data?.key?.remoteJid && !data.key.fromMe) {
    const rawJid = data.key.remoteJid;
    if (!rawJid.endsWith("@g.us")) {
      const fromPhone = rawJid.replace(/@s\.whatsapp\.net$/i, "").replace(/\D/g, "");
      const text =
        data.message?.conversation ||
        data.message?.extendedTextMessage?.text ||
        "";
      if (fromPhone && text.trim()) {
        results.push({
          fromPhone,
          senderName: data.pushName,
          text: text.trim(),
          provider: "evolution",
        });
      }
    }
  }

  return results;
}

/**
 * GET /api/whatsapp/webhook
 * Official Meta WhatsApp Cloud API webhook verification handshake.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const expectedToken =
    process.env.PUBLISHER_WA_VERIFY_TOKEN?.trim() ||
    process.env.META_WHATSAPP_VERIFY_TOKEN?.trim() ||
    "wacrm-publisher-hq-wa-verify-2026";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "content-type": "text/plain" },
    });
  }

  return NextResponse.json({
    ok: true,
    service: "wacrm-publisher-hq-whatsapp-auto-reply-webhook",
    providers: ["meta_whatsapp_cloud_api", "evolution_api"],
    instructions:
      "Pasang URL ini di Meta App Dashboard (Webhooks → WhatsApp) atau Evolution API (messages.upsert) untuk mengaktifkan Auto-Reply Multi-Agent AI 24/7.",
  });
}

/**
 * POST /api/whatsapp/webhook
 * Receives inbound client WhatsApp messages, identifies the live Neon tenant by phone number,
 * replies automatically with WACRM Multi-Agent AI, logs into Publisher HQ Inbox, AND sends
 * the reply straight back to the client's WhatsApp.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const inboundList = extractInboundWhatsappMessages(body);

  if (inboundList.length === 0) {
    return NextResponse.json({ ok: true, processed: 0 });
  }

  const processedResults = [];
  for (const inbound of inboundList) {
    const res = await processInboundClientChat({
      message: inbound.text,
      channel: "whatsapp",
      clientName: inbound.senderName,
      whatsapp: inbound.fromPhone,
      sendReplyToWhatsapp: true,
    });
    processedResults.push({
      fromPhone: inbound.fromPhone,
      provider: inbound.provider,
      threadId: res.thread.id,
      agentName: res.aiReply?.agentName ?? null,
      intent: res.aiReply?.intent ?? null,
      deliveryStatus: res.whatsappDelivery?.deliveryStatus ?? "auto_reply_paused",
    });
  }

  return NextResponse.json({
    ok: true,
    processed: processedResults.length,
    results: processedResults,
  });
}
