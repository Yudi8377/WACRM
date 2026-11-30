import { describe, expect, it } from "vitest";
import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";
import {
  INDUSTRY_PARENT_GROUPS,
  INDUSTRY_SUB_SECTORS,
  getSubSectorByCode,
  getSubSectorsByParentCode,
  inferSubSectorFromText,
} from "@/lib/industry-subsectors";
import {
  buildOfficialActivationReportHtml,
  buildOfficialWhatsAppSummaryText,
  computeOfficialVerificationCode,
  getOfficialReportDocumentNumber,
} from "@/lib/official-activation-report";

describe("12-Group × 54 Sub-Bidang Usaha Breakdown & Official Activation Report (WACRM)", () => {
  it("breaks down all 12 parent groups (TPL-MED-01..TPL-RTL-12) into specific non-overlapping sub-sectors", () => {
    expect(INDUSTRY_PARENT_GROUPS).toHaveLength(12);
    expect(INDUSTRY_SUB_SECTORS.length).toBeGreaterThanOrEqual(50);

    const seenCodes = new Set<string>();
    for (const grp of INDUSTRY_PARENT_GROUPS) {
      const subs = getSubSectorsByParentCode(grp.templateCode);
      expect(subs.length).toBeGreaterThanOrEqual(3);
      for (const s of subs) {
        expect(seenCodes.has(s.code)).toBe(false);
        seenCodes.add(s.code);
        expect(s.parentModelId).toBe(grp.modelId);
        expect(s.specificCategories.length).toBeGreaterThanOrEqual(3);
        expect(s.specificUnits.length).toBeGreaterThanOrEqual(2);
        expect(s.specificDocuments.length).toBeGreaterThanOrEqual(3);
        expect(s.specificWorkflowStages.length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("infers the exact specific sub-sector from real Indonesian business names", () => {
    expect(inferSubSectorFromText("Berkah Laundry Kiloan & Sepatu")?.code).toBe("TPL-KLN-05F");
    expect(inferSubSectorFromText("Bengkel Motor Jaya Servis & Oli")?.code).toBe("TPL-KLN-05E");
    expect(inferSubSectorFromText("Apotek Sehat Farma 24 Jam")?.code).toBe("TPL-RTL-12C");
    expect(inferSubSectorFromText("PT Al-Haramain Travel Umrah & Haji")?.code).toBe("TPL-TRV-08B");
    expect(inferSubSectorFromText("CV Express Cargo & Ekspedisi Trucking")?.code).toBe("TPL-TRV-08C");
    expect(inferSubSectorFromText("Pondok Pesantren Al-Falah")?.code).toBe("TPL-EDU-07B");
    expect(inferSubSectorFromText("BUMDes Maju Sejahtera Desa Sumber")?.code).toBe("TPL-AGR-10C");
  });

  it("generates an official printable A4 activation report and WhatsApp summary with verification seal", () => {
    const sub = getSubSectorByCode("TPL-KLN-05F")!;
    const pack: ProvisionedIndustryPack = {
      id: "prov-laundry-01",
      tenantId: "ten-berkah-laundry",
      tenantEmail: "owner@berkahlaundry.id",
      companyName: "Berkah Laundry Express",
      templateId: "tpl-kln-05",
      templateCode: "TPL-KLN-05",
      templateName: `${sub.name} — [TPL-KLN-05]`,
      subSectorCode: sub.code,
      subSectorName: sub.name,
      reportDocumentNumber: "BA-WACRM-202611-TPLKLN05-0199",
      blueprintVersion: 2,
      modelId: "clinic_service_booking",
      editionId: "pro",
      paymentStatus: "verified_paid",
      paymentRef: "INV-PRO-2026-881",
      licenseKey: "WACRM-PRO-2027-LAUNDRY",
      includedTools: ["Order Cucian & Tag QR", "Notifikasi WA Cucian Selesai"],
      documentTemplates: sub.specificDocuments,
      customCategories: sub.specificCategories.map((c, i) => ({
        id: `sub-cat-${i}`,
        name: c.name,
        description: c.description,
        groupCode: c.groupCode,
        defaultUnit: c.defaultUnit,
      })),
      customUnits: sub.specificUnits.map((u, i) => ({ id: `sub-u-${i}`, code: u.code, name: u.name })),
      provisionedBy: "Publisher HQ",
      provisionedAt: "2026-11-26T15:00:00.000Z",
    };

    const docNo = getOfficialReportDocumentNumber(pack);
    const seal = computeOfficialVerificationCode(pack);
    const html = buildOfficialActivationReportHtml(pack);
    const waText = buildOfficialWhatsAppSummaryText(pack);

    expect(docNo).toBe("BA-WACRM-202611-TPLKLN05-0199");
    expect(seal).toMatch(/^VRF-[0-9A-F]{8}-[0-9A-F]{8}$/);
    expect(html).toContain("Berita Acara &amp; Laporan Resmi Aktivasi Sistem Bidang Usaha");
    expect(html).toContain("[TPL-KLN-05F] Laundry Kiloan, Satuan, Sepatu &amp; Dry Clean");
    expect(html).toContain(seal);
    expect(html).toContain("LUNAS / TERVERIFIKASI");
    expect(html).toContain("Non-Destructive Sync");
    expect(waText).toContain(docNo);
    expect(waText).toContain(sub.code);
  });
});
