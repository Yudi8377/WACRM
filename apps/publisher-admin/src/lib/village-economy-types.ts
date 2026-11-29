export type VillageSectorId =
  | "pertanian"
  | "peternakan_perikanan"
  | "olahan_pangan"
  | "kerajinan_konveksi"
  | "perdagangan_warung"
  | "jasa_wisata"
  | "bumdes_koperasi";

export type VillageActivityStatus =
  | "aktif_kuat"
  | "aktif_stabil"
  | "perlu_pendampingan"
  | "pasif";

export type VillagePackageId =
  | "desa_rintisan"
  | "desa_maju_bumdes"
  | "kecamatan_pemkab_csr";

export type VillageMenuTabId =
  | "overview"
  | "commodities"
  | "producers"
  | "workforce"
  | "prospects"
  | "forecasting"
  | "activities"
  | "census_business";

export type VillagePrintReportScope =
  | "overview"
  | "commodities"
  | "producers"
  | "workforce"
  | "prospects"
  | "forecasting"
  | "activities"
  | "census_m11"
  | "business_proposal";

export type VillageActivityCategory =
  | "ketahanan_pangan"
  | "pelatihan_umkm"
  | "legalitas_halal_nib"
  | "pasar_desa_pameran"
  | "permodalan_bumdes"
  | "digitalisasi_sid";

export interface VillageActivityRecord {
  id: string;
  villageCode: string;
  title: string;
  category: VillageActivityCategory;
  fundingSource:
    | "Dana Desa 20% Ketahanan Pangan"
    | "APBDes Pemberdayaan"
    | "Modal BUMDes"
    | "CSR / Bantuan Dinas";
  budgetIdr: number;
  realizedIdr: number;
  beneficiaryUmkmCount: number;
  beneficiaryCitizensCount: number;
  status: "direncanakan" | "berjalan" | "selesai";
  dateLabel: string;
  picName: string;
  expectedOutcome: string;
}

export interface VillageEarlyWarningItem {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  recommendedTab: VillageMenuTabId;
  actionLabel: string;
}

export interface VillageFoodSecuritySummary {
  foodProducersCount: number;
  foodCommoditiesCount: number;
  monthlyFoodSupplyUnits: number;
  monthlyFoodGmvIdr: number;
  foodWorkersCount: number;
  statusLabel: "SURPLUS / SANGAT AMAN" | "AMAN TERKENDALI" | "PERLU PENGUATAN";
  ketahananPanganBudgetIdr: number;
  ketahananPanganRealizedIdr: number;
}

export interface VillageOfficialProfile {
  id: string;
  villageCode: string;
  accessPin: string;
  villageName: string;
  villageTagline?: string;
  logoDataUrl?: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  balaiDesaAddress: string;
  phone: string;
  email: string;
  kepalaDesaName: string;
  kepalaDesaNip?: string;
  sekdesName: string;
  bumdesName: string;
  bumdesDirectorName: string;
  suratPrefix: string;
  dusunList: string[];
  packageId: VillagePackageId;
  maxUmkmQuota: number;
  contractStartDate: string;
  contractEndDate: string;
  setupFeeIdr: number;
  annualFeeIdr: number;
  bumdesRevSharePct: number;
  totalPopulation: number;
  workingAgePopulation: number;
}

export interface VillageProducerRecord {
  id: string;
  villageCode: string;
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  dusun: string;
  sector: VillageSectorId;
  mainProduct: string;
  activityStatus: VillageActivityStatus;
  monthlyGmvIdr: number;
  monthlyOrders: number;
  qrisSharePct: number;
  outsideVillageSalesPct: number;
  permanentWorkers: number;
  seasonalWorkers: number;
  femaleWorkers: number;
  monthlyPayrollIdr: number;
  monthlyCapacityUnits: number;
  hasNib: boolean;
  hasPirt: boolean;
  hasHalal: boolean;
  hasQris: boolean;
  needsKurFinancing: boolean;
  editionId: "starter" | "pro" | "enterprise" | "sovereign";
  lastActiveAt: string;
  syncedFromLive?: boolean;
}

export interface VillageCommodityRecord {
  id: string;
  villageCode: string;
  commodityName: string;
  sector: VillageSectorId;
  unitLabel: string;
  activeProducersCount: number;
  monthlyUnitsSold: number;
  avgPriceIdr: number;
  monthlyGmvIdr: number;
  grossMarginPct: number;
  qrisSharePct: number;
  outsideVillageBuyerPct: number;
  yoyGrowthPct: number;
  seasonalPeak: string;
  momentum: "Naik Tajam" | "Stabil Kuat" | "Peluang Ekspor Desa";
}

export interface VillageForecastParams {
  baseYear: number;
  annualDemandGrowthPct: number; // default e.g. 16%
  umkmOnboardingGrowthPct: number; // default e.g. 22%
  bumdesAggregationLiftPct: number; // default e.g. 14%
  qrisTargetYear5Pct: number; // default e.g. 82%
  padesShareOfBumdesPct: number; // default e.g. 25%
}

export interface VillageForecastScenarioMetric {
  annualGmvIdr: number;
  activeUmkm: number;
  totalWorkers: number;
  cumulativeNewJobs: number;
  bumdesAnnualTurnoverIdr: number;
  padesContributionIdr: number;
  qrisAdoptionPct: number;
}

export interface VillageForecastYearRow {
  yearIndex: number; // 1..5
  calendarYear: number;
  conservative: VillageForecastScenarioMetric;
  moderate: VillageForecastScenarioMetric;
  accelerated: VillageForecastScenarioMetric;
}

