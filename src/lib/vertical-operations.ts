import { formatIdr, type BusinessModelId, type StoreBusinessProfile } from "@/lib/crm-types";

export interface VerticalBlueprint {
  id: BusinessModelId;
  label: string;
  shortLabel: string;
  categoryGroup: "non_retail_media_jasa" | "produksi_proyek" | "layanan_sewa" | "dagang_distribusi";
  examples: string;
  defaultSubTab: "media" | "production" | "services";
  needsPhysicalInventory: boolean;
  keyModules: string[];
  workflowSteps: string[];
}

export const BUSINESS_VERTICAL_BLUEPRINTS: VerticalBlueprint[] = [
  {
    id: "media_agency",
    label: "Media, Pers, Cybermedia, Iklan & Agency",
    shortLabel: "Media & Cybermedia",
    categoryGroup: "non_retail_media_jasa",
    examples: "Portal Berita Online (seperti PT. MBC Bojonegoro Info Cybermedia), Radio/TV Lokal, Agensi Digital, PR & EO",
    defaultSubTab: "media",
    needsPhysicalInventory: false,
    keyModules: [
      "Proyek, Jasa & Media (Slot Iklan, Advertorial, MOU Pemda/Instansi, Bukti Tayang & PPh 23)",
      "Inbox AI & Kontak CRM (Database Pengiklan, Humas Pemda, Agensi & Narasumber)",
      "Akuntansi Double-Entry PSAK (Piutang Iklan, PPN 11%, PPh 23 2%, Honor Wartawan/Kontributor)",
      "HRD & Payroll (Gaji Redaksi, Tunjangan Liputan & Honor Kontributor)",
      "SEO & Growth AI (Optimasi Trafik Portal & Paket Media Kit)",
    ],
    workflowSteps: [
      "Catat klien pengiklan/instansi di Kontak CRM & follow-up penawaran lewat WhatsApp Inbox.",
      "Buat Order Tayang / Kontrak MOU di tab Media, Iklan & MOU (hitung otomatis DPP, PPN 11%, PPh 23 2%, dan Honor Kontributor).",
      "Jadwalkan penayangan, simpan URL Bukti Tayang (link berita/banner), lalu cetak Invoice Media A4.",
      "Post 1-klik ke Akuntansi PSAK saat pembayaran diterima agar Laba Rugi & Neraca otomatis seimbang.",
    ],
  },
  {
    id: "custom_manufacturing",
    label: "Produksi Custom / Make-to-Order (GRC, Mebel, Las, Percetakan)",
    shortLabel: "Produksi Custom & GRC",
    categoryGroup: "produksi_proyek",
    examples: "Produksi GRC Kerawangan, Listplank, Kubah & Ornamen (seperti MMURIA ARCH), Bengkel Las/Aluminium, Mebel Custom, Konveksi CMT, Percetakan/Reklame",
    defaultSubTab: "production",
    needsPhysicalInventory: true,
    keyModules: [
      "Proyek, Jasa & Media (Estimator RAB m²/m¹, BOM Bahan Baku, SPK Produksi, Progres Curing/Pasang, Termin DP-Pelunasan & BAST)",
      "ERP & Gudang + FIFO (Stok Bahan Baku: Semen, Pasir Silika, Serat Fiberglass AR, Cetakan/Molding, Besi & Cat)",
      "Inbox AI & Kontak CRM (Konsultasi Desain/Ukuran lewat WA, Database Arsitek/Kontraktor/Pemilik Rumah)",
      "Akuntansi PSAK (Pengakuan Pendapatan Termin, HPP Bahan Baku & Upah Tukang, Laba per Proyek)",
      "HRD & Payroll (Upah Harian/Borongan Tukang Cetak & Tim Pemasang)",
    ],
    workflowSteps: [
      "Terima permintaan ukuran/desain di Inbox WA lalu jadwalkan Survei Lokasi.",
      "Buat SPK & RAB di tab Produksi Custom (masukkan Volume m²/m¹, BOM bahan baku, upah tukang → otomatis hitung HPP & Margin).",
      "Cetak Penawaran RAB / SPK A4, tagih Termin DP (mis. 40%), pantau progres Cetak → Curing/QC → Pemasangan.",
      "Tandai tiap termin lunas (1-klik masuk Akuntansi) & cetak BAST saat serah terima proyek selesai.",
    ],
  },
  {
    id: "construction_property",
    label: "Kontraktor Bangunan, Sipil, Interior, MEP & Properti",
    shortLabel: "Kontraktor & Properti",
    categoryGroup: "produksi_proyek",
    examples: "Kontraktor Rumah/Gedung, Desain & Build Interior, Instalasi Listrik/AC MEP, Developer Perumahan & Kavling",
    defaultSubTab: "production",
    needsPhysicalInventory: true,
    keyModules: [
      "Proyek, Jasa & Media (RAB, Progres Fisik %, Termin Pembayaran, Retensi 5% & BAST)",
      "ERP & Gudang (Kontrol Material Proyek & Supplier Bahan Bangunan)",
      "Akuntansi PSAK (Laba Rugi Proyek, Hutang Subkon/Mandor, Pajak PPh Final Jasa Konstruksi)",
      "HRD & Payroll (Absensi & Payroll Pekerja Proyek/Mandor)",
    ],
    workflowSteps: [
      "Buat dokumen RAB + jadwal termin (DP, Progres 50%, Progres 95%, Retensi 5%).",
      "Catat pemakaian bahan baku di BOM Proyek agar pembengkakan biaya langsung terdeteksi.",
      "Update persentase progres fisik di lapangan dan kirim tagihan termin ke pemilik proyek via WA.",
    ],
  },
  {
    id: "professional_services",
    label: "Jasa Profesional, Konsultan, Notaris, Hukum, Akuntan & IT",
    shortLabel: "Jasa Profesional & IT",
    categoryGroup: "non_retail_media_jasa",
    examples: "Kantor Notaris/PPAT, Firma Hukum/Advokat, Konsultan Pajak/Keuangan, Studio Arsitek, Software House & Jasa Web",
    defaultSubTab: "services",
    needsPhysicalInventory: false,
    keyModules: [
      "Proyek, Jasa & Media (Kontrak Retainer Bulanan, Tagihan Milestone/Perkara & Invoice Jasa PPh 23)",
      "Inbox AI & Kontak CRM (Riwayat Komunikasi Klien & Pengingat Jatuh Tempo Dokumen/Pajak)",
      "Akuntansi PSAK (Pendapatan Jasa, Piutang Klien & Arus Kas Profesional)",
      "HRD & Payroll (Gaji Konsultan/Associate & KPI Tim)",
    ],
    workflowSteps: [
      "Simpan profil klien korporat/perorangan di Kontak CRM.",
      "Buat kontrak Retainer Bulanan atau Milestone Proyek di tab Jasa, Retainer & Sewa.",
      "Kirim pengingat tagihan rutin via WA & catat pelunasan ke Buku Besar Akuntansi.",
    ],
  },
  {
    id: "clinic_service_booking",
    label: "Klinik, Apotek, Salon, Barbershop, Bengkel & Laundry",
    shortLabel: "Klinik, Bengkel & Jasa",
    categoryGroup: "layanan_sewa",
    examples: "Klinik Gigi/Kecantikan/Pratama, Bengkel Mobil/Motor, Servis AC/HP/Elektronik, Salon/Spa, Laundry Kiloan/Dry Clean",
    defaultSubTab: "services",
    needsPhysicalInventory: true,
    keyModules: [
      "Proyek, Jasa & Media (Booking Jadwal/Appointment & Work Order Servis + Rekam Layanan/Plat Nomor)",
      "POS & QR Kasir (Pembayaran Cepat Jasa + Sparepart/Obat/Skincare di Kasir)",
      "ERP & Gudang FIFO (Stok Obat/Kosmetik Berkedaluwarsa atau Suku Cadang Bengkel)",
      "Inbox AI (Booking Otomatis 24/7 lewat WhatsApp & Pengingat Servis/Kontrol Berkala)",
    ],
    workflowSteps: [
      "Terima booking jadwal atau nota servis masuk lewat WhatsApp / tab Jasa & Booking.",
      "Catat nomor plat/keluhan/layanan, kombinasikan dengan pemakaian sparepart/produk jika ada.",
      "Kirim notifikasi selesai otomatis via WA & cetak nota pembayaran.",
    ],
  },
  {
    id: "rental_hospitality",
    label: "Rental & Persewaan (Alat Berat, Mobil, Tenda/Wedding, Kos/Ruko)",
    shortLabel: "Rental & Persewaan",
    categoryGroup: "layanan_sewa",
    examples: "Rental Mobil/Motor/Bus, Sewa Scaffolding/Alat Berat, Sewa Tenda/Sound System/Dekorasi, Kost Eksklusif/Ruko/Villa",
    defaultSubTab: "services",
    needsPhysicalInventory: false,
    keyModules: [
      "Proyek, Jasa & Media (Jadwal Sewa Mulai–Kembali, Uang Jaminan/Deposit, Tagihan Sewa Rutin)",
      "Kontak CRM & Inbox AI (Verifikasi Penyewa & Pengingat Pengembalian/Sewa Bulanan via WA)",
      "Akuntansi PSAK (Pendapatan Sewa, Pencatatan Deposit & Biaya Perawatan Armada/Aset)",
    ],
    workflowSteps: [
      "Catat unit sewa, tanggal mulai–kembali, nilai sewa, serta Uang Jaminan (Deposit).",
      "Kirim pengingat H-1 jatuh tempo/pengembalian langsung via tombol WhatsApp.",
      "Saat sewa selesai/dibayar, post pendapatan sewa ke Akuntansi & kembalikan deposit.",
    ],
  },
  {
    id: "education_training",
    label: "Pendidikan, Kursus, Bimbel, Pesantren & LPK Pelatihan",
    shortLabel: "Pendidikan & Kursus",
    categoryGroup: "layanan_sewa",
    examples: "Lembaga Kursus Bahasa/Komputer, Bimbel, Sekolah Swasta/PAUD, Pondok Pesantren, LPK/Bootcamp Sertifikasi",
    defaultSubTab: "services",
    needsPhysicalInventory: false,
    keyModules: [
      "Proyek, Jasa & Media (Tagihan SPP Bulanan / Cicilan Program Pelatihan & Jadwal Kelas)",
      "Kontak CRM & Inbox AI (Database Wali Murid/Peserta & Pengingat SPP Otomatis via WA)",
      "Akuntansi & HRD Payroll (Arus Kas Yayasan/Lembaga & Penggajian Guru/Instruktur)",
    ],
    workflowSteps: [
      "Daftarkan peserta/wali murid ke Kontak CRM dengan tag angkatan/kelas.",
      "Catat paket SPP atau cicilan program di tab Jasa, Retainer & Sewa.",
      "Kirim pengingat SPP via WhatsApp & cetak kuitansi resmi.",
    ],
  },
  {
    id: "travel_logistics",
    label: "Travel, Tour, Umrah/Haji, Ekspedisi & Trucking",
    shortLabel: "Travel & Ekspedisi",
    categoryGroup: "layanan_sewa",
    examples: "Biro Travel Wisata & Umrah, Shuttle Antar Kota, Jasa Ekspedisi/Cargo/Trucking & Pindahan",
    defaultSubTab: "services",
    needsPhysicalInventory: false,
    keyModules: [
      "Proyek, Jasa & Media (Booking Paket Travel/Cicilan Jamaah atau Order Angkutan/Charter)",
      "POS, COD & Lacak QR (Resi Pengiriman & Tracking Status Pengantaran)",
      "Inbox AI & Kontak CRM (Follow-Up Jamaah/Pengirim & Broadcast Jadwal Keberangkatan)",
      "Akuntansi PSAK (Uang Muka Paket, Biaya Operasional BBM/Hotel & Laba Per Trip)",
    ],
    workflowSteps: [
      "Catat pemesanan paket tour/umrah atau charter armada beserta jadwal keberangkatan.",
      "Kelola pembayaran DP & cicilan pelunasan sebelum keberangkatan.",
      "Lacak pengiriman paket atau dokumentasi keberangkatan dan post ke Akuntansi.",
    ],
  },
  {
    id: "fnb_catering",
    label: "Restoran, Kafe, Katering, Bakery & Cloud Kitchen",
    shortLabel: "F&B & Katering",
    categoryGroup: "produksi_proyek",
    examples: "Katering Pernikahan/Kantor, Bakery Custom Cake, Restoran, Kedai Kopi, Frozen Food & Dapur Produksi",
    defaultSubTab: "production",
    needsPhysicalInventory: true,
    keyModules: [
      "Proyek, Jasa & Media (Order Pre-Order Katering/Event, BOM Bahan Masakan, DP & Pelunasan)",
      "POS & QR Kasir (Transaksi Kasir Harian Dine-in/Takeaway & Cetak Struk Thermal)",
      "ERP & Gudang FIFO (Kontrol Bahan Baku Mudah Basi / FEFO)",
      "Akuntansi & HRD (HPP Resep, Laba Harian & Shift Kru Dapur)",
    ],
    workflowSteps: [
      "Untuk pesanan katering/event besar, buat RAB & BOM bahan di tab Produksi Custom dengan DP 50%.",
      "Untuk penjualan harian kedai/kafe, gunakan Kasir POS Thermal + kontrol bahan baku FIFO.",
    ],
  },
  {
    id: "agribusiness_coop",
    label: "Pertanian, Peternakan, Perikanan, BUMDes & Koperasi",
    shortLabel: "Agribisnis & BUMDes",
    categoryGroup: "dagang_distribusi",
    examples: "BUMDes Multi-Usaha, Koperasi Produsen/Simpan Pinjam, Peternakan/Tambak, Pengepul Hasil Tani & Pupuk",
    defaultSubTab: "services",
    needsPhysicalInventory: true,
    keyModules: [
      "Proyek, Jasa & Media (Catatan Iuran Anggota, Sewa Aset Desa/Traktor/Gedung & Kontrak Panen)",
      "ERP & Gudang + POS (Penjualan Hasil Panen/Saprotan & Stok Pakan/Pupuk)",
      "Akuntansi PSAK (Laporan Pertanggungjawaban Keuangan BUMDes/Koperasi Transparan)",
    ],
    workflowSteps: [
      "Kelola unit usaha dagang di POS/ERP dan unit jasa/sewa aset desa di tab Proyek, Jasa & Sewa.",
      "Hasilkan Laporan Laba Rugi & Neraca otomatis untuk rapat anggota / Musdes.",
    ],
  },
  {
    id: "b2b_distributor",
    label: "Distributor, Supplier, Grosir B2B & Pabrikasi Massal",
    shortLabel: "Distributor B2B",
    categoryGroup: "dagang_distribusi",
    examples: "Distributor Sembako/FMCG, Supplier Bahan Bangunan/ATK, Agen Gas/Air Mineral, Pabrik Makanan Kemasan",
    defaultSubTab: "production",
    needsPhysicalInventory: true,
    keyModules: [
      "ERP & Gudang FIFO + QR Scanner (Batch Kedaluwarsa, Stok Multi-Gudang & Purchase Order)",
      "POS, COD & Invoice Tempo (Piutang Toko/Agen Tempo 14–60 Hari & Lacak Armada)",
      "Kontak CRM & Strategi Marketing AI (Repeat Order Agen & Skema Harga Grosir)",
      "Akuntansi PSAK & Aging Piutang (Kontrol Tagihan Jatuh Tempo & Faktur Pajak)",
    ],
    workflowSteps: [
      "Catat stok masuk dengan QR Batch FIFO & kelola daftar toko/agen di Kontak CRM.",
      "Terbitkan invoice tempo/COD, pantau pelacakan pengiriman, dan monitor piutang jatuh tempo.",
    ],
  },
  {
    id: "retail_trade",
    label: "Retail, Toko, Warung, Butik & Online Shop (E-Commerce)",
    shortLabel: "Retail & Online Shop",
    categoryGroup: "dagang_distribusi",
    examples: "Toko Kelontong/Minimarket, Butik Fashion, Toko Kosmetik/Skincare, Toko HP/Aksesoris, Online Shop WA/IG/TikTok",
    defaultSubTab: "services",
    needsPhysicalInventory: true,
    keyModules: [
      "Inbox AI 24/7 + POS COD & QR (Auto-Reply Order WA, Struk Thermal & Lacak Resi)",
      "ERP & Gudang + Katalog SEO (Katalog Online Terindeks Google & Alarm Stok Menipis)",
      "Forecasting & Tren Minat AI (Rekomendasi Produk Terlaris & Strategi Promosi)",
    ],
    workflowSteps: [
      "Input katalog produk di ERP & Gudang, hubungkan WhatsApp di Kanal Omnichannel.",
      "Biarkan AI membantu menjawab chat dan proses penjualan cepat di POS COD & QR.",
    ],
  },
];

