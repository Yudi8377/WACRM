import type {
  VillageActivityCategory,
  VillageActivityRecord,
  VillageActivityStatus,
  VillageBusinessCalcInput,
  VillageBusinessCalcResult,
  VillageCommodityRecord,
  VillageComputedAnalytics,
  VillageDusunSummary,
  VillageEarlyWarningItem,
  VillageEconomyStoreState,
  VillageFoodSecuritySummary,
  VillageForecastParams,
  VillageForecastScenarioMetric,
  VillageForecastYearRow,
  VillageOfficialProfile,
  VillagePackageId,
  VillagePackageSpec,
  VillageProducerRecord,
  VillageProspectRecommendation,
  VillageSectorId,
  VillageSectorSummary,
} from "./village-economy-types";

export const VILLAGE_ACTIVITY_CATEGORY_LABELS: Record<VillageActivityCategory, string> = {
  ketahanan_pangan: "Ketahanan Pangan (20% Dana Desa)",
  pelatihan_umkm: "Pelatihan & Pendampingan UMKM",
  legalitas_halal_nib: "Klinik Legalitas (NIB / Halal / PIRT / QRIS)",
  pasar_desa_pameran: "Pasar Desa, Bazar & Pameran Produk",
  permodalan_bumdes: "Penguatan & Agregasi Modal BUMDes",
  digitalisasi_sid: "Digitalisasi SID & Sensus UMKM",
};

export const VILLAGE_SECTOR_LABELS: Record<VillageSectorId, string> = {
  pertanian: "Pertanian & Hasil Bumi",
  peternakan_perikanan: "Peternakan & Perikanan",
  olahan_pangan: "Olahan Pangan & Kuliner",
  kerajinan_konveksi: "Kerajinan, Batik & Konveksi",
  perdagangan_warung: "Perdagangan & Warung Desa",
  jasa_wisata: "Jasa & Desa Wisata",
  bumdes_koperasi: "BUMDes / Koperasi Desa",
};

export const VILLAGE_ACTIVITY_LABELS: Record<VillageActivityStatus, string> = {
  aktif_kuat: "Aktif Kuat",
  aktif_stabil: "Aktif Stabil",
  perlu_pendampingan: "Perlu Pendampingan",
  pasif: "Pasif / Lesu",
};

export const VILLAGE_PACKAGES: Record<VillagePackageId, VillagePackageSpec> = {
  desa_rintisan: {
    id: "desa_rintisan",
    name: "Desa Rintisan (Smart Village Starter)",
    tagline: "Digitalisasi UMKM & Radar Ekonomi Desa hingga 50 Produsen",
    targetAudience: "Desa kecil–menengah (s.d. 50 UMKM/Produsen)",
    defaultMaxUmkm: 50,
    defaultSetupFeeIdr: 6_500_000,
    defaultAnnualFeeIdr: 13_500_000,
    monthlyCloudCogsPerVillageIdr: 185_000,
    defaultBumdesRevSharePct: 10,
    apbdesNomenclature:
      "Pengembangan Sistem Informasi Desa (SID), Pendataan UMKM & Digitalisasi Ekonomi Desa (SDGs Desa Tujuan 8)",
    includedHighlights: [
      "Aplikasi WACRM Starter Plus (Tag Kode Desa) hingga 50 UMKM & Produsen",
      "Portal Command Center Khusus Kepala Desa / Sekdes terisolasi per Desa",
      "7 Menu Analitik Desa & 8 Dokumen Cetak Resmi Kontekstual (Kop Pemerintah Desa)",
      "Forecasting Ekonomi Desa 1–5 Tahun (3 Skenario) untuk lampiran RPJMDes & RKPDes",
      "Pelatihan onboarding perangkat desa & kader digital desa",
    ],
  },
  desa_maju_bumdes: {
    id: "desa_maju_bumdes",
    name: "Desa Maju & BUMDes (Village Pro Ecosystem)",
    tagline: "Ekosistem Penuh 150–250 UMKM + 1 Lisensi BUMDes Enterprise Hub",
    targetAudience: "Desa aktif, sentra produksi / agrowisata (s.d. 200 UMKM + BUMDes)",
    defaultMaxUmkm: 200,
    defaultSetupFeeIdr: 12_000_000,
    defaultAnnualFeeIdr: 28_000_000,
    monthlyCloudCogsPerVillageIdr: 320_000,
    defaultBumdesRevSharePct: 15,
    apbdesNomenclature:
      "Pemberdayaan Ekonomi Masyarakat, Penguatan Kapasitas BUMDes & Pusat Data Sensus UMKM Desa",
    includedHighlights: [
      "Hingga 200 akun UMKM & Produsen desa + 1 Lisensi Penuh BUMDes Enterprise AI Hub",
      "Skema Bagi Hasil PADes/BUMDes 15% dari setiap UMKM binaan yang naik kelas ke Growth Pro",
      "Integrasi Penuh M11 Sensus Ekonomi BPS, Dinas Koperasi & Inklusi QRIS Bank Indonesia",
      "Pendampingan lapangan, sensus baseline awal & audit data semesteran",
      "Akses cetak buku tahunan Profil Ekonomi & Direktori UMKM Desa siap Musrenbangdes",
    ],
  },
  kecamatan_pemkab_csr: {
    id: "kecamatan_pemkab_csr",
    name: "Paket Kecamatan / Pemkab / CSR (Multi-Desa)",
    tagline: "Agregasi Lintas 10–100+ Desa dengan Diskon Volume & Dedicated DB",
    targetAudience: "Kecamatan, Dinas PMD, Dinas Koperasi & UKM, CSR Perbankan/BUMN",
    defaultMaxUmkm: 150,
    defaultSetupFeeIdr: 4_500_000,
    defaultAnnualFeeIdr: 18_000_000,
    monthlyCloudCogsPerVillageIdr: 220_000,
    defaultBumdesRevSharePct: 12,
    apbdesNomenclature:
      "Program Satu Data UMKM Lintas Desa, Penguatan Ekosistem Ekonomi Daerah & Inklusi Keuangan Digital",
    includedHighlights: [
      "Skala multi-desa (10 s.d. 100+ desa) dengan portal terisolasi di tiap desa + agregasi wilayah",
      "Dedicated Neon PostgreSQL & custom domain Pemda / Program CSR Mitra",
      "Ekspor dataset standar BPS, Bank Indonesia, Disperindag & Rekomendasi KUR kolektif",
      "Biaya efektif < Rp 10.000/UMKM/bulan — sangat efisien untuk APBD maupun anggaran CSR",
    ],
  },
};

export const DEFAULT_FORECAST_PARAMS: VillageForecastParams = {
  baseYear: 2026,
  annualDemandGrowthPct: 18,
  umkmOnboardingGrowthPct: 24,
  bumdesAggregationLiftPct: 15,
  qrisTargetYear5Pct: 84,
  padesShareOfBumdesPct: 25,
};

const VILLAGE_STORAGE_KEY = "wacrm_publisher_village_economy_v1";

