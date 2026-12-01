import { afterEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ configured: false }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => state.configured, getDbPool: () => ({ query: vi.fn().mockRejectedValue(new Error("database down")) }) }));
import { upsertIndustryProvision, findIndustryProvisionForTenant, resetMemoryIndustryProvisionsForTest } from "@/lib/industry-provisioning-store";
import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";
afterEach(() => { vi.unstubAllEnvs(); resetMemoryIndustryProvisionsForTest(); state.configured = false; });
describe("industry provisioning durable writes", () => {
  it("fails closed in production and does not cache an uncommitted pack", async () => {
    vi.stubEnv("NODE_ENV", "production"); state.configured = true;
    const pack = { id: "prov-test", tenantId: "test-tenant", tenantEmail: "test@example.com", provisionedAt: new Date().toISOString() } as ProvisionedIndustryPack;
    await expect(upsertIndustryProvision(pack)).rejects.toThrow();
    await expect(findIndustryProvisionForTenant({ tenantId: pack.tenantId })).rejects.toThrow();
  });
  it("does not misreport missing storage as an empty account in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(findIndustryProvisionForTenant({ email: "test@example.com" })).rejects.toThrow();
  });
});