export function getVerticalBlueprint(id?: BusinessModelId): VerticalBlueprint {
  return (
    BUSINESS_VERTICAL_BLUEPRINTS.find((b) => b.id === id) ??
    BUSINESS_VERTICAL_BLUEPRINTS[0]
  );
}

// ============================================================================
// 1. MEDIA, IKLAN & KONTRAK MOU (e.g., PT. MBC BOJONEGORO INFO CYBERMEDIA)
// ============================================================================
export type MediaPackageType =
  | "advertorial"
  | "banner_display"
  | "mou_instansi"
  | "liputan_video"
  | "retainer_pr"
  | "event_sponsorship";

export type MediaOrderStatus = "draft_mou" | "scheduled" | "live" | "proof_sent" | "paid";

export interface MediaCampaignOrder {
  id: string;
  orderCode: string;
  clientName: string;
  clientWhatsapp: string;
  campaignTitle: string;
  packageType: MediaPackageType;
  channelSlot: string; // e.g. "Portal Berita · Headline Banner + IG Reels"
  startDate: string;
  endDate: string;
  publishCount: number; // jumlah artikel / tayang / bulan
  contractDppIdr: number; // nilai kontrak sebelum pajak
  applyPpn11: boolean;
  applyPph23: boolean; // PPh 23 jasa media/iklan 2%
  contributorFeeIdr: number; // honor wartawan/kontributor/produksi
  proofUrl: string; // link berita / bukti tayang
  status: MediaOrderStatus;
  notes: string;
  journalPosted: boolean;
  createdAt: string;
}

