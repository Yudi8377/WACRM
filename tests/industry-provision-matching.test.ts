import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
const shared = vi.hoisted(() => ({ db: null as PGlite | null }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => true, getDbPool: () => ({ query: (sql: string, args?: unknown[]) => shared.db!.query(sql, args) }) }));
import { upsertIndustryProvision, findIndustryProvisionForTenant } from "@/lib/industry-provisioning-store";
import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";

describe("provision tenant matching", () => {
  beforeAll(async () => { shared.db = new PGlite(); await shared.db.waitReady; });
  afterAll(async () => { await shared.db?.close(); });
  it("never selects a different tenant when identifiers conflict", async () => {
    const pack = { id: "prov-1", tenantId: "tenant-a", tenantEmail: "a@example.com", companyName: "A", templateId: "tpl-a", templateCode: "A", templateName: "Test", modelId: "retail_trade", editionId: "pro", paymentStatus: "verified_paid", licenseKey: "key-a", provisionedBy: "test", provisionedAt: new Date().toISOString(), includedTools: [], documentTemplates: [] } as ProvisionedIndustryPack;
    await upsertIndustryProvision(pack);
    expect((await findIndustryProvisionForTenant({ email: "a@example.com" }))?.id).toBe("prov-1");
    expect(await findIndustryProvisionForTenant({ email: "a@example.com", licenseKey: "key-b" })).toBeNull();
    expect(await findIndustryProvisionForTenant({ email: "b@example.com", licenseKey: "key-a" })).toBeNull();
  });
});
