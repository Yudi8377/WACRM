import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resolveBusinessContext,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import {
  loadBlueprintSyncHistory,
  loadTenantAccountingBlueprint,
  syncWorkspaceWithProvisionedBlueprint,
} from "@/lib/industry-blueprint-sync";
import {
  getDefaultMasterData,
  getDefaultStoreProfile,
  loadLocalMasterData,
  saveLocalMasterData,
} from "@/lib/store-profile";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

describe("Dynamic WACRM System Updater (Master Data, Accounting COA, Menus & AI Sync)", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: new MemoryStorage() },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, "window");
    } else {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  const heavyEquipmentPackV1: ProvisionedIndustryPack = {
    id: "prov-heavy-1",
    tenantId: "ten-heavy-01",
    tenantEmail: "direksi@kalimantanheavy.co.id",
    companyName: "PT Kalimantan Heavy Rental",
    templateId: "tpl-ai-heavy",
    templateCode: "TPL-ALB-15",
    templateName: "Penyewaan Alat Berat & Tambang",
    blueprintVersion: 1,
    modelId: "rental_hospitality",
    editionId: "sovereign",
    paymentStatus: "verified_paid",
    includedTools: ["Master Armada Alat Berat", "Timesheet HM", "Akuntansi Solar"],
    documentTemplates: ["Kontrak Sewa HM", "Timesheet Operator", "BAST Mobilisasi"],
    customCategories: [
      { id: "ai-cat-1", name: "Sewa Excavator (HM)", description: "Unit Excavator", groupCode: "EXC", defaultUnit: "hm" },
      { id: "ai-cat-2", name: "Solar Industri (HSD)", description: "BBM Proyek", groupCode: "BBM", defaultUnit: "liter" },
    ],
    customUnits: [
      { id: "ai-u-1", code: "hm", name: "Hour Meter" },
      { id: "ai-u-2", code: "ret", name: "Ritase" },
    ],
    customCouriers: [
      { id: "ai-cur-1", code: "LWB", name: "Armada Lowbed Internal", serviceType: "Mobilisasi Site", estimatedDays: "1 hari", baseRate: 3500000, isActive: true },
    ],
    systemBlueprint: {
      blueprintVersion: 1,
      generatedByAi: true,
      shortLabel: "Alat Berat",
      fullLabel: "Penyewaan Alat Berat & Tambang",
      nav: {
        hiddenTabs: ["qr_scanner"],
        labelOverrides: {
          operations_vertical: { label: "Kontrak Alat, HM & SPK", shortLabel: "Kontrak HM" },
          accounting: { label: "Akuntansi & Biaya Solar", shortLabel: "Akuntansi" },
        },
      },
      masterData: {
        heading: "Master Data Armada Alat Berat, Solar & Sparepart",
        productsTabLabel: "Armada & Material",
      },
      accounting: {
        incomeCategories: ["Pendapatan Sewa Alat Berat (HM)", "Pendapatan Mobilisasi Lowbed"],
        expenseCategories: ["Solar Industri (HSD)", "Sparepart Hydraulic", "Premi HM Operator"],
        capitalCategories: ["Investasi Unit Alat Berat"],
        coaAccounts: [
          { code: "1101", name: "Kas Operasional Proyek", type: "asset" },
          { code: "1501", name: "Aset Tetap Armada Alat Berat", type: "asset" },
          { code: "4101", name: "Pendapatan Sewa HM", type: "revenue" },
          { code: "5101", name: "Biaya Solar & Maintenance", type: "cogs" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh 23 Sewa Harta 2%",
          defaultPphRate: 0.02,
          notes: "Tagihan sewa alat berat dikenakan PPh 23 2%.",
        },
      },
      operations: {
        kpiLabels: ["Unit Aktif", "Total HM", "Mobilisasi", "Lunas"],
        workflowStages: ["Survey Site", "Kontrak HM", "Kirim Lowbed", "Invoice"],
        defaultOrderLabel: "Kontrak Sewa HM",
      },
      voiceQuickPrompts: [
        { label: "Omzet HM", prompt: "Ringkasan omzet sewa alat berat hari ini" },
      ],
    },
    provisionedBy: "Publisher HQ",
    provisionedAt: "2026-11-26T10:00:00.000Z",
  };

  it("non-destructively updates Master Data, Accounting COA, Store Profile & Audit Log while keeping user custom rows", () => {
    const tenantId = "ten-heavy-01";
    const baseMaster = getDefaultMasterData("retail_trade");
    // Simulate a user who already added their own custom category + payment account before upgrade
    saveLocalMasterData(tenantId, {
      ...baseMaster,
      categories: [
        ...baseMaster.categories,
        { id: "user-cat-99", name: "Aset Khusus Direktur", description: "Kategori manual user", groupCode: "USR" },
      ],
    });

    const profile = {
      ...getDefaultStoreProfile(),
      businessName: "PT Kalimantan Heavy Rental",
      address: "Balikpapan, Kaltim",
    };

    const first = syncWorkspaceWithProvisionedBlueprint({
      tenantId,
      storeProfile: profile,
      pack: heavyEquipmentPackV1,
    });

    expect(first.changed).toBe(true);
    expect(first.updatedStoreProfile.businessModel).toBe("rental_hospitality");
    expect(first.updatedStoreProfile.businessName).toBe("PT Kalimantan Heavy Rental");
    expect(first.updatedStoreProfile.address).toBe("Balikpapan, Kaltim");

    // Master Data updated with AI categories + preserved user's own manual category & payment accounts!
    const masterAfter = loadLocalMasterData(tenantId, "rental_hospitality");
    expect(masterAfter.categories.some((c) => c.groupCode === "EXC")).toBe(true);
    expect(masterAfter.categories.some((c) => c.id === "user-cat-99")).toBe(true);
    expect(masterAfter.units.some((u) => u.code === "hm")).toBe(true);
    expect(masterAfter.couriers.some((c) => c.name === "Armada Lowbed Internal")).toBe(true);
    expect(masterAfter.paymentAccounts.length).toBe(baseMaster.paymentAccounts.length);

    // Accounting COA + Categories + Tax Profile updated automatically!
    const accAfter = loadTenantAccountingBlueprint(tenantId);
    expect(accAfter?.coaAccounts.some((a) => a.code === "1501")).toBe(true);
    expect(accAfter?.expenseCategories).toContain("Solar Industri (HSD)");
    expect(accAfter?.taxProfile.defaultPphLabel).toContain("PPh 23");

    // Audit log recorded
    const history = loadBlueprintSyncHistory(tenantId);
    expect(history).toHaveLength(1);
    expect(history[0]?.blueprintVersion).toBe(1);

    // Calling again with identical v1 is idempotent (no redundant writes)
    const repeat = syncWorkspaceWithProvisionedBlueprint({
      tenantId,
      storeProfile: first.updatedStoreProfile,
      pack: heavyEquipmentPackV1,
    });
    expect(repeat.changed).toBe(false);

    // Pushing v2 from Publisher HQ triggers clean upgrade!
    const v2Pack: ProvisionedIndustryPack = {
      ...heavyEquipmentPackV1,
      blueprintVersion: 2,
      provisionedAt: "2026-11-26T12:00:00.000Z",
      customCategories: [
        ...heavyEquipmentPackV1.customCategories!,
        { id: "ai-cat-3", name: "Jasa Mekanik Site", description: "Servis lapangan", groupCode: "MKN", defaultUnit: "shift" },
      ],
    };
    const second = syncWorkspaceWithProvisionedBlueprint({
      tenantId,
      storeProfile: first.updatedStoreProfile,
      pack: v2Pack,
    });
    expect(second.changed).toBe(true);
    expect(loadLocalMasterData(tenantId, "rental_hospitality").categories.some((c) => c.groupCode === "MKN")).toBe(
      true,
    );
    expect(loadBlueprintSyncHistory(tenantId)).toHaveLength(2);
  });

  it("overlays dynamic nav, master data, accounting COA & voice prompts in resolveBusinessContext for paid tiers only", () => {
    const sovCtx = resolveBusinessContext(
      { businessName: "PT Kalimantan Heavy Rental" },
      undefined,
      { editionId: "sovereign", provisionedPack: heavyEquipmentPackV1 },
    );
    expect(sovCtx.shortLabel).toBe("Alat Berat");
    expect(sovCtx.nav.labelOverrides.operations_vertical?.shortLabel).toBe("Kontrak HM");
    expect(sovCtx.masterData.heading).toBe("Master Data Armada Alat Berat, Solar & Sparepart");
    expect(sovCtx.accounting?.coaAccounts.some((a) => a.code === "1501")).toBe(true);
    expect(sovCtx.voiceQuickPrompts?.[0]?.label).toBe("Omzet HM");

    // Starter UMKM stays strictly locked to standard retail mode
    const starterCtx = resolveBusinessContext(
      { businessName: "PT Kalimantan Heavy Rental" },
      undefined,
      { editionId: "starter", provisionedPack: heavyEquipmentPackV1 },
    );
    expect(starterCtx.adaptationLocked).toBe(true);
    expect(starterCtx.modelId).toBe("retail_trade");
    expect(starterCtx.nav.labelOverrides.operations_vertical).toBeUndefined();
  });
});