export const MEDIA_PACKAGE_LABELS: Record<MediaPackageType, string> = {
  advertorial: "Advertorial / Berita Bersponsor",
  banner_display: "Slot Banner Website / Portal",
  mou_instansi: "MOU Publikasi Pemda / Instansi",
  liputan_video: "Jasa Liputan, Video & Sosmed",
  retainer_pr: "Retainer PR / Publikasi Bulanan",
  event_sponsorship: "Media Partner / Sponsorship Event",
};

export const MEDIA_STATUS_LABELS: Record<MediaOrderStatus, string> = {
  draft_mou: "Draft Penawaran / MOU",
  scheduled: "Terjadwal Tayang",
  live: "Sedang Tayang",
  proof_sent: "Bukti Tayang Terkirim",
  paid: "Lunas",
};

export function calculateMediaOrderTotals(order: {
  contractDppIdr: number;
  applyPpn11: boolean;
  applyPph23: boolean;
  contributorFeeIdr: number;
}) {
  const dpp = Math.max(0, Math.round(order.contractDppIdr || 0));
  const ppn11 = order.applyPpn11 ? Math.round(dpp * 0.11) : 0;
  const pph23 = order.applyPph23 ? Math.round(dpp * 0.02) : 0;
  const netReceivableIdr = dpp + ppn11 - pph23;
  const contributorFee = Math.max(0, Math.round(order.contributorFeeIdr || 0));
  const grossMarginIdr = dpp - contributorFee;
  const marginPct = dpp > 0 ? Math.round((grossMarginIdr / dpp) * 100) : 0;
  return {
    dpp,
    ppn11,
    pph23,
    netReceivableIdr,
    contributorFee,
    grossMarginIdr,
    marginPct,
  };
}