export function buildInitialVillageEconomyState(): VillageEconomyStoreState {
  const villages: VillageOfficialProfile[] = [
    {
      id: "vil-kdr-001",
      villageCode: "DESA-KDR-001",
      accessPin: "202601",
      villageName: "Desa Sumberagung",
      kecamatan: "Kec. Plosoklaten",
      kabupaten: "Kab. Kediri",
      provinsi: "Jawa Timur",
      balaiDesaAddress: "Jl. Raya Sumberagung No. 12, Plosoklaten, Kab. Kediri 64175",
      phone: "(0354) 529104",
      email: "pemdes@sumberagung-kediri.desa.id",
      kepalaDesaName: "H. Sutrisno, S.Sos.",
      sekdesName: "Ahmad Fauzi, S.AP.",
      bumdesName: "BUMDes Agung Makmur",
      bumdesDirectorName: "Rina Kartikasari, S.E.",
      suratPrefix: "410/EKON-DS",
      dusunList: ["Dusun Krajan", "Dusun Sumberjo", "Dusun Wonorejo", "Dusun Tegalrejo"],
      packageId: "desa_maju_bumdes",
      maxUmkmQuota: 200,
      contractStartDate: "2026-01-15",
      contractEndDate: "2027-01-15",
      setupFeeIdr: 12_000_000,
      annualFeeIdr: 28_000_000,
      bumdesRevSharePct: 15,
      totalPopulation: 6420,
      workingAgePopulation: 3850,
    },
    {
      id: "vil-mjk-002",
      villageCode: "DESA-MJK-002",
      accessPin: "202602",
      villageName: "Desa Ketapanrame",
      kecamatan: "Kec. Trawas",
      kabupaten: "Kab. Mojokerto",
      provinsi: "Jawa Timur",
      balaiDesaAddress: "Jl. Wisata Trawas Km. 3, Ketapanrame, Kab. Mojokerto 61375",
      phone: "(0343) 880412",
      email: "pemdes@ketapanrame-mojokerto.desa.id",
      kepalaDesaName: "H. Zainul Arifin, S.E.",
      sekdesName: "Dwi Prasetyo, S.Kom.",
      bumdesName: "BUMDes Mutiara Welirang",
      bumdesDirectorName: "Bambang Hermawan",
      suratPrefix: "412/BUMDES-KT",
      dusunList: ["Dusun Ketapanrame", "Dusun Slepi", "Dusun Sukorame"],
      packageId: "desa_rintisan",
      maxUmkmQuota: 50,
      contractStartDate: "2026-03-01",
      contractEndDate: "2027-03-01",
      setupFeeIdr: 6_500_000,
      annualFeeIdr: 13_500_000,
      bumdesRevSharePct: 10,
      totalPopulation: 4180,
      workingAgePopulation: 2540,
    },
  ];

  const producers: VillageProducerRecord[] = [
    // DESA-KDR-001 (Desa Sumberagung, Kab. Kediri)
    {
      id: "prd-kdr-01",
      villageCode: "DESA-KDR-001",
      businessName: "BUMDes Agung Makmur — Sentra Agro",
      ownerName: "Rina Kartikasari",
      phone: "081234561101",
      email: "bumdes@sumberagung.desa.id",
      dusun: "Dusun Krajan",
      sector: "bumdes_koperasi",
      mainProduct: "Nanas Madu Grade A & Paket Oleh-Oleh Desa",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 86_500_000,
      monthlyOrders: 412,
      qrisSharePct: 74,
      outsideVillageSalesPct: 68,
      permanentWorkers: 12,
      seasonalWorkers: 8,
      femaleWorkers: 9,
      monthlyPayrollIdr: 26_400_000,
      monthlyCapacityUnits: 4500,
      hasNib: true,
      hasPirt: true,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: false,
      editionId: "enterprise",
      lastActiveAt: "2026-11-26T08:15:00Z",
    },
    {
      id: "prd-kdr-02",
      villageCode: "DESA-KDR-001",
      businessName: "UD Kelud Crispy — Keripik Nanas",
      ownerName: "Siti Aminah",
      phone: "085730112202",
      email: "keludcrispy@umkm.id",
      dusun: "Dusun Sumberjo",
      sector: "olahan_pangan",
      mainProduct: "Keripik Nanas Vacuum 100g & Dodol Nanas",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 48_200_000,
      monthlyOrders: 385,
      qrisSharePct: 66,
      outsideVillageSalesPct: 72,
      permanentWorkers: 7,
      seasonalWorkers: 6,
      femaleWorkers: 10,
      monthlyPayrollIdr: 15_800_000,
      monthlyCapacityUnits: 3200,
      hasNib: true,
      hasPirt: true,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "pro",
      lastActiveAt: "2026-11-26T07:50:00Z",
    },
    {
      id: "prd-kdr-03",
      villageCode: "DESA-KDR-001",
      businessName: "Kopi Lereng Kelud Roastery",
      ownerName: "Hendra Wijaya",
      phone: "081335221103",
      email: "kopikelud@umkm.id",
      dusun: "Dusun Wonorejo",
      sector: "pertanian",
      mainProduct: "Kopi Robusta Bubuk & Green Bean Kelud",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 41_800_000,
      monthlyOrders: 248,
      qrisSharePct: 71,
      outsideVillageSalesPct: 79,
      permanentWorkers: 5,
      seasonalWorkers: 9,
      femaleWorkers: 4,
      monthlyPayrollIdr: 12_900_000,
      monthlyCapacityUnits: 1400,
      hasNib: true,
      hasPirt: true,
      hasHalal: false,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "pro",
      lastActiveAt: "2026-11-25T19:40:00Z",
    },
    {
      id: "prd-kdr-04",
      villageCode: "DESA-KDR-001",
      businessName: "Gapoktan Tani Makmur Organik",
      ownerName: "Slamet Riyadi",
      phone: "085645001104",
      email: "tanimakmur@umkm.id",
      dusun: "Dusun Tegalrejo",
      sector: "pertanian",
      mainProduct: "Beras Mentik Wangi Organik 5 Kg",
      activityStatus: "aktif_stabil",
      monthlyGmvIdr: 54_000_000,
      monthlyOrders: 290,
      qrisSharePct: 48,
      outsideVillageSalesPct: 55,
      permanentWorkers: 8,
      seasonalWorkers: 16,
      femaleWorkers: 7,
      monthlyPayrollIdr: 19_200_000,
      monthlyCapacityUnits: 1800,
      hasNib: true,
      hasPirt: false,
      hasHalal: false,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-25T16:10:00Z",
    },
    {
      id: "prd-kdr-05",
      villageCode: "DESA-KDR-001",
      businessName: "Sambel Pecel Mbok Darmi",
      ownerName: "Darmiati",
      phone: "082141001105",
      email: "mbokdarmi@umkm.id",
      dusun: "Dusun Krajan",
      sector: "olahan_pangan",
      mainProduct: "Bumbu Sambel Pecel Khas Kediri 250g",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 33_400_000,
      monthlyOrders: 410,
      qrisSharePct: 58,
      outsideVillageSalesPct: 64,
      permanentWorkers: 4,
      seasonalWorkers: 4,
      femaleWorkers: 7,
      monthlyPayrollIdr: 8_600_000,
      monthlyCapacityUnits: 2100,
      hasNib: true,
      hasPirt: true,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: false,
      editionId: "pro",
      lastActiveAt: "2026-11-26T06:45:00Z",
    },
    {
      id: "prd-kdr-06",
      villageCode: "DESA-KDR-001",
      businessName: "Peternakan Ayam Petelur Barokah",
      ownerName: "M. Khoirul Anam",
      phone: "081232001106",
      email: "telurbarokah@umkm.id",
      dusun: "Dusun Sumberjo",
      sector: "peternakan_perikanan",
      mainProduct: "Telur Ayam Omega & Segar Tray",
      activityStatus: "aktif_stabil",
      monthlyGmvIdr: 62_500_000,
      monthlyOrders: 340,
      qrisSharePct: 44,
      outsideVillageSalesPct: 52,
      permanentWorkers: 6,
      seasonalWorkers: 3,
      femaleWorkers: 2,
      monthlyPayrollIdr: 13_500_000,
      monthlyCapacityUnits: 2600,
      hasNib: true,
      hasPirt: false,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-25T15:00:00Z",
    },
    {
      id: "prd-kdr-07",
      villageCode: "DESA-KDR-001",
      businessName: "Batik Tulis & Ecoprint Sekar Kelud",
      ownerName: "Endang Lestari",
      phone: "085735001107",
      email: "sekarkelud@umkm.id",
      dusun: "Dusun Krajan",
      sector: "kerajinan_konveksi",
      mainProduct: "Kain Batik Motif Nanas & Ecoprint Daun Jati",
      activityStatus: "aktif_stabil",
      monthlyGmvIdr: 22_800_000,
      monthlyOrders: 96,
      qrisSharePct: 62,
      outsideVillageSalesPct: 81,
      permanentWorkers: 5,
      seasonalWorkers: 5,
      femaleWorkers: 9,
      monthlyPayrollIdr: 9_800_000,
      monthlyCapacityUnits: 240,
      hasNib: true,
      hasPirt: false,
      hasHalal: false,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-24T13:20:00Z",
    },
    {
      id: "prd-kdr-08",
      villageCode: "DESA-KDR-001",
      businessName: "Toko Sembako & Agen Pangan Pak Karman",
      ownerName: "Karman",
      phone: "081556001108",
      email: "tokokarman@umkm.id",
      dusun: "Dusun Tegalrejo",
      sector: "perdagangan_warung",
      mainProduct: "Sembako Harian & Kebutuhan Rumah Tangga",
      activityStatus: "aktif_stabil",
      monthlyGmvIdr: 38_900_000,
      monthlyOrders: 620,
      qrisSharePct: 35,
      outsideVillageSalesPct: 12,
      permanentWorkers: 3,
      seasonalWorkers: 1,
      femaleWorkers: 2,
      monthlyPayrollIdr: 5_400_000,
      monthlyCapacityUnits: 1200,
      hasNib: false,
      hasPirt: false,
      hasHalal: false,
      hasQris: true,
      needsKurFinancing: false,
      editionId: "starter",
      lastActiveAt: "2026-11-26T09:05:00Z",
    },
    {
      id: "prd-kdr-09",
      villageCode: "DESA-KDR-001",
      businessName: "Budidaya Lele Bioflok Maju Jaya",
      ownerName: "Agus Santoso",
      phone: "085231001109",
      email: "lelebioflok@umkm.id",
      dusun: "Dusun Wonorejo",
      sector: "peternakan_perikanan",
      mainProduct: "Lele Segar Konsumsi & Lele Bumbu Beku",
      activityStatus: "perlu_pendampingan",
      monthlyGmvIdr: 14_600_000,
      monthlyOrders: 112,
      qrisSharePct: 22,
      outsideVillageSalesPct: 28,
      permanentWorkers: 2,
      seasonalWorkers: 3,
      femaleWorkers: 1,
      monthlyPayrollIdr: 4_200_000,
      monthlyCapacityUnits: 850,
      hasNib: false,
      hasPirt: false,
      hasHalal: false,
      hasQris: false,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-18T11:30:00Z",
    },
    {
      id: "prd-kdr-10",
      villageCode: "DESA-KDR-001",
      businessName: "Anyaman Bambu & Besek Tradisional",
      ownerName: "Mbah Suparmi",
      phone: "085852001110",
      email: "besekbambu@umkm.id",
      dusun: "Dusun Tegalrejo",
      sector: "kerajinan_konveksi",
      mainProduct: "Besek Bambu Kemasan Oleh-Oleh & Hampers",
      activityStatus: "perlu_pendampingan",
      monthlyGmvIdr: 8_400_000,
      monthlyOrders: 64,
      qrisSharePct: 14,
      outsideVillageSalesPct: 35,
      permanentWorkers: 2,
      seasonalWorkers: 5,
      femaleWorkers: 6,
      monthlyPayrollIdr: 3_900_000,
      monthlyCapacityUnits: 1600,
      hasNib: false,
      hasPirt: false,
      hasHalal: false,
      hasQris: false,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-14T10:00:00Z",
    },
    {
      id: "prd-kdr-11",
      villageCode: "DESA-KDR-001",
      businessName: "Katering & Jajanan Pasar Bu Yuni",
      ownerName: "Yuniati",
      phone: "082233001111",
      email: "kateringyuni@umkm.id",
      dusun: "Dusun Sumberjo",
      sector: "olahan_pangan",
      mainProduct: "Nasi Kotak Desa & Kue Basah Tradisional",
      activityStatus: "pasif",
      monthlyGmvIdr: 4_200_000,
      monthlyOrders: 28,
      qrisSharePct: 10,
      outsideVillageSalesPct: 15,
      permanentWorkers: 1,
      seasonalWorkers: 3,
      femaleWorkers: 4,
      monthlyPayrollIdr: 2_100_000,
      monthlyCapacityUnits: 450,
      hasNib: false,
      hasPirt: false,
      hasHalal: false,
      hasQris: false,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-10-20T09:15:00Z",
    },
    {
      id: "prd-kdr-12",
      villageCode: "DESA-KDR-001",
      businessName: "Agrowisata Petik Nanas & Homestay Kelud",
      ownerName: "Budi Hartono",
      phone: "081330001112",
      email: "agrowisatakelud@umkm.id",
      dusun: "Dusun Wonorejo",
      sector: "jasa_wisata",
      mainProduct: "Paket Eduwisata Petik Nanas & Homestay",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 29_500_000,
      monthlyOrders: 158,
      qrisSharePct: 82,
      outsideVillageSalesPct: 91,
      permanentWorkers: 5,
      seasonalWorkers: 6,
      femaleWorkers: 5,
      monthlyPayrollIdr: 11_400_000,
      monthlyCapacityUnits: 500,
      hasNib: true,
      hasPirt: false,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: false,
      editionId: "pro",
      lastActiveAt: "2026-11-26T08:00:00Z",
    },

    // DESA-MJK-002 (Desa Ketapanrame, Kab. Mojokerto)
    {
      id: "prd-mjk-01",
      villageCode: "DESA-MJK-002",
      businessName: "BUMDes Mutiara Welirang — Wisata Sawah",
      ownerName: "Bambang Hermawan",
      phone: "081234990001",
      email: "bumdes@ketapanrame.desa.id",
      dusun: "Dusun Ketapanrame",
      sector: "bumdes_koperasi",
      mainProduct: "Tiket Wisata Sawah Sumber Gempong & Kafe Desa",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 95_000_000,
      monthlyOrders: 1280,
      qrisSharePct: 81,
      outsideVillageSalesPct: 92,
      permanentWorkers: 16,
      seasonalWorkers: 12,
      femaleWorkers: 11,
      monthlyPayrollIdr: 38_500_000,
      monthlyCapacityUnits: 6000,
      hasNib: true,
      hasPirt: true,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: false,
      editionId: "enterprise",
      lastActiveAt: "2026-11-26T08:40:00Z",
    },
    {
      id: "prd-mjk-02",
      villageCode: "DESA-MJK-002",
      businessName: "Kopi Arabika Welirang Craft",
      ownerName: "M. Ridwan",
      phone: "085732990002",
      email: "kopiwelirang@umkm.id",
      dusun: "Dusun Slepi",
      sector: "pertanian",
      mainProduct: "Kopi Arabika & Excelsa Trawas 200g",
      activityStatus: "aktif_kuat",
      monthlyGmvIdr: 36_400_000,
      monthlyOrders: 275,
      qrisSharePct: 76,
      outsideVillageSalesPct: 84,
      permanentWorkers: 5,
      seasonalWorkers: 7,
      femaleWorkers: 4,
      monthlyPayrollIdr: 12_200_000,
      monthlyCapacityUnits: 1100,
      hasNib: true,
      hasPirt: true,
      hasHalal: true,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "pro",
      lastActiveAt: "2026-11-26T07:10:00Z",
    },
    {
      id: "prd-mjk-03",
      villageCode: "DESA-MJK-002",
      businessName: "Keripik Samiler & Durian Trawas Bu Ningsih",
      ownerName: "Ningsih",
      phone: "081357990003",
      email: "samilertrawas@umkm.id",
      dusun: "Dusun Sukorame",
      sector: "olahan_pangan",
      mainProduct: "Keripik Samiler Singkong & Pancake Durian",
      activityStatus: "aktif_stabil",
      monthlyGmvIdr: 24_800_000,
      monthlyOrders: 310,
      qrisSharePct: 54,
      outsideVillageSalesPct: 74,
      permanentWorkers: 4,
      seasonalWorkers: 5,
      femaleWorkers: 8,
      monthlyPayrollIdr: 8_900_000,
      monthlyCapacityUnits: 1900,
      hasNib: true,
      hasPirt: true,
      hasHalal: false,
      hasQris: true,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-25T17:30:00Z",
    },
    {
      id: "prd-mjk-04",
      villageCode: "DESA-MJK-002",
      businessName: "Sayur Hidroponik & Organik Slepi",
      ownerName: "Heri Susanto",
      phone: "085648990004",
      email: "sayurslepi@umkm.id",
      dusun: "Dusun Slepi",
      sector: "pertanian",
      mainProduct: "Selada Hidroponik, Wortel & Brokoli Segar",
      activityStatus: "perlu_pendampingan",
      monthlyGmvIdr: 15_200_000,
      monthlyOrders: 140,
      qrisSharePct: 32,
      outsideVillageSalesPct: 60,
      permanentWorkers: 3,
      seasonalWorkers: 4,
      femaleWorkers: 3,
      monthlyPayrollIdr: 6_400_000,
      monthlyCapacityUnits: 1500,
      hasNib: false,
      hasPirt: false,
      hasHalal: false,
      hasQris: false,
      needsKurFinancing: true,
      editionId: "starter",
      lastActiveAt: "2026-11-19T14:20:00Z",
    },
  ];

  const commodities: VillageCommodityRecord[] = [
    // DESA-KDR-001
    {
      id: "cmd-kdr-01",
      villageCode: "DESA-KDR-001",
      commodityName: "Nanas Madu & Olahan Keripik Nanas",
      sector: "olahan_pangan",
      unitLabel: "Pack / Kg",
      activeProducersCount: 14,
      monthlyUnitsSold: 6250,
      avgPriceIdr: 21_500,
      monthlyGmvIdr: 134_700_000,
      grossMarginPct: 42,
      qrisSharePct: 70,
      outsideVillageBuyerPct: 71,
      yoyGrowthPct: 31.4,
      seasonalPeak: "Mei – Agustus & Libur Lebaran",
      momentum: "Naik Tajam",
    },
    {
      id: "cmd-kdr-02",
      villageCode: "DESA-KDR-001",
      commodityName: "Telur Ayam Omega & Segar Peternak Desa",
      sector: "peternakan_perikanan",
      unitLabel: "Kg",
      activeProducersCount: 6,
      monthlyUnitsSold: 2320,
      avgPriceIdr: 27_000,
      monthlyGmvIdr: 62_500_000,
      grossMarginPct: 24,
      qrisSharePct: 44,
      outsideVillageBuyerPct: 52,
      yoyGrowthPct: 14.8,
      seasonalPeak: "Ramadhan & Akhir Tahun",
      momentum: "Stabil Kuat",
    },
    {
      id: "cmd-kdr-03",
      villageCode: "DESA-KDR-001",
      commodityName: "Beras Mentik Wangi Organik",
      sector: "pertanian",
      unitLabel: "Karung 5 Kg",
      activeProducersCount: 9,
      monthlyUnitsSold: 720,
      avgPriceIdr: 75_000,
      monthlyGmvIdr: 54_000_000,
      grossMarginPct: 28,
      qrisSharePct: 48,
      outsideVillageBuyerPct: 55,
      yoyGrowthPct: 19.2,
      seasonalPeak: "Panen Raya Mar–Apr & Sep–Okt",
      momentum: "Stabil Kuat",
    },
    {
      id: "cmd-kdr-04",
      villageCode: "DESA-KDR-001",
      commodityName: "Kopi Robusta & Specialty Lereng Kelud",
      sector: "pertanian",
      unitLabel: "Pouch 250g",
      activeProducersCount: 7,
      monthlyUnitsSold: 980,
      avgPriceIdr: 42_650,
      monthlyGmvIdr: 41_800_000,
      grossMarginPct: 48,
      qrisSharePct: 71,
      outsideVillageBuyerPct: 79,
      yoyGrowthPct: 36.5,
      seasonalPeak: "Sepanjang Tahun (Kafe & Online)",
      momentum: "Peluang Ekspor Desa",
    },
    {
      id: "cmd-kdr-05",
      villageCode: "DESA-KDR-001",
      commodityName: "Bumbu Sambel Pecel Khas Kediri",
      sector: "olahan_pangan",
      unitLabel: "Pack 250g",
      activeProducersCount: 8,
      monthlyUnitsSold: 1855,
      avgPriceIdr: 18_000,
      monthlyGmvIdr: 33_400_000,
      grossMarginPct: 44,
      qrisSharePct: 58,
      outsideVillageBuyerPct: 64,
      yoyGrowthPct: 24.1,
      seasonalPeak: "Mudik Lebaran & Natal/Tahun Baru",
      momentum: "Naik Tajam",
    },
    {
      id: "cmd-kdr-06",
      villageCode: "DESA-KDR-001",
      commodityName: "Paket Agrowisata Petik Nanas & Homestay",
      sector: "jasa_wisata",
      unitLabel: "Paket Pengunjung",
      activeProducersCount: 4,
      monthlyUnitsSold: 395,
      avgPriceIdr: 74_700,
      monthlyGmvIdr: 29_500_000,
      grossMarginPct: 56,
      qrisSharePct: 82,
      outsideVillageBuyerPct: 91,
      yoyGrowthPct: 29.8,
      seasonalPeak: "Akhir Pekan & Libur Sekolah",
      momentum: "Naik Tajam",
    },
    {
      id: "cmd-kdr-07",
      villageCode: "DESA-KDR-001",
      commodityName: "Batik Motif Nanas, Ecoprint & Besek Bambu",
      sector: "kerajinan_konveksi",
      unitLabel: "Pcs / Paket",
      activeProducersCount: 6,
      monthlyUnitsSold: 410,
      avgPriceIdr: 76_100,
      monthlyGmvIdr: 31_200_000,
      grossMarginPct: 52,
      qrisSharePct: 51,
      outsideVillageBuyerPct: 74,
      yoyGrowthPct: 22.4,
      seasonalPeak: "Hari Batik, Wisuda & Pameran Pemda",
      momentum: "Peluang Ekspor Desa",
    },

    // DESA-MJK-002
    {
      id: "cmd-mjk-01",
      villageCode: "DESA-MJK-002",
      commodityName: "Wisata Sawah Sumber Gempong & Kuliner Desa",
      sector: "jasa_wisata",
      unitLabel: "Tiket / Paket",
      activeProducersCount: 8,
      monthlyUnitsSold: 4750,
      avgPriceIdr: 20_000,
      monthlyGmvIdr: 95_000_000,
      grossMarginPct: 58,
      qrisSharePct: 81,
      outsideVillageBuyerPct: 92,
      yoyGrowthPct: 34.2,
      seasonalPeak: "Akhir Pekan & Libur Nasional",
      momentum: "Naik Tajam",
    },
    {
      id: "cmd-mjk-02",
      villageCode: "DESA-MJK-002",
      commodityName: "Kopi Arabika & Excelsa Trawas",
      sector: "pertanian",
      unitLabel: "Pouch 200g",
      activeProducersCount: 5,
      monthlyUnitsSold: 760,
      avgPriceIdr: 47_900,
      monthlyGmvIdr: 36_400_000,
      grossMarginPct: 49,
      qrisSharePct: 76,
      outsideVillageBuyerPct: 84,
      yoyGrowthPct: 28.5,
      seasonalPeak: "Sepanjang Tahun",
      momentum: "Peluang Ekspor Desa",
    },
    {
      id: "cmd-mjk-03",
      villageCode: "DESA-MJK-002",
      commodityName: "Keripik Samiler & Olahan Durian Trawas",
      sector: "olahan_pangan",
      unitLabel: "Pack",
      activeProducersCount: 7,
      monthlyUnitsSold: 1240,
      avgPriceIdr: 20_000,
      monthlyGmvIdr: 24_800_000,
      grossMarginPct: 43,
      qrisSharePct: 54,
      outsideVillageBuyerPct: 74,
      yoyGrowthPct: 21.0,
      seasonalPeak: "Musim Durian Nov–Feb & Liburan",
      momentum: "Stabil Kuat",
    },
  ];

  const activities: VillageActivityRecord[] = [
    {
      id: "act-kdr-01",
      villageCode: "DESA-KDR-001",
      title: "Program Ketahanan Pangan 20% — Bibit Nanas Unggul, Pakan Petelur & Lumbung Beras Organik",
      category: "ketahanan_pangan",
      fundingSource: "Dana Desa 20% Ketahanan Pangan",
      budgetIdr: 185_000_000,
      realizedIdr: 162_500_000,
      beneficiaryUmkmCount: 28,
      beneficiaryCitizensCount: 145,
      status: "berjalan",
      dateLabel: "Jan – Des 2026",
      picName: "Kasi Kesejahteraan & Gapoktan Tani Makmur",
      expectedOutcome: "Meningkatkan kapasitas pasokan pangan desa +22% dan menjaga stabilitas harga hasil panen warga.",
    },
    {
      id: "act-kdr-02",
      villageCode: "DESA-KDR-001",
      title: "Klinik 1-Hari Jadi NIB OSS, Sertifikasi Halal Gratis (SEHATI) & Aktivasi QRIS Massal",
      category: "legalitas_halal_nib",
      fundingSource: "APBDes Pemberdayaan",
      budgetIdr: 18_500_000,
      realizedIdr: 16_800_000,
      beneficiaryUmkmCount: 36,
      beneficiaryCitizensCount: 52,
      status: "selesai",
      dateLabel: "14 Oktober 2026",
      picName: "Ahmad Fauzi, S.AP. (Sekdes) & Kader Digital",
      expectedOutcome: "Target minimal 85% produsen aktif desa mengantongi NIB & QRIS untuk syarat pengajuan KUR & pemasaran modern.",
    },
    {
      id: "act-kdr-03",
      villageCode: "DESA-KDR-001",
      title: "Penyertaan Modal Rumah Kemasan Vacuum & Etalase Oleh-Oleh BUMDes Agung Makmur",
      category: "permodalan_bumdes",
      fundingSource: "Modal BUMDes",
      budgetIdr: 75_000_000,
      realizedIdr: 68_000_000,
      beneficiaryUmkmCount: 19,
      beneficiaryCitizensCount: 44,
      status: "berjalan",
      dateLabel: "Mar – Nov 2026",
      picName: "Rina Kartikasari, S.E. (Direktur BUMDes)",
      expectedOutcome: "Menstandarkan kemasan keripik nanas, kopi & sambel pecel untuk masuk jaringan hotel & pusat oleh-oleh Kediri.",
    },
    {
      id: "act-kdr-04",
      villageCode: "DESA-KDR-001",
      title: "Festival Panen Nanas, Pasar Tani & Pelatihan Jualan WhatsApp AI untuk Ibu-Ibu PKK",
      category: "pasar_desa_pameran",
      fundingSource: "CSR / Bantuan Dinas",
      budgetIdr: 32_000_000,
      realizedIdr: 12_000_000,
      beneficiaryUmkmCount: 42,
      beneficiaryCitizensCount: 320,
      status: "direncanakan",
      dateLabel: "18–20 Desember 2026",
      picName: "PKK, Karang Taruna & BUMDes",
      expectedOutcome: "Menghidupkan kembali produsen pasif/musiman dan membuka transaksi langsung dengan wisatawan akhir tahun.",
    },
    {
      id: "act-mjk-01",
      villageCode: "DESA-MJK-002",
      title: "Ketahanan Pangan 20% — Greenhouse Hidroponik Slepi & Sentra Kopi Lereng Welirang",
      category: "ketahanan_pangan",
      fundingSource: "Dana Desa 20% Ketahanan Pangan",
      budgetIdr: 140_000_000,
      realizedIdr: 118_000_000,
      beneficiaryUmkmCount: 18,
      beneficiaryCitizensCount: 95,
      status: "berjalan",
      dateLabel: "Feb – Nov 2026",
      picName: "Kasi Kesejahteraan & Kelompok Tani Slepi",
      expectedOutcome: "Menyuplai sayur segar dan kopi lokal ke seluruh kafe & homestay kawasan wisata Trawas.",
    },
    {
      id: "act-mjk-02",
      villageCode: "DESA-MJK-002",
      title: "Digitalisasi Tiket QRIS Wisata Sawah & Katalog Online UMKM Ketapanrame",
      category: "digitalisasi_sid",
      fundingSource: "APBDes Pemberdayaan",
      budgetIdr: 22_000_000,
      realizedIdr: 20_500_000,
      beneficiaryUmkmCount: 24,
      beneficiaryCitizensCount: 68,
      status: "selesai",
      dateLabel: "Agustus 2026",
      picName: "Dwi Prasetyo, S.Kom. (Sekdes) & BUMDes",
      expectedOutcome: "Transparansi pencatatan omzet wisata desa dan promosi produk oleh-oleh lewat QR di area wisata.",
    },
  ];

  return {
    villages,
    producers,
    commodities,
    activities,
    activeVillageCode: villages[0].villageCode,
  };
}

