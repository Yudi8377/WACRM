import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import { buildDefaultAiAgents, orchestrateMultiAgentReply } from "@/lib/ai-agents";
import { decryptConnectorToken } from "@/lib/connectors/token-crypto";
import { sendWhatsAppText } from "@/lib/connectors/whatsapp-cloud";
import { sendEvolutionText } from "@/lib/connectors/evolution-api";

export interface ExtractedInboundMessage {
  provider: "meta" | "evolution";
  accountId: string;
  externalMessageId: string;
  senderPhone: string;
  senderName: string;
  bodyText: string;
  timestampIso: string;
}

export interface AutonomousWebhookRunSummary {
  processed: number;
  inboundMessages: number;
  autonomousRepliesSent: number;
  escalatedToHuman: number;
  ignored: number;
  failed: number;
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("0") && digits.length >= 9) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Pure parser that extracts inbound text messages from both Meta WhatsApp Cloud API
 * and Evolution API webhook payloads while ignoring delivery echoes & outbound messages.
 */
export function extractInboundWhatsAppMessages(
  payload: unknown,
  fallbackAccountId?: string | null,
): ExtractedInboundMessage[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const results: ExtractedInboundMessage[] = [];

  // 1. Meta WhatsApp Cloud API shape
  if (Array.isArray(root.entry)) {
    for (const entry of root.entry) {
      if (!entry || typeof entry !== "object") continue;
      const changes = (entry as Record<string, unknown>).changes;
      if (!Array.isArray(changes)) continue;

      for (const change of changes) {
        if (!change || typeof change !== "object") continue;
        const value = (change as Record<string, unknown>).value;
        if (!value || typeof value !== "object") continue;
        const val = value as Record<string, unknown>;
        const metadata = (val.metadata as Record<string, unknown> | undefined) ?? {};
        const phoneNumberId =
          typeof metadata.phone_number_id === "string"
            ? metadata.phone_number_id
            : fallbackAccountId ?? "";

        const contactNameMap = new Map<string, string>();
        if (Array.isArray(val.contacts)) {
          for (const c of val.contacts) {
            if (!c || typeof c !== "object") continue;
            const cObj = c as Record<string, unknown>;
            const waId = typeof cObj.wa_id === "string" ? normalizePhoneDigits(cObj.wa_id) : "";
            const profile = cObj.profile as Record<string, unknown> | undefined;
            const name = typeof profile?.name === "string" ? profile.name.trim() : "";
            if (waId && name) contactNameMap.set(waId, name);
          }
        }

        if (!Array.isArray(val.messages)) continue;
        for (const msg of val.messages) {
          if (!msg || typeof msg !== "object") continue;
          const m = msg as Record<string, unknown>;
          const from = typeof m.from === "string" ? normalizePhoneDigits(m.from) : "";
          const msgId = typeof m.id === "string" ? m.id : "";
          const type = typeof m.type === "string" ? m.type : "";
          if (!from || !msgId) continue;

          let bodyText = "";
          if (type === "text" && m.text && typeof m.text === "object") {
            bodyText = String((m.text as Record<string, unknown>).body ?? "").trim();
          } else if (type === "button" && m.button && typeof m.button === "object") {
            bodyText = String((m.button as Record<string, unknown>).text ?? "").trim();
          } else if (type === "interactive" && m.interactive && typeof m.interactive === "object") {
            const inter = m.interactive as Record<string, unknown>;
            const br = inter.button_reply as Record<string, unknown> | undefined;
            const lr = inter.list_reply as Record<string, unknown> | undefined;
            bodyText = String(br?.title ?? lr?.title ?? "").trim();
          }

          if (!bodyText) continue;
          const tsSec = typeof m.timestamp === "string" ? Number(m.timestamp) : NaN;
          const timestampIso = Number.isFinite(tsSec)
            ? new Date(tsSec * 1000).toISOString()
            : new Date().toISOString();

          results.push({
            provider: "meta",
            accountId: phoneNumberId,
            externalMessageId: msgId,
            senderPhone: from,
            senderName: contactNameMap.get(from) || `Pelanggan ${from.slice(-4)}`,
            bodyText,
            timestampIso,
          });
        }
      }
    }
    return results;
  }

  // 2. Evolution API shape
  const evoData = (root.data as Record<string, unknown> | undefined) ?? undefined;
  const evoKey = (evoData?.key as Record<string, unknown> | undefined) ?? undefined;
  if (evoData && evoKey) {
    // Never auto-reply to our own outbound echoes
    if (evoKey.fromMe === true) return [];
    const remoteJid = typeof evoKey.remoteJid === "string" ? evoKey.remoteJid : "";
    if (!remoteJid || remoteJid.endsWith("@g.us")) return []; // ignore group chats

    const senderPhone = normalizePhoneDigits(remoteJid.split("@")[0] ?? "");
    const externalMessageId =
      typeof evoKey.id === "string" && evoKey.id.trim()
        ? evoKey.id.trim()
        : `evo_${Date.now()}_${senderPhone}`;
    const msgObj = (evoData.message as Record<string, unknown> | undefined) ?? {};
    const extended = msgObj.extendedTextMessage as Record<string, unknown> | undefined;
    const bodyText = String(msgObj.conversation ?? extended?.text ?? "").trim();
    if (!senderPhone || !bodyText) return [];

    const instanceName =
      typeof root.instance === "string"
        ? root.instance
        : typeof root.instanceName === "string"
          ? root.instanceName
          : fallbackAccountId ?? "";
    const pushName =
      typeof evoData.pushName === "string" && evoData.pushName.trim()
        ? evoData.pushName.trim()
        : `Pelanggan ${senderPhone.slice(-4)}`;

    results.push({
      provider: "evolution",
      accountId: instanceName,
      externalMessageId,
      senderPhone,
      senderName: pushName,
      bodyText,
      timestampIso: new Date().toISOString(),
    });
  }

  return results;
}

