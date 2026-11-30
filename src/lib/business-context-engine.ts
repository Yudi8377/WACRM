import type { WorkspaceTabId } from "@/lib/access-control";
import type {
  AppEditionId,
  BusinessModelId,
  MasterCategoryRecord,
  MasterCourierRecord,
  MasterUnitRecord,
  StoreBusinessProfile,
  VillageSectorId,
} from "@/lib/crm-types";

export type IndustryAdaptationTier =
  | "locked_umkm"
  | "pro_adaptive"
  | "enterprise_adaptive"
  | "sovereign_full";

export interface CoaAccountPreset {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";
}

export interface AccountingTaxProfile {
  defaultPpnRate: number; // e.g. 0.11 or 0
  defaultPphLabel: string; // e.g. "PPh 23 Jasa 2%", "PPh Final UMKM 0.5%", "PPh Final 4(2) Konstruksi 2.65%"
  defaultPphRate: number;
  notes: string;
}

export interface AccountingBlueprintConfig {
  incomeCategories: string[];
  expenseCategories: string[];
  capitalCategories: string[];
  coaAccounts: CoaAccountPreset[];
  taxProfile: AccountingTaxProfile;
}

export interface OperationsBlueprintConfig {
  kpiLabels: [string, string, string, string];
  workflowStages: string[];
  defaultOrderLabel: string;
}

export interface VoiceQuickPrompt {
  label: string;
  prompt: string;
}

export interface DynamicSystemBlueprint {
  blueprintVersion: number;
  generatedByAi?: boolean;
  aiSummary?: string;
  shortLabel?: string;
  fullLabel?: string;
  tagline?: string;
  nav?: Partial<AdaptiveNavConfig>;
  masterData?: {
    heading?: string;
    subtitle?: string;
    productsTabLabel?: string;
    suppliersTabLabel?: string;
    customersTabLabel?: string;
    categoriesTabLabel?: string;
    couriersTabLabel?: string;
    showCouriersTab?: boolean;
    showQrArrivalButton?: boolean;
    emptyProductsHint?: string;
  };
  accounting?: AccountingBlueprintConfig;
  operations?: OperationsBlueprintConfig;
  voiceQuickPrompts?: VoiceQuickPrompt[];
  seoHeadline?: string;
  seoPrimaryKeyword?: string;
  seoKeywords?: string[];
}

export interface ProvisionedIndustryPack {
  id: string;
  tenantId: string;
  tenantEmail?: string;
  companyName?: string;
  templateId: string;
  templateCode: string;
  templateName: string;
  subSectorCode?: string;
  subSectorName?: string;
  reportDocumentNumber?: string;
  blueprintVersion?: number;
  modelId: BusinessModelId;
  editionId: Exclude<AppEditionId, "starter">;
  paymentStatus: "verified_paid" | "trial_authorized";
  paymentRef?: string;
  licenseKey?: string;
  includedTools: string[];
  documentTemplates: string[];
  customCategories?: MasterCategoryRecord[];
  customUnits?: MasterUnitRecord[];
  customCouriers?: MasterCourierRecord[];
  aiPromptContext?: string;
  systemBlueprint?: DynamicSystemBlueprint;
  provisionedBy: string;
  provisionedAt: string;
}

export interface EditionIndustryAdaptationMeta {
  editionId: AppEditionId;
  tier: IndustryAdaptationTier;
  unlocked: boolean;
  fullUnlimited: boolean;
  maxActiveSectors: number; // 0 = locked UMKM, 1 = Pro, 12 = Enterprise, -1 = Unlimited/Multi-Division Sovereign
  canUseAdaptiveMasterData: boolean;
  canUseAdaptiveMenus: boolean;
  canUseVerticalOperationsCore: boolean;
  canUseVerticalOperationsFull: boolean;
  canUseIndustryAiPrompts: boolean;
  canUseAdaptiveCorporateSeo: boolean;
  canUseCustomPublisherBlueprints: boolean;
  canUseMultiDivision: boolean;
  badgeLabel: string;
  summary: string;
}

export function getEditionIndustryAdaptationMeta(
  editionId: AppEditionId,
): EditionIndustryAdaptationMeta {
  if (editionId === "sovereign") {
    return {
      editionId,
      tier: "sovereign_full",
      unlocked: true,
      fullUnlimited: true,
      maxActiveSectors: -1,
      canUseAdaptiveMasterData: true,
      canUseAdaptiveMenus: true,
      canUseVerticalOperationsCore: true,
      canUseVerticalOperationsFull: true,
      canUseIndustryAiPrompts: true,
      canUseAdaptiveCorporateSeo: true,
      canUseCustomPublisherBlueprints: true,
      canUseMultiDivision: true,
      badgeLabel: "Sovereign Corporate · FULL",
      summary:
        "Akses FULL Tanpa Batas: seluruh 12 sektor usaha, Multi-Divisi/Holding, Custom Blueprint & Piranti Eksklusif dari Publisher HQ, Suite SEO Korporat Adaptif & White-Label.",
    };
  }
  if (editionId === "enterprise") {
    return {
      editionId,
      tier: "enterprise_adaptive",
      unlocked: true,
      fullUnlimited: false,
      maxActiveSectors: 12,
      canUseAdaptiveMasterData: true,
      canUseAdaptiveMenus: true,
      canUseVerticalOperationsCore: true,
      canUseVerticalOperationsFull: true,
      canUseIndustryAiPrompts: true,
      canUseAdaptiveCorporateSeo: false,
      canUseCustomPublisherBlueprints: true,
      canUseMultiDivision: false,
      badgeLabel: "Enterprise AI · 12 Sektor",
      summary:
        "Penyesuaian Bidang Usaha Penuh 12 Sektor + Operasi Vertikal Lengkap (RAB/BOM/SPK/Termin/BAST/MOU), Jurnal Otomatis & AI Industri dari Publisher HQ.",
    };
  }
  if (editionId === "pro") {
    return {
      editionId,
      tier: "pro_adaptive",
      unlocked: true,
      fullUnlimited: false,
      maxActiveSectors: 1,
      canUseAdaptiveMasterData: true,
      canUseAdaptiveMenus: true,
      canUseVerticalOperationsCore: true,
      canUseVerticalOperationsFull: false,
      canUseIndustryAiPrompts: false,
      canUseAdaptiveCorporateSeo: false,
      canUseCustomPublisherBlueprints: true,
      canUseMultiDivision: false,
      badgeLabel: "Growth Pro · 1 Sektor Aktif",
      summary:
        "Penyesuaian Bidang Usaha Inti (1 sektor aktif pasca-pembayaran): Master Data Kategori/Satuan, Menu Sidebar Adaptif & Operasi Vertikal Dasar.",
    };
  }
  return {
    editionId: "starter",
    tier: "locked_umkm",
    unlocked: false,
    fullUnlimited: false,
    maxActiveSectors: 0,
    canUseAdaptiveMasterData: false,
    canUseAdaptiveMenus: false,
    canUseVerticalOperationsCore: false,
    canUseVerticalOperationsFull: false,
    canUseIndustryAiPrompts: false,
    canUseAdaptiveCorporateSeo: false,
    canUseCustomPublisherBlueprints: false,
    canUseMultiDivision: false,
    badgeLabel: "Standar UMKM",
    summary:
      "Versi Starter UMKM menggunakan tampilan standar retail/UMKM. Penyesuaian bidang usaha 12 sektor & template piranti Publisher HQ aktif setelah berlangganan Growth Pro, Enterprise AI, atau Sovereign Corporate (Full).",
  };
}

const PROVISIONED_PACK_PREFIX = "wacrm_provisioned_industry_v1_";