export function loadVillageEconomyState(): VillageEconomyStoreState {
  if (typeof window === "undefined") return buildInitialVillageEconomyState();
  try {
    const raw = window.localStorage.getItem(VILLAGE_STORAGE_KEY);
    if (!raw) return buildInitialVillageEconomyState();
    const parsed = JSON.parse(raw) as Partial<VillageEconomyStoreState>;
    const base = buildInitialVillageEconomyState();
    if (!parsed.villages || parsed.villages.length === 0) return base;
    return {
      villages: parsed.villages,
      producers: parsed.producers ?? base.producers,
      commodities: parsed.commodities ?? base.commodities,
      activities: parsed.activities && parsed.activities.length > 0 ? parsed.activities : base.activities,
      activeVillageCode: parsed.activeVillageCode || parsed.villages[0].villageCode,
    };
  } catch {
    return buildInitialVillageEconomyState();
  }
}

export function saveVillageEconomyState(state: VillageEconomyStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VILLAGE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota error
  }
}

export interface RemoteLiveVillageProfile {
  email: string;
  businessName: string;
  ownerName: string;
  phone: string;
  villageCode: string;
  villageName: string;
  dusun: string;
  kecamatan: string;
  kabupaten: string;
  provinsi?: string;
  sector: VillageSectorId;
  mainProduct: string;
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
  monthlyGmvIdr: number;
  monthlyOrders: number;
  qrisSharePct: number;
  editionId: "starter" | "pro" | "enterprise" | "sovereign";
  lastActiveAt: string;
}

