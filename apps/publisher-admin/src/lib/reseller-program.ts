import { buildJournalEntry } from "./accounting-engine";
import type {
  PublisherEmsState,
  ResellerPartnerRecord,
  ResellerPayoutRecord,
  ResellerTierId,
  SubscriptionInvoiceRecord,
  TenantCustomerRecord,
} from "./publisher-types";
import { WACRM_APP_URL } from "@/lib/public-urls";

export interface ResellerTierRule {
  id: ResellerTierId;
  levelNumber: number;
  label: string;
  shortLabel: string;
  minActiveTenants: number;
  defaultCommissionRate: number; // penjualan baru (0.08 .. 0.20)
  defaultRecurringRate: number; // perpanjangan/renewal (0.05 .. 0.15)
  wholesaleDiscountPct: number; // diskon beli putus / white-label bundle
  subResellerOverridePct: number; // override jika merekrut sub-reseller
  badgeClass: string;
  summary: string;
  benefits: string[];
  targetProfile: string;
}

export const RESELLER_TIER_RULES: ResellerTierRule[] = [
  {
    id: "affiliate",
    levelNumber: 1,
    label: "Level 1 · Affiliate / Referral",
    shortLabel: "Affiliate",
    minActiveTenants: 0,
    defaultCommissionRate: 0.08,
    defaultRecurringRate: 0.05,
    wholesaleDiscountPct: 0,
    subResellerOverridePct: 0,
    badgeClass: "border-slate-500/40 bg-slate-500/15 text-slate-200",
    summary: "Pintu masuk tanpa target minimal — cukup bagikan kode/link referral.",
    targetProfile: "Konsultan UMKM, pendamping desa, influencer bisnis, klien WACRM aktif",
    benefits: [
      "Komisi 8% dari setiap pembelian paket berbayar pertama",
      "Komisi perpanjangan (recurring) 5% selama klien tetap aktif",
      "Kode & link referral unik otomatis — tanpa biaya registrasi",
    ],
  },
  {
    id: "silver",
    levelNumber: 2,
    label: "Level 2 · Silver Partner",
    shortLabel: "Silver",
    minActiveTenants: 3,
    defaultCommissionRate: 0.1,
    defaultRecurringRate: 0.07,
    wholesaleDiscountPct: 10,
    subResellerOverridePct: 0,
    badgeClass: "border-sky-400/40 bg-sky-500/15 text-sky-200",
    summary: "Partner resmi penggerak UMKM daerah dengan minimal 3 klien aktif.",
    targetProfile: "Toko komputer/printer kasir, freelancer IT, komunitas bisnis daerah",
    benefits: [
      "Komisi 10% penjualan baru & 7% perpanjangan tahunan/bulanan",
      "Diskon 10% untuk pembelian lisensi & bundling printer thermal",
      "Materi presentasi, brosur PDF & dukungan onboarding CS HQ",
    ],
  },
  {
    id: "gold",
    levelNumber: 3,
    label: "Level 3 · Gold Partner",
    shortLabel: "Gold",
    minActiveTenants: 10,
    defaultCommissionRate: 0.12,
    defaultRecurringRate: 0.1,
    wholesaleDiscountPct: 15,
    subResellerOverridePct: 0,
    badgeClass: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    summary: "Mitra solusi bisnis & implementator aktif (≥ 10 tenant berbayar).",
    targetProfile: "CV/PT IT Solution, konsultan pajak/akuntansi, agensi digital",
    benefits: [
      "Komisi 12% penjualan baru & 10% recurring perpanjangan",
      "Prioritas support teknis & co-branding proposal penawaran",
      "Hak menjual jasa training & setup on-site (100% jasa milik partner)",
    ],
  },
  {
    id: "platinum",
    levelNumber: 4,
    label: "Level 4 · Platinum Partner",
    shortLabel: "Platinum",
    minActiveTenants: 25,
    defaultCommissionRate: 0.15,
    defaultRecurringRate: 0.12,
    wholesaleDiscountPct: 20,
    subResellerOverridePct: 2,
    badgeClass: "border-indigo-400/40 bg-indigo-500/20 text-indigo-200",
    summary: "Mitra strategis korporasi & B2B (≥ 25 tenant aktif / Enterprise).",
    targetProfile: "System Integrator, ERP Partner, asosiasi pengusaha/BUMDes",
    benefits: [
      "Komisi 15% penjualan baru & 12% recurring perpanjangan",
      "Dedicated Account Manager HQ & lead sharing prospek dari daerahnya",
      "Bonus override 2% dari omzet Affiliate/Silver binaan sendiri",
    ],
  },
  {
    id: "master_distributor",
    levelNumber: 5,
    label: "Level 5 · Master Distributor Regional",
    shortLabel: "Master Regional",
    minActiveTenants: 50,
    defaultCommissionRate: 0.2,
    defaultRecurringRate: 0.15,
    wholesaleDiscountPct: 25,
    subResellerOverridePct: 5,
    badgeClass: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
    summary: "Pemegang wilayah Kabupaten/Provinsi dengan hak rekrut jaringan sub-reseller.",
    targetProfile: "Distributor utama regional, perusahaan holding/BUMD, koordinator wilayah",
    benefits: [
      "Komisi 20% penjualan baru & 15% recurring sepanjang kontrak",
      "Hak eksklusif wilayah + boleh merekrut Sub-Reseller (override 5%)",
      "Harga grosir bundling hardware POS/EDC & akses custom white-label APK",
    ],
  },
];

