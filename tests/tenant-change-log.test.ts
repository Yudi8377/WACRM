import { beforeEach, describe, expect, it } from "vitest";
import { POST as postProfileSync } from "@/app/api/tenant/profile-sync/route";
import {
  GET as getPublisherChanges,
  PATCH as patchPublisherChanges,
} from "@/app/api/publisher/tenant-changes/route";
import { POST as postVillageProfile } from "@/app/api/village/profile/route";
import {
  getPublisherSyncSecret,
  recordTenantRegistration,
  resetMemoryTenantRegistryForTest,
} from "@/lib/publisher-sync";
import { resetMemoryTenantChangeLogsForTest } from "@/lib/tenant-change-log";
import { resetMemoryVillageProfilesForTest } from "@/lib/village-sync";

describe("Customer Data Change Tracking & Publisher HQ Notification API", () => {
  beforeEach(() => {
    resetMemoryTenantRegistryForTest();
    resetMemoryTenantChangeLogsForTest();
    resetMemoryVillageProfilesForTest();
  });

  it("captures exact before/after field diffs when a customer updates business profile, NPWP & WhatsApp", async () => {
    await recordTenantRegistration({
      fullName: "Budi Santoso",
      businessName: "Toko Maju Lama",
      email: "budi@tokomaju.id",
      phone: "62811112222",
      city: "Kediri",
      platform: "web",
      editionId: "pro",
    });

    const res = await postProfileSync(
      new Request("http://localhost/api/tenant/profile-sync", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.22.1.1", "x-publisher-sync-secret": getPublisherSyncSecret() },
        body: JSON.stringify({
          email: "budi@tokomaju.id",
          businessName: "PT Maju Bersama Nusantara",
          fullName: "Budi Santoso, S.E.",
          phone: "0812-9988-7766",
          city: "Surabaya",
          npwp: "09.123.456.7-655.000",
          customDomain: "crm.majubersama.co.id",
        }),
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      ok: boolean;
      changedCount: number;
      change: {
        id: string;
        changeType: string;
        changedFields: Array<{ field: string; before: string; after: string }>;
      };
    };
    expect(data.ok).toBe(true);
    expect(data.changedCount).toBeGreaterThanOrEqual(5);
    expect(data.change.changeType).toBe("billing_identity_updated");

    const bizDiff = data.change.changedFields.find((f) => f.field === "businessName");
    expect(bizDiff?.before).toBe("Toko Maju Lama");
    expect(bizDiff?.after).toBe("PT Maju Bersama Nusantara");

    const npwpDiff = data.change.changedFields.find((f) => f.field === "npwp");
    expect(npwpDiff?.after).toBe("09.123.456.7-655.000");

    // Re-saving identical values must NOT emit a duplicate change log
    const noopRes = await postProfileSync(
      new Request("http://localhost/api/tenant/profile-sync", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.22.1.2", "x-publisher-sync-secret": getPublisherSyncSecret() },
        body: JSON.stringify({
          email: "budi@tokomaju.id",
          businessName: "PT Maju Bersama Nusantara",
          fullName: "Budi Santoso, S.E.",
          phone: "0812-9988-7766",
          city: "Surabaya",
          npwp: "09.123.456.7-655.000",
          customDomain: "crm.majubersama.co.id",
        }),
      }),
    );
    const noopData = (await noopRes.json()) as { changedCount: number; change: unknown };
    expect(noopData.changedCount).toBe(0);
    expect(noopData.change).toBeNull();
  });

  it("logs village UMKM census updates and secures GET/PATCH /api/publisher/tenant-changes", async () => {
    await postVillageProfile(
      new Request("http://localhost/api/village/profile", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.22.1.3" },
        body: JSON.stringify({
          email: "nanas@desa.id",
          businessName: "Keripik Nanas Kelud",
          villageCode: "DESA-KDR-001",
          villageName: "Desa Sumberagung",
          dusun: "Dusun Krajan",
          permanentWorkers: 4,
          hasNib: true,
          hasQris: true,
        }),
      }),
    );

    // Reject unauthorized GET
    const unauth = await getPublisherChanges(
      new Request("http://localhost/api/publisher/tenant-changes"),
    );
    expect(unauth.status).toBe(401);

    // Authorized GET returns the unread village census update
    const authRes = await getPublisherChanges(
      new Request("http://localhost/api/publisher/tenant-changes", {
        headers: { "x-publisher-sync-secret": getPublisherSyncSecret() },
      }),
    );
    expect(authRes.status).toBe(200);
    const payload = (await authRes.json()) as {
      ok: boolean;
      summary: { total: number; unread: number; flagged: number };
      changes: Array<{ id: string; changeType: string; reviewStatus: string }>;
    };
    expect(payload.ok).toBe(true);
    expect(payload.summary.unread).toBe(1);
    expect(payload.changes[0].changeType).toBe("village_profile_updated");

    // Flag the change with an admin note
    const flagRes = await patchPublisherChanges(
      new Request("http://localhost/api/publisher/tenant-changes", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": getPublisherSyncSecret(),
        },
        body: JSON.stringify({
          id: payload.changes[0].id,
          reviewStatus: "flagged",
          reviewedBy: "Super Admin",
          reviewerNote: "Verifikasi NIB bersama Sekdes",
        }),
      }),
    );
    expect(flagRes.status).toBe(200);
    const afterFlagRes = await getPublisherChanges(
      new Request("http://localhost/api/publisher/tenant-changes", {
        headers: { "x-publisher-sync-secret": getPublisherSyncSecret() },
      }),
    );
    const afterFlag = (await afterFlagRes.json()) as {
      summary: { unread: number; flagged: number };
      changes: Array<{ reviewStatus: string; reviewerNote: string | null }>;
    };
    expect(afterFlag.summary.unread).toBe(0);
    expect(afterFlag.summary.flagged).toBe(1);
    expect(afterFlag.changes[0].reviewerNote).toBe("Verifikasi NIB bersama Sekdes");
  });
});
