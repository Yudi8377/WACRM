import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BUSINESS_CONTEXT_PROFILES,
  BUSINESS_MODEL_OPTIONS,
  inferBusinessModelFromText,
  isUntouchedLegacyRetailCategories,
  isUntouchedLegacyRetailCouriers,
  isUntouchedLegacyRetailUnits,
  resolveBusinessContext,
} from "@/lib/business-context-engine";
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
});
