import { PUBLISHER_EDITIONS } from "./license-engine";
import {
  buildWhatsappDeepLink,
  normalizeWhatsappNumber,
  type PublisherAiAgentConfig,
  type PublisherAiAgentId,
} from "./publisher-ai-agents";
import type {
  EditionId,
  LicenseRecord,
  SubscriptionInvoiceRecord,
  TenantCustomerRecord,
} from "./publisher-types";

export type ClientChatChannel = "whatsapp" | "client_app" | "web_portal" | "publisher_hq";

export type PublisherCredentialCategory =
  | "refund_billing_dispute"
  | "account_data_deletion"
  | "credential_security_ownership"
  | "license_suspend_override"
  | "legal_custom_contract"
  | "explicit_owner_escalation";

export interface ClientChatMessage {
  id: string;
  sender: "client" | "ai_agent" | "publisher_admin";
  direction?: "inbound" | "outbound_autonomous" | "outbound_admin";
  agentId?: PublisherAiAgentId;
  agentName?: string;
  intent?: string;
  text: string;
  timestamp: string;
  deliveredViaWhatsapp?: boolean;
}

export interface ClientChatThread {
  id: string;
  tenantId?: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  editionId: EditionId;
  licenseStatus: string;
  licenseKey: string | null;
  expiresAt: string | null;
  channel: ClientChatChannel;
  autoReplyEnabled: boolean;
  status: "ai_handled" | "needs_human" | "resolved";
  escalationCategory?: PublisherCredentialCategory | null;
  escalationReason?: string | null;
  autonomousInboundCount?: number;
  autonomousOutboundCount?: number;
  unreadCount: number;
  lastAgentName: string;
  messages: ClientChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export type ClientNotificationType =
  | "license_expiry_warning"
  | "license_status_change"
  | "profile_data_change"
  | "industry_pack_provisioned"
  | "billing_invoice_notice"
  | "client_rights_welcome"
  | "system_update_notice";

export interface ClientWhatsappNotificationLog {
  id: string;
  tenantId: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  type: ClientNotificationType;
  title: string;
  message: string;
  agentId: PublisherAiAgentId;
  agentName: string;
  deliveryMode: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink";
  deliveryStatus: "sent_api" | "queued_deeplink" | "failed";
  externalMessageId?: string | null;
  whatsappUrl: string;
  errorDetail?: string | null;
  dedupeKey?: string;
  createdAt: string;
}

export interface PublisherWhatsappGatewayConfig {
  provider: "auto" | "meta_cloud" | "evolution" | "deeplink_only";
  autoReplyInboundEnabled: boolean;
  autoNotifyLicenseChanges: boolean;
  autoNotifyProfileChanges: boolean;
  autoNotifyExpiryDays: number[]; // e.g. [14, 7, 3, 1, 0]
  metaPhoneNumberId: string;
  metaAccessToken: string;
  metaGraphVersion: string;
  evolutionBaseUrl: string;
  evolutionApiKey: string;
  evolutionInstanceName: string;
  publisherSupportWhatsapp: string;
}

export interface ClientLiveContext {
  tenantId?: string;
  clientName?: string;
  companyName?: string;
  email?: string;
  whatsapp?: string;
  city?: string;
  editionId?: EditionId;
  licenseStatus?: string;
  licenseKey?: string | null;
  expiresAt?: string | null;
  maxSeats?: number;
  maxBranches?: number;
  maxAiAgents?: number;
  businessSubSectorName?: string;
  unpaidInvoiceCount?: number;
  unpaidInvoiceTotalIdr?: number;
}

export interface MultiAgentClientReplyResult {
  agentId: PublisherAiAgentId;
  agentName: string;
  intent: string;
  confidence: number;
  reply: string;
  suggestedEdition: EditionId | null;
  needsHumanEscalation: boolean;
  escalationCategory?: PublisherCredentialCategory | null;
  escalationReason?: string | null;
  quickReplies: string[];
  knowledgeTopics: string[];
}

/**
 * Strict Human-Authority Credential Gate for Publisher HQ Auto-Reply 24/7.
 * Routine inbound & outbound client chats (pricing, onboarding, APK install, forms,
 * expiry checks, routine troubleshooting) are handled 100% AUTONOMOUSLY without admin clicks.
 * Human Admin authority is ONLY invoked for important and highly credential decisions.
 */
export function evaluatePublisherCredentialDecision(message: string): {
  required: boolean;
  category: PublisherCredentialCategory | null;
  label: string | null;
  reason: string | null;
} {
  const q = message.toLowerCase();

  if (
    /(refund|pengembalian\s*dana|uang\s*kembali|batal\s*pembayaran|batalkan\s*pembayaran|sengketa\s*(?:tagihan|billing)|dispute\s*billing|transfer\s*salah\s*rekening|double\s*charge|kelebihan\s*transfer)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "refund_billing_dispute",
      label: "Refund & Sengketa Tagihan",
      reason:
        "Permintaan pengembalian dana (refund), pembatalan pembayaran, atau sengketa billing memerlukan otorisasi keuangan langsung dari Admin Publisher HQ.",
    };
  }

  if (
    /(hapus\s*(?:akun|data|database|tenant|workspace)|tutup\s*akun\s*(?:permanen)?|delete\s*account|penghapusan\s*data)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "account_data_deletion",
      label: "Penghapusan Akun / Data Permanen",
      reason:
        "Penghapusan akun atau data tenant bersifat permanen dan wajib diverifikasi serta disetujui langsung oleh Super Admin Publisher HQ.",
    };
  }

  if (
    /(kredensial|credential|reset\s*password|ganti\s*password|ubah\s*password|kata\s*sandi\s*owner|kode\s*otp|\botp\b|api\s*key|secret\s*key|token\s*akses|ganti\s*rekening|ubah\s*rekening|pindah\s*kepemilikan|transfer\s*ownership|ganti\s*email\s*(?:owner|utama|akun)|akses\s*super\s*admin)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "credential_security_ownership",
      label: "Keamanan Kredensial & Kepemilikan Akun",
      reason:
        "Perubahan kredensial sensitif, email owner, kepemilikan akun, rekening pencairan, atau kunci akses API hanya boleh diputuskan oleh Admin manusia.",
    };
  }

  if (
    /(buka\s*suspend|cabut\s*suspend|unsuspend|akun\s*(?:saya\s*)?di\s*suspend|akun\s*(?:saya\s*)?diblokir|aktifkan\s*manual\s*tanpa\s*bayar|reset\s*license\s*key|kompensasi\s*sla)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "license_suspend_override",
      label: "Otorisasi Suspend & Override Lisensi",
      reason:
        "Pencabutan status suspend, override aktivasi lisensi manual, atau kompensasi SLA memerlukan keputusan langsung dari Admin Publisher HQ.",
    };
  }

  if (
    /(kontrak\s*khusus|custom\s*sla|\bmou\b|perjanjian\s*kerjasama|diskon\s*(?:khusus|korporat|besar)|nego\s*harga|negosiasi\s*harga|harga\s*khusus\s*(?:korporat|instansi|pemda|reseller)|somasi|tuntutan\s*hukum|audit\s*kepatuhan|faktur\s*pajak\s*khusus)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "legal_custom_contract",
      label: "Kontrak Khusus, Diskon Korporat & Legal",
      reason:
        "Negosiasi kontrak khusus, MoU, diskon korporat di luar harga standar, atau permintaan legal/pajak memerlukan persetujuan manajemen Publisher HQ.",
    };
  }

  if (
    /(bicara\s*dengan\s*(?:owner|admin\s*manusia|manusia|cs\s*asli|pimpinan)|hubungkan\s*(?:ke\s*)?(?:admin|owner|manusia)|minta\s*cs\s*asli|operator\s*manusia|komplain\s*berat)/i.test(
      q,
    )
  ) {
    return {
      required: true,
      category: "explicit_owner_escalation",
      label: "Permintaan Langsung Owner / Admin Manusia",
      reason:
        "Klien secara eksplisit meminta eskalasi langsung atau menyampaikan komplain berat yang memerlukan keputusan Admin manusia.",
    };
  }

  return { required: false, category: null, label: null, reason: null };
}

