import { randomBytes } from "node:crypto";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import { getPublisherSyncSecret } from "@/lib/publisher-sync";

export type TenantChangeType =
  | "profile_updated"
  | "village_profile_updated"
  | "license_activated"
  | "password_reset"
  | "registration_updated"
  | "billing_identity_updated";

export type TenantChangeSource =
  | "client_settings"
  | "client_village_census"
  | "client_license"
  | "client_auth"
  | "publisher_sync_diff";

export type TenantChangeReviewStatus =
  | "unread"
  | "acknowledged"
  | "synced_to_crm"
  | "flagged";

export interface TenantChangeFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface TenantChangeLogRecord {
  id: string;
  tenantId: string;
  tenantEmail: string;
  businessName: string;
  changeType: TenantChangeType;
  source: TenantChangeSource;
  summary: string;
  changedFields: TenantChangeFieldDiff[];
  reviewStatus: TenantChangeReviewStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewerNote: string | null;
  createdAt: string;
}

const globalChangeStore = globalThis as unknown as {
  __wacrmTenantChangeLogs?: Map<string, TenantChangeLogRecord>;
  __wacrmTenantChangeTableReady?: boolean;
};

function getMemoryChangeStore(): Map<string, TenantChangeLogRecord> {
  if (!globalChangeStore.__wacrmTenantChangeLogs) {
    globalChangeStore.__wacrmTenantChangeLogs = new Map();
  }
  return globalChangeStore.__wacrmTenantChangeLogs;
}

export function resetMemoryTenantChangeLogsForTest(): void {
  globalChangeStore.__wacrmTenantChangeLogs?.clear();
}