/**
 * Merges live UMKM village profiles pulled from Neon PostgreSQL into the Publisher HQ
 * village registry without duplicating existing email entries.
 */
export function mergeLiveVillageProfiles(
  state: VillageEconomyStoreState,
  remoteProfiles: RemoteLiveVillageProfile[],
): VillageEconomyStoreState {
  if (!remoteProfiles || remoteProfiles.length === 0) return state;

  const villages = [...state.villages];
  const producers = [...state.producers];

  for (const r of remoteProfiles) {
    const code = (r.villageCode || "").trim().toUpperCase();
    if (!code) continue;

    // Auto-create village profile shell if a brand-new village code registers from the client app
    const existingVillage = villages.find((v) => v.villageCode === code);
    if (!existingVillage) {
      villages.push({
        id: `vil-live-${code.toLowerCase()}`,
        villageCode: code,
        accessPin: "202699",
        villageName: r.villageName || `Desa ${code}`,
        kecamatan: r.kecamatan || "Kecamatan Binaan",
        kabupaten: r.kabupaten || "Kabupaten Binaan",
        provinsi: r.provinsi?.trim() || "Indonesia",
        balaiDesaAddress: `Balai ${r.villageName || code}`,
        phone: r.phone || "-",
        email: `pemdes@${code.toLowerCase()}.desa.id`,
        kepalaDesaName: "Kepala Desa (Belum Diisi)",
        sekdesName: "Sekretaris Desa",
        bumdesName: `BUMDes ${r.villageName || code}`,
        bumdesDirectorName: "Direktur BUMDes",
        suratPrefix: `410/${code}`,
        dusunList: [r.dusun || "Lingkungan Utama"],
        packageId: "desa_rintisan",
        maxUmkmQuota: 50,
        contractStartDate: new Date().toISOString().slice(0, 10),
        contractEndDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        setupFeeIdr: 6_500_000,
        annualFeeIdr: 13_500_000,
        bumdesRevSharePct: 10,
        totalPopulation: 4000,
        workingAgePopulation: 2400,
      });
    } else if (
      r.dusun &&
      r.dusun.trim() &&
      !existingVillage.dusunList.some(
        (d) => d.trim().toLowerCase() === r.dusun.trim().toLowerCase(),
      )
    ) {
      existingVillage.dusunList = [...existingVillage.dusunList, r.dusun.trim()];
    }

    const daysSinceActive = Math.max(
      0,
      (Date.now() - Date.parse(r.lastActiveAt || new Date().toISOString())) / (24 * 60 * 60 * 1000),
    );
    const derivedStatus: VillageActivityStatus =
      r.monthlyGmvIdr >= 25_000_000 || r.monthlyOrders >= 150
        ? "aktif_kuat"
        : daysSinceActive <= 14
          ? "aktif_stabil"
          : daysSinceActive <= 30
            ? "perlu_pendampingan"
            : "pasif";

    const normalizedEmail = r.email.trim().toLowerCase();
    const existingIdx = producers.findIndex(
      (p) => p.villageCode === code && p.email.trim().toLowerCase() === normalizedEmail,
    );

    const mapped: VillageProducerRecord = {
      id: existingIdx >= 0 ? producers[existingIdx].id : `prd-live-${normalizedEmail.replace(/[^a-z0-9]/g, "").slice(0, 10)}`,
      villageCode: code,
      businessName: r.businessName,
      ownerName: r.ownerName || r.businessName,
      phone: r.phone || "-",
      email: normalizedEmail,
      dusun: r.dusun || "Dusun Krajan",
      sector: r.sector || "olahan_pangan",
      mainProduct: r.mainProduct || "Produk Unggulan Desa",
      activityStatus: derivedStatus,
      monthlyGmvIdr: Math.max(0, r.monthlyGmvIdr),
      monthlyOrders: Math.max(0, r.monthlyOrders),
      qrisSharePct: Math.min(100, Math.max(0, r.qrisSharePct)),
      outsideVillageSalesPct: existingIdx >= 0 ? producers[existingIdx].outsideVillageSalesPct : 45,
      permanentWorkers: Math.max(0, r.permanentWorkers),
      seasonalWorkers: Math.max(0, r.seasonalWorkers),
      femaleWorkers: Math.max(0, r.femaleWorkers),
      monthlyPayrollIdr: Math.max(0, r.monthlyPayrollIdr),
      monthlyCapacityUnits: Math.max(0, r.monthlyCapacityUnits),
      hasNib: Boolean(r.hasNib),
      hasPirt: Boolean(r.hasPirt),
      hasHalal: Boolean(r.hasHalal),
      hasQris: Boolean(r.hasQris),
      needsKurFinancing: Boolean(r.needsKurFinancing),
      editionId: r.editionId || "starter",
      lastActiveAt: r.lastActiveAt || new Date().toISOString(),
      syncedFromLive: true,
    };

    if (existingIdx >= 0) {
      producers[existingIdx] = mapped;
    } else {
      producers.unshift(mapped);
    }
  }

  return {
    ...state,
    villages,
    producers,
  };
}

