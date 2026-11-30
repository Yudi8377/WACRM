import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getDefaultAccountingBlueprint,
  inferBusinessModelFromText,
  resolveBusinessContext,
} from "@/lib/business-context-engine";
import type { BusinessModelId } from "@/lib/crm-types";
import {
  buildDefaultMilestones,
  renderCustomJobRabSpkPrintHtml,
  type CustomProductionJob,
} from "@/lib/vertical-operations";
import { getSectorOperationsUiProfile } from "@/lib/vertical-operations-profiles";

const ALL_12_SECTORS: BusinessModelId[] = [
  "media_agency",
  "custom_manufacturing",
  "construction_property",
  "professional_services",
  "clinic_service_booking",
  "rental_hospitality",
  "education_training",
  "travel_logistics",
  "fnb_catering",
  "agribusiness_coop",
  "b2b_distributor",
  "retail_trade",
];

describe("WACRM Zero-Leak 12-Sector Operations & Context Isolation", () => {
  it("isolates professional_services (IT / Konsultan — e.g. akvisio) with zero GRC/Klinik/Media/Rental leaks", () => {
    const profile = getSectorOperationsUiProfile("professional_services");
    expect(profile.defaultSubTab).toBe("services");
    expect(profile.visibleTabs).toEqual(["services", "production", "blueprints"]);
    expect(profile.visibleTabs).not.toContain("media");

    const serialized = JSON.stringify({
      header: [profile.headerBadge, profile.headerTitle, profile.headerSubtitle],
      kpis: profile.kpiLabels,
      projectTab: profile.projectTab,
      serviceTab: profile.serviceTab,
    });

    for (const forbidden of [
      "GRC",
      "Kerawangan",
      "Listplank",
      "Krawangan",
      "Upah Tukang",
      "Pasien",
      "Avanza",
      "SPP",
      "Advertorial",
      "m²",
      "m¹",
    ]) {
      expect(serialized, `Forbidden cross-sector term "${forbidden}" leaked into IT/Pro`).not.toContain(
        forbidden,
      );
    }

    expect(profile.projectTab.codePrefix).toBe("PRJ");
    expect(profile.projectTab.categories.map((c) => c.value)).toContain("it_software_app");
    expect(profile.projectTab.units.map((u) => u.value)).toEqual([
      "paket",
      "modul",
      "hari",
      "jam",
      "unit",
    ]);
    expect(profile.serviceTab.allowedTypes.map((t) => t.value)).not.toContain("rental_sewa");
    expect(profile.serviceTab.allowedTypes.map((t) => t.value)).not.toContain("spp_cicilan");
  });

  it("renders clean IT/Consulting print HTML without Workshop/Upah Tukang/Lokasi Pemasangan", () => {
    const profile = getSectorOperationsUiProfile("professional_services");
    const job: CustomProductionJob = {
      id: "job-it-1",
      spkCode: "PRJ-2611-001",
      projectName: "Pengembangan Portal Web & Mobile ERP",
      clientName: "PT Nusantara Digital",
      clientWhatsapp: "08123456789",
      siteLocation: "Remote / Jakarta",
      category: "it_software_app",
      volumeQty: 1,
      volumeUnit: "paket",
      unitPriceIdr: 45_000_000,
      bomItems: [
        {
          id: "b1",
          materialName: "Cloud Server & Database (1 Tahun)",
          qty: 1,
          unit: "paket",
          unitCostIdr: 3_000_000,
        },
      ],
      laborCostIdr: 18_000_000,
      overheadCostIdr: 2_000_000,
      stage: "production",
      progressPct: 40,
      targetFinishDate: "2026-12-30",
      milestones: buildDefaultMilestones(45_000_000, "2026-11-30", profile.projectTab.midMilestoneLabel),
      notes: "",
      createdAt: "2026-11-30T00:00:00Z",
    };

    const html = renderCustomJobRabSpkPrintHtml(
      job,
      {
        businessName: "akvisio",
        businessTagline: "Solusi IT & Software",
        phone: "08123456789",
        email: "hello@akvisio.id",
        address: "Jl. Teknologi No. 1",
        city: "Jakarta",
        taxId: "01.234.567.8-901.000",
        invoiceFooter: "Terima kasih",
        defaultCourier: "",
        businessModel: "professional_services",
      },
      "spk",
      {
        ...profile.projectTab.printLabels,
        stageLabel: profile.projectTab.stageLabels[job.stage],
      },
    );

    expect(html).toContain("akvisio");
    expect(html).toContain("Biaya Tim Ahli / Developer / Konsultan");
    expect(html).toContain("Mode Kerja / Lokasi Klien");
    expect(html).not.toContain("Workshop Produksi Custom");
    expect(html).not.toContain("Upah Tukang");
    expect(html).not.toContain("Lokasi Pemasangan");
  });

  it("never leaks GRC/Kerawangan/Listplank into any of the 11 non-GRC sectors", () => {
    const nonGrcSectors = ALL_12_SECTORS.filter((m) => m !== "custom_manufacturing");
    for (const modelId of nonGrcSectors) {
      const profile = getSectorOperationsUiProfile(modelId);
      const visibleText = JSON.stringify({
        header: [profile.headerBadge, profile.headerTitle, profile.headerSubtitle],
        kpis: profile.kpiLabels,
        ...(profile.visibleTabs.includes("production") ? { projectTab: profile.projectTab } : {}),
        ...(profile.visibleTabs.includes("services") ? { serviceTab: profile.serviceTab } : {}),
      });
      expect(visibleText, `GRC leaked into ${modelId}`).not.toContain("GRC");
      expect(visibleText, `Kerawangan leaked into ${modelId}`).not.toContain("Kerawangan");
      expect(visibleText, `Listplank leaked into ${modelId}`).not.toContain("Listplank");
      expect(visibleText, `Upah Tukang Cetak leaked into ${modelId}`).not.toContain("Upah Tukang Cetak");
    }
  });

  it("never exposes Media/Iklan/MOU tab to any of the 11 non-media sectors", () => {
    for (const modelId of ALL_12_SECTORS) {
      const profile = getSectorOperationsUiProfile(modelId);
      if (modelId === "media_agency") {
        expect(profile.visibleTabs).toContain("media");
        expect(profile.defaultSubTab).toBe("media");
      } else {
        expect(profile.visibleTabs, `media tab leaked into ${modelId}`).not.toContain("media");
      }
      expect(profile.visibleTabs).toContain(profile.defaultSubTab);
    }
  });

  it("adapts custom_manufacturing sub-sectors accurately (GRC vs Bengkel Las vs Mebel vs Konveksi)", () => {
    const grc = getSectorOperationsUiProfile("custom_manufacturing", "TPL-GRC-02A");
    expect(grc.projectTab.costPresets.some((p) => p.label.includes("GRC Kerawangan"))).toBe(true);

    const las = getSectorOperationsUiProfile("custom_manufacturing", "TPL-GRC-02B");
    expect(las.projectTab.costPresets.some((p) => p.label.includes("Kanopi"))).toBe(true);
    expect(JSON.stringify(las.projectTab)).not.toContain("Kerawangan");

    const mebel = getSectorOperationsUiProfile("custom_manufacturing", "TPL-GRC-02C");
    expect(mebel.projectTab.costPresets.some((p) => p.label.includes("Kitchen Set"))).toBe(true);
    expect(JSON.stringify(mebel.projectTab)).not.toContain("Kerawangan");

    const konveksi = getSectorOperationsUiProfile("custom_manufacturing", "TPL-GRC-02E");
    expect(konveksi.projectTab.costPresets.some((p) => p.label.includes("Konveksi"))).toBe(true);
    expect(JSON.stringify(konveksi.projectTab)).not.toContain("Kerawangan");
  });

  it("keeps accounting blueprints cleanly isolated for IT, Klinik, Pendidikan, and Konstruksi", () => {
    const proAcc = JSON.stringify(getDefaultAccountingBlueprint("professional_services"));
    expect(proAcc).toContain("Developer");
    expect(proAcc).toContain("Cloud Server");
    expect(proAcc).not.toContain("Pasien");
    expect(proAcc).not.toContain("SPP");
    expect(proAcc).not.toContain("Obat");
    expect(proAcc).not.toContain("Klinik");

    const clinicAcc = JSON.stringify(getDefaultAccountingBlueprint("clinic_service_booking"));
    expect(clinicAcc).toContain("Dokter");
    expect(clinicAcc).not.toContain("SPP");

    const eduAcc = JSON.stringify(getDefaultAccountingBlueprint("education_training"));
    expect(eduAcc).toContain("SPP");
    expect(eduAcc).not.toContain("Obat");
    expect(eduAcc).not.toContain("Pasien");

    const conAcc = JSON.stringify(getDefaultAccountingBlueprint("construction_property"));
    expect(conAcc).toContain("Interior");
    expect(conAcc).not.toContain("Fiberglass");
  });

  it("auto-detects IT businesses cleanly via inferBusinessModelFromText and resolveBusinessContext", () => {
    const inferred = inferBusinessModelFromText({
      businessName: "akvisio",
      businessTagline: "Bidang IT & Pengembangan Aplikasi",
    });
    expect(inferred.modelId).toBe("professional_services");

    const ctx = resolveBusinessContext(
      { businessName: "akvisio", businessTagline: "Solusi IT & Software", businessModel: "professional_services" },
      "akvisio",
      { editionId: "enterprise" },
    );
    expect(ctx.modelId).toBe("professional_services");
    expect(ctx.nav.labelOverrides.operations_vertical?.label).toBe("Proyek, RAB & Retainer");
  });

  it("keeps 5 Multi-Agent AI support strictly in Publisher HQ and removed from WACRM client app", () => {
    const root = process.cwd();
    expect(existsSync(path.join(root, "src/components/publisher-hq-support-chat.tsx"))).toBe(false);
    expect(existsSync(path.join(root, "src/app/api/support/publisher-chat/route.ts"))).toBe(false);
    expect(
      existsSync(path.join(root, "apps/publisher-admin/src/lib/publisher-client-ai-engine.ts")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, "apps/publisher-admin/src/app/api/client-chat/route.ts")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, "apps/publisher-admin/src/app/api/whatsapp/webhook/route.ts")),
    ).toBe(true);
    expect(
      existsSync(path.join(root, "apps/publisher-admin/src/app/api/whatsapp/dispatch/route.ts")),
    ).toBe(true);
  });
});
