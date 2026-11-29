import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BUSINESS_CONTEXT_PROFILES,
  BUSINESS_MODEL_OPTIONS,
  getEditionIndustryAdaptationMeta,
  inferBusinessModelFromText,
  isUntouchedLegacyRetailCategories,
  isUntouchedLegacyRetailCouriers,
  isUntouchedLegacyRetailUnits,
  resolveBusinessContext,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import { editionHasFeature } from "@/lib/editions";
import { evaluateTabAccess } from "@/lib/access-control";
import type { BusinessModelId } from "@/lib/crm-types";
import {
  applyBusinessModelPresetToMasterData,
  getDefaultMasterData,
  loadLocalMasterData,
  saveLocalMasterData,
} from "@/lib/store-profile";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  setItem(key: string, value: string) {
    this.store.set(key, value);
  }
}

describe("Adaptive Business Context Engine (12 Sectors)", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const storage = new MemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: storage },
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

  it("auto-detects all 12 sectors including PT. MBC BOJONEGORO INFO CYBERMEDIA and MMURIA ARCH", () => {
    expect(
      inferBusinessModelFromText({ businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA" }).modelId,
    ).toBe("media_agency");
    expect(
      inferBusinessModelFromText({ businessName: "Portal Berita Radar Kediri" }).modelId,
    ).toBe("media_agency");
    expect(inferBusinessModelFromText({ businessName: "MMURIA ARCH" }).modelId).toBe(
      "custom_manufacturing",
    );
    expect(
      inferBusinessModelFromText({ businessName: "Bengkel GRC Krawangan & Listplank" }).modelId,
    ).toBe("custom_manufacturing");
    expect(
      inferBusinessModelFromText({ businessName: "CV. Karya Konstruksi & Kontraktor Sipil" }).modelId,
    ).toBe("construction_property");
    expect(
      inferBusinessModelFromText({ businessName: "Kantor Konsultan Pajak & Notaris" }).modelId,
    ).toBe("professional_services");
    expect(
      inferBusinessModelFromText({ businessName: "Klinik Pratama & Apotek Sehat" }).modelId,
    ).toBe("clinic_service_booking");
    expect(
      inferBusinessModelFromText({ businessName: "Rental Mobil & Villa Homestay" }).modelId,
    ).toBe("rental_hospitality");
    expect(
      inferBusinessModelFromText({ businessName: "Lembaga Kursus & Bimbel Cerdas" }).modelId,
    ).toBe("education_training");
    expect(
      inferBusinessModelFromText({ businessName: "Biro Travel Umrah & Wisata" }).modelId,
    ).toBe("travel_logistics");
    expect(
      inferBusinessModelFromText({ businessName: "Warung Kopi & Katering Nusantara" }).modelId,
    ).toBe("fnb_catering");
    expect(inferBusinessModelFromText({ businessName: "BUMDes Maju Makmur" }).modelId).toBe(
      "agribusiness_coop",
    );
    expect(
      inferBusinessModelFromText({ businessName: "Distributor Grosir Sembako Nasional" }).modelId,
    ).toBe("b2b_distributor");
    expect(inferBusinessModelFromText({ businessName: "Toko Maju Bersama" }).modelId).toBe(
      "retail_trade",
    );
  });

  it("prioritizes explicit businessModel over keyword auto-inference", () => {
    const resolved = resolveBusinessContext({
      businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA",
      businessModel: "professional_services",
    });
    expect(resolved.modelId).toBe("professional_services");
    expect(resolved.autoDetected).toBe(false);

    const inferred = resolveBusinessContext({
      businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA",
    });
    expect(inferred.modelId).toBe("media_agency");
    expect(inferred.autoDetected).toBe(true);
  });

  it("defines complete adaptive navigation, master data, and SEO presets for all 12 sectors without retail leaks", () => {
    expect(BUSINESS_MODEL_OPTIONS).toHaveLength(12);
    const allIds = Object.keys(BUSINESS_CONTEXT_PROFILES) as BusinessModelId[];
    expect(allIds).toHaveLength(12);

    for (const id of allIds) {
      const profile = BUSINESS_CONTEXT_PROFILES[id];
      expect(profile.masterData.defaultCategories.length).toBeGreaterThanOrEqual(4);
      expect(profile.masterData.defaultUnits.length).toBeGreaterThanOrEqual(4);
      expect(profile.nav.priorityCoreOrder.length).toBeGreaterThanOrEqual(4);
      expect(profile.seoDefaults.industryLabel.length).toBeGreaterThan(3);
      expect(profile.seoDefaults.primaryKeyword.length).toBeGreaterThan(3);
      expect(profile.seoDefaults.titleTemplate("PT Uji", "Bojonegoro")).toContain("Bojonegoro");

      // Non-retail sectors must never leak legacy retail "Skincare & Herbal" or "Perangkat POS" defaults
      if (id !== "retail_trade") {
        const names = profile.masterData.defaultCategories.map((c) => c.name.toLowerCase());
        expect(names.some((n) => n === "skincare & herbal" || n.includes("perangkat pos"))).toBe(
          false,
        );
      }
    }
  });

  it("keeps backward-compatible retail defaults when businessModel is omitted or retail_trade", () => {
    const defaultRetail = getDefaultMasterData();
    const explicitRetail = getDefaultMasterData("retail_trade");
    expect(defaultRetail.categories.map((c) => c.id)).toEqual([
      "cat-1",
      "cat-2",
      "cat-3",
      "cat-4",
      "cat-5",
    ]);
    expect(explicitRetail.categories.length).toBe(5);
    expect(defaultRetail.couriers.length).toBe(4);
    expect(isUntouchedLegacyRetailCategories(defaultRetail.categories)).toBe(true);
    expect(isUntouchedLegacyRetailUnits(defaultRetail.units)).toBe(true);
    expect(isUntouchedLegacyRetailCouriers(defaultRetail.couriers)).toBe(true);
  });

  it("adapts Media/Cybermedia Master Data & hides parcel couriers, QR arrival, and warehouse menus", () => {
    const mediaMaster = getDefaultMasterData("media_agency");
    const codes = mediaMaster.categories.map((c) => c.groupCode);
    expect(codes).toEqual(["ADV", "BNR", "MOU", "LPT", "SPN"]);
    expect(mediaMaster.units.map((u) => u.code)).toContain("tayang");
    expect(mediaMaster.couriers).toEqual([]);

    const mediaProfile = BUSINESS_CONTEXT_PROFILES.media_agency;
    expect(mediaProfile.masterData.showCouriersTab).toBe(false);
    expect(mediaProfile.masterData.showQrArrivalButton).toBe(false);
    expect(mediaProfile.nav.hiddenTabs).toContain("qr_scanner");
    expect(mediaProfile.nav.hiddenTabs).toContain("erp");
  });

  it("auto-migrates untouched legacy retail defaults in localStorage for non-retail tenants while preserving custom entries", () => {
    const tenantId = "tenant-mbc-bojonegoro";
    const legacyRetail = getDefaultMasterData("retail_trade");
    saveLocalMasterData(tenantId, legacyRetail);

    // Loading as media_agency automatically replaces untouched retail defaults
    const migrated = loadLocalMasterData(tenantId, "media_agency");
    expect(migrated.categories.map((c) => c.groupCode)).toEqual(["ADV", "BNR", "MOU", "LPT", "SPN"]);
    expect(migrated.units.map((u) => u.code)).toContain("tayang");
    expect(migrated.couriers).toEqual([]);

    // Custom user categories must NEVER be overwritten
    const customTenant = "tenant-mbc-custom";
    saveLocalMasterData(customTenant, {
      ...legacyRetail,
      categories: [
        {
          id: "cat-custom-1",
          name: "Iklan Khusus Pemkab",
          description: "Kontrak publikasi pemerintah daerah",
          groupCode: "PKB",
        },
      ],
    });
    const preserved = loadLocalMasterData(customTenant, "media_agency");
    expect(preserved.categories).toHaveLength(1);
    expect(preserved.categories[0]?.name).toBe("Iklan Khusus Pemkab");

    // Explicit 1-click preset sync replaces with sector preset while keeping payment accounts
    const synced = applyBusinessModelPresetToMasterData(
      customTenant,
      "custom_manufacturing",
      preserved,
    );
    expect(synced.categories.map((c) => c.groupCode)).toEqual(["KRW", "LSP", "KBH", "BHN", "PSG"]);
    expect(synced.paymentAccounts).toHaveLength(preserved.paymentAccounts.length);
  });

  it("enforces subscription-tiered business adaptation: locked on Starter UMKM, scaled on Pro/Enterprise, FULL on Sovereign", () => {
    // 1. Starter UMKM (Gratis): ALWAYS locked to standard UMKM retail_trade
    const starterMeta = getEditionIndustryAdaptationMeta("starter");
    expect(starterMeta.tier).toBe("locked_umkm");
    expect(starterMeta.unlocked).toBe(false);
    expect(starterMeta.fullUnlimited).toBe(false);
    expect(editionHasFeature("starter", "industry_adaptation_pro")).toBe(false);
    expect(evaluateTabAccess("starter", "owner", "operations_vertical").allowed).toBe(false);

    const starterCtx = resolveBusinessContext(
      {
        businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA",
        businessModel: "media_agency",
      },
      undefined,
      { editionId: "starter" },
    );
    expect(starterCtx.modelId).toBe("retail_trade");
    expect(starterCtx.adaptationLocked).toBe(true);
    expect(starterCtx.adaptationTier).toBe("locked_umkm");
    expect(starterCtx.detectedRecommendedModelId).toBe("media_agency");

    // 2. Growth Pro: unlocks 1 active sector + operations_vertical tab
    const proMeta = getEditionIndustryAdaptationMeta("pro");
    expect(proMeta.tier).toBe("pro_adaptive");
    expect(proMeta.unlocked).toBe(true);
    expect(proMeta.maxActiveSectors).toBe(1);
    expect(proMeta.fullUnlimited).toBe(false);
    expect(evaluateTabAccess("pro", "owner", "operations_vertical").allowed).toBe(true);

    const proCtx = resolveBusinessContext(
      { businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA" },
      undefined,
      { editionId: "pro" },
    );
    expect(proCtx.modelId).toBe("media_agency");
    expect(proCtx.adaptationLocked).toBe(false);
    expect(proCtx.adaptationTier).toBe("pro_adaptive");

    // 3. Enterprise AI: unlocks all 12 sectors
    const entMeta = getEditionIndustryAdaptationMeta("enterprise");
    expect(entMeta.tier).toBe("enterprise_adaptive");
    expect(entMeta.maxActiveSectors).toBe(12);
    expect(entMeta.fullUnlimited).toBe(false);
    expect(editionHasFeature("enterprise", "industry_adaptation_enterprise")).toBe(true);
    expect(editionHasFeature("enterprise", "industry_adaptation_sovereign_full")).toBe(false);

    // 4. Sovereign Corporate: FULL unlimited access
    const sovMeta = getEditionIndustryAdaptationMeta("sovereign");
    expect(sovMeta.tier).toBe("sovereign_full");
    expect(sovMeta.fullUnlimited).toBe(true);
    expect(sovMeta.canUseMultiDivision).toBe(true);
    expect(sovMeta.canUseCustomPublisherBlueprints).toBe(true);
    expect(editionHasFeature("sovereign", "industry_adaptation_sovereign_full")).toBe(true);

    // 5. Publisher HQ Provisioned Pack applies for paid tiers and is ignored on starter
    const pack: ProvisionedIndustryPack = {
      id: "prov-1",
      tenantId: "ten-mbc",
      templateId: "tpl-media-cybermedia",
      templateCode: "TPL-MED-01",
      templateName: "Media, Cybermedia, Portal Berita & Agensi",
      modelId: "media_agency",
      editionId: "sovereign",
      paymentStatus: "verified_paid",
      includedTools: ["Master Data Iklan", "Kontrak MOU"],
      documentTemplates: ["MOU Media"],
      provisionedBy: "Publisher HQ",
      provisionedAt: new Date().toISOString(),
    };

    const starterWithPack = resolveBusinessContext(
      { businessName: "Toko Umum" },
      undefined,
      { editionId: "starter", provisionedPack: pack },
    );
    expect(starterWithPack.modelId).toBe("retail_trade");
    expect(starterWithPack.adaptationLocked).toBe(true);

    const sovereignWithPack = resolveBusinessContext(
      { businessName: "Holding Nasional" },
      undefined,
      { editionId: "sovereign", provisionedPack: pack },
    );
    expect(sovereignWithPack.modelId).toBe("media_agency");
    expect(sovereignWithPack.adaptationLocked).toBe(false);
    expect(sovereignWithPack.provisionedPack?.templateCode).toBe("TPL-MED-01");
  });
});