/**
 * Merges official village metadata (including uploaded Village Logo, Kop Surat,
 * Kepala Desa / BUMDes names & access PIN) synced from Neon PostgreSQL.
 */
export function mergeLiveVillageOfficials(
  state: VillageEconomyStoreState,
  remoteOfficials: Array<Partial<VillageOfficialProfile>>,
): VillageEconomyStoreState {
  if (!remoteOfficials || remoteOfficials.length === 0) return state;
  const villages = [...state.villages];

  for (const item of remoteOfficials) {
    const code = String(item.villageCode ?? "").trim().toUpperCase();
    if (!code) continue;
    const idx = villages.findIndex((v) => v.villageCode === code);
    if (idx >= 0) {
      villages[idx] = {
        ...villages[idx],
        ...item,
        villageCode: code,
        dusunList:
          Array.isArray(item.dusunList) && item.dusunList.length > 0
            ? item.dusunList
            : villages[idx].dusunList,
      };
    } else if (item.villageName) {
      const spec = VILLAGE_PACKAGES[item.packageId ?? "desa_rintisan"];
      villages.push({
        id: item.id || `vil-cloud-${code.toLowerCase()}`,
        villageCode: code,
        accessPin: item.accessPin || "202601",
        villageName: item.villageName,
        villageTagline: item.villageTagline || "",
        logoDataUrl: item.logoDataUrl,
        kecamatan: item.kecamatan || "",
        kabupaten: item.kabupaten || "",
        provinsi: item.provinsi || "Jawa Timur",
        balaiDesaAddress: item.balaiDesaAddress || "",
        phone: item.phone || "",
        email: item.email || "",
        kepalaDesaName: item.kepalaDesaName || "Kepala Desa",
        kepalaDesaNip: item.kepalaDesaNip || "",
        sekdesName: item.sekdesName || "Sekretaris Desa",
        bumdesName: item.bumdesName || `BUMDes ${item.villageName}`,
        bumdesDirectorName: item.bumdesDirectorName || "Direktur BUMDes",
        suratPrefix: item.suratPrefix || `410/${code}`,
        dusunList:
          Array.isArray(item.dusunList) && item.dusunList.length > 0
            ? item.dusunList
            : ["Dusun Krajan"],
        packageId: item.packageId ?? "desa_rintisan",
        maxUmkmQuota: item.maxUmkmQuota ?? spec.defaultMaxUmkm,
        contractStartDate: item.contractStartDate || new Date().toISOString().slice(0, 10),
        contractEndDate:
          item.contractEndDate ||
          new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        setupFeeIdr: item.setupFeeIdr ?? spec.defaultSetupFeeIdr,
        annualFeeIdr: item.annualFeeIdr ?? spec.defaultAnnualFeeIdr,
        bumdesRevSharePct: item.bumdesRevSharePct ?? spec.defaultBumdesRevSharePct,
        totalPopulation: item.totalPopulation ?? 4500,
        workingAgePopulation: item.workingAgePopulation ?? 2700,
      });
    }
  }

  return {
    ...state,
    villages,
  };
}

/**
 * Generates a transparent 1–5 Year Village Economy Forecast across 3 scenarios
 * (Conservative / Baseline, Moderate / Pemdes Mentoring, Accelerated / Full BUMDes & Digitalization).
 */
