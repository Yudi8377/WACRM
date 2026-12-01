import { describe, expect, it } from "vitest";
import { buildInitialPublisherState } from "./publisher-store";
import {
  applyCustomerChangeToPublisherState,
  buildCustomerChangesCsv,
  buildCustomerChangesPrintHtml,
  detectTenantSyncDiffs,
} from "./tenant-change-engine";

describe("Publisher HQ Customer Data Change Detection, Reconciliation & Audit Reports", () => {
  it("detects customer data diffs during live sync and avoids duplicate alerts", () => {
    const state = buildInitialPublisherState();
    const target = state.tenants[0];

    const diffs1 = detectTenantSyncDiffs(
      state.tenants,
      [
        {
          id: target.id,
          fullName: `${target.picName} (Owner Baru)`,
          businessName: `${target.companyName} Group`,
          email: target.picEmail,
          phone: "6281234560099",
          city: "Jakarta Selatan",
          npwp: "01.999.888.7-011.000",
          customDomain: "erp.barokahgroup.id",
        },
      ],
      [],
    );

    expect(diffs1).toHaveLength(1);
    expect(diffs1[0].changeType).toBe("billing_identity_updated");
    expect(diffs1[0].changedFields.some((f) => f.field === "businessName")).toBe(true);
    expect(diffs1[0].changedFields.some((f) => f.field === "npwp")).toBe(true);

    // Repeating sync with identical snapshot must not create a second duplicate alert
    const diffs2 = detectTenantSyncDiffs(
      state.tenants,
      [
        {
          id: target.id,
          fullName: `${target.picName} (Owner Baru)`,
          businessName: `${target.companyName} Group`,
          email: target.picEmail,
          phone: "6281234560099",
          city: "Jakarta Selatan",
          npwp: "01.999.888.7-011.000",
          customDomain: "erp.barokahgroup.id",
        },
      ],
      diffs1,
    );
    expect(diffs2).toHaveLength(0);
  });

  it("applies customer changes cleanly to Master Tenants & License Registry and exports CSV/A4 HTML", () => {
    const state = buildInitialPublisherState();
    const target = state.tenants[0];
    const [change] = detectTenantSyncDiffs(
      state.tenants,
      [
        {
          id: target.id,
          fullName: "H. Ahmad Wijaya",
          businessName: "PT Nusantara Baru Sejahtera",
          email: target.picEmail,
          phone: "6285100998877",
          city: "Bandung",
          npwp: "02.555.444.3-422.000",
          customDomain: "app.nusantarabaru.id",
        },
      ],
      [],
    );

    const applied = applyCustomerChangeToPublisherState(state, change);
    expect(applied.appliedFieldCount).toBe(6);
    const updatedTenant = applied.state.tenants.find((t) => t.id === target.id);
    expect(updatedTenant?.companyName).toBe("PT Nusantara Baru Sejahtera");
    expect(updatedTenant?.npwp).toBe("02.555.444.3-422.000");
    expect(updatedTenant?.domain).toBe("app.nusantarabaru.id");

    const updatedLic = applied.state.licenses.find((l) => l.tenantId === target.id);
    expect(updatedLic?.tenantName).toBe("PT Nusantara Baru Sejahtera");
    expect(updatedLic?.domain).toBe("app.nusantarabaru.id");

    const csv = buildCustomerChangesCsv([change]);
    expect(csv).toContain("PT Nusantara Baru Sejahtera");
    expect(csv).toContain("02.555.444.3-422.000");

    const html = buildCustomerChangesPrintHtml([change], state.profile);
    expect(html).toContain("LAPORAN AUDIT PERUBAHAN DATA PELANGGAN");
    expect(html).toContain("PT Nusantara Baru Sejahtera");
  });
});

describe("industry request recognition", () => {
  it("recognizes old customer requests without treating unrelated taglines as activation", async () => {
    const { getRequestedIndustryCode } = await import("./tenant-change-engine");
    const base = {
      id: "change-1", tenantId: "t1", tenantEmail: "test@example.com", businessName: "Toko",
      changeType: "profile_updated" as const, source: "client_settings" as const, summary: "test",
      reviewStatus: "synced_to_crm" as const, reviewedBy: null, reviewedAt: null, reviewerNote: null,
      createdAt: new Date().toISOString(),
    };
    expect(getRequestedIndustryCode({ ...base, changedFields: [{ field: "tagline", label: "Bidang", before: "", after: "Pengajuan Bidang Usaha: [RET-01] Toko (RET)" }] })).toBe("RET-01");
    expect(getRequestedIndustryCode({ ...base, changedFields: [{ field: "tagline", label: "Tagline", before: "", after: "Toko [RET-01]" }] })).toBeNull();
    expect(getRequestedIndustryCode({ ...base, changedFields: [{ field: "tagline", label: "Bidang", before: "", after: "Pengajuan Bidang Usaha: [TPL-RTL-12D] Online Shop, Reseller & E-Commerce Omnichannel (TPL-RTL-12)" }] })).toBe("TPL-RTL-12D");
  });
});