// ============================================================================
// 2. PRODUKSI CUSTOM, RAB, BOM & SPK (e.g., MMURIA ARCH — GRC / KONSTRUKSI)
// ============================================================================
export type CustomJobCategory =
  | "grc_kerawangan"
  | "grc_listplank"
  | "grc_kubah_ornamen"
  | "konstruksi_interior"
  | "bengkel_las_aluminium"
  | "mebel_custom"
  | "percetakan_konveksi"
  | "katering_event"
  | "it_software_app"
  | "it_cloud_integration"
  | "pro_consulting_audit"
  | "pro_design_architecture"
  | "pro_managed_sla"
  | "interior_fitout"
  | "civil_renovation"
  | "mep_installation"
  | "fnb_mealbox_hampers"
  | "agro_harvest_supply"
  | "agro_processing"
  | "b2b_supply_contract"
  | "b2b_tender"
  | "retail_preorder"
  | "retail_hampers";

export type CustomJobVolumeUnit =
  | "m2"
  | "m1"
  | "unit"
  | "set"
  | "paket"
  | "modul"
  | "hari"
  | "jam"
  | "porsi"
  | "box"
  | "kg"
  | "ton"
  | "karton"
  | "pcs";

export type CustomJobStage =
  | "survey"
  | "rab_quotation"
  | "production"
  | "curing_qc"
  | "installation"
  | "bast_warranty"
  | "completed";

export interface BomMaterialLine {
  id: string;
  materialName: string;
  qty: number;
  unit: string;
  unitCostIdr: number;
}

export interface ProjectMilestone {
  id: string;
  label: string; // e.g. "Termin 1 — DP 40%"
  percentage: number;
  amountIdr: number;
  dueDate: string;
  paid: boolean;
  paidAt: string | null;
  journalPosted: boolean;
}

export interface CustomProductionJob {
  id: string;
  spkCode: string;
  projectName: string;
  clientName: string;
  clientWhatsapp: string;
  siteLocation: string;
  category: CustomJobCategory;
  volumeQty: number;
  volumeUnit: CustomJobVolumeUnit;
  unitPriceIdr: number;
  bomItems: BomMaterialLine[];
  laborCostIdr: number; // upah cetak + tukang pasang
  overheadCostIdr: number; // angkut / scaffolding / cetakan
  stage: CustomJobStage;
  progressPct: number; // 0..100
  targetFinishDate: string;
  milestones: ProjectMilestone[];
  notes: string;
  createdAt: string;
}