export interface ExpiryAlertCandidate {
  tenantId: string;
  licenseId: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  editionId: EditionId;
  licenseKey: string;
  licenseStatus: LicenseRecord["status"];
  expiresAt: string;
  daysRemaining: number;
  urgency: "expired" | "critical_1d" | "urgent_3d" | "warning_7d" | "reminder_14d";
  dedupeKey: string;
  suggestedMessage: string;
}

export const DEFAULT_WA_GATEWAY_CONFIG: PublisherWhatsappGatewayConfig = {
  provider: "auto",
  autoReplyInboundEnabled: true,
  autoNotifyLicenseChanges: true,
  autoNotifyProfileChanges: true,
  autoNotifyExpiryDays: [14, 7, 3, 1, 0],
  metaPhoneNumberId: "",
  metaAccessToken: "",
  metaGraphVersion: "v21.0",
  evolutionBaseUrl: "",
  evolutionApiKey: "",
  evolutionInstanceName: "wacrm-publisher-hq",
  publisherSupportWhatsapp: "6285136522392",
};

export function computeDaysUntilExpiry(expiresAt: string | null | undefined, nowMs = Date.now()): number | null {
  if (!expiresAt) return null;
  const clean = expiresAt.trim();
  if (!clean) return null;
  const dateOnlyMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnlyMatch) {
    const targetUtc = Date.UTC(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
    );
    const nowDate = new Date(nowMs);
    const todayUtc = Date.UTC(
      nowDate.getUTCFullYear(),
      nowDate.getUTCMonth(),
      nowDate.getUTCDate(),
    );
    return Math.round((targetUtc - todayUtc) / (24 * 60 * 60 * 1000));
  }
  const parsed = Date.parse(clean);
  if (Number.isNaN(parsed)) return null;
  return Math.ceil((parsed - nowMs) / (24 * 60 * 60 * 1000));
}