export function buildFiveYearVillageForecast(
  baseAnnualGmvIdr: number,
  baseActiveUmkm: number,
  baseTotalWorkers: number,
  baseQrisPct: number,
  maxUmkmQuota: number,
  params: VillageForecastParams = DEFAULT_FORECAST_PARAMS,
): VillageForecastYearRow[] {
  const safeBaseGmv = Math.max(120_000_000, baseAnnualGmvIdr);
  const safeBaseUmkm = Math.max(4, baseActiveUmkm);
  const safeBaseWorkers = Math.max(6, baseTotalWorkers);
  const safeBaseQris = Math.min(95, Math.max(10, baseQrisPct));

  const demandG = Math.max(4, Math.min(45, params.annualDemandGrowthPct)) / 100;
  const umkmG = Math.max(4, Math.min(50, params.umkmOnboardingGrowthPct)) / 100;
  const bumdesLift = Math.max(5, Math.min(35, params.bumdesAggregationLiftPct)) / 100;
  const targetQris5 = Math.max(safeBaseQris + 5, Math.min(98, params.qrisTargetYear5Pct));
  const padesShare = Math.max(10, Math.min(45, params.padesShareOfBumdesPct)) / 100;

  const rows: VillageForecastYearRow[] = [];

  for (let y = 1; y <= 5; y++) {
    const buildScenario = (
      gmvRate: number,
      umkmRate: number,
      workerElasticity: number,
      bumdesCaptureShare: number,
      qrisProgressFactor: number,
    ): VillageForecastScenarioMetric => {
      const annualGmvIdr = Math.round(safeBaseGmv * Math.pow(1 + gmvRate, y));
      const rawUmkm = Math.round(safeBaseUmkm * Math.pow(1 + umkmRate, y));
      const activeUmkm = Math.min(Math.max(maxUmkmQuota * 2, rawUmkm), Math.max(safeBaseUmkm + y, rawUmkm));
      const totalWorkers = Math.max(
        safeBaseWorkers + y,
        Math.round(safeBaseWorkers * Math.pow(1 + gmvRate * workerElasticity, y)),
      );
      const cumulativeNewJobs = Math.max(0, totalWorkers - safeBaseWorkers);
      const bumdesAnnualTurnoverIdr = Math.round(annualGmvIdr * bumdesCaptureShare);
      // Net BUMDes profit approx 14% of turnover, PADes contribution is padesShare of net profit + direct fee
      const padesContributionIdr = Math.round(bumdesAnnualTurnoverIdr * 0.14 * padesShare);
      const qrisAdoptionPct = Math.min(
        98,
        Math.round(safeBaseQris + ((targetQris5 - safeBaseQris) * (y / 5) * qrisProgressFactor)),
      );

      return {
        annualGmvIdr,
        activeUmkm,
        totalWorkers,
        cumulativeNewJobs,
        bumdesAnnualTurnoverIdr,
        padesContributionIdr,
        qrisAdoptionPct,
      };
    };

    rows.push({
      yearIndex: y,
      calendarYear: params.baseYear + y,
      conservative: buildScenario(
        demandG * 0.55,
        umkmG * 0.5,
        0.55,
        0.16 + y * 0.01,
        0.65,
      ),
      moderate: buildScenario(
        demandG,
        umkmG,
        0.72,
        0.22 + y * 0.018,
        1.0,
      ),
      accelerated: buildScenario(
        demandG + bumdesLift * 0.85,
        umkmG * 1.35,
        0.86,
        0.28 + y * 0.028,
        1.18,
      ),
    });
  }

  return rows;
}

