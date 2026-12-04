import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
const state = vi.hoisted(() => ({ db: null as PGlite | null }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => true, getDbPool: () => ({ connect: async () => ({ query: (sql: string, args?: unknown[]) => state.db!.query(sql, args), release: () => {} }) }) }));
import { POST } from "@/app/api/publisher/industry-requests/apply/route";
const email = "shop@example.com";
const record = { id: "request-chg-001", tenantId: "tenant-a", tenantEmail: email, companyName: "Shop", templateId: "tpl-retail", templateCode: "TPL-RTL-12", templateName: "Retail", subSectorCode: "TPL-RTL-12D", subSectorName: "Online Shop", modelId: "retail_trade", editionId: "sovereign", paymentStatus: "verified_paid", licenseKey: "test-license", includedTools: [], documentTemplates: [], provisionedBy: "Publisher HQ" };
const req = () => new Request("https://example.test/api/publisher/industry-requests/apply", { method: "POST", headers: { "content-type": "application/json", "x-publisher-sync-secret": "test-sync-secret" }, body: JSON.stringify({ changeId: "chg-001", record }) });
describe("atomic industry activation", () => {
  beforeAll(async () => {
    state.db = new PGlite(); await state.db.waitReady;
    await state.db.exec(`CREATE TABLE publisher_tenant_registrations (id text, email text, edition_id text, license_status text, license_key text, business_model text, business_sector text, business_sub_sector_code text, business_sub_sector_name text, updated_at timestamptz);
      CREATE TABLE publisher_tenant_change_logs (id text primary key, tenant_id text, tenant_email text, changed_fields jsonb, created_at timestamptz default now(), review_status text, reviewed_by text, reviewed_at timestamptz, reviewer_note text);
      CREATE TABLE publisher_industry_provisions (id text primary key, tenant_id text, tenant_email text, company_name text, template_id text, template_code text, template_name text, model_id text, edition_id text, payment_status text, payment_ref text, license_key text, payload_json jsonb, provisioned_by text, provisioned_at timestamptz, updated_at timestamptz);`);
  });
  afterAll(async () => { vi.unstubAllEnvs(); await state.db?.close(); });
  beforeEach(async () => {
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "test-sync-secret");
    await state.db!.exec("TRUNCATE publisher_tenant_registrations, publisher_tenant_change_logs, publisher_industry_provisions");
    await state.db!.query("INSERT INTO publisher_tenant_registrations VALUES ('tenant-a',$1,'sovereign','active','test-license')", [email]);
    await state.db!.query("INSERT INTO publisher_tenant_change_logs (id, tenant_id, tenant_email, changed_fields, review_status) VALUES ('chg-001','tenant-a',$1,$2::jsonb,'unread')", [email, JSON.stringify([{ field: "tagline", after: "Pengajuan Bidang Usaha: [TPL-RTL-12D] Online Shop" }])]);
    const prior = { ...record, id: "prior", templateCode: "TPL-PRO-04", subSectorCode: "TPL-PRO-04A" };
    await state.db!.query("INSERT INTO publisher_industry_provisions (id, tenant_id, tenant_email, payload_json, updated_at) VALUES ('prior','tenant-a',$1,$2::jsonb,now())", [email, JSON.stringify(prior)]);
  });
  it("writes the pack and review together, and retries do not duplicate it", async () => {
    expect((await POST(req())).status).toBe(200);
    expect((await POST(req())).status).toBe(200);
    const rows = await state.db!.query("SELECT id FROM publisher_industry_provisions ORDER BY id");
    expect(rows.rows).toHaveLength(2);
    const log = await state.db!.query<{review_status: string}>("SELECT review_status FROM publisher_tenant_change_logs WHERE id='chg-001'");
    expect(log.rows[0].review_status).toBe("synced_to_crm");
  });
  it("activates the sub-sector on the tenant profile in the same transaction", async () => {
    expect((await POST(req())).status).toBe(200);
    const profile = await state.db!.query<{ business_model: string; business_sector: string; business_sub_sector_code: string; business_sub_sector_name: string }>("SELECT business_model, business_sector, business_sub_sector_code, business_sub_sector_name FROM publisher_tenant_registrations WHERE id='tenant-a'");
    expect(profile.rows[0]).toEqual({ business_model: "retail_trade", business_sector: "perdagangan_warung", business_sub_sector_code: "TPL-RTL-12D", business_sub_sector_name: getSubSectorByCode("TPL-RTL-12D")?.name });
  });
  it("accepts a prior pack whose HQ tenant id differs from the registration id (same email and paid license)", async () => {
    await state.db!.query("UPDATE publisher_industry_provisions SET payload_json = jsonb_set(payload_json, '{tenantId}', '\"hq-generated-id\"') WHERE id='prior'");
    expect((await POST(req())).status).toBe(200);
    const newest = await state.db!.query<{ tenant_id: string }>("SELECT tenant_id FROM publisher_industry_provisions WHERE id='request-chg-001'");
    expect(newest.rows[0].tenant_id).toBe("tenant-a");
  });
  it("rejects a superseded request without changing the pack or review", async () => {
    await state.db!.query("INSERT INTO publisher_tenant_change_logs (id,tenant_id,tenant_email,changed_fields,created_at,review_status) VALUES ('chg-new','tenant-a',$1,$2::jsonb,now() + interval '1 second','unread')", [email, JSON.stringify([{field:"tagline", after:"Pengajuan Bidang Usaha: [TPL-RTL-12A] New"}])]);
    expect((await POST(req())).status).toBe(409);
    expect((await state.db!.query("SELECT id FROM publisher_industry_provisions")).rows).toHaveLength(1);
    const log = await state.db!.query<{review_status: string}>("SELECT review_status FROM publisher_tenant_change_logs WHERE id='chg-001'");
    expect(log.rows[0].review_status).toBe("unread");
  });
  it("rolls back provisioning if updating the audit log fails", async () => {
    await state.db!.exec(`CREATE OR REPLACE FUNCTION fail_review_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'unavailable'; END $$;
      CREATE TRIGGER fail_review BEFORE UPDATE ON publisher_tenant_change_logs FOR EACH ROW EXECUTE FUNCTION fail_review_update();`);
    try {
      expect((await POST(req())).status).toBe(503);
      expect((await state.db!.query("SELECT id FROM publisher_industry_provisions")).rows).toHaveLength(1);
      const profile = await state.db!.query<{ business_sub_sector_code: string | null }>("SELECT business_sub_sector_code FROM publisher_tenant_registrations WHERE id='tenant-a'");
      expect(profile.rows[0].business_sub_sector_code).toBeNull();
    } finally { await state.db!.exec("DROP TRIGGER fail_review ON publisher_tenant_change_logs; DROP FUNCTION fail_review_update();"); }
  });

});

import { mapBusinessModelToVillageSector } from "@/lib/village-sector-map";
import { getSubSectorByCode } from "@/lib/industry-subsectors";
describe("village sector mapping for activated sub-sectors", () => {
  it("maps retail and food sub-sectors to the village taxonomy", () => {
    expect(mapBusinessModelToVillageSector("retail_trade", "TPL-RTL-12D")).toBe("perdagangan_warung");
    expect(mapBusinessModelToVillageSector("fnb_catering")).toBe("olahan_pangan");
    expect(mapBusinessModelToVillageSector("agribusiness_coop", "TPL-AGR-10B")).toBe("peternakan_perikanan");
  });
});
