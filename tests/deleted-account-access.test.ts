import { beforeEach, describe, expect, it } from "vitest";
import {
  authenticateRegisteredTenant,
  recordTenantRegistration,
  resetMemoryTenantRegistryForTest,
} from "@/lib/publisher-sync";

const email = "hapus@example.com";
const password = "KataSandiAman#2026";

describe("permanently deleted accounts", () => {
  beforeEach(() => resetMemoryTenantRegistryForTest());

  it("cannot sign in after deletion from the authoritative store", async () => {
    await recordTenantRegistration({
      fullName: "Pemilik",
      businessName: "Toko",
      email,
      phone: "",
      city: "Kediri",
      platform: "web",
      editionId: "starter",
      password,
    });
    expect((await authenticateRegisteredTenant(email, password)).ok).toBe(true);

    const { deleteRegisteredTenant } = await import("@/lib/publisher-sync");
    const result = await deleteRegisteredTenant({ email });
    expect(result.deleted).toBe(true);

    const after = await authenticateRegisteredTenant(email, password);
    expect(after.ok).toBe(false);
  });

  it("deleting an unknown account reports not deleted without success side effects", async () => {
    const { deleteRegisteredTenant } = await import("@/lib/publisher-sync");
    const result = await deleteRegisteredTenant({ email: "tidak-ada@example.com" });
    expect(result.deleted).toBe(false);
  });
});