export function computeVillageAnalytics(
  village: VillageOfficialProfile,
  allProducers: VillageProducerRecord[],
  allCommodities: VillageCommodityRecord[],
  forecastParams: VillageForecastParams = DEFAULT_FORECAST_PARAMS,
  allActivities: VillageActivityRecord[] = [],
): VillageComputedAnalytics {
  const producers = allProducers
    .filter((p) => p.villageCode === village.villageCode)
    .sort((a, b) => b.monthlyGmvIdr - a.monthlyGmvIdr);

  const commodities = allCommodities
    .filter((c) => c.villageCode === village.villageCode)
    .sort((a, b) => b.monthlyGmvIdr - a.monthlyGmvIdr);

  const activities = allActivities.filter((a) => a.villageCode === village.villageCode);

  const totalRegisteredUmkm = producers.length;
  const strongActiveCount = producers.filter((p) => p.activityStatus === "aktif_kuat").length;
  const stableActiveCount = producers.filter((p) => p.activityStatus === "aktif_stabil").length;
  const activeUmkmCount = strongActiveCount + stableActiveCount;
  const needsMentoringCount = producers.filter((p) => p.activityStatus === "perlu_pendampingan").length;
  const passiveCount = producers.filter((p) => p.activityStatus === "pasif").length;

  const monthlyVillageGmvIdr = producers.reduce((acc, p) => acc + p.monthlyGmvIdr, 0);
  const annualizedVillageGmvIdr = monthlyVillageGmvIdr * 12;
  const monthlyTotalOrders = producers.reduce((acc, p) => acc + p.monthlyOrders, 0);
  const avgOrderValueIdr = monthlyTotalOrders > 0 ? Math.round(monthlyVillageGmvIdr / monthlyTotalOrders) : 0;
  const avgMonthlyGmvPerUmkmIdr =
    totalRegisteredUmkm > 0 ? Math.round(monthlyVillageGmvIdr / totalRegisteredUmkm) : 0;

  const permanentWorkers = producers.reduce((acc, p) => acc + p.permanentWorkers, 0);
  const seasonalWorkers = producers.reduce((acc, p) => acc + p.seasonalWorkers, 0);
  const totalWorkers = permanentWorkers + seasonalWorkers;
  const femaleWorkers = producers.reduce((acc, p) => acc + p.femaleWorkers, 0);
  const femaleSharePct = totalWorkers > 0 ? Math.round((femaleWorkers / totalWorkers) * 100) : 0;
  const monthlyVillagePayrollIdr = producers.reduce((acc, p) => acc + p.monthlyPayrollIdr, 0);
  const annualVillagePayrollIdr = monthlyVillagePayrollIdr * 12;
  const workingAgeAbsorptionPct =
    village.workingAgePopulation > 0
      ? Number(((totalWorkers / village.workingAgePopulation) * 100).toFixed(2))
      : 0;

  const qrisEnabledCount = producers.filter((p) => p.hasQris).length;
  const qrisAdoptionPct =
    totalRegisteredUmkm > 0 ? Math.round((qrisEnabledCount / totalRegisteredUmkm) * 100) : 0;
  const weightedQrisGmvPct =
    monthlyVillageGmvIdr > 0
      ? Math.round(
          producers.reduce((acc, p) => acc + (p.monthlyGmvIdr * p.qrisSharePct) / 100, 0) /
            monthlyVillageGmvIdr *
            100,
        )
      : 0;
  const outsideVillageSalesPct =
    monthlyVillageGmvIdr > 0
      ? Math.round(
          producers.reduce((acc, p) => acc + (p.monthlyGmvIdr * p.outsideVillageSalesPct) / 100, 0) /
            monthlyVillageGmvIdr *
            100,
        )
      : 0;

  const nibCompliancePct =
    totalRegisteredUmkm > 0
      ? Math.round((producers.filter((p) => p.hasNib).length / totalRegisteredUmkm) * 100)
      : 0;
  const pirtCompliancePct =
    totalRegisteredUmkm > 0
      ? Math.round((producers.filter((p) => p.hasPirt).length / totalRegisteredUmkm) * 100)
      : 0;
  const halalCompliancePct =
    totalRegisteredUmkm > 0
      ? Math.round((producers.filter((p) => p.hasHalal).length / totalRegisteredUmkm) * 100)
      : 0;
  const kurCandidateCount = producers.filter((p) => p.needsKurFinancing).length;
  const paidUpgradedUmkmCount = producers.filter((p) => p.editionId !== "starter").length;
  const quotaUsagePct =
    village.maxUmkmQuota > 0
      ? Math.min(100, Math.round((totalRegisteredUmkm / village.maxUmkmQuota) * 100))
      : 0;

  const activeRatioPct = totalRegisteredUmkm > 0 ? (activeUmkmCount / totalRegisteredUmkm) * 100 : 0;
  const digitalMaturityScore = Math.min(
    100,
    Math.round(
      activeRatioPct * 0.35 +
        qrisAdoptionPct * 0.25 +
        nibCompliancePct * 0.2 +
        outsideVillageSalesPct * 0.2,
    ),
  );

  // Per-Dusun aggregation
  const dusunMap = new Map<string, VillageProducerRecord[]>();
  for (const d of village.dusunList) {
    dusunMap.set(d, []);
  }
  for (const p of producers) {
    const key = p.dusun || "Dusun Lainnya";
    const list = dusunMap.get(key) ?? [];
    list.push(p);
    dusunMap.set(key, list);
  }
  const dusunBreakdown: VillageDusunSummary[] = Array.from(dusunMap.entries())
    .map(([dusun, list]) => {
      const sectorCount = new Map<VillageSectorId, number>();
      for (const item of list) {
        sectorCount.set(item.sector, (sectorCount.get(item.sector) ?? 0) + item.monthlyGmvIdr);
      }
      const topSector =
        Array.from(sectorCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "olahan_pangan";
      const perm = list.reduce((a, b) => a + b.permanentWorkers, 0);
      const seas = list.reduce((a, b) => a + b.seasonalWorkers, 0);
      return {
        dusun,
        totalUmkm: list.length,
        activeUmkm: list.filter(
          (p) => p.activityStatus === "aktif_kuat" || p.activityStatus === "aktif_stabil",
        ).length,
        monthlyGmvIdr: list.reduce((a, b) => a + b.monthlyGmvIdr, 0),
        totalWorkers: perm + seas,
        permanentWorkers: perm,
        seasonalWorkers: seas,
        femaleWorkers: list.reduce((a, b) => a + b.femaleWorkers, 0),
        monthlyPayrollIdr: list.reduce((a, b) => a + b.monthlyPayrollIdr, 0),
        qrisCount: list.filter((p) => p.hasQris).length,
        nibCount: list.filter((p) => p.hasNib).length,
        topSector,
      };
    })
    .sort((a, b) => b.monthlyGmvIdr - a.monthlyGmvIdr);

  // Per-Sector aggregation
  const sectorKeys = Object.keys(VILLAGE_SECTOR_LABELS) as VillageSectorId[];
  const sectorBreakdown: VillageSectorSummary[] = sectorKeys
    .map((sector) => {
      const list = producers.filter((p) => p.sector === sector);
      const monthlyGmv = list.reduce((a, b) => a + b.monthlyGmvIdr, 0);
      return {
        sector,
        label: VILLAGE_SECTOR_LABELS[sector],
        umkmCount: list.length,
        activeCount: list.filter(
          (p) => p.activityStatus === "aktif_kuat" || p.activityStatus === "aktif_stabil",
        ).length,
        monthlyGmvIdr: monthlyGmv,
        gmvSharePct:
          monthlyVillageGmvIdr > 0 ? Math.round((monthlyGmv / monthlyVillageGmvIdr) * 100) : 0,
        totalWorkers: list.reduce((a, b) => a + b.permanentWorkers + b.seasonalWorkers, 0),
        monthlyPayrollIdr: list.reduce((a, b) => a + b.monthlyPayrollIdr, 0),
      };
    })
    .filter((s) => s.umkmCount > 0)
    .sort((a, b) => b.monthlyGmvIdr - a.monthlyGmvIdr);

  // Prospects & Strategic Village Interventions
  const prospects: VillageProspectRecommendation[] = [];

  const scaleUpCandidates = producers.filter(
    (p) => p.activityStatus === "aktif_kuat" && p.outsideVillageSalesPct >= 60,
  );
  if (scaleUpCandidates.length > 0) {
    const baseAnnual = scaleUpCandidates.reduce((a, b) => a + b.monthlyGmvIdr * 12, 0);
    prospects.push({
      id: "pros-scaleup",
      category: "UMKM Siap Naik Kelas",
      priority: "STRATEGIS",
      title: `Akselerasi Ekspansi Luar Kota & Katalog Digital untuk ${scaleUpCandidates.length} UMKM Unggulan`,
      targetGroup: scaleUpCandidates
        .slice(0, 4)
        .map((p) => p.businessName)
        .join(", "),
      affectedCount: scaleUpCandidates.length,
      estimatedAnnualImpactIdr: Math.round(baseAnnual * 0.28),
      actionPlan:
        "Integrasikan stok ke katalog online bersama BUMDes, buka saluran WhatsApp AI 24/7 (Growth Pro subsidi desa), dan fasilitasi pengiriman luar kota terjadwal.",
      picInstitusi: `${village.bumdesName} & Kasi Kesejahteraan Desa`,
    });
  }

  const kurCandidates = producers.filter((p) => p.needsKurFinancing);
  if (kurCandidates.length > 0) {
    prospects.push({
      id: "pros-kur",
      category: "Prioritas Akses KUR & Modal",
      priority: "TINGGI",
      title: `Rekomendasi Kolektif KUR Mikro & Bantuan Alat Produksi (${kurCandidates.length} Pelaku Usaha)`,
      targetGroup: kurCandidates
        .slice(0, 4)
        .map((p) => `${p.businessName} (${p.dusun})`)
        .join(", "),
      affectedCount: kurCandidates.length,
      estimatedAnnualImpactIdr: kurCandidates.length * 42_000_000,
      actionPlan:
        "Terbitkan Surat Keterangan Usaha (SKU) & lampiran riwayat omzet riil WACRM ke Bank Himbara/BPD untuk percepatan pencairan KUR bunga rendah tanpa jaminan tambahan.",
      picInstitusi: `Kepala ${village.villageName} & Perbankan Mitra KUR`,
    });
  }

  const exportCommodities = commodities.filter(
    (c) => c.momentum === "Peluang Ekspor Desa" || c.yoyGrowthPct >= 25,
  );
  if (exportCommodities.length > 0) {
    const annualCmd = exportCommodities.reduce((a, b) => a + b.monthlyGmvIdr * 12, 0);
    prospects.push({
      id: "pros-bumdes",
      category: "Agregasi Pasar BUMDes",
      priority: "STRATEGIS",
      title: `Pembentukan Klaster Sentra Kemasan & Of-Taker BUMDes (${exportCommodities.length} Komoditas Primadona)`,
      targetGroup: exportCommodities.map((c) => c.commodityName).join(", "),
      affectedCount: exportCommodities.reduce((a, b) => a + b.activeProducersCount, 0),
      estimatedAnnualImpactIdr: Math.round(annualCmd * 0.22),
      actionPlan:
        "BUMDes bertindak sebagai agregator standar kemasan (vacuum/label gizi), pemasaran ke hotel/restoran/pusat oleh-oleh kabupaten, dan penjaga stabilitas harga panen.",
      picInstitusi: `${village.bumdesName} & Disperindag Kabupaten`,
    });
  }

  const legalityGapProducers = producers.filter((p) => !p.hasNib || !p.hasQris || !p.hasHalal);
  if (legalityGapProducers.length > 0) {
    prospects.push({
      id: "pros-legality",
      category: "Pendampingan Legalitas & QRIS",
      priority: "TINGGI",
      title: `Gerakan 1 Hari Jadi NIB OSS, Sertifikasi Halal Gratis (SEHATI) & QRIS (${legalityGapProducers.length} UMKM)`,
      targetGroup: `${producers.filter((p) => !p.hasNib).length} belum NIB · ${producers.filter((p) => !p.hasHalal).length} belum Halal · ${producers.filter((p) => !p.hasQris).length} belum QRIS`,
      affectedCount: legalityGapProducers.length,
      estimatedAnnualImpactIdr: legalityGapProducers.length * 18_500_000,
      actionPlan:
        "Gelar klinik pendampingan kolektif di Balai Desa bersama Pendamping PPH Halal, Dinas Koperasi, dan Bank Daerah untuk penerbitan NIB & QRIS serentak.",
      picInstitusi: "Sekretaris Desa, Kader Digital & Dinas Koperasi UKM",
    });
  }

  const vulnerableProducers = producers.filter(
    (p) => p.activityStatus === "perlu_pendampingan" || p.activityStatus === "pasif",
  );
  if (vulnerableProducers.length > 0) {
    prospects.push({
      id: "pros-recovery",
      category: "Pemulihan Produsen Pasif",
      priority: "SEDANG",
      title: `Klinik Pemulihan & Pendampingan Pemasaran Digital untuk ${vulnerableProducers.length} Produsen Lesu`,
      targetGroup: vulnerableProducers.map((p) => `${p.businessName} (${p.dusun})`).join(", "),
      affectedCount: vulnerableProducers.length,
      estimatedAnnualImpactIdr: vulnerableProducers.length * 24_000_000,
      actionPlan:
        "Kunjungan kader digital ke dusun terkait untuk audit kendala stok/pemasaran, foto produk gratis, dan penggabungan ke paket hampers/katering desa.",
      picInstitusi: "Kader Digital Desa & PKK / Karang Taruna",
    });
  }

  const forecast5Years = buildFiveYearVillageForecast(
    annualizedVillageGmvIdr,
    Math.max(activeUmkmCount, totalRegisteredUmkm),
    totalWorkers,
    weightedQrisGmvPct || qrisAdoptionPct,
    village.maxUmkmQuota,
    forecastParams,
  );

  // Food Security (Ketahanan Pangan 20% Dana Desa) live aggregation
  const foodSectors: VillageSectorId[] = ["pertanian", "peternakan_perikanan", "olahan_pangan"];
  const foodProducers = producers.filter((p) => foodSectors.includes(p.sector));
  const foodCommodities = commodities.filter((c) => foodSectors.includes(c.sector));
  const foodActivities = activities.filter(
    (a) => a.category === "ketahanan_pangan" || a.fundingSource === "Dana Desa 20% Ketahanan Pangan",
  );
  const monthlyFoodSupplyUnits = foodCommodities.reduce((acc, c) => acc + c.monthlyUnitsSold, 0);
  const monthlyFoodGmvIdr = foodProducers.reduce((acc, p) => acc + p.monthlyGmvIdr, 0);
  const foodWorkersCount = foodProducers.reduce(
    (acc, p) => acc + p.permanentWorkers + p.seasonalWorkers,
    0,
  );
  const foodSecurity: VillageFoodSecuritySummary = {
    foodProducersCount: foodProducers.length,
    foodCommoditiesCount: foodCommodities.length,
    monthlyFoodSupplyUnits,
    monthlyFoodGmvIdr,
    foodWorkersCount,
    statusLabel:
      foodProducers.length >= 4 && monthlyFoodGmvIdr >= 100_000_000
        ? "SURPLUS / SANGAT AMAN"
        : foodProducers.length >= 2
          ? "AMAN TERKENDALI"
          : "PERLU PENGUATAN",
    ketahananPanganBudgetIdr: foodActivities.reduce((a, b) => a + b.budgetIdr, 0),
    ketahananPanganRealizedIdr: foodActivities.reduce((a, b) => a + b.realizedIdr, 0),
  };

  // Early Warning System (Radar Deteksi Dini Ekonomi Desa)
  const earlyWarnings: VillageEarlyWarningItem[] = [];
  if (passiveCount + needsMentoringCount > 0) {
    earlyWarnings.push({
      id: "ew-passive",
      severity: passiveCount > 0 ? "critical" : "warning",
      title: `${passiveCount} Produsen Pasif & ${needsMentoringCount} Perlu Pendampingan Segera`,
      detail: `Segera tugaskan kader digital desa ke ${producers
        .filter((p) => p.activityStatus === "pasif" || p.activityStatus === "perlu_pendampingan")
        .slice(0, 2)
        .map((p) => `${p.businessName} (${p.dusun})`)
        .join(", ")} untuk pemulihan stok & pemasaran.`,
      recommendedTab: "producers",
      actionLabel: "Lihat Produsen Binaan",
    });
  }
  const missingNib = producers.filter((p) => !p.hasNib).length;
  const missingQris = producers.filter((p) => !p.hasQris).length;
  if (missingNib > 0 || missingQris > 0) {
    earlyWarnings.push({
      id: "ew-legality",
      severity: "warning",
      title: `Gap Formalisasi: ${missingNib} UMKM Belum NIB · ${missingQris} Belum QRIS`,
      detail:
        "Jadwalkan Klinik 1-Hari Jadi NIB OSS & QRIS kolektif di Balai Desa agar UMKM siap menerima bantuan dinas & transaksi non-tunai.",
      recommendedTab: "activities",
      actionLabel: "Kelola Kegiatan Desa",
    });
  }
  if (kurCandidateCount > 0) {
    earlyWarnings.push({
      id: "ew-kur",
      severity: "info",
      title: `${kurCandidateCount} UMKM Siap Dibuatkan SKU & Surat Rekomendasi KUR`,
      detail:
        "Riwayat transaksi terpantau sudah tersedia. Cetak 1-klik Surat Keterangan Usaha (SKU) & Rekomendasi KUR langsung dari Direktori Produsen.",
      recommendedTab: "prospects",
      actionLabel: "Cetak Rekomendasi KUR",
    });
  }

  // SDGs Desa Tujuan 8 (Pertumbuhan Ekonomi Desa Merata) composite score 0-100
  const sdgsGoal8Score = Math.min(
    100,
    Math.round(
      digitalMaturityScore * 0.4 +
        Math.min(100, workingAgeAbsorptionPct * 18) * 0.25 +
        Math.min(100, femaleSharePct * 1.8) * 0.15 +
        (foodSecurity.statusLabel === "SURPLUS / SANGAT AMAN" ? 95 : 75) * 0.2,
    ),
  );

  return {
    village,
    producers,
    commodities,
    activities,
    foodSecurity,
    earlyWarnings,
    sdgsGoal8Score,
    kpis: {
      totalRegisteredUmkm,
      activeUmkmCount,
      strongActiveCount,
      needsMentoringCount,
      passiveCount,
      quotaUsagePct,
      monthlyVillageGmvIdr,
      annualizedVillageGmvIdr,
      avgMonthlyGmvPerUmkmIdr,
      monthlyTotalOrders,
      avgOrderValueIdr,
      totalWorkers,
      permanentWorkers,
      seasonalWorkers,
      femaleWorkers,
      femaleSharePct,
      monthlyVillagePayrollIdr,
      annualVillagePayrollIdr,
      workingAgeAbsorptionPct,
      qrisAdoptionPct,
      weightedQrisGmvPct,
      outsideVillageSalesPct,
      nibCompliancePct,
      pirtCompliancePct,
      halalCompliancePct,
      kurCandidateCount,
      paidUpgradedUmkmCount,
      digitalMaturityScore,
    },
    dusunBreakdown,
    sectorBreakdown,
    prospects,
    forecast5Years,
    forecastParams,
  };
}

export function buildDefaultBusinessCalcInput(
  packageId: VillagePackageId = "desa_maju_bumdes",
): VillageBusinessCalcInput {
  const spec = VILLAGE_PACKAGES[packageId];
  return {
    packageId,
    villageCount: packageId === "kecamatan_pemkab_csr" ? 15 : 5,
    umkmPerVillage: spec.defaultMaxUmkm,
    setupFeePerVillageIdr: spec.defaultSetupFeeIdr,
    annualFeePerVillageIdr: spec.defaultAnnualFeeIdr,
    upsellConversionPct: 12,
    upsellAvgAnnualPriceIdr: 1_912_000, // 20% village discount from Growth Pro Rp 2.390.000/thn
    bumdesRevSharePct: spec.defaultBumdesRevSharePct,
    monthlyCloudCostPerVillageIdr: spec.monthlyCloudCogsPerVillageIdr,
    year1OnboardingCostPct: 24,
    year2MaintenanceCostPct: 12,
    fundingSource:
      packageId === "kecamatan_pemkab_csr"
        ? "APBD Kabupaten / Dinas"
        : packageId === "desa_maju_bumdes"
          ? "APBDes / Dana Desa"
          : "APBDes / Dana Desa",
  };
}

/**
 * Calculates B2G Village Ecosystem Unit Economics, Gross Margin, Effective Cost per UMKM,
 * BUMDes/PADes Revenue Sharing, and Village Economic ROI multiple.
 */
export function calculateVillageBusinessModel(
  input: VillageBusinessCalcInput,
): VillageBusinessCalcResult {
  const villages = Math.max(1, Math.round(input.villageCount));
  const umkmPerVillage = Math.max(10, Math.round(input.umkmPerVillage));
  const totalUmkmCovered = villages * umkmPerVillage;

  const year1TotalContractRevenueIdr =
    villages * (Math.max(0, input.setupFeePerVillageIdr) + Math.max(0, input.annualFeePerVillageIdr));
  const year2AnnualRecurringIdr = villages * Math.max(0, input.annualFeePerVillageIdr);

  const effectiveCostPerUmkmPerMonthIdr = Math.round(
    Math.max(0, input.annualFeePerVillageIdr) / (umkmPerVillage * 12),
  );

  const upgradedUmkmCount = Math.round(
    totalUmkmCovered * (Math.min(100, Math.max(0, input.upsellConversionPct)) / 100),
  );
  const annualUpsellGrossRevenueIdr = upgradedUmkmCount * Math.max(0, input.upsellAvgAnnualPriceIdr);
  const bumdesPadesRevShareAnnualIdr = Math.round(
    annualUpsellGrossRevenueIdr * (Math.min(50, Math.max(0, input.bumdesRevSharePct)) / 100),
  );
  const netPublisherUpsellRevenueIdr = annualUpsellGrossRevenueIdr - bumdesPadesRevShareAnnualIdr;

  const year1TotalRevenueWithUpsellIdr =
    year1TotalContractRevenueIdr + Math.round(netPublisherUpsellRevenueIdr * 0.5); // ramp-up 6 months in Year 1
  const year2TotalRevenueWithUpsellIdr = year2AnnualRecurringIdr + netPublisherUpsellRevenueIdr;

  const annualCloudCostIdr = villages * Math.max(0, input.monthlyCloudCostPerVillageIdr) * 12;
  const year1OpsCostIdr = Math.round(
    year1TotalContractRevenueIdr * (Math.min(70, Math.max(0, input.year1OnboardingCostPct)) / 100),
  );
  const year2OpsCostIdr = Math.round(
    year2AnnualRecurringIdr * (Math.min(50, Math.max(0, input.year2MaintenanceCostPct)) / 100),
  );

  const year1TotalCogsIdr = annualCloudCostIdr + year1OpsCostIdr;
  const year2TotalCogsIdr = annualCloudCostIdr + year2OpsCostIdr;

  const year1GrossProfitIdr = year1TotalRevenueWithUpsellIdr - year1TotalCogsIdr;
  const year2GrossProfitIdr = year2TotalRevenueWithUpsellIdr - year2TotalCogsIdr;

  const year1GrossMarginPct =
    year1TotalRevenueWithUpsellIdr > 0
      ? Number(((year1GrossProfitIdr / year1TotalRevenueWithUpsellIdr) * 100).toFixed(1))
      : 0;
  const year2GrossMarginPct =
    year2TotalRevenueWithUpsellIdr > 0
      ? Number(((year2GrossProfitIdr / year2TotalRevenueWithUpsellIdr) * 100).toFixed(1))
      : 0;

  // Conservative economic lift: Rp 1.5M additional monthly turnover per active village UMKM from digital catalog/QRIS/BUMDes
  const estimatedVillageEconomicLiftAnnualIdr = totalUmkmCovered * 1_500_000 * 12 * 0.35;
  const villageEconomicRoiMultiple =
    year1TotalContractRevenueIdr > 0
      ? Number((estimatedVillageEconomicLiftAnnualIdr / year1TotalContractRevenueIdr).toFixed(1))
      : 0;

  return {
    input,
    totalUmkmCovered,
    effectiveCostPerUmkmPerMonthIdr,
    year1TotalContractRevenueIdr,
    year2AnnualRecurringIdr,
    annualUpsellGrossRevenueIdr,
    bumdesPadesRevShareAnnualIdr,
    netPublisherUpsellRevenueIdr,
    year1TotalRevenueWithUpsellIdr,
    year2TotalRevenueWithUpsellIdr,
    year1TotalCogsIdr,
    year2TotalCogsIdr,
    year1GrossProfitIdr,
    year2GrossProfitIdr,
    year1GrossMarginPct,
    year2GrossMarginPct,
    estimatedVillageEconomicLiftAnnualIdr,
    villageEconomicRoiMultiple,
  };
}