export function loadProvisionedIndustryPack(tenantId: string): ProvisionedIndustryPack | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${PROVISIONED_PACK_PREFIX}${tenantId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProvisionedIndustryPack;
    if (!parsed || !parsed.modelId || !BUSINESS_CONTEXT_PROFILES[parsed.modelId]) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveProvisionedIndustryPack(
  tenantId: string,
  pack: ProvisionedIndustryPack | null,
): void {
  if (typeof window === "undefined") return;
  try {
    if (!pack) {
      window.localStorage.removeItem(`${PROVISIONED_PACK_PREFIX}${tenantId}`);
    } else {
      window.localStorage.setItem(`${PROVISIONED_PACK_PREFIX}${tenantId}`, JSON.stringify(pack));
    }
  } catch {
    // ignore quota error
  }
}

export interface AdaptiveNavConfig {
  hiddenTabs: WorkspaceTabId[];
  priorityCoreOrder: WorkspaceTabId[];
  labelOverrides: Partial<Record<WorkspaceTabId, { label: string; shortLabel: string }>>;
}

export interface AdaptiveMasterDataConfig {
  heading: string;
  subtitle: string;
  productsTabLabel: string;
  suppliersTabLabel: string;
  customersTabLabel: string;
  categoriesTabLabel: string;
  couriersTabLabel: string;
  showCouriersTab: boolean;
  showQrArrivalButton: boolean;
  emptyProductsHint: string;
  defaultCategories: MasterCategoryRecord[];
  defaultUnits: MasterUnitRecord[];
  usesParcelCouriers: boolean;
}

export interface AdaptiveSeoDefaults {
  industryLabel: string;
  primaryKeyword: string;
  titleTemplate: (businessName: string, city: string) => string;
  descriptionTemplate: (businessName: string, city: string) => string;
}

export interface BusinessContextProfile {
  modelId: BusinessModelId;
  shortLabel: string;
  fullLabel: string;
  autoDetected: boolean;
  detectionReason: string;
  defaultVerticalSubTab: "media" | "production" | "services";
  nav: AdaptiveNavConfig;
  masterData: AdaptiveMasterDataConfig;
  seoDefaults: AdaptiveSeoDefaults;
  accounting?: AccountingBlueprintConfig;
  operations?: OperationsBlueprintConfig;
  voiceQuickPrompts?: VoiceQuickPrompt[];
  adaptationTier?: IndustryAdaptationTier;
  adaptationLocked?: boolean;
  detectedRecommendedModelId?: BusinessModelId;
  provisionedPack?: ProvisionedIndustryPack | null;
  tierMeta?: EditionIndustryAdaptationMeta;
}

export function getDefaultAccountingBlueprint(modelId: BusinessModelId): AccountingBlueprintConfig {
  switch (modelId) {
    case "media_agency":
      return {
        incomeCategories: [
          "Pendapatan Advertorial & Publikasi",
          "Pendapatan Kontrak MOU Instansi",
          "Pendapatan Banner & Display Ads",
          "Pendapatan Liputan Video & Event",
        ],
        expenseCategories: [
          "Honor Kontributor & Wartawan",
          "Operasional Redaksi & Liputan",
          "Server Hosting & Domain Portal",
          "Komisi Marketing & Agensi",
          "Gaji Tim Redaksi & Admin",
        ],
        capitalCategories: ["Modal Kerja Perusahaan Pers", "Setoran Pemegang Saham"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Operasional Redaksi", type: "asset" },
          { code: "1201", name: "Piutang Iklan & MOU Instansi", type: "asset" },
          { code: "2101", name: "Utang Honor Kontributor & Pajak", type: "liability" },
          { code: "3101", name: "Modal Disetor & Laba Ditahan", type: "equity" },
          { code: "4101", name: "Pendapatan Advertorial & Kontrak MOU", type: "revenue" },
          { code: "5101", name: "Biaya Produksi Liputan & Honor Wartawan", type: "cogs" },
          { code: "6101", name: "Beban Server, Promosi & Operasional Kantor", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh 23 Jasa Periklanan/Media 2%",
          defaultPphRate: 0.02,
          notes: "Berlaku potongan PPh 23 2% untuk transaksi instansi/badan & PPN 11% (jika PKP).",
        },
      };
    case "custom_manufacturing":
      return {
        incomeCategories: [
          "Termin DP Proyek & SPK Produksi",
          "Termin Progres Workshop / Pengiriman",
          "Pelunasan Proyek & BAST",
          "Jasa Survei & Pemasangan",
        ],
        expenseCategories: [
          "Pembelian Bahan Baku Workshop & Material Produksi",
          "Upah Borongan Tukang & Operator Produksi",
          "Transportasi & Pengiriman Hasil Produksi",
          "Sewa Cetakan / Scaffolding / Alat Kerja",
          "Operasional Listrik & Workshop",
        ],
        capitalCategories: ["Modal Proyek & Pembelian Mesin/Cetakan", "Setoran Modal Pemilik"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Operasional Workshop", type: "asset" },
          { code: "1201", name: "Piutang Termin SPK & Proyek", type: "asset" },
          { code: "1301", name: "Persediaan Bahan Baku & WIP", type: "asset" },
          { code: "2101", name: "Uang Muka Klien (DP) & Utang Supplier", type: "liability" },
          { code: "4101", name: "Pendapatan Kontrak Produksi Custom", type: "revenue" },
          { code: "5101", name: "HPP Bahan Baku & Upah Produksi Langsung", type: "cogs" },
          { code: "6101", name: "Beban Overhead Workshop & Pengiriman", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh 23 Jasa Fabrikasi/Pemasangan 2%",
          defaultPphRate: 0.02,
          notes: "Sesuaikan faktur termin DP/progres dengan potongan pajak jasa fabrikasi/pemasangan.",
        },
      };
    case "construction_property":
      return {
        incomeCategories: [
          "Termin DP Kontrak Proyek / Interior",
          "Termin Progres Pekerjaan Lapangan",
          "Pelunasan Proyek & Retensi BAST",
          "Pendapatan Jasa Desain 3D, DED & Survei",
        ],
        expenseCategories: [
          "Pembelian Material Bangunan & Finishing Interior",
          "Pembayaran Subkontraktor, Mandor & Tenaga Kerja",
          "Biaya Pengawasan Lapangan & Transportasi Proyek",
          "Sewa Peralatan Proyek & K3",
          "Operasional Studio & Administrasi Proyek",
        ],
        capitalCategories: ["Modal Kerja Proyek Konstruksi/Interior", "Setoran Modal Pemilik"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Proyek", type: "asset" },
          { code: "1201", name: "Piutang Termin & Retensi Proyek", type: "asset" },
          { code: "1301", name: "Persediaan Material Proyek", type: "asset" },
          { code: "2101", name: "Uang Muka Pemilik Proyek (DP) & Utang Subkon", type: "liability" },
          { code: "4101", name: "Pendapatan Kontrak Konstruksi & Interior", type: "revenue" },
          { code: "5101", name: "HPP Material & Subkontraktor Proyek", type: "cogs" },
          { code: "6101", name: "Beban Overhead Studio & Pengawasan", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh Final Pasal 4(2) Jasa Konstruksi 2.65%",
          defaultPphRate: 0.0265,
          notes: "Sesuaikan faktur termin DP/progres dengan potongan PPh Final Jasa Konstruksi.",
        },
      };
    case "rental_hospitality":
      return {
        incomeCategories: [
          "Pendapatan Sewa Unit / Kamar / Alat",
          "Pendapatan Paket Sewa Bulanan / Kontrak",
          "Denda Keterlambatan & Overtime",
          "Jasa Mobilisasi / Antar-Jemput Unit",
        ],
        expenseCategories: [
          "BBM / Solar & Utilitas Listrik-Air",
          "Perawatan, Servis & Sparepart Unit",
          "Gaji Operator / Driver / Housekeeping",
          "Asuransi & Pajak Aset/Kendaraan",
          "Promosi & Komisi Agen",
        ],
        capitalCategories: ["Investasi Pembelian Unit/Armada Baru", "Modal Kerja Pemilik"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Operasional", type: "asset" },
          { code: "1201", name: "Piutang Sewa & Kontrak", type: "asset" },
          { code: "1501", name: "Aset Tetap Armada / Unit Sewa", type: "asset" },
          { code: "2102", name: "Deposit Jaminan Pelanggan (Titipan)", type: "liability" },
          { code: "4101", name: "Pendapatan Sewa Harian/Bulanan", type: "revenue" },
          { code: "5101", name: "Biaya BBM, Operator & Perawatan Unit", type: "cogs" },
          { code: "6101", name: "Beban Depresiasi & Administrasi", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh 23 Sewa Harta/Alat 2%",
          defaultPphRate: 0.02,
          notes: "Deposit jaminan dicatat sebagai kewajiban titipan (bukan pendapatan) hingga diselesaikan.",
        },
      };
    case "professional_services":
      return {
        incomeCategories: [
          "Pendapatan Proyek IT, Software & Implementasi",
          "Pendapatan Kontrak Retainer & SLA Bulanan",
          "Pendapatan Jasa Konsultasi, Audit & Legalitas",
          "Pendapatan Maintenance, Lisensi & Support",
        ],
        expenseCategories: [
          "Honor Tim Ahli, Developer, Konsultan & Subkon",
          "Langganan Cloud Server, Domain & Lisensi Software",
          "Sewa Kantor, Internet & Utilitas",
          "Gaji Staf & Administrasi Perusahaan",
          "Promosi Digital, Proposal & Akuisisi Klien",
        ],
        capitalCategories: ["Modal Awal Perusahaan / Firma", "Investasi Infrastruktur & Riset"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Operasional", type: "asset" },
          { code: "1201", name: "Piutang Klien & Termin Proyek", type: "asset" },
          { code: "2101", name: "Pendapatan Diterima di Muka (DP / Retainer)", type: "liability" },
          { code: "4101", name: "Pendapatan Proyek & Retainer Jasa", type: "revenue" },
          { code: "5101", name: "Biaya Resource, Cloud & Tenaga Ahli", type: "cogs" },
          { code: "6101", name: "Beban Operasional & Administrasi Kantor", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh 23 Jasa Konsultan / IT 2%",
          defaultPphRate: 0.02,
          notes: "Jasa konsultasi/IT kepada klien badan usaha umumnya dikenakan pemotongan PPh Pasal 23 sebesar 2%.",
        },
      };
    case "clinic_service_booking":
      return {
        incomeCategories: [
          "Pendapatan Tindakan Medis / Perawatan / Servis",
          "Pendapatan Paket Member & Terapi Berkala",
          "Pendapatan Penjualan Obat, Skincare & Sparepart",
          "Biaya Pendaftaran & Konsultasi",
        ],
        expenseCategories: [
          "Honor Dokter, Terapis & Teknisi",
          "Pembelian Obat, Bahan Medis & Sparepart",
          "Sewa Ruang Klinik / Outlet & Utilitas",
          "Gaji Staf Administrasi & Front Desk",
          "Promosi Digital & Program Loyalti",
        ],
        capitalCategories: ["Modal Awal Klinik / Outlet", "Dana Pengembangan Peralatan Layanan"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Operasional", type: "asset" },
          { code: "1201", name: "Piutang Pasien / Pelanggan / Klaim", type: "asset" },
          { code: "2101", name: "Pendapatan Diterima di Muka (Paket Member)", type: "liability" },
          { code: "4101", name: "Pendapatan Layanan & Tindakan", type: "revenue" },
          { code: "5101", name: "Biaya Tenaga Medis/Teknisi & Bahan Layanan", type: "cogs" },
          { code: "6101", name: "Beban Operasional & Utilitas Outlet", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0,
          defaultPphLabel: "Jasa Kesehatan Bebas PPN · PPh 21/Final",
          defaultPphRate: 0.005,
          notes: "Jasa pelayanan kesehatan medis tertentu dikecualikan dari PPN sesuai peraturan perpajakan RI.",
        },
      };
    case "education_training":
      return {
        incomeCategories: [
          "Pendapatan SPP & Iuran Bulanan Siswa",
          "Pendapatan Uang Pangkal & Registrasi",
          "Pendapatan Program Kursus, Sertifikasi & Pelatihan",
          "Pendapatan Buku, Modul & Perlengkapan Belajar",
        ],
        expenseCategories: [
          "Honor Guru, Dosen & Instruktur",
          "Pengadaan Modul, Buku & Alat Peraga",
          "Sewa Gedung Kelas & Utilitas",
          "Gaji Staf Akademik & Administrasi",
          "Promosi Penerimaan Peserta Didik",
        ],
        capitalCategories: ["Modal Awal Lembaga / Yayasan", "Dana Pengembangan Fasilitas Belajar"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Lembaga", type: "asset" },
          { code: "1201", name: "Piutang SPP & Biaya Pendidikan", type: "asset" },
          { code: "2101", name: "Pendapatan SPP Diterima di Muka", type: "liability" },
          { code: "4101", name: "Pendapatan Pendidikan & Pelatihan", type: "revenue" },
          { code: "5101", name: "Biaya Pengajar & Bahan Ajar", type: "cogs" },
          { code: "6101", name: "Beban Operasional & Utilitas Gedung", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0,
          defaultPphLabel: "Jasa Pendidikan Bebas PPN · PPh 21/Final",
          defaultPphRate: 0.005,
          notes: "Jasa pendidikan formal dan non-formal tertentu dikecualikan dari PPN sesuai ketentuan pajak RI.",
        },
      };
    default:
      return {
        incomeCategories: [
          "Penjualan Produk / Paket Utama",
          "Penjualan Grosir / B2B / Reseller",
          "Pendapatan Ongkir & COD",
          "Pendapatan Lain-Lain",
        ],
        expenseCategories: [
          "Pembelian Stok Barang / Bahan Baku",
          "Operasional & Pengiriman Kurir",
          "Gaji Karyawan & Komisi Sales",
          "Sewa Tempat, Listrik & Internet",
          "Biaya Iklan & Promosi",
        ],
        capitalCategories: ["Setoran Modal Awal Pemilik", "Tambahan Modal Kerja"],
        coaAccounts: [
          { code: "1101", name: "Kas & Bank Usaha", type: "asset" },
          { code: "1201", name: "Piutang Pelanggan & COD", type: "asset" },
          { code: "1301", name: "Persediaan Barang Dagang", type: "asset" },
          { code: "2101", name: "Utang Supplier", type: "liability" },
          { code: "3101", name: "Modal Pemilik", type: "equity" },
          { code: "4101", name: "Pendapatan Penjualan", type: "revenue" },
          { code: "5101", name: "Harga Pokok Penjualan (HPP)", type: "cogs" },
          { code: "6101", name: "Beban Operasional Usaha", type: "expense" },
        ],
        taxProfile: {
          defaultPpnRate: 0.11,
          defaultPphLabel: "PPh Final UMKM 0.5% (PP 55/2022)",
          defaultPphRate: 0.005,
          notes: "UMKM dengan omzet di bawah Rp 4,8M/tahun dapat memanfaatkan PPh Final 0.5%.",
        },
      };
  }
}

const LEGACY_RETAIL_CATEGORY_IDS = new Set(["cat-1", "cat-2", "cat-3", "cat-4", "cat-5"]);
const LEGACY_RETAIL_CATEGORY_NAMES = new Set([
  "grosir",
  "minuman",
  "skincare & herbal",
  "merchandise",
  "perangkat pos",
]);
const LEGACY_RETAIL_UNIT_IDS = new Set(["u-1", "u-2", "u-3", "u-4", "u-5", "u-6"]);
const LEGACY_RETAIL_COURIER_IDS = new Set(["cur-1", "cur-2", "cur-3", "cur-4"]);

export function isUntouchedLegacyRetailCategories(categories: MasterCategoryRecord[]): boolean {
  if (categories.length === 0) return true;
  if (categories.length > LEGACY_RETAIL_CATEGORY_IDS.size) return false;
  return categories.every(
    (c) =>
      LEGACY_RETAIL_CATEGORY_IDS.has(c.id) &&
      LEGACY_RETAIL_CATEGORY_NAMES.has(c.name.trim().toLowerCase()),
  );
}

export function isUntouchedLegacyRetailUnits(units: MasterUnitRecord[]): boolean {
  if (units.length === 0) return true;
  if (units.length > LEGACY_RETAIL_UNIT_IDS.size) return false;
  return units.every((u) => LEGACY_RETAIL_UNIT_IDS.has(u.id));
}

export function isUntouchedLegacyRetailCouriers(couriers: Array<{ id: string }>): boolean {
  if (couriers.length === 0) return true;
  if (couriers.length > LEGACY_RETAIL_COURIER_IDS.size) return false;
  return couriers.every((c) => LEGACY_RETAIL_COURIER_IDS.has(c.id));
}

/**
 * Smart automatic business-model detector from business name, tagline, and sector.
 * Ensures existing & new clients (e.g. "PT. MBC BOJONEGORO INFO CYBERMEDIA", "MMURIA ARCH")
 * immediately get menus, categories, units & labels tailored to their real industry.
 */
export function inferBusinessModelFromText(input: {
  businessName?: string | null;
  businessTagline?: string | null;
  businessSector?: VillageSectorId | string | null;
}): { modelId: BusinessModelId; reason: string } {
  const haystack = `${input.businessName ?? ""} ${input.businessTagline ?? ""}`.toLowerCase();

  if (
    /\b(cybermedia|media|pers|berita|news|koran|portal|jurnal|redaksi|radio|televisi|tv|publikasi|agency|agensi|advertising|periklanan|event organizer|\beo\b|production house|\bph\b|broadcast)\b/i.test(
      haystack,
    ) ||
    haystack.includes("info cybermedia")
  ) {
    return { modelId: "media_agency", reason: "Terdeteksi otomatis sebagai Perusahaan Media / Cybermedia / Agency" };
  }

  if (
    /\b(grc|kerawangan|krawangan|listplank|lisplang|arch|arsitek|kubah|ornamen|precast|beton cetak|bengkel las|kanopi|aluminium|mebel|furniture|kitchen set|konveksi|garment|percetakan|printing|reklame|neon box|fabrikasi|workshop)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "custom_manufacturing", reason: "Terdeteksi otomatis sebagai Produksi Custom / GRC / Make-to-Order" };
  }

  if (
    /\b(kontraktor|konstruksi|bangunan|sipil|renovasi|interior|properti|developer|kavling|mep|arsitektur)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "construction_property", reason: "Terdeteksi otomatis sebagai Kontraktor / Konstruksi / Properti" };
  }

  if (
    /\b(notaris|ppat|hukum|law firm|advokat|pengacara|konsultan|akuntan|pajak|tax|software house|software|it solution|bidang it|jasa it|layanan it|teknologi informasi|information technology|studio digital|web design|web dev|developer|aplikasi|sistem informasi|saas|cloud|cybersecurity|data analytics|tech)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "professional_services", reason: "Terdeteksi otomatis sebagai Jasa Profesional / Konsultan / IT" };
  }

  if (
    /\b(klinik|dokter|apotek|dental|gigi|salon|barber|barbershop|spa|bengkel|servis|service|laundry|binatu|cuci motor|cuci mobil)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "clinic_service_booking", reason: "Terdeteksi otomatis sebagai Klinik / Salon / Bengkel / Laundry" };
  }

  if (
    /\b(rental|sewa|scaffolding|alat berat|tenda|wedding|dekorasi|sound system|kos|kost|kontrakan|villa|homestay|penginapan)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "rental_hospitality", reason: "Terdeteksi otomatis sebagai Usaha Rental / Persewaan / Hospitality" };
  }

  if (
    /\b(kursus|bimbel|bimbingan belajar|pesantren|sekolah|paud|lpk|pelatihan|akademi|training|bootcamp|yayasan pendidikan)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "education_training", reason: "Terdeteksi otomatis sebagai Lembaga Pendidikan / Kursus / Pelatihan" };
  }

  if (
    /\b(travel|tour|wisata|umrah|umroh|haji|ekspedisi|cargo|kargo|logistik|trucking|shuttle|biro perjalanan)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "travel_logistics", reason: "Terdeteksi otomatis sebagai Travel / Umrah / Ekspedisi" };
  }

  if (
    /\b(katering|catering|resto|restoran|cafe|kafe|coffee|kopi|bakery|roti|kuliner|warung makan|kitchen|boga|jajanan)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "fnb_catering", reason: "Terdeteksi otomatis sebagai F&B / Restoran / Katering" };
  }

  if (
    /\b(bumdes|koperasi|tani|pertanian|perkebunan|ternak|peternakan|tambak|perikanan|pupuk|hasil bumi)\b/i.test(
      haystack,
    )
  ) {
    return { modelId: "agribusiness_coop", reason: "Terdeteksi otomatis sebagai Agribisnis / BUMDes / Koperasi" };
  }

  if (/\b(distributor|grosir|supplier|agen besar|pabrik)\b/i.test(haystack)) {
    return { modelId: "b2b_distributor", reason: "Terdeteksi otomatis sebagai Distributor / Grosir B2B" };
  }

  // Fallback to structured VillageSectorId when available
  switch (input.businessSector) {
    case "olahan_pangan":
      return { modelId: "fnb_catering", reason: "Disesuaikan dari sektor Olahan Pangan & Kuliner" };
    case "pertanian":
    case "peternakan_perikanan":
    case "bumdes_koperasi":
      return { modelId: "agribusiness_coop", reason: "Disesuaikan dari sektor Agribisnis / BUMDes / Koperasi" };
    case "kerajinan_konveksi":
      return { modelId: "custom_manufacturing", reason: "Disesuaikan dari sektor Kerajinan & Produksi Custom" };
    case "jasa_wisata":
      return { modelId: "professional_services", reason: "Disesuaikan dari sektor Jasa & Layanan" };
    default:
      return { modelId: "retail_trade", reason: "Profil standar Retail, Toko & Online Shop" };
  }
}

