import { describe, expect, it } from "vitest";
import { evaluateTrialStatus } from "@/lib/access-control";
import { issueSignedLicenseKey, verifySignedLicenseKey } from "@/lib/license-crypto";
import {
  recordTenantRegistration,
  resetMemoryTenantRegistryForTest,
  updateRegisteredTenantLicense,
} from "@/lib/publisher-sync";

describe("Flexible License Duration & Custom Trial Window (14/30/60/90d + Exact Date)", () => {
  it("verifies both exact-day YYMMDD signed keys and legacy YYMM keys seamlessly", () => {
    const dayKey = issueSignedLicenseKey({
      editionId: "sovereign",
      expiryYear: 2026,
      expiryMonth: 12,
      expiryDay: 26,
      maxSeats: 9999,
    });
    expect(dayKey).toMatch(/^WACRM-SOV-261226-9999-[0-9A-F]{8}$/);

    const validOnDay = verifySignedLicenseKey(dayKey, new Date("2026-12-26T12:00:00Z"));
    expect(validOnDay.valid).toBe(true);
    expect(validOnDay.expiresAt).toBe("2026-12-26");
    expect(validOnDay.editionId).toBe("sovereign");

    const expiredNextDay = verifySignedLicenseKey(dayKey, new Date("2026-12-27T00:00:01Z"));
    expect(expiredNextDay.valid).toBe(false);
    expect(expiredNextDay.isExpired).toBe(true);

    // Legacy YYMM format still verifies identically
    const monthKey = issueSignedLicenseKey({
      editionId: "sovereign",
      expiryYear: 2029,
      expiryMonth: 12,
      maxSeats: 9999,
    });
    expect(monthKey).toMatch(/^WACRM-SOV-2912-9999-[0-9A-F]{8}$/);
    const verifiedLegacy = verifySignedLicenseKey(monthKey, new Date("2026-11-26T00:00:00Z"));
    expect(verifiedLegacy.valid).toBe(true);
    expect(verifiedLegacy.expiresAt).toBe("2029-12-31");
  });

  it("enforces Publisher-granted Sovereign Corporate 30/60/90-day trial window and downgrades on expiry", () => {
    const startIso = "2026-11-26T00:00:00.000Z";
    const ends60d = "2027-01-25T23:59:59.000Z";
    const key60 = issueSignedLicenseKey({
      editionId: "sovereign",
      expiryYear: 2027,
      expiryMonth: 1,
      expiryDay: 25,
      maxSeats: 9999,
    });

    const session = {
      userId: "ten-berkah",
      email: "panaungan22@gmail.com",
      displayName: "Adi Kurniadi",
      businessName: "Berkah Mulya",
      role: "owner" as const,
      editionId: "sovereign" as const,
      authProvider: "cloud_neon" as const,
      hasPaidLicense: false,
      licenseKey: key60,
      trialEditionId: "sovereign" as const,
      trialStartedAt: startIso,
      trialEndsAt: ends60d,
      signedInAt: startIso,
    };

    const duringTrial = evaluateTrialStatus(session, Date.parse("2026-12-26T00:00:00.000Z"));
    expect(duringTrial.isTrial).toBe(true);
    expect(duringTrial.isExpired).toBe(false);
    expect(duringTrial.effectiveEditionId).toBe("sovereign");
    expect(duringTrial.daysRemaining).toBeGreaterThanOrEqual(30);

    const afterExpiry = evaluateTrialStatus(session, Date.parse("2027-01-26T00:00:01.000Z"));
    expect(afterExpiry.isExpired).toBe(true);
    expect(afterExpiry.effectiveEditionId).toBe("starter");
  });

  it("persists updated trialEndsAt and exact-day key through updateRegisteredTenantLicense", async () => {
    resetMemoryTenantRegistryForTest();
    const created = await recordTenantRegistration({
      fullName: "Adi Kurniadi",
      businessName: "Berkah Mulya",
      email: "berkah-duration-test@wacrm.id",
      platform: "web",
      editionId: "starter",
    });

    const key90 = issueSignedLicenseKey({
      editionId: "sovereign",
      expiryYear: 2027,
      expiryMonth: 2,
      expiryDay: 24,
      maxSeats: 9999,
    });
    const updated = await updateRegisteredTenantLicense({
      tenantId: created.id,
      editionId: "sovereign",
      licenseStatus: "trial",
      licenseKey: key90,
      trialEndsAt: "2027-02-24",
    });

    expect(updated).not.toBeNull();
    expect(updated?.editionId).toBe("sovereign");
    expect(updated?.licenseStatus).toBe("trial");
    expect(updated?.licenseKey).toBe(key90);
    expect(updated?.trialEndsAt.slice(0, 10)).toBe("2027-02-24");
  });
});
