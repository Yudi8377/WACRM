// ============================================================================
// WACRM Enterprise — Canonical 12-Sector + Sub-Sector Operations UI Profiles
// Ensures ZERO cross-sector jargon leakage (no GRC/Tukang for IT/Klinik/Media,
// no Pasien/Avanza/SPP for IT/GRC/Media, no Media/MOU for Non-Media sectors).
// ============================================================================

import type { BusinessModelId } from "@/lib/crm-types";
import {
  GRC_KERAWANGAN_BOM_PRESET,
  GRC_LISTPLANK_BOM_PRESET,
  type BomMaterialLine,
  type CustomJobCategory,
  type CustomJobPrintLabelsOverride,
  type CustomJobStage,
  type CustomJobVolumeUnit,
  type ServiceBookingType,
} from "@/lib/vertical-operations";

export type OperationsSubTab = "media" | "production" | "services" | "blueprints";

export interface SectorCostPreset {
  id: string;
  label: string;
  items: Omit<BomMaterialLine, "id">[];
}

export interface SectorUnitOption {
  value: CustomJobVolumeUnit;
  label: string;
}

export interface SectorCategoryOption {
  value: CustomJobCategory;
  label: string;
}

export interface SectorServiceTypeOption {
  value: ServiceBookingType;
  label: string;
}

export interface SectorProjectTabProfile {
  tabLabel: string;
  sectionTitle: string;
  sectionSubtitle: string;
  ctaButtonLabel: string;
  emptyTitle: string;
  emptySubtitle: string;
  modalTitle: string;
  codePrefix: string;
  projectNameLabel: string;
  projectNamePlaceholder: string;
  clientNameLabel: string;
  clientNamePlaceholder: string;
  categoryLabel: string;
  categories: SectorCategoryOption[];
  locationLabel: string;
  locationPlaceholder: string;
  qtyLabel: string;
  unitLabel: string;
  units: SectorUnitOption[];
  unitPriceLabel: string;
  costSectionTitle: string;
  costItemNamePlaceholder: string;
  costItemUnitDefault: string;
  costItemAddButtonLabel: string;
  costPresets: SectorCostPreset[];
  laborCostLabel: string;
  overheadCostLabel: string;
  totalRabLabel: string;
  totalHppLabel: string;
  estimatedProfitLabel: string;
  submitButtonLabel: string;
  stageSectionLabel: string;
  progressLabel: string;
  midMilestoneLabel: string;
  accountingIncomeCategory: string;
  accountingHppCategory: string;
  stageLabels: Record<CustomJobStage, string>;
  printLabels: CustomJobPrintLabelsOverride & {
    rabButtonLabel: string;
    spkButtonLabel: string;
    bastButtonLabel: string;
  };
}

export interface SectorServiceTabProfile {
  tabLabel: string;
  sectionTitle: string;
  sectionSubtitle: string;
  ctaButtonLabel: string;
  emptyTitle: string;
  emptySubtitle: string;
  modalTitle: string;
  allowedTypes: SectorServiceTypeOption[];
  customerLabel: string;
  customerPlaceholder: string;
  serviceTitleLabel: string;
  serviceTitlePlaceholder: string;
  assetRefLabel: string;
  assetRefPlaceholder: string;
  feeLabel: string;
  depositLabel: string;
  showDepositField: boolean;
}

export interface SectorMediaTabProfile {
  tabLabel: string;
  sectionTitle: string;
  sectionSubtitle: string;
  ctaButtonLabel: string;
  emptyTitle: string;
  emptySubtitle: string;
  modalTitle: string;
}

export interface SectorOperationsUiProfile {
  modelId: BusinessModelId;
  headerBadge: string;
  headerTitle: string;
  headerSubtitle: string;
  visibleTabs: OperationsSubTab[];
  defaultSubTab: OperationsSubTab;
  kpiLabels: {
    mediaTitle: string;
    mediaSub: string;
    productionTitle: string;
    productionSub: string;
    servicesTitle: string;
    servicesSub: string;
    collectedTitle: string;
    collectedSub: string;
  };
  mediaTab: SectorMediaTabProfile;
  projectTab: SectorProjectTabProfile;
  serviceTab: SectorServiceTabProfile;
}

const DEFAULT_MEDIA_TAB: SectorMediaTabProfile = {
  tabLabel: "Media, Iklan & MOU",
  sectionTitle: "Order Media, Publikasi Iklan, Advertorial & MOU Instansi",
  sectionSubtitle:
    "Kelola order pemasangan iklan, penayangan advertorial, MOU kerja sama instansi, bukti tayang, dan invoice resmi.",
  ctaButtonLabel: "+ Buat Order Media / MOU",
  emptyTitle: "Belum ada order media atau MOU tercatat.",
  emptySubtitle:
    "Buat order pemasangan iklan, advertorial, atau MOU kerja sama instansi untuk melacak jadwal tayang dan penagihan.",
  modalTitle: "Buat Order Media / Iklan / MOU Kerja Sama",
};

const PHYSICAL_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Survei & Ukur Lapangan",
  rab_quotation: "2. Penawaran RAB & Deal",
  production: "3. Produksi / Pengerjaan",
  curing_qc: "4. QC & Finishing",
  installation: "5. Pengiriman & Pemasangan",
  bast_warranty: "6. Serah Terima & BAST",
  completed: "7. Selesai & Lunas",
};

const IT_PRO_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Discovery & Analisis Kebutuhan",
  rab_quotation: "2. Proposal, Scope & Kontrak",
  production: "3. Pengembangan / Eksekusi Tim",
  curing_qc: "4. QA Testing, UAT & Review Klien",
  installation: "5. Deployment / Go-Live Sistem",
  bast_warranty: "6. BAST & Masa Garansi SLA",
  completed: "7. Selesai & Lunas",
};

const FNB_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Konsultasi Menu & Test Food",
  rab_quotation: "2. Penawaran Paket & DP Deal",
  production: "3. Belanja Bahan & Persiapan Dapur",
  curing_qc: "4. Masak, Plating & Quality Check",
  installation: "5. Pengantaran & Setup Acara",
  bast_warranty: "6. Serah Terima & Penarikan Alat",
  completed: "7. Selesai & Lunas",
};

const AGRO_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Survei Lahan & Estimasi Panen",
  rab_quotation: "2. Kontrak Harga & Kuota Pasokan",
  production: "3. Panen / Pengolahan Komoditas",
  curing_qc: "4. Sortir, Grading & Timbang Mutu",
  installation: "5. Pengemasan & Pengiriman Gudang",
  bast_warranty: "6. Berita Acara Terima Barang",
  completed: "7. Selesai & Lunas",
};

const B2B_SUPPLY_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Analisis RFQ & Spesifikasi PO",
  rab_quotation: "2. Penawaran Harga & Kontrak Suplai",
  production: "3. Pengadaan Stok & Alokasi Gudang",
  curing_qc: "4. QC Kemasan & Dokumen Surat Jalan",
  installation: "5. Pengiriman Armada / Ekspedisi",
  bast_warranty: "6. Tanda Terima Barang (TTB / BAST)",
  completed: "7. Selesai & Lunas",
};

const RETAIL_PO_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Konfirmasi Pesanan & Varian",
  rab_quotation: "2. Konfirmasi Harga & DP",
  production: "3. Pengadaan / Perakitan Paket",
  curing_qc: "4. Cek Kualitas & Pengemasan",
  installation: "5. Pengiriman / Siap Diambil",
  bast_warranty: "6. Diterima Pelanggan",
  completed: "7. Selesai & Lunas",
};

