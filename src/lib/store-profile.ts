import {
  formatIdr,
  type BusinessModelId,
  type MasterCategoryRecord,
  type MasterCourierRecord,
  type MasterPaymentAccountRecord,
  type MasterUnitRecord,
  type StoreBusinessProfile,
} from "@/lib/crm-types";
import {
  BUSINESS_CONTEXT_PROFILES,
  isUntouchedLegacyRetailCategories,
  isUntouchedLegacyRetailCouriers,
  isUntouchedLegacyRetailUnits,
} from "@/lib/business-context-engine";
import {
  scrubDemoPaymentAccounts,
  scrubDemoStoreProfile,
  type CleanUserHint,
} from "@/lib/demo-data-cleaner";
import { sanitizeImageUrl, sanitizePhoneDigits } from "@/lib/security";

export type SimpleSocialPlatform = "whatsapp" | "instagram" | "facebook" | "tiktok" | "youtube";

export interface NormalizedSocialAccount {
  platform: SimpleSocialPlatform;
  raw: string;
  handle: string;
  url: string | null;
  connected: boolean;
}

/**
 * Accepts ANY beginner-friendly input for social media accounts:
 * - "@tokoberkah" or "tokoberkah" or "https://instagram.com/tokoberkah"
 * - "081234567890" or "+62 812-3456-7890" for WhatsApp
 * Strips unsafe characters / javascript: protocols and outputs a clean handle + safe HTTPS URL.
 */
