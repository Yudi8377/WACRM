import { describe, expect, it } from "vitest";
import { buildInitialPublisherState } from "./publisher-store";
import {
  buildDefaultBusinessCalcInput,
  buildFiveYearVillageForecast,
  buildInitialVillageEconomyState,
  calculateVillageBusinessModel,
  computeVillageAnalytics,
  mergeLiveVillageOfficials,
  mergeLiveVillageProfiles,
} from "./village-economy-engine";
import {
  buildContextualVillageCsv,
  buildContextualVillageExcelHtml,
  buildContextualVillageReport,
  buildOfficialKurLetterDoc,
  buildOfficialSkuLetterDoc,
  buildVillageCatalogPosterDoc,
  sanitizeVillageLogoUrl,
} from "./village-print-engine";
import type { VillagePrintReportScope } from "./village-economy-types";

describe("M12 Program Ekonomi Desa — Analytics, Forecasting 1–5 Thn & B2G Calculator", () => {
  it("computes complete village KPIs, dusun breakdown, workforce, and KUR prospects", () => {
    const state = buildInitialVillageEconomyState();
    const village = state.villages[0];
    const analytics = computeVillageAnalytics(village, state.producers, state.commodities);

    expect(analytics.producers.length).toBe(12);
    expect(analytics.commodities.length).toBe(7);
    expect(analytics.kpis.monthlyVillageGmvIdr).toBeGreaterThan(400_000_000);
    expect(analytics.kpis.annualizedVillageGmvIdr).toBe(analytics.kpis.monthlyVillageGmvIdr * 12);
    expect(analytics.kpis.totalWorkers).toBe(
      analytics.kpis.permanentWorkers + analytics.kpis.seasonalWorkers,
    );
    expect(analytics.kpis.totalWorkers).toBeGreaterThan(100);
    expect(analytics.kpis.kurCandidateCount).toBeGreaterThan(0);
    expect(analytics.dusunBreakdown.length).toBe(4);
    expect(analytics.prospects.length).toBeGreaterThanOrEqual(4);
  });

  it("merges live Neon UMKM profiles cleanly without duplicating email entries", () => {
    const base = buildInitialVillageEconomyState();
    const merged = mergeLiveVillageProfiles(base, [
      {
        email: "kopikelud@umkm.id", // updates existing DESA-KDR-001 producer
        businessName: "Kopi Lereng Kelud Roastery (Live Updated)",
        ownerName: "Hendra Wijaya",
        phone: "081335221103",
        villageCode: "DESA-KDR-001",
        villageName: "Desa Sumberagung",
        dusun: "Dusun Wonorejo",
        kecamatan: "Kec. Plosoklaten",
        kabupaten: "Kab. Kediri",
        sector: "pertanian",
        mainProduct: "Kopi Robusta Bubuk",
        permanentWorkers: 6,
        seasonalWorkers: 10,
        femaleWorkers: 5,
        monthlyPayrollIdr: 14_500_000,
        monthlyCapacityUnits: 1600,
        hasNib: true,
        hasPirt: true,
        hasHalal: true,
        hasQris: true,
        needsKurFinancing: false,
        monthlyGmvIdr: 55_000_000,
        monthlyOrders: 310,
        qrisSharePct: 80,
        editionId: "pro",
        lastActiveAt: new Date().toISOString(),
      },
      {
        email: "maduhutan@desa-baru.id", // creates brand-new village + producer
        businessName: "Madu Hutan Lestari",
        ownerName: "Pak Slamet",
        phone: "081299887766",
        villageCode: "DESA-BLT-009",
        villageName: "Desa Nglegok",
        dusun: "Dusun Krajan",
        kecamatan: "Kec. Nglegok",
        kabupaten: "Kab. Blitar",
        sector: "pertanian",
        mainProduct: "Madu Hutan Murni 500ml",
        permanentWorkers: 3,
        seasonalWorkers: 4,
        femaleWorkers: 2,
        monthlyPayrollIdr: 6_200_000,
        monthlyCapacityUnits: 450,
        hasNib: true,
        hasPirt: false,
        hasHalal: true,
        hasQris: true,
        needsKurFinancing: true,
        monthlyGmvIdr: 22_000_000,
        monthlyOrders: 140,
        qrisSharePct: 65,
        editionId: "starter",
        lastActiveAt: new Date().toISOString(),
      },
    ]);

    expect(merged.villages.some((v) => v.villageCode === "DESA-BLT-009")).toBe(true);
    const updatedKopi = merged.producers.filter(
      (p) => p.villageCode === "DESA-KDR-001" && p.email === "kopikelud@umkm.id",
    );
    expect(updatedKopi.length).toBe(1);
    expect(updatedKopi[0].monthlyGmvIdr).toBe(55_000_000);
    expect(updatedKopi[0].syncedFromLive).toBe(true);
  });

  it("produces strictly monotonic 1–5 year 3-scenario forecasts (conservative < moderate < accelerated)", () => {
    const forecast = buildFiveYearVillageForecast(5_000_000_000, 12, 120, 58, 200);
    expect(forecast).toHaveLength(5);

    for (let i = 0; i < forecast.length; i++) {
      const row = forecast[i];
      expect(row.yearIndex).toBe(i + 1);
      expect(row.conservative.annualGmvIdr).toBeLessThan(row.moderate.annualGmvIdr);
      expect(row.moderate.annualGmvIdr).toBeLessThan(row.accelerated.annualGmvIdr);
      expect(row.conservative.totalWorkers).toBeLessThanOrEqual(row.moderate.totalWorkers);
      expect(row.moderate.totalWorkers).toBeLessThanOrEqual(row.accelerated.totalWorkers);
      expect(row.moderate.padesContributionIdr).toBeGreaterThan(0);
      if (i > 0) {
        expect(row.moderate.annualGmvIdr).toBeGreaterThan(forecast[i - 1].moderate.annualGmvIdr);
        expect(row.moderate.totalWorkers).toBeGreaterThanOrEqual(forecast[i - 1].moderate.totalWorkers);
      }
    }
  });

  it("calculates distinct B2G Village unit economics, BUMDes rev-share, and healthy Year 2+ margins", () => {
    const input = buildDefaultBusinessCalcInput("desa_maju_bumdes");
    const calc = calculateVillageBusinessModel(input);

    expect(calc.totalUmkmCovered).toBe(input.villageCount * input.umkmPerVillage);
    expect(calc.effectiveCostPerUmkmPerMonthIdr).toBeLessThan(20_000);
    expect(calc.year1TotalContractRevenueIdr).toBe(
      input.villageCount * (input.setupFeePerVillageIdr + input.annualFeePerVillageIdr),
    );
    expect(calc.year2AnnualRecurringIdr).toBe(input.villageCount * input.annualFeePerVillageIdr);
    expect(calc.bumdesPadesRevShareAnnualIdr).toBeGreaterThan(0);
    expect(calc.year2GrossMarginPct).toBeGreaterThan(calc.year1GrossMarginPct);
    expect(calc.year2GrossMarginPct).toBeGreaterThan(70);
    expect(calc.villageEconomicRoiMultiple).toBeGreaterThan(5);
  });

  it("generates strictly NON-GENERIC contextual A4 HTML, CSV, and Excel reports for all 9 menu scopes", () => {
    const state = buildInitialVillageEconomyState();
    const pubProfile = buildInitialPublisherState().profile;
    const sampleLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const villageWithLogo = {
      ...state.villages[0],
      logoDataUrl: sampleLogo,
      kepalaDesaNip: "SK-BUP-2026-01",
    };
    const analytics = computeVillageAnalytics(
      villageWithLogo,
      state.producers,
      state.commodities,
      undefined,
      state.activities,
    );
    const bizCalc = calculateVillageBusinessModel(buildDefaultBusinessCalcInput("desa_maju_bumdes"));

    const scopes: VillagePrintReportScope[] = [
      "overview",
      "commodities",
      "producers",
      "workforce",
      "prospects",
      "forecasting",
      "activities",
      "census_m11",
      "business_proposal",
    ];

    const titles = new Set<string>();
    const codes = new Set<string>();
    const headerSignatures = new Set<string>();

    for (const scope of scopes) {
      const doc = buildContextualVillageReport({
        scope,
        analytics,
        publisherProfile: pubProfile,
        businessCalc: bizCalc,
      });

      titles.add(doc.documentTitle);
      codes.add(doc.documentCode);
      headerSignatures.add(doc.csvHeaders.join("|"));

      const htmlEscapedTitle = doc.documentTitle.replace(/&/g, "&amp;");
      expect(doc.html).toContain("<!doctype html>");
      expect(doc.html).toContain(htmlEscapedTitle);
      expect(doc.csvRows.length).toBeGreaterThan(0);

      // Every village-government report must carry official Pemerintah Desa Kop Surat, uploaded Village Logo & Kepala Desa signature
      if (scope !== "business_proposal") {
        expect(doc.html).toContain(analytics.village.villageName.toUpperCase());
        expect(doc.html).toContain(analytics.village.kepalaDesaName);
        expect(doc.html).toContain(sampleLogo);
        expect(doc.html).toContain("SK-BUP-2026-01");
      } else {
        expect(doc.html).toContain("Rincian Anggaran Biaya (RAB)");
        expect(doc.html).toContain(pubProfile.companyName.toUpperCase());
      }

      const csv = buildContextualVillageCsv(doc);
      expect(csv).toContain(doc.csvHeaders[0]);

      const xls = buildContextualVillageExcelHtml(doc);
      expect(xls).toContain(htmlEscapedTitle);
    }

    // Prove zero generic duplication across all 9 menu reports
    expect(titles.size).toBe(scopes.length);
    expect(codes.size).toBe(scopes.length);
    expect(headerSignatures.size).toBe(scopes.length);
  });

  it("generates 1-click official SKU letter, KUR recommendation, QR Catalog Poster, SDGs/Food Security & safely sanitizes logo URLs", () => {
    const state = buildInitialVillageEconomyState();
    const safePng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    expect(sanitizeVillageLogoUrl(safePng)).toBe(safePng);
    expect(sanitizeVillageLogoUrl("javascript:alert(1)")).toBeNull();

    const synced = mergeLiveVillageOfficials(state, [
      {
        villageCode: "DESA-KDR-001",
        logoDataUrl: safePng,
        villageTagline: "Sentra Nanas Madu Lereng Kelud",
      },
    ]);
    const village = synced.villages[0];
    expect(village.logoDataUrl).toBe(safePng);

    const analytics = computeVillageAnalytics(
      village,
      synced.producers,
      synced.commodities,
      undefined,
      synced.activities,
    );
    expect(analytics.foodSecurity.foodProducersCount).toBeGreaterThan(0);
    expect(analytics.foodSecurity.ketahananPanganBudgetIdr).toBeGreaterThan(0);
    expect(analytics.earlyWarnings.length).toBeGreaterThan(0);
    expect(analytics.sdgsGoal8Score).toBeGreaterThan(0);
    expect(analytics.sdgsGoal8Score).toBeLessThanOrEqual(100);

    const producer = analytics.producers[0];
    const skuDoc = buildOfficialSkuLetterDoc(analytics, producer);
    expect(skuDoc.html).toContain("SURAT KETERANGAN USAHA (SKU)");
    expect(skuDoc.html).toContain(producer.businessName);
    expect(skuDoc.html).toContain(safePng);

    const kurDoc = buildOfficialKurLetterDoc(analytics, producer);
    expect(kurDoc.html).toContain("SURAT REKOMENDASI KREDIT USAHA RAKYAT (KUR)");
    expect(kurDoc.html).toContain(village.bumdesName);
    expect(kurDoc.html).toContain(safePng);

    const posterDoc = buildVillageCatalogPosterDoc(
      analytics,
      "https://wacrm-publisher-hq.vercel.app/desa/katalog?kode=DESA-KDR-001",
    );
    expect(posterDoc.html).toContain("KATALOG PRODUK UNGGULAN");
    expect(posterDoc.html).toContain("<svg");
    expect(posterDoc.html).toContain(safePng);
  });
});
