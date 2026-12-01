import { describe, expect, it } from "vitest";
import {
  PUBLISHER_INDUSTRY_TEMPLATES,
  TIER_PROVISIONING_MATRIX,
  buildProvisionRecordForTenant,
  buildTierToolsForTemplate,
  suggestIndustryTemplateForTenant,
} from "./industry-templates";

describe("Publisher HQ Industry Templates & Post-Payment Provisioning", () => {
  it("provides all 12 complete industry templates with categories, units, tools & document templates", () => {
    expect(PUBLISHER_INDUSTRY_TEMPLATES).toHaveLength(12);
    for (const tpl of PUBLISHER_INDUSTRY_TEMPLATES) {
      expect(tpl.code).toMatch(/^TPL-/);
      expect(tpl.proTools.length).toBeGreaterThanOrEqual(3);
      expect(tpl.enterpriseTools.length).toBeGreaterThanOrEqual(3);
      expect(tpl.sovereignFullTools.length).toBeGreaterThanOrEqual(3);
      expect(tpl.documentTemplates.length).toBeGreaterThanOrEqual(3);
      expect(tpl.defaultCategories.length).toBeGreaterThanOrEqual(4);
      expect(tpl.defaultUnits.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("auto-suggests accurate templates for real tenant profiles", () => {
    expect(
      suggestIndustryTemplateForTenant("PT. MBC BOJONEGORO INFO CYBERMEDIA").modelId,
    ).toBe("media_agency");
    expect(suggestIndustryTemplateForTenant("MMURIA ARCH GRC Kerawangan").modelId).toBe(
      "custom_manufacturing",
    );
    expect(suggestIndustryTemplateForTenant("Klinik Estetika Sehat").modelId).toBe(
      "clinic_service_booking",
    );
    expect(suggestIndustryTemplateForTenant("BUMDes Maju Sejahtera").modelId).toBe(
      "agribusiness_coop",
    );
  });

  it("strictly blocks provisioning on Starter UMKM (Free) and scales tools for Pro, Enterprise, and Sovereign FULL", () => {
    expect(TIER_PROVISIONING_MATRIX.starter.canProvision).toBe(false);
    expect(TIER_PROVISIONING_MATRIX.pro.canProvision).toBe(true);
    expect(TIER_PROVISIONING_MATRIX.enterprise.canProvision).toBe(true);
    expect(TIER_PROVISIONING_MATRIX.sovereign.canProvision).toBe(true);

    const mediaTpl = PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.modelId === "media_agency")!;
    const tenant = {
      id: "ten-mbc",
      companyName: "PT. MBC BOJONEGORO INFO CYBERMEDIA",
      picEmail: "redaksi@mbc.co.id",
    };

    const starterRes = buildProvisionRecordForTenant({
      tenant,
      template: mediaTpl,
      editionId: "starter",
      paymentRef: "FREE",
      licenseKey: "",
      provisionedBy: "Publisher HQ",
    });
    expect(starterRes.ok).toBe(false);

    const proTools = buildTierToolsForTemplate(mediaTpl, "pro");
    const entTools = buildTierToolsForTemplate(mediaTpl, "enterprise");
    const sovTools = buildTierToolsForTemplate(mediaTpl, "sovereign");

    expect(proTools.includedTools.length).toBe(mediaTpl.proTools.length);
    expect(proTools.documentTemplates.length).toBe(2);
    expect(entTools.includedTools.length).toBe(
      mediaTpl.proTools.length + mediaTpl.enterpriseTools.length,
    );
    expect(sovTools.includedTools.length).toBe(
      mediaTpl.proTools.length +
        mediaTpl.enterpriseTools.length +
        mediaTpl.sovereignFullTools.length,
    );

    const sovRes = buildProvisionRecordForTenant({
      tenant,
      template: mediaTpl,
      editionId: "sovereign",
      paymentRef: "INV-SOV-001",
      licenseKey: "WACRM-SOV-TEST",
      provisionedBy: "Publisher HQ",
    });
    expect(sovRes.ok).toBe(true);
    if (sovRes.ok) {
      expect(sovRes.record.editionId).toBe("sovereign");
      expect(sovRes.record.includedTools.length).toBe(sovTools.includedTools.length);
      expect(sovRes.record.modelId).toBe("media_agency");
    }
  });
});

describe("requested online shop provisioning", () => {
  it("builds the exact requested sub-sector while preserving the existing edition", () => {
    const template = PUBLISHER_INDUSTRY_TEMPLATES.find((item) => item.code === "TPL-RTL-12")!;
    const result = buildProvisionRecordForTenant({
      tenant: { id: "test-tenant", companyName: "Toko Contoh", picEmail: "owner@example.test" },
      template, subSectorCode: "TPL-RTL-12D", editionId: "sovereign",
      licenseKey: "test-license", paymentRef: "test-existing-ref", provisionedBy: "Publisher HQ",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.record).toMatchObject({
      modelId: "retail_trade", templateCode: "TPL-RTL-12", subSectorCode: "TPL-RTL-12D",
      subSectorName: "Online Shop, Reseller & E-Commerce Omnichannel", editionId: "sovereign", licenseKey: "test-license",
    });
  });
});
