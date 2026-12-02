import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
const state = vi.hoisted(() => ({ db: null as PGlite | null }));
const run = async (sql: string, args?: unknown[]) => {
  if (args && args.length) return state.db!.query(sql, args);
  const results = await state.db!.exec(sql);
  return { rows: (results[results.length - 1]?.rows ?? []) as unknown[] };
};
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => true,
  getDbPool: () => ({
    query: run,
    connect: async () => ({
      query: run,
      release: () => {},
    }),
  }),
}));
import { getIndustryRequestStatus, recordIndustryRequestWithQuota, recordTenantChangeLog } from "@/lib/tenant-change-log";

const email = "quota@example.com";
const build = () =>
  recordTenantChangeLog({
    tenantId: "t1",
    tenantEmail: email,
    businessName: "Toko",
    changeType: "profile_updated",
    source: "client_settings",
    summary: "Pengajuan bidang usaha",
    changedFields: [{ field: "tagline", label: "Pengajuan Bidang Usaha", before: "(menunggu verifikasi)", after: "Pengajuan Bidang Usaha: [TPL-RTL-12D] Online Shop (TPL-RTL-12)" }],
    requireDurable: true,
  });

describe("industry request quota", () => {
  beforeAll(async () => {
    (globalThis as unknown as { __wacrmTenantChangeTableReady?: boolean }).__wacrmTenantChangeTableReady = false;
    state.db = new PGlite();
    await state.db.waitReady;
  });
  afterAll(async () => { await state.db?.close(); });
  beforeEach(async () => {
    await state.db!.exec("DROP TABLE IF EXISTS publisher_tenant_change_logs");
    (globalThis as unknown as { __wacrmTenantChangeTableReady?: boolean }).__wacrmTenantChangeTableReady = false;
  });

  it("allows two requests in 30 days and denies the third without recording it", async () => {
    const first = await recordIndustryRequestWithQuota({ tenantEmail: email, build });
    const second = await recordIndustryRequestWithQuota({ tenantEmail: email, build });
    const third = await recordIndustryRequestWithQuota({ tenantEmail: email, build });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(third.ok).toBe(false);
    const rows = await state.db!.query("SELECT id FROM publisher_tenant_change_logs");
    expect(rows.rows).toHaveLength(2);
  });

  it("does not count requests older than the rolling window or other change types", async () => {
    await state.db!.exec(`CREATE TABLE IF NOT EXISTS publisher_tenant_change_logs (id text primary key, tenant_id text, tenant_email text, business_name text, change_type text, source text, summary text, changed_fields jsonb, review_status text, reviewed_by text, reviewed_at timestamptz, reviewer_note text, created_at timestamptz not null default now())`);
    await state.db!.query(
      `INSERT INTO publisher_tenant_change_logs (id, tenant_email, changed_fields, review_status, created_at)
       VALUES ('old1', $1, $2::jsonb, 'unread', now() - interval '45 days'),
              ('old2', $1, $2::jsonb, 'unread', now() - interval '40 days'),
              ('other', $1, '[{"field":"phone","after":"0812"}]'::jsonb, 'unread', now())`,
      [email, JSON.stringify([{ field: "tagline", after: "Pengajuan Bidang Usaha: [TPL-RTL-12A] Lama" }])],
    );
    const result = await recordIndustryRequestWithQuota({ tenantEmail: email, build });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.used).toBe(1);
  });

  it("reports the newest request as pending with quota usage", async () => {
    await recordIndustryRequestWithQuota({ tenantEmail: email, build });
    const status = await getIndustryRequestStatus(email);
    expect(status.used).toBe(1);
    expect(status.limit).toBe(2);
    expect(status.latest?.isPending).toBe(true);
    expect(status.latest?.requestedLabel).toContain("[TPL-RTL-12D]");
  });
});
