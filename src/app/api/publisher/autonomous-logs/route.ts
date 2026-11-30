import { NextResponse } from "next/server";
import { z } from "zod";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import { verifyPublisherSyncSecret } from "@/lib/publisher-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let tablesInitialized = false;

async function ensureAutonomousTables(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (tablesInitialized) return true;
  const pool = getDbPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS publisher_autonomous_wa_logs (
      id TEXT PRIMARY KEY,
      dedupe_key TEXT UNIQUE,
      tenant_id TEXT NOT NULL DEFAULT '',
      client_name TEXT NOT NULL DEFAULT '',
      company_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      whatsapp TEXT NOT NULL DEFAULT '',
      notification_type TEXT NOT NULL DEFAULT 'system_update_notice',
      title TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      agent_id TEXT NOT NULL DEFAULT 'ai_concierge',
      agent_name TEXT NOT NULL DEFAULT 'AI Concierge & Omnichannel',
      delivery_mode TEXT NOT NULL DEFAULT 'whatsapp_deeplink',
      delivery_status TEXT NOT NULL DEFAULT 'queued_deeplink',
      external_message_id TEXT,
      whatsapp_url TEXT NOT NULL DEFAULT '',
      error_detail TEXT,
      trigger_source TEXT NOT NULL DEFAULT 'autonomous_patrol',
      autonomous BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_pub_auto_wa_logs_created
    ON publisher_autonomous_wa_logs (created_at DESC);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS publisher_autonomous_settings (
      singleton_key TEXT PRIMARY KEY,
      config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  tablesInitialized = true;
  return true;
}

const logEntrySchema = z.object({
  id: z.string().min(2).max(160),
  dedupeKey: z.string().max(240).nullable().optional(),
  tenantId: z.string().max(160).default(""),
  clientName: z.string().max(180).default(""),
  companyName: z.string().max(180).default(""),
  email: z.string().max(180).default(""),
  whatsapp: z.string().max(60).default(""),
  type: z.string().max(80).default("system_update_notice"),
  title: z.string().max(240).default(""),
  message: z.string().max(5000).default(""),
  agentId: z.string().max(80).default("ai_concierge"),
  agentName: z.string().max(160).default("AI Concierge"),
  deliveryMode: z.string().max(60).default("whatsapp_deeplink"),
  deliveryStatus: z.string().max(60).default("queued_deeplink"),
  externalMessageId: z.string().max(200).nullable().optional(),
  whatsappUrl: z.string().max(5000).default(""),
  errorDetail: z.string().max(500).nullable().optional(),
  triggerSource: z.string().max(120).default("autonomous_patrol"),
  autonomous: z.boolean().default(true),
  createdAt: z.string().optional(),
});

const postSchema = z.union([
  z.object({
    mode: z.literal("config"),
    config: z.record(z.string(), z.unknown()),
  }),
  z.object({
    mode: z.literal("log").optional(),
    log: logEntrySchema,
  }),
]);

export async function GET(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const ready = await ensureAutonomousTables().catch(() => false);
  if (!ready) {
    return NextResponse.json({
      ok: true,
      dbConfigured: false,
      logs: [],
      dedupeKeys: [],
      config: null,
    });
  }

  const pool = getDbPool();
  const [logsRes, cfgRes] = await Promise.all([
    pool.query(`
      SELECT
        id,
        dedupe_key AS "dedupeKey",
        tenant_id AS "tenantId",
        client_name AS "clientName",
        company_name AS "companyName",
        email,
        whatsapp,
        notification_type AS "type",
        title,
        message,
        agent_id AS "agentId",
        agent_name AS "agentName",
        delivery_mode AS "deliveryMode",
        delivery_status AS "deliveryStatus",
        external_message_id AS "externalMessageId",
        whatsapp_url AS "whatsappUrl",
        error_detail AS "errorDetail",
        trigger_source AS "triggerSource",
        autonomous,
        created_at AS "createdAt"
      FROM publisher_autonomous_wa_logs
      ORDER BY created_at DESC
      LIMIT 250
    `),
    pool.query(
      `SELECT config_json AS "config", updated_at AS "updatedAt"
       FROM publisher_autonomous_settings
       WHERE singleton_key = 'default'
       LIMIT 1`,
    ),
  ]);

  const dedupeKeys = logsRes.rows
    .map((r) => (typeof r.dedupeKey === "string" ? r.dedupeKey : ""))
    .filter(Boolean);

  return NextResponse.json({
    ok: true,
    dbConfigured: true,
    logs: logsRes.rows,
    dedupeKeys,
    config: cfgRes.rows[0]?.config ?? null,
    configUpdatedAt: cfgRes.rows[0]?.updatedAt ?? null,
  });
}

export async function POST(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload log otonom Publisher HQ tidak valid." },
      { status: 400 },
    );
  }

  const ready = await ensureAutonomousTables().catch(() => false);
  if (!ready) {
    return NextResponse.json({ ok: true, dbConfigured: false, persisted: false });
  }

  const pool = getDbPool();

  if (parsed.data.mode === "config") {
    await pool.query(
      `INSERT INTO publisher_autonomous_settings (singleton_key, config_json, updated_at)
       VALUES ('default', $1::jsonb, NOW())
       ON CONFLICT (singleton_key)
       DO UPDATE SET config_json = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(parsed.data.config)],
    );
    return NextResponse.json({ ok: true, dbConfigured: true, persisted: true });
  }

  const entry = parsed.data.log;
  const dedupeKey = entry.dedupeKey?.trim() || null;

  if (dedupeKey) {
    const existing = await pool.query(
      `SELECT id FROM publisher_autonomous_wa_logs WHERE dedupe_key = $1 LIMIT 1`,
      [dedupeKey],
    );
    if (existing.rows.length > 0) {
      return NextResponse.json({
        ok: true,
        dbConfigured: true,
        persisted: false,
        duplicate: true,
        existingId: existing.rows[0].id,
      });
    }
  }

  await pool.query(
    `INSERT INTO publisher_autonomous_wa_logs (
       id, dedupe_key, tenant_id, client_name, company_name, email, whatsapp,
       notification_type, title, message, agent_id, agent_name,
       delivery_mode, delivery_status, external_message_id, whatsapp_url,
       error_detail, trigger_source, autonomous, created_at
     ) VALUES (
       $1,$2,$3,$4,$5,$6,$7,
       $8,$9,$10,$11,$12,
       $13,$14,$15,$16,
       $17,$18,$19,COALESCE($20::timestamptz, NOW())
     )
     ON CONFLICT (id) DO NOTHING`,
    [
      entry.id,
      dedupeKey,
      entry.tenantId,
      entry.clientName,
      entry.companyName,
      entry.email,
      entry.whatsapp,
      entry.type,
      entry.title,
      entry.message,
      entry.agentId,
      entry.agentName,
      entry.deliveryMode,
      entry.deliveryStatus,
      entry.externalMessageId ?? null,
      entry.whatsappUrl,
      entry.errorDetail ?? null,
      entry.triggerSource,
      entry.autonomous,
      entry.createdAt ?? null,
    ],
  );

  return NextResponse.json({ ok: true, dbConfigured: true, persisted: true, duplicate: false });
}