export const CUSTOM_JOB_CATEGORY_LABELS: Record<CustomJobCategory, string> = {
  grc_kerawangan: "GRC Kerawangan / Krawangan",
  grc_listplank: "GRC Listplank / Lisplang & Profil",
  grc_kubah_ornamen: "GRC Kubah, Menara & Ornamen",
  konstruksi_interior: "Konstruksi, Renovasi & Interior",
  bengkel_las_aluminium: "Bengkel Las, Kanopi & Aluminium",
  mebel_custom: "Mebel / Kitchen Set Custom",
  percetakan_konveksi: "Percetakan, Reklame & Konveksi CMT",
  katering_event: "Katering, Dekorasi & Event Custom",
  it_software_app: "Pengembangan Software / Web & Mobile App",
  it_cloud_integration: "Implementasi Sistem, Cloud & Integrasi API",
  pro_consulting_audit: "Konsultasi Bisnis, Audit, Pajak & Legalitas",
  pro_design_architecture: "Desain UI/UX, Branding & Arsitektur Sistem",
  pro_managed_sla: "Maintenance, Managed Services & SLA Korporat",
  interior_fitout: "Desain & Fit-Out Interior (Rumah / Kantor / Kafe)",
  civil_renovation: "Pembangunan Baru & Renovasi Sipil / Struktur",
  mep_installation: "Instalasi MEP (Listrik, Plumbing, AC & Tata Udara)",
  fnb_mealbox_hampers: "Nasi Box, Tumpeng, Coffee Break & Hampers",
  agro_harvest_supply: "Kontrak Pasokan Komoditas & Hasil Panen",
  agro_processing: "Pengolahan, Grading & Pengemasan Hasil Tani/Ternak",
  b2b_supply_contract: "Kontrak Suplai Grosir / Distribusi Multi-Outlet",
  b2b_tender: "Pengadaan Tender Instansi / Korporat (PO Besar)",
  retail_preorder: "Pre-Order / Pesanan Khusus Pelanggan",
  retail_hampers: "Paket Parcel, Hampers & Pengadaan Korporat",
};

export const CUSTOM_JOB_STAGE_LABELS: Record<CustomJobStage, string> = {
  survey: "1. Survei & Ukur Lokasi",
  rab_quotation: "2. Penawaran RAB / Kontrak",
  production: "3. Produksi / Cetak (SPK)",
  curing_qc: "4. Curing / Pengeringan & QC",
  installation: "5. Pengiriman & Pemasangan",
  bast_warranty: "6. BAST & Masa Garansi",
  completed: "7. Selesai & Lunas",
};

export const GRC_KERAWANGAN_BOM_PRESET: Array<Omit<BomMaterialLine, "id">> = [
  { materialName: "Semen Portland (PC) 50kg", qty: 8, unit: "sak", unitCostIdr: 68_000 },
  { materialName: "Pasir Silika Halus / Ayak", qty: 1.5, unit: "m3", unitCostIdr: 320_000 },
  { materialName: "Serat Fiberglass Alkali-Resistant (AR Glass)", qty: 12, unit: "kg", unitCostIdr: 85_000 },
  { materialName: "Besi Rangka / Angkur Galvanis", qty: 6, unit: "batang", unitCostIdr: 55_000 },
  { materialName: "Cetakan / Molding Motif & Release Agent", qty: 1, unit: "paket", unitCostIdr: 450_000 },
  { materialName: "Cat Sealer & Finishing Weather Shield", qty: 2, unit: "galon", unitCostIdr: 185_000 },
];

export const GRC_LISTPLANK_BOM_PRESET: Array<Omit<BomMaterialLine, "id">> = [
  { materialName: "Semen Portland (PC) 50kg", qty: 6, unit: "sak", unitCostIdr: 68_000 },
  { materialName: "Pasir Silika Halus", qty: 1, unit: "m3", unitCostIdr: 320_000 },
  { materialName: "Serat Fiberglass AR (Roving/Chopped)", qty: 9, unit: "kg", unitCostIdr: 85_000 },
  { materialName: "Obat Pengeras / Superplasticizer & Bonding", qty: 4, unit: "liter", unitCostIdr: 45_000 },
  { materialName: "Baut Dynabolt & Nat Sealant", qty: 1, unit: "paket", unitCostIdr: 220_000 },
];

export function calculateCustomJobTotals(job: {
  volumeQty: number;
  unitPriceIdr: number;
  bomItems: BomMaterialLine[];
  laborCostIdr: number;
  overheadCostIdr: number;
  milestones: ProjectMilestone[];
}) {
  const rabTotalIdr = Math.max(0, Math.round((job.volumeQty || 0) * (job.unitPriceIdr || 0)));
  const materialCostIdr = job.bomItems.reduce(
    (sum, item) => sum + Math.round((item.qty || 0) * (item.unitCostIdr || 0)),
    0,
  );
  const laborCostIdr = Math.max(0, Math.round(job.laborCostIdr || 0));
  const overheadCostIdr = Math.max(0, Math.round(job.overheadCostIdr || 0));
  const totalHppIdr = materialCostIdr + laborCostIdr + overheadCostIdr;
  const estimatedProfitIdr = rabTotalIdr - totalHppIdr;
  const marginPct = rabTotalIdr > 0 ? Math.round((estimatedProfitIdr / rabTotalIdr) * 100) : 0;
  const paidAmountIdr = job.milestones
    .filter((m) => m.paid)
    .reduce((s, m) => s + Math.round(m.amountIdr || 0), 0);
  const remainingReceivableIdr = Math.max(0, rabTotalIdr - paidAmountIdr);

  return {
    rabTotalIdr,
    materialCostIdr,
    laborCostIdr,
    overheadCostIdr,
    totalHppIdr,
    estimatedProfitIdr,
    marginPct,
    paidAmountIdr,
    remainingReceivableIdr,
  };
}