async function ensureChangeLogTable(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (globalChangeStore.__wacrmTenantChangeTableReady) return true;
  try {
    const pool = getDbPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS publisher_tenant_change_logs (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT '',
        tenant_email TEXT NOT NULL,
        business_name TEXT NOT NULL DEFAULT '',
        change_type TEXT NOT NULL DEFAULT 'profile_updated',
        source TEXT NOT NULL DEFAULT 'client_settings',
        summary TEXT NOT NULL DEFAULT '',
        changed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
        review_status TEXT NOT NULL DEFAULT 'unread',
        reviewed_by TEXT,
        reviewed_at TIMESTAMPTZ,
        reviewer_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_pub_tenant_chg_created
        ON publisher_tenant_change_logs (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pub_tenant_chg_status
        ON publisher_tenant_change_logs (review_status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pub_tenant_chg_email
        ON publisher_tenant_change_logs (lower(tenant_email));
    `);
    globalChangeStore.__wacrmTenantChangeTableReady = true;
    return true;
  } catch {
    return false;
  }
}

function mapChangeRow(row: Record<string, unknown>): TenantChangeLogRecord {
  let diffs: TenantChangeFieldDiff[] = [];
  if (Array.isArray(row.changed_fields)) {
    diffs = row.changed_fields as TenantChangeFieldDiff[];
  } else if (typeof row.changed_fields === "string") {
    try {
      const parsed = JSON.parse(row.changed_fields);
      if (Array.isArray(parsed)) diffs = parsed as TenantChangeFieldDiff[];
    } catch {
      diffs = [];
    }
  }
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id ?? ""),
    tenantEmail: String(row.tenant_email ?? "").toLowerCase(),
    businessName: String(row.business_name ?? ""),
    changeType: (String(row.change_type) || "profile_updated") as TenantChangeType,
    source: (String(row.source) || "client_settings") as TenantChangeSource,
    summary: String(row.summary ?? ""),
    changedFields: diffs,
    reviewStatus: (["unread", "acknowledged", "synced_to_crm", "flagged"].includes(
      String(row.review_status),
    )
      ? String(row.review_status)
      : "unread") as TenantChangeReviewStatus,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at ? new Date(String(row.reviewed_at)).toISOString() : null,
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

function normalizeDisplayVal(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "boolean") return val ? "Ya" : "Tidak";
  return String(val).trim();
}

/**
 * Computes field-by-field before/after diffs between two snapshots.
 */
export function computeTenantFieldDiffs(
  previous: Record<string, unknown> | null | undefined,
  next: Record<string, unknown>,
  fieldDefs: Array<{ key: string; label: string }>,
): TenantChangeFieldDiff[] {
  const diffs: TenantChangeFieldDiff[] = [];
  for (const def of fieldDefs) {
    if (!(def.key in next)) continue;
    const beforeVal = normalizeDisplayVal(previous?.[def.key]);
    const afterVal = normalizeDisplayVal(next[def.key]);
    if (beforeVal === afterVal) continue;
    if (!beforeVal && !afterVal) continue;
    diffs.push({
      field: def.key,
      label: def.label,
      before: beforeVal || "(kosong)",
      after: afterVal || "(dihapus)",
    });
  }
  return diffs;
}

export async function recordTenantChangeLog(input: {
  tenantId?: string;
  tenantEmail: string;
  businessName: string;
  changeType: TenantChangeType;
  source: TenantChangeSource;
  summary: string;
  changedFields: TenantChangeFieldDiff[];
  requireDurable?: boolean;
}): Promise<TenantChangeLogRecord> {
  const nowIso = new Date().toISOString();
  const id = `chg-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const cleanEmail = input.tenantEmail.trim().toLowerCase();

  const record: TenantChangeLogRecord = {
    id,
    tenantId: (input.tenantId ?? "").trim(),
    tenantEmail: cleanEmail,
    businessName: input.businessName.trim() || cleanEmail,
    changeType: input.changeType,
    source: input.source,
    summary: input.summary.trim().slice(0, 320),
    changedFields: input.changedFields.slice(0, 24),
    reviewStatus: "unread",
    reviewedBy: null,
    reviewedAt: null,
    reviewerNote: null,
    createdAt: nowIso,
  };

  getMemoryChangeStore().set(id, record);

  const dbReady = await ensureChangeLogTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `INSERT INTO publisher_tenant_change_logs
          (id, tenant_id, tenant_email, business_name, change_type, source, summary, changed_fields, review_status, created_at)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'unread', clock_timestamp()
         FROM (SELECT pg_advisory_xact_lock(hashtextextended($3::text, 0))) AS tenant_lock
         RETURNING *`,
        [
          record.id,
          record.tenantId,
          record.tenantEmail,
          record.businessName,
          record.changeType,
          record.source,
          record.summary,
          JSON.stringify(record.changedFields),
        ],
      );
      if (res.rows[0]) {
        const saved = mapChangeRow(res.rows[0] as Record<string, unknown>);
        getMemoryChangeStore().set(saved.id, saved);
        return saved;
      }
    } catch {
      if (input.requireDurable) {
        getMemoryChangeStore().delete(id);
        throw new Error("Penyimpanan log perubahan tidak tersedia.");
      }
    }
  }
  if (input.requireDurable) {
    getMemoryChangeStore().delete(id);
    throw new Error("Penyimpanan log perubahan tidak tersedia.");
  }
  return record;
}

export async function listTenantChangeLogs(options?: {
  status?: string;
  email?: string;
  limit?: number;
}): Promise<TenantChangeLogRecord[]> {
  const limit = Math.min(300, Math.max(1, options?.limit ?? 150));
  const statusFilter = options?.status?.trim().toLowerCase() || "";
  const emailFilter = options?.email?.trim().toLowerCase() || "";

  const dbReady = await ensureChangeLogTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const params: unknown[] = [];
      const clauses: string[] = [];
      if (statusFilter && statusFilter !== "all") {
        params.push(statusFilter);
        clauses.push(`review_status = $${params.length}`);
      }
      if (emailFilter) {
        params.push(emailFilter);
        clauses.push(`lower(tenant_email) = $${params.length}`);
      }
      params.push(limit);
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
      const res = await pool.query(
        `SELECT * FROM publisher_tenant_change_logs ${whereSql} ORDER BY created_at DESC LIMIT $${params.length}`,
        params,
      );
      return res.rows.map((r) => mapChangeRow(r as Record<string, unknown>));
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan log perubahan tidak tersedia.");
  }

  return Array.from(getMemoryChangeStore().values())
    .filter((r) => {
      if (statusFilter && statusFilter !== "all" && r.reviewStatus !== statusFilter) return false;
      if (emailFilter && r.tenantEmail.toLowerCase() !== emailFilter) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function updateTenantChangeReview(input: {
  id?: string;
  markAllRead?: boolean;
  reviewStatus: TenantChangeReviewStatus;
  reviewedBy?: string;
  reviewerNote?: string | null;
}): Promise<{ updatedCount: number; change?: TenantChangeLogRecord | null }> {
  const actor = (input.reviewedBy ?? "Super Admin Publisher HQ").trim().slice(0, 120);
  const note =
    input.reviewerNote !== undefined && input.reviewerNote !== null
      ? input.reviewerNote.trim().slice(0, 320)
      : null;
  const nowIso = new Date().toISOString();

  if (input.markAllRead) {
    const dbReady = await ensureChangeLogTable();
    if (dbReady) {
      try {
        const res = await getDbPool().query(
          `UPDATE publisher_tenant_change_logs
              SET review_status = $1, reviewed_by = $2, reviewed_at = now()
            WHERE review_status = 'unread'`,
          [input.reviewStatus, actor],
        );
        return { updatedCount: res.rowCount ?? 0 };
      } catch (error) {
        if (process.env.NODE_ENV === "production") throw error;
      }
    } else if (process.env.NODE_ENV === "production") {
      throw new Error("Penyimpanan log perubahan tidak tersedia.");
    }
    let count = 0;
    for (const [k, rec] of getMemoryChangeStore().entries()) {
      if (rec.reviewStatus === "unread") {
        getMemoryChangeStore().set(k, { ...rec, reviewStatus: input.reviewStatus, reviewedBy: actor, reviewedAt: nowIso });
        count += 1;
      }
    }
    return { updatedCount: count };
  }

  const targetId = (input.id ?? "").trim();
  if (!targetId) return { updatedCount: 0, change: null };

  const dbReady = await ensureChangeLogTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `UPDATE publisher_tenant_change_logs
            SET review_status = $2,
                reviewed_by = $3,
                reviewed_at = now(),
                reviewer_note = COALESCE($4, reviewer_note)
          WHERE id = $1
          RETURNING *`,
        [targetId, input.reviewStatus, actor, note],
      );
      if (res.rows[0]) {
        const saved = mapChangeRow(res.rows[0] as Record<string, unknown>);
        getMemoryChangeStore().set(saved.id, saved);
        return { updatedCount: 1, change: saved };
      }
      return { updatedCount: 0, change: null };
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan log perubahan tidak tersedia.");
  }

  const existing = getMemoryChangeStore().get(targetId);
  if (!existing) return { updatedCount: 0, change: null };
  const updated: TenantChangeLogRecord = {
    ...existing,
    reviewStatus: input.reviewStatus,
    reviewedBy: actor,
    reviewedAt: nowIso,
    reviewerNote: note ?? existing.reviewerNote,
  };
  getMemoryChangeStore().set(targetId, updated);
  return { updatedCount: 1, change: updated };
}

/**
 * Best-effort real-time webhook notification to Publisher HQ whenever a customer changes data.
 */
export async function pushChangeLogToPublisherHq(record: TenantChangeLogRecord): Promise<boolean> {
  const publisherUrl = process.env.PUBLISHER_LICENSE_API_URL?.trim().replace(/\/$/, "");
  if (!publisherUrl || !/^https?:\/\//i.test(publisherUrl)) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${publisherUrl}/api/tenant-changes`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getPublisherSyncSecret(),
      },
      body: JSON.stringify({ change: record }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export const INDUSTRY_REQUEST_MARKER = "Pengajuan Bidang Usaha:";
// Kuota pengajuan bidang usaha dinonaktifkan sementara. Set ke true untuk mengaktifkan kembali.
export const INDUSTRY_REQUEST_QUOTA_ENABLED = false;
export const INDUSTRY_REQUEST_LIMIT = 2;
export const INDUSTRY_REQUEST_WINDOW_DAYS = 30;

export type IndustryRequestQuotaResult =
  | { ok: true; change: TenantChangeLogRecord; used: number }
  | { ok: false; used: number; limit: number };

function isIndustryRequestRecord(record: TenantChangeLogRecord): boolean {
  return record.changedFields.some(
    (f) => f.field === "tagline" && f.after.startsWith(INDUSTRY_REQUEST_MARKER),
  );
}

/**
 * Records an industry-sector request only if the account has not already used
 * its quota for the rolling window. The per-account advisory lock is taken
 * first and the count is read after it, so concurrent submissions cannot both
 * pass the check. Quota denials are not recorded.
 */
export async function recordIndustryRequestWithQuota(input: {
  tenantEmail: string;
  build: () => Promise<TenantChangeLogRecord>;
}): Promise<IndustryRequestQuotaResult> {
  const email = input.tenantEmail.trim().toLowerCase();
  const dbReady = await ensureChangeLogTable();

  if (dbReady) {
    const pool = getDbPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 1))", [email]);
      const countRes = await client.query(
        `SELECT count(*)::int AS n
           FROM publisher_tenant_change_logs
          WHERE lower(tenant_email) = $1
            AND created_at >= now() - ($2::int * interval '1 day')
            AND changed_fields::text LIKE $3`,
        [email, INDUSTRY_REQUEST_WINDOW_DAYS, `%${INDUSTRY_REQUEST_MARKER}%`],
      );
      const used = Number((countRes.rows[0] as { n?: number } | undefined)?.n ?? 0);
      if (INDUSTRY_REQUEST_QUOTA_ENABLED && used >= INDUSTRY_REQUEST_LIMIT) {
        await client.query("ROLLBACK");
        return { ok: false, used, limit: INDUSTRY_REQUEST_LIMIT };
      }
      const change = await input.build();
      await client.query("COMMIT");
      return { ok: true, change, used: used + 1 };
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan log perubahan tidak tersedia.");
  }
  const cutoff = Date.now() - INDUSTRY_REQUEST_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const used = Array.from(getMemoryChangeStore().values()).filter(
    (r) =>
      r.tenantEmail === email &&
      Date.parse(r.createdAt) >= cutoff &&
      isIndustryRequestRecord(r),
  ).length;
  if (INDUSTRY_REQUEST_QUOTA_ENABLED && used >= INDUSTRY_REQUEST_LIMIT) {
    return { ok: false, used, limit: INDUSTRY_REQUEST_LIMIT };
  }
  const change = await input.build();
  return { ok: true, change, used: used + 1 };
}

export interface IndustryRequestStatus {
  latest: {
    id: string;
    requestedLabel: string;
    reviewStatus: TenantChangeReviewStatus;
    reviewerNote: string | null;
    createdAt: string;
    isPending: boolean;
  } | null;
  used: number;
  limit: number;
  windowDays: number;
  quotaEnabled: boolean;
}

/**
 * Read-only status of the account's business-sector requests: the newest
 * request, whether HQ has not yet processed it, and quota usage in the window.
 */
export async function getIndustryRequestStatus(tenantEmail: string): Promise<IndustryRequestStatus> {
  const email = tenantEmail.trim().toLowerCase();
  const records = (await listTenantChangeLogs({ email, limit: 300 }))
    .filter((r) => r.tenantEmail.trim().toLowerCase() === email && isIndustryRequestRecord(r))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const cutoff = Date.now() - INDUSTRY_REQUEST_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const used = records.filter((r) => Date.parse(r.createdAt) >= cutoff).length;
  const newest = records[0];
  let latest: IndustryRequestStatus["latest"] = null;
  if (newest) {
    const tagline = newest.changedFields.find((f) => f.field === "tagline")?.after ?? "";
    latest = {
      id: newest.id,
      requestedLabel: tagline.slice(INDUSTRY_REQUEST_MARKER.length).trim(),
      reviewStatus: newest.reviewStatus,
      reviewerNote: newest.reviewerNote ?? null,
      createdAt: newest.createdAt,
      isPending: newest.reviewStatus !== "synced_to_crm",
    };
  }
  return { latest, used, limit: INDUSTRY_REQUEST_LIMIT, windowDays: INDUSTRY_REQUEST_WINDOW_DAYS, quotaEnabled: INDUSTRY_REQUEST_QUOTA_ENABLED };
}
