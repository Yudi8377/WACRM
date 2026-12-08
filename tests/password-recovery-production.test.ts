import { beforeAll, afterAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
const shared = vi.hoisted(() => ({ db: null as PGlite | null, delivered: "", updated: true, registered: true }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => true, getDbPool: () => ({ query: async (sql: string, args?: unknown[]) => {
  const result = await shared.db!.query(sql, args);
  return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
} }) }));
vi.mock("@/lib/auth", () => ({ isAuthConfigured: () => false }));
vi.mock("@/lib/commercial-runtime-config", () => ({ getEffectiveCommercialConfig: async () => ({}) }));
vi.mock("@/lib/transactional-email", () => ({
  detectConfiguredEmailProvider: () => "resend",
  buildPasswordResetOtpEmail: ({ otpCode }: { otpCode: string }) => { shared.delivered = otpCode; return {}; },
  sendTransactionalEmail: async () => ({ ok: true, provider: "resend" }),
}));
vi.mock("@/lib/publisher-sync", () => ({ findRegisteredTenantByEmail: async () => (shared.registered ? { id: "tenant-1", businessName: "Test Tenant" } : null), updateRegisteredTenantPassword: async () => shared.updated }));
vi.mock("@/lib/tenant-change-log", () => ({ recordTenantChangeLog: async () => null, pushChangeLogToPublisherHq: async () => false }));
import { POST } from "@/app/api/auth/forgot-password/route";
import { resetRateLimitBucketsForTest } from "@/lib/security";

const request = (body: object) => POST(new Request("https://example.com/api/auth/forgot-password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const email = "test@example.com";
describe("production password recovery", () => {
  beforeAll(async () => { shared.db = new PGlite(); await shared.db.waitReady; });
  afterAll(async () => { await shared.db?.close(); });
  beforeEach(async () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AUTH_SECRET", "test-secret-not-used-in-production"); shared.updated = true; shared.registered = true; resetRateLimitBucketsForTest(); await shared.db!.exec("DROP TABLE IF EXISTS wacrm_password_reset_tokens"); });
  afterEach(() => vi.unstubAllEnvs());
  it("stores hashed codes across requests and atomically prevents reuse", async () => {
    const start = await request({ action: "request", email });
    expect(start.status).toBe(200);
    expect(await start.text()).not.toContain(shared.delivered);
    const rows = await shared.db!.query<{account_key: string; token_hash: string}>("SELECT * FROM wacrm_password_reset_tokens");
    expect(rows.rows[0].account_key).not.toContain(email);
    expect(rows.rows[0].token_hash).not.toContain(shared.delivered);
    const payload = { action: "confirm", email, code: shared.delivered, newPassword: "SecurePassword#987" };
    expect((await request(payload)).status).toBe(200);
    expect((await request(payload)).status).toBe(400);
  });
  it("enforces shared attempts and request cooldown", async () => {
    expect((await request({ action: "request", email })).status).toBe(200);
    expect((await request({ action: "request", email })).status).toBe(429);
    const wrong = shared.delivered === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++) expect((await request({ action: "confirm", email, code: wrong, newPassword: "SecurePassword#987" })).status).toBe(400);
    expect((await request({ action: "confirm", email, code: shared.delivered, newPassword: "SecurePassword#987" })).status).toBe(400);
  });
  it("does not report a password update that did not happen", async () => {
    await request({ action: "request", email }); shared.updated = false;
    expect((await request({ action: "confirm", email, code: shared.delivered, newPassword: "SecurePassword#987" })).status).toBe(503);
  });
  it("keeps the code usable when the password update fails, so a retry succeeds", async () => {
    await request({ action: "request", email }); shared.updated = false;
    const payload = { action: "confirm", email, code: shared.delivered, newPassword: "SecurePassword#987" };
    expect((await request(payload)).status).toBe(503);
    shared.updated = true;
    expect((await request(payload)).status).toBe(200);
    expect((await request(payload)).status).toBe(400);
  });
  it("explains when the email has no WACRM account and does not burn the code", async () => {
    await request({ action: "request", email }); shared.registered = false; shared.updated = false;
    const payload = { action: "confirm", email, code: shared.delivered, newPassword: "SecurePassword#987" };
    const denied = await request(payload);
    expect(denied.status).toBe(404);
    expect((await denied.json()).code).toBe("RESET_ACCOUNT_NOT_FOUND");
    shared.registered = true; shared.updated = true;
    expect((await request(payload)).status).toBe(200);
  });
});
