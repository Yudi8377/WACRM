import {
  PUBLISHER_INDUSTRY_TEMPLATES,
  suggestIndustryTemplateForTenant,
  type AccountingBlueprintConfig,
  type DynamicSystemBlueprint,
  type PaidSubscriptionEdition,
  type PublisherBusinessModelId,
  type PublisherIndustryTemplate,
  type TemplateCategoryPreset,
  type TemplateCourierPreset,
  type TemplateUnitPreset,
  type VoiceQuickPrompt,
} from "./industry-templates";

export interface AiTemplateGenerateInput {
  prompt: string;
  targetEdition?: PaidSubscriptionEdition;
  preferredModelId?: PublisherBusinessModelId | "auto";
  companyExample?: string;
}

export interface AiTemplateGenerateResult {
  template: PublisherIndustryTemplate;
  engine: "openai_gpt" | "gemini_ai" | "wacrm_architect_engine";
  impactSummary: {
    masterDataChanges: string[];
    accountingChanges: string[];
    navigationChanges: string[];
    operationsChanges: string[];
    aiAndSeoChanges: string[];
  };
}

interface ArchetypeBlueprint {
  id: string;
  pattern: RegExp;
  baseModel: PublisherBusinessModelId;
  defaultTitle: string;
  shortLabel: string;
  tagline: string;
  targetBusinesses: string;
  categories: TemplateCategoryPreset[];
  units: TemplateUnitPreset[];
  couriers: TemplateCourierPreset[];
  documentTemplates: string[];
  proTools: string[];
  enterpriseTools: string[];
  sovereignFullTools: string[];
  navOverrides: Record<string, { label: string; shortLabel: string }>;
  hiddenTabs: string[];
  masterDataLabels: NonNullable<DynamicSystemBlueprint["masterData"]>;
  accounting: AccountingBlueprintConfig;
  workflowStages: string[];
  kpiLabels: [string, string, string, string];
  defaultOrderLabel: string;
  voiceQuickPrompts: VoiceQuickPrompt[];
  seoHeadline: string;
  seoPrimaryKeyword: string;
  seoKeywords: string[];
  aiPromptContext: string;
}

