"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  FileBadge2,
  History,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  computeExpiryDateFromDuration,
  issueSignedLicenseKey,
  parseIsoCalendarDate,
  PUBLISHER_EDITIONS,
  V53_EDITION_CAPABILITY_MATRIX,
  verifySignedLicenseKey,
} from "@/lib/license-engine";
import type { LicenseDurationMutationOptions } from "@/lib/publisher-store";
import {
  formatIdr,
  type BillingCycle,
  type EditionId,
  type LicenseRecord,
  type PublisherEmsState,
} from "@/lib/publisher-types";

const DURATION_PRESETS: Array<{ days: number; label: string; sub: string }> = [
  { days: 7, label: "7 Hari", sub: "1 Minggu" },
  { days: 14, label: "14 Hari", sub: "2 Minggu" },
  { days: 30, label: "30 Hari", sub: "1 Bulan" },
  { days: 60, label: "60 Hari", sub: "2 Bulan" },
  { days: 90, label: "90 Hari", sub: "3 Bulan" },
  { days: 180, label: "180 Hari", sub: "6 Bulan" },
  { days: 365, label: "365 Hari", sub: "1 Tahun" },
];

function computeRemainingDays(expiresAt: string): { cleanDate: string; daysLeft: number } {
  const cleanDate = (expiresAt || "").slice(0, 10);
  const parsed = Date.parse(`${cleanDate}T23:59:59.000Z`);
  if (Number.isNaN(parsed)) {
    return { cleanDate: expiresAt || "-", daysLeft: 0 };
  }
  const diffMs = parsed - Date.now();
  const daysLeft = diffMs <= 0 ? 0 : Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return { cleanDate, daysLeft };
}

