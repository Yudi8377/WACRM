"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  Banknote,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  Handshake,
  HelpCircle,
  Link2,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  deleteResellerInState,
  exportEmsRowsToCsv,
  updateResellerInState,
} from "@/lib/publisher-crud";
import { formatIdr, type PublisherEmsState, type ResellerPartnerRecord, type ResellerTierId } from "@/lib/publisher-types";
import {
  addResellerToState,
  assignTenantToResellerInState,
  buildResellerReferralUrl,
  changeResellerTierInState,
  computeResellerMetrics,
  getResellerTierRule,
  recordResellerPayoutInState,
  RESELLER_TIER_RULES,
  simulateResellerCommission,
} from "@/lib/reseller-program";

const SIMULATOR_EDITIONS = [
  { id: "pro", label: "Growth Pro (Rp 249.000/bln)", monthlyPriceIdr: 249_000 },
  { id: "enterprise", label: "Enterprise AI Suite (Rp 699.000/bln)", monthlyPriceIdr: 699_000 },
  { id: "sovereign", label: "Sovereign Corporate (Rp 1.890.000/bln)", monthlyPriceIdr: 1_890_000 },
];

interface ResellerFormState {
  editingId: string | null;
  name: string;
  tier: ResellerTierId;
  picName: string;
  email: string;
  phone: string;
  city: string;
  territory: string;
  commissionRatePct: number;
  recurringCommissionRatePct: number;
  referralCode: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  npwp: string;
  parentResellerId: string;
  notes: string;
}

function makeEmptyForm(defaultTier: ResellerTierId = "silver"): ResellerFormState {
  const rule = getResellerTierRule(defaultTier);
  return {
    editingId: null,
    name: "",
    tier: defaultTier,
    picName: "",
    email: "",
    phone: "",
    city: "",
    territory: "",
    commissionRatePct: Math.round(rule.defaultCommissionRate * 100),
    recurringCommissionRatePct: Math.round(rule.defaultRecurringRate * 100),
    referralCode: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountHolder: "",
    npwp: "",
    parentResellerId: "",
    notes: "",
  };
}