export function buildDefaultMilestones(
  rabTotalIdr: number,
  baseDate?: string,
  midLabel = "Termin 2 · Progres Pekerjaan / Milestone (40%)",
): ProjectMilestone[] {
  const start = baseDate || new Date().toISOString().slice(0, 10);
  const dp = Math.round(rabTotalIdr * 0.4);
  const prog = Math.round(rabTotalIdr * 0.4);
  const finalAmt = Math.max(0, rabTotalIdr - dp - prog);
  return [
    {
      id: `ms-dp-${Date.now()}`,
      label: "Termin 1 · Uang Muka (DP 40%)",
      percentage: 40,
      amountIdr: dp,
      dueDate: start,
      paid: false,
      paidAt: null,
      journalPosted: false,
    },
    {
      id: `ms-prog-${Date.now() + 1}`,
      label: midLabel,
      percentage: 40,
      amountIdr: prog,
      dueDate: start,
      paid: false,
      paidAt: null,
      journalPosted: false,
    },
    {
      id: `ms-bast-${Date.now() + 2}`,
      label: "Termin 3 · Pelunasan & BAST (20%)",
      percentage: 20,
      amountIdr: finalAmt,
      dueDate: start,
      paid: false,
      paidAt: null,
      journalPosted: false,
    },
  ];
}

// ============================================================================
// 3. JASA, RETAINER, BOOKING, SERVIS & SEWA (10+ SEKTOR NON-RETAIL LAINNYA)
// ============================================================================
export type ServiceBookingType =
  | "retainer_bulanan"
  | "booking_jadwal"
  | "rental_sewa"
  | "spp_cicilan"
  | "work_order_servis";

export type ServiceBookingStatus = "scheduled" | "active" | "overdue" | "completed";

export interface ServiceRetainerBooking {
  id: string;
  code: string;
  type: ServiceBookingType;
  customerName: string;
  customerWhatsapp: string;
  serviceTitle: string;
  assetOrUnitRef: string; // mis. "Avanza B 1234 XY" / "Kamar 04" / "Kelas Inggris"
  startDate: string;
  endDate: string;
  feeIdr: number;
  depositIdr: number;
  status: ServiceBookingStatus;
  notes: string;
  journalPosted: boolean;
  createdAt: string;
}

export const SERVICE_TYPE_LABELS: Record<ServiceBookingType, string> = {
  retainer_bulanan: "Retainer / Kontrak Jasa Bulanan",
  booking_jadwal: "Booking Jadwal (Klinik / Salon / Konsultasi)",
  rental_sewa: "Sewa / Rental Aset & Deposit",
  spp_cicilan: "SPP Pendidikan / Cicilan Travel & Umrah",
  work_order_servis: "Work Order Servis (Bengkel / AC / Laundry)",
};

export const SERVICE_STATUS_LABELS: Record<ServiceBookingStatus, string> = {
  scheduled: "Terjadwal",
  active: "Sedang Berjalan",
  overdue: "Jatuh Tempo",
  completed: "Selesai & Lunas",
};

// ============================================================================
// CLEAN STORAGE (ZERO DEMO DATA BY DEFAULT)
// ============================================================================
export interface VerticalOperationsState {
  mediaOrders: MediaCampaignOrder[];
  productionJobs: CustomProductionJob[];
  serviceBookings: ServiceRetainerBooking[];
}

export function getEmptyVerticalOperationsState(): VerticalOperationsState {
  return {
    mediaOrders: [],
    productionJobs: [],
    serviceBookings: [],
  };
}

function getStorageKey(tenantId: string): string {
  return `wacrm_vertical_ops_v1_${tenantId || "default"}`;
}

export function loadVerticalOperationsState(tenantId: string): VerticalOperationsState {
  if (typeof window === "undefined") return getEmptyVerticalOperationsState();
  try {
    const raw = window.localStorage.getItem(getStorageKey(tenantId));
    if (!raw) return getEmptyVerticalOperationsState();
    const parsed = JSON.parse(raw) as Partial<VerticalOperationsState>;
    return {
      mediaOrders: Array.isArray(parsed.mediaOrders) ? parsed.mediaOrders : [],
      productionJobs: Array.isArray(parsed.productionJobs) ? parsed.productionJobs : [],
      serviceBookings: Array.isArray(parsed.serviceBookings) ? parsed.serviceBookings : [],
    };
  } catch {
    return getEmptyVerticalOperationsState();
  }
}