function buildCustomManufacturingProjectProfile(subSectorCode?: string): SectorProjectTabProfile {
  const code = (subSectorCode ?? "").toUpperCase();
  const isWelding = code.includes("GRC-02B") || code.includes("LAS");
  const isFurniture = code.includes("GRC-02C") || code.includes("MEBEL") || code.includes("INTERIOR");
  const isPrintGarment =
    code.includes("GRC-02D") ||
    code.includes("GRC-02E") ||
    code.includes("CETAK") ||
    code.includes("KONVEKSI");

  if (isWelding) {
    return {
      tabLabel: "Produksi Bengkel Las, RAB & SPK",
      sectionTitle: "Order Pabrikasi, Bengkel Las, Kanopi, RAB & SPK",
      sectionSubtitle:
        "Hitung volume m²/m¹, BOM besi hollow/atap, upah fabrikasi, termin DP/pasang, dan cetak SPK/BAST.",
      ctaButtonLabel: "+ Buat SPK & RAB Bengkel Las",
      emptyTitle: "Belum ada SPK / proyek fabrikasi tercatat.",
      emptySubtitle:
        "Buat RAB dan SPK pertama untuk pekerjaan kanopi, pagar, railing tangga, atau kusen aluminium.",
      modalTitle: "Buat SPK, RAB & BOM Pabrikasi / Bengkel Las",
      codePrefix: "SPK",
      projectNameLabel: "Nama Pekerjaan / Proyek *",
      projectNamePlaceholder: "Contoh: Pembuatan Kanopi Besi Hollow & Pagar Minimalis",
      clientNameLabel: "Nama Klien / Pemilik *",
      clientNamePlaceholder: "Nama pelanggan / kontraktor",
      categoryLabel: "Kategori Pekerjaan",
      categories: [
        { value: "bengkel_las_aluminium", label: "Bengkel Las, Kanopi, Pagar & Aluminium" },
        { value: "konstruksi_interior", label: "Konstruksi Baja Ringan & Renovasi" },
      ],
      locationLabel: "Lokasi Pemasangan",
      locationPlaceholder: "Alamat proyek / rumah klien",
      qtyLabel: "Volume / Qty",
      unitLabel: "Satuan",
      units: [
        { value: "m2", label: "m² (Meter Persegi)" },
        { value: "m1", label: "m¹ (Meter Lari)" },
        { value: "unit", label: "Unit" },
        { value: "set", label: "Set" },
        { value: "paket", label: "Paket" },
      ],
      unitPriceLabel: "Harga Jual / Satuan (Rp)",
      costSectionTitle: "BOM Bahan Baku Pabrikasi (Hollow, Atap, Kawat Las, Cat)",
      costItemNamePlaceholder: "Nama bahan (cth: Besi Hollow 4x8, Atap Alderon, Cat Epoxy)",
      costItemUnitDefault: "btg",
      costItemAddButtonLabel: "+ Tambah Bahan",
      costPresets: [
        {
          id: "las_kanopi",
          label: "+ Preset BOM Kanopi Hollow",
          items: [
            { materialName: "Besi Hollow Galvanis 4x8 (1.4mm)", qty: 12, unit: "btg", unitCostIdr: 185_000 },
            { materialName: "Atap Alderon Double Layer", qty: 24, unit: "m2", unitCostIdr: 195_000 },
            { materialName: "Kawat Las, Dempul & Cat Anti Karat", qty: 1, unit: "paket", unitCostIdr: 650_000 },
          ],
        },
      ],
      laborCostLabel: "Upah Tukang Las & Pemasangan (Rp)",
      overheadCostLabel: "Biaya Listrik, Angkut & Overhead (Rp)",
      totalRabLabel: "Nilai Kontrak / RAB",
      totalHppLabel: "Estimasi Total HPP",
      estimatedProfitLabel: "Estimasi Laba Kotor",
      submitButtonLabel: "Simpan SPK & RAB",
      stageSectionLabel: "Tahap Fabrikasi & Pemasangan",
      progressLabel: "Progres (%)",
      midMilestoneLabel: "Termin 2 · Progres Fabrikasi / Kirim (40%)",
      accountingIncomeCategory: "Pendapatan Proyek Bengkel Las & Pabrikasi",
      accountingHppCategory: "HPP Bahan Baku & Upah Bengkel Las",
      stageLabels: PHYSICAL_STAGE_LABELS,
      printLabels: {
        rabTitle: "PENAWARAN HARGA / RAB PABRIKASI & BENGKEL LAS",
        spkTitle: "SURAT PERINTAH KERJA (SPK) & BOM FABRIKASI",
        bastTitle: "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
        locationLabel: "Lokasi Pemasangan",
        bomSectionTitle: "Rincian BOM Bahan Baku & Estimasi HPP (Internal Workshop)",
        bomColLabel: "Bahan Baku",
        laborLabel: "Upah Tukang Las & Pemasangan",
        overheadLabel: "Biaya Angkut, Listrik & Overhead",
        rabButtonLabel: "Cetak RAB",
        spkButtonLabel: "Cetak SPK + BOM",
        bastButtonLabel: "Cetak BAST",
      },
    };
  }

  if (isFurniture) {
    return {
      tabLabel: "Produksi Mebel Custom, RAB & SPK",
      sectionTitle: "Order Mebel Custom, Kitchen Set, RAB & SPK Workshop",
      sectionSubtitle:
        "Hitung volume m¹/m²/set, BOM plywood/HPL/engsel, upah tukang kayu, termin DP, dan cetak SPK/BAST.",
      ctaButtonLabel: "+ Buat SPK & RAB Mebel",
      emptyTitle: "Belum ada order mebel custom tercatat.",
      emptySubtitle:
        "Buat RAB dan SPK pertama untuk kitchen set, lemari wardrobe, backdrop TV, atau furnitur custom.",
      modalTitle: "Buat SPK, RAB & BOM Mebel / Kitchen Set Custom",
      codePrefix: "SPK",
      projectNameLabel: "Nama Pekerjaan / Furnitur *",
      projectNamePlaceholder: "Contoh: Kitchen Set Kabinet Atas-Bawah Finishing HPL",
      clientNameLabel: "Nama Klien *",
      clientNamePlaceholder: "Nama pemilik rumah / klien",
      categoryLabel: "Kategori Pekerjaan",
      categories: [
        { value: "mebel_custom", label: "Mebel / Kitchen Set / Wardrobe Custom" },
        { value: "interior_fitout", label: "Backdrop & Fit-Out Interior" },
      ],
      locationLabel: "Lokasi Pemasangan",
      locationPlaceholder: "Alamat rumah / apartemen / kantor",
      qtyLabel: "Volume / Qty",
      unitLabel: "Satuan",
      units: [
        { value: "m1", label: "m¹ (Meter Lari)" },
        { value: "m2", label: "m² (Meter Persegi)" },
        { value: "set", label: "Set" },
        { value: "unit", label: "Unit" },
        { value: "paket", label: "Paket" },
      ],
      unitPriceLabel: "Harga Jual / Satuan (Rp)",
      costSectionTitle: "BOM Bahan Baku Mebel (Multiplek, HPL, Engsel, Rel)",
      costItemNamePlaceholder: "Nama bahan (cth: Multiplek 18mm, HPL Taco, Engsel Slow Motion)",
      costItemUnitDefault: "lembar",
      costItemAddButtonLabel: "+ Tambah Bahan",
      costPresets: [
        {
          id: "mebel_kitchen",
          label: "+ Preset BOM Kitchen Set HPL",
          items: [
            { materialName: "Multiplek / Plywood 18mm Grade A", qty: 10, unit: "lembar", unitCostIdr: 245_000 },
            { materialName: "HPL Taco Finishing + Edging PVC", qty: 12, unit: "lembar", unitCostIdr: 145_000 },
            { materialName: "Engsel Slow Motion, Rel Laci & Handle", qty: 1, unit: "paket", unitCostIdr: 950_000 },
          ],
        },
      ],
      laborCostLabel: "Upah Tukang Kayu & Instalasi (Rp)",
      overheadCostLabel: "Biaya Angkut, Lem & Overhead (Rp)",
      totalRabLabel: "Nilai Kontrak / RAB",
      totalHppLabel: "Estimasi Total HPP",
      estimatedProfitLabel: "Estimasi Laba Kotor",
      submitButtonLabel: "Simpan SPK & RAB",
      stageSectionLabel: "Tahap Produksi & Instalasi",
      progressLabel: "Progres (%)",
      midMilestoneLabel: "Termin 2 · Progres Workshop / Kirim (40%)",
      accountingIncomeCategory: "Pendapatan Proyek Mebel & Kitchen Set",
      accountingHppCategory: "HPP Bahan Baku & Upah Workshop Mebel",
      stageLabels: PHYSICAL_STAGE_LABELS,
      printLabels: {
        rabTitle: "PENAWARAN HARGA / RAB MEBEL & INTERIOR CUSTOM",
        spkTitle: "SURAT PERINTAH KERJA (SPK) & BOM WORKSHOP MEBEL",
        bastTitle: "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
        locationLabel: "Lokasi Instalasi",
        bomSectionTitle: "Rincian BOM Bahan Baku Mebel & Estimasi HPP",
        bomColLabel: "Bahan Baku",
        laborLabel: "Upah Tukang Kayu & Instalasi",
        overheadLabel: "Biaya Angkut, Lem & Overhead",
        rabButtonLabel: "Cetak RAB",
        spkButtonLabel: "Cetak SPK + BOM",
        bastButtonLabel: "Cetak BAST",
      },
    };
  }

  if (isPrintGarment) {
    return {
      tabLabel: "Order Produksi Cetak / Konveksi & SPK",
      sectionTitle: "Order Produksi Percetakan, Reklame & Konveksi CMT",
      sectionSubtitle:
        "Hitung qty pcs/m², biaya bahan kain/banner/tinta, ongkos jahit/cetak, termin DP, dan cetak SPK.",
      ctaButtonLabel: "+ Buat SPK Produksi",
      emptyTitle: "Belum ada order produksi cetak atau konveksi tercatat.",
      emptySubtitle:
        "Buat SPK untuk pesanan seragam, kaos sablon, neon box, spanduk, atau kemasan custom.",
      modalTitle: "Buat SPK & Kalkulasi HPP Percetakan / Konveksi",
      codePrefix: "SPK",
      projectNameLabel: "Nama Order Produksi *",
      projectNamePlaceholder: "Contoh: Produksi 200 Pcs Seragam Kerja Bordir / Neon Box Toko",
      clientNameLabel: "Nama Pemesan / Instansi *",
      clientNamePlaceholder: "Nama klien / perusahaan",
      categoryLabel: "Kategori Produksi",
      categories: [
        { value: "percetakan_konveksi", label: "Percetakan, Reklame, Neon Box & Konveksi CMT" },
      ],
      locationLabel: "Alamat Pengiriman / Pemasangan",
      locationPlaceholder: "Alamat pengiriman hasil produksi",
      qtyLabel: "Qty Pesanan",
      unitLabel: "Satuan",
      units: [
        { value: "pcs", label: "Pcs" },
        { value: "m2", label: "m² (Meter Persegi)" },
        { value: "set", label: "Set" },
        { value: "box", label: "Box" },
        { value: "paket", label: "Paket" },
      ],
      unitPriceLabel: "Harga Jual / Satuan (Rp)",
      costSectionTitle: "BOM Bahan Produksi (Kain, Tinta, Akrilik, Aksesoris)",
      costItemNamePlaceholder: "Nama bahan (cth: Kain Cotton Combed 24s, Tinta Sablon, Akrilik)",
      costItemUnitDefault: "kg",
      costItemAddButtonLabel: "+ Tambah Bahan",
      costPresets: [
        {
          id: "konveksi_seragam",
          label: "+ Preset BOM Konveksi Kaos/Seragam",
          items: [
            { materialName: "Bahan Kain Utama (Drill / Combed)", qty: 35, unit: "kg", unitCostIdr: 115_000 },
            { materialName: "Benang, Kancing, Rib & Label", qty: 1, unit: "paket", unitCostIdr: 450_000 },
            { materialName: "Sablon / Bordir Komputer", qty: 100, unit: "pcs", unitCostIdr: 12_000 },
          ],
        },
      ],
      laborCostLabel: "Upah Jahit / Operator Cetak & Finishing (Rp)",
      overheadCostLabel: "Biaya Packaging, Listrik & Pengiriman (Rp)",
      totalRabLabel: "Nilai Order / RAB",
      totalHppLabel: "Estimasi Total HPP",
      estimatedProfitLabel: "Estimasi Laba Kotor",
      submitButtonLabel: "Simpan SPK Produksi",
      stageSectionLabel: "Tahap Produksi & QC",
      progressLabel: "Progres (%)",
      midMilestoneLabel: "Termin 2 · Progres Produksi / QC (40%)",
      accountingIncomeCategory: "Pendapatan Order Percetakan / Konveksi",
      accountingHppCategory: "HPP Bahan & Upah Produksi Cetak/Konveksi",
      stageLabels: PHYSICAL_STAGE_LABELS,
      printLabels: {
        rabTitle: "PENAWARAN HARGA PRODUKSI CETAK / KONVEKSI",
        spkTitle: "SURAT PERINTAH KERJA (SPK) & BOM PRODUKSI",
        bastTitle: "BERITA ACARA SERAH TERIMA HASIL PRODUKSI (BAST)",
        locationLabel: "Alamat Pengiriman",
        bomSectionTitle: "Rincian Bahan Baku Produksi & Estimasi HPP",
        bomColLabel: "Bahan Baku",
        laborLabel: "Upah Jahit / Operator Produksi",
        overheadLabel: "Biaya Packaging & Pengiriman",
        rabButtonLabel: "Cetak Penawaran",
        spkButtonLabel: "Cetak SPK + BOM",
        bastButtonLabel: "Cetak BAST",
      },
    };
  }

  // Default custom_manufacturing = GRC / Ornamen / Workshop Produksi Custom
  return {
    tabLabel: "Produksi Custom, RAB & SPK",
    sectionTitle: "Produksi Custom (GRC, Kerawangan, Listplank, Kubah) — RAB, BOM & SPK",
    sectionSubtitle:
      "Hitung volume m²/m¹, BOM bahan baku (semen, serat fiber, besi), upah cetak/pasang, termin DP, dan cetak RAB/SPK/BAST.",
    ctaButtonLabel: "+ Buat SPK & RAB Produksi",
    emptyTitle: "Belum ada proyek / SPK produksi tercatat.",
    emptySubtitle:
      "Buat SPK pertama untuk menghitung RAB, BOM bahan baku, termin pembayaran, dan mencetak dokumen kerja.",
    modalTitle: "Buat SPK, RAB & BOM Produksi Custom (GRC, Kerawangan, Listplank)",
    codePrefix: "SPK",
    projectNameLabel: "Nama Proyek / Order *",
    projectNamePlaceholder: "Contoh: Pemasangan GRC Kerawangan Fasad Masjid / Listplank",
    clientNameLabel: "Nama Klien / Pemilik *",
    clientNamePlaceholder: "Nama klien / panitia / kontraktor",
    categoryLabel: "Kategori Produksi",
    categories: [
      { value: "grc_kerawangan", label: "GRC Kerawangan / Krawangan" },
      { value: "grc_listplank", label: "GRC Listplank / Lisplang & Profil" },
      { value: "grc_kubah_ornamen", label: "GRC Kubah, Menara & Ornamen" },
      { value: "konstruksi_interior", label: "Konstruksi & Fasad Bangunan" },
      { value: "bengkel_las_aluminium", label: "Rangka Besi, Las & Aluminium" },
    ],
    locationLabel: "Lokasi Pemasangan",
    locationPlaceholder: "Alamat proyek / lokasi pemasangan",
    qtyLabel: "Volume / Qty",
    unitLabel: "Satuan",
    units: [
      { value: "m2", label: "m² (Meter Persegi)" },
      { value: "m1", label: "m¹ (Meter Lari)" },
      { value: "unit", label: "Unit" },
      { value: "set", label: "Set" },
      { value: "paket", label: "Paket" },
    ],
    unitPriceLabel: "Harga Jual / Satuan (Rp)",
    costSectionTitle: "BOM Bahan Baku (Semen, Pasir, Serat Fiber, Besi, Cat)",
    costItemNamePlaceholder: "Nama bahan (cth: Semen Portland, Serat Fiber AR)",
    costItemUnitDefault: "sak",
    costItemAddButtonLabel: "+ Tambah Bahan",
    costPresets: [
      { id: "grc_kerawangan", label: "+ Preset BOM GRC Kerawangan", items: GRC_KERAWANGAN_BOM_PRESET },
      { id: "grc_listplank", label: "+ Preset BOM GRC Listplank", items: GRC_LISTPLANK_BOM_PRESET },
    ],
    laborCostLabel: "Upah Tukang Cetak & Pasang (Rp)",
    overheadCostLabel: "Biaya Angkut / Cetakan / Overhead (Rp)",
    totalRabLabel: "Nilai Kontrak / RAB",
    totalHppLabel: "Estimasi Total HPP",
    estimatedProfitLabel: "Estimasi Laba Kotor",
    submitButtonLabel: "Simpan SPK & RAB",
    stageSectionLabel: "Tahap Produksi & Pemasangan",
    progressLabel: "Progres (%)",
    midMilestoneLabel: "Termin 2 · Progres Cetak / Pengiriman (40%)",
    accountingIncomeCategory: "Pendapatan Termin Proyek Produksi Custom",
    accountingHppCategory: "HPP Bahan Baku & Upah Produksi Proyek",
    stageLabels: PHYSICAL_STAGE_LABELS,
    printLabels: {
      rabTitle: "PENAWARAN HARGA / RAB PROYEK PRODUKSI CUSTOM",
      spkTitle: "SURAT PERINTAH KERJA (SPK) & BOM PRODUKSI",
      bastTitle: "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
      locationLabel: "Lokasi Pemasangan",
      bomSectionTitle: "Rincian BOM Bahan Baku & Estimasi HPP (Internal Workshop)",
      bomColLabel: "Bahan Baku",
      laborLabel: "Upah Tukang Cetak & Pemasangan",
      overheadLabel: "Biaya Angkut / Cetakan / Overhead",
      rabButtonLabel: "Cetak RAB",
      spkButtonLabel: "Cetak SPK + BOM",
      bastButtonLabel: "Cetak BAST",
    },
  };
}