/**
 * Processes verified inbound webhooks in `webhook_inbox` autonomously 24/7:
 * 1. Persists inbound contact/conversation/message rows.
 * 2. Runs WACRM Multi-Agent AI (`orchestrateMultiAgentReply`).
 * 3. Respects strict Human Credential Escalation Guard:
 *    - Credential / refund / bank / contract / fraud -> marks `perlu-admin`, sends polite hold notice, NEVER decides unilaterally.
 *    - All routine inbound chats -> generates & dispatches outbound WhatsApp reply immediately with ZERO human clicks!
 */
export async function processPendingWebhooksAutonomously(
  limit = 20,
): Promise<AutonomousWebhookRunSummary> {
  const summary: AutonomousWebhookRunSummary = {
    processed: 0,
    inboundMessages: 0,
    autonomousRepliesSent: 0,
    escalatedToHuman: 0,
    ignored: 0,
    failed: 0,
  };

  if (!isDatabaseConfigured()) return summary;

  const pool = getDbPool();
  const safeLimit = Math.max(1, Math.min(50, limit));

  let inboxRows: Array<{
    id: string;
    provider: string;
    provider_account_id: string | null;
    payload: unknown;
  }> = [];

  try {
    const claimed = await pool.query<{
      id: string;
      provider: string;
      provider_account_id: string | null;
      payload: unknown;
    }>(
      `UPDATE webhook_inbox
          SET processing_status = 'processing',
              attempt_count = attempt_count + 1
        WHERE id IN (
          SELECT id
            FROM webhook_inbox
           WHERE signature_verified = true
             AND processing_status IN ('received', 'retry')
           ORDER BY received_at ASC
           LIMIT $1
        )
      RETURNING id, provider, provider_account_id, payload`,
      [safeLimit],
    );
    inboxRows = claimed.rows;
  } catch {
    return summary;
  }

  for (const row of inboxRows) {
    try {
      const inboundList = extractInboundWhatsAppMessages(row.payload, row.provider_account_id);
      if (inboundList.length === 0) {
        await pool.query(
          `UPDATE webhook_inbox
              SET processing_status = 'ignored', processed_at = now()
            WHERE id = $1::uuid`,
          [row.id],
        );
        summary.ignored += 1;
        continue;
      }

      for (const msg of inboundList) {
        summary.inboundMessages += 1;
        if (!msg.accountId) continue;

        const connRes = await pool.query<{
          id: string;
          tenant_id: string;
          display_name: string;
          external_account_id: string;
          token_ciphertext: string | null;
          token_nonce: string | null;
          token_key_version: number | null;
          metadata: Record<string, unknown> | null;
          org_name: string | null;
        }>(
          `SELECT cc.id, cc.tenant_id, cc.display_name, cc.external_account_id,
                  cc.token_ciphertext, cc.token_nonce, cc.token_key_version, cc.metadata,
                  o.name AS org_name
             FROM channel_connections cc
             LEFT JOIN organizations o ON o.id = cc.tenant_id
            WHERE cc.channel = 'whatsapp'
              AND cc.status = 'connected'
              AND (cc.external_account_id = $1 OR cc.metadata->>'instance_name' = $1)
            LIMIT 1`,
          [msg.accountId],
        );

        const conn = connRes.rows[0];
        if (!conn) continue;

        // Upsert contact
        let contactId: string;
        const existingContact = await pool.query<{ id: string }>(
          `SELECT id FROM contacts WHERE tenant_id = $1::uuid AND phone_e164 = $2 LIMIT 1`,
          [conn.tenant_id, `+${msg.senderPhone}`],
        );
        if (existingContact.rows[0]) {
          contactId = existingContact.rows[0].id;
        } else {
          const insertedContact = await pool.query<{ id: string }>(
            `INSERT INTO contacts (tenant_id, display_name, phone_e164)
             VALUES ($1::uuid, $2, $3)
             RETURNING id`,
            [conn.tenant_id, msg.senderName, `+${msg.senderPhone}`],
          );
          contactId = insertedContact.rows[0].id;
        }

        await pool.query(
          `INSERT INTO contact_channel_identities (tenant_id, contact_id, channel, external_contact_id)
           VALUES ($1::uuid, $2::uuid, 'whatsapp', $3)
           ON CONFLICT (tenant_id, channel, external_contact_id) DO NOTHING`,
          [conn.tenant_id, contactId, msg.senderPhone],
        );

        // Upsert conversation
        const convRes = await pool.query<{ id: string; metadata: Record<string, unknown> | null }>(
          `INSERT INTO conversations (tenant_id, connection_id, contact_id, channel, external_conversation_id, status, last_message_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'whatsapp', $4, 'open', $5::timestamptz)
           ON CONFLICT (tenant_id, channel, external_conversation_id)
           DO UPDATE SET last_message_at = EXCLUDED.last_message_at, updated_at = now()
           RETURNING id, metadata`,
          [conn.tenant_id, conn.id, contactId, msg.senderPhone, msg.timestampIso],
        );
        const conversationId = convRes.rows[0].id;
        const existingConvMeta = (convRes.rows[0].metadata ?? {}) as Record<string, unknown>;

        // Persist inbound message (idempotent — skip if already processed!)
        const insertedInbound = await pool.query<{ id: string }>(
          `INSERT INTO messages (tenant_id, conversation_id, channel, external_message_id, direction, message_type, body_text, delivery_status, provider_timestamp)
           VALUES ($1::uuid, $2::uuid, 'whatsapp', $3, 'inbound', 'text', $4, 'received', $5::timestamptz)
           ON CONFLICT (tenant_id, channel, external_message_id) DO NOTHING
           RETURNING id`,
          [conn.tenant_id, conversationId, msg.externalMessageId, msg.bodyText, msg.timestampIso],
        );
        if (!insertedInbound.rows[0]) continue;

        // Run Multi-Agent AI Planner with strict Human Credential Escalation Gate
        const plan = orchestrateMultiAgentReply({
          incomingMessage: msg.bodyText,
          customerName: msg.senderName,
          customerPhone: `+${msg.senderPhone}`,
          workspaceName: conn.org_name || conn.display_name || "WACRM Workspace",
          products: [],
          knowledgeItems: [],
          agents: buildDefaultAiAgents().map((a, i) => ({ ...a, id: `srv-agent-${i}` })),
        });

        const updatedMeta: Record<string, unknown> = {
          ...existingConvMeta,
          lastAutonomousIntent: plan.detectedIntent,
          lastAutonomousAt: new Date().toISOString(),
          escalationRequired: plan.escalationRequired,
          escalationReason: plan.escalationReason,
          tags: plan.escalationRequired
            ? Array.from(
                new Set([
                  ...(Array.isArray(existingConvMeta.tags) ? existingConvMeta.tags : []),
                  "perlu-admin",
                  "keputusan-kredensial",
                ]),
              )
            : Array.from(
                new Set([
                  ...(Array.isArray(existingConvMeta.tags) ? existingConvMeta.tags : []),
                  "ai-autonomous",
                ]),
              ),
        };

        await pool.query(
          `UPDATE conversations
              SET status = $3,
                  metadata = $4::jsonb,
                  last_message_at = now(),
                  updated_at = now()
            WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [
            conversationId,
            conn.tenant_id,
            plan.escalationRequired ? "pending" : "open",
            JSON.stringify(updatedMeta),
          ],
        );

        if (plan.escalationRequired) {
          summary.escalatedToHuman += 1;
        }

        // Dispatch outbound autonomous reply via tenant's connected WhatsApp provider
        let deliveryStatus: "sent" | "queued" | "failed" = "queued";
        let externalOutboundId: string | null = null;

        if (conn.token_ciphertext && conn.token_nonce && conn.token_key_version != null) {
          try {
            const secretToken = decryptConnectorToken({
              ciphertext: conn.token_ciphertext,
              nonce: conn.token_nonce,
              keyVersion: conn.token_key_version,
            });
            const providerType =
              typeof conn.metadata?.provider_type === "string"
                ? conn.metadata.provider_type
                : msg.provider === "evolution"
                  ? "evolution_api"
                  : "whatsapp_cloud";

            if (providerType === "evolution_api") {
              const baseUrl =
                typeof conn.metadata?.base_url === "string" ? conn.metadata.base_url : "";
              const instanceName =
                typeof conn.metadata?.instance_name === "string"
                  ? conn.metadata.instance_name
                  : conn.external_account_id;
              if (baseUrl) {
                const sent = await sendEvolutionText(
                  { baseUrl, apiKey: secretToken, instanceName },
                  { to: msg.senderPhone, text: plan.replyText },
                );
                externalOutboundId = sent.externalMessageId ?? null;
                deliveryStatus = "sent";
                summary.autonomousRepliesSent += 1;
              }
            } else {
              const sent = await sendWhatsAppText(
                { accessToken: secretToken, phoneNumberId: conn.external_account_id },
                { to: msg.senderPhone, text: plan.replyText },
              );
              externalOutboundId = sent.externalMessageId ?? null;
              deliveryStatus = "sent";
              summary.autonomousRepliesSent += 1;
            }
          } catch {
            deliveryStatus = "failed";
          }
        }

        await pool.query(
          `INSERT INTO messages (tenant_id, conversation_id, channel, external_message_id, direction, message_type, body_text, delivery_status)
           VALUES ($1::uuid, $2::uuid, 'whatsapp', $3, 'outbound', 'text', $4, $5)`,
          [conn.tenant_id, conversationId, externalOutboundId, plan.replyText, deliveryStatus],
        );
      }

      await pool.query(
        `UPDATE webhook_inbox
            SET processing_status = 'processed', processed_at = now(), last_error_code = null
          WHERE id = $1::uuid`,
        [row.id],
      );
      summary.processed += 1;
    } catch (err) {
      summary.failed += 1;
      const errCode = err instanceof Error ? err.message.slice(0, 120) : "autonomous_worker_error";
      await pool
        .query(
          `UPDATE webhook_inbox
              SET processing_status = 'retry', last_error_code = $2
            WHERE id = $1::uuid`,
          [row.id, errCode],
        )
        .catch(() => {});
    }
  }

  return summary;
}