export const BUSINESS_CONTEXT_PROFILES: Record<
  BusinessModelId,
  Omit<BusinessContextProfile, "autoDetected" | "detectionReason">
> = {
  media_agency: {
    modelId: "media_agency",
    shortLabel: "Media & Cybermedia",
    fullLabel: "Media, Pers, Cybermedia, Iklan & Agency",
    defaultVerticalSubTab: "media",
    nav: {
      hiddenTabs: ["pos", "qr_scanner", "erp", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Order Media, Iklan & MOU", shortLabel: "Media/MOU" },
        master: { label: "Master Data Media", shortLabel: "Master" },
        hrd_payroll: { label: "Redaksi, HRD & Honor", shortLabel: "Redaksi" },
        seo_growth: { label: "SEO Portal & Trafik AI", shortLabel: "SEO Portal" },
        contacts: { label: "Klien Pengiklan & Instansi", shortLabel: "Pengiklan" },
      },
    },
    masterData: {
      heading: "Master Data Media & Layanan",
      subtitle:
        "Kelola daftar Paket Layanan/Rate Card, Kontributor & Vendor Media, Klien Pengiklan/Instansi, Kategori Layanan Tayang, serta Rekening Bayar resmi.",
      productsTabLabel: "Paket Layanan & Rate Card",
      suppliersTabLabel: "Kontributor & Vendor",
      customersTabLabel: "Pengiklan & Instansi",
      categoriesTabLabel: "Kategori Layanan & Satuan Tayang",
      couriersTabLabel: "Kurir Ekspedisi",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint:
        "Belum ada Paket Layanan / Rate Card media (mis. Advertorial, Banner Portal, MOU Instansi). Klik + Tambah Baru untuk menyusun daftar rate card perusahaan Anda.",
      usesParcelCouriers: false,
      defaultCategories: [
        {
          id: "med-cat-1",
          name: "Advertorial & Berita",
          description: "Publikasi berita bersponsor, rilis pers & liputan khusus",
          groupCode: "ADV",
          defaultRack: "Kanal Berita",
          defaultUnit: "tayang",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#0ea5e9",
        },
        {
          id: "med-cat-2",
          name: "Slot Banner Portal",
          description: "Iklan display header, sidebar, popup & running text portal berita",
          groupCode: "BNR",
          defaultRack: "Slot Web",
          defaultUnit: "bulan",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#6366f1",
        },
        {
          id: "med-cat-3",
          name: "MOU Instansi & Pemda",
          description: "Kontrak kerjasama publikasi berkala dinas, Pemda, BUMN & korporasi",
          groupCode: "MOU",
          defaultRack: "Kontrak B2G",
          defaultUnit: "kontrak",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#10b981",
        },
        {
          id: "med-cat-4",
          name: "Liputan Video & Sosmed",
          description: "Produksi konten video liputan, Reels, TikTok & YouTube media",
          groupCode: "LPT",
          defaultRack: "Kanal Sosmed",
          defaultUnit: "paket",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#f59e0b",
        },
        {
          id: "med-cat-5",
          name: "Media Partner & Event",
          description: "Paket sponsorship publikasi acara, seminar & rilis brand",
          groupCode: "SPN",
          defaultRack: "Event PR",
          defaultUnit: "event",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#ec4899",
        },
      ],
      defaultUnits: [
        { id: "mu-1", code: "tayang", name: "Kali Tayang / Publikasi" },
        { id: "mu-2", code: "artikel", name: "Artikel / Rilis Berita" },
        { id: "mu-3", code: "slot", name: "Slot Banner / Posisi" },
        { id: "mu-4", code: "bulan", name: "Bulan (Retainer / Tayang)" },
        { id: "mu-5", code: "kontrak", name: "Kontrak MOU / Periode" },
        { id: "mu-6", code: "paket", name: "Paket Publikasi Lengkap" },
      ],
    },
    seoDefaults: {
      industryLabel: "Portal Berita, Cybermedia & Publikasi Digital",
      primaryKeyword: "berita daerah & jasa advertorial terpercaya",
      titleTemplate: (b, c) => `${b} — Portal Berita, Advertorial & Media Partner ${c}`,
      descriptionTemplate: (b, c) =>
        `Portal berita aktual & layanan publikasi advertorial, banner, dan kerjasama media resmi di ${c} bersama ${b}.`,
    },
  },

  custom_manufacturing: {
    modelId: "custom_manufacturing",
    shortLabel: "Produksi Custom & GRC",
    fullLabel: "Produksi Custom / Make-to-Order (GRC, Kerawangan, Listplank, Mebel, Las)",
    defaultVerticalSubTab: "production",
    nav: {
      hiddenTabs: ["qr_scanner", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "erp",
        "pos",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Proyek, RAB, BOM & SPK", shortLabel: "RAB & SPK" },
        master: { label: "Master Katalog & Bahan", shortLabel: "Master" },
        erp: { label: "Stok Bahan Baku & Gudang", shortLabel: "Bahan Baku" },
        pos: { label: "Kasir & Tagihan Proyek", shortLabel: "Tagihan" },
        hrd_payroll: { label: "Upah Tukang & HRD", shortLabel: "Tukang/HRD" },
      },
    },
    masterData: {
      heading: "Master Data Produksi Custom & Bahan",
      subtitle:
        "Kelola Katalog Pekerjaan Custom (GRC Kerawangan, Listplank, Kubah, Ornamen), Supplier Bahan Baku, Klien Proyek, Satuan m²/m¹, Armada Kirim & Rekening Bayar.",
      productsTabLabel: "Katalog Produk & Bahan",
      suppliersTabLabel: "Supplier Bahan & Subkon",
      customersTabLabel: "Klien Proyek & Kontraktor",
      categoriesTabLabel: "Kategori Pekerjaan & Satuan (m²/m¹)",
      couriersTabLabel: "Armada & Ekspedisi Proyek",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint:
        "Belum ada katalog item produksi/bahan baku (mis. GRC Kerawangan m², Listplank m¹, Semen PC, Serat Fiberglass AR). Klik + Tambah Baru untuk mulai mengisi.",
      usesParcelCouriers: true,
      defaultCategories: [
        {
          id: "mfg-cat-1",
          name: "GRC Kerawangan / Krawangan",
          description: "Panel GRC kerawangan motif islami, minimalis & custom arsitektur",
          groupCode: "KRW",
          defaultRack: "Area Cetak A",
          defaultUnit: "m2",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#f59e0b",
        },
        {
          id: "mfg-cat-2",
          name: "GRC Listplank & Profil",
          description: "Listplank, lis profil beton/GRC, pilar & cornice fasad bangunan",
          groupCode: "LSP",
          defaultRack: "Area Cetak B",
          defaultUnit: "m1",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#0ea5e9",
        },
        {
          id: "mfg-cat-3",
          name: "Kubah, Menara & Ornamen",
          description: "Kubah masjid GRC, menara, relief, kaligrafi & ornamen custom",
          groupCode: "KBH",
          defaultRack: "Area Cetak C",
          defaultUnit: "unit",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#8b5cf6",
        },
        {
          id: "mfg-cat-4",
          name: "Bahan Baku Produksi",
          description: "Semen PC, pasir silika, serat fiberglass AR, besi rangka, cetakan & cat",
          groupCode: "BHN",
          defaultRack: "Gudang Bahan",
          defaultUnit: "sak",
          defaultShelfLifeDays: 90,
          requiresExpiry: true,
          badgeColorHex: "#10b981",
        },
        {
          id: "mfg-cat-5",
          name: "Jasa Pemasangan & Finishing",
          description: "Jasa survei, pemasangan di lokasi proyek, nat sealant & pengecatan",
          groupCode: "PSG",
          defaultRack: "Tim Lapangan",
          defaultUnit: "m2",
          defaultShelfLifeDays: 0,
          requiresExpiry: false,
          badgeColorHex: "#ec4899",
        },
      ],
      defaultUnits: [
        { id: "cu-1", code: "m2", name: "Meter Persegi (m²)" },
        { id: "cu-2", code: "m1", name: "Meter Lari (m¹)" },
        { id: "cu-3", code: "unit", name: "Unit / Panel" },
        { id: "cu-4", code: "sak", name: "Sak (Semen / Bahan)" },
        { id: "cu-5", code: "kg", name: "Kilogram (Serat / Cat)" },
        { id: "cu-6", code: "batang", name: "Batang (Besi / Rangka)" },
        { id: "cu-7", code: "paket", name: "Paket Borongan Proyek" },
      ],
    },
    seoDefaults: {
      industryLabel: "Produksi GRC Kerawangan, Listplank, Ornamen & Manufaktur Custom",
      primaryKeyword: "jasa pembuatan grc kerawangan listplank custom",
      titleTemplate: (b, c) => `${b} — Spesialis GRC Kerawangan, Listplank & Ornamen di ${c}`,
      descriptionTemplate: (b, c) =>
        `Pesan GRC kerawangan, listplank, kubah & ornamen arsitektur custom langsung dari workshop ${b} di ${c}. Terima survei, RAB & pemasangan.`,
    },
  },

  construction_property: {
    modelId: "construction_property",
    shortLabel: "Kontraktor & Properti",
    fullLabel: "Kontraktor Bangunan, Sipil, Interior, MEP & Properti",
    defaultVerticalSubTab: "production",
    nav: {
      hiddenTabs: ["qr_scanner", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "erp",
        "accounting",
        "hrd_payroll",
        "pos",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Proyek, RAB, Termin & BAST", shortLabel: "Proyek/RAB" },
        erp: { label: "Material Proyek & Gudang", shortLabel: "Material" },
        pos: { label: "Kuitansi & Tagihan", shortLabel: "Tagihan" },
      },
    },
    masterData: {
      heading: "Master Data Kontraktor & Material",
      subtitle:
        "Kelola Item Pekerjaan/Material, Supplier & Mandor, Pemilik Proyek, Kategori Pekerjaan (m²/m³/Ls), Armada Kirim & Rekening Bayar.",
      productsTabLabel: "Item Pekerjaan & Material",
      suppliersTabLabel: "Supplier & Subkon/Mandor",
      customersTabLabel: "Pemilik Proyek & Buyer",
      categoriesTabLabel: "Kategori Pekerjaan & Satuan",
      couriersTabLabel: "Armada & Logistik Proyek",
      showCouriersTab: true,
      showQrArrivalButton: false,
      emptyProductsHint: "Belum ada item pekerjaan/material proyek. Klik + Tambah Baru untuk menambahkan.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "con-1", name: "Pekerjaan Struktur & Sipil", description: "Pondasi, beton, dinding & atap", groupCode: "STR", defaultRack: "Proyek", defaultUnit: "m2", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "con-2", name: "Interior & Finishing", description: "Plafon, keramik, cat, kitchen set & partisi", groupCode: "INT", defaultRack: "Proyek", defaultUnit: "m2", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#0ea5e9" },
        { id: "con-3", name: "MEP (Listrik, Air & AC)", description: "Instalasi mekanikal, elektrikal & plumbing", groupCode: "MEP", defaultRack: "Proyek", defaultUnit: "titik", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "con-4", name: "Material Bangunan", description: "Semen, besi, keramik, kayu & cat proyek", groupCode: "MAT", defaultRack: "Gudang", defaultUnit: "unit", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "con-5", name: "Jasa Desain & Pengawasan", description: "Gambar kerja DED, 3D render & RAB", groupCode: "DSN", defaultRack: "Studio", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
      ],
      defaultUnits: [
        { id: "conu-1", code: "m2", name: "Meter Persegi (m²)" },
        { id: "conu-2", code: "m3", name: "Meter Kubik (m³)" },
        { id: "conu-3", code: "m1", name: "Meter Lari (m¹)" },
        { id: "conu-4", code: "titik", name: "Titik Instalasi" },
        { id: "conu-5", code: "ls", name: "Lump Sum (Borongan)" },
        { id: "conu-6", code: "unit", name: "Unit Rumah / Kavling" },
      ],
    },
    seoDefaults: {
      industryLabel: "Kontraktor Bangunan, Renovasi & Interior",
      primaryKeyword: "jasa kontraktor bangun renovasi rumah",
      titleTemplate: (b, c) => `${b} — Kontraktor Bangunan & Interior Terpercaya di ${c}`,
      descriptionTemplate: (b, c) => `Jasa bangun rumah, renovasi, RAB transparan & interior bergaransi di ${c} oleh ${b}.`,
    },
  },

  professional_services: {
    modelId: "professional_services",
    shortLabel: "Jasa Profesional & IT",
    fullLabel: "Jasa Profesional, Konsultan, Notaris, Hukum, Akuntan & IT",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["pos", "qr_scanner", "erp", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Proyek, RAB & Retainer", shortLabel: "Proyek/Jasa" },
        master: { label: "Master Jasa & Klien", shortLabel: "Master" },
        contacts: { label: "Direktori Klien", shortLabel: "Klien" },
      },
    },
    masterData: {
      heading: "Master Data Layanan Profesional",
      subtitle: "Kelola Paket Jasa/Retainer, Partner/Associate, Klien Korporat & Perorangan, Kategori Layanan serta Rekening Bayar.",
      productsTabLabel: "Paket Jasa & Tarif",
      suppliersTabLabel: "Partner & Sub-Konsultan",
      customersTabLabel: "Klien & Perusahaan",
      categoriesTabLabel: "Kategori Jasa & Satuan",
      couriersTabLabel: "Kurir",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint: "Belum ada daftar layanan jasa (mis. Retainer Pajak Bulanan, Pembuatan Akta, Pengembangan Website). Klik + Tambah Baru.",
      usesParcelCouriers: false,
      defaultCategories: [
        { id: "pro-1", name: "Retainer Bulanan", description: "Pendampingan hukum, pajak, pembukuan atau IT berkala", groupCode: "RET", defaultRack: "Jasa", defaultUnit: "bulan", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "pro-2", name: "Konsultasi & Advisory", description: "Sesi konsultasi bisnis, legal, keuangan atau arsitektur", groupCode: "KNS", defaultRack: "Jasa", defaultUnit: "jam", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#0ea5e9" },
        { id: "pro-3", name: "Akta, Legal & Perizinan", description: "Pendirian PT/CV, NIB, HKI, sertifikat & dokumen legal", groupCode: "LGL", defaultRack: "Dokumen", defaultUnit: "dokumen", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "pro-4", name: "Audit & Pelaporan Pajak", description: "SPT Tahunan, pembukuan PSAK & review kepatuhan", groupCode: "AUD", defaultRack: "Pajak", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "pro-5", name: "Proyek IT & Desain", description: "Pembuatan aplikasi, website, sistem & branding", groupCode: "PRJ", defaultRack: "Studio", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
      ],
      defaultUnits: [
        { id: "pu-1", code: "bulan", name: "Bulan (Retainer)" },
        { id: "pu-2", code: "jam", name: "Jam Konsultasi" },
        { id: "pu-3", code: "dokumen", name: "Dokumen / Akta" },
        { id: "pu-4", code: "kasus", name: "Perkara / Kasus" },
        { id: "pu-5", code: "paket", name: "Paket Proyek" },
      ],
    },
    seoDefaults: {
      industryLabel: "Jasa Profesional, Konsultan, Legal & Solusi IT",
      primaryKeyword: "konsultan profesional terpercaya",
      titleTemplate: (b, c) => `${b} — Layanan Konsultan & Jasa Profesional di ${c}`,
      descriptionTemplate: (b, c) => `Pendampingan profesional, legal, perpajakan & solusi bisnis terpercaya di ${c} bersama ${b}.`,
    },
  },

  clinic_service_booking: {
    modelId: "clinic_service_booking",
    shortLabel: "Klinik, Bengkel & Jasa",
    fullLabel: "Klinik, Apotek, Salon, Barbershop, Bengkel & Laundry",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "pos",
        "master",
        "erp",
        "qr_scanner",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Booking & Work Order Servis", shortLabel: "Booking/WO" },
        pos: { label: "Kasir Layanan & Produk", shortLabel: "Kasir" },
        erp: { label: "Stok Obat / Sparepart", shortLabel: "Stok" },
      },
    },
    masterData: {
      heading: "Master Layanan, Obat / Sparepart & Pasien",
      subtitle: "Kelola Daftar Layanan/Tindakan + Obat/Sparepart, Supplier, Pasien/Pelanggan, Kategori Layanan & Rekening Bayar.",
      productsTabLabel: "Layanan & Produk/Part",
      suppliersTabLabel: "Supplier Obat / Part",
      customersTabLabel: "Pasien & Pelanggan",
      categoriesTabLabel: "Kategori Layanan & Satuan",
      couriersTabLabel: "Antar-Jemput / Kurir",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Belum ada daftar layanan tindakan, servis, obat, atau sparepart. Klik + Tambah Baru.",
      usesParcelCouriers: false,
      defaultCategories: [
        { id: "cln-1", name: "Tindakan / Layanan Utama", description: "Pemeriksaan, perawatan wajah/rambut atau servis berkala", groupCode: "TND", defaultRack: "Ruang 1", defaultUnit: "sesi", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "cln-2", name: "Paket Membership / Terapi", description: "Paket 5x/10x kunjungan atau langganan cuci", groupCode: "PKT", defaultRack: "Paket", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "cln-3", name: "Obat, Skincare & Cairan", description: "Produk medis/kecantikan/oli dengan kontrol kedaluwarsa FEFO", groupCode: "OBT", defaultRack: "Rak Obat", defaultUnit: "pcs", defaultShelfLifeDays: 365, requiresExpiry: true, badgeColorHex: "#ec4899" },
        { id: "cln-4", name: "Sparepart & Aksesoris", description: "Suku cadang kendaraan, elektronik atau perlengkapan", groupCode: "PRT", defaultRack: "Rak Part", defaultUnit: "pcs", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "cln-5", name: "Laundry & Jasa Kilogram", description: "Cuci kering, setrika uap, dry clean & sepatu", groupCode: "LND", defaultRack: "Rak Cuci", defaultUnit: "kg", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#06b6d4" },
      ],
      defaultUnits: [
        { id: "clu-1", code: "sesi", name: "Sesi / Kunjungan" },
        { id: "clu-2", code: "layanan", name: "Tindakan / Servis" },
        { id: "clu-3", code: "pcs", name: "Pcs / Botol / Part" },
        { id: "clu-4", code: "kg", name: "Kilogram (Laundry)" },
        { id: "clu-5", code: "paket", name: "Paket Perawatan" },
      ],
    },
    seoDefaults: {
      industryLabel: "Klinik, Salon, Bengkel & Layanan Perawatan",
      primaryKeyword: "booking layanan klinik bengkel terpercaya",
      titleTemplate: (b, c) => `${b} — Layanan & Booking Online Terpercaya di ${c}`,
      descriptionTemplate: (b, c) => `Booking cepat via WhatsApp di ${b} (${c}). Layanan profesional, transparan & tercatat rapi.`,
    },
  },

  rental_hospitality: {
    modelId: "rental_hospitality",
    shortLabel: "Rental & Persewaan",
    fullLabel: "Rental & Persewaan (Alat Berat, Mobil, Tenda/EO, Kos/Villa)",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["pos", "qr_scanner", "erp", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Jadwal Sewa, Rental & Deposit", shortLabel: "Sewa/Rental" },
        master: { label: "Master Unit & Penyewa", shortLabel: "Master Unit" },
      },
    },
    masterData: {
      heading: "Master Unit Sewa, Vendor & Penyewa",
      subtitle: "Kelola Daftar Armada/Alat/Kamar Sewa, Vendor Perawatan, Penyewa, Kategori Aset & Rekening Bayar.",
      productsTabLabel: "Unit & Aset Sewa",
      suppliersTabLabel: "Vendor Perawatan / Mitra",
      customersTabLabel: "Penyewa & Tamu",
      categoriesTabLabel: "Kategori Unit & Satuan Sewa",
      couriersTabLabel: "Armada Antar",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint: "Belum ada unit/aset sewa terdaftar (mis. Avanza, Scaffolding, Tenda Dekorasi, Kamar Kos). Klik + Tambah Baru.",
      usesParcelCouriers: false,
      defaultCategories: [
        { id: "rnt-1", name: "Armada & Kendaraan", description: "Mobil, motor, bus pariwisata & pickup", groupCode: "ARM", defaultRack: "Pool", defaultUnit: "hari", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#0ea5e9" },
        { id: "rnt-2", name: "Alat Berat & Scaffolding", description: "Molen, genset, scaffolding & peralatan proyek", groupCode: "ALT", defaultRack: "Gudang Alat", defaultUnit: "hari", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "rnt-3", name: "Tenda, Sound & Wedding", description: "Tenda dekorasi, panggung, kursi & sound system", groupCode: "EVN", defaultRack: "Gudang EO", defaultUnit: "set", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
        { id: "rnt-4", name: "Kamar, Kos, Ruko & Villa", description: "Sewa kamar harian/bulanan, kontrakan & ruang kantor", groupCode: "RGN", defaultRack: "Properti", defaultUnit: "bulan", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "rnt-5", name: "Jasa Driver & Operator", description: "Tambahan pengemudi, kru pasang atau operator alat", groupCode: "OPR", defaultRack: "Kru", defaultUnit: "hari", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
      ],
      defaultUnits: [
        { id: "ru-1", code: "hari", name: "Hari (24 Jam)" },
        { id: "ru-2", code: "jam", name: "Jam" },
        { id: "ru-3", code: "bulan", name: "Bulan (Kos/Ruko)" },
        { id: "ru-4", code: "set", name: "Set / Paket Event" },
        { id: "ru-5", code: "unit", name: "Unit Aset" },
      ],
    },
    seoDefaults: {
      industryLabel: "Rental, Persewaan Aset & Akomodasi",
      primaryKeyword: "sewa rental terpercaya harga terbaik",
      titleTemplate: (b, c) => `${b} — Rental & Persewaan Resmi di ${c}`,
      descriptionTemplate: (b, c) => `Sewa armada, alat, properti & perlengkapan event terawat di ${c} bersama ${b}. Booking cepat via WhatsApp.`,
    },
  },

  education_training: {
    modelId: "education_training",
    shortLabel: "Pendidikan & Kursus",
    fullLabel: "Pendidikan, Kursus, Bimbel, Pesantren & LPK Pelatihan",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["pos", "qr_scanner", "erp", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "master",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "SPP, Kelas & Pendaftaran", shortLabel: "SPP/Kelas" },
        master: { label: "Master Program & Siswa", shortLabel: "Master" },
        hrd_payroll: { label: "Guru, Instruktur & Payroll", shortLabel: "Guru/HRD" },
        contacts: { label: "Siswa & Wali Murid", shortLabel: "Siswa/Wali" },
      },
    },
    masterData: {
      heading: "Master Program Belajar, Siswa & Rekening",
      subtitle: "Kelola Program Kelas/Kursus, Mitra Pengajar, Siswa & Wali Murid, Kategori Program serta Rekening SPP.",
      productsTabLabel: "Program & Biaya SPP",
      suppliersTabLabel: "Mitra Lembaga / Penerbit",
      customersTabLabel: "Siswa & Wali Murid",
      categoriesTabLabel: "Kategori Program & Satuan",
      couriersTabLabel: "Kurir",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint: "Belum ada program kelas/kursus atau komponen biaya SPP. Klik + Tambah Baru.",
      usesParcelCouriers: false,
      defaultCategories: [
        { id: "edu-1", name: "SPP / Iuran Bulanan", description: "Tagihan rutin bulanan siswa/santri", groupCode: "SPP", defaultRack: "Akademik", defaultUnit: "bulan", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "edu-2", name: "Program Kursus & LPK", description: "Kursus bahasa, komputer, keahlian kerja & bootcamp", groupCode: "KRS", defaultRack: "Kelas", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#0ea5e9" },
        { id: "edu-3", name: "Bimbingan Belajar", description: "Kelas reguler, privat & persiapan ujian", groupCode: "BMB", defaultRack: "Kelas", defaultUnit: "sesi", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "edu-4", name: "Ujian & Sertifikasi", description: "Biaya asesmen kompetensi & sertifikat resmi", groupCode: "UJI", defaultRack: "Sertifikasi", defaultUnit: "peserta", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "edu-5", name: "Modul, Buku & Seragam", description: "Perlengkapan belajar peserta didik", groupCode: "MDL", defaultRack: "Perlengkapan", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
      ],
      defaultUnits: [
        { id: "eu-1", code: "bulan", name: "Bulan (SPP)" },
        { id: "eu-2", code: "semester", name: "Semester" },
        { id: "eu-3", code: "sesi", name: "Pertemuan / Sesi" },
        { id: "eu-4", code: "paket", name: "Paket Program" },
        { id: "eu-5", code: "peserta", name: "Peserta / Siswa" },
      ],
    },
    seoDefaults: {
      industryLabel: "Lembaga Pendidikan, Kursus & Pelatihan",
      primaryKeyword: "kursus pelatihan bersertifikat terbaik",
      titleTemplate: (b, c) => `${b} — Lembaga Pendidikan & Pelatihan di ${c}`,
      descriptionTemplate: (b, c) => `Daftar kelas kursus, bimbel & pelatihan bersertifikat di ${c} bersama ${b}. Info pendaftaran via WhatsApp.`,
    },
  },

  travel_logistics: {
    modelId: "travel_logistics",
    shortLabel: "Travel & Ekspedisi",
    fullLabel: "Travel, Tour, Umrah/Haji, Ekspedisi & Trucking",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["qr_scanner", "erp", "forecast"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "pos",
        "master",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Booking Tour, Jamaah & Charter", shortLabel: "Tour/Trip" },
        pos: { label: "Resi, Tagihan & Lacak QR", shortLabel: "Resi/Lacak" },
      },
    },
    masterData: {
      heading: "Master Paket Travel, Armada & Jamaah/Pengirim",
      subtitle: "Kelola Paket Wisata/Umrah/Tarif Cargo, Vendor Hotel/Maskapai, Jamaah/Pengirim, Kategori Layanan & Rekening.",
      productsTabLabel: "Paket Tour / Tarif Cargo",
      suppliersTabLabel: "Vendor Hotel / Maskapai",
      customersTabLabel: "Jamaah & Pelanggan",
      categoriesTabLabel: "Kategori Paket & Satuan",
      couriersTabLabel: "Rute & Armada Ekspedisi",
      showCouriersTab: true,
      showQrArrivalButton: false,
      emptyProductsHint: "Belum ada paket perjalanan, umrah, atau rute tarif cargo. Klik + Tambah Baru.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "trv-1", name: "Paket Umrah & Haji", description: "Keberangkatan reguler, plus & VIP", groupCode: "UMR", defaultRack: "Umrah", defaultUnit: "pax", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#10b981" },
        { id: "trv-2", name: "Paket Tour & Wisata", description: "Wisata domestik, study tour & gathering kantor", groupCode: "TUR", defaultRack: "Tour", defaultUnit: "pax", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#0ea5e9" },
        { id: "trv-3", name: "Tiket, Visa & Hotel", description: "Reservasi tiket pesawat, kereta, hotel & visa", groupCode: "TKT", defaultRack: "Tiket", defaultUnit: "pax", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "trv-4", name: "Cargo & Ekspedisi", description: "Pengiriman barang darat, laut & udara", groupCode: "CRG", defaultRack: "Cargo", defaultUnit: "kg", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "trv-5", name: "Charter & Shuttle", description: "Sewa bus, elf, hiace & shuttle antar kota", groupCode: "CHR", defaultRack: "Armada", defaultUnit: "trip", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
      ],
      defaultUnits: [
        { id: "tu-1", code: "pax", name: "Pax / Orang / Jamaah" },
        { id: "tu-2", code: "trip", name: "Trip / Keberangkatan" },
        { id: "tu-3", code: "kg", name: "Kilogram (Cargo)" },
        { id: "tu-4", code: "koli", name: "Koli / Paket" },
        { id: "tu-5", code: "paket", name: "Paket Rombongan" },
      ],
    },
    seoDefaults: {
      industryLabel: "Biro Travel, Wisata, Umrah & Ekspedisi",
      primaryKeyword: "paket travel umrah wisata amanah",
      titleTemplate: (b, c) => `${b} — Travel, Wisata & Logistik Terpercaya di ${c}`,
      descriptionTemplate: (b, c) => `Pesan paket wisata, umrah & pengiriman cargo amanah di ${c} bersama ${b}.`,
    },
  },

  fnb_catering: {
    modelId: "fnb_catering",
    shortLabel: "F&B & Katering",
    fullLabel: "Restoran, Kafe, Katering, Bakery & Cloud Kitchen",
    defaultVerticalSubTab: "production",
    nav: {
      hiddenTabs: [],
      priorityCoreOrder: [
        "inbox",
        "pos",
        "operations_vertical",
        "master",
        "erp",
        "qr_scanner",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "forecast",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Pre-Order Katering & Event", shortLabel: "Katering" },
        pos: { label: "Kasir F&B & Delivery", shortLabel: "Kasir F&B" },
        erp: { label: "Stok Dapur & Bahan Baku", shortLabel: "Dapur/Stok" },
      },
    },
    masterData: {
      heading: "Master Menu, Katering & Bahan Dapur",
      subtitle: "Kelola Daftar Menu & Paket Katering, Supplier Bahan Segar, Pelanggan, Kategori Menu (FEFO) & Rekening Bayar.",
      productsTabLabel: "Menu & Paket Katering",
      suppliersTabLabel: "Supplier Bahan Dapur",
      customersTabLabel: "Pelanggan & Event",
      categoriesTabLabel: "Kategori Menu & Satuan",
      couriersTabLabel: "Kurir Delivery",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Belum ada menu makanan/minuman atau paket katering. Klik + Tambah Baru.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "fnb-1", name: "Paket Katering & Prasmanan", description: "Katering pernikahan, rapat kantor & aqiqah", groupCode: "KTR", defaultRack: "Dapur Event", defaultUnit: "porsi", defaultShelfLifeDays: 1, requiresExpiry: true, badgeColorHex: "#f59e0b" },
        { id: "fnb-2", name: "Nasi Box & Snack Box", description: "Paket kotak siap antar untuk acara", groupCode: "BOX", defaultRack: "Packing", defaultUnit: "box", defaultShelfLifeDays: 1, requiresExpiry: true, badgeColorHex: "#10b981" },
        { id: "fnb-3", name: "Menu Harian & Minuman", description: "Makanan utama, kopi, teh & minuman segar", groupCode: "MNU", defaultRack: "Bar/Kitchen", defaultUnit: "porsi", defaultShelfLifeDays: 2, requiresExpiry: true, badgeColorHex: "#06b6d4" },
        { id: "fnb-4", name: "Bakery & Cake Custom", description: "Roti, kue ulang tahun & hampers kue kering", groupCode: "BKR", defaultRack: "Showcase", defaultUnit: "pcs", defaultShelfLifeDays: 7, requiresExpiry: true, badgeColorHex: "#ec4899" },
        { id: "fnb-5", name: "Bahan Baku Dapur", description: "Beras, daging, bumbu, susu & kemasan", groupCode: "BHN", defaultRack: "Chiller/Dry", defaultUnit: "kg", defaultShelfLifeDays: 14, requiresExpiry: true, badgeColorHex: "#8b5cf6" },
      ],
      defaultUnits: [
        { id: "fu-1", code: "porsi", name: "Porsi" },
        { id: "fu-2", code: "box", name: "Box / Kotak" },
        { id: "fu-3", code: "paket", name: "Paket Acara" },
        { id: "fu-4", code: "pcs", name: "Pcs / Cup" },
        { id: "fu-5", code: "kg", name: "Kilogram (Bahan)" },
      ],
    },
    seoDefaults: {
      industryLabel: "Kuliner, Katering & Restoran",
      primaryKeyword: "katering nasi box kuliner enak halal",
      titleTemplate: (b, c) => `${b} — Kuliner & Katering Halal Terbaik di ${c}`,
      descriptionTemplate: (b, c) => `Pesan menu harian, nasi box & katering prasmanan higienis di ${c} dari ${b}.`,
    },
  },

  agribusiness_coop: {
    modelId: "agribusiness_coop",
    shortLabel: "Agribisnis & BUMDes",
    fullLabel: "Pertanian, Peternakan, Perikanan, BUMDes & Koperasi",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: ["qr_scanner"],
      priorityCoreOrder: [
        "inbox",
        "operations_vertical",
        "pos",
        "master",
        "erp",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "forecast",
        "seo_growth",
      ],
      labelOverrides: {
        operations_vertical: { label: "Sewa Aset, Iuran & Kontrak Panen", shortLabel: "Unit Usaha" },
        erp: { label: "Gudang Hasil Panen & Saprotan", shortLabel: "Gudang" },
      },
    },
    masterData: {
      heading: "Master Hasil Panen, Saprotan & Anggota",
      subtitle: "Kelola Hasil Panen/Olahan/Saprotan, Pemasok, Anggota/Pembeli, Kategori Komoditas & Rekening Kas.",
      productsTabLabel: "Komoditas & Saprotan",
      suppliersTabLabel: "Petani / Pemasok",
      customersTabLabel: "Anggota & Pembeli",
      categoriesTabLabel: "Kategori Komoditas & Satuan",
      couriersTabLabel: "Angkutan & Ekspedisi",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Belum ada data komoditas hasil panen, pupuk/pakan, atau jasa unit usaha BUMDes. Klik + Tambah Baru.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "agr-1", name: "Hasil Panen & Ternak", description: "Padi, jagung, hortikultura, telur, ikan & daging", groupCode: "PNN", defaultRack: "Gudang Panen", defaultUnit: "kg", defaultShelfLifeDays: 14, requiresExpiry: true, badgeColorHex: "#10b981" },
        { id: "agr-2", name: "Bibit, Pakan & Pupuk", description: "Sarana produksi pertanian & peternakan (Saprotan)", groupCode: "SPT", defaultRack: "Gudang Saprotan", defaultUnit: "karung", defaultShelfLifeDays: 180, requiresExpiry: true, badgeColorHex: "#f59e0b" },
        { id: "agr-3", name: "Produk Olahan Desa", description: "Keripik, madu, kopi desa & olahan UMKM", groupCode: "OLH", defaultRack: "Etalase", defaultUnit: "pack", defaultShelfLifeDays: 90, requiresExpiry: true, badgeColorHex: "#06b6d4" },
        { id: "agr-4", name: "Sewa Aset & Alsintan", description: "Sewa traktor, combine harvester, gedung & kios", groupCode: "SWA", defaultRack: "Aset Desa", defaultUnit: "hari", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "agr-5", name: "Iuran & Layanan Anggota", description: "Simpanan wajib/pokok, air bersih & jasa koperasi", groupCode: "IUR", defaultRack: "Koperasi", defaultUnit: "bulan", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#ec4899" },
      ],
      defaultUnits: [
        { id: "au-1", code: "kg", name: "Kilogram" },
        { id: "au-2", code: "ton", name: "Ton" },
        { id: "au-3", code: "karung", name: "Karung / Sak" },
        { id: "au-4", code: "liter", name: "Liter" },
        { id: "au-5", code: "pack", name: "Pack Kemasan" },
        { id: "au-6", code: "hari", name: "Hari (Sewa Alsintan)" },
      ],
    },
    seoDefaults: {
      industryLabel: "Agribisnis, Produk Desa, BUMDes & Koperasi",
      primaryKeyword: "hasil panen segar produk unggulan desa",
      titleTemplate: (b, c) => `${b} — Produk Pertanian & Unit Usaha Unggulan ${c}`,
      descriptionTemplate: (b, c) => `Hasil panen berkualitas, saprotan & layanan unit usaha resmi ${b} di ${c}.`,
    },
  },

  b2b_distributor: {
    modelId: "b2b_distributor",
    shortLabel: "Distributor B2B",
    fullLabel: "Distributor, Supplier, Grosir B2B & Pabrikasi Massal",
    defaultVerticalSubTab: "production",
    nav: {
      hiddenTabs: [],
      priorityCoreOrder: [
        "inbox",
        "master",
        "pos",
        "qr_scanner",
        "erp",
        "operations_vertical",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "forecast",
        "seo_growth",
      ],
      labelOverrides: {
        pos: { label: "Order Grosir, Tempo & Lacak", shortLabel: "Order B2B" },
        contacts: { label: "Toko, Agen & Reseller", shortLabel: "Agen/Toko" },
      },
    },
    masterData: {
      heading: "Master Data Distribusi & Grosir B2B",
      subtitle: "Kelola Katalog Partai Besar, Pabrik/Principal, Toko & Agen B2B, Kelompok Barang FIFO, Ekspedisi Kargo & Rekening.",
      productsTabLabel: "Produk Grosir / SKU",
      suppliersTabLabel: "Pabrik / Principal",
      customersTabLabel: "Toko & Agen B2B",
      categoriesTabLabel: "Kelompok SKU & Satuan",
      couriersTabLabel: "Ekspedisi & Armada Kargo",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Belum ada SKU barang grosir/distribusi. Klik + Tambah Baru untuk menginput katalog B2B.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "b2b-1", name: "Sembako & FMCG", description: "Barang kebutuhan pokok & perputaran cepat partai besar", groupCode: "FMC", defaultRack: "Zona A", defaultUnit: "karton", defaultShelfLifeDays: 180, requiresExpiry: true, badgeColorHex: "#10b981" },
        { id: "b2b-2", name: "Minuman & Bahan Kafe", description: "Partai besar kartonan untuk toko & HORECA", groupCode: "MNM", defaultRack: "Zona B", defaultUnit: "karton", defaultShelfLifeDays: 120, requiresExpiry: true, badgeColorHex: "#06b6d4" },
        { id: "b2b-3", name: "Bahan Bangunan & Industri", description: "Material teknik, alat & kebutuhan industri", groupCode: "IND", defaultRack: "Zona C", defaultUnit: "unit", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
        { id: "b2b-4", name: "Paket Agen & Reseller", description: "Bundling kuota pembukaan agen/toko baru", groupCode: "AGN", defaultRack: "Zona D", defaultUnit: "paket", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#6366f1" },
        { id: "b2b-5", name: "Kemasan & Pendukung", description: "Kardus, plastik, botol & perlengkapan packing", groupCode: "KEM", defaultRack: "Zona E", defaultUnit: "ball", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#8b5cf6" },
      ],
      defaultUnits: [
        { id: "bu-1", code: "karton", name: "Karton / Dus Besar" },
        { id: "bu-2", code: "ball", name: "Ball / Karung" },
        { id: "bu-3", code: "palet", name: "Palet" },
        { id: "bu-4", code: "lusin", name: "Lusin" },
        { id: "bu-5", code: "kg", name: "Kilogram" },
        { id: "bu-6", code: "pcs", name: "Pieces" },
      ],
    },
    seoDefaults: {
      industryLabel: "Distributor, Grosir B2B & Supplier",
      primaryKeyword: "distributor grosir supplier harga pabrik",
      titleTemplate: (b, c) => `${b} — Distributor & Supplier Grosir B2B di ${c}`,
      descriptionTemplate: (b, c) => `Suplai partai besar harga distributor dengan pengiriman cepat ke toko & agen di ${c} bersama ${b}.`,
    },
  },

  retail_trade: {
    modelId: "retail_trade",
    shortLabel: "Retail & Online Shop",
    fullLabel: "Retail, Toko, Warung, Butik & Online Shop (E-Commerce)",
    defaultVerticalSubTab: "services",
    nav: {
      hiddenTabs: [],
      priorityCoreOrder: [
        "inbox",
        "master",
        "pos",
        "qr_scanner",
        "erp",
        "operations_vertical",
        "accounting",
        "hrd_payroll",
        "marketing_strategy",
        "ai",
        "forecast",
        "seo_growth",
      ],
      labelOverrides: {},
    },
    masterData: {
      heading: "Master Data Usaha",
      subtitle:
        "Kelola data induk Barang (+ Card Picture), Supplier (+ View Detail), Pelanggan, Kelompok Barang & Aturan Auto-QR/FIFO, Kurir Ekspedisi (+ Pilihan Ongkir & Pengetahuan AI), serta Rekening Bayar.",
      productsTabLabel: "Barang",
      suppliersTabLabel: "Supplier",
      customersTabLabel: "Pelanggan",
      categoriesTabLabel: "Kelompok Barang & Satuan",
      couriersTabLabel: "Kurir Ekspedisi",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Belum ada produk di katalog. Klik + Tambah Baru untuk mulai menginput barang dagangan Anda.",
      usesParcelCouriers: true,
      defaultCategories: [
        { id: "cat-1", name: "Grosir", description: "Paket sembako & grosir untuk reseller/toko", groupCode: "GRO", defaultRack: "Rak A-1", defaultUnit: "karton", defaultShelfLifeDays: 180, requiresExpiry: true, badgeColorHex: "#10b981" },
        { id: "cat-2", name: "Minuman", description: "Kopi specialty, matcha, dan bahan minuman kafe", groupCode: "MNM", defaultRack: "Rak B-1", defaultUnit: "pack", defaultShelfLifeDays: 90, requiresExpiry: true, badgeColorHex: "#06b6d4" },
        { id: "cat-3", name: "Skincare & Herbal", description: "Produk perawatan, herbal, dan kosmetik dengan kontrol expired FEFO", groupCode: "SKC", defaultRack: "Rak C-1", defaultUnit: "pcs", defaultShelfLifeDays: 365, requiresExpiry: true, badgeColorHex: "#ec4899" },
        { id: "cat-4", name: "Merchandise", description: "Tumbler, kemasan, dan perlengkapan branding", groupCode: "MRC", defaultRack: "Rak D-1", defaultUnit: "pcs", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#8b5cf6" },
        { id: "cat-5", name: "Perangkat POS", description: "Printer thermal, kertas struk, dan paket kasir", groupCode: "POS", defaultRack: "Rak E-1", defaultUnit: "unit", defaultShelfLifeDays: 0, requiresExpiry: false, badgeColorHex: "#f59e0b" },
      ],
      defaultUnits: [
        { id: "u-1", code: "pcs", name: "Pieces / Buah" },
        { id: "u-2", code: "karton", name: "Karton / Dus Besar" },
        { id: "u-3", code: "kg", name: "Kilogram" },
        { id: "u-4", code: "pack", name: "Pack / Kemasan" },
        { id: "u-5", code: "unit", name: "Unit Perangkat" },
        { id: "u-6", code: "paket", name: "Paket Bundling" },
      ],
    },
    seoDefaults: {
      industryLabel: "Retail, Toko & Online Shop",
      primaryKeyword: "toko online produk berkualitas harga terbaik",
      titleTemplate: (b, c) => `${b} — Belanja Mudah & Pengiriman Cepat di ${c}`,
      descriptionTemplate: (b, c) => `Pesan produk berkualitas langsung dari ${b} di ${c}. Layanan cepat, aman & konsultasi WhatsApp 24/7.`,
    },
  },
};

export function resolveBusinessContext(
  storeProfile?: Partial<StoreBusinessProfile> | null,
  fallbackWorkspaceName?: string | null,
  options?: {
    editionId?: AppEditionId;
    provisionedPack?: ProvisionedIndustryPack | null;
  },
): BusinessContextProfile {
  const inferred = inferBusinessModelFromText({
    businessName: storeProfile?.businessName || fallbackWorkspaceName || "",
    businessTagline: storeProfile?.businessTagline || "",
    businessSector: storeProfile?.businessSector,
  });

  const editionId = options?.editionId;
  const tierMeta = editionId ? getEditionIndustryAdaptationMeta(editionId) : undefined;

  // Starter UMKM (Gratis) does NOT get paid multi-industry adaptation — stays in standard UMKM mode
  if (editionId === "starter") {
    const retailBase = BUSINESS_CONTEXT_PROFILES.retail_trade;
    return {
      ...retailBase,
      accounting: getDefaultAccountingBlueprint("retail_trade"),
      autoDetected: false,
      detectionReason:
        "Mode Standar UMKM — aktifkan langganan Growth Pro, Enterprise AI, atau Sovereign Corporate (Full) untuk membuka penyesuaian bidang usaha.",
      adaptationTier: "locked_umkm",
      adaptationLocked: true,
      detectedRecommendedModelId: inferred.modelId,
      provisionedPack: null,
      tierMeta,
    };
  }

  // Priority 1 (Subscribed Paid/Verified): Publisher HQ Provisioned Industry Pack + Dynamic System Blueprint!
  const pack = options?.provisionedPack ?? null;
  if (pack && BUSINESS_CONTEXT_PROFILES[pack.modelId]) {
    const base = BUSINESS_CONTEXT_PROFILES[pack.modelId];
    const bp = pack.systemBlueprint;
    const customCategories =
      Array.isArray(pack.customCategories) && pack.customCategories.length > 0
        ? pack.customCategories
        : base.masterData.defaultCategories;
    const customUnits =
      Array.isArray(pack.customUnits) && pack.customUnits.length > 0
        ? pack.customUnits
        : base.masterData.defaultUnits;

    const mergedNav: AdaptiveNavConfig = {
      hiddenTabs: bp?.nav?.hiddenTabs ?? base.nav.hiddenTabs,
      priorityCoreOrder: bp?.nav?.priorityCoreOrder ?? base.nav.priorityCoreOrder,
      labelOverrides: {
        ...base.nav.labelOverrides,
        ...(bp?.nav?.labelOverrides ?? {}),
      },
    };

    const mergedMasterData: AdaptiveMasterDataConfig = {
      ...base.masterData,
      ...(bp?.masterData ?? {}),
      defaultCategories: customCategories,
      defaultUnits: customUnits,
    };

    const mergedSeoDefaults: AdaptiveSeoDefaults = bp?.seoHeadline
      ? {
          industryLabel: bp.fullLabel || pack.templateName,
          primaryKeyword: bp.seoPrimaryKeyword || base.seoDefaults.primaryKeyword,
          titleTemplate: (b, c) => `${b} — ${bp.seoHeadline} di ${c}`,
          descriptionTemplate: (b, c) =>
            `${b} (${pack.templateName}) di ${c}. ${bp.tagline || bp.aiSummary || "Layanan profesional & konsultasi cepat via WhatsApp."}`,
        }
      : base.seoDefaults;

    return {
      ...base,
      shortLabel: bp?.shortLabel || base.shortLabel,
      fullLabel: bp?.fullLabel || pack.templateName || base.fullLabel,
      nav: mergedNav,
      masterData: mergedMasterData,
      seoDefaults: mergedSeoDefaults,
      accounting: bp?.accounting ?? getDefaultAccountingBlueprint(pack.modelId),
      operations: bp?.operations,
      voiceQuickPrompts: bp?.voiceQuickPrompts,
      autoDetected: false,
      detectionReason: `Template Publisher HQ aktif (${pack.templateName} · v${pack.blueprintVersion ?? 1} · ${pack.editionId.toUpperCase()})`,
      adaptationTier: tierMeta?.tier ?? "enterprise_adaptive",
      adaptationLocked: false,
      detectedRecommendedModelId: pack.modelId,
      provisionedPack: pack,
      tierMeta,
    };
  }

  // Priority 2: Explicit user business model selection (Pro / Enterprise / Sovereign)
  if (storeProfile?.businessModel && BUSINESS_CONTEXT_PROFILES[storeProfile.businessModel]) {
    const base = BUSINESS_CONTEXT_PROFILES[storeProfile.businessModel];
    return {
      ...base,
      accounting: getDefaultAccountingBlueprint(base.modelId),
      autoDetected: false,
      detectionReason: `Dipilih pengguna (${base.shortLabel})`,
      adaptationTier: tierMeta?.tier ?? "sovereign_full",
      adaptationLocked: false,
      detectedRecommendedModelId: base.modelId,
      provisionedPack: null,
      tierMeta,
    };
  }

  // Priority 3: Automatic inference from business name/tagline/sector (when subscribed or edition omitted)
  const base = BUSINESS_CONTEXT_PROFILES[inferred.modelId];
  return {
    ...base,
    accounting: getDefaultAccountingBlueprint(base.modelId),
    autoDetected: true,
    detectionReason: inferred.reason,
    adaptationTier: tierMeta?.tier ?? "sovereign_full",
    adaptationLocked: false,
    detectedRecommendedModelId: inferred.modelId,
    provisionedPack: null,
    tierMeta,
  };
}

export const BUSINESS_MODEL_OPTIONS: Array<{
  id: BusinessModelId;
  shortLabel: string;
  label: string;
}> = (Object.keys(BUSINESS_CONTEXT_PROFILES) as BusinessModelId[]).map((id) => ({
  id,
  shortLabel: BUSINESS_CONTEXT_PROFILES[id].shortLabel,
  label: BUSINESS_CONTEXT_PROFILES[id].fullLabel,
}));