export function getResellerTierRule(tier: ResellerTierId): ResellerTierRule {
  return RESELLER_TIER_RULES.find((r) => r.id === tier) ?? RESELLER_TIER_RULES[1];
}

export function evaluateRecommendedResellerTier(activeTenantsCount: number): ResellerTierId {
  if (activeTenantsCount >= 50) return "master_distributor";
  if (activeTenantsCount >= 25) return "platinum";
  if (activeTenantsCount >= 10) return "gold";
  if (activeTenantsCount >= 3) return "silver";
  return "affiliate";
}

export function generateResellerReferralCode(code: string, name: string): string {
  const cleanName = name
    .toUpperCase()
    .replace(/\b(PT|CV|UD|TBK|INDONESIA|NUSANTARA)\b/g, "")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  const digits = code.replace(/[^0-9]/g, "").slice(-3) || "001";
  return `REF-${cleanName || "PARTNER"}${digits}`;
}

export function buildResellerReferralUrl(
  referralCode: string,
  baseAppUrl = WACRM_APP_URL,
): string {
  const cleanBase = baseAppUrl.replace(/\/+$/, "");
  return `${cleanBase}/sign-up?ref=${encodeURIComponent(referralCode)}`;
}

export interface ComputedResellerMetrics {
  linkedTenants: TenantCustomerRecord[];
  activeTenantsCount: number;
  linkedInvoices: SubscriptionInvoiceRecord[];
  activeDealsCount: number;
  totalEarnedIdr: number;
  totalPaidIdr: number;
  pendingPayableIdr: number;
  monthlyAttributedMrrIdr: number;
  recommendedTier: ResellerTierId;
  isUpgradeEligible: boolean;
  referralCode: string;
}

export function computeResellerMetrics(
  state: PublisherEmsState,
  reseller: ResellerPartnerRecord,
): ComputedResellerMetrics {
  const linkedTenants = state.tenants.filter((t) => t.resellerId === reseller.id);
  const activeTenantsCount = Math.max(
    linkedTenants.filter((t) => t.status === "active").length,
    reseller.activeTenantsCount,
  );
  const linkedInvoices = state.invoices.filter((inv) => inv.resellerId === reseller.id);
  const activeDealsCount = state.deals.filter(
    (d) => d.resellerId === reseller.id && d.stage !== "closed_lost",
  ).length;

  const payoutsForReseller = (state.resellerPayouts ?? []).filter(
    (p) => p.resellerId === reseller.id,
  );
  const totalPaidFromLedger = payoutsForReseller.reduce((s, p) => s + p.amountIdr, 0);
  const totalPaidIdr = Math.max(reseller.totalCommissionPaidIdr ?? 0, totalPaidFromLedger);
  const totalEarnedIdr = Math.max(0, reseller.totalCommissionEarnedIdr);
  const pendingPayableIdr = Math.max(0, totalEarnedIdr - totalPaidIdr);

  const linkedTenantIds = new Set(linkedTenants.map((t) => t.id));
  const monthlyAttributedMrrIdr = state.licenses
    .filter((l) => linkedTenantIds.has(l.tenantId) && l.status === "active")
    .reduce((s, l) => s + (l.monthlyValueIdr || 0), 0);
  const recommendedTier = evaluateRecommendedResellerTier(activeTenantsCount);
  const currentRule = getResellerTierRule(reseller.tier);
  const recommendedRule = getResellerTierRule(recommendedTier);
  const isUpgradeEligible = recommendedRule.levelNumber > currentRule.levelNumber;

  const referralCode =
    reseller.referralCode?.trim() || generateResellerReferralCode(reseller.code, reseller.name);

  return {
    linkedTenants,
    activeTenantsCount,
    linkedInvoices,
    activeDealsCount,
    totalEarnedIdr,
    totalPaidIdr,
    pendingPayableIdr,
    monthlyAttributedMrrIdr,
    recommendedTier,
    isUpgradeEligible,
    referralCode,
  };
}