export interface VillageDusunSummary {
  dusun: string;
  totalUmkm: number;
  activeUmkm: number;
  monthlyGmvIdr: number;
  totalWorkers: number;
  permanentWorkers: number;
  seasonalWorkers: number;
  femaleWorkers: number;
  monthlyPayrollIdr: number;
  qrisCount: number;
  nibCount: number;
  topSector: VillageSectorId;
}

export interface VillageSectorSummary {
  sector: VillageSectorId;
  label: string;
  umkmCount: number;
  activeCount: number;
  monthlyGmvIdr: number;
  gmvSharePct: number;
  totalWorkers: number;
  monthlyPayrollIdr: number;
}

export interface VillageProspectRecommendation {
  id: string;
  category:
    | "UMKM Siap Naik Kelas"
    | "Prioritas Akses KUR & Modal"
    | "Agregasi Pasar BUMDes"
    | "Pendampingan Legalitas & QRIS"
    | "Pemulihan Produsen Pasif";
  priority: "TINGGI" | "SEDANG" | "STRATEGIS";
  title: string;
  targetGroup: string;
  affectedCount: number;
  estimatedAnnualImpactIdr: number;
  actionPlan: string;
  picInstitusi: string;
}

export interface VillageComputedAnalytics {
  village: VillageOfficialProfile;
  producers: VillageProducerRecord[];
  commodities: VillageCommodityRecord[];
  activities: VillageActivityRecord[];
  foodSecurity: VillageFoodSecuritySummary;
  earlyWarnings: VillageEarlyWarningItem[];
  sdgsGoal8Score: number;
  kpis: {
    totalRegisteredUmkm: number;
    activeUmkmCount: number;
    strongActiveCount: number;
    needsMentoringCount: number;
    passiveCount: number;
    quotaUsagePct: number;
    monthlyVillageGmvIdr: number;
    annualizedVillageGmvIdr: number;
    avgMonthlyGmvPerUmkmIdr: number;
    monthlyTotalOrders: number;
    avgOrderValueIdr: number;
    totalWorkers: number;
    permanentWorkers: number;
    seasonalWorkers: number;
    femaleWorkers: number;
    femaleSharePct: number;
    monthlyVillagePayrollIdr: number;
    annualVillagePayrollIdr: number;
    workingAgeAbsorptionPct: number;
    qrisAdoptionPct: number;
    weightedQrisGmvPct: number;
    outsideVillageSalesPct: number;
    nibCompliancePct: number;
    pirtCompliancePct: number;
    halalCompliancePct: number;
    kurCandidateCount: number;
    paidUpgradedUmkmCount: number;
    digitalMaturityScore: number;
  };
  dusunBreakdown: VillageDusunSummary[];
  sectorBreakdown: VillageSectorSummary[];
  prospects: VillageProspectRecommendation[];
  forecast5Years: VillageForecastYearRow[];
  forecastParams: VillageForecastParams;
}

export interface VillagePackageSpec {
  id: VillagePackageId;
  name: string;
  tagline: string;
  targetAudience: string;
  defaultMaxUmkm: number;
  defaultSetupFeeIdr: number;
  defaultAnnualFeeIdr: number;
  monthlyCloudCogsPerVillageIdr: number;
  defaultBumdesRevSharePct: number;
  includedHighlights: string[];
  apbdesNomenclature: string;
}

export interface VillageBusinessCalcInput {
  packageId: VillagePackageId;
  villageCount: number;
  umkmPerVillage: number;
  setupFeePerVillageIdr: number;
  annualFeePerVillageIdr: number;
  upsellConversionPct: number; // % UMKM that upgrade to Growth Pro independently
  upsellAvgAnnualPriceIdr: number; // e.g. 1_912_000 (20% village discount from 2_390_000)
  bumdesRevSharePct: number; // e.g. 12% returned to BUMDes/PADes
  monthlyCloudCostPerVillageIdr: number;
  year1OnboardingCostPct: number; // % of Year 1 contract for field training/commission
  year2MaintenanceCostPct: number; // % of Year 2 renewal
  fundingSource: "APBDes / Dana Desa" | "BUMDes & PADes" | "APBD Kabupaten / Dinas" | "CSR Perbankan / BUMN";
}

export interface VillageBusinessCalcResult {
  input: VillageBusinessCalcInput;
  totalUmkmCovered: number;
  effectiveCostPerUmkmPerMonthIdr: number;
  year1TotalContractRevenueIdr: number;
  year2AnnualRecurringIdr: number;
  annualUpsellGrossRevenueIdr: number;
  bumdesPadesRevShareAnnualIdr: number;
  netPublisherUpsellRevenueIdr: number;
  year1TotalRevenueWithUpsellIdr: number;
  year2TotalRevenueWithUpsellIdr: number;
  year1TotalCogsIdr: number;
  year2TotalCogsIdr: number;
  year1GrossProfitIdr: number;
  year2GrossProfitIdr: number;
  year1GrossMarginPct: number;
  year2GrossMarginPct: number;
  estimatedVillageEconomicLiftAnnualIdr: number;
  villageEconomicRoiMultiple: number;
}

export interface VillageEconomyStoreState {
  villages: VillageOfficialProfile[];
  producers: VillageProducerRecord[];
  commodities: VillageCommodityRecord[];
  activities: VillageActivityRecord[];
  activeVillageCode: string;
}
