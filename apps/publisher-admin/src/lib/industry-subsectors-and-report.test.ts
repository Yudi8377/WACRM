import { describe, expect, it } from "vitest";
import {
  INDUSTRY_PARENT_GROUPS,
  getSubSectorsByParentCode,
} from "./industry-subsectors";
import {
  PUBLISHER_INDUSTRY_TEMPLATES,
  applySubSectorToTemplate,
  buildProvisionRecordForTenant,
} from "./industry-templates";
import {
  buildOfficialActivationReportHtml,
  buildWhatsAppShareUrl,
  getOfficialReportDocumentNumber,
} from "./official-activation-report";

describe("Publisher HQ 12-Group Sub-Sector Breakdown & Official Activation Report", () => {
  it("aligns every parent group TPL-MED-01..TPL-RTL-12 with PUBLISHER_INDUSTRY_TEMPLATES", () => {
    expect(INDUSTRY_PARENT_GROUPS).toHaveLength(12);
    for (const grp of INDUSTRY_PARENT_GROUPS) {
      const tpl = PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.code === grp.templateCode);
      expect(tpl, `Missing template ${grp.templateCode}`).toBeDefined();
      expect(tpl?.modelId).toBe(grp.modelId);
      expect(getSubSectorsByParentCode(grp.templateCode).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("applies specific sub-sector blueprint (Laundry vs Bengkel inside TPL-KLN-05) cleanly without category leak", () => {
    const parent = PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.code === "TPL-KLN-05")!;

    const { template: laundryTpl, subSector: laundrySub } = applySubSectorToTemplate(
      parent,
      "TPL-KLN-05F",
    );
    expect(laundrySub?.code).toBe("TPL-KLN-05F");
    expect(laundryTpl.defaultCategories.some((c) => c.groupCode === "KLN")).toBe(true);
    expect(laundryTpl.defaultCategories.some((c) => c.name.toLowerCase().includes("skincare"))).toBe(
      false,
    );
    expect(laundryTpl.defaultUnits.some((u) => u.code === "kg")).toBe(true);
    expect(laundryTpl.systemBlueprint?.nav?.labelOverrides?.operations_vertical?.shortLabel).toBe(
      "Order Laundry",
    );

    const { template: bengkelTpl } = applySubSectorToTemplate(parent, "TPL-KLN-05E");
    expect(bengkelTpl.defaultCategories.some((c) => c.groupCode === "OLI")).toBe(true);
    expect(bengkelTpl.documentTemplates.some((d) => d.includes("PKB"))).toBe(true);
  });

  it("provisions a paid tenant with sub-sector & generates an Official Activation Report + WhatsApp link", () => {
    const parent = PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.code === "TPL-RTL-12")!;
    const res = buildProvisionRecordForTenant({
      tenant: {
        id: "ten-apotek-01",
        companyName: "Apotek Sehat Nusantara",
        picEmail: "apoteker@sehatnusantara.id",
      },
      template: parent,
      subSectorCode: "TPL-RTL-12C",
      editionId: "enterprise",
      paymentRef: "INV-ENT-2026-501",
      licenseKey: "WACRM-ENT-2027-APOTEK",
      provisionedBy: "Publisher HQ",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.record.subSectorCode).toBe("TPL-RTL-12C");
      expect(res.record.subSectorName).toContain("Apotek");
      expect(res.record.reportDocumentNumber).toMatch(/^BA-WACRM-/);

      const html = buildOfficialActivationReportHtml(res.record);
      expect(html).toContain(getOfficialReportDocumentNumber(res.record));
      expect(html).toContain("Apotek, Toko Obat &amp; Alat Kesehatan");

      const waUrl = buildWhatsAppShareUrl(res.record, "081234567890");
      expect(waUrl).toContain("https://wa.me/6281234567890?text=");
      expect(decodeURIComponent(waUrl)).toContain("TPL-RTL-12C");
    }
  });
});
