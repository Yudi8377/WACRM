import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/industry-templates/generate/route";
import { synthesizeIndustryTemplateDeterministically } from "./ai-template-generator";
import { buildProvisionRecordForTenant } from "./industry-templates";

describe("Publisher HQ AI Industry Template Architect & Dynamic System Blueprint", () => {
  it("synthesizes complete specialized blueprints (Heavy Equipment, Palm Oil, EO, Outsourcing) with COA, Tax, Master Data & Nav", () => {
    const heavy = synthesizeIndustryTemplateDeterministically({
      prompt: "Penyewaan alat berat excavator dan dump truck untuk proyek tambang berbasis Hour Meter (HM)",
      targetEdition: "sovereign",
    });

    expect(heavy.template.generatedByAi).toBe(true);
    expect(heavy.template.defaultCategories.some((c) => c.groupCode === "EXC")).toBe(true);
    expect(heavy.template.defaultUnits.some((u) => u.code === "hm")).toBe(true);
    expect(heavy.template.systemBlueprint?.accounting?.coaAccounts.length).toBeGreaterThanOrEqual(7);
    expect(heavy.template.systemBlueprint?.accounting?.taxProfile.defaultPphLabel).toContain("PPh 23");
    expect(heavy.template.systemBlueprint?.nav?.labelOverrides?.operations_vertical?.shortLabel).toBe(
      "Kontrak HM",
    );
    expect(heavy.template.systemBlueprint?.voiceQuickPrompts?.length).toBeGreaterThanOrEqual(4);
    expect(heavy.impactSummary.accountingChanges.length).toBeGreaterThanOrEqual(2);

    const palm = synthesizeIndustryTemplateDeterministically({
      prompt: "Pabrik kelapa sawit PKS penerimaan TBS petani plasma dan penjualan CPO",
    });
    expect(palm.template.defaultCategories.some((c) => c.groupCode === "TBS")).toBe(true);
    expect(palm.template.defaultUnits.some((u) => u.code === "ton")).toBe(true);

    const eo = synthesizeIndustryTemplateDeterministically({
      prompt: "Event Organizer korporat panggung LED sound system dan sponsorship",
    });
    expect(eo.template.defaultCategories.some((c) => c.groupCode === "EVT")).toBe(true);
    expect(eo.template.systemBlueprint?.nav?.hiddenTabs).toContain("erp");

    const security = synthesizeIndustryTemplateDeterministically({
      prompt: "Jasa outsourcing security BUJP satpam dan cleaning service gedung",
    });
    expect(security.template.defaultCategories.some((c) => c.groupCode === "SEC")).toBe(true);
  });

  it("synthesizes a full valid blueprint for arbitrary novel industries not in the 12 built-ins", () => {
    const drone = synthesizeIndustryTemplateDeterministically({
      prompt: "Jasa pemetaan drone lidar dan survei topografi perkebunan",
      companyExample: "PT Aero Survey Nusantara",
    });

    expect(drone.template.name).toContain("pemetaan drone");
    expect(drone.template.systemBlueprint?.accounting?.coaAccounts.length).toBeGreaterThanOrEqual(6);
    expect(drone.template.systemBlueprint?.operations?.workflowStages.length).toBeGreaterThanOrEqual(4);
    expect(drone.template.systemBlueprint?.masterData?.heading).toBeTruthy();

    // Provisioning the AI-generated template propagates full systemBlueprint & blueprintVersion
    const prov = buildProvisionRecordForTenant({
      tenant: {
        id: "ten-aero",
        companyName: "PT Aero Survey Nusantara",
        picEmail: "ops@aerosurvey.id",
      },
      template: drone.template,
      editionId: "sovereign",
      paymentRef: "INV-SOV-2026-99",
      licenseKey: "WACRM-SOV-AERO",
      provisionedBy: "Publisher HQ",
    });
    expect(prov.ok).toBe(true);
    if (prov.ok) {
      expect(prov.record.blueprintVersion).toBe(1);
      expect(prov.record.systemBlueprint?.accounting?.coaAccounts.length).toBeGreaterThanOrEqual(6);
    }
  });

  it("exposes /api/industry-templates/generate with input validation and structured JSON response", async () => {
    const badRes = await POST(
      new Request("http://localhost:3001/api/industry-templates/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "ab" }),
      }),
    );
    expect(badRes.status).toBe(400);

    const okRes = await POST(
      new Request("http://localhost:3001/api/industry-templates/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Penyewaan alat berat excavator tambang dan mobilisasi lowbed",
          targetEdition: "sovereign",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const data = (await okRes.json()) as {
      ok: boolean;
      template: { name: string; systemBlueprint?: { accounting?: { coaAccounts: unknown[] } } };
    };
    expect(data.ok).toBe(true);
    expect(data.template.systemBlueprint?.accounting?.coaAccounts.length).toBeGreaterThanOrEqual(7);
  });
});