export function ResellerPartnerView({
  state,
  onUpdateState,
  onToast,
}: {
  state: PublisherEmsState;
  onUpdateState: (updater: (prev: PublisherEmsState) => PublisherEmsState) => void;
  onToast: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | ResellerTierId>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">("all");
  const [guideOpen, setGuideOpen] = useState(true);
  const [tierMatrixOpen, setTierMatrixOpen] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Simulator state
  const [simTier, setSimTier] = useState<ResellerTierId>("gold");
  const [simEditionIdx, setSimEditionIdx] = useState(1);
  const [simQty, setSimQty] = useState(5);
  const [simAnnual, setSimAnnual] = useState(true);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ResellerFormState>(() => makeEmptyForm("silver"));
  const [assignModalResellerId, setAssignModalResellerId] = useState<string | null>(null);
  const [payoutModalResellerId, setPayoutModalResellerId] = useState<string | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutBankRef, setPayoutBankRef] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");

  const metricsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeResellerMetrics>>();
    for (const r of state.resellers) {
      map.set(r.id, computeResellerMetrics(state, r));
    }
    return map;
  }, [state]);

  const kpi = useMemo(() => {
    let activePartners = 0;
    let totalEarned = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let totalLinkedTenants = 0;

    for (const r of state.resellers) {
      if (r.status === "active") activePartners += 1;
      const m = metricsById.get(r.id);
      if (!m) continue;
      totalEarned += m.totalEarnedIdr;
      totalPaid += m.totalPaidIdr;
      totalPending += m.pendingPayableIdr;
      totalLinkedTenants += m.activeTenantsCount;
    }

    return { activePartners, totalEarned, totalPaid, totalPending, totalLinkedTenants };
  }, [state.resellers, metricsById]);

  const filteredResellers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.resellers.filter((r) => {
      if (tierFilter !== "all" && r.tier !== tierFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.picName.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        (r.territory ?? "").toLowerCase().includes(q) ||
        (r.referralCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [state.resellers, search, tierFilter, statusFilter]);

  const simResult = useMemo(() => {
    const ed = SIMULATOR_EDITIONS[simEditionIdx] ?? SIMULATOR_EDITIONS[0];
    return simulateResellerCommission({
      tier: simTier,
      unitPriceIdr: ed.monthlyPriceIdr,
      clientCount: simQty,
      isAnnual: simAnnual,
    });
  }, [simTier, simEditionIdx, simQty, simAnnual]);

  const openCreateModal = (presetTier: ResellerTierId = "silver") => {
    setForm(makeEmptyForm(presetTier));
    setFormOpen(true);
  };

  const openEditModal = (r: ResellerPartnerRecord) => {
    const rule = getResellerTierRule(r.tier);
    setForm({
      editingId: r.id,
      name: r.name,
      tier: r.tier,
      picName: r.picName,
      email: r.email,
      phone: r.phone,
      city: r.city,
      territory: r.territory ?? r.city,
      commissionRatePct: Math.round(r.commissionRate * 100),
      recurringCommissionRatePct: Math.round(
        (r.recurringCommissionRate ?? rule.defaultRecurringRate) * 100,
      ),
      referralCode: r.referralCode ?? "",
      bankName: r.bankName ?? "",
      bankAccountNumber: r.bankAccountNumber ?? "",
      bankAccountHolder: r.bankAccountHolder ?? r.name,
      npwp: r.npwp ?? "",
      parentResellerId: r.parentResellerId ?? "",
      notes: r.notes ?? "",
    });
    setFormOpen(true);
  };

  const handleTierSelectInForm = (nextTier: ResellerTierId) => {
    const rule = getResellerTierRule(nextTier);
    setForm((prev) => ({
      ...prev,
      tier: nextTier,
      commissionRatePct: Math.round(rule.defaultCommissionRate * 100),
      recurringCommissionRatePct: Math.round(rule.defaultRecurringRate * 100),
    }));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.picName.trim() || !form.email.trim()) {
      onToast("Nama Partner, PIC, dan Email wajib diisi.");
      return;
    }

    if (form.editingId) {
      const targetId = form.editingId;
      onUpdateState((prev) =>
        updateResellerInState(prev, targetId, {
          name: form.name.trim(),
          tier: form.tier,
          picName: form.picName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          territory: form.territory.trim() || form.city.trim(),
          commissionRate: Math.min(0.4, Math.max(0.01, form.commissionRatePct / 100)),
          recurringCommissionRate: Math.min(
            0.3,
            Math.max(0, form.recurringCommissionRatePct / 100),
          ),
          referralCode: form.referralCode.trim().toUpperCase() || undefined,
          bankName: form.bankName.trim(),
          bankAccountNumber: form.bankAccountNumber.trim(),
          bankAccountHolder: form.bankAccountHolder.trim() || form.name.trim(),
          npwp: form.npwp.trim(),
          parentResellerId: form.parentResellerId || null,
          notes: form.notes.trim(),
        }),
      );
      onToast(`Data partner reseller "${form.name.trim()}" berhasil diperbarui.`);
    } else {
      let createdCode = "";
      onUpdateState((prev) => {
        const res = addResellerToState(prev, {
          name: form.name,
          tier: form.tier,
          picName: form.picName,
          email: form.email,
          phone: form.phone,
          city: form.city,
          territory: form.territory,
          commissionRatePct: form.commissionRatePct,
          recurringCommissionRatePct: form.recurringCommissionRatePct,
          referralCode: form.referralCode,
          bankName: form.bankName,
          bankAccountNumber: form.bankAccountNumber,
          bankAccountHolder: form.bankAccountHolder,
          npwp: form.npwp,
          parentResellerId: form.parentResellerId || null,
          notes: form.notes,
        });
        createdCode = `${res.reseller.code} · ${res.reseller.referralCode}`;
        return res.state;
      });
      onToast(`Partner reseller baru ditambahkan (${createdCode}).`);
    }
    setFormOpen(false);
  };

  const handleCopyReferral = (r: ResellerPartnerRecord) => {
    const m = metricsById.get(r.id);
    const code = m?.referralCode || r.code;
    const url = buildResellerReferralUrl(code);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedId(r.id);
    onToast(`Link referral disalin: ${url}`);
    window.setTimeout(() => setCopiedId((prev) => (prev === r.id ? null : prev)), 2500);
  };

  const openPayoutModal = (r: ResellerPartnerRecord) => {
    const m = metricsById.get(r.id);
    setPayoutModalResellerId(r.id);
    setPayoutAmount(String(m?.pendingPayableIdr || 0));
    setPayoutBankRef(`TRF-${r.code}-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`);
    setPayoutNotes(`Pencairan komisi partner ${r.name} (${getResellerTierRule(r.tier).shortLabel})`);
  };

  const handleSubmitPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutModalResellerId) return;
    const amount = Number(payoutAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onToast("Nominal pencairan harus lebih besar dari Rp 0.");
      return;
    }
    try {
      let payoutNo = "";
      onUpdateState((prev) => {
        const res = recordResellerPayoutInState(prev, {
          resellerId: payoutModalResellerId,
          amountIdr: amount,
          transferRef: payoutBankRef,
          notes: payoutNotes,
        });
        payoutNo = res.payout.payoutNumber;
        return res.state;
      });
      onToast(
        `Komisi ${formatIdr(amount)} berhasil dicairkan (${payoutNo}) & otomatis masuk Jurnal PSAK (Dr 2102 / Cr 1101).`,
      );
      setPayoutModalResellerId(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal mencairkan komisi.");
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Kode",
      "Referral Code",
      "Nama Partner",
      "Level/Tier",
      "PIC",
      "Email",
      "No WA/HP",
      "Kota",
      "Wilayah",
      "Komisi Awal %",
      "Komisi Recurring %",
      "Klien Aktif",
      "Total Komisi",
      "Sudah Dicairkan",
      "Sisa Hutang Komisi",
      "Bank Payout",
      "No Rekening",
      "Status",
    ];
    const rows = filteredResellers.map((r) => {
      const m = metricsById.get(r.id);
      const rule = getResellerTierRule(r.tier);
      return [
        r.code,
        m?.referralCode ?? r.referralCode ?? "",
        r.name,
        rule.shortLabel,
        r.picName,
        r.email,
        r.phone,
        r.city,
        r.territory ?? r.city,
        `${Math.round(r.commissionRate * 100)}%`,
        `${Math.round((r.recurringCommissionRate ?? rule.defaultRecurringRate) * 100)}%`,
        m?.activeTenantsCount ?? r.activeTenantsCount,
        m?.totalEarnedIdr ?? r.totalCommissionEarnedIdr,
        m?.totalPaidIdr ?? 0,
        m?.pendingPayableIdr ?? 0,
        r.bankName ?? "",
        r.bankAccountNumber ?? "",
        r.status,
      ];
    });
    exportEmsRowsToCsv(
      `wacrm-reseller-partners-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
    onToast(`Diekspor ${rows.length} partner reseller ke CSV.`);
  };

  const assignReseller = assignModalResellerId
    ? state.resellers.find((r) => r.id === assignModalResellerId) ?? null
    : null;
  const payoutReseller = payoutModalResellerId
    ? state.resellers.find((r) => r.id === payoutModalResellerId) ?? null
    : null;
  const payoutMetrics = payoutReseller ? metricsById.get(payoutReseller.id) ?? null : null;

  const payouts = state.resellerPayouts ?? [];

  return (
    <div className="space-y-5">
      {/* KPI SUMMARY STRIP */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-300">
            <span>Partner Reseller Aktif</span>
            <Handshake className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-black text-white">
            {kpi.activePartners}{" "}
            <span className="text-xs font-semibold text-slate-400">
              / {state.resellers.length} terdaftar
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Membawa {kpi.totalLinkedTenants} klien tenant aktif
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <span>Total Komisi Diperoleh</span>
            <Award className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-black text-emerald-300">
            {formatIdr(kpi.totalEarned)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Akumulasi dari semua invoice &amp; deal B2B lunas
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/25 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <span>Hutang Komisi (Belum Cair)</span>
            <Wallet className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-black text-amber-300">
            {formatIdr(kpi.totalPending)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Tercatat otomatis di COA 2102 Hutang Komisi
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/25 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <span>Sudah Dicairkan (Payout)</span>
            <Banknote className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-black text-cyan-300">
            {formatIdr(kpi.totalPaid)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {payouts.length} transaksi transfer payout tercatat
          </p>
        </div>
      </div>

      {/* PANDUAN FUNGSI & CARA KERJA RESELLER */}
      <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-r from-sky-950/40 via-slate-900 to-indigo-950/35 p-4">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-sky-400 shrink-0" />
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Fungsi &amp; Cara Kerja Program Reseller / Partner WACRM (4 Langkah)
              </h3>
              <p className="text-[11px] text-slate-400">
                Reseller adalah mitra eksternal (perorangan, agensi, toko IT, BUMDes, atau distributor daerah) yang membantu menjual lisensi WACRM dan mendapat komisi otomatis tanpa menambah beban gaji tetap.
              </p>
            </div>
          </div>
          {guideOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          )}
        </button>

        {guideOpen && (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-extrabold text-sky-300">1. Daftarkan Partner &amp; Pilih Level</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Klik <strong>+ Tambah Reseller Baru</strong>. Pilih level (<em>Affiliate 8% → Master Regional 20%</em>), isi PIC, WA, Wilayah &amp; Rekening Bank Payout. Sistem otomatis membuat <strong>Kode Partner (PTR-xxx)</strong> &amp; <strong>Link Referral</strong>.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-extrabold text-indigo-300">2. Hubungkan Klien ke Partner</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Bagikan <strong>Link Referral</strong> ke partner, atau klik tombol <strong>Kaitkan Klien</strong> di baris partner, atau pilih nama Reseller saat membuat Deal di <strong>M05 CRM B2B</strong> / Invoice di <strong>M06 ERP Billing</strong>.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-extrabold text-emerald-300">3. Komisi &amp; Jurnal PSAK Otomatis</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Setiap kali invoice klien binaan berstatus <strong>Lunas (Paid)</strong>, komisi sesuai % level otomatis bertambah di kolom <em>Total Komisi</em> dan dicatat sebagai jurnal <code>Dr 6102 Beban Komisi / Cr 2102 Hutang Komisi</code>.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-extrabold text-amber-300">4. Naik Level &amp; Cairkan Payout</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Saat jumlah klien aktif melewati ambang level berikutnya, sistem memberi tanda <strong>Siap Naik Level</strong>. Saat Anda transfer komisi ke rekening partner, klik <strong>Cairkan Komisi</strong> → otomatis jurnal <code>Dr 2102 / Cr 1101 Bank</code>.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* MATRIKS 5 LEVEL RESELLER + KALKULATOR SIMULASI */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <button
          type="button"
          onClick={() => setTierMatrixOpen((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-extrabold text-white">
              Jenjang 5 Level Reseller &amp; Kalkulator Simulasi Komisi
            </h3>
          </div>
          {tierMatrixOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {tierMatrixOpen && (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {RESELLER_TIER_RULES.map((rule) => {
                const countInTier = state.resellers.filter((r) => r.tier === rule.id).length;
                return (
                  <div
                    key={rule.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${rule.badgeClass}`}
                        >
                          Lv.{rule.levelNumber} {rule.shortLabel}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {countInTier} partner
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-white">
                          {Math.round(rule.defaultCommissionRate * 100)}%
                        </span>
                        <span className="text-[11px] text-emerald-400 font-semibold">
                          +{Math.round(rule.defaultRecurringRate * 100)}% renewal
                        </span>
                      </div>

                      <div className="mt-1 text-[11px] font-semibold text-amber-300">
                        Syarat: {rule.minActiveTenants === 0 ? "Tanpa minimal" : `≥ ${rule.minActiveTenants} klien aktif`}
                        {rule.wholesaleDiscountPct > 0
                          ? ` · Diskon beli ${rule.wholesaleDiscountPct}%`
                          : ""}
                      </div>

                      <p className="mt-1.5 text-[11px] text-slate-400">{rule.summary}</p>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        <strong className="text-slate-300">Cocok untuk:</strong> {rule.targetProfile}
                      </p>

                      <ul className="mt-2 space-y-1 text-[10px] text-slate-300">
                        {rule.benefits.map((b) => (
                          <li key={b} className="flex items-start gap-1.5">
                            <Check className="h-3 w-3 shrink-0 text-emerald-400 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => openCreateModal(rule.id)}
                      className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-indigo-500 hover:bg-indigo-600/20 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Tambah {rule.shortLabel}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* SIMULATOR KOMISI */}
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-950/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-200">
                  <Calculator className="h-4 w-4 text-indigo-400" />
                  Simulasi Hitung Komisi Reseller vs Pendapatan Bersih Publisher HQ
                </div>
                <span className="text-[11px] text-slate-400">
                  Tahunan dihitung 10x harga bulanan (hemat 2 bulan)
                </span>
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-4 text-xs">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Level Partner
                  </label>
                  <select
                    value={simTier}
                    onChange={(e) => setSimTier(e.target.value as ResellerTierId)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  >
                    {RESELLER_TIER_RULES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({Math.round(r.defaultCommissionRate * 100)}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Paket Lisensi WACRM
                  </label>
                  <select
                    value={simEditionIdx}
                    onChange={(e) => setSimEditionIdx(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  >
                    {SIMULATOR_EDITIONS.map((ed, idx) => (
                      <option key={ed.id} value={idx}>
                        {ed.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Jumlah Klien Terjual
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={simQty}
                    onChange={(e) => setSimQty(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Siklus Tagihan
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSimAnnual(false)}
                      className={`rounded-lg border px-2 py-2 font-bold ${
                        !simAnnual
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-slate-700 bg-slate-950 text-slate-300"
                      }`}
                    >
                      Bulanan
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimAnnual(true)}
                      className={`rounded-lg border px-2 py-2 font-bold ${
                        simAnnual
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-slate-700 bg-slate-950 text-slate-300"
                      }`}
                    >
                      Tahunan
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2">
                  <div className="text-[10px] text-slate-400">Total Omzet Bruto (DPP)</div>
                  <div className="mt-0.5 text-sm font-black text-white">
                    {formatIdr(simResult.grossSalesIdr)}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2">
                  <div className="text-[10px] text-amber-300">
                    Komisi Reseller ({simResult.commissionRatePct}% Penjualan Awal)
                  </div>
                  <div className="mt-0.5 text-sm font-black text-amber-300">
                    {formatIdr(simResult.firstCycleCommissionIdr)}
                  </div>
                </div>
                <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-2">
                  <div className="text-[10px] text-cyan-300">
                    Komisi Recurring ({simResult.recurringRatePct}% Saat Perpanjangan)
                  </div>
                  <div className="mt-0.5 text-sm font-black text-cyan-300">
                    {formatIdr(simResult.recurringNextCycleIdr)}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2">
                  <div className="text-[10px] text-emerald-300">Net Diterima Publisher HQ</div>
                  <div className="mt-0.5 text-sm font-black text-emerald-300">
                    {formatIdr(simResult.publisherNetRevenueIdr)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* TOOLBAR TABEL PARTNER */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nama partner, PIC, kota, referral..."
              className="w-64 rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as "all" | ResellerTierId)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="all">Semua Level (5 Tier)</option>
            {RESELLER_TIER_RULES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "paused")}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="paused">Dijeda (Paused)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => openCreateModal("silver")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" /> Tambah Reseller Baru
          </button>
        </div>
      </div>

      {/* TABEL DAFTAR PARTNER RESELLER */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="px-4 py-3">Kode &amp; Referral</th>
              <th className="px-3 py-3">Partner Reseller &amp; Wilayah</th>
              <th className="px-3 py-3">Level / Tier</th>
              <th className="px-3 py-3 text-center">Klien Aktif</th>
              <th className="px-3 py-3 text-right">Komisi (Awal / Renewal)</th>
              <th className="px-3 py-3 text-right">Total / Belum Cair</th>
              <th className="px-4 py-3 text-right">Aksi Lengkap</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filteredResellers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  Belum ada partner reseller yang cocok dengan filter. Klik{" "}
                  <strong>+ Tambah Reseller Baru</strong> untuk mendaftarkan mitra pertama Anda.
                </td>
              </tr>
            ) : (
              filteredResellers.map((r) => {
                const m = metricsById.get(r.id)!;
                const rule = getResellerTierRule(r.tier);
                const recRule = getResellerTierRule(m.recommendedTier);
                return (
                  <tr
                    key={r.id}
                    className={`hover:bg-slate-800/35 ${
                      r.status === "paused" ? "opacity-65" : ""
                    }`}
                  >
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono font-bold text-amber-300">{r.code}</div>
                      <button
                        type="button"
                        onClick={() => handleCopyReferral(r)}
                        className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 hover:border-sky-400"
                        title="Klik untuk salin link pendaftaran referral partner ini"
                      >
                        {copiedId === r.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {m.referralCode}
                      </button>
                      <div className="mt-1">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                            r.status === "active"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-700 text-slate-300"
                          }`}
                        >
                          {r.status === "active" ? "Aktif" : "Dijeda"}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="font-extrabold text-white">{r.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-300">
                        PIC: {r.picName} · {r.city}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {r.email} {r.phone ? `· ${r.phone}` : ""}
                      </div>
                      {r.territory && (
                        <div className="mt-0.5 text-[10px] text-indigo-300">
                          Wilayah: {r.territory}
                        </div>
                      )}
                      {r.bankName && (
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          Bank: {r.bankName} {r.bankAccountNumber}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 align-top">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${rule.badgeClass}`}
                      >
                        Lv.{rule.levelNumber} {rule.shortLabel}
                      </span>
                      <div className="mt-1.5">
                        <select
                          aria-label={`Ubah level ${r.name}`}
                          value={r.tier}
                          onChange={(e) => {
                            const nextTier = e.target.value as ResellerTierId;
                            onUpdateState((prev) =>
                              changeResellerTierInState(prev, r.id, nextTier, true),
                            );
                            const nextRule = getResellerTierRule(nextTier);
                            onToast(
                              `Level ${r.name} diubah ke ${nextRule.label} (Komisi ${Math.round(
                                nextRule.defaultCommissionRate * 100,
                              )}% / Renewal ${Math.round(nextRule.defaultRecurringRate * 100)}%).`,
                            );
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] font-semibold text-slate-200"
                        >
                          {RESELLER_TIER_RULES.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              Ubah → {opt.shortLabel} ({Math.round(opt.defaultCommissionRate * 100)}%)
                            </option>
                          ))}
                        </select>
                      </div>
                      {m.isUpgradeEligible && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateState((prev) =>
                              changeResellerTierInState(prev, r.id, m.recommendedTier, true),
                            );
                            onToast(
                              `${r.name} dinaikkan otomatis ke ${recRule.label}!`,
                            );
                          }}
                          className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-600/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-600/35"
                        >
                          <ArrowUpRight className="h-3 w-3" /> Naik ke {recRule.shortLabel}
                        </button>
                      )}
                    </td>

                    <td className="px-3 py-3 text-center align-top">
                      <div className="text-base font-black text-white">
                        {m.activeTenantsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {m.activeDealsCount} deal aktif
                      </div>
                      {m.linkedTenants.length > 0 && (
                        <div className="mt-1 space-y-0.5 text-[10px] text-sky-300">
                          {m.linkedTenants.slice(0, 2).map((t) => (
                            <div key={t.id} className="truncate max-w-[130px] mx-auto">
                              • {t.companyName}
                            </div>
                          ))}
                          {m.linkedTenants.length > 2 && (
                            <div className="text-slate-400">
                              +{m.linkedTenants.length - 2} lainnya
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right align-top">
                      <div className="text-sm font-black text-white">
                        {Math.round(r.commissionRate * 100)}%
                      </div>
                      <div className="text-[10px] text-cyan-300">
                        Renewal{" "}
                        {Math.round(
                          (r.recurringCommissionRate ?? rule.defaultRecurringRate) * 100,
                        )}
                        %
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right align-top">
                      <div className="font-bold text-emerald-400">
                        {formatIdr(m.totalEarnedIdr)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Cair: {formatIdr(m.totalPaidIdr)}
                      </div>
                      <div
                        className={`text-[10px] font-bold ${
                          m.pendingPayableIdr > 0 ? "text-amber-300" : "text-slate-500"
                        }`}
                      >
                        Sisa: {formatIdr(m.pendingPayableIdr)}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right align-top">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAssignModalResellerId(r.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
                          title="Kaitkan klien tenant ke reseller ini"
                        >
                          <Users className="h-3 w-3" /> Klien
                        </button>
                        <button
                          type="button"
                          onClick={() => openPayoutModal(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                          title="Cairkan komisi ke rekening partner & catat Jurnal PSAK"
                        >
                          <Banknote className="h-3 w-3" /> Cairkan
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                          title="Edit profil & rekening partner"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus = r.status === "active" ? "paused" : "active";
                            onUpdateState((prev) =>
                              updateResellerInState(prev, r.id, { status: nextStatus }),
                            );
                            onToast(
                              `Status ${r.name} diubah menjadi ${
                                nextStatus === "active" ? "Aktif" : "Dijeda"
                              }.`,
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-slate-700"
                          title={r.status === "active" ? "Jeda partner" : "Aktifkan kembali"}
                        >
                          {r.status === "active" ? (
                            <PauseCircle className="h-3 w-3" />
                          ) : (
                            <PlayCircle className="h-3 w-3 text-emerald-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              typeof window !== "undefined" &&
                              !window.confirm(
                                `Hapus partner reseller "${r.name}" (${r.code}) dari daftar?`,
                              )
                            ) {
                              return;
                            }
                            onUpdateState((prev) => deleteResellerInState(prev, r.id));
                            onToast(`Partner reseller ${r.name} dihapus.`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                          title="Hapus partner reseller"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* RIWAYAT PENCAIRAN KOMISI (PAYOUT LEDGER) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">
              Riwayat Pencairan Komisi Reseller (Payout Ledger)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Setiap payout otomatis menjurnal Dr 2102 Hutang Komisi / Cr 1101 Bank BCA
          </span>
        </div>

        {payouts.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-400">
            Belum ada transaksi pencairan komisi. Klik tombol <strong>Cairkan</strong> pada salah satu partner di tabel atas untuk mencatat transfer komisi dan otomatis membuat jurnal akuntansi PSAK.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">No. Payout</th>
                  <th className="px-3 py-2">Tanggal</th>
                  <th className="px-3 py-2">Partner</th>
                  <th className="px-3 py-2">Tujuan Transfer &amp; Ref</th>
                  <th className="pl-3 py-2 text-right">Nominal Dicairkan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-cyan-300">
                      {p.payoutNumber}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{p.paidAt}</td>
                    <td className="px-3 py-2.5 font-bold text-white">
                      {p.resellerCode} · {p.resellerName}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">
                      {p.bankName} {p.bankAccountNumber} · Ref:{" "}
                      <span className="font-mono text-amber-300">{p.transferRef}</span>
                    </td>
                    <td className="pl-3 py-2.5 text-right font-black text-emerald-400">
                      {formatIdr(p.amountIdr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL TAMBAH / EDIT RESELLER LENGKAP */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-extrabold text-white">
                  {form.editingId ? "Edit Partner Reseller" : "Tambah Partner Reseller Baru"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Nama Perusahaan / Partner Perorangan *
                  </label>
                  <input
                    required
                    placeholder="Contoh: CV Mitra Digital Bojonegoro / Budi Santoso"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Level / Jenjang Reseller (Otomatis Mengatur Rekomendasi % Komisi) *
                  </label>
                  <select
                    value={form.tier}
                    onChange={(e) => handleTierSelectInForm(e.target.value as ResellerTierId)}
                    className="mt-1 w-full rounded-xl border border-indigo-500/50 bg-slate-950 px-3 py-2 font-bold text-white"
                  >
                    {RESELLER_TIER_RULES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} — Komisi {Math.round(r.defaultCommissionRate * 100)}% / Renewal{" "}
                        {Math.round(r.defaultRecurringRate * 100)}% (Syarat ≥ {r.minActiveTenants}{" "}
                        klien)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Komisi Penjualan Awal (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={form.commissionRatePct}
                    onChange={(e) =>
                      setForm({ ...form, commissionRatePct: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Komisi Perpanjangan / Recurring (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={form.recurringCommissionRatePct}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        recurringCommissionRatePct: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Nama PIC / Kontak Utama *
                  </label>
                  <input
                    required
                    placeholder="Nama lengkap PIC"
                    value={form.picName}
                    onChange={(e) => setForm({ ...form, picName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    No. WhatsApp / HP
                  </label>
                  <input
                    placeholder="0812xxxxxxxx"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Email Partner *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="partner@domain.id"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Kota Domisili
                  </label>
                  <input
                    placeholder="Contoh: Bojonegoro / Kediri / Surabaya"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Wilayah Garapan (Territory)
                  </label>
                  <input
                    placeholder="Contoh: Bojonegoro, Tuban & Lamongan"
                    value={form.territory}
                    onChange={(e) => setForm({ ...form, territory: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300">
                    Kode Referral (Kosongkan = Auto)
                  </label>
                  <input
                    placeholder="Contoh: REF-BOJONEGORO"
                    value={form.referralCode}
                    onChange={(e) => setForm({ ...form, referralCode: e.target.value.toUpperCase() })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>

              {/* REKENING PAYOUT KOMISI */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-[11px] font-extrabold text-emerald-300">
                  Rekening Pencairan Komisi (Payout) &amp; NPWP
                </div>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                  <input
                    placeholder="Nama Bank (BCA / BRI / Mandiri)"
                    value={form.bankName}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                  <input
                    placeholder="Nomor Rekening"
                    value={form.bankAccountNumber}
                    onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                  <input
                    placeholder="Atas Nama Rekening"
                    value={form.bankAccountHolder}
                    onChange={(e) => setForm({ ...form, bankAccountHolder: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                </div>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  <input
                    placeholder="NPWP Partner (opsional untuk PPh 21/23)"
                    value={form.npwp}
                    onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                  <select
                    value={form.parentResellerId}
                    onChange={(e) => setForm({ ...form, parentResellerId: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">Induk Langsung: PT WACRM Digital Nusantara</option>
                    {state.resellers
                      .filter(
                        (r) =>
                          r.id !== form.editingId &&
                          (r.tier === "master_distributor" || r.tier === "platinum"),
                      )
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          Sub-Reseller di bawah: {r.code} {r.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <textarea
                rows={2}
                placeholder="Catatan perjanjian / target kuartalan (opsional)..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-extrabold text-white hover:bg-emerald-500"
                >
                  {form.editingId ? "Simpan Perubahan" : "Daftarkan Partner Reseller"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KAITKAN KLIEN (TENANT) KE RESELLER */}
      {assignReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-sky-400" />
                  Klien Binaan — {assignReseller.name} ({assignReseller.code})
                </h3>
                <p className="text-[11px] text-slate-400">
                  Centang atau klik untuk menautkan / melepaskan perusahaan tenant ke partner ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalResellerId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1 text-xs">
              {state.tenants.length === 0 ? (
                <p className="text-slate-400">Belum ada data tenant.</p>
              ) : (
                state.tenants.map((t) => {
                  const isMine = t.resellerId === assignReseller.id;
                  const otherReseller =
                    t.resellerId && !isMine
                      ? state.resellers.find((r) => r.id === t.resellerId)
                      : null;
                  const tenantLicense = state.licenses.find((l) => l.tenantId === t.id);
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                        isMine
                          ? "border-emerald-500/40 bg-emerald-950/25"
                          : "border-slate-800 bg-slate-950/70"
                      }`}
                    >
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {t.companyName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {t.picName} · {t.city}
                          {tenantLicense
                            ? ` · Paket ${tenantLicense.editionId.toUpperCase()} · MRR ${formatIdr(tenantLicense.monthlyValueIdr)}`
                            : ` · ${t.industry}`}
                        </div>
                        {otherReseller && (
                          <div className="text-[10px] text-amber-300">
                            Saat ini di bawah: {otherReseller.code} {otherReseller.name}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextResellerId = isMine ? null : assignReseller.id;
                          onUpdateState((prev) =>
                            assignTenantToResellerInState(prev, t.id, nextResellerId),
                          );
                          onToast(
                            isMine
                              ? `${t.companyName} dilepas dari ${assignReseller.name}.`
                              : `${t.companyName} berhasil dikaitkan ke ${assignReseller.name}.`,
                          );
                        }}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                          isMine
                            ? "border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30"
                            : "bg-sky-600 text-white hover:bg-sky-500"
                        }`}
                      >
                        {isMine ? "Lepaskan" : "Kaitkan"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setAssignModalResellerId(null)}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PENCAIRAN KOMISI (PAYOUT + JURNAL PSAK) */}
      {payoutReseller && payoutMetrics && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <Banknote className="h-5 w-5 text-emerald-400" />
                Cairkan Komisi Partner
              </h3>
              <button
                type="button"
                onClick={() => setPayoutModalResellerId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1">
              <div className="font-bold text-white">
                {payoutReseller.code} · {payoutReseller.name}
              </div>
              <div className="text-slate-400">
                Rekening: {payoutReseller.bankName || "Belum diatur"}{" "}
                {payoutReseller.bankAccountNumber || ""} ({payoutReseller.bankAccountHolder || payoutReseller.picName})
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-800">
                <span className="text-slate-400">Sisa Komisi Belum Cair:</span>
                <span className="font-black text-amber-300">
                  {formatIdr(payoutMetrics.pendingPayableIdr)}
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmitPayout} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300">
                  Nominal Pencairan (IDR) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-bold text-emerald-300"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300">
                  Nomor Referensi Bukti Transfer *
                </label>
                <input
                  required
                  value={payoutBankRef}
                  onChange={(e) => setPayoutBankRef(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300">
                  Catatan Pencairan
                </label>
                <input
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-200">
                Otomatis membukukan Jurnal Double-Entry PSAK: <strong>Dr 2102 Hutang Komisi Reseller</strong> ·{" "}
                <strong>Cr 1101 Kas &amp; Bank BCA Operasional</strong>.
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayoutModalResellerId(null)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-extrabold text-white hover:bg-emerald-500"
                >
                  Konfirmasi &amp; Cairkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
