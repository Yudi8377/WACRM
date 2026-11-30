import type { EditionId, TenantCustomerRecord } from "./publisher-types";
import { getSubSectorByCode, type IndustrySubSector } from "./industry-subsectors";

export type PublisherBusinessModelId =
  | "media_agency"
  | "custom_manufacturing"
  | "construction_property"
  | "professional_services"
  | "clinic_service_booking"
  | "rental_hospitality"
  | "education_training"
  | "travel_logistics"
  | "fnb_catering"
  | "agribusiness_coop"
  | "b2b_distributor"
  | "retail_trade";

export interface TemplateCategoryPreset {
  id: string;
  name: string;
  description: string;
  groupCode: string;
  defaultRack?: string;
  defaultUnit?: string;
  defaultShelfLifeDays?: number;
  requiresExpiry?: boolean;
  badgeColorHex?: string;
}

export interface TemplateUnitPreset {
  id: string;
  code: string;
  name: string;
}

export interface TemplateCourierPreset {
  id: string;
  code: string;
  name: string;
  serviceType: string;
  baseRate: number;
  estimatedDays: string;
  isActive: boolean;
  codSupported?: boolean;
}

export interface CoaAccountPreset {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";
}

export interface AccountingTaxProfile {
  defaultPpnRate: number;
  defaultPphLabel: string;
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
  nav?: {
    hiddenTabs?: string[];
    priorityCoreOrder?: string[];
    labelOverrides?: Record<string, { label: string; shortLabel: string }>;
  };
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

export interface PublisherIndustryTemplate {
  id: string;
  code: string;
  modelId: PublisherBusinessModelId;
  name: string;
  shortLabel: string;
  tagline: string;
  targetBusinesses: string;
  isCustom?: boolean;
  generatedByAi?: boolean;
  blueprintVersion?: number;
  proTools: string[];
  enterpriseTools: string[];
  sovereignFullTools: string[];
  documentTemplates: string[];
  defaultCategories: TemplateCategoryPreset[];
  defaultUnits: TemplateUnitPreset[];
  defaultCouriers?: TemplateCourierPreset[];
  aiPromptContext: string;
  systemBlueprint?: DynamicSystemBlueprint;
  updatedAt: string;
}

export type PaidSubscriptionEdition = Exclude<EditionId, "starter">;

export interface TenantIndustryProvisionRecord {
  id: string;
  tenantId: string;
  tenantEmail: string;
  companyName: string;
  templateId: string;
  templateCode: string;
  templateName: string;
  subSectorCode?: string;
  subSectorName?: string;
  reportDocumentNumber?: string;
  blueprintVersion: number;
  modelId: PublisherBusinessModelId;
  editionId: PaidSubscriptionEdition;
  paymentStatus: "verified_paid" | "trial_authorized";
  paymentRef: string;
  licenseKey: string;
  includedTools: string[];
  documentTemplates: string[];
  customCategories: TemplateCategoryPreset[];
  customUnits: TemplateUnitPreset[];
  customCouriers?: TemplateCourierPreset[];
  aiPromptContext: string;
  systemBlueprint?: DynamicSystemBlueprint;
  provisionedBy: string;
  provisionedAt: string;
  syncStatus: "synced_to_wacrm" | "saved_locally";
  syncMessage?: string;
}

export const TIER_PROVISIONING_MATRIX: Record<
  EditionId,
  {
    editionId: EditionId;
    label: string;
    canProvision: boolean;
    sectorQuota: string;
    pirantiScope: string;
    badgeTone: "slate" | "sky" | "emerald" | "violet";
  }
> = {
  starter: {
    editionId: "starter",
    label: "Starter UMKM (Gratis)",
    canProvision: false,
    sectorQuota: "Terkunci · Mode Standar UMKM",
    pirantiScope:
      "Tidak termasuk penyesuaian bidang usaha & template piranti Publisher HQ. Hanya mode retail/UMKM standar.",
    badgeTone: "slate",
  },
  pro: {
    editionId: "pro",
    label: "Growth Pro (Berlangganan)",
    canProvision: true,
    sectorQuota: "1 Bidang Usaha Aktif",
    pirantiScope:
      "Master Data kategori/satuan sektor, Menu Sidebar & Mobile Adaptif, serta Operasi Vertikal Inti pasca-pembayaran.",
    badgeTone: "sky",
  },
  enterprise: {
    editionId: "enterprise",
    label: "Enterprise AI Suite",
    canProvision: true,
    sectorQuota: "12 Sektor Penuh + AI Industri",
    pirantiScope:
      "Semua piranti Pro + Operasi Vertikal Lengkap (RAB/BOM/SPK/Termin/BAST/MOU), Jurnal Otomatis & 9 Agen AI Kontekstual Industri.",
    badgeTone: "emerald",
  },
  sovereign: {
    editionId: "sovereign",
    label: "Sovereign Corporate (FULL)",
    canProvision: true,
    sectorQuota: "FULL UNLIMITED · Multi-Divisi/Holding",
    pirantiScope:
      "Akses 100% FULL: seluruh 12 sektor Multi-Divisi, Custom Blueprint & Piranti Eksklusif Publisher HQ, Suite SEO Korporat Adaptif, HRD/Payroll, PSAK/SPT & White-Label APK/Domain.",
    badgeTone: "violet",
  },
};

export const PUBLISHER_INDUSTRY_TEMPLATES: PublisherIndustryTemplate[] = [
  {
    id: "tpl-media-cybermedia",
    code: "TPL-MED-01",
    modelId: "media_agency",
    name: "Media, Cybermedia, Portal Berita & Agensi",
    shortLabel: "Media & Cybermedia",
    tagline: "Paket lengkap untuk perusahaan pers, portal berita online, cybermedia, EO & agensi periklanan.",
    targetBusinesses: "Portal Berita, PT Cybermedia, TV/Radio Lokal, Agensi Iklan, Media Partner",
    proTools: [
      "Master Data Iklan & Redaksi (Kategori ADV/BNR/MOU/LPT/SPN)",
      "Satuan Publikasi (tayang, artikel, slot, bulan, kontrak, paket)",
      "Sidebar Fokus Media (Auto-sembunyikan Gudang & QR FIFO)",
      "Pencatatan Order Advertorial & Jadwal Tayang",
    ],
    enterpriseTools: [
      "Manajemen Kontrak MOU Pemda/Instansi & Retainer Bulanan",
      "Bukti Tayang (URL/Clip) & Penagihan Termin Otomatis",
      "Jurnal Akuntansi Pendapatan Iklan & Komisi Marketing",
      "9 Agen AI Khusus Rate Card, Pitching Iklan & Follow-Up Klien",
    ],
    sovereignFullTools: [
      "FULL Multi-Divisi (Portal Berita + Event Organizer + Merchandise)",
      "Suite SEO Korporat Berita & JSON-LD NewsMedia Adaptif",
      "HRD & Payroll Redaksi + Honor Kontributor/Wartawan",
      "Custom Template Dokumen MOU & White-Label Branded APK/Domain",
    ],
    documentTemplates: [
      "Kontrak Kerjasama MOU Media & Instansi",
      "Rate Card & Penawaran Paket Advertorial",
      "Invoice Tagihan Iklan & Retainer",
      "Laporan Bukti Tayang & Kliping Klien",
    ],
    defaultCategories: [
      { id: "med-cat-1", name: "Advertorial & Rilis Berita", description: "Artikel berbayar, press release instansi & publikasi korporasi", groupCode: "ADV", defaultRack: "Redaksi", defaultUnit: "tayang", badgeColorHex: "#0ea5e9" },
      { id: "med-cat-2", name: "Banner & Spot Iklan", description: "Banner homepage, sidebar, pop-up & display ads portal", groupCode: "BNR", defaultRack: "Slot Web", defaultUnit: "bulan", badgeColorHex: "#10b981" },
      { id: "med-cat-3", name: "Kontrak MOU & Retainer", description: "Kerjasama publikasi rutin Pemda, DPRD, BUMN & swasta", groupCode: "MOU", defaultRack: "Legal MOU", defaultUnit: "kontrak", badgeColorHex: "#6366f1" },
      { id: "med-cat-4", name: "Liputan Video & Sosmed", description: "Produksi video berita, reels, YouTube & live streaming", groupCode: "LPT", defaultRack: "Studio", defaultUnit: "paket", badgeColorHex: "#f59e0b" },
      { id: "med-cat-5", name: "Media Partner & Event", description: "Sponsorship publikasi acara, seminar & rilis brand", groupCode: "SPN", defaultRack: "Event PR", defaultUnit: "paket", badgeColorHex: "#ec4899" },
    ],
    defaultUnits: [
      { id: "mu-1", code: "tayang", name: "Kali Tayang / Publikasi" },
      { id: "mu-2", code: "artikel", name: "Artikel / Rilis Berita" },
      { id: "mu-3", code: "slot", name: "Slot Banner / Posisi" },
      { id: "mu-4", code: "bulan", name: "Bulan (Retainer / Tayang)" },
      { id: "mu-5", code: "kontrak", name: "Kontrak MOU / Periode" },
      { id: "mu-6", code: "paket", name: "Paket Publikasi Lengkap" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Perusahaan Media/Cybermedia/Agensi. Fokuskan CS AI pada rate card advertorial, slot banner, kontrak MOU instansi, jadwal tayang berita, bukti link tayang, dan invoice kerjasama media.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-custom-manufacturing",
    code: "TPL-GRC-02",
    modelId: "custom_manufacturing",
    name: "Produksi Custom, GRC, Arsitektur & Bengkel Make-to-Order",
    shortLabel: "Produksi Custom & GRC",
    tagline: "Paket khusus fabrikasi GRC kerawangan, listplank, kubah, bengkel las, kanopi, mebel & konveksi custom.",
    targetBusinesses: "Pabrik GRC (MMURIA ARCH), Bengkel Las/Aluminium, Mebel Custom, Konveksi, Percetakan",
    proTools: [
      "Master Katalog Pekerjaan Custom & Bahan Baku (KRW/LSP/KBH/BHN/PSG)",
      "Satuan Luas/Panjang (m², m¹, unit, set, sak, batang)",
      "Sidebar Fokus Proyek (RAB, SPK, Bahan Baku & Tagihan)",
      "Pencatatan Order Custom & Kalkulasi Harga Dasar",
    ],
    enterpriseTools: [
      "RAB Otomatis + BOM Bahan Baku (Semen, Fiberglass, Besi, Cetakan)",
      "SPK Produksi Workshop → QC → Pengiriman → Pemasangan",
      "Penagihan Termin Bertahap (DP, Progres, Pelunasan) + BAST",
      "Jurnal Akuntansi HPP Proyek & Upah Tukang Otomatis",
    ],
    sovereignFullTools: [
      "FULL Multi-Workshop / Multi-Proyek Korporat + MRP/EOQ Bahan",
      "HRD & Payroll Borongan/Upah Tukang + Slip Gaji",
      "Suite SEO Korporat Kontraktor & Katalog Portofolio",
      "Custom Template RAB/SPK/BAST & White-Label Branded APK",
    ],
    documentTemplates: [
      "Penawaran & Rencana Anggaran Biaya (RAB)",
      "Bill of Materials (BOM) Kebutuhan Produksi",
      "Surat Perintah Kerja (SPK) Workshop",
      "Berita Acara Serah Terima (BAST) & Kwitansi Termin",
    ],
    defaultCategories: [
      { id: "mfg-cat-1", name: "GRC Kerawangan / Krawangan", description: "Panel GRC motif islami, minimalis & custom arsitektur", groupCode: "KRW", defaultRack: "Area Cetak A", defaultUnit: "m2", badgeColorHex: "#f59e0b" },
      { id: "mfg-cat-2", name: "GRC Listplank & Profil", description: "Listplank, lis profil beton/GRC, pilar & cornice fasad", groupCode: "LSP", defaultRack: "Area Cetak B", defaultUnit: "m1", badgeColorHex: "#0ea5e9" },
      { id: "mfg-cat-3", name: "Kubah, Menara & Ornamen", description: "Kubah masjid GRC, menara, relief & kaligrafi custom", groupCode: "KBH", defaultRack: "Area Cetak C", defaultUnit: "unit", badgeColorHex: "#8b5cf6" },
      { id: "mfg-cat-4", name: "Bahan Baku Produksi", description: "Semen PC, pasir silika, serat fiberglass AR, besi rangka & cat", groupCode: "BHN", defaultRack: "Gudang Bahan", defaultUnit: "sak", badgeColorHex: "#10b981" },
      { id: "mfg-cat-5", name: "Jasa Survey & Pasang", description: "Survey ukur lapangan, scaffolding, pemasangan & finishing", groupCode: "PSG", defaultRack: "Tim Lapangan", defaultUnit: "m2", badgeColorHex: "#ec4899" },
    ],
    defaultUnits: [
      { id: "mfu-1", code: "m2", name: "Meter Persegi (m²)" },
      { id: "mfu-2", code: "m1", name: "Meter Lari (m¹)" },
      { id: "mfu-3", code: "unit", name: "Unit / Panel" },
      { id: "mfu-4", code: "set", name: "Set / Paket Proyek" },
      { id: "mfu-5", code: "sak", name: "Sak / Zak (Bahan)" },
      { id: "mfu-6", code: "batang", name: "Batang / Lembar" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Produksi Custom Make-to-Order (GRC Kerawangan, Listplank, Kubah, Bengkel Las/Mebel). Bantu hitung estimasi luas m²/m¹, jadwal survey, RAB, termin DP/progres, dan waktu pengerjaan workshop.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-construction-property",
    code: "TPL-KST-03",
    modelId: "construction_property",
    name: "Kontraktor, Konstruksi, Interior & Properti",
    shortLabel: "Konstruksi & Properti",
    tagline: "Kelola proyek renovasi, borongan sipil, desain interior, kavling & termin kontraktor.",
    targetBusinesses: "CV/PT Kontraktor Sipil, Jasa Renovasi, Desain Interior, Developer Properti",
    proTools: [
      "Master Item Pekerjaan Sipil, Interior & Material Proyek",
      "Satuan Proyek (m², m³, titik, ls, paket)",
      "Menu Fokus Proyek & Tagihan Klien",
    ],
    enterpriseTools: [
      "RAB Proyek, BOM Material, SPK Subkon & Progres Termin",
      "BAST Serah Terima & Retensi Proyek",
      "Jurnal Kas Proyek & 9 Agen AI Survey/Estimasi",
    ],
    sovereignFullTools: [
      "FULL Multi-Proyek Korporat + Akuntansi PSAK/PPh Final 4(2) Jasa Konstruksi",
      "HRD & Payroll Mandor/Tukang + Audit Biaya Proyek",
      "Suite SEO Korporat Properti & White-Label Branded APK",
    ],
    documentTemplates: [
      "Kontrak Borongan & RAB Konstruksi",
      "SPK Subkontraktor & Mandor",
      "Invoice Termin & Retensi 5%",
      "BAST Serah Terima Bangunan",
    ],
    defaultCategories: [
      { id: "con-1", name: "Pekerjaan Struktur & Sipil", description: "Pondasi, beton bertulang, dinding & atap", groupCode: "STR", defaultUnit: "m2", badgeColorHex: "#f59e0b" },
      { id: "con-2", name: "Finishing & Interior", description: "Plafon, keramik, cat, kitchen set & furnitur", groupCode: "FIN", defaultUnit: "m2", badgeColorHex: "#0ea5e9" },
      { id: "con-3", name: "MEP (Listrik & Plumbing)", description: "Instalasi listrik, air bersih, AC & sanitasi", groupCode: "MEP", defaultUnit: "titik", badgeColorHex: "#8b5cf6" },
      { id: "con-4", name: "Desain & Perencanaan", description: "Gambar kerja, 3D render, RAB & IMB/PBG", groupCode: "DSN", defaultUnit: "paket", badgeColorHex: "#10b981" },
    ],
    defaultUnits: [
      { id: "cu-1", code: "m2", name: "Meter Persegi (m²)" },
      { id: "cu-2", code: "m3", name: "Meter Kubik (m³)" },
      { id: "cu-3", code: "titik", name: "Titik Instalasi" },
      { id: "cu-4", code: "ls", name: "Lump Sum (LS)" },
      { id: "cu-5", code: "paket", name: "Paket Pekerjaan" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Kontraktor Konstruksi/Interior/Properti. Fokus pada jadwal survey lokasi, estimasi RAB per m², sistem termin, garansi pekerjaan, dan dokumen BAST.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-professional-services",
    code: "TPL-PRO-04",
    modelId: "professional_services",
    name: "Jasa Profesional, Konsultan, Notaris, Hukum & IT",
    shortLabel: "Jasa Profesional & IT",
    tagline: "Untuk kantor konsultan pajak/akuntansi, notaris/PPAT, advokat, software house & studio digital.",
    targetBusinesses: "Konsultan Pajak/Hukum, Notaris/PPAT, Software House, Digital Agency",
    proTools: [
      "Master Paket Jasa, Retainer & Konsultasi (KNS/RTN/PRJ/LGL)",
      "Satuan Jasa (jam, sesi, bulan, berkas, proyek)",
      "Menu Fokus Klien (Auto-sembunyikan Gudang & Kurir)",
    ],
    enterpriseTools: [
      "Tracking Retainer Klien, SLA Deliverable & Tagihan Berkala",
      "Jurnal Pendapatan Jasa & Potongan PPh 23",
      "9 Agen AI Penjadwalan Konsultasi & Proposal Otomatis",
    ],
    sovereignFullTools: [
      "FULL Multi-Partner / Multi-Divisi Firma + Akuntansi PSAK & SPT",
      "HRD & Payroll Konsultan + KPI Billing",
      "Suite SEO Korporat Firma & White-Label Branded Portal",
    ],
    documentTemplates: [
      "Proposal & Engagement Letter",
      "Perjanjian Retainer Bulanan",
      "Invoice Jasa Profesional & Faktur Pajak",
      "Berita Acara Penyelesaian Pekerjaan",
    ],
    defaultCategories: [
      { id: "pro-1", name: "Konsultasi & Advisory", description: "Sesi konsultasi pajak, hukum, bisnis & strategi", groupCode: "KNS", defaultUnit: "sesi", badgeColorHex: "#6366f1" },
      { id: "pro-2", name: "Retainer Bulanan", description: "Pendampingan pajak, akuntansi, maintenance IT & legal", groupCode: "RTN", defaultUnit: "bulan", badgeColorHex: "#10b981" },
      { id: "pro-3", name: "Proyek Implementasi", description: "Pembuatan aplikasi, website, audit & restrukturisasi", groupCode: "PRJ", defaultUnit: "proyek", badgeColorHex: "#0ea5e9" },
      { id: "pro-4", name: "Pengurusan Legalitas & Akta", description: "Pendirian PT/CV, akta notaris, HAKI & perizinan OSS", groupCode: "LGL", defaultUnit: "berkas", badgeColorHex: "#f59e0b" },
    ],
    defaultUnits: [
      { id: "pu-1", code: "sesi", name: "Sesi Konsultasi" },
      { id: "pu-2", code: "jam", name: "Jam (Billable Hour)" },
      { id: "pu-3", code: "bulan", name: "Bulan (Retainer)" },
      { id: "pu-4", code: "proyek", name: "Proyek / Deliverable" },
      { id: "pu-5", code: "berkas", name: "Berkas / Dokumen" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Firma Jasa Profesional/Konsultan/Notaris/Software House. Fokus pada penjadwalan sesi konsultasi, paket retainer bulanan, ruang lingkup proyek, dan kerahasiaan dokumen klien.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-clinic-service-booking",
    code: "TPL-KLN-05",
    modelId: "clinic_service_booking",
    name: "Klinik, Salon, Barbershop, Bengkel & Laundry",
    shortLabel: "Klinik, Salon & Servis",
    tagline: "Booking jadwal layanan, riwayat perawatan/servis, kontrol obat/bahan FEFO & kasir cepat.",
    targetBusinesses: "Klinik Pratama/Estetika, Dental, Salon/Spa, Bengkel Motor/Mobil, Laundry",
    proTools: [
      "Master Paket Treatment/Servis & Obat/Sparepart (TRM/SRV/OBT/PKT)",
      "Satuan Layanan (sesi, kunjungan, paket, pcs, kg)",
      "Menu Fokus Booking, Antrean & Kasir Layanan",
    ],
    enterpriseTools: [
      "Manajemen Booking Jadwal, Follow-Up Kunjungan Ulang & Membership",
      "Kontrol Stok Bahan Habis Pakai & Obat (FEFO)",
      "Jurnal Kas & Komisi Terapis/Dokter/Mekanik Otomatis",
    ],
    sovereignFullTools: [
      "FULL Multi-Cabang Klinik/Outlet + Konsolidasi Akuntansi PSAK",
      "HRD, Shift & Komisi Dokter/Terapis/Mekanik",
      "Suite SEO Lokal Google Maps & Branded Mobile App Pasien/Pelanggan",
    ],
    documentTemplates: [
      "Kartu Booking & Antrean Layanan",
      "Struk Kasir Treatment / Servis",
      "Kartu Paket Membership / Sesi",
      "Reminder Kunjungan Ulang WhatsApp",
    ],
    defaultCategories: [
      { id: "cln-1", name: "Layanan Utama / Treatment", description: "Konsultasi dokter, perawatan wajah, potong rambut & spa", groupCode: "TRM", defaultUnit: "sesi", badgeColorHex: "#0ea5e9" },
      { id: "cln-2", name: "Servis & Perawatan Berkala", description: "Tune-up, servis AC, cuci premium & laundry express", groupCode: "SRV", defaultUnit: "unit", badgeColorHex: "#f59e0b" },
      { id: "cln-3", name: "Obat, Skincare & Cairan", description: "Produk medis/kecantikan/oli dengan kontrol FEFO", groupCode: "OBT", defaultUnit: "pcs", requiresExpiry: true, defaultShelfLifeDays: 365, badgeColorHex: "#ec4899" },
      { id: "cln-4", name: "Paket Membership & Bundling", description: "Paket 5x/10x kunjungan hemat & kartu member", groupCode: "PKT", defaultUnit: "paket", badgeColorHex: "#10b981" },
    ],
    defaultUnits: [
      { id: "clu-1", code: "sesi", name: "Sesi / Tindakan" },
      { id: "clu-2", code: "paket", name: "Paket Kunjungan" },
      { id: "clu-3", code: "pcs", name: "Pcs / Botol / Item" },
      { id: "clu-4", code: "kg", name: "Kilogram (Laundry)" },
      { id: "clu-5", code: "unit", name: "Unit Kendaraan/Alat" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Klinik/Salon/Bengkel/Laundry berbasis booking. Fokus pada slot jadwal tersedia, harga layanan/paket, estimasi durasi, dan pengingat kontrol/servis berkala.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-rental-hospitality",
    code: "TPL-RNT-06",
    modelId: "rental_hospitality",
    name: "Rental Unit, Persewaan Alat, Kost, Villa & Homestay",
    shortLabel: "Rental & Hospitality",
    tagline: "Kelola ketersediaan unit sewa, deposit jaminan, jadwal check-in/out & denda keterlambatan.",
    targetBusinesses: "Rental Mobil, Sewa Tenda/Sound/Scaffolding, Kost/Kontrakan, Villa/Homestay",
    proTools: [
      "Master Armada/Kamar/Alat Sewa (ARM/KMR/ALT/EVN)",
      "Satuan Sewa (hari, malam, jam, bulan, event)",
      "Menu Fokus Booking Sewa & Tagihan Deposit",
    ],
    enterpriseTools: [
      "Kalender Ketersediaan Unit, Check-In/Out & Pengembalian Deposit",
      "Reminder Jatuh Tempo Sewa Kost/Unit Otomatis via WhatsApp",
      "Jurnal Pendapatan Sewa & Biaya Perawatan Unit",
    ],
    sovereignFullTools: [
      "FULL Multi-Properti / Multi-Cabang Armada + PSAK & Pajak",
      "HRD Driver/Housekeeping + Laporan Okupansi & ROI Aset",
      "Suite SEO Booking Langsung Tanpa Komisi OTA + Branded App",
    ],
    documentTemplates: [
      "Surat Perjanjian Sewa & Serah Terima Unit",
      "Kwitansi Deposit & Pelunasan Sewa",
      "Checklist Kondisi Unit Check-In/Out",
      "Invoice Tagihan Sewa Bulanan/Harian",
    ],
    defaultCategories: [
      { id: "rnt-1", name: "Armada & Kendaraan", description: "Sewa mobil, motor, elf, hiace & alat berat", groupCode: "ARM", defaultUnit: "hari", badgeColorHex: "#0ea5e9" },
      { id: "rnt-2", name: "Kamar, Kost & Villa", description: "Kamar harian, villa, homestay & kost bulanan", groupCode: "KMR", defaultUnit: "malam", badgeColorHex: "#10b981" },
      { id: "rnt-3", name: "Alat Event & Proyek", description: "Tenda, sound system, genset, kamera & scaffolding", groupCode: "ALT", defaultUnit: "event", badgeColorHex: "#f59e0b" },
      { id: "rnt-4", name: "Paket Wedding & Dekorasi", description: "Paket pelaminan, lighting & perlengkapan acara", groupCode: "EVN", defaultUnit: "paket", badgeColorHex: "#ec4899" },
    ],
    defaultUnits: [
      { id: "ru-1", code: "hari", name: "Hari (24 Jam)" },
      { id: "ru-2", code: "malam", name: "Malam (Check-in/out)" },
      { id: "ru-3", code: "bulan", name: "Bulan (Kost/Kontrak)" },
      { id: "ru-4", code: "event", name: "Per Event / Acara" },
      { id: "ru-5", code: "unit", name: "Unit / Set Alat" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Usaha Rental/Persewaan/Hospitality. Fokus pada ketersediaan tanggal, tarif sewa per hari/malam/bulan, syarat jaminan/deposit, dan panduan check-in/serah terima.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-education-training",
    code: "TPL-EDU-07",
    modelId: "education_training",
    name: "Lembaga Kursus, Bimbel, Pesantren, Sekolah & Pelatihan",
    shortLabel: "Pendidikan & Kursus",
    tagline: "Pendaftaran peserta didik, tagihan SPP bulanan, paket kelas/bootcamp & sertifikasi.",
    targetBusinesses: "Bimbel, LPK, Kursus Bahasa/Coding, Pesantren, PAUD/Sekolah, Akademi",
    proTools: [
      "Master Program Kelas, SPP & Modul (KLS/SPP/WKS/MDL)",
      "Satuan Pendidikan (bulan, sesi, semester, program, peserta)",
      "Menu Fokus Akademik & Pembayaran SPP (Tanpa Gudang/Kurir)",
    ],
    enterpriseTools: [
      "Billing SPP Otomatis & Pengingat Orang Tua via WhatsApp",
      "Manajemen Batch Angkatan, Kuota Kelas & Sertifikat",
      "Jurnal Kas Yayasan/Lembaga & Honor Pengajar",
    ],
    sovereignFullTools: [
      "FULL Multi-Cabang Lembaga Pendidikan + Akuntansi Yayasan PSAK 45/ISAK 35",
      "HRD & Payroll Guru/Instruktur + Evaluasi KPI",
      "Suite SEO Pendaftaran Siswa Baru (PPDB) & Branded Mobile App",
    ],
    documentTemplates: [
      "Formulir Pendaftaran Siswa / Peserta",
      "Kartu Tagihan & Kwitansi SPP",
      "Jadwal Kelas & Silabus Program",
      "Sertifikat Kelulusan Pelatihan",
    ],
    defaultCategories: [
      { id: "edu-1", name: "Kelas Reguler & Bimbel", description: "Program bimbingan belajar & kursus rutin", groupCode: "KLS", defaultUnit: "bulan", badgeColorHex: "#6366f1" },
      { id: "edu-2", name: "Iuran SPP & Daftar Ulang", description: "Tagihan bulanan, uang pangkal & semesteran", groupCode: "SPP", defaultUnit: "bulan", badgeColorHex: "#10b981" },
      { id: "edu-3", name: "Bootcamp & Sertifikasi", description: "Pelatihan intensif, workshop & ujian kompetensi", groupCode: "WKS", defaultUnit: "program", badgeColorHex: "#0ea5e9" },
      { id: "edu-4", name: "Modul, Buku & Seragam", description: "Buku panduan, seragam & perlengkapan belajar", groupCode: "MDL", defaultUnit: "paket", badgeColorHex: "#f59e0b" },
    ],
    defaultUnits: [
      { id: "eu-1", code: "bulan", name: "Bulan (SPP)" },
      { id: "eu-2", code: "sesi", name: "Sesi / Pertemuan" },
      { id: "eu-3", code: "program", name: "Program / Batch" },
      { id: "eu-4", code: "semester", name: "Semester" },
      { id: "eu-5", code: "paket", name: "Paket Belajar" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Lembaga Pendidikan/Kursus/Bimbel/Pelatihan. Fokus pada info pendaftaran, biaya SPP/program, jadwal kelas, kuota angkatan, dan pengingat tagihan wali murid.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-travel-logistics",
    code: "TPL-TRV-08",
    modelId: "travel_logistics",
    name: "Biro Travel, Wisata, Umrah & Ekspedisi Cargo",
    shortLabel: "Travel & Logistik",
    tagline: "Paket perjalanan/umrah, cicilan jamaah, manifest keberangkatan, tarif cargo & lacak resi QR.",
    targetBusinesses: "Travel Umrah & Haji, Tour Organizer, Shuttle/Charter, Ekspedisi Cargo",
    proTools: [
      "Master Paket Umrah/Tour & Rute Tarif Cargo (UMR/TUR/TKT/CRG/CHR)",
      "Satuan Perjalanan & Cargo (pax, trip, kg, koli, paket)",
      "Resi, Tagihan & Lacak Pengiriman QR",
    ],
    enterpriseTools: [
      "Tracking Cicilan Jamaah, Kelengkapan Dokumen Paspor/Visa & Manifest",
      "Jurnal Kas Paket Tour/Cargo & Pembayaran Vendor Hotel/Maskapai",
      "9 Agen AI CS Paket Wisata & Cek Ongkir Cargo",
    ],
    sovereignFullTools: [
      "FULL Multi-Cabang Agen Travel & Perwakilan Daerah + PSAK",
      "HRD & Komisi Agen/Tour Leader + Forecasting Musim Ramai",
      "Suite SEO Paket Umrah/Wisata & White-Label Branded App",
    ],
    documentTemplates: [
      "Itinerary & Penawaran Paket Wisata/Umrah",
      "Kwitansi DP & Cicilan Jamaah",
      "Resi Pengiriman Cargo & Label QR",
      "Manifest Keberangkatan Rombongan",
    ],
    defaultCategories: [
      { id: "trv-1", name: "Paket Umrah & Haji", description: "Keberangkatan reguler, plus & VIP", groupCode: "UMR", defaultUnit: "pax", badgeColorHex: "#10b981" },
      { id: "trv-2", name: "Paket Tour & Wisata", description: "Wisata domestik, study tour & gathering", groupCode: "TUR", defaultUnit: "pax", badgeColorHex: "#0ea5e9" },
      { id: "trv-3", name: "Tiket, Visa & Hotel", description: "Reservasi tiket pesawat, kereta, hotel & visa", groupCode: "TKT", defaultUnit: "pax", badgeColorHex: "#6366f1" },
      { id: "trv-4", name: "Cargo & Ekspedisi", description: "Pengiriman barang darat, laut & udara", groupCode: "CRG", defaultUnit: "kg", badgeColorHex: "#f59e0b" },
      { id: "trv-5", name: "Charter & Shuttle", description: "Sewa bus, elf, hiace & shuttle antar kota", groupCode: "CHR", defaultUnit: "trip", badgeColorHex: "#ec4899" },
    ],
    defaultUnits: [
      { id: "tu-1", code: "pax", name: "Pax / Orang / Jamaah" },
      { id: "tu-2", code: "trip", name: "Trip / Keberangkatan" },
      { id: "tu-3", code: "kg", name: "Kilogram (Cargo)" },
      { id: "tu-4", code: "koli", name: "Koli / Paket" },
      { id: "tu-5", code: "paket", name: "Paket Rombongan" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Biro Travel/Umrah/Wisata/Ekspedisi. Fokus pada jadwal keberangkatan, harga per pax, skema cicilan, syarat dokumen, atau estimasi tarif & lacak resi cargo.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-fnb-catering",
    code: "TPL-FNB-09",
    modelId: "fnb_catering",
    name: "Restoran, Kafe, Katering, Bakery & Cloud Kitchen",
    shortLabel: "F&B & Katering",
    tagline: "Kasir F&B cepat, pre-order katering/nasi box, kontrol bahan dapur FEFO & kurir delivery.",
    targetBusinesses: "Katering Acara, Restoran/Kafe, Coffee Shop, Bakery Custom, Cloud Kitchen",
    proTools: [
      "Master Menu, Paket Katering & Bahan Dapur (KTR/BOX/MNU/BKR/BHN)",
      "Satuan Kuliner (porsi, box, paket, pcs, kg)",
      "Kasir F&B, Pre-Order Event & Kontrol FEFO Bahan Segar",
    ],
    enterpriseTools: [
      "Jadwal Produksi Dapur Katering, DP Acara & Delivery",
      "Kalkulasi HPP Resep/Bahan Dapur & Jurnal Kas Harian",
      "9 Agen AI Order WA, Upsell Paket & Promo Jam Sepi",
    ],
    sovereignFullTools: [
      "FULL Multi-Outlet Resto/Central Kitchen + Transfer Bahan & MRP",
      "HRD Shift Dapur/Kasir + Akuntansi PSAK & PB1 Restoran",
      "Suite SEO Kuliner Lokal & White-Label Branded Order App",
    ],
    documentTemplates: [
      "Struk Kasir Thermal & Kitchen Order",
      "Penawaran Paket Katering & Prasmanan",
      "Invoice DP & Pelunasan Event",
      "Checklist Pengiriman Nasi Box",
    ],
    defaultCategories: [
      { id: "fnb-1", name: "Paket Katering & Prasmanan", description: "Katering pernikahan, rapat kantor & aqiqah", groupCode: "KTR", defaultUnit: "porsi", requiresExpiry: true, defaultShelfLifeDays: 1, badgeColorHex: "#f59e0b" },
      { id: "fnb-2", name: "Nasi Box & Snack Box", description: "Paket kotak siap antar untuk acara", groupCode: "BOX", defaultUnit: "box", requiresExpiry: true, defaultShelfLifeDays: 1, badgeColorHex: "#10b981" },
      { id: "fnb-3", name: "Menu Harian & Minuman", description: "Makanan utama, kopi, teh & minuman segar", groupCode: "MNU", defaultUnit: "porsi", requiresExpiry: true, defaultShelfLifeDays: 2, badgeColorHex: "#06b6d4" },
      { id: "fnb-4", name: "Bakery & Cake Custom", description: "Roti, kue ulang tahun & hampers", groupCode: "BKR", defaultUnit: "pcs", requiresExpiry: true, defaultShelfLifeDays: 7, badgeColorHex: "#ec4899" },
      { id: "fnb-5", name: "Bahan Baku Dapur", description: "Beras, daging, bumbu, susu & kemasan", groupCode: "BHN", defaultUnit: "kg", requiresExpiry: true, defaultShelfLifeDays: 14, badgeColorHex: "#8b5cf6" },
    ],
    defaultUnits: [
      { id: "fu-1", code: "porsi", name: "Porsi" },
      { id: "fu-2", code: "box", name: "Box / Kotak" },
      { id: "fu-3", code: "paket", name: "Paket Acara" },
      { id: "fu-4", code: "pcs", name: "Pcs / Cup" },
      { id: "fu-5", code: "kg", name: "Kilogram (Bahan)" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Restoran/Kafe/Katering/Bakery. Fokus pada daftar menu, paket nasi box/prasmanan, minimal order pre-order, jam antar, dan promo bundling kuliner.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-agribusiness-coop",
    code: "TPL-AGR-10",
    modelId: "agribusiness_coop",
    name: "Agribisnis, Pertanian, Peternakan, BUMDes & Koperasi",
    shortLabel: "Agribisnis & BUMDes",
    tagline: "Komoditas hasil panen, saprotan, unit usaha desa, sewa aset BUMDes & transaksi anggota.",
    targetBusinesses: "BUMDes, Koperasi Desa/Tani, Gapoktan, Peternakan/Perikanan, Pengolahan Pangan",
    proTools: [
      "Master Komoditas Panen, Olahan & Saprotan (PNN/OLH/SPT/AST)",
      "Satuan Komoditas (kg, kwintal, ton, karung, paket)",
      "Kasir Unit Usaha & Pencatatan Anggota/Petani",
    ],
    enterpriseTools: [
      "Unit Usaha Multi-Sektor (Hasil Panen, Sewa Aset Desa & Iuran)",
      "Jurnal Kas BUMDes/Koperasi & Pembagian Hasil",
      "9 Agen AI Pemasaran Komoditas & Akses Pembeli B2B",
    ],
    sovereignFullTools: [
      "FULL Konsolidasi Multi-Unit BUMDes/Koperasi + Laporan Keuangan PSAK",
      "HRD Pengurus & Tenaga Unit + Forecasting Musim Panen",
      "Suite SEO Produk Unggulan Desa & Portal Katalog Daerah",
    ],
    documentTemplates: [
      "Nota Pembelian Hasil Panen Petani",
      "Invoice Penjualan Komoditas / Saprotan",
      "Bukti Sewa Aset / Iuran Anggota",
      "Laporan Rekap Unit Usaha BUMDes",
    ],
    defaultCategories: [
      { id: "agr-1", name: "Hasil Panen & Komoditas", description: "Padi/beras, jagung, kopi, sayur, buah & perikanan", groupCode: "PNN", defaultUnit: "kg", badgeColorHex: "#10b981" },
      { id: "agr-2", name: "Produk Olahan Desa", description: "Keripik, madu, kopi bubuk & olahan UMKM lokal", groupCode: "OLH", defaultUnit: "pack", badgeColorHex: "#f59e0b" },
      { id: "agr-3", name: "Saprotan (Pupuk & Bibit)", description: "Pupuk, benih, pakan ternak & obat pertanian", groupCode: "SPT", defaultUnit: "karung", badgeColorHex: "#0ea5e9" },
      { id: "agr-4", name: "Unit Jasa & Sewa Aset", description: "Sewa traktor, gedung desa, wisata & air bersih", groupCode: "AST", defaultUnit: "paket", badgeColorHex: "#8b5cf6" },
    ],
    defaultUnits: [
      { id: "au-1", code: "kg", name: "Kilogram (kg)" },
      { id: "au-2", code: "kwintal", name: "Kwintal (100 kg)" },
      { id: "au-3", code: "ton", name: "Ton" },
      { id: "au-4", code: "karung", name: "Karung / Sak" },
      { id: "au-5", code: "pack", name: "Pack / Kemasan" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Agribisnis/BUMDes/Koperasi. Fokus pada stok hasil panen terbaru, harga per kg/kwintal/ton, paket saprotan, dan unit jasa/sewa aset desa.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-b2b-distributor",
    code: "TPL-B2B-11",
    modelId: "b2b_distributor",
    name: "Distributor, Grosir B2B & Supplier Partai Besar",
    shortLabel: "Distributor B2B",
    tagline: "Penjualan partai besar kartonan/palet, harga bertingkat reseller, piutang tempo & armada kirim.",
    targetBusinesses: "Distributor Sembako/FMCG, Grosir Bahan Bangunan, Agen HORECA, Pabrik B2B",
    proTools: [
      "Master Barang Partai Besar (FMC/MNM/IND/AGN/KEM)",
      "Satuan Grosir (karton, ball, palet, lusin, kg, pcs)",
      "ERP Gudang FIFO/FEFO, Scanner QR & Multi-Tarif Kurir/Armada",
    ],
    enterpriseTools: [
      "Manajemen Piutang Tempo NET 14/30 & Reminder Tagihan Agen",
      "Jurnal Penjualan Grosir, HPP & Retur Barang",
      "9 Agen AI Reorder Otomatis Toko/Reseller & Bundling",
    ],
    sovereignFullTools: [
      "FULL Multi-Gudang Regional + ABC/MRP ROP-EOQ + Transfer Stok",
      "Akuntansi PSAK/SPT PPN Masukan-Keluaran + HRD Sales Lapangan",
      "Suite SEO B2B Supplier & Branded Ordering APK Agen",
    ],
    documentTemplates: [
      "Surat Jalan & Packing List Gudang",
      "Faktur Penjualan B2B / Tempo NET 14-30",
      "Daftar Harga Bertingkat Agen/Reseller",
      "Purchase Order (PO) & Goods Receipt Note (GRN)",
    ],
    defaultCategories: [
      { id: "b2b-1", name: "Sembako & FMCG", description: "Barang kebutuhan pokok partai besar", groupCode: "FMC", defaultUnit: "karton", requiresExpiry: true, defaultShelfLifeDays: 180, badgeColorHex: "#10b981" },
      { id: "b2b-2", name: "Minuman & Bahan Kafe", description: "Partai besar kartonan untuk toko & HORECA", groupCode: "MNM", defaultUnit: "karton", requiresExpiry: true, defaultShelfLifeDays: 120, badgeColorHex: "#06b6d4" },
      { id: "b2b-3", name: "Bahan Bangunan & Industri", description: "Material teknik, alat & kebutuhan industri", groupCode: "IND", defaultUnit: "unit", badgeColorHex: "#f59e0b" },
      { id: "b2b-4", name: "Paket Agen & Reseller", description: "Bundling kuota pembukaan agen/toko baru", groupCode: "AGN", defaultUnit: "paket", badgeColorHex: "#6366f1" },
      { id: "b2b-5", name: "Kemasan & Pendukung", description: "Kardus, plastik, botol & perlengkapan packing", groupCode: "KEM", defaultUnit: "ball", badgeColorHex: "#8b5cf6" },
    ],
    defaultUnits: [
      { id: "bu-1", code: "karton", name: "Karton / Dus Besar" },
      { id: "bu-2", code: "ball", name: "Ball / Karung" },
      { id: "bu-3", code: "palet", name: "Palet" },
      { id: "bu-4", code: "lusin", name: "Lusin" },
      { id: "bu-5", code: "kg", name: "Kilogram" },
      { id: "bu-6", code: "pcs", name: "Pieces" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Distributor/Grosir B2B. Fokus pada harga bertingkat per karton/ball/palet, minimal order grosir, jadwal pengiriman armada, dan syarat pembayaran tempo.",
    updatedAt: "2026-11-26",
  },
  {
    id: "tpl-retail-trade",
    code: "TPL-RTL-12",
    modelId: "retail_trade",
    name: "Retail, Toko, Butik, Apotek & Online Shop (E-Commerce)",
    shortLabel: "Retail & Online Shop",
    tagline: "POS kasir cepat, COD marketplace, label QR otomatis, gudang FIFO/FEFO & multi-kurir.",
    targetBusinesses: "Toko Retail, Online Shop, Butik Fashion, Toko Herbal/Skincare, Minimarket",
    proTools: [
      "Master Barang Card Picture, Supplier, Pelanggan & Kurir Multi-Tarif",
      "Scanner QR Kamera FIFO/FEFO Anti-Basi",
      "POS Auto-Invoice, COD Marketplace & Cetak Label QR",
    ],
    enterpriseTools: [
      "Otak AI Self-Learning Saran Produk Terlaris + Auto-Bundling",
      "Pembukuan Double-Entry, Laba Rugi & Rekonsiliasi COD",
      "9 Agen AI Auto-Reply 24/7 & Follow-Up Keranjang",
    ],
    sovereignFullTools: [
      "FULL Multi-Cabang Toko + ERP ABC/MRP + Stock Opname",
      "Akuntansi PSAK/SPT Pajak + HRD Payroll Karyawan Toko",
      "Suite SEO E-Commerce Korporat & Custom Branded APK Toko",
    ],
    documentTemplates: [
      "Struk Thermal POS & Invoice A4",
      "Label Pengiriman QR & COD",
      "Kartu Stok FIFO/FEFO Gudang",
      "Laporan Laba Rugi & Shift Kasir",
    ],
    defaultCategories: [
      { id: "cat-1", name: "Grosir", description: "Paket sembako & grosir untuk reseller/toko", groupCode: "GRO", defaultUnit: "karton", requiresExpiry: true, defaultShelfLifeDays: 180, badgeColorHex: "#10b981" },
      { id: "cat-2", name: "Minuman", description: "Kopi specialty, matcha & bahan minuman", groupCode: "MNM", defaultUnit: "pack", requiresExpiry: true, defaultShelfLifeDays: 90, badgeColorHex: "#06b6d4" },
      { id: "cat-3", name: "Skincare & Herbal", description: "Produk perawatan, herbal & kosmetik FEFO", groupCode: "SKC", defaultUnit: "pcs", requiresExpiry: true, defaultShelfLifeDays: 365, badgeColorHex: "#ec4899" },
      { id: "cat-4", name: "Merchandise", description: "Tumbler, kemasan & perlengkapan branding", groupCode: "MRC", defaultUnit: "pcs", badgeColorHex: "#8b5cf6" },
      { id: "cat-5", name: "Perangkat POS", description: "Printer thermal, kertas struk & paket kasir", groupCode: "POS", defaultUnit: "unit", badgeColorHex: "#f59e0b" },
    ],
    defaultUnits: [
      { id: "u-1", code: "pcs", name: "Pieces / Buah" },
      { id: "u-2", code: "karton", name: "Karton / Dus Besar" },
      { id: "u-3", code: "kg", name: "Kilogram" },
      { id: "u-4", code: "pack", name: "Pack / Kemasan" },
      { id: "u-5", code: "unit", name: "Unit Perangkat" },
      { id: "u-6", code: "paket", name: "Paket Bundling" },
    ],
    aiPromptContext:
      "Bisnis klien adalah Retail/Online Shop. Fokus pada cek stok barang, varian, estimasi ongkir kurir/COD, promo bundling, dan proses pesanan cepat via WhatsApp.",
    updatedAt: "2026-11-26",
  },
];

export function suggestIndustryTemplateForTenant(
  companyName: string,
  industry?: string,
): PublisherIndustryTemplate {
  const haystack = `${companyName} ${industry ?? ""}`.toLowerCase();
  const findByModel = (m: PublisherBusinessModelId) =>
    PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.modelId === m) ?? PUBLISHER_INDUSTRY_TEMPLATES[11];

  if (
    /\b(cybermedia|media|pers|berita|news|koran|portal|jurnal|redaksi|radio|tv|publikasi|agency|agensi|advertising|periklanan|broadcast)\b/i.test(
      haystack,
    ) ||
    haystack.includes("info cybermedia")
  ) {
    return findByModel("media_agency");
  }
  if (
    /\b(grc|kerawangan|krawangan|listplank|lisplang|arch|arsitek|kubah|ornamen|precast|bengkel las|kanopi|mebel|furniture|konveksi|garment|percetakan|printing|fabrikasi)\b/i.test(
      haystack,
    )
  ) {
    return findByModel("custom_manufacturing");
  }
  if (/\b(kontraktor|konstruksi|sipil|renovasi|interior|properti|developer)\b/i.test(haystack)) {
    return findByModel("construction_property");
  }
  if (/\b(notaris|ppat|hukum|advokat|konsultan|akuntan|pajak|software house|it solution)\b/i.test(haystack)) {
    return findByModel("professional_services");
  }
  if (/\b(klinik|dokter|apotek|dental|salon|barber|spa|bengkel|servis|service|laundry)\b/i.test(haystack)) {
    return findByModel("clinic_service_booking");
  }
  if (/\b(rental|sewa|scaffolding|tenda|wedding|dekorasi|sound system|kos|kost|villa|homestay)\b/i.test(haystack)) {
    return findByModel("rental_hospitality");
  }
  if (/\b(kursus|bimbel|pesantren|sekolah|paud|lpk|pelatihan|akademi|training|bootcamp)\b/i.test(haystack)) {
    return findByModel("education_training");
  }
  if (/\b(travel|tour|wisata|umrah|umroh|haji|ekspedisi|cargo|kargo|logistik|shuttle)\b/i.test(haystack)) {
    return findByModel("travel_logistics");
  }
  if (/\b(katering|catering|resto|restoran|cafe|kafe|kopi|bakery|roti|kuliner|warung makan)\b/i.test(haystack)) {
    return findByModel("fnb_catering");
  }
  if (/\b(bumdes|koperasi|tani|pertanian|perkebunan|ternak|peternakan|perikanan|hasil bumi)\b/i.test(haystack)) {
    return findByModel("agribusiness_coop");
  }
  if (/\b(distributor|grosir|supplier|agen besar|pabrik)\b/i.test(haystack)) {
    return findByModel("b2b_distributor");
  }
  return findByModel("retail_trade");
}

export function buildTierToolsForTemplate(
  template: PublisherIndustryTemplate,
  editionId: PaidSubscriptionEdition,
): { includedTools: string[]; documentTemplates: string[] } {
  if (editionId === "sovereign") {
    return {
      includedTools: [
        ...template.proTools,
        ...template.enterpriseTools,
        ...template.sovereignFullTools,
      ],
      documentTemplates: [...template.documentTemplates],
    };
  }
  if (editionId === "enterprise") {
    return {
      includedTools: [...template.proTools, ...template.enterpriseTools],
      documentTemplates: [...template.documentTemplates],
    };
  }
  // Growth Pro: Core adaptive kit (1 active sector)
  return {
    includedTools: [...template.proTools],
    documentTemplates: template.documentTemplates.slice(0, 2),
  };
}

export function generateOfficialReportDocNumber(
  tenantId: string,
  code: string,
  isoDate = new Date().toISOString(),
): string {
  const ym = isoDate.slice(0, 7).replace("-", "");
  const cleanCode = (code || "IND").replace(/[^A-Z0-9]/gi, "").slice(0, 8).toUpperCase();
  const tail = tenantId.replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase() || "0001";
  const seq = String(Math.floor(1000 + (Date.now() % 9000)));
  return `BA-WACRM-${ym}-${cleanCode}-${tail}${seq.slice(-2)}`;
}

/**
 * Overlays a specific Sub-Bidang Usaha (e.g. TPL-KLN-05F Laundry Kiloan) onto its
 * parent 12-sector template so Master Data, Units, Workflow, Accounting, Nav & Voice AI
 * match the client's exact business type without leaking unrelated sibling categories.
 */
export function applySubSectorToTemplate(
  template: PublisherIndustryTemplate,
  subSectorCode?: string | null,
): { template: PublisherIndustryTemplate; subSector: IndustrySubSector | null } {
  const sub = getSubSectorByCode(subSectorCode);
  if (!sub || sub.parentModelId !== template.modelId) {
    return { template, subSector: null };
  }

  const bpVersion = template.blueprintVersion ?? template.systemBlueprint?.blueprintVersion ?? 1;
  const subCategories: TemplateCategoryPreset[] = sub.specificCategories.map((c, idx) => ({
    id: `sub-cat-${sub.code.toLowerCase()}-${idx + 1}`,
    name: c.name,
    description: c.description,
    groupCode: c.groupCode,
    defaultUnit: c.defaultUnit,
  }));
  const subUnits: TemplateUnitPreset[] = sub.specificUnits.map((u, idx) => ({
    id: `sub-u-${sub.code.toLowerCase()}-${idx + 1}`,
    code: u.code,
    name: u.name,
  }));

  const prevBp = template.systemBlueprint;
  const mergedBlueprint: DynamicSystemBlueprint = {
    ...(prevBp ?? { blueprintVersion: bpVersion }),
    blueprintVersion: bpVersion,
    shortLabel: sub.shortLabel,
    fullLabel: `${sub.name} (${template.code})`,
    tagline: sub.description,
    nav: {
      ...(prevBp?.nav ?? {}),
      labelOverrides: {
        ...(prevBp?.nav?.labelOverrides ?? {}),
        operations_vertical: {
          label: sub.navOperationsLabel,
          shortLabel: sub.navOperationsShort,
        },
        master: {
          label: sub.navMasterLabel,
          shortLabel: "Master Data",
        },
      },
    },
    masterData: {
      ...(prevBp?.masterData ?? {}),
      heading: sub.masterHeading,
    },
    accounting: prevBp?.accounting
      ? {
          ...prevBp.accounting,
          incomeCategories: sub.specificIncomeCategories,
          expenseCategories: sub.specificExpenseCategories,
          taxProfile: {
            ...prevBp.accounting.taxProfile,
            notes: sub.specificTaxNote,
          },
        }
      : {
          incomeCategories: sub.specificIncomeCategories,
          expenseCategories: sub.specificExpenseCategories,
          capitalCategories: ["Setoran Modal Pemilik", "Laba Ditahan", "Investasi Aset Usaha"],
          coaAccounts: [
            { code: "1101", name: "Kas & Bank Operasional", type: "asset" },
            { code: "1102", name: "Piutang Pelanggan", type: "asset" },
            { code: "2101", name: "Utang Supplier / DP Pelanggan", type: "liability" },
            { code: "3101", name: "Modal Usaha", type: "equity" },
            { code: "4101", name: sub.specificIncomeCategories[0] ?? "Pendapatan Utama", type: "revenue" },
            { code: "5101", name: sub.specificExpenseCategories[0] ?? "Beban Pokok / Operasional", type: "cogs" },
            { code: "6101", name: sub.specificExpenseCategories[1] ?? "Beban Gaji & Umum", type: "expense" },
          ],
          taxProfile: {
            defaultPpnRate: 0.11,
            defaultPphLabel: "PPh Final UMKM 0,5% / PPh 23 Jasa 2%",
            defaultPphRate: 0.005,
            notes: sub.specificTaxNote,
          },
        },
    operations: {
      kpiLabels: prevBp?.operations?.kpiLabels ?? ["Order Aktif", "Proses", "Selesai", "Lunas"],
      workflowStages: sub.specificWorkflowStages,
      defaultOrderLabel: sub.navOperationsShort,
    },
    voiceQuickPrompts: sub.specificVoicePrompts,
  };

  return {
    subSector: sub,
    template: {
      ...template,
      name: `${sub.name} — [${template.code}]`,
      shortLabel: sub.shortLabel,
      tagline: sub.description,
      documentTemplates: sub.specificDocuments,
      defaultCategories: subCategories,
      defaultUnits: subUnits,
      aiPromptContext: `${template.aiPromptContext} Fokus sub-bidang spesifik: ${sub.name} (${sub.code}) — ${sub.description}`,
      systemBlueprint: mergedBlueprint,
    },
  };
}

export function buildProvisionRecordForTenant(input: {
  tenant: Pick<TenantCustomerRecord, "id" | "companyName" | "picEmail">;
  template: PublisherIndustryTemplate;
  subSectorCode?: string;
  editionId: EditionId;
  paymentRef: string;
  licenseKey: string;
  provisionedBy: string;
}): { ok: true; record: TenantIndustryProvisionRecord } | { ok: false; error: string } {
  if (input.editionId === "starter") {
    return {
      ok: false,
      error:
        "Versi Starter UMKM (Gratis) tidak mendapatkan penyesuaian bidang usaha. Pelanggan wajib berlangganan Growth Pro, Enterprise AI, atau Sovereign Corporate (FULL) terlebih dahulu.",
    };
  }

  const { template: effectiveTemplate, subSector } = applySubSectorToTemplate(
    input.template,
    input.subSectorCode,
  );

  const { includedTools, documentTemplates } = buildTierToolsForTemplate(
    effectiveTemplate,
    input.editionId,
  );

  const blueprintVersion =
    effectiveTemplate.blueprintVersion ?? effectiveTemplate.systemBlueprint?.blueprintVersion ?? 1;
  const nowIso = new Date().toISOString();
  const reportDocumentNumber = generateOfficialReportDocNumber(
    input.tenant.id,
    subSector?.code ?? effectiveTemplate.code,
    nowIso,
  );

  const record: TenantIndustryProvisionRecord = {
    id: `prov-${input.tenant.id}-${effectiveTemplate.modelId}-${Date.now()}`,
    tenantId: input.tenant.id,
    tenantEmail: input.tenant.picEmail.trim().toLowerCase(),
    companyName: input.tenant.companyName,
    templateId: effectiveTemplate.id,
    templateCode: effectiveTemplate.code,
    templateName: effectiveTemplate.name,
    subSectorCode: subSector?.code,
    subSectorName: subSector?.name,
    reportDocumentNumber,
    blueprintVersion,
    modelId: effectiveTemplate.modelId,
    editionId: input.editionId,
    paymentStatus: "verified_paid",
    paymentRef: input.paymentRef.trim() || "VERIFIED-PAID",
    licenseKey: input.licenseKey.trim(),
    includedTools,
    documentTemplates,
    customCategories: effectiveTemplate.defaultCategories,
    customUnits: effectiveTemplate.defaultUnits,
    customCouriers: effectiveTemplate.defaultCouriers,
    aiPromptContext: effectiveTemplate.aiPromptContext,
    systemBlueprint: effectiveTemplate.systemBlueprint
      ? { ...effectiveTemplate.systemBlueprint, blueprintVersion }
      : undefined,
    provisionedBy: input.provisionedBy.trim() || "Publisher HQ",
    provisionedAt: nowIso,
    syncStatus: "saved_locally",
  };

  return { ok: true, record };
}

const TEMPLATES_STORAGE_KEY = "wacrm_pub_industry_templates_v1";
const PROVISIONS_STORAGE_KEY = "wacrm_pub_industry_provisions_v1";

export function loadPublisherIndustryTemplates(): PublisherIndustryTemplate[] {
  if (typeof window === "undefined") return PUBLISHER_INDUSTRY_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return PUBLISHER_INDUSTRY_TEMPLATES;
    const parsed = JSON.parse(raw) as PublisherIndustryTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return PUBLISHER_INDUSTRY_TEMPLATES;
    return parsed;
  } catch {
    return PUBLISHER_INDUSTRY_TEMPLATES;
  }
}

export function savePublisherIndustryTemplates(list: PublisherIndustryTemplate[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadPublisherProvisions(): TenantIndustryProvisionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROVISIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TenantIndustryProvisionRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePublisherProvisions(list: TenantIndustryProvisionRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROVISIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}
