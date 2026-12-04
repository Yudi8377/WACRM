import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  session: null as null | { email: string; tenantId: string },
  tenant: null as Record<string, unknown> | null,
  pack: null as Record<string, unknown> | null,
}));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => true }));
vi.mock("@/lib/data-security", () => ({ getCommercialSessionFromRequest: () => state.session }));
vi.mock("@/lib/publisher-sync", () => ({ findRegisteredTenantByEmail: async () => state.tenant }));
vi.mock("@/lib/industry-provisioning-store", () => ({ findIndustryProvisionForTenant: async () => state.pack }));
import { issueSignedLicenseKey } from "@/lib/license-crypto";
import { POST } from "@/app/api/license/verify/route";
const key = issueSignedLicenseKey({ editionId: "sovereign", expiryYear: 2099, expiryMonth: 12, maxSeats: 10 });
const req = () => new Request("https://wacrm.example/api/license/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", licenseKey: key }) });
describe("production license authorization", () => {
  beforeEach(() => { vi.stubEnv("NODE_ENV", "production"); state.session = null; state.tenant = null; state.pack = null; });
  afterEach(() => vi.unstubAllEnvs());
  it("does not accept a syntactically valid public-checksum key without a signed-in account", async () => { expect((await POST(req())).status).toBe(401); });
  it("rejects valid-looking but unregistered keys", async () => { state.session = { email: "owner@example.com", tenantId: "t1" }; expect((await POST(req())).status).toBe(422); });
  it("requires both an active account and matching verified paid provisioning", async () => {
    state.session = { email: "owner@example.com", tenantId: "t1" };
    state.tenant = { id: "t1", licenseStatus: "active", editionId: "sovereign", licenseKey: key };
    expect((await POST(req())).status).toBe(422);
    state.pack = { tenantId: "t1", editionId: "sovereign", paymentStatus: "verified_paid", licenseKey: key };
    expect((await POST(req())).status).toBe(200);
  });
});