export function simulateResellerCommission(input: {
  tier: ResellerTierId;
  unitPriceIdr: number;
  clientCount: number;
  isAnnual: boolean;
  customCommissionPct?: number;
}): {
  grossSalesIdr: number;
  commissionRatePct: number;
  recurringRatePct: number;
  firstCycleCommissionIdr: number;
  recurringNextCycleIdr: number;
  publisherNetRevenueIdr: number;
} {
  const rule = getResellerTierRule(input.tier);
  const qty = Math.max(1, Math.round(input.clientCount || 1));
  const unitPrice = Math.max(0, Math.round(input.unitPriceIdr || 0));
  const multiplier = input.isAnnual ? 10 : 1; // 10 bulan untuk paket tahunan (hemat 2 bln)
  const grossSalesIdr = unitPrice * qty * multiplier;

  const commRate =
    typeof input.customCommissionPct === "number" && input.customCommissionPct > 0
      ? Math.min(0.4, input.customCommissionPct / 100)
      : rule.defaultCommissionRate;
  const recRate = rule.defaultRecurringRate;

  const firstCycleCommissionIdr = Math.round(grossSalesIdr * commRate);
  const recurringNextCycleIdr = Math.round(grossSalesIdr * recRate);
  const publisherNetRevenueIdr = Math.max(0, grossSalesIdr - firstCycleCommissionIdr);

  return {
    grossSalesIdr,
    commissionRatePct: Math.round(commRate * 100),
    recurringRatePct: Math.round(recRate * 100),
    firstCycleCommissionIdr,
    recurringNextCycleIdr,
    publisherNetRevenueIdr,
  };
}

export interface AddResellerInput {
  name: string;
  tier: ResellerTierId;
  picName: string;
  email: string;
  phone: string;
  city: string;
  territory?: string;
  commissionRatePct?: number;
  recurringCommissionRatePct?: number;
  referralCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  npwp?: string;
  parentResellerId?: string | null;
  notes?: string;
}

