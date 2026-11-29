import { describe, expect, it } from "vitest";
import { evaluateTabAccess } from "@/lib/access-control";
import {
  buildDefaultMilestones,
  BUSINESS_VERTICAL_BLUEPRINTS,
  calculateCustomJobTotals,
  calculateMediaOrderTotals,
  computeVerticalOperationsKpis,
  getEmptyVerticalOperationsState,
  GRC_KERAWANGAN_BOM_PRESET,
  renderCustomJobRabSpkPrintHtml,
  renderMediaInvoicePrintHtml,
  type CustomProductionJob,
  type MediaCampaignOrder,
} from "@/lib/vertical-operations";
import { getDefaultStoreProfile } from "@/lib/store-profile";

describe("WACRM Multi-Industry Operations OS (Media/Cybermedia, Custom GRC/SPK, Jasa/Rental & 12 Sektor)", () => {
  it("provides 12 complete Indonesian business vertical blueprints including Media/Cybermedia & Custom GRC Manufacturing", () => {
    expect(BUSINESS_VERTICAL_BLUEPRINTS).toHaveLength(12);
    const ids = BUSINESS_VERTICAL_BLUEPRINTS.map((b) => b.id);
    expect(ids).toContain("media_agency");
    expect(ids).toContain("custom_manufacturing");
    expect(ids).toContain("construction_property");
    expect(ids).toContain("professional_services");
    expect(ids).toContain("clinic_service_booking");
    expect(ids).toContain("rental_hospitality");
    expect(ids).toContain("education_training");
    expect(ids).toContain("travel_logistics");
    expect(ids).toContain("fnb_catering");
    expect(ids).toContain("agribusiness_coop");
    expect(ids).toContain("b2b_distributor");
    expect(ids).toContain("retail_trade");

    // Subscription-tiered policy: Locked on Free Starter UMKM, unlocked for Paid Pro / Enterprise / Sovereign FULL
    expect(evaluateTabAccess("starter", "owner", "operations_vertical").allowed).toBe(false);
    expect(evaluateTabAccess("pro", "owner", "operations_vertical").allowed).toBe(true);
    expect(evaluateTabAccess("enterprise", "owner", "operations_vertical").allowed).toBe(true);
    expect(evaluateTabAccess("sovereign", "owner", "operations_vertical").allowed).toBe(true);

    // Zero demo data on fresh install
    const empty = getEmptyVerticalOperationsState();
    expect(empty.mediaOrders).toHaveLength(0);
    expect(empty.productionJobs).toHaveLength(0);
    expect(empty.serviceBookings).toHaveLength(0);
  });

  it("calculates Media/Cybermedia campaign billing (DPP + PPN 11% - PPh 23 2% & contributor margin) and renders A4 invoice", () => {
    const order: MediaCampaignOrder = {
      id: "med-1",
      orderCode: "MED-2611-001",
      clientName: "Diskominfo Kab. Bojonegoro",
      clientWhatsapp: "081200001111",
      campaignTitle: "MOU Publikasi & Advertorial Pembangunan Daerah Q4",
      packageType: "mou_instansi",
      channelSlot: "Portal Berita · Headline + Banner + IG Reels",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      publishCount: 12,
      contractDppIdr: 10_000_000,
      applyPpn11: true,
      applyPph23: true,
      contributorFeeIdr: 1_500_000,
      proofUrl: "https://bojonegoroinfo.example/berita-1",
      status: "proof_sent",
      notes: "Pembayaran via SP2D Pemda",
      journalPosted: false,
      createdAt: "2026-11-01T00:00:00Z",
    };

    const totals = calculateMediaOrderTotals(order);
    expect(totals.dpp).toBe(10_000_000);
    expect(totals.ppn11).toBe(1_100_000);
    expect(totals.pph23).toBe(200_000);
    expect(totals.netReceivableIdr).toBe(10_900_000);
    expect(totals.grossMarginIdr).toBe(8_500_000);
    expect(totals.marginPct).toBe(85);

    const store = {
      ...getDefaultStoreProfile(),
      businessName: "PT. MBC BOJONEGORO INFO CYBERMEDIA",
    };
    const html = renderMediaInvoicePrintHtml(order, store);
    expect(html).toContain("PT. MBC BOJONEGORO INFO CYBERMEDIA");
    expect(html).toContain("MED-2611-001");
    expect(html).toContain("PPh Pasal 23");
  });

  it("calculates Custom GRC Kerawangan/Listplank RAB, BOM HPP, Margin %, 3-stage Termin & renders SPK/BAST", () => {
    const rabTotal = 40 * 480_000; // 40 m2 x Rp 480.000 = Rp 19.200.000
    const milestones = buildDefaultMilestones(rabTotal, "2026-11-26");
    expect(milestones).toHaveLength(3);
    expect(milestones.reduce((s, m) => s + m.amountIdr, 0)).toBe(rabTotal);
    milestones[0].paid = true; // DP 40% paid

    const job: CustomProductionJob = {
      id: "job-1",
      spkCode: "SPK-2611-001",
      projectName: "GRC Kerawangan & Listplank Masjid Al-Falah",
      clientName: "Takmir Masjid Al-Falah",
      clientWhatsapp: "081355667788",
      siteLocation: "Kec. Sumberrejo, Bojonegoro",
      category: "grc_kerawangan",
      volumeQty: 40,
      volumeUnit: "m2",
      unitPriceIdr: 480_000,
      bomItems: GRC_KERAWANGAN_BOM_PRESET.map((item, i) => ({ ...item, id: `bom-${i}` })),
      laborCostIdr: 4_500_000,
      overheadCostIdr: 1_200_000,
      stage: "production",
      progressPct: 45,
      targetFinishDate: "2026-12-15",
      milestones,
      notes: "Motif islami tebal 3cm finishing weather shield",
      createdAt: "2026-11-26T00:00:00Z",
    };

    const totals = calculateCustomJobTotals(job);
    expect(totals.rabTotalIdr).toBe(19_200_000);
    expect(totals.materialCostIdr).toBeGreaterThan(2_500_000);
    expect(totals.totalHppIdr).toBe(totals.materialCostIdr + 4_500_000 + 1_200_000);
    expect(totals.estimatedProfitIdr).toBe(19_200_000 - totals.totalHppIdr);
    expect(totals.paidAmountIdr).toBe(Math.round(19_200_000 * 0.4));
    expect(totals.remainingReceivableIdr).toBe(19_200_000 - totals.paidAmountIdr);

    const kpis = computeVerticalOperationsKpis({
      mediaOrders: [],
      productionJobs: [job],
      serviceBookings: [],
    });
    expect(kpis.projectCount).toBe(1);
    expect(kpis.projectCollectedIdr).toBe(totals.paidAmountIdr);

    const store = { ...getDefaultStoreProfile(), businessName: "MMURIA ARCH GRC" };
    const spkHtml = renderCustomJobRabSpkPrintHtml(job, store, "spk");
    expect(spkHtml).toContain("MMURIA ARCH GRC");
    expect(spkHtml).toContain("Serat Fiberglass Alkali-Resistant");
    const bastHtml = renderCustomJobRabSpkPrintHtml(job, store, "bast");
    expect(bastHtml).toContain("BERITA ACARA SERAH TERIMA");
  });
});
