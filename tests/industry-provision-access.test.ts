import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: null as null | { email: string; tenantId: string }, lookup: vi.fn(), publisher: false, active: true }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => true }));
vi.mock("@/lib/data-security", () => ({ getCommercialSessionFromRequest: () => mocks.session }));
vi.mock("@/lib/publisher-sync", () => ({ verifyPublisherSyncSecret: () => mocks.publisher, isCommercialSessionAccountActive: async () => mocks.active }));
vi.mock("@/lib/industry-provisioning-store", () => ({ findIndustryProvisionForTenant: mocks.lookup, listAllIndustryProvisions: vi.fn(), upsertIndustryProvision: vi.fn() }));
import { GET } from "@/app/api/publisher/industry-provisioning/route";

describe("industry provision isolation", () => {
  beforeEach(() => { mocks.session = null; mocks.publisher = false; mocks.active = true; mocks.lookup.mockReset(); });
  it("rejects anonymous lookups without accessing the database", async () => {
    const res = await GET(new Request("https://example.com/api/publisher/industry-provisioning?email=other@example.com"));
    expect(res.status).toBe(401); expect(mocks.lookup).not.toHaveBeenCalled();
  });
  it("rejects a different tenant email", async () => {
    mocks.session = { email: "me@example.com", tenantId: "me" };
    const res = await GET(new Request("https://example.com/api/publisher/industry-provisioning?email=other@example.com"));
    expect(res.status).toBe(403); expect(mocks.lookup).not.toHaveBeenCalled();
  });
  it("ignores untrusted workspace id and license, using only authenticated account email", async () => {
    mocks.session = { email: "me@example.com", tenantId: "me" }; mocks.lookup.mockResolvedValue(null);
    const res = await GET(new Request("https://example.com/api/publisher/industry-provisioning?tenantId=other&licenseKey=other"));
    expect(res.status).toBe(200); expect(mocks.lookup).toHaveBeenCalledWith({ email: "me@example.com" });
  });
  it("rejects a valid cookie whose account was deleted, without reading provisioning", async () => {
    mocks.session = { email: "gone@example.com", tenantId: "gone" }; mocks.active = false;
    const res = await GET(new Request("https://example.com/api/publisher/industry-provisioning"));
    expect(res.status).toBe(401); expect(mocks.lookup).not.toHaveBeenCalled();
  });
});