export function getSectorOperationsUiProfile(
  modelId: BusinessModelId,
  subSectorCode?: string,
): SectorOperationsUiProfile {
  switch (modelId) {
    // 1. PROFESSIONAL SERVICES (IT, Software House, Konsultan, Pajak, Hukum, Arsitek — e.g. akvisio)
    case "professional_services":
      return {
        modelId,
        headerBadge: "Operasional Jasa Profesional, IT & Konsultasi",
        headerTitle: "Proyek Klien, Proposal RAB, Kontrak Retainer & Milestone",
        headerSubtitle:
          "Kelola proyek pengembangan software/konsultasi, estimasi biaya resource & cloud, termin pembayaran, BAST, dan kontrak retainer SLA bulanan.",
        visibleTabs: ["services", "production", "blueprints"],
        defaultSubTab: "services",
        kpiLabels: {
          mediaTitle: "Order & Kontrak",
          mediaSub: "Kontrak aktif",
          productionTitle: "Proyek & Proposal RAB",
          productionSub: "Implementasi, milestone & BAST klien",
          servicesTitle: "Kontrak Retainer & SLA",
          servicesSub: "Retainer bulanan & jasa konsultasi",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Proyek, Proposal RAB & Milestone",
          sectionTitle: "Manajemen Proyek Klien, Proposal RAB, Resource & BAST",
          sectionSubtitle:
            "Susun penawaran/RAB proyek IT, konsultasi, atau desain; pantau biaya tim ahli, cloud/lisensi, milestone pembayaran, dan cetak BAST resmi.",
          ctaButtonLabel: "+ Buat Proyek & RAB",
          emptyTitle: "Belum ada proyek atau proposal RAB klien tercatat.",
          emptySubtitle:
            "Buat proyek pertama untuk menyusun RAB, memantau estimasi biaya tim/cloud, mengelola termin pembayaran, dan mencetak Proposal/SPK/BAST.",
          modalTitle: "Buat Proyek Klien, Proposal RAB & Estimasi Biaya",
          codePrefix: "PRJ",
          projectNameLabel: "Nama Proyek / Engagement *",
          projectNamePlaceholder: "Contoh: Pengembangan Sistem ERP Web & Aplikasi Mobile",
          clientNameLabel: "Nama Klien / Perusahaan *",
          clientNamePlaceholder: "Contoh: PT Nusantara Digital / Nama Klien",
          categoryLabel: "Kategori Proyek / Layanan",
          categories: [
            { value: "it_software_app", label: "Pengembangan Software / Web & Mobile App" },
            { value: "it_cloud_integration", label: "Implementasi Sistem, Cloud & Integrasi API" },
            { value: "pro_consulting_audit", label: "Konsultasi Bisnis, Audit, Pajak & Legalitas" },
            { value: "pro_design_architecture", label: "Desain UI/UX, Branding & Arsitektur Sistem" },
            { value: "pro_managed_sla", label: "Maintenance, Managed Services & SLA Korporat" },
          ],
          locationLabel: "Mode Kerja / Lokasi Klien",
          locationPlaceholder: "Contoh: Remote / On-Site Jakarta Selatan",
          qtyLabel: "Jumlah / Durasi",
          unitLabel: "Satuan",
          units: [
            { value: "paket", label: "Paket Proyek" },
            { value: "modul", label: "Modul / Fitur" },
            { value: "hari", label: "Man-Days (Hari Kerja)" },
            { value: "jam", label: "Man-Hours (Jam Kerja)" },
            { value: "unit", label: "Lisensi / Unit" },
          ],
          unitPriceLabel: "Nilai Tarif / Harga Satuan (Rp)",
          costSectionTitle:
            "Rincian Biaya Resource & Infrastruktur Proyek (Cloud, Lisensi, Subkon — Opsional)",
          costItemNamePlaceholder: "Contoh: Cloud VPS / Domain, Lisensi API, Perangkat Uji",
          costItemUnitDefault: "bulan",
          costItemAddButtonLabel: "+ Tambah Item Biaya",
          costPresets: [
            {
              id: "it_web_app",
              label: "+ Preset Biaya Proyek Web / App",
              items: [
                { materialName: "Cloud Server, Database & Domain (1 Tahun)", qty: 1, unit: "paket", unitCostIdr: 2_400_000 },
                { materialName: "Lisensi Third-Party API / Payment / Auth", qty: 1, unit: "paket", unitCostIdr: 1_200_000 },
                { materialName: "QA Testing, Security Audit & Dokumentasi", qty: 1, unit: "paket", unitCostIdr: 1_500_000 },
              ],
            },
            {
              id: "pro_consulting",
              label: "+ Preset Biaya Konsultasi / Audit",
              items: [
                { materialName: "Riset Data, Referensi Regulasi & Tools Analitik", qty: 1, unit: "paket", unitCostIdr: 1_000_000 },
                { materialName: "Dokumentasi Laporan & Presentasi Eksekutif", qty: 1, unit: "paket", unitCostIdr: 750_000 },
              ],
            },
          ],
          laborCostLabel: "Biaya Tim Ahli / Developer / Konsultan (Rp)",
          overheadCostLabel: "Biaya Cloud / Operasional / Akomodasi Proyek (Rp)",
          totalRabLabel: "Nilai Kontrak / Proposal",
          totalHppLabel: "Estimasi Total Biaya Proyek",
          estimatedProfitLabel: "Estimasi Margin Proyek",
          submitButtonLabel: "Simpan Proyek & RAB",
          stageSectionLabel: "Tahap Eksekusi & Milestone Proyek",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Progres Pengembangan / UAT (40%)",
          accountingIncomeCategory: "Pendapatan Proyek IT & Jasa Profesional",
          accountingHppCategory: "Biaya Resource, Cloud & Tim Proyek",
          stageLabels: IT_PRO_STAGE_LABELS,
          printLabels: {
            rabTitle: "PROPOSAL PENAWARAN HARGA & RAB PROYEK",
            spkTitle: "SURAT PERINTAH KERJA (SPK) & ANGGARAN PROYEK",
            bastTitle: "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
            locationLabel: "Mode Kerja / Lokasi Klien",
            bomSectionTitle: "Rincian Biaya Resource, Infrastruktur & Margin (Internal)",
            bomColLabel: "Komponen Biaya / Resource",
            laborLabel: "Biaya Tim Ahli / Developer / Konsultan",
            overheadLabel: "Biaya Cloud, Lisensi & Operasional Proyek",
            rabButtonLabel: "Cetak Proposal RAB",
            spkButtonLabel: "Cetak SPK & Biaya",
            bastButtonLabel: "Cetak BAST",
          },
        },
        serviceTab: {
          tabLabel: "Kontrak Retainer & Jasa Layanan",
          sectionTitle: "Kontrak Retainer Bulanan, SLA Maintenance & Jasa Konsultasi",
          sectionSubtitle:
            "Catat kontrak retainer bulanan, layanan support IT/konsultasi berkala, jadwal renewal, dan pelunasan klien.",
          ctaButtonLabel: "+ Tambah Kontrak / Retainer",
          emptyTitle: "Belum ada kontrak retainer atau jadwal jasa layanan tercatat.",
          emptySubtitle:
            "Tambahkan kontrak retainer bulanan, SLA maintenance, atau sesi konsultasi klien Anda di sini.",
          modalTitle: "Tambah Kontrak Retainer / Jasa Layanan Profesional",
          allowedTypes: [
            { value: "retainer_bulanan", label: "Kontrak Retainer Bulanan / SLA Maintenance" },
            { value: "booking_jadwal", label: "Jadwal Konsultasi, Audit / Discovery Session" },
            { value: "work_order_servis", label: "Tiket Support On-Demand / Troubleshooting" },
          ],
          customerLabel: "Nama Klien / Perusahaan *",
          customerPlaceholder: "Contoh: PT Maju Bersama / Nama PIC",
          serviceTitleLabel: "Nama Layanan / Paket Retainer *",
          serviceTitlePlaceholder: "Contoh: Maintenance Server & Support Aplikasi SLA 99.9%",
          assetRefLabel: "PIC / Referensi Sistem / No. Kontrak",
          assetRefPlaceholder: "Contoh: Kontrak #SLA-2026-01 / Portal ERP",
          feeLabel: "Nilai Jasa / Retainer (Rp)",
          depositLabel: "Uang Muka / Retainer Awal (Rp)",
          showDepositField: false,
        },
      };

    // 2. MEDIA & AGENCY (Portal Berita, Media Siber, EO, Agensi Digital)
    case "media_agency":
      return {
        modelId,
        headerBadge: "Operasional Media Siber, Iklan & Agensi",
        headerTitle: "Order Media, Publikasi Advertorial, MOU Instansi & Retainer PR",
        headerSubtitle:
          "Kelola order pemasangan iklan, advertorial, MOU kerja sama dinas/korporasi, link bukti tayang, kontrak retainer agensi, dan invoice resmi.",
        visibleTabs: ["media", "services", "blueprints"],
        defaultSubTab: "media",
        kpiLabels: {
          mediaTitle: "Order Media & MOU",
          mediaSub: "Publikasi iklan, advertorial & MOU instansi",
          productionTitle: "Proyek Kreatif",
          productionSub: "Produksi konten & event",
          servicesTitle: "Retainer PR & Agensi",
          servicesSub: "Kontrak pengelolaan media & kampanye",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: buildCustomManufacturingProjectProfile(),
        serviceTab: {
          tabLabel: "Retainer PR & Agensi",
          sectionTitle: "Kontrak Retainer PR, Pengelolaan Media Sosial & Liputan",
          sectionSubtitle:
            "Pantau kontrak retainer bulanan, jadwal liputan khusus, dan status penagihan klien agensi.",
          ctaButtonLabel: "+ Tambah Retainer / Liputan",
          emptyTitle: "Belum ada kontrak retainer atau jadwal liputan tercatat.",
          emptySubtitle:
            "Catat kontrak retainer media sosial, PR instansi, atau paket liputan event di sini.",
          modalTitle: "Tambah Kontrak Retainer Agensi / Liputan",
          allowedTypes: [
            { value: "retainer_bulanan", label: "Kontrak Retainer Media / Social Media Management" },
            { value: "booking_jadwal", label: "Jadwal Liputan Khusus / Event / Produksi Video" },
          ],
          customerLabel: "Nama Klien / Instansi *",
          customerPlaceholder: "Contoh: Dinas Kominfo / Brand Klien",
          serviceTitleLabel: "Nama Paket Retainer / Liputan *",
          serviceTitlePlaceholder: "Contoh: Retainer Publikasi & Manajemen Medsos Bulanan",
          assetRefLabel: "Kanal / PIC Redaksi",
          assetRefPlaceholder: "Contoh: Portal Utama + Instagram + YouTube",
          feeLabel: "Nilai Kontrak / Biaya (Rp)",
          depositLabel: "Uang Muka / DP (Rp)",
          showDepositField: false,
        },
      };

    // 3. CUSTOM MANUFACTURING (GRC, Bengkel Las, Mebel, Percetakan, Konveksi)
    case "custom_manufacturing": {
      const proj = buildCustomManufacturingProjectProfile(subSectorCode);
      return {
        modelId,
        headerBadge: "Operasional Workshop & Produksi Custom",
        headerTitle: proj.sectionTitle,
        headerSubtitle: proj.sectionSubtitle,
        visibleTabs: ["production", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek & SPK Aktif",
          productionSub: "RAB, BOM bahan baku & progres produksi",
          servicesTitle: "Layanan Workshop",
          servicesSub: "Jadwal servis",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: proj,
        serviceTab: {
          tabLabel: "Survei & Pemeliharaan",
          sectionTitle: "Jadwal Survei Lokasi & Layanan Purna Jual",
          sectionSubtitle: "Catat jadwal survei pengukuran lapangan dan perbaikan hasil produksi.",
          ctaButtonLabel: "+ Tambah Jadwal Survei",
          emptyTitle: "Belum ada jadwal survei atau perawatan tercatat.",
          emptySubtitle: "Tambahkan jadwal survei ukur lokasi atau layanan purna jual.",
          modalTitle: "Tambah Jadwal Survei / Layanan Purna Jual",
          allowedTypes: [{ value: "booking_jadwal", label: "Survei Pengukuran / Pemeliharaan" }],
          customerLabel: "Nama Klien *",
          customerPlaceholder: "Nama klien",
          serviceTitleLabel: "Agenda Pekerjaan *",
          serviceTitlePlaceholder: "Contoh: Survei Pengukuran Lokasi Proyek",
          assetRefLabel: "Lokasi / Tim Lapangan",
          assetRefPlaceholder: "Alamat & nama teknisi",
          feeLabel: "Biaya Layanan (Rp)",
          depositLabel: "DP (Rp)",
          showDepositField: false,
        },
      };
    }

    // 4. CONSTRUCTION & PROPERTY (Kontraktor Bangunan, Renovasi, Interior Design, Properti — e.g. formaelan)
    case "construction_property":
      return {
        modelId,
        headerBadge: "Operasional Konstruksi, Renovasi & Interior Design",
        headerTitle: "Manajemen Proyek Konstruksi & Interior, RAB, Termin & BAST",
        headerSubtitle:
          "Kelola proyek desain & build interior, renovasi bangunan, estimasi RAB & material, termin progres lapangan, hingga cetak SPK & BAST.",
        visibleTabs: ["production", "services", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek Konstruksi & Interior",
          productionSub: "RAB, progres lapangan & termin",
          servicesTitle: "Jasa Survei, Desain 3D & Retensi",
          servicesSub: "Konsultasi desain & pemeliharaan",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Proyek Konstruksi, Interior & RAB",
          sectionTitle: "Proyek Desain Interior, Renovasi & Konstruksi — RAB, Material & BAST",
          sectionSubtitle:
            "Hitung luas m²/paket proyek, rincian material interior/sipil, biaya tenaga kerja/subkontraktor, jadwal termin progres, dan cetak RAB/SPK/BAST.",
          ctaButtonLabel: "+ Buat Proyek & RAB",
          emptyTitle: "Belum ada proyek konstruksi atau interior tercatat.",
          emptySubtitle:
            "Buat proyek pertama untuk menyusun RAB desain/renovasi, menghitung estimasi biaya material & tenaga, serta mengelola termin pembayaran.",
          modalTitle: "Buat Proyek Konstruksi / Interior, RAB & Rincian Biaya",
          codePrefix: "SPK",
          projectNameLabel: "Nama Proyek Konstruksi / Interior *",
          projectNamePlaceholder: "Contoh: Desain & Build Interior Kantor 120 m² / Renovasi Rumah",
          clientNameLabel: "Nama Klien / Pemilik Proyek *",
          clientNamePlaceholder: "Nama pemilik properti / perusahaan",
          categoryLabel: "Kategori Proyek",
          categories: [
            { value: "interior_fitout", label: "Desain & Fit-Out Interior (Rumah / Kantor / Kafe)" },
            { value: "civil_renovation", label: "Pembangunan Baru & Renovasi Sipil / Struktur" },
            { value: "mep_installation", label: "Instalasi MEP (Listrik, Plumbing, AC & Tata Udara)" },
            { value: "mebel_custom", label: "Furnitur Built-In & Kitchen Set Proyek" },
            { value: "konstruksi_interior", label: "Pekerjaan Fasad, Eksterior & Lanskap" },
          ],
          locationLabel: "Lokasi Proyek / Properti",
          locationPlaceholder: "Alamat proyek / apartemen / gedung",
          qtyLabel: "Luas / Volume",
          unitLabel: "Satuan",
          units: [
            { value: "m2", label: "m² (Meter Persegi)" },
            { value: "m1", label: "m¹ (Meter Lari)" },
            { value: "paket", label: "Paket Proyek" },
            { value: "unit", label: "Unit Ruangan" },
            { value: "set", label: "Set" },
          ],
          unitPriceLabel: "Harga Kontrak / Satuan (Rp)",
          costSectionTitle: "Rincian Material Proyek (Finishing, Partisi, Elektrikal, Furnitur)",
          costItemNamePlaceholder: "Nama material (cth: Gypsum Board, Cat Interior, Granit 60x60)",
          costItemUnitDefault: "m2",
          costItemAddButtonLabel: "+ Tambah Material",
          costPresets: [
            {
              id: "interior_fitout_preset",
              label: "+ Preset Material Fit-Out Interior",
              items: [
                { materialName: "Partisi Gypsum, Plafon & Rangka Hollow", qty: 50, unit: "m2", unitCostIdr: 165_000 },
                { materialName: "Lantai Vinyl / Parquet & Finishing Dinding", qty: 50, unit: "m2", unitCostIdr: 220_000 },
                { materialName: "Lighting LED, Saklar & Instalasi Elektrikal", qty: 1, unit: "paket", unitCostIdr: 4_500_000 },
              ],
            },
            {
              id: "civil_renovation_preset",
              label: "+ Preset Material Renovasi Sipil",
              items: [
                { materialName: "Semen, Pasir, Bata Ringan & Mortar", qty: 1, unit: "paket", unitCostIdr: 6_500_000 },
                { materialName: "Keramik / Granit Lantai & Cat Tembok WeatherShield", qty: 40, unit: "m2", unitCostIdr: 195_000 },
              ],
            },
          ],
          laborCostLabel: "Biaya Tenaga Kerja / Mandor / Subkon (Rp)",
          overheadCostLabel: "Biaya Pengawasan, Transport & Overhead Proyek (Rp)",
          totalRabLabel: "Nilai Kontrak / RAB",
          totalHppLabel: "Estimasi Total Biaya Proyek",
          estimatedProfitLabel: "Estimasi Laba Kotor",
          submitButtonLabel: "Simpan Proyek & RAB",
          stageSectionLabel: "Tahap Pelaksanaan Proyek",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Progres Pekerjaan Lapangan (40%)",
          accountingIncomeCategory: "Pendapatan Termin Proyek Konstruksi & Interior",
          accountingHppCategory: "HPP Material & Subkon Proyek Konstruksi",
          stageLabels: PHYSICAL_STAGE_LABELS,
          printLabels: {
            rabTitle: "PENAWARAN HARGA / RAB KONSTRUKSI & INTERIOR",
            spkTitle: "SURAT PERINTAH KERJA (SPK) & ANGGARAN MATERIAL",
            bastTitle: "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
            locationLabel: "Lokasi Proyek",
            bomSectionTitle: "Rincian Material Proyek & Estimasi Biaya Pelaksanaan",
            bomColLabel: "Material / Pekerjaan",
            laborLabel: "Biaya Tenaga Kerja / Subkontraktor",
            overheadLabel: "Biaya Pengawasan, Angkut & Overhead",
            rabButtonLabel: "Cetak RAB",
            spkButtonLabel: "Cetak SPK",
            bastButtonLabel: "Cetak BAST",
          },
        },
        serviceTab: {
          tabLabel: "Jasa Survei, Desain 3D & Retensi",
          sectionTitle: "Jasa Survei Lokasi, Desain 3D/Gambar Kerja & Masa Retensi",
          sectionSubtitle:
            "Catat pesanan jasa desain terpisah, jadwal survei properti, atau kunjungan pemeliharaan masa retensi.",
          ctaButtonLabel: "+ Tambah Jasa Desain / Survei",
          emptyTitle: "Belum ada order jasa survei, desain 3D, atau pemeliharaan tercatat.",
          emptySubtitle: "Tambahkan layanan konsultasi desain 3D, survei site, atau jadwal retensi proyek.",
          modalTitle: "Tambah Jasa Desain 3D / Survei / Retensi",
          allowedTypes: [
            { value: "retainer_bulanan", label: "Paket Jasa Desain 3D / Pengawasan Berkala" },
            { value: "booking_jadwal", label: "Survei Lokasi / Pemeliharaan Masa Retensi" },
          ],
          customerLabel: "Nama Klien / Pemilik *",
          customerPlaceholder: "Nama klien",
          serviceTitleLabel: "Nama Layanan *",
          serviceTitlePlaceholder: "Contoh: Jasa Desain Interior 3D + Gambar Kerja Ruang Tamu",
          assetRefLabel: "Lokasi Properti / Arsitek PIC",
          assetRefPlaceholder: "Contoh: Cluster Emerald Blok C2 — Arsitek Tim A",
          feeLabel: "Biaya Jasa (Rp)",
          depositLabel: "DP (Rp)",
          showDepositField: false,
        },
      };

    // 5. CLINIC & SERVICE BOOKING (Klinik, Apotek, Salon, Barbershop, Bengkel, Laundry)
    case "clinic_service_booking":
      return {
        modelId,
        headerBadge: "Operasional Klinik, Booking Layanan & Work Order",
        headerTitle: "Antrean Booking Pasien/Pelanggan, Jadwal Tindakan & Work Order",
        headerSubtitle:
          "Kelola antrean jadwal kunjungan, tindakan medis/perawatan/servis, penanggung jawab (dokter/terapis/teknisi), dan status pembayaran.",
        visibleTabs: ["services", "blueprints"],
        defaultSubTab: "services",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek",
          productionSub: "Proyek aktif",
          servicesTitle: "Booking & Work Order Aktif",
          servicesSub: "Antrean pasien, perawatan & servis",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: buildCustomManufacturingProjectProfile(),
        serviceTab: {
          tabLabel: "Antrean Booking & Work Order",
          sectionTitle: "Antrean Booking Jadwal, Tindakan Perawatan & Work Order Servis",
          sectionSubtitle:
            "Pantau jadwal kunjungan pelanggan, nomor antrean/ruang/unit, hingga pelunasan biaya layanan.",
          ctaButtonLabel: "+ Tambah Booking / Work Order",
          emptyTitle: "Belum ada booking jadwal atau work order servis tercatat.",
          emptySubtitle:
            "Tambahkan jadwal konsultasi pasien, perawatan salon, atau work order servis kendaraan/elektronik.",
          modalTitle: "Buat Booking Layanan / Work Order",
          allowedTypes: [
            { value: "booking_jadwal", label: "Booking Jadwal Pasien / Konsultasi / Perawatan" },
            { value: "work_order_servis", label: "Work Order Servis / Perbaikan / Laundry" },
            { value: "retainer_bulanan", label: "Paket Member / Terapi Berkala" },
          ],
          customerLabel: "Nama Pasien / Pelanggan *",
          customerPlaceholder: "Nama lengkap pasien / pelanggan",
          serviceTitleLabel: "Jenis Tindakan / Perawatan / Servis *",
          serviceTitlePlaceholder: "Contoh: Scaling Gigi / Facial Glow / Servis Rutin 10.000 KM",
          assetRefLabel: "Dokter / Terapis / Ruang / No. Polisi",
          assetRefPlaceholder: "Contoh: dr. Siti (Ruang 2) / Plat B 1234 XYZ",
          feeLabel: "Biaya Layanan (Rp)",
          depositLabel: "DP Booking (Rp)",
          showDepositField: false,
        },
      };

    // 6. RENTAL & HOSPITALITY (Rental Mobil, Alat Berat, Hotel, Homestay, Kos, Villa, Tenda)
    case "rental_hospitality":
      return {
        modelId,
        headerBadge: "Operasional Rental Aset, Armada & Hospitality",
        headerTitle: "Reservasi Unit, Jadwal Sewa Aset, Check-In/Out & Uang Jaminan",
        headerSubtitle:
          "Kelola pemesanan kamar/armada/alat sewa, jadwal check-in hingga pengembalian, uang deposit jaminan, dan pencatatan pemasukan otomatis.",
        visibleTabs: ["services", "blueprints"],
        defaultSubTab: "services",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek",
          productionSub: "Proyek aktif",
          servicesTitle: "Reservasi & Sewa Aktif",
          servicesSub: "Unit kamar, armada & aset disewa",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: buildCustomManufacturingProjectProfile(),
        serviceTab: {
          tabLabel: "Reservasi Unit & Sewa Aset",
          sectionTitle: "Reservasi Kamar, Sewa Armada / Alat & Pengelolaan Deposit",
          sectionSubtitle:
            "Pantau periode sewa, identifikasi unit/kamar/plat nomor, deposit jaminan, dan status pengembalian.",
          ctaButtonLabel: "+ Buat Reservasi / Sewa",
          emptyTitle: "Belum ada reservasi unit atau transaksi sewa tercatat.",
          emptySubtitle:
            "Buat transaksi sewa armada, kamar hotel/kos, villa, atau penyewaan alat event di sini.",
          modalTitle: "Buat Reservasi Unit / Transaksi Sewa",
          allowedTypes: [
            { value: "rental_sewa", label: "Sewa Harian / Mingguan (Kamar / Armada / Alat)" },
            { value: "retainer_bulanan", label: "Sewa Bulanan / Kontrak Kos / Korporat" },
            { value: "booking_jadwal", label: "Reservasi Paket Event / Dekorasi" },
          ],
          customerLabel: "Nama Penyewa / Tamu *",
          customerPlaceholder: "Nama lengkap tamu / penyewa",
          serviceTitleLabel: "Paket / Jenis Sewa *",
          serviceTitlePlaceholder: "Contoh: Sewa Innova Reborn Lepas Kunci 3 Hari / Kamar Deluxe",
          assetRefLabel: "Kode Unit / Nomor Kamar / Plat Nomor",
          assetRefPlaceholder: "Contoh: Kamar 204 / Plat L 1829 AB / Tenda VIP Set A",
          feeLabel: "Biaya Sewa (Rp)",
          depositLabel: "Deposit / Uang Jaminan (Rp)",
          showDepositField: true,
        },
      };

    // 7. EDUCATION & TRAINING (Sekolah, Pesantren, Bimbel, Kursus, Pelatihan, LPK)
    case "education_training":
      return {
        modelId,
        headerBadge: "Operasional Pendidikan, Kursus & Lembaga Pelatihan",
        headerTitle: "Jadwal Kelas, Registrasi Peserta, Tagihan SPP & Pelatihan",
        headerSubtitle:
          "Kelola tagihan SPP bulanan, pendaftaran kursus/bimbel/workshop, program pelatihan in-house, dan sinkronisasi bukti bayar ke akuntansi.",
        visibleTabs: ["services", "blueprints"],
        defaultSubTab: "services",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek",
          productionSub: "Proyek aktif",
          servicesTitle: "Tagihan SPP & Peserta Aktif",
          servicesSub: "Siswa, kursus & jadwal pelatihan",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: buildCustomManufacturingProjectProfile(),
        serviceTab: {
          tabLabel: "SPP Siswa, Kelas & Pelatihan",
          sectionTitle: "Tagihan SPP Bulanan, Pendaftaran Kursus & Jadwal Pelatihan",
          sectionSubtitle:
            "Pantau kewajiban SPP siswa/santri, pendaftaran kelas baru, dan program sertifikasi/pelatihan.",
          ctaButtonLabel: "+ Tambah Tagihan SPP / Peserta",
          emptyTitle: "Belum ada tagihan SPP atau pendaftaran kelas tercatat.",
          emptySubtitle:
            "Tambahkan tagihan SPP bulanan, peserta kursus baru, atau jadwal pelatihan in-house.",
          modalTitle: "Tambah Tagihan SPP / Pendaftaran Kelas & Pelatihan",
          allowedTypes: [
            { value: "spp_cicilan", label: "Tagihan SPP / Uang Pangkal / Iuran Bulanan" },
            { value: "booking_jadwal", label: "Pendaftaran Kursus / Bimbel / Sertifikasi" },
            { value: "retainer_bulanan", label: "Program Pelatihan In-House Korporat" },
          ],
          customerLabel: "Nama Siswa / Peserta / Wali *",
          customerPlaceholder: "Nama lengkap siswa atau peserta",
          serviceTitleLabel: "Program / Jenis Tagihan *",
          serviceTitlePlaceholder: "Contoh: SPP Bulan Desember / Kursus Bahasa Inggris Batch 4",
          assetRefLabel: "Kelas / Angkatan / Instruktur",
          assetRefPlaceholder: "Contoh: Kelas XI IPA 2 / Batch 04 — Pengajar Budi",
          feeLabel: "Nominal Biaya / SPP (Rp)",
          depositLabel: "Biaya Pendaftaran Awal (Rp)",
          showDepositField: false,
        },
      };

    // 8. TRAVEL & LOGISTICS (Travel Umrah/Haji, Tour, Ekspedisi, Kargo, Logistik)
    case "travel_logistics":
      return {
        modelId,
        headerBadge: "Operasional Travel, Tour, Ekspedisi & Logistik",
        headerTitle: "Booking Jamaah/Wisatawan, Manifest Keberangkatan & Pengiriman Kargo",
        headerSubtitle:
          "Kelola pendaftaran paket tour/umrah, nomor resi & charter armada kargo, DP keberangkatan, hingga pencatatan pelunasan.",
        visibleTabs: ["services", "blueprints"],
        defaultSubTab: "services",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Proyek",
          productionSub: "Proyek aktif",
          servicesTitle: "Booking Travel & Pengiriman Aktif",
          servicesSub: "Manifest keberangkatan & order kargo",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: buildCustomManufacturingProjectProfile(),
        serviceTab: {
          tabLabel: "Booking Travel & Kargo",
          sectionTitle: "Booking Jamaah/Tour, Charter Armada & Pengiriman Ekspedisi",
          sectionSubtitle:
            "Pantau jadwal keberangkatan/pengiriman, nomor resi/manifest, DP booking, dan status pelunasan.",
          ctaButtonLabel: "+ Tambah Booking / Pengiriman",
          emptyTitle: "Belum ada booking perjalanan atau order pengiriman tercatat.",
          emptySubtitle:
            "Tambahkan pendaftaran jamaah/wisatawan, sewa charter bus, atau pengiriman kargo antar kota.",
          modalTitle: "Buat Booking Perjalanan / Order Pengiriman Kargo",
          allowedTypes: [
            { value: "spp_cicilan", label: "Paket Travel / Tour / Umrah & Cicilan Jamaah" },
            { value: "rental_sewa", label: "Charter Armada / Sewa Bus / Pengiriman Kargo" },
            { value: "retainer_bulanan", label: "Kontrak Logistik & Pengiriman Korporat" },
          ],
          customerLabel: "Nama Jamaah / Penumpang / Pengirim *",
          customerPlaceholder: "Nama pelanggan atau perusahaan pengirim",
          serviceTitleLabel: "Nama Paket / Rute Pengiriman *",
          serviceTitlePlaceholder: "Contoh: Paket Umrah 9 Hari / Kirim Kargo Surabaya–Makassar",
          assetRefLabel: "No. Manifest / No. Resi / Armada",
          assetRefPlaceholder: "Contoh: RESI-2026-881 / Bus Pariwisata #02",
          feeLabel: "Biaya Paket / Ongkos Kirim (Rp)",
          depositLabel: "DP Booking / Uang Muka (Rp)",
          showDepositField: true,
        },
      };

    // 9. F&B & CATERING (Resto, Kafe, Bakery, Katering Event)
    case "fnb_catering":
      return {
        modelId,
        headerBadge: "Operasional Kuliner, Katering & Event F&B",
        headerTitle: "Pesanan Katering Event, Nasi Box, Langganan Harian & Reservasi",
        headerSubtitle:
          "Kelola pesanan katering prasmanan/nasi box, hitung HPP bahan pangan & kemasan, kelola DP acara, serta langganan katering harian.",
        visibleTabs: ["production", "services", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Pesanan Katering & Paket Event",
          productionSub: "Prasmanan, nasi box, tumpeng & hampers",
          servicesTitle: "Langganan Katering & Reservasi",
          servicesSub: "Katering rutin kantor & reservasi tempat",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Pesanan Katering & Paket Event",
          sectionTitle: "Pesanan Katering Prasmanan, Nasi Box, Bakery & Paket Acara",
          sectionSubtitle:
            "Hitung jumlah porsi/box, rincian HPP bahan pangan & kemasan, biaya tim dapur/pramusaji, termin DP acara, dan cetak penawaran/BAST.",
          ctaButtonLabel: "+ Buat Pesanan Katering",
          emptyTitle: "Belum ada pesanan katering atau paket event tercatat.",
          emptySubtitle:
            "Buat pesanan katering prasmanan, nasi box seminar, coffee break, atau hampers bakery di sini.",
          modalTitle: "Buat Pesanan Katering / Paket Event & Estimasi HPP",
          codePrefix: "CTR",
          projectNameLabel: "Nama Pesanan / Acara *",
          projectNamePlaceholder: "Contoh: Katering Prasmanan 250 Porsi Rapat Kerja / 150 Nasi Box",
          clientNameLabel: "Nama Pemesan / Instansi *",
          clientNamePlaceholder: "Nama pemesan atau panitia acara",
          categoryLabel: "Kategori Pesanan F&B",
          categories: [
            { value: "katering_event", label: "Katering Prasmanan & Jamuan Event" },
            { value: "fnb_mealbox_hampers", label: "Nasi Box, Tumpeng, Coffee Break & Hampers" },
          ],
          locationLabel: "Lokasi Acara / Alamat Pengantaran",
          locationPlaceholder: "Gedung / kantor / alamat pengiriman",
          qtyLabel: "Jumlah Porsi / Box",
          unitLabel: "Satuan",
          units: [
            { value: "porsi", label: "Porsi" },
            { value: "box", label: "Box" },
            { value: "paket", label: "Paket Acara" },
            { value: "set", label: "Set Tumpeng / Buffet" },
          ],
          unitPriceLabel: "Harga Jual / Porsi atau Box (Rp)",
          costSectionTitle: "Rincian Bahan Pangan, Bumbu & Kemasan (Opsional)",
          costItemNamePlaceholder: "Contoh: Ayam Fillet, Beras Pandan Wangi, Kemasan Lunch Box",
          costItemUnitDefault: "kg",
          costItemAddButtonLabel: "+ Tambah Bahan",
          costPresets: [
            {
              id: "fnb_nasibox",
              label: "+ Preset Bahan 100 Nasi Box",
              items: [
                { materialName: "Beras, Lauk Utama, Sayur & Bumbu Masak", qty: 100, unit: "porsi", unitCostIdr: 14_000 },
                { materialName: "Kemasan Box, Sendok, Tisu & Air Mineral", qty: 100, unit: "set", unitCostIdr: 3_500 },
              ],
            },
          ],
          laborCostLabel: "Biaya Tim Dapur, Koki & Pramusaji (Rp)",
          overheadCostLabel: "Biaya Pengantaran, Gas & Peralatan Saji (Rp)",
          totalRabLabel: "Nilai Pesanan Katering",
          totalHppLabel: "Estimasi Total HPP Dapur",
          estimatedProfitLabel: "Estimasi Laba Kotor",
          submitButtonLabel: "Simpan Pesanan Katering",
          stageSectionLabel: "Tahap Persiapan & Pengantaran",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Konfirmasi Persiapan Acara (40%)",
          accountingIncomeCategory: "Pendapatan Pesanan Katering & Event F&B",
          accountingHppCategory: "HPP Bahan Pangan & Operasional Katering",
          stageLabels: FNB_STAGE_LABELS,
          printLabels: {
            rabTitle: "PENAWARAN HARGA KATERING & PAKET ACARA",
            spkTitle: "WORK ORDER DAPUR & RINCIAN BAHAN KATERING",
            bastTitle: "TANDA TERIMA PENGANTARAN KATERING (BAST)",
            locationLabel: "Lokasi Acara / Pengantaran",
            bomSectionTitle: "Rincian Bahan Pangan, Kemasan & Estimasi HPP Dapur",
            bomColLabel: "Bahan Pangan / Kemasan",
            laborLabel: "Biaya Tim Dapur & Pramusaji",
            overheadLabel: "Biaya Pengantaran, Gas & Perlengkapan",
            rabButtonLabel: "Cetak Penawaran",
            spkButtonLabel: "Cetak WO Dapur",
            bastButtonLabel: "Cetak Tanda Terima",
          },
        },
        serviceTab: {
          tabLabel: "Langganan & Reservasi Meja",
          sectionTitle: "Langganan Katering Harian/Kantor & Reservasi Ruangan",
          sectionSubtitle: "Catat pelanggan katering bulanan/mingguan dan reservasi meja atau ruang VIP.",
          ctaButtonLabel: "+ Tambah Langganan / Reservasi",
          emptyTitle: "Belum ada langganan katering atau reservasi tercatat.",
          emptySubtitle: "Tambahkan jadwal katering rutin makan siang kantor atau reservasi tempat.",
          modalTitle: "Tambah Langganan Katering / Reservasi",
          allowedTypes: [
            { value: "retainer_bulanan", label: "Langganan Katering Harian / Mingguan / Kantor" },
            { value: "booking_jadwal", label: "Reservasi Meja / Ruang VIP / Private Dining" },
          ],
          customerLabel: "Nama Pelanggan / Perusahaan *",
          customerPlaceholder: "Nama pemesan",
          serviceTitleLabel: "Paket Langganan / Reservasi *",
          serviceTitlePlaceholder: "Contoh: Katering Makan Siang 30 Pax (Senin–Jumat)",
          assetRefLabel: "Meja / Area / Jam Antar",
          assetRefPlaceholder: "Contoh: Ruang VIP 1 / Pengantaran 11:30 WIB",
          feeLabel: "Biaya Paket / Reservasi (Rp)",
          depositLabel: "DP Reservasi (Rp)",
          showDepositField: true,
        },
      };

    // 10. AGRIBUSINESS & COOP (Pertanian, Peternakan, Perikanan, BUMDes, Koperasi)
    case "agribusiness_coop":
      return {
        modelId,
        headerBadge: "Operasional Agribisnis, BUMDes & Koperasi",
        headerTitle: "Kontrak Pasokan Panen, Pengolahan Komoditas & Layanan Anggota",
        headerSubtitle:
          "Kelola kontrak suplai hasil panen/ternak, hitung biaya produksi & grading, sewa alsintan/gudang, serta iuran layanan koperasi/BUMDes.",
        visibleTabs: ["production", "services", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Kontrak Panen & Pengolahan",
          productionSub: "Suplai komoditas, grading & kemitraan",
          servicesTitle: "Sewa Alsintan & Layanan Koperasi",
          servicesSub: "Traktor, gudang & layanan anggota",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Kontrak Panen & Komoditas",
          sectionTitle: "Kontrak Pasokan Hasil Panen, Pengolahan & Kemitraan Tani",
          sectionSubtitle:
            "Catat tonase/kg pasokan komoditas, hitung biaya bibit/pakan/pengemasan, biaya panen, termin pembayaran, dan cetak tanda terima.",
          ctaButtonLabel: "+ Buat Kontrak Pasokan",
          emptyTitle: "Belum ada kontrak pasokan komoditas atau pengolahan tercatat.",
          emptySubtitle:
            "Buat kontrak pengiriman hasil panen, pengolahan pakan/gabah, atau proyek kemitraan BUMDes.",
          modalTitle: "Buat Kontrak Pasokan Komoditas / Pengolahan Agribisnis",
          codePrefix: "AGR",
          projectNameLabel: "Nama Kontrak / Komoditas *",
          projectNamePlaceholder: "Contoh: Pasokan Beras Medium 5 Ton / Pengadaan Jagung Pipil",
          clientNameLabel: "Nama Pembeli / Offtaker / Mitra *",
          clientNamePlaceholder: "Nama perusahaan offtaker / koperasi mitra",
          categoryLabel: "Kategori Kegiatan",
          categories: [
            { value: "agro_harvest_supply", label: "Kontrak Pasokan Komoditas & Hasil Panen" },
            { value: "agro_processing", label: "Pengolahan, Grading & Pengemasan Hasil Tani/Ternak" },
          ],
          locationLabel: "Lokasi Lahan / Gudang Tujuan",
          locationPlaceholder: "Desa / gudang penerimaan",
          qtyLabel: "Volume / Tonase",
          unitLabel: "Satuan",
          units: [
            { value: "kg", label: "Kg (Kilogram)" },
            { value: "ton", label: "Ton" },
            { value: "paket", label: "Paket Kemitraan" },
            { value: "unit", label: "Karung / Unit" },
          ],
          unitPriceLabel: "Harga Jual / Satuan (Rp)",
          costSectionTitle: "Rincian Biaya Bibit, Pupuk, Pakan & Kemasan (Opsional)",
          costItemNamePlaceholder: "Contoh: Pupuk Organik, Karung 50kg, Pakan Ternak",
          costItemUnitDefault: "kg",
          costItemAddButtonLabel: "+ Tambah Item Biaya",
          costPresets: [
            {
              id: "agro_panen",
              label: "+ Preset Biaya Panen & Pengemasan",
              items: [
                { materialName: "Pembelian / Bahan Baku Komoditas Petani", qty: 1_000, unit: "kg", unitCostIdr: 8_500 },
                { materialName: "Karung Kemasan, Jahit & Label Mutu", qty: 40, unit: "pcs", unitCostIdr: 3_500 },
              ],
            },
          ],
          laborCostLabel: "Biaya Tenaga Panen, Sortir & Grading (Rp)",
          overheadCostLabel: "Biaya Angkut, Timbang & Penyimpanan Gudang (Rp)",
          totalRabLabel: "Nilai Kontrak Pasokan",
          totalHppLabel: "Estimasi Total HPP",
          estimatedProfitLabel: "Estimasi Margin",
          submitButtonLabel: "Simpan Kontrak Pasokan",
          stageSectionLabel: "Tahap Panen & Pengiriman",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Progres Panen / Pengiriman (40%)",
          accountingIncomeCategory: "Pendapatan Kontrak Komoditas & Agribisnis",
          accountingHppCategory: "HPP Pengadaan Komoditas & Biaya Panen",
          stageLabels: AGRO_STAGE_LABELS,
          printLabels: {
            rabTitle: "KONTRAK PENAWARAN PASOKAN KOMODITAS",
            spkTitle: "SURAT PERINTAH PANEN / PENGOLAHAN & HPP",
            bastTitle: "BERITA ACARA SERAH TERIMA KOMODITAS (BAST)",
            locationLabel: "Lokasi Gudang / Tujuan",
            bomSectionTitle: "Rincian Biaya Pengadaan, Kemasan & Estimasi HPP",
            bomColLabel: "Komponen Biaya",
            laborLabel: "Biaya Tenaga Panen, Sortir & Grading",
            overheadLabel: "Biaya Angkut & Operasional Gudang",
            rabButtonLabel: "Cetak Kontrak",
            spkButtonLabel: "Cetak SPK Panen",
            bastButtonLabel: "Cetak BAST",
          },
        },
        serviceTab: {
          tabLabel: "Sewa Alsintan & Layanan Koperasi",
          sectionTitle: "Sewa Alsintan (Traktor/Combine), Gudang & Layanan Anggota",
          sectionSubtitle:
            "Pantau penyewaan alat mesin pertanian, gudang penyimpanan, serta iuran/layanan unit usaha BUMDes.",
          ctaButtonLabel: "+ Tambah Sewa / Layanan",
          emptyTitle: "Belum ada transaksi sewa alsintan atau layanan anggota tercatat.",
          emptySubtitle:
            "Catat jadwal sewa traktor, mesin penggilingan, gudang, atau iuran anggota koperasi.",
          modalTitle: "Tambah Sewa Alsintan / Layanan Koperasi",
          allowedTypes: [
            { value: "rental_sewa", label: "Sewa Alsintan (Traktor / Combine / Gudang)" },
            { value: "retainer_bulanan", label: "Iuran & Layanan Anggota Koperasi / BUMDes" },
          ],
          customerLabel: "Nama Anggota / Kelompok Tani *",
          customerPlaceholder: "Nama petani atau poktan",
          serviceTitleLabel: "Jenis Layanan / Unit Disewa *",
          serviceTitlePlaceholder: "Contoh: Sewa Traktor Roda 4 — Olah Lahan 2 Hektar",
          assetRefLabel: "Unit Alat / Blok Lahan",
          assetRefPlaceholder: "Contoh: Traktor #01 / Blok Sawah Utara",
          feeLabel: "Biaya Sewa / Layanan (Rp)",
          depositLabel: "DP / Jaminan (Rp)",
          showDepositField: false,
        },
      };

    // 11. B2B DISTRIBUTOR (Distributor, Grosir, Supplier B2B, Ekspor-Impor)
    case "b2b_distributor":
      return {
        modelId,
        headerBadge: "Operasional Distribusi B2B, Grosir & Pengadaan",
        headerTitle: "Kontrak Suplai B2B, Pengadaan Tender, PO Besar & Kemitraan Agen",
        headerSubtitle:
          "Kelola kontrak pengadaan grosir/tender, kalkulasi HPP prinsipal & logistik, termin TEMPO/TOP klien B2B, dan dokumen serah terima.",
        visibleTabs: ["production", "services", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Kontrak Suplai & PO B2B",
          productionSub: "Tender, grosir & pengiriman besar",
          servicesTitle: "Kemitraan Agen & Suplai Rutin",
          servicesSub: "Jadwal restock & kontrak berkala",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Kontrak Suplai & PO B2B",
          sectionTitle: "Kontrak Suplai B2B, Pengadaan Tender & Purchase Order Besar",
          sectionSubtitle:
            "Hitung jumlah karton/unit PO, HPP pembelian prinsipal, ongkos logistik, termin pembayaran TOP/tempo, dan cetak dokumen BAST/TTB.",
          ctaButtonLabel: "+ Buat Kontrak / PO B2B",
          emptyTitle: "Belum ada kontrak suplai atau PO tender tercatat.",
          emptySubtitle:
            "Buat kontrak pengadaan grosir, tender korporat/instansi, atau distribusi multi-outlet di sini.",
          modalTitle: "Buat Kontrak Suplai B2B / Pengadaan PO Besar",
          codePrefix: "B2B",
          projectNameLabel: "Nama Kontrak / Paket Pengadaan *",
          projectNamePlaceholder: "Contoh: Suplai 500 Karton FMCG — Jaringan Minimarket Wilayah Timur",
          clientNameLabel: "Nama Buyer / Perusahaan / Instansi *",
          clientNamePlaceholder: "Nama PT / CV / toko grosir",
          categoryLabel: "Kategori Pengadaan",
          categories: [
            { value: "b2b_supply_contract", label: "Kontrak Suplai Grosir / Distribusi Multi-Outlet" },
            { value: "b2b_tender", label: "Pengadaan Tender Instansi / Korporat (PO Besar)" },
          ],
          locationLabel: "Gudang Tujuan / Alamat Kirim",
          locationPlaceholder: "Gudang DC / kota tujuan pengiriman",
          qtyLabel: "Qty Order",
          unitLabel: "Satuan",
          units: [
            { value: "karton", label: "Karton / Dus" },
            { value: "unit", label: "Unit" },
            { value: "box", label: "Box" },
            { value: "ton", label: "Ton" },
            { value: "paket", label: "Paket Tender" },
          ],
          unitPriceLabel: "Harga Jual B2B / Satuan (Rp)",
          costSectionTitle: "Rincian HPP Prinsipal, Kemasan & Biaya Impor/Distribusi (Opsional)",
          costItemNamePlaceholder: "Contoh: Pembelian Prinsipal SKU Utama, Pallet & Wrapping",
          costItemUnitDefault: "karton",
          costItemAddButtonLabel: "+ Tambah Item HPP",
          costPresets: [
            {
              id: "b2b_supply",
              label: "+ Preset HPP Distribusi Grosir",
              items: [
                { materialName: "Harga Beli Prinsipal / Pabrik", qty: 100, unit: "karton", unitCostIdr: 180_000 },
                { materialName: "Pallet, Stretch Film & Labeling", qty: 1, unit: "paket", unitCostIdr: 450_000 },
              ],
            },
          ],
          laborCostLabel: "Biaya Bongkar Muat & Tim Gudang (Rp)",
          overheadCostLabel: "Biaya Ekspedisi, Asuransi & Logistik (Rp)",
          totalRabLabel: "Nilai Kontrak / PO",
          totalHppLabel: "Estimasi Total HPP",
          estimatedProfitLabel: "Estimasi Margin Distribusi",
          submitButtonLabel: "Simpan Kontrak B2B",
          stageSectionLabel: "Tahap Pemenuhan & Pengiriman PO",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Pengiriman & Surat Jalan (40%)",
          accountingIncomeCategory: "Pendapatan Kontrak Suplai & Distribusi B2B",
          accountingHppCategory: "HPP Pengadaan Prinsipal & Logistik B2B",
          stageLabels: B2B_SUPPLY_STAGE_LABELS,
          printLabels: {
            rabTitle: "PENAWARAN HARGA & KONTRAK SUPLAI B2B",
            spkTitle: "WORK ORDER GUDANG & KALKULASI HPP DISTRIBUSI",
            bastTitle: "BERITA ACARA SERAH TERIMA BARANG (BAST / TTB)",
            locationLabel: "Gudang Tujuan Pengiriman",
            bomSectionTitle: "Rincian HPP Pengadaan & Biaya Logistik (Internal)",
            bomColLabel: "Item Pengadaan / Biaya",
            laborLabel: "Biaya Bongkar Muat & Tim Gudang",
            overheadLabel: "Biaya Ekspedisi & Logistik",
            rabButtonLabel: "Cetak Penawaran",
            spkButtonLabel: "Cetak WO Gudang",
            bastButtonLabel: "Cetak BAST / TTB",
          },
        },
        serviceTab: {
          tabLabel: "Retainer Suplai & Agen",
          sectionTitle: "Jadwal Restock Rutin, Kontrak Suplai Berkala & Kemitraan Agen",
          sectionSubtitle:
            "Pantau pengiriman terjadwal untuk reseller, agen daerah, dan kontrak suplai bulanan.",
          ctaButtonLabel: "+ Tambah Jadwal Suplai",
          emptyTitle: "Belum ada kontrak suplai rutin atau jadwal agen tercatat.",
          emptySubtitle: "Catat jadwal suplai berkala ke agen, toko ritel mitra, atau korporat.",
          modalTitle: "Tambah Kontrak Suplai Rutin / Kemitraan Agen",
          allowedTypes: [
            { value: "retainer_bulanan", label: "Kontrak Suplai Rutin Bulanan / Mingguan" },
            { value: "booking_jadwal", label: "Jadwal Pengiriman Armada Distribusi" },
          ],
          customerLabel: "Nama Agen / Mitra Toko *",
          customerPlaceholder: "Nama toko atau distributor daerah",
          serviceTitleLabel: "Program Suplai / Kemitraan *",
          serviceTitlePlaceholder: "Contoh: Restock Mingguan Cabang Surabaya Barat",
          assetRefLabel: "Kode Agen / Rute Armada",
          assetRefPlaceholder: "Contoh: AGEN-SBY-08 / Rute Truk Box B",
          feeLabel: "Nilai Kontrak / Order (Rp)",
          depositLabel: "Deposit Jaminan Agen (Rp)",
          showDepositField: true,
        },
      };

    // 12. RETAIL TRADE (Toko Retail, Minimarket, Toko Kelontong, Fashion, Elektronik)
    case "retail_trade":
    default:
      return {
        modelId: "retail_trade",
        headerBadge: "Operasional Pesanan Khusus (PO) & Layanan Toko",
        headerTitle: "Pre-Order Pelanggan, Paket Hampers/Bundling & Layanan Garansi",
        headerSubtitle:
          "Kelola pesanan khusus (Pre-Order), pengadaan hampers/parcel korporat, DP pelanggan, serta layanan klaim garansi atau servis toko.",
        visibleTabs: ["production", "services", "blueprints"],
        defaultSubTab: "production",
        kpiLabels: {
          mediaTitle: "Order Media",
          mediaSub: "Publikasi",
          productionTitle: "Pre-Order & Paket Bundling",
          productionSub: "PO pelanggan, parcel & pengadaan khusus",
          servicesTitle: "Layanan Garansi & Servis Toko",
          servicesSub: "Klaim garansi, reparasi & membership",
          collectedTitle: "Total Pembayaran Tertagih",
          collectedSub: "Siap disinkronkan ke Akuntansi & Arus Kas",
        },
        mediaTab: DEFAULT_MEDIA_TAB,
        projectTab: {
          tabLabel: "Pre-Order & Paket Khusus",
          sectionTitle: "Pesanan Pre-Order (PO), Paket Parcel / Hampers & Pengadaan Grosir",
          sectionSubtitle:
            "Catat pesanan khusus pelanggan di luar kasir harian, hitung HPP barang & kemasan, pantau DP/pelunasan, dan cetak tanda terima.",
          ctaButtonLabel: "+ Buat Pesanan PO / Paket",
          emptyTitle: "Belum ada pesanan Pre-Order atau paket bundling tercatat.",
          emptySubtitle:
            "Buat PO barang khusus, paket hampers lebaran/korporat, atau pesanan seragam/grosir di sini.",
          modalTitle: "Buat Pesanan Pre-Order / Paket Hampers Toko",
          codePrefix: "POX",
          projectNameLabel: "Nama Pesanan / Paket *",
          projectNamePlaceholder: "Contoh: 50 Paket Hampers Lebaran Korporat / Pre-Order Laptop",
          clientNameLabel: "Nama Pelanggan / Perusahaan *",
          clientNamePlaceholder: "Nama pemesan",
          categoryLabel: "Kategori Pesanan",
          categories: [
            { value: "retail_preorder", label: "Pre-Order / Pesanan Khusus Pelanggan" },
            { value: "retail_hampers", label: "Paket Parcel, Hampers & Pengadaan Korporat" },
          ],
          locationLabel: "Alamat Pengiriman / Ambil di Toko",
          locationPlaceholder: "Contoh: Ambil di Toko / Kirim Kurir Instan",
          qtyLabel: "Qty Pesanan",
          unitLabel: "Satuan",
          units: [
            { value: "pcs", label: "Pcs" },
            { value: "box", label: "Box" },
            { value: "set", label: "Set" },
            { value: "paket", label: "Paket" },
          ],
          unitPriceLabel: "Harga Jual / Satuan (Rp)",
          costSectionTitle: "Rincian HPP Barang & Kemasan Paket (Opsional)",
          costItemNamePlaceholder: "Contoh: Item Produk Utama, Kotak Hampers & Pita",
          costItemUnitDefault: "pcs",
          costItemAddButtonLabel: "+ Tambah Item",
          costPresets: [
            {
              id: "retail_hampers_preset",
              label: "+ Preset Paket Hampers / Bundling",
              items: [
                { materialName: "Isi Produk Utama Paket Bundling", qty: 20, unit: "set", unitCostIdr: 125_000 },
                { materialName: "Hardbox Kemasan, Kartu Ucapan & Pita", qty: 20, unit: "pcs", unitCostIdr: 22_000 },
              ],
            },
          ],
          laborCostLabel: "Biaya Packing & Tenaga Tambahan (Rp)",
          overheadCostLabel: "Biaya Ongkos Kirim & Operasional (Rp)",
          totalRabLabel: "Total Nilai Pesanan",
          totalHppLabel: "Estimasi Total HPP",
          estimatedProfitLabel: "Estimasi Laba Kotor",
          submitButtonLabel: "Simpan Pesanan PO",
          stageSectionLabel: "Status Pemenuhan Pesanan",
          progressLabel: "Progres (%)",
          midMilestoneLabel: "Termin 2 · Barang Siap Kirim / Ambil (40%)",
          accountingIncomeCategory: "Pendapatan Pesanan Khusus / Pre-Order Toko",
          accountingHppCategory: "HPP Barang & Kemasan Pesanan Khusus",
          stageLabels: RETAIL_PO_STAGE_LABELS,
          printLabels: {
            rabTitle: "PENAWARAN HARGA PESANAN KHUSUS / PAKET TOKO",
            spkTitle: "RINCIAN PACKING & HPP PESANAN KHUSUS",
            bastTitle: "TANDA TERIMA BARANG PESANAN (BAST)",
            locationLabel: "Tujuan Pengiriman / Pengambilan",
            bomSectionTitle: "Rincian Item & HPP Paket (Internal Toko)",
            bomColLabel: "Item Barang / Kemasan",
            laborLabel: "Biaya Packing & Tenaga",
            overheadLabel: "Biaya Pengiriman & Operasional",
            rabButtonLabel: "Cetak Penawaran",
            spkButtonLabel: "Cetak Daftar Packing",
            bastButtonLabel: "Cetak Tanda Terima",
          },
        },
        serviceTab: {
          tabLabel: "Garansi, Servis & Member",
          sectionTitle: "Layanan Klaim Garansi, Reparasi Barang & Membership Toko",
          sectionSubtitle:
            "Pantau klaim garansi pelanggan, jasa servis/pemasangan produk, dan layanan anggota toko.",
          ctaButtonLabel: "+ Tambah Tiket Layanan",
          emptyTitle: "Belum ada tiket garansi atau layanan toko tercatat.",
          emptySubtitle:
            "Catat klaim garansi produk, jasa pasang/instalasi, atau layanan purna jual pelanggan.",
          modalTitle: "Tambah Tiket Garansi / Layanan Purna Jual",
          allowedTypes: [
            { value: "work_order_servis", label: "Klaim Garansi / Servis / Pemasangan Produk" },
            { value: "booking_jadwal", label: "Layanan Member / Permintaan Khusus Pelanggan" },
          ],
          customerLabel: "Nama Pelanggan *",
          customerPlaceholder: "Nama pelanggan",
          serviceTitleLabel: "Jenis Layanan / Klaim *",
          serviceTitlePlaceholder: "Contoh: Klaim Garansi Printer / Jasa Pemasangan Produk",
          assetRefLabel: "No. Struk / Nomor Seri Produk",
          assetRefPlaceholder: "Contoh: INV-2026-041 / SN-88412",
          feeLabel: "Biaya Layanan (Rp)",
          depositLabel: "DP (Rp)",
          showDepositField: false,
        },
      };
  }
}