export function normalizeSocialChannelAccount(
  platform: SimpleSocialPlatform,
  rawInput?: string | null,
): NormalizedSocialAccount {
  const raw = (rawInput ?? "").trim();
  if (!raw) {
    return { platform, raw: "", handle: "", url: null, connected: false };
  }

  // Block dangerous schemes immediately
  if (/^\s*(?:javascript|data|vbscript|file):/i.test(raw)) {
    return { platform, raw: "", handle: "", url: null, connected: false };
  }

  if (platform === "whatsapp") {
    let digits = sanitizePhoneDigits(raw);
    if (digits.startsWith("0")) {
      digits = `62${digits.slice(1)}`;
    }
    if (digits.length < 8) {
      return { platform, raw, handle: "", url: null, connected: false };
    }
    return {
      platform,
      raw,
      handle: `+${digits}`,
      url: `https://wa.me/${digits}`,
      connected: true,
    };
  }

  // Extract clean slug / username from URL or raw handle
  let slug = raw
    .replace(/^https?:\/\/(?:www\.|m\.)?/i, "")
    .replace(/^(?:instagram\.com|instagr\.am|facebook\.com|fb\.com|tiktok\.com|youtube\.com|youtu\.be)\//i, "")
    .replace(/^@+/, "")
    .split(/[?#]/)[0]
    .replace(/\/+$/, "")
    .replace(/[^a-zA-Z0-9._-]/g, "");

  if (!slug) {
    return { platform, raw, handle: "", url: null, connected: false };
  }

  slug = slug.slice(0, 64);

  if (platform === "instagram") {
    return { platform, raw, handle: `@${slug}`, url: `https://instagram.com/${slug}`, connected: true };
  }
  if (platform === "facebook") {
    return { platform, raw, handle: slug, url: `https://facebook.com/${slug}`, connected: true };
  }
  if (platform === "tiktok") {
    return { platform, raw, handle: `@${slug}`, url: `https://tiktok.com/@${slug}`, connected: true };
  }
  return { platform, raw, handle: `@${slug}`, url: `https://youtube.com/@${slug}`, connected: true };
}

const PROFILE_STORAGE_PREFIX = "wacrm_store_profile_v3_";
const MASTER_STORAGE_PREFIX = "wacrm_master_data_v3_";
const PRODUCT_IMAGES_PREFIX = "wacrm_product_images_v42_";

export interface LocalMasterDataState {
  categories: MasterCategoryRecord[];
  units: MasterUnitRecord[];
  couriers: MasterCourierRecord[];
  paymentAccounts: MasterPaymentAccountRecord[];
}

function readCommercialSessionHint(): CleanUserHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("wacrm_commercial_session_v42");
    if (!raw) return null;
    return JSON.parse(raw) as CleanUserHint;
  } catch {
    return null;
  }
}

export function getDefaultStoreProfile(workspaceName?: string): StoreBusinessProfile {
  const hint = readCommercialSessionHint();
  const rawName = workspaceName?.trim() || hint?.businessName?.trim() || "";
  const cleanName =
    rawName &&
    !/^wacrm(\s+(ai|demo))?\s*enterprise$/i.test(rawName) &&
    rawName.toLowerCase() !== "toko berkah nusantara"
      ? rawName
      : "";
  return {
    businessName: cleanName,
    businessTagline: "",
    phone: hint?.phone?.trim() || "",
    email: hint?.email?.trim() || "",
    address: hint?.address?.trim() || "",
    city: hint?.kabupaten?.trim() || hint?.city?.trim() || "",
    villageName: hint?.villageName?.trim() || "",
    dusun: hint?.dusun?.trim() || "",
    kecamatan: hint?.kecamatan?.trim() || "",
    kabupaten: hint?.kabupaten?.trim() || "",
    provinsi: hint?.provinsi?.trim() || "",
    businessSector: hint?.businessSector,
    taxId: "",
    invoiceFooter:
      "Terima kasih atas kepercayaan Anda. Pindai kode QR untuk verifikasi pesanan & pengiriman.",
    defaultCourier: "JNE Reguler",
    socialHandles: {
      whatsapp: hint?.phone?.trim() || "",
      instagram: "",
      facebook: "",
      tiktok: "",
      youtube: "",
      websiteUrl: "",
    },
  };
}

export function loadStoreProfile(tenantId: string, workspaceName?: string): StoreBusinessProfile {
  const fallback = getDefaultStoreProfile(workspaceName);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${tenantId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoreBusinessProfile>;
    const merged: StoreBusinessProfile = {
      ...fallback,
      ...parsed,
      businessName: parsed.businessName?.trim() || fallback.businessName,
    };
    const scrubbed = scrubDemoStoreProfile(merged, readCommercialSessionHint());
    if (scrubbed.changed) {
      saveStoreProfile(tenantId, scrubbed.profile);
    }
    return scrubbed.profile;
  } catch {
    return fallback;
  }
}

export function saveStoreProfile(tenantId: string, profile: StoreBusinessProfile): StoreBusinessProfile {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${tenantId}`, JSON.stringify(profile));
    } catch {
      // ignore quota error
    }
  }
  return profile;
}

const GROUP_BADGE_PALETTE = [
  "#10b981", // emerald
  "#06b6d4", // cyan
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#ec4899", // pink
  "#3b82f6", // blue
  "#14b8a6", // teal
];

/**
 * Menghasilkan kode prefix 3 huruf kapital dari nama Kelompok Barang (misal: "Minuman & Kopi" -> "MNM").
 */
export function deriveGroupCode(name: string, explicitCode?: string): string {
  const manual = (explicitCode ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  if (manual.length >= 2) return manual;
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 3) {
    return `${words[0][0]}${words[1][0]}${words[2][0]}`;
  }
  if (words.length === 2) {
    return `${words[0].slice(0, 2)}${words[1][0]}`.slice(0, 3);
  }
  const single = words[0] ?? "BRG";
  if (single.length <= 3) return single.padEnd(3, "X");
  const consonants = single.slice(1).replace(/[AEIOU]/g, "");
  return `${single[0]}${consonants.slice(0, 2)}`.padEnd(3, single[1] ?? "X").slice(0, 3);
}

export interface NormalizedProductGroup extends MasterCategoryRecord {
  groupCode: string;
  defaultRack: string;
  defaultUnit: string;
  defaultShelfLifeDays: number;
  requiresExpiry: boolean;
  badgeColorHex: string;
}

export function normalizeProductGroup(
  cat: MasterCategoryRecord,
  index = 0,
): NormalizedProductGroup {
  const requiresExpiry =
    typeof cat.requiresExpiry === "boolean"
      ? cat.requiresExpiry
      : (cat.defaultShelfLifeDays ?? 0) > 0;
  const shelfLife =
    typeof cat.defaultShelfLifeDays === "number" && Number.isFinite(cat.defaultShelfLifeDays)
      ? Math.max(0, Math.round(cat.defaultShelfLifeDays))
      : requiresExpiry
        ? 90
        : 0;
  return {
    ...cat,
    groupCode: deriveGroupCode(cat.name, cat.groupCode),
    defaultRack: cat.defaultRack?.trim() || `Rak ${String.fromCharCode(65 + (index % 6))}-1`,
    defaultUnit: cat.defaultUnit?.trim() || "pcs",
    defaultShelfLifeDays: shelfLife,
    requiresExpiry,
    badgeColorHex: cat.badgeColorHex?.trim() || GROUP_BADGE_PALETTE[index % GROUP_BADGE_PALETTE.length],
  };
}

function hydrateCategoryDefaults(
  saved: MasterCategoryRecord[],
  defaults: MasterCategoryRecord[],
): NormalizedProductGroup[] {
  return saved.map((cat, idx) => {
    const match = defaults.find(
      (d) => d.id === cat.id || d.name.toLowerCase() === cat.name.toLowerCase(),
    );
    return normalizeProductGroup(
      {
        ...match,
        ...cat,
        groupCode: cat.groupCode || match?.groupCode,
        defaultRack: cat.defaultRack || match?.defaultRack,
        defaultUnit: cat.defaultUnit || match?.defaultUnit,
        defaultShelfLifeDays:
          typeof cat.defaultShelfLifeDays === "number"
            ? cat.defaultShelfLifeDays
            : match?.defaultShelfLifeDays,
        requiresExpiry:
          typeof cat.requiresExpiry === "boolean"
            ? cat.requiresExpiry
            : match?.requiresExpiry,
        badgeColorHex: cat.badgeColorHex || match?.badgeColorHex,
      },
      idx,
    );
  });
}

export function getDefaultMasterData(businessModel?: BusinessModelId): LocalMasterDataState {
  const retailBase: LocalMasterDataState = {
    categories: [
      {
        id: "cat-1",
        name: "Grosir",
        description: "Paket sembako & grosir untuk reseller/toko",
        groupCode: "GRO",
        defaultRack: "Rak A-1",
        defaultUnit: "karton",
        defaultShelfLifeDays: 180,
        requiresExpiry: true,
        badgeColorHex: "#10b981",
      },
      {
        id: "cat-2",
        name: "Minuman",
        description: "Kopi specialty, matcha, dan bahan minuman kafe",
        groupCode: "MNM",
        defaultRack: "Rak B-1",
        defaultUnit: "pack",
        defaultShelfLifeDays: 90,
        requiresExpiry: true,
        badgeColorHex: "#06b6d4",
      },
      {
        id: "cat-3",
        name: "Skincare & Herbal",
        description: "Produk perawatan, herbal, dan kosmetik dengan kontrol expired FEFO",
        groupCode: "SKC",
        defaultRack: "Rak C-1",
        defaultUnit: "pcs",
        defaultShelfLifeDays: 365,
        requiresExpiry: true,
        badgeColorHex: "#ec4899",
      },
      {
        id: "cat-4",
        name: "Merchandise",
        description: "Tumbler, kemasan, dan perlengkapan branding",
        groupCode: "MRC",
        defaultRack: "Rak D-1",
        defaultUnit: "pcs",
        defaultShelfLifeDays: 0,
        requiresExpiry: false,
        badgeColorHex: "#8b5cf6",
      },
      {
        id: "cat-5",
        name: "Perangkat POS",
        description: "Printer thermal, kertas struk, dan paket kasir",
        groupCode: "POS",
        defaultRack: "Rak E-1",
        defaultUnit: "unit",
        defaultShelfLifeDays: 0,
        requiresExpiry: false,
        badgeColorHex: "#f59e0b",
      },
    ],
    units: [
      { id: "u-1", code: "pcs", name: "Pieces / Buah" },
      { id: "u-2", code: "karton", name: "Karton / Dus Besar" },
      { id: "u-3", code: "kg", name: "Kilogram" },
      { id: "u-4", code: "pack", name: "Pack / Kemasan" },
      { id: "u-5", code: "unit", name: "Unit Perangkat" },
      { id: "u-6", code: "paket", name: "Paket Bundling" },
    ],
    couriers: [
      {
        id: "cur-1",
        code: "JNE",
        name: "JNE Express",
        serviceType: "Reguler, YES & Kargo JTR",
        baseRate: 18000,
        estimatedDays: "1-3 hari",
        isActive: true,
        pickupSchedule: "Senin–Sabtu pukul 14:00 & 17:30 WIB",
        cutoffTime: "16:00 WIB (order lewat pukul 16:00 ikut pickup besok)",
        codSupported: true,
        insuranceSupported: true,
        packagingNotes: "Gratis bubble wrap 2 lapis; barang elektronik/pecah belah wajib packing kayu (+Rp 15.000).",
        claimPolicy: "Klaim barang rusak/hilang maksimal 3x24 jam sejak diterima dengan bukti video unboxing utuh.",
        trackingUrlTemplate: "https://jne.co.id/tracking-package?resi={resi}",
        maxDimensionsCm: "100 x 80 x 80 cm (berat volumetrik P×L×T / 6000)",
        aiShippingNotes: "Pilihan paling stabil untuk pengiriman antarpulau & grosir berat via JTR Kargo minimal 10 kg.",
        serviceTiers: [
          {
            id: "jne-reg",
            serviceName: "JNE Reguler (REG)",
            ratePerKg: 18000,
            minWeightKg: 1,
            maxWeightKg: 30,
            estimatedDays: "2-3 hari kerja",
            coverageZones: "Seluruh Indonesia (Kota & Kabupaten)",
            codSupported: true,
            codFeePct: 2,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "jne-yes",
            serviceName: "JNE YES (Yakin Esok Sampai)",
            ratePerKg: 32000,
            minWeightKg: 1,
            maxWeightKg: 15,
            estimatedDays: "1 hari (Besok Sampai)",
            coverageZones: "Kota Besar Jawa, Bali & Ibu Kota Provinsi",
            codSupported: false,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "jne-jtr",
            serviceName: "JNE Trucking (JTR Kargo Grosir)",
            ratePerKg: 5500,
            minWeightKg: 10,
            maxWeightKg: 200,
            estimatedDays: "4-6 hari kerja",
            coverageZones: "Jawa, Bali & Sumatera (Ekonomis Partai Besar)",
            codSupported: false,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0.4,
          },
        ],
      },
      {
        id: "cur-2",
        code: "JNT",
        name: "J&T Express",
        serviceType: "Ekspres, COD & Kargo",
        baseRate: 17000,
        estimatedDays: "1-3 hari",
        isActive: true,
        pickupSchedule: "Setiap Hari (termasuk Minggu & Tanggal Merah) pukul 15:00 & 19:00 WIB",
        cutoffTime: "17:00 WIB (beroperasi 365 hari tanpa libur)",
        codSupported: true,
        insuranceSupported: true,
        packagingNotes: "Kemasan kardus double wall + segel fragile untuk pengiriman COD agar aman saat transit.",
        claimPolicy: "Penggantian hingga 100% nilai barang (diasuransikan) atau maksimal 10× ongkir tanpa asuransi.",
        trackingUrlTemplate: "https://jet.co.id/track?resi={resi}",
        maxDimensionsCm: "90 x 70 x 70 cm (volumetrik P×L×T / 6000)",
        aiShippingNotes: "Rekomendasi utama untuk pelanggan yang ingin bayar COD (maks Rp 5.000.000) dan butuh kirim di hari Minggu.",
        serviceTiers: [
          {
            id: "jnt-ez",
            serviceName: "J&T EZ Reguler",
            ratePerKg: 17000,
            minWeightKg: 1,
            maxWeightKg: 30,
            estimatedDays: "1-3 hari",
            coverageZones: "Seluruh Indonesia (365 hari aktif)",
            codSupported: true,
            codFeePct: 2.5,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "jnt-super",
            serviceName: "J&T Super (Prioritas SLA)",
            ratePerKg: 29000,
            minWeightKg: 1,
            maxWeightKg: 15,
            estimatedDays: "1-2 hari (Garansi Ongkir)",
            coverageZones: "Jawa, Bali, Makassar, Medan",
            codSupported: true,
            codFeePct: 2.5,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "jnt-cargo",
            serviceName: "J&T Cargo",
            ratePerKg: 6000,
            minWeightKg: 10,
            maxWeightKg: 250,
            estimatedDays: "3-5 hari",
            coverageZones: "Jawa, Bali, Sumatera & Kalimantan",
            codSupported: false,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0.4,
          },
        ],
      },
      {
        id: "cur-3",
        code: "SICEPAT",
        name: "SiCepat Ekspres",
        serviceType: "Hemat HALU & Kargo GOKIL",
        baseRate: 14000,
        estimatedDays: "2-4 hari",
        isActive: true,
        pickupSchedule: "Senin–Sabtu pukul 16:00 WIB",
        cutoffTime: "15:00 WIB",
        codSupported: true,
        insuranceSupported: true,
        packagingNotes: "Disarankan tambahan bubble wrap ekstra untuk kemasan cair/botol/bubuk kopi.",
        claimPolicy: "Klaim maksimal 2x24 jam setelah status delivered dengan foto paket & video unboxing.",
        trackingUrlTemplate: "https://www.sicepat.com/checkAwb/{resi}",
        maxDimensionsCm: "100 x 70 x 70 cm",
        aiShippingNotes: "Pilihan ongkir paling ekonomis untuk pembeli ritel yang sensitif harga (HALU) dan kargo cepat (GOKIL).",
        serviceTiers: [
          {
            id: "sicepat-halu",
            serviceName: "SiCepat HALU (Hemat)",
            ratePerKg: 14000,
            minWeightKg: 1,
            maxWeightKg: 20,
            estimatedDays: "2-4 hari",
            coverageZones: "Jawa, Bali & Sumatera",
            codSupported: true,
            codFeePct: 2,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "sicepat-best",
            serviceName: "SiCepat BEST (Besok Sampai)",
            ratePerKg: 28000,
            minWeightKg: 1,
            maxWeightKg: 15,
            estimatedDays: "1 hari kerja",
            coverageZones: "Kota Besar Jawa & Jabodetabek",
            codSupported: false,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0.5,
          },
          {
            id: "sicepat-gokil",
            serviceName: "SiCepat GOKIL (Kargo Kilat)",
            ratePerKg: 5000,
            minWeightKg: 10,
            maxWeightKg: 150,
            estimatedDays: "3-5 hari",
            coverageZones: "Jawa & Bali",
            codSupported: false,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0.4,
          },
        ],
      },
      {
        id: "cur-4",
        code: "SAMEDAY",
        name: "Kurir Toko Same-Day",
        serviceType: "Antar Langsung Hari Ini",
        baseRate: 12000,
        estimatedDays: "Hari yang sama (2-6 jam)",
        isActive: true,
        pickupSchedule: "Pengiriman langsung kloter 10:00, 14:00 & 17:00 WIB",
        cutoffTime: "16:30 WIB untuk sampai di hari yang sama",
        codSupported: true,
        insuranceSupported: true,
        packagingNotes: "Diantar langsung oleh armada internal toko — aman untuk karton grosir & perangkat POS tanpa risiko lempar paket.",
        claimPolicy: "Garansi 100% tukar langsung di tempat saat serah terima dengan kurir internal toko.",
        trackingUrlTemplate: "",
        maxDimensionsCm: "Muat hingga 50 karton via mobil box toko",
        aiShippingNotes: "Pengiriman langsung oleh armada internal toko untuk area lokal sekitar lokasi usaha.",
        serviceTiers: [
          {
            id: "toko-instant",
            serviceName: "Kurir Toko Instant (2-3 Jam)",
            ratePerKg: 15000,
            minWeightKg: 1,
            maxWeightKg: 50,
            estimatedDays: "2-3 jam setelah konfirmasi",
            coverageZones: "Area Lokal Dalam Kota",
            codSupported: true,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0,
          },
          {
            id: "toko-sameday",
            serviceName: "Kurir Toko Same-Day Flat",
            ratePerKg: 12000,
            minWeightKg: 1,
            maxWeightKg: 500,
            estimatedDays: "Hari yang sama (3-6 jam)",
            coverageZones: "Area Lokal & Sekitarnya",
            codSupported: true,
            codFeePct: 0,
            insuranceAvailable: true,
            insuranceFeePct: 0,
          },
        ],
      },
    ],
    paymentAccounts: [
      { id: "pay-4", method: "cash", providerName: "Kas Tunai Kasir", accountNumber: "KAS-01", accountHolder: "Kasir Utama", isActive: true },
    ],
  };

  if (!businessModel || businessModel === "retail_trade") {
    return retailBase;
  }

  const profile = BUSINESS_CONTEXT_PROFILES[businessModel];
  if (!profile) return retailBase;

  return {
    categories: profile.masterData.defaultCategories.map((c) => ({ ...c })),
    units: profile.masterData.defaultUnits.map((u) => ({ ...u })),
    couriers: profile.masterData.usesParcelCouriers ? retailBase.couriers : [],
    paymentAccounts: retailBase.paymentAccounts.map((p) =>
      p.id === "pay-4"
        ? {
            ...p,
            providerName:
              businessModel === "media_agency" || businessModel === "professional_services"
                ? "Kas Operasional Perusahaan"
                : p.providerName,
            accountHolder:
              businessModel === "media_agency" || businessModel === "professional_services"
                ? "Keuangan"
                : p.accountHolder,
          }
        : p,
    ),
  };
}

function hydrateCourierDefaults(saved: MasterCourierRecord[], defaults: MasterCourierRecord[]): MasterCourierRecord[] {
  return saved.map((c) => {
    const matchDef = defaults.find(
      (d) =>
        d.id === c.id ||
        d.code.toLowerCase() === c.code.toLowerCase() ||
        c.name.toLowerCase().includes(d.code.toLowerCase()),
    );
    if (!c.serviceTiers || c.serviceTiers.length === 0) {
      return {
        ...matchDef,
        ...c,
        serviceTiers: matchDef?.serviceTiers ?? [
          {
            id: `${c.id}-std`,
            serviceName: `${c.name} ${c.serviceType || "Reguler"}`,
            ratePerKg: c.baseRate || 15000,
            minWeightKg: 1,
            maxWeightKg: 30,
            estimatedDays: c.estimatedDays || "2-3 hari",
            coverageZones: "Seluruh Indonesia",
            codSupported: Boolean(c.codSupported ?? true),
            codFeePct: 2,
            insuranceAvailable: Boolean(c.insuranceSupported ?? true),
            insuranceFeePct: 0.5,
          },
        ],
      };
    }
    return c;
  });
}

export function loadLocalMasterData(
  tenantId: string,
  businessModel?: BusinessModelId,
): LocalMasterDataState {
  const fallback = getDefaultMasterData(businessModel);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`${MASTER_STORAGE_PREFIX}${tenantId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalMasterDataState>;
    const rawAccounts = parsed.paymentAccounts ?? fallback.paymentAccounts;
    const cleanedAccounts = scrubDemoPaymentAccounts(rawAccounts);

    const isNonRetail = Boolean(businessModel && businessModel !== "retail_trade");
    const profile = businessModel ? BUSINESS_CONTEXT_PROFILES[businessModel] : null;

    let adapted = false;

    // Auto-migrate untouched legacy retail defaults (GRO/MNM/SKC/MRC/POS) to domain-accurate categories
    let resolvedCategories: MasterCategoryRecord[];
    if (
      !parsed.categories ||
      (isNonRetail && isUntouchedLegacyRetailCategories(parsed.categories))
    ) {
      resolvedCategories = fallback.categories;
      if (parsed.categories && isNonRetail) adapted = true;
    } else {
      resolvedCategories = hydrateCategoryDefaults(parsed.categories, fallback.categories);
    }

    // Auto-migrate untouched legacy retail units to domain-accurate units (tayang/bulan/m2/m1/etc.)
    let resolvedUnits: MasterUnitRecord[];
    if (!parsed.units || (isNonRetail && isUntouchedLegacyRetailUnits(parsed.units))) {
      resolvedUnits = fallback.units;
      if (parsed.units && isNonRetail) adapted = true;
    } else {
      resolvedUnits = parsed.units;
    }

    // Auto-hide untouched parcel couriers for non-parcel verticals (Media, Konsultan, Pendidikan, Rental)
    let resolvedCouriers: MasterCourierRecord[];
    if (
      !parsed.couriers ||
      (isNonRetail &&
        profile &&
        !profile.masterData.usesParcelCouriers &&
        isUntouchedLegacyRetailCouriers(parsed.couriers))
    ) {
      resolvedCouriers = fallback.couriers;
      if (parsed.couriers && isNonRetail && profile && !profile.masterData.usesParcelCouriers) {
        adapted = true;
      }
    } else {
      resolvedCouriers = hydrateCourierDefaults(parsed.couriers, fallback.couriers);
    }

    const result: LocalMasterDataState = {
      categories: resolvedCategories,
      units: resolvedUnits,
      couriers: resolvedCouriers,
      paymentAccounts: cleanedAccounts.accounts,
    };
    if (cleanedAccounts.removedCount > 0 || adapted) {
      saveLocalMasterData(tenantId, result);
    }
    return result;
  } catch {
    return fallback;
  }
}

export function applyBusinessModelPresetToMasterData(
  tenantId: string,
  businessModel: BusinessModelId,
  current: LocalMasterDataState,
): LocalMasterDataState {
  const preset = getDefaultMasterData(businessModel);
  const next: LocalMasterDataState = {
    categories: preset.categories,
    units: preset.units,
    couriers: preset.couriers,
    paymentAccounts: current.paymentAccounts.length > 0 ? current.paymentAccounts : preset.paymentAccounts,
  };
  return saveLocalMasterData(tenantId, next);
}

export function saveLocalMasterData(tenantId: string, data: LocalMasterDataState): LocalMasterDataState {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${MASTER_STORAGE_PREFIX}${tenantId}`, JSON.stringify(data));
    } catch {
      // ignore quota error
    }
  }
  return data;
}

/**
 * Generates structured shipping knowledge text from Master Data -> Kurir Ekspedisi
 * so Multi-Agent AI always knows exact tariffs, COD fees, cutoffs, packaging & claims.
 */
export function buildCourierKnowledgeSummary(couriers: MasterCourierRecord[]): string {
  const active = couriers.filter((c) => c.isActive);
  if (active.length === 0) {
    return "Belum ada kurir ekspedisi aktif di Master Data.";
  }
  return active
    .map((c) => {
      const tiers =
        c.serviceTiers && c.serviceTiers.length > 0
          ? c.serviceTiers
              .map(
                (t) =>
                  `${t.serviceName}: ${formatIdr(t.ratePerKg)}/kg (min ${t.minWeightKg}kg, est ${t.estimatedDays}, zona ${t.coverageZones}${t.codSupported ? `, COD +${t.codFeePct}%` : ", non-COD"}${t.insuranceAvailable ? `, Asuransi ${t.insuranceFeePct}%` : ""})`,
              )
              .join(" | ")
          : `${c.serviceType}: ${formatIdr(c.baseRate)}/kg (${c.estimatedDays})`;
      const extras = [
        c.cutoffTime ? `Cut-off: ${c.cutoffTime}` : null,
        c.pickupSchedule ? `Pickup: ${c.pickupSchedule}` : null,
        c.packagingNotes ? `Packing: ${c.packagingNotes}` : null,
        c.claimPolicy ? `Klaim: ${c.claimPolicy}` : null,
        c.aiShippingNotes ? `Catatan AI: ${c.aiShippingNotes}` : null,
      ]
        .filter(Boolean)
        .join("; ");
      return `[${c.code}] ${c.name} -> ${tiers}${extras ? ` (${extras})` : ""}`;
    })
    .join("\n");
}

// =============================================================================
// Product Card Picture Storage Cache (works seamlessly in both Demo & Neon modes)
// =============================================================================

export function loadProductImages(tenantId: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${PRODUCT_IMAGES_PREFIX}${tenantId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const safe = sanitizeImageUrl(val);
      if (safe) clean[key] = safe;
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveProductImage(tenantId: string, productIdOrSku: string, imageUrl: string | null): Record<string, string> {
  const current = loadProductImages(tenantId);
  const safe = sanitizeImageUrl(imageUrl);
  if (safe) {
    current[productIdOrSku] = safe;
  } else {
    delete current[productIdOrSku];
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${PRODUCT_IMAGES_PREFIX}${tenantId}`, JSON.stringify(current));
    } catch {
      // ignore storage quota errors
    }
  }
  return current;
}