const SPECIALIZED_ARCHETYPES: ArchetypeBlueprint[] = [
  {
    id: "heavy_equipment_mining",
    pattern: /\b(alat berat|excavator|ekskavator|bulldozer|dozer|dump truck|loader|crane|tambang|pertambangan|batubara|nikel|pasir|batu split|quarry|lowbed|hour meter|hm)\b/i,
    baseModel: "rental_hospitality",
    defaultTitle: "Penyewaan Alat Berat, Kontraktor Tambang & Logistik Proyek",
    shortLabel: "Alat Berat & Tambang",
    tagline: "Manajemen sewa unit berbasis Hour Meter (HM), mobilisasi lowbed, kontrol solar/BBM, perawatan hydraulic & tagihan kontrak proyek.",
    targetBusinesses: "Rental Excavator/Dozer/Crane, Kontraktor Tambang, Quarry Batu/Pasir, Logistik Alat Berat",
    categories: [
      { id: "ai-cat-1", name: "Sewa Excavator & Dozer (HM)", description: "Penyewaan excavator PC200/PC75, bulldozer & vibro roller per jam operasi", groupCode: "EXC", defaultRack: "Pool Yard A", defaultUnit: "hm", badgeColorHex: "#f59e0b" },
      { id: "ai-cat-2", name: "Dump Truck & Hauling", description: "Armada dump truck angkut material tambang/tanah urug per ritase atau bulan", groupCode: "DMP", defaultRack: "Pool Yard B", defaultUnit: "ret", badgeColorHex: "#0ea5e9" },
      { id: "ai-cat-3", name: "Mobilisasi Lowbed & Trailer", description: "Pengiriman & penarikan unit alat berat antar site proyek", groupCode: "MOB", defaultRack: "Logistik", defaultUnit: "trip", badgeColorHex: "#6366f1" },
      { id: "ai-cat-4", name: "Solar Industri & Pelumas", description: "Kontrol BBM solar HSD, oli hidrolik & grease operasional lapangan", groupCode: "BBM", defaultRack: "Gudang BBM", defaultUnit: "liter", badgeColorHex: "#10b981" },
      { id: "ai-cat-5", name: "Sparepart & Hydraulic Maintenance", description: "Filter, hose hydraulic, bucket teeth & servis berkala 250/500 HM", groupCode: "SPR", defaultRack: "Workshop", defaultUnit: "pcs", badgeColorHex: "#ef4444" },
    ],
    units: [
      { id: "ai-u-1", code: "hm", name: "Hour Meter (Jam Operasi)" },
      { id: "ai-u-2", code: "shift", name: "Shift Kerja (8-12 Jam)" },
      { id: "ai-u-3", code: "ret", name: "Ritase / Muatan Truck" },
      { id: "ai-u-4", code: "trip", name: "Trip Mobilisasi Lowbed" },
      { id: "ai-u-5", code: "liter", name: "Liter (Solar / Oli)" },
      { id: "ai-u-6", code: "bulan", name: "Kontrak Bulanan Site" },
    ],
    couriers: [
      { id: "ai-cur-1", code: "LWB", name: "Armada Lowbed Internal", serviceType: "Mobilisasi Site Proyek", estimatedDays: "1-2 hari", baseRate: 3500000, isActive: true },
      { id: "ai-cur-2", code: "SVC", name: "Service Car Mekanik", serviceType: "Kunjungan Perbaikan Site", estimatedDays: "Same day", baseRate: 500000, isActive: true },
    ],
    documentTemplates: [
      "Kontrak Sewa Alat Berat (Minimal Charge HM & Syarat Site)",
      "Timesheet Harian Operator & Rekap Hour Meter (HM)",
      "Berita Acara Mobilisasi / Demobilisasi Unit (BAST Unit)",
      "Invoice Tagihan Sewa + PPN 11% - PPh 23 (2%)",
      "Checklist Inspeksi Harian (P2H) & Log Servis 250 HM",
    ],
    proTools: [
      "Master Armada Alat Berat, Operator, Solar & Sparepart (EXC/DMP/MOB/BBM/SPR)",
      "Satuan Operasi Proyek (HM, Shift, Ritase, Trip, Liter, Bulan)",
      "Menu Sidebar Khusus Sewa Alat & Kontrak Proyek",
      "Pencatatan Order Sewa & Mobilisasi Unit",
    ],
    enterpriseTools: [
      "Tracking Timesheet HM, Minimal Charge & Tagihan Termin Otomatis",
      "Jurnal Akuntansi Otomatis (Pendapatan HM vs Solar, Operator & Sparepart)",
      "Kontrol Stok Solar & Jadwal Servis Berkala 250/500 HM",
      "9 Agen AI Estimasi Sewa Alat, Ketersediaan Unit & Follow-Up Kontraktor",
    ],
    sovereignFullTools: [
      "FULL Multi-Site Tambang & Multi-Pool Armada + Konsolidasi PSAK",
      "HRD & Payroll Operator/Mekanik + Uang Makan & Premi HM",
      "Suite SEO Korporat Kontraktor Alat Berat & White-Label Branded APK",
      "Custom Template BAST/Timesheet HM & Audit Profitabilitas per Unit",
    ],
    navOverrides: {
      operations_vertical: { label: "Kontrak Alat, HM & SPK", shortLabel: "Kontrak HM" },
      pos: { label: "Tagihan Sewa & Mobilisasi", shortLabel: "Tagihan" },
      master: { label: "Master Armada, BBM & Part", shortLabel: "Armada" },
      accounting: { label: "Akuntansi & Biaya Solar", shortLabel: "Akuntansi" },
    },
    hiddenTabs: ["qr_scanner"],
    masterDataLabels: {
      heading: "Master Data Armada Alat Berat, Solar & Sparepart",
      subtitle: "Kelola katalog unit alat berat, tarif HM/ritase, supplier solar & sparepart, serta klien kontraktor.",
      productsTabLabel: "Armada & Material",
      suppliersTabLabel: "Vendor BBM & Part",
      customersTabLabel: "Klien Proyek / Site",
      categoriesTabLabel: "Kategori Unit & Part",
      couriersTabLabel: "Armada Lowbed & Mobilisasi",
      showCouriersTab: true,
      showQrArrivalButton: false,
      emptyProductsHint: "Tambahkan unit excavator, dump truck, paket mobilisasi atau sparepart pertama Anda.",
    },
    accounting: {
      incomeCategories: [
        "Pendapatan Sewa Alat Berat (Hour Meter)",
        "Pendapatan Hauling & Ritase Dump Truck",
        "Pendapatan Mobilisasi & Demobilisasi Lowbed",
        "Pendapatan Jasa Operator & Proyek Borongan",
      ],
      expenseCategories: [
        "Pembelian Solar Industri (HSD) & Pelumas",
        "Sparepart, Filter & Perbaikan Hydraulic",
        "Gaji, Uang Makan & Premi HM Operator/Mekanik",
        "Sewa Lowbed & Mobilisasi Eksternal",
        "Asuransi Alat Berat & Perizinan Site",
      ],
      capitalCategories: [
        "Investasi Pembelian Unit Alat Berat Baru",
        "Setoran Modal Kerja Proyek Tambang",
        "Fasilitas Pembiayaan / Leasing Alat Berat",
      ],
      coaAccounts: [
        { code: "1101", name: "Kas & Bank Operasional Proyek", type: "asset" },
        { code: "1201", name: "Piutang Sewa HM & Kontrak Site", type: "asset" },
        { code: "1301", name: "Persediaan Solar & Sparepart Workshop", type: "asset" },
        { code: "1501", name: "Aset Tetap Armada Alat Berat", type: "asset" },
        { code: "2101", name: "Utang Vendor Solar, Part & Leasing Unit", type: "liability" },
        { code: "4101", name: "Pendapatan Sewa Alat Berat & Mobilisasi", type: "revenue" },
        { code: "5101", name: "Biaya Langsung Solar, Operator & Maintenance", type: "cogs" },
        { code: "6101", name: "Beban Depresiasi Armada & Overhead Yard", type: "expense" },
      ],
      taxProfile: {
        defaultPpnRate: 0.11,
        defaultPphLabel: "PPh 23 Sewa Harta/Alat Berat 2%",
        defaultPphRate: 0.02,
        notes: "Tagihan sewa alat berat ke badan/kontraktor dikenakan potongan PPh 23 (2%) & PPN 11%.",
      },
    },
    workflowStages: ["Survey Site", "Kontrak & DP Mobilisasi", "Kirim Lowbed", "Log Timesheet HM", "Invoice & Pelunasan"],
    kpiLabels: ["Unit Aktif di Site", "Total Jam Operasi (HM)", "Kontrak & Mobilisasi", "Tagihan Lunas"],
    defaultOrderLabel: "Kontrak Sewa Unit / HM",
    voiceQuickPrompts: [
      { label: "Ringkasan Omzet HM", prompt: "Ringkasan omzet sewa alat berat dan laba hari ini" },
      { label: "Biaya Solar & Servis", prompt: "Cek pengeluaran solar, sparepart dan perawatan unit bulan ini" },
      { label: "Tagihan Kontraktor", prompt: "Cek invoice sewa proyek yang belum dibayar klien" },
      { label: "Follow-Up Klien Site", prompt: "Apakah ada prospek sewa excavator yang belum di follow up?" },
    ],
    seoHeadline: "Sewa Alat Berat Excavator, Dozer & Dump Truck Andal",
    seoPrimaryKeyword: "sewa alat berat excavator dump truck profesional",
    seoKeywords: ["sewa excavator", "rental alat berat", "kontraktor tambang", "mobilisasi lowbed", "sewa dump truck"],
    aiPromptContext:
      "Bisnis klien adalah Perusahaan Penyewaan Alat Berat & Kontraktor Tambang. Fokuskan jawaban pada ketersediaan unit (Excavator, Dozer, Dump Truck), tarif per HM/ritase, minimal charge HM, biaya mobilisasi lowbed, kondisi BBM/operator, dan tagihan termin.",
  },
  {
    id: "palm_oil_plantation_mill",
    pattern: /\b(sawit|cpo|tbs|pabrik kelapa sawit|pks|perkebunan|karet|kopi ekspor|pengolahan hasil bumi|agroindustri|pabrik beras|rice mill)\b/i,
    baseModel: "agribusiness_coop",
    defaultTitle: "Agribisnis Perkebunan, Pabrik Pengolahan (TBS/CPO) & Komoditas",
    shortLabel: "Perkebunan & Pabrik",
    tagline: "Kelola timbangan hasil panen/TBS, rendemen pengolahan pabrik, stok pupuk/saprotan, DO pengiriman & pembayaran petani/plasma.",
    targetBusinesses: "Pabrik Kelapa Sawit (PKS/RAM), Perkebunan Inti-Plasma, Penggilingan Padi, Eksportir Komoditas",
    categories: [
      { id: "ai-cat-1", name: "Bahan Baku Panen / TBS", description: "Penerimaan Tandan Buah Segar / hasil panen kebun & petani mitra", groupCode: "TBS", defaultRack: "Timbangan", defaultUnit: "kg", badgeColorHex: "#10b981" },
      { id: "ai-cat-2", name: "Produk Olahan (CPO / Kernel / Beras)", description: "Hasil produksi pabrik siap kirim sesuai Delivery Order (DO)", groupCode: "CPO", defaultRack: "Tangki / Gudang", defaultUnit: "ton", badgeColorHex: "#f59e0b" },
      { id: "ai-cat-3", name: "Pupuk, Herbisida & Saprotan", description: "Stok pupuk NPK, urea, herbisida & bibit untuk kebun inti/plasma", groupCode: "PPK", defaultRack: "Gudang Saprotan", defaultUnit: "karung", badgeColorHex: "#0ea5e9" },
      { id: "ai-cat-4", name: "Jasa Angkutan & Timbang RAM", description: "Tarif angkut truk kebun ke pabrik & jasa bongkar muat", groupCode: "ANG", defaultRack: "Logistik", defaultUnit: "ton", badgeColorHex: "#6366f1" },
      { id: "ai-cat-5", name: "Sparepart Pabrik & BBM Boiler", description: "Suku cadang mesin press, boiler & solar operasional pabrik", groupCode: "MCH", defaultRack: "Workshop PKS", defaultUnit: "unit", badgeColorHex: "#ef4444" },
    ],
    units: [
      { id: "ai-u-1", code: "kg", name: "Kilogram (Timbangan)" },
      { id: "ai-u-2", code: "ton", name: "Metrik Ton (MT)" },
      { id: "ai-u-3", code: "karung", name: "Karung / Zak (50 kg)" },
      { id: "ai-u-4", code: "ret", name: "Ritase Truk Kebun" },
      { id: "ai-u-5", code: "do", name: "Delivery Order (DO)" },
    ],
    couriers: [
      { id: "ai-cur-1", code: "TNK", name: "Truk Tangki / Armada Pabrik", serviceType: "Pengiriman DO Pembeli", estimatedDays: "1-2 hari", baseRate: 1500000, isActive: true },
      { id: "ai-cur-2", code: "RAM", name: "Armada Angkut Kebun Plasma", serviceType: "Jemput Panen ke RAM", estimatedDays: "Same day", baseRate: 350000, isActive: true },
    ],
    documentTemplates: [
      "Slip Timbangan Bruto-Tara-Netto (TBS / Hasil Panen)",
      "Nota Pembayaran Petani / Mitra Plasma",
      "Delivery Order (DO) & Surat Jalan Pengiriman Komoditas",
      "Invoice Penjualan Pabrik & Rekap Rendemen Harian",
    ],
    proTools: [
      "Master Komoditas Panen, Olahan, Pupuk & Logistik (TBS/CPO/PPK/ANG/MCH)",
      "Satuan Timbangan Agro (kg, ton, karung, ret, DO)",
      "Pencatatan Penerimaan Panen & Penjualan Komoditas",
    ],
    enterpriseTools: [
      "Kontrol Stok Gudang Komoditas & Saprotan + Jurnal HPP Otomatis",
      "Tracking Pembayaran Petani/Supplier & Piutang Pembeli Pabrik",
      "9 Agen AI Update Harga Harian Komoditas & Jadwal DO via WhatsApp",
    ],
    sovereignFullTools: [
      "FULL Multi-Kebun / Multi-RAM / Multi-Pabrik + Konsolidasi PSAK 69 Agrikultur",
      "HRD & Payroll Mandor, Pemanen & Operator Pabrik",
      "Suite SEO Pemasaran B2B Komoditas & Branded App Mitra Petani",
    ],
    navOverrides: {
      operations_vertical: { label: "Produksi, DO & Mitra Tani", shortLabel: "Produksi DO" },
      master: { label: "Master Komoditas & Saprotan", shortLabel: "Komoditas" },
      erp: { label: "Gudang Panen & Pupuk", shortLabel: "Gudang" },
      accounting: { label: "Akuntansi Kebun & Pabrik", shortLabel: "Akuntansi" },
    },
    hiddenTabs: [],
    masterDataLabels: {
      heading: "Master Data Komoditas, Produk Olahan & Saprotan",
      subtitle: "Kelola hasil panen, produk olahan pabrik, pupuk/bibit, petani pemasok & pembeli B2B.",
      productsTabLabel: "Komoditas & Olahan",
      suppliersTabLabel: "Petani & Pemasok",
      customersTabLabel: "Pembeli / Pabrik / DO",
      categoriesTabLabel: "Kategori Komoditas",
      couriersTabLabel: "Armada Angkut & DO",
      showCouriersTab: true,
      showQrArrivalButton: true,
      emptyProductsHint: "Tambahkan komoditas panen, hasil olahan atau pupuk saprotan pertama Anda.",
    },
    accounting: {
      incomeCategories: [
        "Penjualan Produk Olahan (CPO/Kernel/Beras/Komoditas)",
        "Penjualan Hasil Panen Segar / TBS",
        "Penjualan Pupuk & Saprotan ke Plasma",
        "Pendapatan Jasa Timbang & Angkut",
      ],
      expenseCategories: [
        "Pembelian Bahan Baku Panen / TBS Petani",
        "Biaya Pupuk, Perawatan Kebun & Panen",
        "Upah Pemanen, Buruh Pabrik & Bongkar Muat",
        "Solar Mesin Pabrik & Angkutan Truk",
        "Perawatan Mesin Pengolahan & Timbangan",
      ],
      capitalCategories: ["Modal Kerja Musim Panen", "Investasi Lahan & Mesin Pengolahan"],
      coaAccounts: [
        { code: "1101", name: "Kas & Bank Operasional Pabrik/RAM", type: "asset" },
        { code: "1201", name: "Piutang DO Pembeli & Pinjaman Saprotan Plasma", type: "asset" },
        { code: "1301", name: "Persediaan Komoditas & Saprotan", type: "asset" },
        { code: "2101", name: "Utang Pembayaran Petani / Pemasok", type: "liability" },
        { code: "4101", name: "Pendapatan Penjualan Komoditas & Olahan", type: "revenue" },
        { code: "5101", name: "HPP Pembelian Panen & Biaya Pengolahan", type: "cogs" },
        { code: "6101", name: "Beban Angkutan, Perawatan & Administrasi", type: "expense" },
      ],
      taxProfile: {
        defaultPpnRate: 0.11,
        defaultPphLabel: "PPh 22 Pembelian Hasil Perkebunan/Pertanian 0.25%",
        defaultPphRate: 0.0025,
        notes: "Perhatikan ketentuan PPN dibebaskan untuk barang strategis hasil pertanian tertentu & PPh 22 pengumpul.",
      },
    },
    workflowStages: ["Timbang Masuk & Sortasi", "Pengolahan / Grading", "Terbit DO & Muat", "Kirim & BAST Timbang", "Pelunasan & Bagi Hasil"],
    kpiLabels: ["Tonase Masuk", "Produksi & DO Aktif", "Mitra Petani", "Omzet Tertagih"],
    defaultOrderLabel: "Delivery Order (DO) Komoditas",
    voiceQuickPrompts: [
      { label: "Omzet Komoditas", prompt: "Ringkasan penjualan komoditas dan laba hari ini" },
      { label: "Stok Pupuk & Panen", prompt: "Cek stok pupuk dan komoditas yang menipis" },
      { label: "Tagihan Pembeli DO", prompt: "Cek tagihan pembeli yang belum lunas" },
      { label: "Pengeluaran Panen", prompt: "Berapa total pembelian panen dan biaya operasional?" },
    ],
    seoHeadline: "Supplier Komoditas & Pengolahan Agroindustri Terpercaya",
    seoPrimaryKeyword: "supplier komoditas perkebunan pengolahan pabrik terpercaya",
    seoKeywords: ["supplier komoditas", "pabrik pengolahan sawit", "jual hasil panen", "delivery order agro", "saprotan kebun"],
    aiPromptContext:
      "Bisnis klien adalah Agroindustri Perkebunan & Pengolahan Komoditas. Fokus pada update harga beli panen harian, jadwal timbang, ketersediaan DO pengiriman, stok pupuk/saprotan, dan pembayaran petani/pembeli.",
  },
  {
    id: "event_organizer_production",
    pattern: /\b(event organizer|eo\b|wedding organizer|wo\b|konser|panggung|production house|ph\b|studio film|talent|entertain|mice|expo|pameran)\b/i,
    baseModel: "media_agency",
    defaultTitle: "Event Organizer (EO), MICE, Panggung & Production House",
    shortLabel: "EO & Produksi Event",
    tagline: "Kelola proposal event, RAB panggung/vendor, booking talent/MC, kontrak sponsorship, termin DP & laporan pasca-acara.",
    targetBusinesses: "Event Organizer Korporat/Pemda, Wedding Organizer, Konser & Expo, Production House",
    categories: [
      { id: "ai-cat-1", name: "Paket Manajemen Event / MICE", description: "Konsep acara, rundown, manpower EO & manajemen panggung", groupCode: "EVT", defaultRack: "Divisi Event", defaultUnit: "event", badgeColorHex: "#6366f1" },
      { id: "ai-cat-2", name: "Produksi Panggung, LED & Sound", description: "Rigging stage, videotron LED, lighting & sound system konser", groupCode: "STG", defaultRack: "Produksi", defaultUnit: "paket", badgeColorHex: "#f59e0b" },
      { id: "ai-cat-3", name: "Talent, MC & Dokumentasi", description: "Guest star, MC, fotografer, multicam & live streaming", groupCode: "TLN", defaultRack: "Kreatif", defaultUnit: "sesi", badgeColorHex: "#ec4899" },
      { id: "ai-cat-4", name: "Booth Expo & Dekorasi", description: "Booth pameran, gate, backdrop, cetak spanduk & dekorasi", groupCode: "BTH", defaultRack: "Dekorasi", defaultUnit: "unit", badgeColorHex: "#10b981" },
      { id: "ai-cat-5", name: "Sponsorship & Publikasi Media", description: "Paket sponsor acara, media partner & kampanye promosi", groupCode: "SPN", defaultRack: "Marketing", defaultUnit: "paket", badgeColorHex: "#0ea5e9" },
    ],
    units: [
      { id: "ai-u-1", code: "event", name: "Paket Per Event" },
      { id: "ai-u-2", code: "paket", name: "Paket Produksi" },
      { id: "ai-u-3", code: "hari", name: "Hari Pelaksanaan" },
      { id: "ai-u-4", code: "unit", name: "Unit Booth / LED" },
      { id: "ai-u-5", code: "sesi", name: "Sesi Talent / Liputan" },
    ],
    couriers: [
      { id: "ai-cur-1", code: "EVT", name: "Tim Loading & Logistik Event", serviceType: "Loading In / Loading Out Venue", estimatedDays: "H-1 Acara", baseRate: 1000000, isActive: true },
    ],
    documentTemplates: [
      "Proposal Konsep, Rundown & RAB Event",
      "Surat Perjanjian Kerjasama (SPK / MOU) Event & Sponsorship",
      "Purchase Order (PO) Vendor Panggung, Sound & Talent",
      "Invoice Termin (DP 50% / H-3 / Pelunasan) + BAST Acara",
    ],
    proTools: [
      "Master Paket Event, Panggung, Booth & Sponsorship (EVT/STG/TLN/BTH/SPN)",
      "Satuan Event (event, paket, hari, unit, sesi)",
      "Sidebar Fokus Event (Otomatis sembunyikan Gudang FIFO Retail)",
    ],
    enterpriseTools: [
      "Manajemen RAB Event, Kontrak Vendor, Termin Klien & Margin Acara",
      "Jurnal Akuntansi Proyek Event (Pendapatan Klien vs Biaya Vendor/Talent)",
      "9 Agen AI Pitching Proposal, Rate Card Sponsor & Follow-Up Klien",
    ],
    sovereignFullTools: [
      "FULL Multi-Event & Multi-Divisi (EO + Media + Talent Management)",
      "HRD & Honor Crew Freelance Event + Akuntansi PSAK & PPh 23/21",
      "Suite SEO Portofolio Event Korporat & White-Label Branded Portal",
    ],
    navOverrides: {
      operations_vertical: { label: "Proyek Event, RAB & MOU", shortLabel: "Event & RAB" },
      pos: { label: "Tagihan & Termin Event", shortLabel: "Tagihan" },
      master: { label: "Master Paket, Talent & Vendor", shortLabel: "Paket Event" },
      accounting: { label: "Keuangan & Margin Event", shortLabel: "Keuangan" },
    },
    hiddenTabs: ["erp", "qr_scanner"],
    masterDataLabels: {
      heading: "Master Data Paket Event, Produksi & Vendor",
      subtitle: "Kelola katalog paket EO, panggung/LED, talent, vendor pendukung & klien korporat/pemda.",
      productsTabLabel: "Paket & Produksi",
      suppliersTabLabel: "Vendor & Talent",
      customersTabLabel: "Klien & Sponsor",
      categoriesTabLabel: "Kategori Event",
      couriersTabLabel: "Logistik Venue",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint: "Tambahkan paket event, produksi LED/sound atau paket sponsorship pertama Anda.",
    },
    accounting: {
      incomeCategories: [
        "Termin DP & Pelunasan Kontrak Event",
        "Pendapatan Sponsorship & Media Partner",
        "Penjualan Booth Expo & Tiket Acara",
        "Pendapatan Produksi Video / Dokumentasi",
      ],
      expenseCategories: [
        "Vendor Panggung, LED, Sound & Lighting",
        "Fee Talent, Guest Star & MC",
        "Sewa Venue, Perizinan & Keamanan",
        "Honor Crew Freelance & Konsumsi Acara",
        "Dekorasi, Cetak Materi & Dokumentasi",
      ],
      capitalCategories: ["Modal Kerja Produksi Event", "Setoran Investor Konser/Expo"],
      coaAccounts: [
        { code: "1101", name: "Kas & Bank Proyek Event", type: "asset" },
        { code: "1201", name: "Piutang Kontrak Event & Sponsor", type: "asset" },
        { code: "2101", name: "DP Klien Diterima di Muka & Utang Vendor", type: "liability" },
        { code: "4101", name: "Pendapatan Manajemen Event & Sponsorship", type: "revenue" },
        { code: "5101", name: "Biaya Langsung Vendor, Venue & Talent", type: "cogs" },
        { code: "6101", name: "Beban Kreatif, Pitching & Kantor EO", type: "expense" },
      ],
      taxProfile: {
        defaultPpnRate: 0.11,
        defaultPphLabel: "PPh 23 Jasa Event Organizer 2%",
        defaultPphRate: 0.02,
        notes: "Jasa EO dikenakan PPh 23 (2%) atas management fee/total kontrak (kecuali reimbursement dengan bukti asli).",
      },
    },
    workflowStages: ["Brief & Proposal RAB", "MOU & DP 50%", "Booking Vendor & Loading", "Hari-H Pelaksanaan", "BAST & Pelunasan"],
    kpiLabels: ["Event Aktif", "Nilai Kontrak & Sponsor", "Vendor Terjadwal", "Termin Tertagih"],
    defaultOrderLabel: "Kontrak Proyek Event",
    voiceQuickPrompts: [
      { label: "Omzet & Margin Event", prompt: "Ringkasan omzet proyek event dan margin laba hari ini" },
      { label: "Cek Pembayaran DP", prompt: "Cek tagihan termin event yang belum lunas" },
      { label: "Prospek Klien Baru", prompt: "Apakah ada prospek event yang perlu di follow up hari ini?" },
      { label: "Ide Paket Promo EO", prompt: "Buatkan ide penawaran paket event korporat bulan ini" },
    ],
    seoHeadline: "Jasa Event Organizer, MICE & Produksi Panggung Profesional",
    seoPrimaryKeyword: "jasa event organizer korporat produksi panggung profesional",
    seoKeywords: ["event organizer", "jasa EO korporat", "sewa panggung LED", "wedding organizer", "manajemen acara"],
    aiPromptContext:
      "Bisnis klien adalah Event Organizer & Production House. Fokus pada ruang lingkup acara, tanggal pelaksanaan, estimasi peserta/venue, paket produksi LED/sound/talent, jadwal termin DP, dan pengiriman proposal cepat.",
  },
  {
    id: "outsourcing_security_facility",
    pattern: /\b(outsourcing|security|satpam|pengamanan|cleaning service|facility management|alih daya|tenaga kerja|gardener|office boy)\b/i,
    baseModel: "professional_services",
    defaultTitle: "Jasa Alih Daya (Outsourcing), Security & Facility Management",
    shortLabel: "Outsourcing & FM",
    tagline: "Kelola kontrak penempatan personel bulanan, SLA shift site, seragam/perlengkapan, invoice management fee & payroll personel.",
    targetBusinesses: "BUJP Security/Satpam, Cleaning Service Korporat, Facility Management, Penyalur Tenaga Kerja",
    categories: [
      { id: "ai-cat-1", name: "Jasa Pengamanan (Security / BUJP)", description: "Penempatan personel satpam bersertifikat Gada Pratama per shift/site", groupCode: "SEC", defaultRack: "Divisi BUJP", defaultUnit: "personel", badgeColorHex: "#0ea5e9" },
      { id: "ai-cat-2", name: "Cleaning Service & Hygiene", description: "Layanan kebersihan gedung, rumah sakit, pabrik & kantor", groupCode: "CLN", defaultRack: "Divisi FM", defaultUnit: "personel", badgeColorHex: "#10b981" },
      { id: "ai-cat-3", name: "Tenaga Pendukung (Driver/Admin/Teknisi)", description: "Alih daya driver korporat, resepsionis, teknisi MEP & gardener", groupCode: "SUP", defaultRack: "Divisi HR", defaultUnit: "personel", badgeColorHex: "#6366f1" },
      { id: "ai-cat-4", name: "Chemical, Mesin & Seragam Kerja", description: "Peralatan kebersihan, polisher, chemical & atribut seragam personel", groupCode: "EQP", defaultRack: "Gudang Logistik", defaultUnit: "paket", badgeColorHex: "#f59e0b" },
    ],
    units: [
      { id: "ai-u-1", code: "personel", name: "Personel / Orang per Bulan" },
      { id: "ai-u-2", code: "shift", name: "Shift Jaga / Pengamanan" },
      { id: "ai-u-3", code: "site", name: "Kontrak Per Lokasi Site" },
      { id: "ai-u-4", code: "paket", name: "Paket Chemical & Seragam" },
      { id: "ai-u-5", code: "bulan", name: "Bulan Kontrak SLA" },
    ],
    couriers: [
      { id: "ai-cur-1", code: "KRL", name: "Tim Korlap / Patroli Wilayah", serviceType: "Inspeksi Site & Distribusi Seragam", estimatedDays: "Rutin Mingguan", baseRate: 0, isActive: true },
    ],
    documentTemplates: [
      "Perjanjian Kerjasama Penempatan Tenaga Kerja (PKS Alih Daya)",
      "Berita Acara Kehadiran / Timesheet Personel Bulanan",
      "Invoice Tagihan Bulanan (Gaji + BPJS + Management Fee)",
      "Laporan Evaluasi SLA & Patroli Site Bulanan",
    ],
    proTools: [
      "Master Paket Penempatan Personel, Shift & Perlengkapan (SEC/CLN/SUP/EQP)",
      "Satuan Alih Daya (personel, shift, site, paket, bulan)",
      "Pencatatan Kontrak Site & Penagihan Retainer Bulanan",
    ],
    enterpriseTools: [
      "Manajemen Kontrak SLA Site, Timesheet & Invoice Management Fee Otomatis",
      "Jurnal Akuntansi Khusus Alih Daya (Payroll/BPJS vs Management Fee)",
      "9 Agen AI Penawaran Tender Security/Cleaning & Follow-Up HRD Klien",
    ],
    sovereignFullTools: [
      "FULL Multi-Site Korporat + HRD/Payroll Ribuan Personel & BPJS",
      "Akuntansi PSAK & PPN/PPh 23 Khusus Jasa Penyediaan Tenaga Kerja",
      "Suite SEO Tender B2B Facility Management & Branded Mobile Absensi",
    ],
    navOverrides: {
      operations_vertical: { label: "Kontrak Site & SLA Personel", shortLabel: "Kontrak Site" },
      pos: { label: "Invoice Bulanan & Fee", shortLabel: "Invoice" },
      master: { label: "Master Paket Personel & Site", shortLabel: "Paket Site" },
      accounting: { label: "Akuntansi, Payroll & Pajak", shortLabel: "Akuntansi" },
    },
    hiddenTabs: ["qr_scanner"],
    masterDataLabels: {
      heading: "Master Data Paket Personel, Chemical & Klien Site",
      subtitle: "Kelola tarif penempatan personel per shift, perlengkapan kerja, supplier atribut & perusahaan klien.",
      productsTabLabel: "Paket Personel & Alat",
      suppliersTabLabel: "Vendor Seragam & Chemical",
      customersTabLabel: "Perusahaan / Site Klien",
      categoriesTabLabel: "Divisi Layanan",
      couriersTabLabel: "Tim Korlap & Logistik",
      showCouriersTab: false,
      showQrArrivalButton: false,
      emptyProductsHint: "Tambahkan paket penempatan security, cleaning service atau teknisi site pertama Anda.",
    },
    accounting: {
      incomeCategories: [
        "Pendapatan Kontrak Penempatan Personel (Billing Site)",
        "Pendapatan Management Fee Alih Daya",
        "Pendapatan Paket Chemical, Mesin & General Cleaning",
        "Pendapatan Lembur & Pengamanan Event Khusus",
      ],
      expenseCategories: [
        "Gaji Pokok, Lembur & THR Personel Site",
        "Iuran BPJS Kesehatan & BPJS Ketenagakerjaan",
        "Pengadaan Seragam, Atribut & Diklat Gada Pratama",
        "Pembelian Chemical & Perawatan Mesin Cleaning",
        "Operasional Korlap, Patroli & Kantor Pusat",
      ],
      capitalCategories: ["Modal Kerja Talangan Payroll Site", "Setoran Modal Pemegang Saham"],
      coaAccounts: [
        { code: "1101", name: "Kas & Bank Payroll / Operasional", type: "asset" },
        { code: "1201", name: "Piutang Kontrak Site Bulanan", type: "asset" },
        { code: "2101", name: "Utang Gaji Personel & Iuran BPJS", type: "liability" },
        { code: "4101", name: "Pendapatan Jasa Alih Daya & Management Fee", type: "revenue" },
        { code: "5101", name: "Biaya Langsung Gaji, BPJS & Seragam Site", type: "cogs" },
        { code: "6101", name: "Beban Rekrutmen, Korlap & Administrasi", type: "expense" },
      ],
      taxProfile: {
        defaultPpnRate: 0.11,
        defaultPphLabel: "PPh 23 Jasa Penyediaan Tenaga Kerja 2% (atas Management Fee)",
        defaultPphRate: 0.02,
        notes: "Pemisahan komponen gaji/BPJS dengan Management Fee di faktur mengoptimalkan DPP PPN & PPh 23 sesuai PMK.",
      },
    },
    workflowStages: ["Survey Kebutuhan Site", "Proposal & PKS Kontrak", "Rekrutmen & Penempatan", "Monitoring SLA Bulanan", "Invoice & Pelunasan"],
    kpiLabels: ["Site Aktif", "Total Personel Ditempatkan", "Kontrak Retainer", "Invoice Lunas"],
    defaultOrderLabel: "Kontrak Penempatan Site",
    voiceQuickPrompts: [
      { label: "Omzet & Fee Bulanan", prompt: "Ringkasan tagihan kontrak site dan laba bulan ini" },
      { label: "Cek Piutang Klien", prompt: "Cek invoice bulanan klien yang belum dibayar" },
      { label: "Biaya Payroll & BPJS", prompt: "Berapa total biaya operasional dan gaji bulan ini?" },
      { label: "Prospek Tender Baru", prompt: "Apakah ada prospek perusahaan baru yang perlu di follow up?" },
    ],
    seoHeadline: "Jasa Outsourcing Security BUJP & Cleaning Service Profesional",
    seoPrimaryKeyword: "jasa outsourcing security satpam cleaning service terpercaya",
    seoKeywords: ["jasa security BUJP", "outsourcing tenaga kerja", "cleaning service kantor", "facility management", "alih daya resmi"],
    aiPromptContext:
      "Bisnis klien adalah Perusahaan Alih Daya (Outsourcing Security/Cleaning/Facility Management). Fokus pada jumlah personel & shift yang dibutuhkan, lokasi site, sertifikasi personel, skema kontrak bulanan, dan permintaan survey/proposal.",
  },
];