export function saveVerticalOperationsState(
  tenantId: string,
  state: VerticalOperationsState,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getStorageKey(tenantId), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function computeVerticalOperationsKpis(state: VerticalOperationsState) {
  const mediaPipelineIdr = state.mediaOrders.reduce(
    (s, o) => s + calculateMediaOrderTotals(o).netReceivableIdr,
    0,
  );
  const mediaPaidIdr = state.mediaOrders
    .filter((o) => o.status === "paid")
    .reduce((s, o) => s + calculateMediaOrderTotals(o).netReceivableIdr, 0);

  const projectValueIdr = state.productionJobs.reduce(
    (s, j) => s + calculateCustomJobTotals(j).rabTotalIdr,
    0,
  );
  const projectCollectedIdr = state.productionJobs.reduce(
    (s, j) => s + calculateCustomJobTotals(j).paidAmountIdr,
    0,
  );

  const serviceValueIdr = state.serviceBookings.reduce((s, b) => s + (b.feeIdr || 0), 0);
  const serviceCollectedIdr = state.serviceBookings
    .filter((b) => b.status === "completed")
    .reduce((s, b) => s + (b.feeIdr || 0), 0);

  return {
    totalRecords:
      state.mediaOrders.length +
      state.productionJobs.length +
      state.serviceBookings.length,
    mediaCount: state.mediaOrders.length,
    mediaPipelineIdr,
    mediaPaidIdr,
    projectCount: state.productionJobs.length,
    projectValueIdr,
    projectCollectedIdr,
    serviceCount: state.serviceBookings.length,
    serviceValueIdr,
    serviceCollectedIdr,
    totalPipelineIdr: mediaPipelineIdr + projectValueIdr + serviceValueIdr,
    totalCollectedIdr: mediaPaidIdr + projectCollectedIdr + serviceCollectedIdr,
  };
}

// ============================================================================
// PRINTABLE A4 DOCUMENTS (MEDIA INVOICE / RAB-SPK-BAST / NOTA JASA)
// ============================================================================
function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMediaInvoicePrintHtml(
  order: MediaCampaignOrder,
  store: StoreBusinessProfile,
): string {
  const t = calculateMediaOrderTotals(order);
  const company = escapeHtml(store.businessName || "Perusahaan Media");
  const address = escapeHtml(
    [store.address, store.villageName, store.kecamatan, store.kabupaten || store.city]
      .filter(Boolean)
      .join(", "),
  );
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>Invoice Media ${escapeHtml(order.orderCode)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; }
  h1 { margin: 0; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
  th { background: #f1f5f9; }
  .num { text-align: right; }
  .total { font-weight: bold; font-size: 14px; background: #ecfdf5; }
  .sign { margin-top: 40px; display: flex; justify-content: space-between; }
</style></head><body>
  <div class="head">
    <div>
      <h1>${company}</h1>
      <div>${address}</div>
      <div>${escapeHtml(store.phone || "")} · ${escapeHtml(store.email || "")}</div>
      ${store.taxId ? `<div>NPWP: ${escapeHtml(store.taxId)}</div>` : ""}
    </div>
    <div style="text-align:right">
      <div style="font-size:16px;font-weight:bold">INVOICE JASA MEDIA &amp; PUBLIKASI</div>
      <div>No. Order: <strong>${escapeHtml(order.orderCode)}</strong></div>
      <div>Periode Tayang: ${escapeHtml(order.startDate)} s/d ${escapeHtml(order.endDate)}</div>
      <div>Status: <strong>${escapeHtml(MEDIA_STATUS_LABELS[order.status])}</strong></div>
    </div>
  </div>
  <div style="margin-top:14px">
    <strong>Kepada Yth:</strong> ${escapeHtml(order.clientName)} (${escapeHtml(order.clientWhatsapp || "-")})
  </div>
  <table>
    <thead><tr><th>Uraian Paket Media / Publikasi</th><th>Kanal / Slot Tayang</th><th class="num">Vol</th><th class="num">Nilai Kontrak (DPP)</th></tr></thead>
    <tbody>
      <tr>
        <td><strong>${escapeHtml(order.campaignTitle)}</strong><br/>${escapeHtml(MEDIA_PACKAGE_LABELS[order.packageType])}</td>
        <td>${escapeHtml(order.channelSlot || "-")}</td>
        <td class="num">${order.publishCount}x</td>
        <td class="num">${formatIdr(t.dpp)}</td>
      </tr>
      ${order.applyPpn11 ? `<tr><td colspan="3" class="num">PPN Keluaran (11%)</td><td class="num">+ ${formatIdr(t.ppn11)}</td></tr>` : ""}
      ${order.applyPph23 ? `<tr><td colspan="3" class="num">Potongan PPh Pasal 23 Jasa Iklan/Media (2%)</td><td class="num">- ${formatIdr(t.pph23)}</td></tr>` : ""}
      <tr class="total"><td colspan="3" class="num">TOTAL TAGIHAN BERSIH YANG HARUS DIBAYAR</td><td class="num">${formatIdr(t.netReceivableIdr)}</td></tr>
    </tbody>
  </table>
  ${order.proofUrl ? `<p><strong>Bukti Tayang / Tautan Publikasi:</strong> ${escapeHtml(order.proofUrl)}</p>` : ""}
  ${order.notes ? `<p><strong>Catatan:</strong> ${escapeHtml(order.notes)}</p>` : ""}
  <div class="sign">
    <div>Penerima / Pengiklan,<br/><br/><br/><br/>( ________________________ )</div>
    <div>Hormat Kami, ${company}<br/><br/><br/><br/>( ________________________ )</div>
  </div>
</body></html>`;
}

export interface CustomJobPrintLabelsOverride {
  rabTitle?: string;
  spkTitle?: string;
  bastTitle?: string;
  locationLabel?: string;
  bomSectionTitle?: string;
  bomColLabel?: string;
  laborLabel?: string;
  overheadLabel?: string;
  stageLabel?: string;
}

export function renderCustomJobRabSpkPrintHtml(
  job: CustomProductionJob,
  store: StoreBusinessProfile,
  docType: "rab" | "spk" | "bast" = "rab",
  labels?: CustomJobPrintLabelsOverride,
): string {
  const t = calculateCustomJobTotals(job);
  const company = escapeHtml(store.businessName || "Perusahaan Pelaksana");
  const titleMap = {
    rab: labels?.rabTitle || "PENAWARAN HARGA / RAB PROYEK",
    spk: labels?.spkTitle || "SURAT PERINTAH KERJA (SPK) & RINCIAN BIAYA",
    bast: labels?.bastTitle || "BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)",
  };
  const locationLabel = escapeHtml(labels?.locationLabel || "Lokasi / Lingkup Proyek");
  const bomSectionTitle = escapeHtml(
    labels?.bomSectionTitle || "Rincian Komponen Biaya & Estimasi HPP (Internal)",
  );
  const bomColLabel = escapeHtml(labels?.bomColLabel || "Komponen / Item Biaya");
  const laborLabel = escapeHtml(labels?.laborLabel || "Biaya Tim Pelaksana / Tenaga Kerja");
  const overheadLabel = escapeHtml(labels?.overheadLabel || "Biaya Operasional / Overhead");
  const stageText = escapeHtml(labels?.stageLabel || CUSTOM_JOB_STAGE_LABELS[job.stage]);
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>${titleMap[docType]} ${escapeHtml(job.spkCode)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; }
  h1 { margin: 0; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; }
  th { background: #f1f5f9; }
  .num { text-align: right; }
  .total { font-weight: bold; background: #ecfdf5; }
  .sign { margin-top: 40px; display: flex; justify-content: space-between; }
</style></head><body>
  <div class="head">
    <div>
      <h1>${company}</h1>
      <div>${escapeHtml(store.address || "")} ${escapeHtml(store.city || "")}</div>
      <div>${escapeHtml(store.phone || "")} · ${escapeHtml(store.email || "")}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:15px;font-weight:bold">${titleMap[docType]}</div>
      <div>No. Dokumen: <strong>${escapeHtml(job.spkCode)}</strong></div>
      <div>Target Selesai: ${escapeHtml(job.targetFinishDate || "-")}</div>
      <div>Progres: <strong>${job.progressPct}% (${stageText})</strong></div>
    </div>
  </div>
  <p style="margin-top:12px">
    <strong>Proyek:</strong> ${escapeHtml(job.projectName)} (${escapeHtml(CUSTOM_JOB_CATEGORY_LABELS[job.category])})<br/>
    <strong>Klien / Pemilik:</strong> ${escapeHtml(job.clientName)} (${escapeHtml(job.clientWhatsapp || "-")})<br/>
    <strong>${locationLabel}:</strong> ${escapeHtml(job.siteLocation || "-")}
  </p>
  <table>
    <thead><tr><th>Item Pekerjaan</th><th class="num">Volume / Qty</th><th class="num">Harga Satuan</th><th class="num">Total RAB</th></tr></thead>
    <tbody>
      <tr class="total">
        <td>${escapeHtml(job.projectName)} — ${escapeHtml(CUSTOM_JOB_CATEGORY_LABELS[job.category])}</td>
        <td class="num">${job.volumeQty} ${escapeHtml(job.volumeUnit)}</td>
        <td class="num">${formatIdr(job.unitPriceIdr)}</td>
        <td class="num">${formatIdr(t.rabTotalIdr)}</td>
      </tr>
    </tbody>
  </table>
  ${
    docType === "spk" && (job.bomItems.length > 0 || t.laborCostIdr > 0 || t.overheadCostIdr > 0)
      ? `<h3>${bomSectionTitle}</h3>
      <table><thead><tr><th>${bomColLabel}</th><th class="num">Qty</th><th>Satuan</th><th class="num">Harga Satuan</th><th class="num">Subtotal</th></tr></thead><tbody>
      ${job.bomItems
        .map(
          (b) =>
            `<tr><td>${escapeHtml(b.materialName)}</td><td class="num">${b.qty}</td><td>${escapeHtml(b.unit)}</td><td class="num">${formatIdr(b.unitCostIdr)}</td><td class="num">${formatIdr(Math.round(b.qty * b.unitCostIdr))}</td></tr>`,
        )
        .join("")}
      <tr><td colspan="4" class="num">${laborLabel}</td><td class="num">${formatIdr(t.laborCostIdr)}</td></tr>
      <tr><td colspan="4" class="num">${overheadLabel}</td><td class="num">${formatIdr(t.overheadCostIdr)}</td></tr>
      <tr class="total"><td colspan="4" class="num">Total Estimasi HPP / Biaya Proyek (Margin ${t.marginPct}%)</td><td class="num">${formatIdr(t.totalHppIdr)}</td></tr>
      </tbody></table>`
      : ""
  }
  <h3>Jadwal Termin Pembayaran</h3>
  <table>
    <thead><tr><th>Termin</th><th class="num">Porsi</th><th class="num">Nominal</th><th>Jatuh Tempo</th><th>Status</th></tr></thead>
    <tbody>
      ${job.milestones
        .map(
          (m) =>
            `<tr><td>${escapeHtml(m.label)}</td><td class="num">${m.percentage}%</td><td class="num">${formatIdr(m.amountIdr)}</td><td>${escapeHtml(m.dueDate)}</td><td>${m.paid ? `LUNAS (${escapeHtml(m.paidAt || "")})` : "Belum Lunas"}</td></tr>`,
        )
        .join("")}
      <tr class="total"><td colspan="2">Terbayar: ${formatIdr(t.paidAmountIdr)}</td><td colspan="3" class="num">Sisa Tagihan: ${formatIdr(t.remainingReceivableIdr)}</td></tr>
    </tbody>
  </table>
  ${
    docType === "bast"
      ? `<p style="margin-top:16px">Dengan ini dinyatakan bahwa seluruh pekerjaan di atas telah diselesaikan dan diperiksa bersama dengan kondisi baik sesuai spesifikasi yang disepakati.</p>`
      : ""
  }
  <div class="sign">
    <div>Pihak Pertama / Klien,<br/><br/><br/><br/>( ${escapeHtml(job.clientName)} )</div>
    <div>Pihak Pelaksana, ${company}<br/><br/><br/><br/>( ________________________ )</div>
  </div>
</body></html>`;
}