export function formatIndonesianDate(isoOrYmd: string | null | undefined): string {
  if (!isoOrYmd) return "Belum ditentukan";
  const dateOnly = isoOrYmd.includes("T") ? isoOrYmd.slice(0, 10) : isoOrYmd;
  const parsed = new Date(`${dateOnly}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoOrYmd;
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function buildClientStatusBlock(ctx?: ClientLiveContext): string {
  if (!ctx?.companyName && !ctx?.email && !ctx?.editionId) return "";
  const edition = ctx.editionId ? PUBLISHER_EDITIONS[ctx.editionId] : null;
  const daysLeft = computeDaysUntilExpiry(ctx.expiresAt);
  const expiryText = ctx.expiresAt
    ? `${formatIndonesianDate(ctx.expiresAt)}${
        daysLeft !== null
          ? daysLeft <= 0
            ? " (SUDAH BERAKHIR — segera perpanjang)"
            : ` (sisa ${daysLeft} hari aktif)`
          : ""
      }`
    : "Gratis Selamanya (Starter UMKM)";

  return [
    "📋 **Ringkasan Akun & Hak Klien Anda Saat Ini:**",
    ctx.companyName ? `• Perusahaan: **${ctx.companyName}**` : null,
    edition ? `• Edisi Aktif: **${edition.name}** (${(ctx.licenseStatus || "active").toUpperCase()})` : null,
    ctx.licenseKey ? `• License Key: \`${ctx.licenseKey}\`` : "• License Key: Belum diterbitkan / Mode Trial",
    `• Tanggal Kadaluarsa: **${expiryText}**`,
    ctx.maxSeats ? `• Hak Kuota: ${ctx.maxSeats >= 9999 ? "Unlimited" : ctx.maxSeats} Kursi · ${ctx.maxAiAgents ?? edition?.maxAiAgents ?? 2} Agen AI` : null,
    ctx.businessSubSectorName ? `• Template Bidang Usaha: ${ctx.businessSubSectorName}` : null,
    ctx.unpaidInvoiceCount && ctx.unpaidInvoiceCount > 0
      ? `• Tagihan Belum Lunas: ${ctx.unpaidInvoiceCount} invoice (Rp ${(ctx.unpaidInvoiceTotalIdr ?? 0).toLocaleString("id-ID")})`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Multi-Agent AI Expert Brain for WACRM Commercial OS v5.3.5.
 * Handles client questions about installation (Android APK v5.3.5 / Windows / Web PWA),
 * correct form filling (registration, 12x54 sectors, 5-level domicile, POS/ERP/Accounting/HRD),
 * license activation, expiry & client rights, WhatsApp integration, printer thermal, and billing.
 */
export function generateWacrmClientMultiAgentReply(
  userMessage: string,
  context?: ClientLiveContext,
  agents?: PublisherAiAgentConfig[],
): MultiAgentClientReplyResult {
  const raw = userMessage.trim();
  const q = raw.toLowerCase();
  const caller = context?.clientName?.trim()
    ? `Halo Bapak/Ibu ${context.clientName.trim()}`
    : "Halo Bapak/Ibu";
  const companyTag = context?.companyName?.trim() ? ` (${context.companyName.trim()})` : "";
  const greeting = `${caller}${companyTag}, `;
  const statusBlock = buildClientStatusBlock(context);

  const resolveAgentName = (id: PublisherAiAgentId, fallback: string) =>
    agents?.find((a) => a.id === id)?.name || fallback;

  // 0. STRICT CREDENTIAL / HUMAN-AUTHORITY GATE (CHECKED FIRST!)
  // Only genuinely important & highly credential matters pause for Human Admin decision.
  const credentialGate = evaluatePublisherCredentialDecision(raw);
  if (credentialGate.required) {
    return {
      agentId: "ai_retention",
      agentName: resolveAgentName("ai_retention", "Damar AI · Credential & Authority Guard"),
      intent: "credential_human_decision",
      confidence: 0.98,
      reply: [
        `${greeting}permintaan Anda termasuk kategori **Keputusan Kredensial / Otoritas Khusus (${credentialGate.label})** sehingga Multi-Agent AI tidak mengambil keputusan sepihak demi melindungi keamanan akun dan hak resmi Anda.`,
        statusBlock || null,
        `🔐 **Alasan Eskalasi:** ${credentialGate.reason}`,
        "Pesan Anda sudah otomatis masuk ke **Antrean Prioritas Keputusan Kredensial Admin Publisher HQ** untuk segera diputuskan dan dikonfirmasi langsung ke Anda. Untuk pertanyaan teknis atau operasional lainnya, Multi-Agent AI 24/7 tetap siap membantu instan!",
      ]
        .filter(Boolean)
        .join("\n\n"),
      suggestedEdition: context?.editionId ?? null,
      needsHumanEscalation: true,
      escalationCategory: credentialGate.category,
      escalationReason: credentialGate.reason,
      quickReplies: [
        "Cek status lisensi saya",
        "Panduan instalasi APK v5.3.5",
        "Lihat daftar hak klien resmi",
      ],
      knowledgeTopics: ["credential_gate", "human_authority", "security"],
    };
  }

  const isExplicitPaymentQuery =
    q.includes("bayar") ||
    q.includes("transfer") ||
    q.includes("qris") ||
    q.includes("invoice") ||
    q.includes("tagihan");

  // 1. CEK STATUS LISENSI, TANGGAL KADALUARSA, PERUBAHAN & HAK KLIEN
  if (
    !isExplicitPaymentQuery &&
    (q.includes("kadaluarsa") ||
      q.includes("expired") ||
      q.includes("masa aktif") ||
      q.includes("habis kapan") ||
      q.includes("berakhir") ||
      q.includes("hak klien") ||
      q.includes("hak saya") ||
      q.includes("status akun") ||
      q.includes("status lisensi") ||
      q.includes("perpanjang") ||
      q.includes("renewal") ||
      q.includes("cabut") ||
      q.includes("suspend"))
  ) {
    const rightsBlock = [
      "🛡️ **Hak Resmi Klien WACRM Commercial OS v5.3.5:**",
      "1. **Kepemilikan Data 100% Milik Klien** (isolasi ketat PostgreSQL Neon RLS per tenant, dapat diekspor CSV/Cetak kapan saja).",
      "2. **Notifikasi Proaktif WhatsApp** untuk peringatan kadaluarsa H-14, H-7, H-3, H-1, setiap perubahan status lisensi/edisi, serta konfirmasi perubahan data profil.",
      "3. **Masa Tenggang (Grace Period)** saat mendekati/melewati tanggal kadaluarsa agar data bisnis tetap aman tidak terhapus.",
      "4. **Pendampingan Multi-Agent AI 24/7 + SLA Support Publisher HQ** untuk instalasi, pengisian form, dan pembaruan fitur.",
    ].join("\n");

    return {
      agentId: "ai_retention",
      agentName: resolveAgentName("ai_retention", "Damar AI · Client Rights & Renewal Guardian"),
      intent: "client_rights_and_expiry",
      confidence: 0.97,
      reply: [
        `${greeting}berikut informasi terbaru mengenai masa aktif lisensi & hak resmi klien Anda:`,
        statusBlock ||
          "ℹ️ Untuk melihat tanggal kadaluarsa persis akun Anda secara otomatis, pastikan Anda chat menggunakan email/nomor WhatsApp yang terdaftar di WACRM.",
        rightsBlock,
        "Jika ingin **memperpanjang masa aktif** atau **upgrade paket** hari ini, cukup balas dengan **\"PERPANJANG\"** atau sebutkan edisi tujuan (Pro / Enterprise / Sovereign).",
      ].join("\n\n"),
      suggestedEdition: context?.editionId ?? "pro",
      needsHumanEscalation: q.includes("komplain") || q.includes("refund"),
      quickReplies: [
        "Cara perpanjang lisensi",
        "Ubah data profil perusahaan",
        "Lihat daftar 4 edisi WACRM",
      ],
      knowledgeTopics: ["expiry", "client_rights", "renewal", "grace_period"],
    };
  }

  // 2. PANDUAN PENGISIAN FORM YANG BENAR (PENDAFTARAN, 12x54 SEKTOR, DOMISILI, PRODUK, PROFIL, HRD, AKUNTANSI)
  if (
    q.includes("form") ||
    q.includes("formulir") ||
    q.includes("isi data") ||
    q.includes("cara isi") ||
    q.includes("pengisian") ||
    q.includes("kolom") ||
    q.includes("bidang usaha") ||
    q.includes("sub sektor") ||
    q.includes("subsektor") ||
    q.includes("domisili") ||
    q.includes("desa") ||
    q.includes("npwp") ||
    q.includes("ubah profil") ||
    q.includes("edit profil") ||
    q.includes("tambah produk") ||
    q.includes("input produk") ||
    q.includes("sku")
  ) {
    const isProductForm = q.includes("produk") || q.includes("sku") || q.includes("stok") || q.includes("katalog");
    const isProfileChange = q.includes("ubah profil") || q.includes("edit profil") || q.includes("perubahan data");

    const guide = isProductForm
      ? [
          "📦 **Panduan Pengisian Form Master Produk / SKU yang Benar di WACRM:**",
          "1. **Kode SKU / Barcode:** Gunakan kode unik tanpa spasi (contoh: `KOP-ARAB-250G` atau scan langsung barcode kemasan dengan kamera belakang).",
          "2. **Nama Produk & Kategori:** Tulis jelas + pilih kategori sesuai Template Bidang Usaha Anda.",
          "3. **Satuan (Unit):** Pilih satuan terkecil penjualan (`pcs`, `kg`, `box`, `jam`, `m2`, `paket`, dll).",
          "4. **Harga Beli (HPP) & Harga Jual:** Isi angka polos tanpa titik/Rp (contoh: `15000` dan `25000`) agar perhitungan laba kotor, FIFO, dan jurnal PSAK otomatis akurat!",
          "5. **Stok Awal & Minimum Stok:** Isi stok fisik saat ini + batas minimum (misal `5`) agar alarm restock otomatis aktif.",
        ].join("\n")
      : isProfileChange
        ? [
            "✏️ **Panduan Perubahan Data Profil Bisnis (Tersinkron Otomatis ke Publisher HQ):**",
            "1. Buka menu **Master Data → Profil Usaha / Pengaturan Toko** di aplikasi WACRM.",
            "2. Perbarui data yang berubah (Nama Usaha, Alamat, No. WhatsApp, Desa/Kecamatan/Kabupaten/Provinsi, NPWP, atau Bidang Usaha).",
            "3. Klik **Simpan & Sinkronkan** — perubahan langsung tercatat di **M03 Log Perubahan Data Pelanggan Publisher HQ** (perbandingan *Sebelum → Sesudah*).",
            "4. Setelah diverifikasi Publisher HQ, **Damar AI otomatis mengirim konfirmasi resmi ke WhatsApp Anda** sebagai bukti perlindungan hak klien.",
          ].join("\n")
        : [
            "📝 **Panduan Pengisian Formulir Pendaftaran & Master Data WACRM yang Benar:**",
            "1. **Nama Lengkap PIC:** Tulis nama pemilik/penanggung jawab asli (bukan singkatan angka).",
            "2. **Nama Perusahaan / Usaha:** Tulis nama resmi usaha/toko/instansi (contoh: `CV Sumber Berkah Mandiri` atau `Toko Tani Makmur`).",
            "3. **Email Aktif:** Gunakan email aktif yang valid (contoh: `owner@usahaanda.com`) — email ini menjadi kunci login, sinkronisasi cloud, dan aktivasi License Key.",
            "4. **No. WhatsApp Aktif:** Awali dengan `08...` atau `628...` tanpa spasi/tanda baca aneh (contoh: `081234567890`) agar notifikasi lisensi, kadaluarsa, & bantuan AI langsung masuk ke WA Anda.",
            "5. **Domisili Lengkap 5 Tingkat:** Isi urut **Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan → Dusun/Alamat Jalan** agar akurat untuk pemetaan layanan & program ekonomi daerah.",
            "6. **Bidang Usaha (12 Sektor × 54 Sub-Sektor):** Pilih **Sektor Induk** dulu (misal *Ritel & Grosir*, *Kuliner/F&B*, *Konstruksi & Interior*, *Jasa Profesional*, *Pertanian/BUMDes*, dll), lalu pilih **Sub-Sektor Spesifik (`TPL-*`)** agar sistem otomatis menyiapkan kategori produk, satuan, dan piranti kerja yang pas!",
            "7. **Password:** Minimal 8 karakter (kombinasi huruf & angka) untuk pendaftaran akun baru.",
          ].join("\n");

    return {
      agentId: "ai_concierge",
      agentName: resolveAgentName("ai_concierge", "Nadia AI · WACRM Form & Frontline Guide 24/7"),
      intent: isProductForm ? "form_guide_product" : isProfileChange ? "form_guide_profile_change" : "form_guide_registration",
      confidence: 0.96,
      reply: [
        `${greeting}berikut panduan langkah demi langkah pengisian formulir yang benar agar data langsung terverifikasi tanpa error:`,
        guide,
        "⚠️ **Kesalahan paling sering dihindari:** email typo/ada spasi, nomor WA tidak aktif, atau belum memilih Sub-Sektor Bidang Usaha. Jika muncul pesan error spesifik di layar, kirimkan teks error-nya di sini — saya bantu perbaiki langsung!",
      ].join("\n\n"),
      suggestedEdition: null,
      needsHumanEscalation: false,
      quickReplies: [
        "Cara install Android APK v5.3.5",
        "Cara aktivasi License Key",
        "Cara input produk & stok FIFO",
      ],
      knowledgeTopics: ["form_filling", "registration", "12x54_sectors", "domicile", "profile_sync"],
    };
  }

  // 3. PETUNJUK INSTALASI ANDROID APK v5.3.5, WINDOWS INSTALLER, WEB PWA, KAMERA, MIKROFON, PRINTER & LICENSE KEY
  if (
    q.includes("install") ||
    q.includes("instal") ||
    q.includes("apk") ||
    q.includes("android") ||
    q.includes("download") ||
    q.includes("unduh") ||
    q.includes("windows") ||
    q.includes("desktop") ||
    q.includes("kamera") ||
    q.includes("mikrofon") ||
    q.includes("izin") ||
    q.includes("printer") ||
    q.includes("thermal") ||
    q.includes("bluetooth") ||
    q.includes("lisensi") ||
    q.includes("license") ||
    q.includes("aktivasi") ||
    q.includes("key")
  ) {
    const isApk = q.includes("apk") || q.includes("android") || q.includes("download") || q.includes("unduh");
    const isPrinter = q.includes("printer") || q.includes("thermal") || q.includes("bluetooth") || q.includes("struk");
    const isLicenseKey = q.includes("key") || q.includes("aktivasi") || q.includes("lisensi") || q.includes("license");

    const techGuide = isApk
      ? [
          "📱 **Panduan Instalasi Android APK WACRM v5.3.5 (Resmi & Terverifikasi v1/v2/v3):**",
          "1. **WAJIB buka lewat Google Chrome** (JANGAN buka tautan langsung dari browser bawaan dalam WhatsApp karena sering memotong unduhan).",
          "2. Buka halaman installer resmi `/android` lalu tekan **Unduh WACRM Android APK v5.3.5** (ukuran ±1,98 MB, pastikan unduhan selesai 100%).",
          "3. Buka file `wacrm-v5.3.5.apk` dari folder **Download / File Manager**.",
          "4. Jika muncul peringatan keamanan, klik **Pengaturan (Settings) → Aktifkan 'Izinkan dari sumber ini' (Install Unknown Apps)** untuk Chrome/File Manager, lalu tekan **Install**.",
          "5. Jika Google Play Protect menanyakan konfirmasi, pilih **Tetap Install / Install Anyway** (APK sudah ditandatangani resmi v1/v2/v3).",
          "6. Saat pertama dibuka, klik **Izinkan (Allow)** untuk **Kamera (Scan QR/Barcode)**, **Mikrofon (Asisten Suara AI)**, dan **Bluetooth/Perangkat Terdekat (Printer Thermal)**.",
        ].join("\n")
      : isPrinter
        ? [
            "🖨️ **Panduan Koneksi Printer Thermal 58mm / 80mm di WACRM:**",
            "1. Nyalakan printer thermal Bluetooth dan pastikan kertas terpasang dengan benar.",
            "2. Di **Android APK**: masuk Pengaturan Bluetooth HP → Pair printer Anda (PIN standar biasanya `0000` atau `1234`), lalu buka menu **Kasir POS → Pengaturan Printer** dan pilih ukuran **58mm** atau **80mm**.",
            "3. Di **Windows / Web Chrome**: sambungkan printer via USB atau Bluetooth, klik **Cetak Struk** di POS, pilih printer thermal, set Margin ke **None**, lalu aktifkan cetak otomatis.",
          ].join("\n")
        : isLicenseKey
          ? [
              "🔑 **Panduan Aktivasi License Key Kriptografi WACRM:**",
              "1. Login ke aplikasi WACRM menggunakan **email yang persis sama** dengan data di Publisher HQ.",
              "2. Buka menu **Edisi & Lisensi (Commercial Activation Console)** di sidebar aplikasi.",
              "3. Tempelkan (Copy-Paste tanpa spasi tambahan) kode lisensi Anda (format: `WACRM-PRO-...`, `WACRM-ENT-...`, atau `WACRM-SOV-...`).",
              "4. Klik **Verifikasi & Aktifkan Lisensi** — seluruh fitur sesuai edisi (QR FIFO, Multi-Agent AI, HRD, Akuntansi PSAK, Template Sektor) langsung terbuka otomatis!",
              statusBlock ? `\n${statusBlock}` : null,
            ]
              .filter(Boolean)
              .join("\n")
          : [
              "💻 **Panduan Instalasi Lengkap WACRM v5.3.5 (Android, Windows & Web):**",
              "• **Android Native APK v5.3.5:** Unduh lewat Google Chrome di halaman `/android` → izinkan *Install Unknown Apps* → saat dibuka langsung izinkan Kamera QR, Mikrofon AI & Bluetooth Printer.",
              "• **Windows 10/11 Offline Installer:** Jalankan installer resmi Windows — izin Kamera, Mikrofon & Notifikasi otomatis aktif tanpa perlu mencari ikon gembok browser.",
              "• **Web Browser / PWA:** Buka langsung di Chrome/Edge modern, klik ikon **Install App (+)** di bilah alamat untuk memasang ke layar utama.",
              "• **Kendala Kamera/Mikrofon di Browser:** Pastikan URL memakai `https://`, klik ikon pengaturan situs di kiri bilah alamat Chrome, lalu set **Kamera = Allow** & **Mikrofon = Allow**, kemudian refresh halaman.",
            ].join("\n");

    return {
      agentId: "ai_onboarding",
      agentName: resolveAgentName("ai_onboarding", "Sinta AI · Technical Onboarding Engineer"),
      intent: isApk ? "install_android_apk" : isPrinter ? "printer_setup" : isLicenseKey ? "license_activation" : "technical_onboarding",
      confidence: 0.96,
      reply: [
        `${greeting}saya siap memandu teknis instalasi dan aktivasi perangkat Anda sampai 100% berjalan lancar:`,
        techGuide,
        "Bila muncul kendala di salah satu langkah di atas (misal perangkat Android versi tertentu atau merek printer), sebutkan merek/tipe perangkat Anda di sini!",
      ].join("\n\n"),
      suggestedEdition: "pro",
      needsHumanEscalation: false,
      quickReplies: [
        "Cara isi form yang benar",
        "Cara koneksi WhatsApp Bisnis",
        "Cek status & kadaluarsa lisensi saya",
      ],
      knowledgeTopics: ["android_apk_v535", "windows_installer", "permissions", "printer_thermal", "license_key"],
    };
  }

  // 4. LOGIN, LUPA PASSWORD, SINKRONISASI CLOUD & WHATSAPP CONNECTION
  if (
    q.includes("login") ||
    q.includes("masuk") ||
    q.includes("password") ||
    q.includes("sandi") ||
    q.includes("lupa") ||
    q.includes("whatsapp") ||
    q.includes("konek wa") ||
    q.includes("meta") ||
    q.includes("evolution") ||
    q.includes("webhook")
  ) {
    const isWaSetup = q.includes("whatsapp") || q.includes("konek wa") || q.includes("meta") || q.includes("evolution") || q.includes("webhook");
    return {
      agentId: "ai_onboarding",
      agentName: resolveAgentName("ai_onboarding", "Sinta AI · Technical Onboarding Engineer"),
      intent: isWaSetup ? "whatsapp_channel_setup" : "auth_login_help",
      confidence: 0.94,
      reply: isWaSetup
        ? [
            `${greeting}berikut panduan menghubungkan saluran WhatsApp di WACRM:`,
            "💬 **Opsi 1 — Meta WhatsApp Cloud API Resmi (Direkomendasikan Enterprise):**\n1. Siapkan *Phone Number ID*, *Permanent Access Token*, dan *Verify Token* dari Meta for Developers.\n2. Masuk ke menu **Saluran WhatsApp (Channels)** di WACRM, masukkan kredensial, lalu tempelkan URL Webhook resmi.\n3. Seluruh pesan masuk otomatis dijawab AI dan tercatat di Omnichannel Inbox.",
            "⚡ **Opsi 2 — Evolution API (Self-Hosted):**\n1. Masukkan *Base URL HTTPS*, *API Key*, dan *Instance Name* di pengaturan koneksi Evolution.\n2. Aktifkan webhook `messages.upsert` agar chat pelanggan langsung ditangani Multi-Agent AI 24/7.",
          ].join("\n\n")
        : [
            `${greeting}bila mengalami kendala masuk akun / lupa kata sandi di WACRM:`,
            "🔐 **Solusi Cepat Login & Reset Kata Sandi:**\n1. Pastikan email yang diketik sama persis dengan saat mendaftar (tanpa spasi di depan/belakang).\n2. Jika lupa password, klik **\"Lupa Kata Sandi?\"** pada halaman Login (`/sign-in`) untuk mereset kata sandi secara aman.\n3. Seluruh data bisnis Anda tersimpan di server cloud **Neon PostgreSQL**, sehingga login dari HP Android maupun Laptop Windows otomatis memuat data terbaru Anda.",
          ].join("\n\n"),
      suggestedEdition: null,
      needsHumanEscalation: false,
      quickReplies: ["Cara install Android APK v5.3.5", "Cek masa aktif lisensi saya", "Hubungkan dengan Admin HQ"],
      knowledgeTopics: isWaSetup ? ["whatsapp_cloud_api", "evolution_api", "webhook"] : ["login", "forgot_password", "cloud_sync"],
    };
  }

  // 5. HARGA, PAKET, UPGRADE, TAGIHAN & PEMBAYARAN
  if (
    q.includes("harga") ||
    q.includes("biaya") ||
    q.includes("paket") ||
    q.includes("tarif") ||
    q.includes("gratis") ||
    q.includes("trial") ||
    q.includes("bayar") ||
    q.includes("transfer") ||
    q.includes("qris") ||
    q.includes("invoice") ||
    q.includes("tagihan") ||
    q.includes("upgrade")
  ) {
    const isPayment = q.includes("bayar") || q.includes("transfer") || q.includes("qris") || q.includes("invoice") || q.includes("tagihan");
    return {
      agentId: isPayment ? "ai_followup" : "ai_qualifier",
      agentName: isPayment
        ? resolveAgentName("ai_followup", "Raka AI · Follow-Up & Billing Specialist")
        : resolveAgentName("ai_qualifier", "Bima AI · BANT Deal Qualifier"),
      intent: isPayment ? "billing_and_payment" : "pricing_inquiry",
      confidence: 0.96,
      reply: isPayment
        ? [
            `${greeting}untuk pembayaran perpanjangan/upgrade lisensi WACRM Commercial OS:`,
            statusBlock || null,
            "💳 **Prosedur Pembayaran Resmi Publisher HQ:**\n1. Pilih paket tujuan (Growth Pro Rp 249.000/bln, Enterprise AI Rp 699.000/bln, atau Sovereign Corporate Rp 1.950.000/bln — tersedia diskon paket tahunan).\n2. Pembayaran melalui **Transfer Bank Resmi / QRIS PT WACRM Digital Nusantara** sesuai nomor invoice.\n3. Setelah konfirmasi pembayaran diterima, Publisher HQ langsung menerbitkan/memperpanjang **License Key aktif** dan **Damar AI mengirim bukti aktivasi resmi ke WhatsApp Anda**.",
          ]
            .filter(Boolean)
            .join("\n\n")
        : [
            `${greeting}berikut struktur 4 Edisi Komersial WACRM v5.3.5:`,
            "1. **Starter UMKM — Rp 0 (Gratis Selamanya):** CRM Omnichannel, Kasir POS COD & ERP Gudang dasar (2 Agen AI).\n2. **Growth Pro — Rp 249.000/bln (Rp 2.490.000/thn · Trial 14 Hari):** Tambah Scanner QR Kamera Belakang FIFO, 6 Agen AI & Laporan Penjualan.\n3. **Enterprise AI Suite — Rp 699.000/bln (Rp 6.990.000/thn · Trial 7 Hari):** 9 Agen AI Otomatis, Rekomendasi Produk AI, Auto-Bundling & Pembukuan Operasional.\n4. **Sovereign Corporate — Rp 1.950.000/bln (Rp 18.900.000/thn · Unlimited Kursi & Cabang):** Full Corporate OS — Akuntansi PSAK/SPT, HRD & Payroll CRUD+Print, ERP Multi-Cabang, Template AI Bidang Usaha & Strategi Marketing Enterprise.",
            "Berapa jumlah tim & bidang usaha Anda saat ini? Saya bantu rekomendasikan paket yang paling hemat dan tepat guna.",
          ].join("\n\n"),
      suggestedEdition: "enterprise",
      needsHumanEscalation: false,
      quickReplies: ["Daftar Starter Gratis", "Coba Trial Growth Pro", "Konsultasi Sovereign"],
      knowledgeTopics: ["pricing", "4_editions", "billing", "upgrade"],
    };
  }

  // 6. AKUNTANSI PSAK, HRD PAYROLL, ERP FIFO, POS COD & TEMPLATE SEKTOR
  if (
    q.includes("psak") ||
    q.includes("akuntansi") ||
    q.includes("jurnal") ||
    q.includes("neraca") ||
    q.includes("hrd") ||
    q.includes("payroll") ||
    q.includes("gaji") ||
    q.includes("pph") ||
    q.includes("bpjs") ||
    q.includes("pos") ||
    q.includes("kasir") ||
    q.includes("cod") ||
    q.includes("erp") ||
    q.includes("fifo") ||
    q.includes("gudang") ||
    q.includes("sovereign") ||
    q.includes("korporat") ||
    q.includes("strategi marketing") ||
    q.includes("template")
  ) {
    return {
      agentId: "ai_retention",
      agentName: resolveAgentName("ai_retention", "Damar AI · Sovereign & Operations Specialist"),
      intent: "modules_erp_accounting_hrd",
      confidence: 0.94,
      reply: [
        `${greeting}seluruh modul operasional bisnis di WACRM Commercial OS v5.3.5 saling terhubung otomatis:`,
        "• **Kasir POS & COD:** Scan barcode/QR kamera belakang, cetak struk thermal 58/80mm, pelacakan kurir COD, dan pemotongan stok otomatis.\n• **ERP Gudang FIFO & Multi-Cabang:** Stok masuk/keluar berbasis FIFO, HPP otomatis, alarm minimum stok, dan Purchase Order pemasok.\n• **Akuntansi Korporat PSAK/SPT (Sovereign):** Jurnal umum double-entry otomatis dari setiap transaksi POS/PO, Buku Besar, Neraca Saldo, Laba Rugi, Neraca, Arus Kas & rekap PPN 11%.\n• **HRD & Payroll (Sovereign):** Data karyawan, absensi, cuti, KPI, BPJS, perhitungan PPh 21 TER & cetak slip gaji resmi.\n• **Template 12 Sektor × 54 Sub-Sektor Usaha:** Kategori produk, satuan khusus, dan piranti kerja otomatis disesuaikan dengan bidang usaha Anda!",
        "Modul mana yang ingin Anda aktifkan atau pelajari langkah penggunaannya terlebih dahulu?",
      ].join("\n\n"),
      suggestedEdition: "sovereign",
      needsHumanEscalation: false,
      quickReplies: ["Panduan isi form produk & stok", "Lihat harga Sovereign Corporate", "Minta aktivasi Template Usaha"],
      knowledgeTopics: ["pos_cod", "erp_fifo", "accounting_psak", "hrd_payroll", "industry_templates"],
    };
  }

  // 7. TROUBLESHOOTING TEKNIS RUTIN — DITANGANI 100% OTONOM OLEH SINTA AI (TANPA MENUNGGU KLIK ADMIN!)
  if (
    q.includes("error") ||
    q.includes("bug") ||
    q.includes("kendala") ||
    q.includes("gagal") ||
    q.includes("tidak bisa") ||
    q.includes("suara") ||
    q.includes("voice") ||
    q.includes("lemot") ||
    q.includes("sinkron")
  ) {
    return {
      agentId: "ai_onboarding",
      agentName: resolveAgentName("ai_onboarding", "Sinta AI · Autonomous Technical Specialist"),
      intent: "autonomous_technical_troubleshooting",
      confidence: 0.95,
      reply: [
        `${greeting}tenang, saya **Sinta AI** langsung membantu menyelesaikan kendala teknis Anda secara otonom:`,
        statusBlock || null,
        "🛠️ **Langkah Perbaikan Cepat WACRM v5.3.5:**\n1. **Muat Ulang & Sinkronisasi Cloud:** Tarik layar ke bawah (atau tekan tombol **Sinkron Cloud**) agar status lisensi, profil, dan data terbaru langsung tertarik dari Neon PostgreSQL.\n2. **Suara AI Companion Tidak Keluar:** Pastikan volume media HP/laptop tidak bisu, lalu klik tombol **Tes Suara** di jendela Asisten Suara (mesin TTS server Indonesia v5.3.5 kini berjalan otomatis tanpa konfigurasi tambahan).\n3. **Gagal Login / Izin Kamera / Printer:** Pastikan aplikasi menggunakan versi terbaru **WACRM APK v5.3.5**, izinkan akses Kamera/Mikrofon/Bluetooth di Pengaturan Android, lalu coba lagi.\n4. **Sinkronisasi WhatsApp / Webhook:** Cek menu **Kanal Omnichannel** dan pastikan nomor/token sudah berstatus *Terhubung*.",
        "Apakah kendala Anda terkait **Suara AI**, **Printer Thermal**, **Login/Sinkronisasi**, atau **WhatsApp Cloud API**? Sebutkan detailnya agar saya pandu langkah demi langkah langsung sekarang!",
      ]
        .filter(Boolean)
        .join("\n\n"),
      suggestedEdition: context?.editionId ?? null,
      needsHumanEscalation: false,
      escalationCategory: null,
      escalationReason: null,
      quickReplies: [
        "Panduan instalasi APK v5.3.5",
        "Panduan Printer Thermal & WhatsApp",
        "Cek status lisensi saya",
      ],
      knowledgeTopics: ["autonomous_troubleshooting", "voice_tts", "sync", "printer"],
    };
  }

  if (
    q.includes("daftar") ||
    q.includes("coba") ||
    q.includes("demo") ||
    q.includes("mulai") ||
    q.includes("beli") ||
    q.includes("langganan")
  ) {
    return {
      agentId: "ai_followup",
      agentName: resolveAgentName("ai_followup", "Raka AI · Follow-Up & Closing Specialist"),
      intent: "registration_intent",
      confidence: 0.94,
      reply: `${greeting}luar biasa! Anda bisa langsung mengisi **Formulir Pendaftaran & Permintaan Akses Resmi** (hanya 30 detik — pastikan email aktif, nomor WhatsApp berawalan 08/628, domisili lengkap, dan pilih Bidang Usaha 12 Sektor × 54 Sub-Sektor).\n\nBegitu Anda klik **Daftar & Aktivasi Sekarang**, data langsung diproses otomatis oleh **WACRM Publisher HQ** dan tautan akses aplikasi + nomor registrasi resmi Anda langsung terbuka di layar.`,
      suggestedEdition: "pro",
      needsHumanEscalation: false,
      quickReplies: ["Panduan isi form yang benar", "Lihat Harga 4 Edisi", "Cara install Android APK"],
      knowledgeTopics: ["registration", "onboarding"],
    };
  }

  // 8. DEFAULT SMART CONCIERGE MENU
  return {
    agentId: "ai_concierge",
    agentName: resolveAgentName("ai_concierge", "Nadia AI · WACRM Support Concierge 24/7"),
    intent: "general_inquiry",
    confidence: 0.85,
    reply: [
      `${greeting}selamat datang di layanan **Auto-Reply Multi-Agent AI 24/7 — WACRM Commercial OS v5.3.5**!`,
      statusBlock || null,
      "Saya dan 4 Agen Spesialis WACRM siap membantu Anda secara otomatis untuk:\n1. 📱 **Petunjuk Instalasi** (Android APK v5.3.5, Windows Installer, Web PWA, Izin Kamera/Mikrofon & Printer Thermal)\n2. 📝 **Panduan Pengisian Form yang Benar** (Pendaftaran, 12×54 Bidang Usaha, Domisili 5 Tingkat, Produk/SKU FIFO & Edit Profil)\n3. 🔑 **Aktivasi License Key, Cek Tanggal Kadaluarsa & Hak Klien**\n4. 💼 **Modul POS, ERP Gudang, WhatsApp AI, Akuntansi PSAK & HRD Payroll**\n\nSilakan ketik pertanyaan Anda atau pilih salah satu topik cepat di bawah ini!",
    ]
      .filter(Boolean)
      .join("\n\n"),
    suggestedEdition: null,
    needsHumanEscalation: false,
    quickReplies: [
      "Cara install Android APK v5.3.5",
      "Panduan isi form yang benar",
      "Cek tanggal kadaluarsa & hak klien",
      "Lihat harga 4 edisi WACRM",
    ],
    knowledgeTopics: ["general_wacrm_v535"],
  };
}

/**
 * Generates official, polite, structured WhatsApp messages for EVERY Client Right & Lifecycle Event.
 * Used automatically by Damar AI (Agent 5) and Raka AI (Agent 3).
 */
export function composeClientRightsWhatsappMessage(params: {
  type: ClientNotificationType;
  clientName: string;
  companyName: string;
  editionId?: EditionId;
  licenseKey?: string | null;
  licenseStatus?: string;
  expiresAt?: string | null;
  daysRemaining?: number | null;
  changedFieldsSummary?: string;
  provisionedSectorName?: string;
  invoiceNumber?: string;
  amountIdr?: number;
  customNote?: string;
}): {
  title: string;
  agentId: PublisherAiAgentId;
  agentName: string;
  message: string;
} {
  const edName = params.editionId ? PUBLISHER_EDITIONS[params.editionId].name : "WACRM Commercial OS";
  const expiryFormatted = formatIndonesianDate(params.expiresAt);
  const name = params.clientName || "Bapak/Ibu";
  const comp = params.companyName || "Perusahaan Anda";

  switch (params.type) {
    case "license_expiry_warning": {
      const days = params.daysRemaining ?? computeDaysUntilExpiry(params.expiresAt) ?? 0;
      const urgencyHeader =
        days <= 0
          ? "🚨 *PEMBERITAHUAN MASA AKTIF LISENSI BERAKHIR*"
          : days <= 1
            ? "⚠️ *PENGINGAT PENTING: LISENSI BERAKHIR BESOK (H-1)*"
            : days <= 3
              ? `⏰ *PENGINGAT H-${days}: LISENSI SEGERA BERAKHIR*`
              : `📅 *PENGINGAT H-${days} MASA AKTIF LISENSI WACRM*`;

      return {
        title: days <= 0 ? `Lisensi Kadaluarsa — ${comp}` : `Pengingat Kadaluarsa H-${days} — ${comp}`,
        agentId: "ai_retention",
        agentName: "Damar AI · Client Rights & Renewal Guardian",
        message: [
          urgencyHeader,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Sebagai bentuk pemenuhan hak informasi klien dari *WACRM Publisher HQ*, kami menginformasikan jadwal masa berlaku lisensi akun Anda:`,
          `• Edisi Aktif: *${edName}*`,
          params.licenseKey ? `• License Key: \`${params.licenseKey}\`` : null,
          `• Tanggal Kadaluarsa: *${expiryFormatted}*`,
          days <= 0
            ? `• Status Saat Ini: *Masa Tenggang (Grace Period)* — data bisnis Anda 100% aman dan tidak dihapus.`
            : `• Sisa Masa Aktif: *${days} hari lagi*`,
          "",
          `Agar operasional WhatsApp AI, Kasir POS, dan ERP ${comp} tetap berjalan tanpa jeda, silakan balas pesan ini dengan *"PERPANJANG"* untuk memproses perpanjangan resmi.`,
          "",
          `_Dikirim otomatis oleh Damar AI · WACRM Publisher HQ_`,
        ]
          .filter((line) => line !== null)
          .join("\n"),
      };
    }

    case "license_status_change": {
      const statusUpper = (params.licenseStatus || "active").toUpperCase();
      return {
        title: `Perubahan Status Lisensi (${statusUpper}) — ${comp}`,
        agentId: "ai_retention",
        agentName: "Damar AI · Client Rights & Renewal Guardian",
        message: [
          `🔑 *PEMBERITAHUAN RESMI PERUBAHAN LISENSI WACRM*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Publisher HQ telah memperbarui status lisensi akun Anda:`,
          `• Edisi Terbaru: *${edName}*`,
          `• Status Lisensi: *${statusUpper}*`,
          params.licenseKey ? `• License Key Aktif: \`${params.licenseKey}\`` : null,
          params.expiresAt ? `• Berlaku s/d: *${expiryFormatted}*` : null,
          params.customNote ? `• Catatan: ${params.customNote}` : null,
          "",
          `Silakan refresh/buka aplikasi WACRM Anda — seluruh hak akses & modul sesuai edisi terbaru otomatis tersinkron ke akun Anda. Jika butuh bantuan aktivasi, balas pesan ini kapan saja (Multi-Agent AI 24/7 siap membantu).`,
          "",
          `_Dikirim otomatis oleh Damar AI · WACRM Publisher HQ_`,
        ]
          .filter((line) => line !== null)
          .join("\n"),
      };
    }

    case "profile_data_change": {
      return {
        title: `Konfirmasi Perubahan Data Profil — ${comp}`,
        agentId: "ai_retention",
        agentName: "Damar AI · Client Rights & Renewal Guardian",
        message: [
          `📝 *PEMBERITAHUAN PERUBAHAN DATA PROFIL KLIEN*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Sebagai bagian dari keamanan akun & hak transparansi data Anda, kami mengonfirmasi bahwa perubahan data profil bisnis Anda telah disetujui dan disinkronkan di Master Data *WACRM Publisher HQ*:`,
          params.changedFieldsSummary
            ? `\n${params.changedFieldsSummary}`
            : `• Status: Profil perusahaan & identitas akun telah diperbarui.`,
          "",
          `Jika perubahan ini benar dilakukan oleh tim Anda, tidak ada tindakan lanjutan yang diperlukan. Bila Anda merasa tidak melakukan perubahan ini, segera balas *"TIDAK KENAL"* untuk pengamanan instan.`,
          "",
          `_Dikirim otomatis oleh Damar AI · WACRM Publisher HQ_`,
        ].join("\n"),
      };
    }

    case "industry_pack_provisioned": {
      return {
        title: `Aktivasi Template Bidang Usaha — ${comp}`,
        agentId: "ai_onboarding",
        agentName: "Sinta AI · Technical Onboarding Engineer",
        message: [
          `🧩 *TEMPLATE BIDANG USAHA & PIRANTI KERJA TELAH AKTIF!*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Kabar baik! Publisher HQ telah mengaktifkan paket *Template Bidang Usaha* khusus untuk akun Anda:`,
          `• Bidang Usaha: *${params.provisionedSectorName || "Template Industri Khusus"}*`,
          `• Edisi: *${edName}*`,
          `• Kategori produk, satuan khusus, alur kerja, dan piranti operasional Anda sudah siap digunakan di aplikasi WACRM.`,
          "",
          `Silakan buka ulang/refresh aplikasi WACRM Anda untuk mulai mengisi produk & transaksi. Balas pesan ini jika ingin dipandu pengisian form yang benar oleh Sinta AI!`,
          "",
          `_Dikirim otomatis oleh Sinta AI · WACRM Publisher HQ_`,
        ].join("\n"),
      };
    }

    case "billing_invoice_notice": {
      return {
        title: `Pemberitahuan Tagihan / Pembayaran ${params.invoiceNumber || ""} — ${comp}`.trim(),
        agentId: "ai_followup",
        agentName: "Raka AI · Follow-Up & Billing Specialist",
        message: [
          `🧾 *PEMBERITAHUAN TAGIHAN & HAK AKSES WACRM*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          params.invoiceNumber ? `• No. Invoice: *${params.invoiceNumber}*` : null,
          params.amountIdr !== undefined ? `• Nilai Tagihan: *Rp ${params.amountIdr.toLocaleString("id-ID")}*` : null,
          `• Edisi: *${edName}*`,
          params.expiresAt ? `• Masa Berlaku Lisensi: *${expiryFormatted}*` : null,
          params.customNote ? `• Status / Keterangan: ${params.customNote}` : null,
          "",
          `Terima kasih atas kepercayaan ${comp} bersama ekosistem WACRM. Balas pesan ini jika memerlukan salinan faktur pajak/PDF atau bantuan teknis.`,
          "",
          `_Dikirim otomatis oleh Raka AI · WACRM Publisher HQ_`,
        ]
          .filter((line) => line !== null)
          .join("\n"),
      };
    }

    case "system_update_notice": {
      return {
        title: `Pembaruan Sistem & Fitur Baru WACRM — ${comp}`,
        agentId: "ai_onboarding",
        agentName: "Sinta AI · Technical Onboarding Engineer",
        message: [
          `🚀 *PEMBARUAN RESMI EKOSISTEM WACRM v5.3.5*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Pembaruan terbaru *WACRM Commercial OS v5.3.5* telah tersedia untuk akun Anda:`,
          params.customNote ||
            `• Peningkatan kecepatan sinkronisasi Cloud Neon\n• Android APK v5.3.5 resmi terverifikasi v1/v2/v3\n• Layanan Auto-Reply Multi-Agent AI 24/7 untuk panduan instalasi & pengisian form`,
          "",
          `Balas pesan ini dengan *"PANDUAN"* jika ingin dibantu update APK Android atau instalasi terbaru.`,
          "",
          `_Dikirim otomatis oleh Sinta AI · WACRM Publisher HQ_`,
        ].join("\n"),
      };
    }

    case "client_rights_welcome":
    default: {
      return {
        title: `Ringkasan Hak Klien & Panduan Mulai Cepat — ${comp}`,
        agentId: "ai_concierge",
        agentName: "Nadia AI · WACRM Support Concierge 24/7",
        message: [
          `🛡️ *SELAMAT DATANG & RINGKASAN HAK KLIEN RESMI WACRM*`,
          "",
          `Halo Bapak/Ibu *${name}* (*${comp}*),`,
          "",
          `Berikut ringkasan akun & hak resmi Anda sebagai klien *WACRM Commercial OS v5.3.5*:`,
          `• Edisi Aktif: *${edName}* (${(params.licenseStatus || "active").toUpperCase()})`,
          params.licenseKey ? `• License Key: \`${params.licenseKey}\`` : null,
          params.expiresAt ? `• Tanggal Kadaluarsa: *${expiryFormatted}*` : null,
          "",
          `✅ *Hak Klien Anda:*`,
          `1. Data bisnis 100% milik Anda (terisolasi aman & bisa ekspor/cetak kapan saja).`,
          `2. Notifikasi WA otomatis untuk pengingat kadaluarsa, perubahan profil, & update lisensi.`,
          `3. Bantuan Multi-Agent AI 24/7 untuk panduan instalasi Android APK/Windows dan pengisian formulir yang benar.`,
          "",
          `Butuh bantuan sekarang? Balas langsung pesan ini — Tim Multi-Agent AI kami membalas otomatis 24/7!`,
          "",
          `_Dikirim otomatis oleh Nadia AI · WACRM Publisher HQ_`,
        ]
          .filter((line) => line !== null)
          .join("\n"),
      };
    }
  }
}

/**
 * Scans all tenants & licenses in Publisher HQ to find every client whose license
 * needs an expiry notification (H-14, H-7, H-3, H-1, or already Expired/Grace Period).
 */
export function scanClientExpiryAlerts(
  tenants: TenantCustomerRecord[],
  licenses: LicenseRecord[],
  existingLogs: ClientWhatsappNotificationLog[] = [],
  nowMs = Date.now(),
): ExpiryAlertCandidate[] {
  const tenantById = new Map(tenants.map((t) => [t.id, t]));
  const sentDedupeKeys = new Set(existingLogs.map((l) => l.dedupeKey).filter(Boolean));
  const todayStamp = new Date(nowMs).toISOString().slice(0, 10);
  const candidates: ExpiryAlertCandidate[] = [];

  for (const lic of licenses) {
    if (lic.status === "revoked") continue;
    const tenant = tenantById.get(lic.tenantId);
    if (!tenant) continue;
    const days = computeDaysUntilExpiry(lic.expiresAt, nowMs);
    if (days === null || days > 14) continue;

    const urgency: ExpiryAlertCandidate["urgency"] =
      days <= 0
        ? "expired"
        : days <= 1
          ? "critical_1d"
          : days <= 3
            ? "urgent_3d"
            : days <= 7
              ? "warning_7d"
              : "reminder_14d";

    const dedupeKey = `expiry:${lic.id}:${urgency}:${todayStamp}`;
    if (sentDedupeKeys.has(dedupeKey)) continue;

    const composed = composeClientRightsWhatsappMessage({
      type: "license_expiry_warning",
      clientName: tenant.picName || tenant.companyName,
      companyName: tenant.companyName,
      editionId: lic.editionId,
      licenseKey: lic.licenseKey,
      licenseStatus: lic.status,
      expiresAt: lic.expiresAt,
      daysRemaining: days,
    });

    candidates.push({
      tenantId: tenant.id,
      licenseId: lic.id,
      clientName: tenant.picName || tenant.companyName,
      companyName: tenant.companyName,
      email: tenant.picEmail,
      whatsapp: tenant.picWhatsapp,
      editionId: lic.editionId,
      licenseKey: lic.licenseKey,
      licenseStatus: lic.status,
      expiresAt: lic.expiresAt,
      daysRemaining: days,
      urgency,
      dedupeKey,
      suggestedMessage: composed.message,
    });
  }

  return candidates.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * Helper to construct ClientLiveContext from Publisher HQ state for a given tenant or email/phone.
 */
export function resolveClientLiveContextFromState(
  tenants: TenantCustomerRecord[],
  licenses: LicenseRecord[],
  invoices: SubscriptionInvoiceRecord[],
  match: { tenantId?: string; email?: string; whatsapp?: string },
): ClientLiveContext | undefined {
  const cleanEmail = match.email?.trim().toLowerCase() || "";
  const cleanPhone = normalizeWhatsappNumber(match.whatsapp || "");

  const tenant = tenants.find(
    (t) =>
      (match.tenantId && t.id === match.tenantId) ||
      (cleanEmail && t.picEmail.trim().toLowerCase() === cleanEmail) ||
      (cleanPhone && normalizeWhatsappNumber(t.picWhatsapp) === cleanPhone),
  );
  if (!tenant) return undefined;

  const lic = licenses.find((l) => l.tenantId === tenant.id);
  const unpaid = invoices.filter(
    (inv) => inv.tenantId === tenant.id && (inv.status === "issued" || inv.status === "overdue"),
  );

  return {
    tenantId: tenant.id,
    clientName: tenant.picName,
    companyName: tenant.companyName,
    email: tenant.picEmail,
    whatsapp: tenant.picWhatsapp,
    city: tenant.city,
    editionId: lic?.editionId ?? "starter",
    licenseStatus: lic?.status ?? tenant.status,
    licenseKey: lic?.licenseKey ?? null,
    expiresAt: lic?.expiresAt ?? null,
    maxSeats: lic?.maxSeats,
    maxBranches: lic?.maxBranches,
    maxAiAgents: lic?.maxAiAgents,
    businessSubSectorName: tenant.businessSubSectorName || tenant.industry,
    unpaidInvoiceCount: unpaid.length,
    unpaidInvoiceTotalIdr: unpaid.reduce((s, i) => s + i.totalIdr, 0),
  };
}

export function buildNotificationLogEntry(input: {
  tenantId: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  type: ClientNotificationType;
  title: string;
  message: string;
  agentId: PublisherAiAgentId;
  agentName: string;
  deliveryMode: ClientWhatsappNotificationLog["deliveryMode"];
  deliveryStatus: ClientWhatsappNotificationLog["deliveryStatus"];
  externalMessageId?: string | null;
  errorDetail?: string | null;
  dedupeKey?: string;
}): ClientWhatsappNotificationLog {
  return {
    id: `wanotif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...input,
    whatsappUrl: buildWhatsappDeepLink(input.whatsapp, input.message),
    createdAt: new Date().toISOString(),
  };
}