function extractTitleFromPrompt(prompt: string, fallback: string): string {
  const clean = prompt
    .replace(/^(buatkan|buat|tolong|saya ingin|template|bidang usaha|usaha|bisnis|perusahaan)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length < 4) return fallback;
  const shortened = clean.length > 62 ? `${clean.slice(0, 58).trim()}...` : clean;
  return shortened.charAt(0).toUpperCase() + shortened.slice(1);
}

function makeShortLabel(name: string): string {
  const words = name.replace(/[^a-zA-Z0-9&\s]/g, "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return words.join(" ").slice(0, 22) || "Custom Usaha";
  return words.slice(0, 3).join(" ").slice(0, 22);
}

function makeTemplateCode(name: string, indexHint: number): string {
  const letters = name
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !["DAN", "YANG", "UNTUK", "JASA", "USAHA", "PT", "CV"].includes(w))
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .padEnd(3, "X");
  return `TPL-${letters}-${String(indexHint).padStart(2, "0")}`;
}

export function buildImpactSummary(
  template: PublisherIndustryTemplate,
): AiTemplateGenerateResult["impactSummary"] {
  const bp = template.systemBlueprint;
  const acc = bp?.accounting;
  const navCount = Object.keys(bp?.nav?.labelOverrides ?? {}).length;
  const hiddenCount = bp?.nav?.hiddenTabs?.length ?? 0;
  return {
    masterDataChanges: [
      `${template.defaultCategories.length} kategori Master Data khusus (${template.defaultCategories.map((c) => c.groupCode).join(", ")})`,
      `${template.defaultUnits.length} satuan operasi (${template.defaultUnits.map((u) => u.code).join(", ")})`,
      bp?.masterData?.heading ? `Judul & tab Master Data berubah ke "${bp.masterData.heading}"` : "Label tab Master Data disesuaikan otomatis",
    ],
    accountingChanges: acc
      ? [
          `${acc.coaAccounts.length} akun Bagan Akun (COA PSAK) terpasang otomatis`,
          `${acc.incomeCategories.length} kategori Pendapatan & ${acc.expenseCategories.length} kategori Beban khusus pada form Jurnal`,
          `Profil pajak aktif: PPN ${(acc.taxProfile.defaultPpnRate * 100).toFixed(0)}% · ${acc.taxProfile.defaultPphLabel}`,
        ]
      : ["Bagan Akun (COA) & kategori jurnal disesuaikan dengan sektor dasar"],
    navigationChanges: [
      navCount > 0 ? `${navCount} label menu Sidebar & Mobile otomatis berganti nama` : "Struktur navigasi fokus bidang usaha aktif",
      hiddenCount > 0 ? `${hiddenCount} modul yang tidak relevan disembunyikan otomatis (Focus Mode)` : "Semua modul relevan diurutkan sesuai prioritas operasi",
    ],
    operationsChanges: [
      `${template.documentTemplates.length} template dokumen bisnis (${template.documentTemplates.slice(0, 2).join(", ")}, dll.)`,
      bp?.operations?.workflowStages?.length
        ? `Alur kerja vertikal: ${bp.operations.workflowStages.join(" → ")}`
        : `Engine operasi vertikal berbasis ${template.modelId}`,
    ],
    aiAndSeoChanges: [
      `Prompt konteks 9 Agen AI & Asisten Suara diperbarui khusus ${template.shortLabel}`,
      `${bp?.voiceQuickPrompts?.length ?? 4} tombol tanya-suara cepat (Quick Voice Chips) aktif otomatis`,
      bp?.seoHeadline ? `Template SEO Korporat adaptif: "${bp.seoHeadline}"` : "Kata kunci SEO korporat diperbarui otomatis",
    ],
  };
}