interface LicenseManagerViewProps {
  state: PublisherEmsState;
  onIssueLicense: (input: {
    tenantId: string;
    editionId: EditionId;
    billingCycle: BillingCycle;
    maxSeats: number;
    expiryYear: number;
    expiryMonth: number;
    durationDays?: number;
    expiresAt?: string;
    domain: string;
    notes: string;
  }) => void;
  onMutateLicense: (
    licenseId: string,
    action: "renew_12m" | "suspend" | "reactivate" | "revoke" | "upgrade" | "configure_plan",
    upgradeEdition?: EditionId,
    options?: LicenseDurationMutationOptions,
  ) => void;
  onDeleteLicense?: (licenseId: string) => void;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

const STATUS_STYLE: Record<LicenseRecord["status"], string> = {
  active: "bg-emerald-500/20 text-emerald-300",
  trial: "bg-cyan-500/20 text-cyan-300",
  grace_period: "bg-amber-500/20 text-amber-300",
  suspended: "bg-orange-500/20 text-orange-300",
  expired: "bg-rose-500/20 text-rose-300",
  revoked: "bg-red-500/20 text-red-300",
};

export function LicenseManagerView({
  state,
  onIssueLicense,
  onMutateLicense,
  onDeleteLicense,
  onToast,
}: LicenseManagerViewProps) {
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [certLicense, setCertLicense] = useState<LicenseRecord | null>(null);
  const [editingLicense, setEditingLicense] = useState<LicenseRecord | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<ReturnType<typeof verifySignedLicenseKey> | null>(
    null,
  );

  const default30 = computeExpiryDateFromDuration({ durationDays: 30, mode: "from_today" });
  const [form, setForm] = useState({
    tenantId: state.tenants[0]?.id ?? "",
    editionId: "enterprise" as EditionId,
    billingCycle: "trial" as BillingCycle,
    maxSeats: 50,
    expiryYear: default30.expiryYear,
    expiryMonth: default30.expiryMonth,
    durationMode: "days" as "days" | "date",
    durationDays: 30,
    expiresAt: default30.expiresAt,
    domain: "",
    notes: "",
  });

  const [durationForm, setDurationForm] = useState({
    editionId: "sovereign" as EditionId,
    billingCycle: "trial" as BillingCycle,
    inputMode: "days" as "days" | "date",
    durationDays: 30,
    calculationMode: "from_today" as "from_today" | "extend_current",
    expiresAt: default30.expiresAt,
    maxSeats: 9999,
    notes: "",
  });

  const filteredLicenses = state.licenses.filter((l) =>
    filterStatus === "all" ? true : l.status === filterStatus,
  );

  function openDurationModal(lic: LicenseRecord, suggestedEdition?: EditionId) {
    const targetEd = suggestedEdition ?? lic.editionId;
    const spec = PUBLISHER_EDITIONS[targetEd];
    const targetSeats =
      suggestedEdition && suggestedEdition !== lic.editionId
        ? Math.max(lic.maxSeats, spec.defaultSeats)
        : lic.maxSeats;
    const preset30 = computeExpiryDateFromDuration({ durationDays: 30, mode: "from_today" });
    setEditingLicense(lic);
    setDurationForm({
      editionId: targetEd,
      billingCycle: lic.billingCycle === "trial" || lic.status === "trial" ? "trial" : lic.billingCycle,
      inputMode: "days",
      durationDays: 30,
      calculationMode: "from_today",
      expiresAt: preset30.expiresAt,
      maxSeats: targetSeats,
      notes: lic.notes || "",
    });
  }

  const durationPreview = useMemo(() => {
    if (!editingLicense) return null;
    const resolved =
      durationForm.inputMode === "date"
        ? parseIsoCalendarDate(durationForm.expiresAt) ??
          computeExpiryDateFromDuration({ durationDays: 30, mode: "from_today" })
        : computeExpiryDateFromDuration({
            durationDays: Math.max(1, Math.min(3650, durationForm.durationDays || 1)),
            baseDate: editingLicense.expiresAt,
            mode: durationForm.calculationMode,
          });
    const key = issueSignedLicenseKey({
      editionId: durationForm.editionId,
      expiryYear: resolved.expiryYear,
      expiryMonth: resolved.expiryMonth,
      expiryDay: resolved.expiryDay,
      maxSeats: durationForm.maxSeats,
    });
    const { daysLeft } = computeRemainingDays(resolved.expiresAt);
    return { ...resolved, key, daysLeft };
  }, [editingLicense, durationForm]);

  const issuePreview = useMemo(() => {
    const resolved =
      form.durationMode === "date"
        ? parseIsoCalendarDate(form.expiresAt) ??
          computeExpiryDateFromDuration({ durationDays: 30, mode: "from_today" })
        : computeExpiryDateFromDuration({
            durationDays: Math.max(1, Math.min(3650, form.durationDays || 1)),
            mode: "from_today",
          });
    const key = issueSignedLicenseKey({
      editionId: form.editionId,
      expiryYear: resolved.expiryYear,
      expiryMonth: resolved.expiryMonth,
      expiryDay: resolved.expiryDay,
      maxSeats: form.maxSeats,
    });
    return { ...resolved, key };
  }, [form]);

  function handleIssueSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.tenantId) {
      onToast("Pilih perusahaan tenant terlebih dahulu.", "error");
      return;
    }
    onIssueLicense({
      tenantId: form.tenantId,
      editionId: form.editionId,
      billingCycle: form.billingCycle,
      maxSeats: form.maxSeats,
      expiryYear: issuePreview.expiryYear,
      expiryMonth: issuePreview.expiryMonth,
      durationDays: form.durationMode === "days" ? form.durationDays : undefined,
      expiresAt: issuePreview.expiresAt,
      domain: form.domain,
      notes: form.notes,
    });
    setShowIssueModal(false);
  }

  function handleDurationSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingLicense || !durationPreview) return;
    onMutateLicense(editingLicense.id, "configure_plan", durationForm.editionId, {
      editionId: durationForm.editionId,
      billingCycle: durationForm.billingCycle,
      status: durationForm.billingCycle === "trial" ? "trial" : "active",
      durationDays: durationForm.inputMode === "days" ? durationForm.durationDays : undefined,
      expiresAt: durationPreview.expiresAt,
      calculationMode: durationForm.calculationMode,
      maxSeats: durationForm.maxSeats,
      notes: durationForm.notes,
    });
    setEditingLicense(null);
  }

  function handleVerifyTest(e: FormEvent) {
    e.preventDefault();
    if (!verifyInput.trim()) return;
    setVerifyResult(verifySignedLicenseKey(verifyInput));
  }

  function copyKey(key: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(key);
      onToast(`License Key ${key} disalin! Tempelkan di tab Edisi & Lisensi pada aplikasi WACRM.`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white">
            License Management System (LMS) — Penerbit WACRM
          </h2>
          <p className="text-xs text-slate-400">
            Terbitkan, verifikasi, perpanjang, upgrade, atau cabut License Key bertanda tangan
            kriptografi untuk seluruh instansi aplikasi WACRM pelanggan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowIssueModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> Terbitkan License Key Baru
        </button>
      </div>

      {/* Live Cryptographic Key Verifier */}
      <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/95 p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
          <ShieldCheck className="h-4 w-4" /> Verifikator Kriptografi License Key (Endpoint API:
          <code className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-emerald-300">
            POST /api/licenses/verify
          </code>
          )
        </div>
        <form onSubmit={handleVerifyTest} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={verifyInput}
            onChange={(e) => setVerifyInput(e.target.value.toUpperCase())}
            placeholder="Tempel License Key untuk menguji validitas signature & masa berlaku..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 font-mono text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400"
          >
            Uji Verifikasi Key
          </button>
        </form>
        {verifyResult && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              verifyResult.valid
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/40 bg-rose-500/10 text-rose-200"
            }`}
          >
            {verifyResult.valid ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  <strong>VALID &amp; ASLI</strong> · Edisi:{" "}
                  <strong>{verifyResult.editionName}</strong> · Kuota:{" "}
                  <strong>
                    {verifyResult.isUnlimitedSeats ? "Unlimited" : `${verifyResult.maxSeats} kursi`}
                  </strong>{" "}
                  · Berlaku s/d <strong>{verifyResult.expiresAt}</strong> · Sig:{" "}
                  <code className="font-mono">{verifyResult.signature}</code>
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{verifyResult.error}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* v5.3 Commercial 4-Edition Entitlement Reference (Synced with wacrm-seven-dusky.vercel.app) */}
      <div className="rounded-2xl border border-amber-500/35 bg-slate-900/95 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Katalog &amp; Diferensiasi 4 Edisi WACRM v5.3 (Sinkron dengan Aplikasi Klien)
            </h3>
            <p className="text-[11px] text-slate-400">
              Enterprise AI Suite dibatasi pada Pembukuan Operasional; Akuntansi PSAK/SPT, HRD Payroll CRUD+Print, ERP Korporat, Suite CRM/POS/SEO &amp; Strategi Marketing Enterprise 5-Agen AI dikunci eksklusif di Sovereign Corporate.
            </p>
          </div>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-extrabold text-amber-300">
            SYNC v5.3 · 4 EDISI AKTIF
          </span>
        </div>

        <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-4 text-xs">
          {(["starter", "pro", "enterprise", "sovereign"] as const).map((edId) => {
            const spec = PUBLISHER_EDITIONS[edId];
            return (
              <div
                key={edId}
                className={`rounded-xl border p-3 ${
                  edId === "sovereign"
                    ? "border-amber-500/45 bg-amber-950/20"
                    : edId === "enterprise"
                      ? "border-violet-500/35 bg-violet-950/15"
                      : edId === "pro"
                        ? "border-cyan-500/30 bg-cyan-950/15"
                        : "border-slate-800 bg-slate-950"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <strong className="text-white">{spec.name}</strong>
                  <span className="font-mono text-[10px] font-bold text-emerald-300">
                    {spec.monthlyPriceIdr === 0 ? "Rp 0" : `${formatIdr(spec.monthlyPriceIdr)}/bln`}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-amber-300">{spec.badge}</div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-slate-300">{spec.positioning}</p>
                <div className="mt-2 font-mono text-[10px] text-slate-400">
                  {spec.entitlements.length} entitlement · {spec.maxAiAgents} AI Agent ·{" "}
                  {spec.defaultSeats >= 9999 ? "Unlimited" : `${spec.defaultSeats}`} kursi
                </div>
              </div>
            );
          })}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/80">
          <table className="w-full min-w-[640px] text-left text-[11px]">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-3 py-2">Modul &amp; Kapabilitas v5.3</th>
                <th className="px-2 py-2 text-center">Starter</th>
                <th className="px-2 py-2 text-center">Growth Pro</th>
                <th className="px-2 py-2 text-center">Enterprise</th>
                <th className="px-2 py-2 text-center text-amber-300">Sovereign</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {V53_EDITION_CAPABILITY_MATRIX.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-1.5 text-slate-200">{row.label}</td>
                  {(["starter", "pro", "enterprise", "sovereign"] as const).map((edId) => (
                    <td key={edId} className="px-2 py-1.5 text-center font-bold">
                      {row.tiers[edId] ? (
                        <span className="text-emerald-400">✓</span>
                      ) : (
                        <span className="text-slate-600">🔒</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-2">
        {["all", "active", "trial", "grace_period", "suspended", "revoked"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize transition ${
              filterStatus === st
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {st === "all" ? `Semua (${state.licenses.length})` : st.replace("_", " ")}
          </button>
        ))}
      </div>

      {/* License Cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        {filteredLicenses.map((lic) => {
          const spec = PUBLISHER_EDITIONS[lic.editionId];
          const seatPct =
            lic.maxSeats >= 9999
              ? 18
              : Math.min(100, Math.round((lic.usedSeats / lic.maxSeats) * 100));
          const { cleanDate, daysLeft } = computeRemainingDays(lic.expiresAt);
          const isPerpetual = lic.billingCycle === "perpetual" || cleanDate.startsWith("2099");
          return (
            <article
              key={lic.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[lic.status]}`}
                    >
                      {lic.status.replace("_", " ")}
                    </span>
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                      {spec.name}
                    </span>
                    <span className="text-[11px] text-slate-400">{lic.billingCycle}</span>
                  </div>
                  <h3 className="mt-1.5 text-base font-extrabold text-white">{lic.tenantName}</h3>
                  <div className="text-xs text-slate-400">Domain: {lic.domain}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-extrabold text-emerald-400">
                    {formatIdr(lic.monthlyValueIdr)}/bln
                  </div>
                  <div className="text-[11px] text-slate-400">Exp: {cleanDate}</div>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold">
                    <Clock className="h-2.5 w-2.5 text-cyan-400" />
                    {isPerpetual ? (
                      <span className="text-emerald-300">Tanpa Batas</span>
                    ) : daysLeft > 0 ? (
                      <span className={daysLeft <= 7 ? "text-amber-300" : "text-cyan-300"}>
                        Sisa {daysLeft} hari
                      </span>
                    ) : (
                      <span className="text-rose-400">Kedaluwarsa</span>
                    )}
                  </div>
                </div>
              </div>

              {/* License Key Strip */}
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
                <div className="flex items-center gap-2 overflow-x-auto">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
                  <code className="font-mono text-xs font-bold text-emerald-300">
                    {lic.licenseKey}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => copyKey(lic.licenseKey)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                >
                  <Copy className="h-3 w-3" /> Salin Key
                </button>
              </div>

              {/* Seat Meter */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-slate-400">Kursi Aktif</div>
                  <div className="font-bold text-white">
                    {lic.usedSeats} / {lic.maxSeats >= 9999 ? "∞" : lic.maxSeats}
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${seatPct}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-slate-400">Agen AI</div>
                  <div className="font-bold text-white">{lic.maxAiAgents} Agen Otonom</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-slate-400">Maks Cabang</div>
                  <div className="font-bold text-white">
                    {lic.maxBranches >= 999 ? "Unlimited" : `${lic.maxBranches} cabang`}
                  </div>
                </div>
              </div>

              {/* Quick Trial / Duration Controls (14 / 30 / 60 / 90 Hari / Kustom) */}
              <div className="mt-3 rounded-xl border border-cyan-500/25 bg-cyan-950/20 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                    <CalendarClock className="h-3 w-3" /> Batas Waktu / Uji Coba
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {[14, 30, 60, 90].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() =>
                          onMutateLicense(lic.id, "configure_plan", lic.editionId, {
                            editionId: lic.editionId,
                            billingCycle: "trial",
                            status: "trial",
                            durationDays: days,
                            calculationMode: "from_today",
                            notes: `Uji coba ${days} hari (${spec.name})`,
                          })
                        }
                        title={`Set uji coba ${days} hari terhitung dari hari ini`}
                        className="rounded-md border border-cyan-500/30 bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-cyan-200 transition hover:bg-cyan-500 hover:text-slate-950"
                      >
                        {days} Hari
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => openDurationModal(lic)}
                      className="rounded-md bg-cyan-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 transition hover:bg-cyan-400"
                    >
                      Kustom / Tanggal…
                    </button>
                  </div>
                </div>
              </div>

              {/* Lifecycle Buttons */}
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => openDurationModal(lic)}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25"
                >
                  <CalendarClock className="h-3 w-3" /> Atur Durasi &amp; Paket
                </button>
                <button
                  type="button"
                  onClick={() => onMutateLicense(lic.id, "renew_12m")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  <RefreshCw className="h-3 w-3" /> Perpanjang +12 Bln
                </button>
                {lic.editionId !== "sovereign" && (
                  <button
                    type="button"
                    onClick={() =>
                      openDurationModal(
                        lic,
                        lic.editionId === "starter"
                          ? "pro"
                          : lic.editionId === "pro"
                            ? "enterprise"
                            : "sovereign",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-bold text-indigo-300 hover:bg-indigo-500/25"
                  >
                    <TrendingUp className="h-3 w-3" /> Upgrade Edisi
                  </button>
                )}
                {lic.status === "suspended" || lic.status === "grace_period" ? (
                  <button
                    type="button"
                    onClick={() => onMutateLicense(lic.id, "reactivate")}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25"
                  >
                    <PlayCircle className="h-3 w-3" /> Aktifkan
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onMutateLicense(lic.id, "suspend")}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
                  >
                    <PauseCircle className="h-3 w-3" /> Tangguhkan
                  </button>
                )}
                {lic.status !== "revoked" && (
                  <button
                    type="button"
                    onClick={() => onMutateLicense(lic.id, "revoke")}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                  >
                    <Ban className="h-3 w-3" /> Cabut
                  </button>
                )}
                {onDeleteLicense && (
                  <button
                    type="button"
                    title="Hapus kartu lisensi ini secara permanen dari daftar M04"
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Hapus permanen lisensi "${lic.tenantName}" (${lic.domain}) dari M04 License Management?`,
                        )
                      ) {
                        return;
                      }
                      onDeleteLicense(lic.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/50 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                  >
                    <Trash2 className="h-3 w-3" /> Hapus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCertLicense(lic)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                >
                  <FileBadge2 className="h-3 w-3" /> Sertifikat
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <History className="h-4 w-4 text-amber-400" /> Audit Trail Penerbitan &amp; Verifikasi
          Lisensi
        </h3>
        <div className="mt-3 space-y-2 text-xs">
          {state.licenseLogs.slice(0, 12).map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2"
            >
              <div>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                  {log.action}
                </span>{" "}
                <strong className="text-white">{log.tenantName}</strong>{" "}
                <span className="font-mono text-[11px] text-slate-400">({log.licenseKey})</span>
                <div className="mt-0.5 text-[11px] text-slate-300">{log.detail}</div>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <div>{log.actor}</div>
                <div>{log.timestamp.slice(0, 19).replace("T", " ")}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ISSUE LICENSE MODAL */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                Terbitkan License Key WACRM Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleIssueSubmit} className="mt-4 space-y-3.5 text-xs">
              <label className="block font-semibold text-slate-300">
                Perusahaan Tenant (Master Data) *
                <select
                  required
                  value={form.tenantId}
                  onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {state.tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.companyName} ({t.domain})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-slate-300">
                  Edisi WACRM *
                  <select
                    value={form.editionId}
                    onChange={(e) => {
                      const nextEd = e.target.value as EditionId;
                      setForm({
                        ...form,
                        editionId: nextEd,
                        maxSeats: PUBLISHER_EDITIONS[nextEd].defaultSeats,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {Object.values(PUBLISHER_EDITIONS).map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.name} ({formatIdr(ed.monthlyPriceIdr)}/bln)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-semibold text-slate-300">
                  Siklus / Status
                  <select
                    value={form.billingCycle}
                    onChange={(e) =>
                      setForm({ ...form, billingCycle: e.target.value as BillingCycle })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="trial">Uji Coba (Trial)</option>
                    <option value="monthly">Bulanan (Monthly)</option>
                    <option value="annual">Tahunan (Annual)</option>
                    <option value="perpetual">Perpetual Corporate</option>
                  </select>
                </label>
              </div>

              {/* Duration Presets */}
              <div className="space-y-2 rounded-xl border border-cyan-500/30 bg-slate-950/80 p-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-cyan-300">
                  <span>Pilih Batasan Waktu Cepat</span>
                  <span className="font-mono text-emerald-300">Exp: {issuePreview.expiresAt}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                  {DURATION_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => {
                        const calc = computeExpiryDateFromDuration({
                          durationDays: p.days,
                          mode: "from_today",
                        });
                        setForm({
                          ...form,
                          durationMode: "days",
                          durationDays: p.days,
                          expiresAt: calc.expiresAt,
                          expiryYear: calc.expiryYear,
                          expiryMonth: calc.expiryMonth,
                        });
                      }}
                      className={`rounded-lg border px-1.5 py-1.5 text-center transition ${
                        form.durationMode === "days" && form.durationDays === p.days
                          ? "border-cyan-400 bg-cyan-500 text-slate-950 font-extrabold"
                          : "border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500/50"
                      }`}
                    >
                      <div className="text-[11px] font-bold">{p.label}</div>
                      <div className="text-[9px] opacity-80">{p.sub}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="block font-semibold text-slate-300">
                    Durasi Kustom (Hari)
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={form.durationDays}
                      onChange={(e) => {
                        const d = Math.max(1, Math.min(3650, Number.parseInt(e.target.value, 10) || 1));
                        const calc = computeExpiryDateFromDuration({ durationDays: d, mode: "from_today" });
                        setForm({
                          ...form,
                          durationMode: "days",
                          durationDays: d,
                          expiresAt: calc.expiresAt,
                          expiryYear: calc.expiryYear,
                          expiryMonth: calc.expiryMonth,
                        });
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="block font-semibold text-slate-300">
                    Atau Pilih Tanggal Exp
                    <input
                      type="date"
                      value={form.expiresAt}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          durationMode: "date",
                          expiresAt: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                  </label>
                  <label className="block font-semibold text-slate-300">
                    Maks Kursi (9999=∞)
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      required
                      value={form.maxSeats}
                      onChange={(e) =>
                        setForm({ ...form, maxSeats: Number.parseInt(e.target.value, 10) || 1 })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-200">
                  Preview Key: <strong>{issuePreview.key}</strong>
                </div>
              </div>

              <label className="block font-semibold text-slate-300">
                Domain Instansi (opsional)
                <input
                  value={form.domain}
                  onChange={(e) => setForm({ ...form, domain: e.target.value })}
                  placeholder="otomatis mengikuti Master Data tenant"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>

              <label className="block font-semibold text-slate-300">
                Catatan Penerbitan
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Misal: Uji coba 30 hari Sovereign Corporate"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  Generate &amp; Terbitkan Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIGURE DURATION / TRIAL / UPGRADE MODAL */}
      {editingLicense && durationPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-400">
                  Pengaturan Batas Waktu, Uji Coba &amp; Upgrade Paket
                </div>
                <h3 className="mt-0.5 text-base font-extrabold text-white">
                  {editingLicense.tenantName}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Saat ini: <strong>{PUBLISHER_EDITIONS[editingLicense.editionId].name}</strong> ·{" "}
                  {editingLicense.billingCycle} · Exp{" "}
                  <strong className="text-slate-200">{editingLicense.expiresAt.slice(0, 10)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLicense(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleDurationSubmit} className="mt-4 space-y-4 text-xs">
              {/* Edition + Billing Cycle */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-300">
                  Paket / Edisi WACRM
                  <select
                    value={durationForm.editionId}
                    onChange={(e) => {
                      const nextEd = e.target.value as EditionId;
                      setDurationForm({
                        ...durationForm,
                        editionId: nextEd,
                        maxSeats: PUBLISHER_EDITIONS[nextEd].defaultSeats,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {Object.values(PUBLISHER_EDITIONS).map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.name} ({formatIdr(ed.monthlyPriceIdr)}/bln)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-semibold text-slate-300">
                  Mode Status &amp; Siklus
                  <select
                    value={durationForm.billingCycle}
                    onChange={(e) =>
                      setDurationForm({
                        ...durationForm,
                        billingCycle: e.target.value as BillingCycle,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="trial">Uji Coba (Trial Terbatas)</option>
                    <option value="monthly">Berbayar Bulanan (Monthly)</option>
                    <option value="annual">Berbayar Tahunan (Annual)</option>
                    <option value="perpetual">Perpetual Corporate</option>
                  </select>
                </label>
              </div>

              {/* Quick Duration Presets: 7, 14, 30, 60, 90, 180, 365 Hari */}
              <div className="space-y-2.5 rounded-xl border border-cyan-500/30 bg-slate-950/80 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-cyan-300">
                    Pilih Batas Waktu (7 / 14 / 30 / 60 / 90 / 180 / 365 Hari atau Bebas)
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                  {DURATION_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => {
                        const calc = computeExpiryDateFromDuration({
                          durationDays: p.days,
                          baseDate: editingLicense.expiresAt,
                          mode: durationForm.calculationMode,
                        });
                        setDurationForm({
                          ...durationForm,
                          inputMode: "days",
                          durationDays: p.days,
                          expiresAt: calc.expiresAt,
                        });
                      }}
                      className={`rounded-lg border px-1.5 py-2 text-center transition ${
                        durationForm.inputMode === "days" && durationForm.durationDays === p.days
                          ? "border-cyan-400 bg-cyan-500 font-extrabold text-slate-950 shadow-sm"
                          : "border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500/60"
                      }`}
                    >
                      <div className="text-[11px] font-bold">{p.label}</div>
                      <div className="text-[9px] opacity-80">{p.sub}</div>
                    </button>
                  ))}
                </div>

                {/* Calculation Mode */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDurationForm({
                        ...durationForm,
                        inputMode: "days",
                        calculationMode: "from_today",
                      })
                    }
                    className={`rounded-xl border px-3 py-2 text-left text-[11px] transition ${
                      durationForm.inputMode === "days" &&
                      durationForm.calculationMode === "from_today"
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-200 font-bold"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <div>Mulai dari Hari Ini</div>
                    <div className="text-[10px] font-normal opacity-80">
                      Reset / uji coba baru 14–90 hari
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDurationForm({
                        ...durationForm,
                        inputMode: "days",
                        calculationMode: "extend_current",
                      })
                    }
                    className={`rounded-xl border px-3 py-2 text-left text-[11px] transition ${
                      durationForm.inputMode === "days" &&
                      durationForm.calculationMode === "extend_current"
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-200 font-bold"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <div>Tambah ke Sisa Masa Aktif</div>
                    <div className="text-[10px] font-normal opacity-80">
                      Akumulasi di atas Exp saat ini
                    </div>
                  </button>
                </div>

                {/* Custom Days + Exact Date + Max Seats */}
                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
                  <label className="block font-semibold text-slate-300">
                    Jumlah Hari Kustom
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={durationForm.durationDays}
                      onChange={(e) => {
                        const d = Math.max(1, Math.min(3650, Number.parseInt(e.target.value, 10) || 1));
                        const calc = computeExpiryDateFromDuration({
                          durationDays: d,
                          baseDate: editingLicense.expiresAt,
                          mode: durationForm.calculationMode,
                        });
                        setDurationForm({
                          ...durationForm,
                          inputMode: "days",
                          durationDays: d,
                          expiresAt: calc.expiresAt,
                        });
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="block font-semibold text-slate-300">
                    Atau Pilih Tanggal Pasti
                    <input
                      type="date"
                      value={durationForm.inputMode === "date" ? durationForm.expiresAt : durationPreview.expiresAt}
                      onChange={(e) =>
                        setDurationForm({
                          ...durationForm,
                          inputMode: "date",
                          expiresAt: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                  </label>
                  <label className="block font-semibold text-slate-300">
                    Maks Kursi (9999=∞)
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={durationForm.maxSeats}
                      onChange={(e) =>
                        setDurationForm({
                          ...durationForm,
                          maxSeats: Number.parseInt(e.target.value, 10) || 1,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                  </label>
                </div>
              </div>

              {/* Notes */}
              <label className="block font-semibold text-slate-300">
                Catatan Perubahan (Audit Trail)
                <input
                  value={durationForm.notes}
                  onChange={(e) => setDurationForm({ ...durationForm, notes: e.target.value })}
                  placeholder="Misal: Uji coba 60 hari Sovereign Corporate untuk evaluasi cabang"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>

              {/* Real-Time Preview */}
              <div className="space-y-1.5 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-emerald-300">Pratinjau Hasil &amp; Sinkronisasi</span>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-200">
                    Exp Baru: {durationPreview.expiresAt} ({durationPreview.daysLeft} hari)
                  </span>
                </div>
                <div className="font-mono text-xs font-bold text-white">
                  Key Baru: <span className="text-emerald-300">{durationPreview.key}</span>
                </div>
                <p className="text-[10px] text-slate-400">
                  Key bertanda tangan kriptografi baru akan diterbitkan otomatis dengan tanggal
                  kedaluwarsa presisi harian (<code>YYMMDD</code>) dan langsung disinkronkan ke
                  server aplikasi klien (Neon DB).
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingLicense(null)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-500 px-5 py-2 font-extrabold text-slate-950 hover:bg-cyan-400"
                >
                  Simpan Batas Waktu &amp; Perbarui Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LICENSE CERTIFICATE MODAL */}
      {certLicense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-amber-400/40 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Sertifikat Lisensi Perangkat Lunak Resmi
                </div>
                <div className="text-lg font-extrabold text-white">{state.profile.companyName}</div>
              </div>
              <button
                type="button"
                onClick={() => setCertLicense(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
                <div className="text-[10px] uppercase text-emerald-300">Official License Key</div>
                <div className="mt-1 font-mono text-base font-extrabold text-white">
                  {certLicense.licenseKey}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <div>
                  <span className="text-slate-400">Dilisensikan Kepada:</span>
                  <div className="font-bold text-white">{certLicense.tenantName}</div>
                </div>
                <div>
                  <span className="text-slate-400">Domain Terikat:</span>
                  <div className="font-mono text-white">{certLicense.domain}</div>
                </div>
                <div>
                  <span className="text-slate-400">Edisi Produk:</span>
                  <div className="font-bold text-indigo-300">
                    {PUBLISHER_EDITIONS[certLicense.editionId].name}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Masa Berlaku:</span>
                  <div className="font-bold text-white">
                    {certLicense.issuedAt} s/d {certLicense.expiresAt}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Kuota Kursi &amp; AI:</span>
                  <div className="font-bold text-white">
                    {certLicense.maxSeats >= 9999 ? "Unlimited" : certLicense.maxSeats} pengguna ·{" "}
                    {certLicense.maxAiAgents} Agen AI
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">NPWP Penerbit:</span>
                  <div className="font-mono text-white">{state.profile.npwp}</div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => copyKey(certLicense.licenseKey)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-200 hover:bg-slate-800"
                >
                  Salin License Key
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl bg-amber-400 px-4 py-2 font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  Cetak / Simpan PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