export function addResellerToState(
  state: PublisherEmsState,
  input: AddResellerInput,
): { state: PublisherEmsState; reseller: ResellerPartnerRecord } {
  const rule = getResellerTierRule(input.tier);
  const maxNum = state.resellers.reduce((max, r) => {
    const m = r.code.match(/(\d+)$/);
    return Math.max(max, m ? Number(m[1]) : 0);
  }, state.resellers.length);
  const code = `PTR-${String(maxNum + 1).padStart(3, "0")}`;
  const referralCode =
    input.referralCode?.trim().toUpperCase() ||
    generateResellerReferralCode(code, input.name);

  const commissionRate =
    typeof input.commissionRatePct === "number" && input.commissionRatePct > 0
      ? Math.min(0.4, Math.max(0.01, input.commissionRatePct / 100))
      : rule.defaultCommissionRate;

  const recurringCommissionRate =
    typeof input.recurringCommissionRatePct === "number" && input.recurringCommissionRatePct >= 0
      ? Math.min(0.3, input.recurringCommissionRatePct / 100)
      : rule.defaultRecurringRate;

  const reseller: ResellerPartnerRecord = {
    id: `rsl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    name: input.name.trim(),
    tier: input.tier,
    picName: input.picName.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    city: input.city.trim() || "Indonesia",
    territory: input.territory?.trim() || input.city.trim() || "Nasional",
    commissionRate,
    recurringCommissionRate,
    referralCode,
    bankName: input.bankName?.trim() || "",
    bankAccountNumber: input.bankAccountNumber?.trim() || "",
    bankAccountHolder: input.bankAccountHolder?.trim() || input.name.trim(),
    npwp: input.npwp?.trim() || "",
    parentResellerId: input.parentResellerId || null,
    activeTenantsCount: 0,
    totalCommissionEarnedIdr: 0,
    totalCommissionPaidIdr: 0,
    joinedAt: new Date().toISOString().slice(0, 10),
    notes: input.notes?.trim() || "",
    status: "active",
  };

  return {
    reseller,
    state: {
      ...state,
      resellers: [reseller, ...state.resellers],
    },
  };
}

export function changeResellerTierInState(
  state: PublisherEmsState,
  resellerId: string,
  nextTier: ResellerTierId,
  syncDefaultRates = true,
): PublisherEmsState {
  const rule = getResellerTierRule(nextTier);
  return {
    ...state,
    resellers: state.resellers.map((r) => {
      if (r.id !== resellerId) return r;
      return {
        ...r,
        tier: nextTier,
        commissionRate: syncDefaultRates ? rule.defaultCommissionRate : r.commissionRate,
        recurringCommissionRate: syncDefaultRates
          ? rule.defaultRecurringRate
          : (r.recurringCommissionRate ?? rule.defaultRecurringRate),
      };
    }),
  };
}

export function assignTenantToResellerInState(
  state: PublisherEmsState,
  tenantId: string,
  resellerId: string | null,
): PublisherEmsState {
  const nextTenants = state.tenants.map((t) =>
    t.id === tenantId ? { ...t, resellerId } : t,
  );
  const countByReseller = new Map<string, number>();
  for (const t of nextTenants) {
    if (t.resellerId && t.status === "active") {
      countByReseller.set(t.resellerId, (countByReseller.get(t.resellerId) ?? 0) + 1);
    }
  }
  const nextResellers = state.resellers.map((r) => ({
    ...r,
    activeTenantsCount: countByReseller.get(r.id) ?? 0,
  }));

  return {
    ...state,
    tenants: nextTenants,
    resellers: nextResellers,
  };
}

export function recordResellerPayoutInState(
  state: PublisherEmsState,
  input: {
    resellerId: string;
    amountIdr: number;
    bankName?: string;
    bankAccountNumber?: string;
    transferRef?: string;
    paymentDate?: string;
    notes?: string;
    postedBy?: string;
  },
): { state: PublisherEmsState; payout: ResellerPayoutRecord } {
  const reseller = state.resellers.find((r) => r.id === input.resellerId);
  if (!reseller) {
    throw new Error("Partner Reseller tidak ditemukan.");
  }
  const amountIdr = Math.round(input.amountIdr);
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) {
    throw new Error("Nominal pencairan komisi harus lebih dari Rp 0.");
  }

  const paidAt = input.paymentDate || new Date().toISOString().slice(0, 10);
  const existingPayouts = state.resellerPayouts ?? [];
  const payoutNumber = `PAY-RSL-${String(existingPayouts.length + 1).padStart(4, "0")}`;
  const transferRef = input.transferRef?.trim() || payoutNumber;
  const journalId = `jrn-rslpay-${Date.now()}`;

  // Double-Entry PSAK: Dr 2102 Hutang Komisi Reseller & Partner | Cr 1101 Kas & Bank BCA Operasional
  const payoutJournal = buildJournalEntry({
    id: journalId,
    journalNumber: `JRN-2026-${String(state.journals.length + 1).padStart(4, "0")}`,
    date: paidAt,
    reference: payoutNumber,
    description: `Pencairan Komisi Reseller ${reseller.code} (${reseller.name}) — Ref ${transferRef}`,
    sourceModule: "reseller_payout",
    postedBy: input.postedBy || "Finance Controller HQ",
    coa: state.coa,
    rawLines: [
      {
        accountCode: "2102",
        debit: amountIdr,
        credit: 0,
        memo: `Pelunasan hutang komisi ${reseller.name}`,
      },
      {
        accountCode: "1101",
        debit: 0,
        credit: amountIdr,
        memo: `Transfer bank ke ${reseller.bankName || input.bankName || "Rekening Partner"} (${transferRef})`,
      },
    ],
  });

  const payout: ResellerPayoutRecord = {
    id: `payout-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    payoutNumber,
    resellerId: reseller.id,
    resellerCode: reseller.code,
    resellerName: reseller.name,
    amountIdr,
    bankName: input.bankName?.trim() || reseller.bankName || "Transfer Bank",
    bankAccountNumber: input.bankAccountNumber?.trim() || reseller.bankAccountNumber || "-",
    transferRef,
    paidAt,
    notes: input.notes?.trim() || `Payout komisi partner ${reseller.tier.toUpperCase()}`,
    journalId,
    postedBy: input.postedBy || "Finance Controller HQ",
  };

  const nextResellers = state.resellers.map((r) =>
    r.id === reseller.id
      ? {
          ...r,
          totalCommissionPaidIdr: (r.totalCommissionPaidIdr ?? 0) + amountIdr,
        }
      : r,
  );

  return {
    payout,
    state: {
      ...state,
      resellers: nextResellers,
      resellerPayouts: [payout, ...existingPayouts],
      journals: [...state.journals, payoutJournal],
    },
  };
}
