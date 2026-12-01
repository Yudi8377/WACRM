import { beforeEach, describe, expect, it } from "vitest";
import { authenticateRegisteredTenant, recordTenantRegistration, resetMemoryTenantRegistryForTest } from "@/lib/publisher-sync";
describe("legacy account without password", () => {
  beforeEach(() => resetMemoryTenantRegistryForTest());
  it("never grants access or claims the account from an arbitrary password", async () => {
    await recordTenantRegistration({ fullName: "Owner", businessName: "Shop", email: "legacy@example.com", phone: "", city: "Kediri", platform: "web", editionId: "starter" });
    const result = await authenticateRegisteredTenant("legacy@example.com", "arbitrary-password-123");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("pemulihan");
  });
});