/**
 * Deterministic, ultra-reliable Indonesian Industry Blueprint Synthesizer.
 * Works with zero external API keys and also acts as structural normalizer for LLM outputs.
 */
export function synthesizeIndustryTemplateDeterministically(
  input: AiTemplateGenerateInput,
): AiTemplateGenerateResult {
  const prompt = input.prompt.trim();
  const fullText = `${prompt} ${input.companyExample ?? ""}`.trim();
  const nowDate = new Date().toISOString().slice(0, 10);
  const stamp = Date.now();

  // 1. Check rich specialized archetypes first!
  const matchedArchetype = SPECIALIZED_ARCHETYPES.find((arch) => arch.pattern.test(fullText));
  if (matchedArchetype) {
    const baseModel =
      input.preferredModelId && input.preferredModelId !== "auto"
        ? input.preferredModelId
        : matchedArchetype.baseModel;
    const customName =
      prompt.length >= 8 && prompt.length <= 75
        ? extractTitleFromPrompt(prompt, matchedArchetype.defaultTitle)
        : matchedArchetype.defaultTitle;
    const shortLabel = matchedArchetype.shortLabel;
    const code = makeTemplateCode(shortLabel, (stamp % 80) + 15);

    const systemBlueprint: DynamicSystemBlueprint = {
      blueprintVersion: 1,
      generatedByAi: true,
      aiSummary: `Blueprint sistem penuh untuk ${customName}, mencakup Master Data, COA Akuntansi, Profil Pajak, Navigasi Sidebar & Asisten AI.`,
      shortLabel,
      fullLabel: customName,
      tagline: matchedArchetype.tagline,
      nav: {
        hiddenTabs: matchedArchetype.hiddenTabs,
        labelOverrides: matchedArchetype.navOverrides,
      },
      masterData: matchedArchetype.masterDataLabels,
      accounting: matchedArchetype.accounting,
      operations: {
        kpiLabels: matchedArchetype.kpiLabels,
        workflowStages: matchedArchetype.workflowStages,
        defaultOrderLabel: matchedArchetype.defaultOrderLabel,
      },
      voiceQuickPrompts: matchedArchetype.voiceQuickPrompts,
      seoHeadline: matchedArchetype.seoHeadline,
      seoPrimaryKeyword: matchedArchetype.seoPrimaryKeyword,
      seoKeywords: matchedArchetype.seoKeywords,
    };

    const template: PublisherIndustryTemplate = {
      id: `tpl-ai-${matchedArchetype.id}-${stamp}`,
      code,
      modelId: baseModel,
      name: customName,
      shortLabel,
      tagline: matchedArchetype.tagline,
      targetBusinesses: matchedArchetype.targetBusinesses,
      isCustom: true,
      generatedByAi: true,
      blueprintVersion: 1,
      proTools: matchedArchetype.proTools,
      enterpriseTools: matchedArchetype.enterpriseTools,
      sovereignFullTools: matchedArchetype.sovereignFullTools,
      documentTemplates: matchedArchetype.documentTemplates,
      defaultCategories: matchedArchetype.categories,
      defaultUnits: matchedArchetype.units,
      defaultCouriers: matchedArchetype.couriers,
      aiPromptContext: matchedArchetype.aiPromptContext,
      systemBlueprint,
      updatedAt: nowDate,
    };

    return {
      template,
      engine: "wacrm_architect_engine",
      impactSummary: buildImpactSummary(template),
    };
  }

  // 2. General AI Architect Synthesis for ANY custom industry description using closest base vertical + bespoke adaptation!
  const suggestedBase =
    input.preferredModelId && input.preferredModelId !== "auto"
      ? (PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.modelId === input.preferredModelId) ??
          PUBLISHER_INDUSTRY_TEMPLATES[0])
      : suggestIndustryTemplateForTenant(fullText);

  const customName = extractTitleFromPrompt(prompt, `${suggestedBase.shortLabel} Khusus`);
  const shortLabel = makeShortLabel(customName);
  const code = makeTemplateCode(customName, (stamp % 80) + 15);

  const isServiceLike =
    /\b(jasa|layanan|konsultan|klinik|kursus|sekolah|media|agency|eo|travel|hotel|sewa|rental|servis|studio)\b/i.test(
      fullText,
    );
  const isTaxExempt = /\b(klinik|dokter|medis|rumah sakit|kesehatan|sekolah|pesantren|kursus|pendidikan|yayasan)\b/i.test(
    fullText,
  );
  const isConstructionLike = /\b(konstruksi|kontraktor|proyek|bangunan|renovasi|arsitek|grc|sipil)\b/i.test(
    fullText,
  );

  const accounting: AccountingBlueprintConfig = {
    incomeCategories: [
      `Pendapatan Utama ${shortLabel}`,
      `Pendapatan Paket / Kontrak ${shortLabel}`,
      "Pendapatan Layanan Tambahan & Add-On",
      "Pendapatan Lain-Lain Operasional",
    ],
    expenseCategories: [
      `Biaya Langsung / Bahan / Vendor ${shortLabel}`,
      "Gaji Tim, Honor & Komisi Operasional",
      "Sewa Tempat, Utilitas Listrik & Internet",
      "Transportasi, Mobilisasi & Logistik",
      "Biaya Promosi, Iklan & Pemasaran Digital",
    ],
    capitalCategories: [
      `Modal Kerja Usaha ${shortLabel}`,
      "Investasi Peralatan & Pengembangan Sistem",
    ],
    coaAccounts: [
      { code: "1101", name: `Kas & Bank Operasional ${shortLabel}`, type: "asset" },
      { code: "1201", name: `Piutang Klien / Pelanggan ${shortLabel}`, type: "asset" },
      ...(isServiceLike
        ? [{ code: "1501", name: `Peralatan & Aset Operasional ${shortLabel}`, type: "asset" as const }]
        : [{ code: "1301", name: `Persediaan Barang & Bahan ${shortLabel}`, type: "asset" as const }]),
      { code: "2101", name: "Utang Vendor, DP Klien & Pajak", type: "liability" },
      { code: "3101", name: "Modal Disetor & Laba Ditahan", type: "equity" },
      { code: "4101", name: `Pendapatan Operasional ${shortLabel}`, type: "revenue" },
      { code: "5101", name: `HPP / Biaya Langsung ${shortLabel}`, type: "cogs" },
      { code: "6101", name: "Beban Operasional, Gaji & Pemasaran", type: "expense" },
    ],
    taxProfile: isTaxExempt
      ? {
          defaultPpnRate: 0,
          defaultPphLabel: "Bebas PPN (Jasa Kesehatan/Pendidikan) · PPh 21/Final",
          defaultPphRate: 0.005,
          notes: `Profil pajak khusus ${shortLabel} disesuaikan dengan pengecualian PPN jasa kesehatan/pendidikan RI.`,
        }
      : isConstructionLike
        ? {
            defaultPpnRate: 0.11,
            defaultPphLabel: "PPh Final Pasal 4(2) Jasa Konstruksi 2.65%",
            defaultPphRate: 0.0265,
            notes: `Faktur termin proyek ${shortLabel} mendukung perhitungan PPN 11% dan PPh Final Konstruksi.`,
          }
        : isServiceLike
          ? {
              defaultPpnRate: 0.11,
              defaultPphLabel: "PPh 23 Jasa 2%",
              defaultPphRate: 0.02,
              notes: `Transaksi B2B jasa ${shortLabel} mendukung pemotongan PPh 23 (2%) & PPN 11% (PKP).`,
            }
          : {
              defaultPpnRate: 0.11,
              defaultPphLabel: "PPh Final UMKM 0.5% / PPh Badan",
              defaultPphRate: 0.005,
              notes: `Profil pajak komersial untuk ${shortLabel} dengan dukungan PPN 11% & pembukuan PSAK.`,
            },
  };

  const customCategories: TemplateCategoryPreset[] = suggestedBase.defaultCategories.map(
    (c, idx) => ({
      ...c,
      id: `ai-cat-${stamp}-${idx + 1}`,
    }),
  );
  const customUnits: TemplateUnitPreset[] = suggestedBase.defaultUnits.map((u, idx) => ({
    ...u,
    id: `ai-u-${stamp}-${idx + 1}`,
  }));

  const navOverrides: Record<string, { label: string; shortLabel: string }> = {
    operations_vertical: {
      label: `Operasi ${shortLabel}`,
      shortLabel: shortLabel.slice(0, 14),
    },
    master: {
      label: `Master ${shortLabel}`,
      shortLabel: "Master Data",
    },
    accounting: {
      label: `Akuntansi ${shortLabel}`,
      shortLabel: "Akuntansi",
    },
  };

  const hiddenTabs = isServiceLike ? ["erp", "qr_scanner"] : [];

  const voiceQuickPrompts: VoiceQuickPrompt[] = [
    { label: `Omzet ${shortLabel}`, prompt: `Ringkasan omzet dan laba ${shortLabel} hari ini` },
    { label: "Tagihan & Piutang", prompt: "Cek invoice dan tagihan pelanggan yang belum lunas" },
    { label: "Prospek Follow-Up", prompt: "Apakah hari ini ada prospek yang belum kita follow up?" },
    { label: "Ide Promosi", prompt: `Kasih ide promosi terbaik untuk usaha ${customName}` },
  ];

  const systemBlueprint: DynamicSystemBlueprint = {
    blueprintVersion: 1,
    generatedByAi: true,
    aiSummary: `Template khusus hasil sintesis AI untuk "${customName}" (berbasis engine ${suggestedBase.shortLabel}), siap memperbarui Master Data, COA Akuntansi, Profil Pajak, Menu & AI WACRM.`,
    shortLabel,
    fullLabel: customName,
    tagline: `Solusi operasional CRM, Master Data, Akuntansi & AI khusus untuk ${customName}.`,
    nav: {
      hiddenTabs,
      labelOverrides: navOverrides,
    },
    masterData: {
      heading: `Master Data ${customName}`,
      subtitle: `Kelola katalog layanan/produk, kategori, satuan, mitra pemasok & klien khusus ${customName}.`,
      productsTabLabel: isServiceLike ? "Paket & Layanan" : "Produk & Katalog",
      suppliersTabLabel: isServiceLike ? "Mitra & Vendor" : "Supplier & Pemasok",
      customersTabLabel: "Pelanggan & Klien",
      categoriesTabLabel: `Kategori ${shortLabel}`,
      couriersTabLabel: isServiceLike ? "Kanal Pengiriman" : "Kurir & Logistik",
      showCouriersTab: !isServiceLike,
      showQrArrivalButton: !isServiceLike,
      emptyProductsHint: `Tambahkan paket layanan atau produk pertama untuk ${customName}.`,
    },
    accounting,
    operations: {
      kpiLabels: [
        `Order ${shortLabel}`,
        "Proyek / Kontrak Aktif",
        "Layanan Berjalan",
        "Total Tertagih / Lunas",
      ],
      workflowStages: isServiceLike
        ? ["Konsultasi & Brief", "Penawaran & DP", "Eksekusi Layanan", "Serah Terima (BAST)", "Pelunasan"]
        : ["Permintaan & Penawaran", "Konfirmasi Order", "Proses / Pengemasan", "Pengiriman", "Pelunasan & Retensi"],
      defaultOrderLabel: `Order ${shortLabel}`,
    },
    voiceQuickPrompts,
    seoHeadline: `${customName} — Layanan Profesional & Cepat`,
    seoPrimaryKeyword: `${customName.toLowerCase()} profesional terpercaya`,
    seoKeywords: [customName.toLowerCase(), shortLabel.toLowerCase(), "layanan profesional", "konsultasi whatsapp"],
  };

  const template: PublisherIndustryTemplate = {
    id: `tpl-ai-custom-${stamp}`,
    code,
    modelId: suggestedBase.modelId,
    name: customName,
    shortLabel,
    tagline: systemBlueprint.tagline!,
    targetBusinesses: input.companyExample?.trim()
      ? `${input.companyExample.trim()}, ${customName}`
      : customName,
    isCustom: true,
    generatedByAi: true,
    blueprintVersion: 1,
    proTools: [
      `Master Data Khusus ${shortLabel} (${customCategories.length} Kategori & ${customUnits.length} Satuan)`,
      `Menu Sidebar & Navigasi Adaptif Fokus ${shortLabel}`,
      ...suggestedBase.proTools.slice(2),
    ],
    enterpriseTools: [
      `Bagan Akun (COA) & Profil Pajak Otomatis (${accounting.taxProfile.defaultPphLabel})`,
      ...suggestedBase.enterpriseTools,
    ],
    sovereignFullTools: [
      `Custom System Blueprint Eksklusif: ${customName} (Auto-Update WACRM)`,
      ...suggestedBase.sovereignFullTools,
    ],
    documentTemplates: suggestedBase.documentTemplates,
    defaultCategories: customCategories,
    defaultUnits: customUnits,
    aiPromptContext: `Bisnis klien adalah "${customName}". ${suggestedBase.aiPromptContext} Selalu sesuaikan istilah, satuan, penawaran & tindak lanjut dengan konteks ${customName}.`,
    systemBlueprint,
    updatedAt: nowDate,
  };

  return {
    template,
    engine: "wacrm_architect_engine",
    impactSummary: buildImpactSummary(template),
  };
}
