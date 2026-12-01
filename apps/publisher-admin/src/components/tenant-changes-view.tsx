"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Download,
  Flag,
  History,
  MessageCircle,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { PublisherCompanyProfile, TenantCustomerRecord } from "@/lib/publisher-types";
import {
  buildCustomerChangesCsv,
  buildCustomerChangesPrintHtml,
  getRequestedIndustryCode,
  CHANGE_SOURCE_LABELS,
  CHANGE_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  type CustomerChangeLogRecord,
  type CustomerChangeReviewStatus,
  type CustomerChangeType,
} from "@/lib/tenant-change-engine";

interface TenantChangesViewProps {
  profile: PublisherCompanyProfile;
  tenants: TenantCustomerRecord[];
  changes: CustomerChangeLogRecord[];
  syncing: boolean;
  initialEmailFilter?: string;
  onSyncNow: () => void;
  onApplyToMaster: (change: CustomerChangeLogRecord) => void;
  onApplyIndustry: (change: CustomerChangeLogRecord) => Promise<void>;
  onOpenIndustryTemplates: () => void;
  onUpdateStatus: (
    id: string,
    reviewStatus: CustomerChangeReviewStatus,
    note?: string,
  ) => void;
  onMarkAllRead: () => void;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

function buildWaLink(phone: string | undefined, message: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  if (digits.length < 9) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function TenantChangesView({
  profile,
  tenants,
  changes,
  syncing,
  initialEmailFilter = "",
  onSyncNow,
  onApplyToMaster,
  onApplyIndustry,
  onOpenIndustryTemplates,
  onUpdateStatus,
  onMarkAllRead,
  onToast,
}: TenantChangesViewProps) {
  const [search, setSearch] = useState(initialEmailFilter);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [applyingIndustry, setApplyingIndustry] = useState<string | null>(null);
  const [openFlagId, setOpenFlagId] = useState<string | null>(null);

  const tenantByEmail = useMemo(
    () => new Map(tenants.map((t) => [t.picEmail.toLowerCase(), t])),
    [tenants],
  );

  const counts = useMemo(
    () => ({
      total: changes.length,
      unread: changes.filter((c) => c.reviewStatus === "unread").length,
      flagged: changes.filter((c) => c.reviewStatus === "flagged").length,
      synced: changes.filter((c) => c.reviewStatus === "synced_to_crm").length,
    }),
    [changes],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return changes.filter((c) => {
      if (statusFilter !== "all" && c.reviewStatus !== statusFilter) return false;
      if (typeFilter !== "all" && c.changeType !== typeFilter) return false;
      if (q) {
        const hitBase =
          c.businessName.toLowerCase().includes(q) ||
          c.tenantEmail.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q);
        const hitDiff = c.changedFields.some(
          (f) =>
            f.label.toLowerCase().includes(q) ||
            f.before.toLowerCase().includes(q) ||
            f.after.toLowerCase().includes(q),
        );
        if (!hitBase && !hitDiff) return false;
      }
      return true;
    });
  }, [changes, search, statusFilter, typeFilter]);

  function handleExportCsv() {
    const csv = buildCustomerChangesCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-perubahan-pelanggan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`CSV Audit Perubahan Pelanggan (${filtered.length} baris) berhasil diunduh!`);
  }

  function handlePrintAudit() {
    const html = buildCustomerChangesPrintHtml(filtered, profile);
    const win = window.open("", "_blank", "width=1024,height=760");
    if (!win) {
      onToast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak laporan audit.", "error");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    onToast("Laporan Audit Perubahan Data Pelanggan (A4) siap dicetak!");
  }

  return (
    <div className="space-y-5">
      {/* Banner Header */}
      <div className="rounded-3xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-amber-950/25 to-slate-900 p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-extrabold text-amber-200">
              <BellRing className="h-3.5 w-3.5" />
              MONITORING REAL-TIME PERUBAHAN DATA PELANGGAN (NEON AUDIT LOG)
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-white">
              Notifikasi &amp; Log Perubahan Data Pelanggan (Before &rarr; After Diff)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Setiap kali pelanggan mengubah <strong>Nama Usaha, PIC, WhatsApp, Domisili Usaha (Desa/Kecamatan/Kabupaten/Provinsi), NPWP, Alamat, Custom Domain, maupun Reset Kata Sandi</strong> di aplikasi WACRM, sistem otomatis merekam perbandingan nilai lama vs baru dan memperbarui Sensus UMKM berdasarkan domisili usaha secara real-time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Tarik Perubahan Live
            </button>
            {counts.unread > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Tandai Semua Dibaca ({counts.unread})
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintAudit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak A4
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Total Perubahan Terekam</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{counts.total}</div>
          <div className="mt-1 text-[11px] text-slate-400">Sinkron otomatis setiap 45 detik</div>
        </div>
        <div className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-4">
          <div className="text-[11px] font-bold uppercase text-amber-300">Belum Ditinjau (Unread)</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-200">{counts.unread}</div>
          <div className="mt-1 text-[11px] text-slate-400">Menunggu verifikasi / penerapan admin</div>
        </div>
        <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-4">
          <div className="text-[11px] font-bold uppercase text-rose-300">Perlu Verifikasi (Flagged)</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-200">{counts.flagged}</div>
          <div className="mt-1 text-[11px] text-slate-400">Perubahan sensitif (NPWP / Domain / Akun)</div>
        </div>
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4">
          <div className="text-[11px] font-bold uppercase text-emerald-300">Diterapkan ke Master/CRM</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-200">{counts.synced}</div>
          <div className="mt-1 text-[11px] text-slate-400">Data Master &amp; Lisensi sudah sinkron</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama usaha, email pelanggan, NPWP, atau field yang diubah..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white focus:border-amber-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200"
          >
            <option value="all">Semua Status ({counts.total})</option>
            <option value="unread">Belum Ditinjau ({counts.unread})</option>
            <option value="flagged">Perlu Verifikasi ({counts.flagged})</option>
            <option value="synced_to_crm">Diterapkan ke Master ({counts.synced})</option>
            <option value="acknowledged">Sudah Dicek</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200"
          >
            <option value="all">Semua Jenis Perubahan</option>
            {(Object.keys(CHANGE_TYPE_LABELS) as CustomerChangeType[]).map((k) => (
              <option key={k} value={k}>
                {CHANGE_TYPE_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Change Feed Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/60 p-10 text-center">
          <History className="mx-auto h-10 w-10 text-slate-500" />
          <h3 className="mt-3 text-sm font-extrabold text-white">
            {changes.length === 0
              ? "Belum Ada Perubahan Data dari Pelanggan"
              : "Tidak Ada Catatan yang Cocok dengan Filter"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400">
            Saat pelanggan mengedit <strong>Profil Toko / NPWP / WhatsApp / Kota</strong> di menu Pengaturan, memperbarui data <strong>Program Desa Digital</strong>, atau melakukan <strong>Reset Kata Sandi</strong> di aplikasi WACRM, notifikasi &amp; perbandingan field (Sebelum &rarr; Sesudah) akan otomatis muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((chg) => {
            const matchedTenant = tenantByEmail.get(chg.tenantEmail.toLowerCase());
            const latestPhone =
              chg.changedFields.find((f) => f.field === "phone")?.after ||
              matchedTenant?.picWhatsapp;
            const waHref = buildWaLink(
              latestPhone,
              `Halo ${chg.businessName}, kami dari Tim Publisher WACRM mengonfirmasi pembaruan data usaha Anda (${chg.changedFields.map((f) => f.label).join(", ")}). Apakah perubahan ini benar dilakukan oleh Anda?`,
            );
            const hasMasterApplicableFields = chg.changedFields.some((f) =>
              ["businessName", "fullName", "phone", "city", "npwp", "customDomain"].includes(
                f.field,
              ),
            );
            const requestedIndustryCode = getRequestedIndustryCode(chg);
            const isUnread = chg.reviewStatus === "unread";
            const isFlagged = chg.reviewStatus === "flagged";

            return (
              <div
                key={chg.id}
                className={`rounded-2xl border p-5 transition ${
                  isFlagged
                    ? "border-rose-500/50 bg-rose-950/15"
                    : isUnread
                      ? "border-amber-400/50 bg-slate-900 shadow-lg shadow-amber-500/5"
                      : "border-slate-800 bg-slate-900/80"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          chg.reviewStatus === "unread"
                            ? "bg-amber-400 text-slate-950"
                            : chg.reviewStatus === "flagged"
                              ? "bg-rose-500 text-white"
                              : chg.reviewStatus === "synced_to_crm"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {chg.reviewStatus === "unread" && <Sparkles className="h-3 w-3" />}
                        {chg.reviewStatus === "flagged" && <ShieldAlert className="h-3 w-3" />}
                        {chg.reviewStatus === "synced_to_crm" && <CheckCircle2 className="h-3 w-3" />}
                        {REVIEW_STATUS_LABELS[chg.reviewStatus]}
                      </span>
                      <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        {CHANGE_TYPE_LABELS[chg.changeType] ?? chg.changeType}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                        {CHANGE_SOURCE_LABELS[chg.source] ?? chg.source}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {new Date(chg.createdAt).toLocaleString("id-ID")}
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-extrabold text-white">
                      {chg.businessName}{" "}
                      <span className="font-mono text-xs font-normal text-cyan-300">
                        ({chg.tenantEmail})
                      </span>
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-300">{chg.summary}</p>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {requestedIndustryCode && (
                      <button type="button" disabled={!!applyingIndustry} onClick={async () => {
                        setApplyingIndustry(chg.id);
                        try { await onApplyIndustry(chg); } finally { setApplyingIndustry(null); }
                      }} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-indigo-400 disabled:opacity-50">
                        {applyingIndustry === chg.id ? "Memverifikasi..." : `Verifikasi & Aktivasi [${requestedIndustryCode}]`}
                      </button>
                    )}
                    {hasMasterApplicableFields && !requestedIndustryCode && chg.reviewStatus !== "synced_to_crm" && (
                      <button
                        type="button"
                        onClick={() => onApplyToMaster(chg)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Terapkan ke Master &amp; Lisensi
                      </button>
                    )}
                    {chg.reviewStatus !== "acknowledged" && chg.reviewStatus !== "synced_to_crm" && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(chg.id, "acknowledged")}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                      >
                        <CheckCheck className="h-3.5 w-3.5 text-emerald-400" /> Sudah Dicek
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFlagId((curr) => (curr === chg.id ? null : chg.id))
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                    >
                      <Flag className="h-3.5 w-3.5" /> {isFlagged ? "Edit Catatan" : "Verifikasi / Flag"}
                    </button>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/50"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Konfirmasi WA
                      </a>
                    )}
                  </div>
                </div>

                {requestedIndustryCode && (
                  <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-100">
                    Status log bukan bukti aktivasi bidang usaha. Tombol aktivasi memeriksa pengajuan terbaru dan lisensi aktif sebelum menyimpan template [{requestedIndustryCode}]. Pelanggan dapat menekan Sinkron Cloud setelah berhasil.
                  </p>
                )}
                {/* Before -> After Diff Table */}
                {chg.changedFields.length > 0 && (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/80">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                          <th className="px-3 py-2">Field Data</th>
                          <th className="px-3 py-2">Nilai Lama (Sebelum)</th>
                          <th className="px-3 py-2 w-8 text-center"></th>
                          <th className="px-3 py-2">Nilai Baru (Sesudah)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {chg.changedFields.map((diff, idx) => (
                          <tr key={`${chg.id}-${diff.field}-${idx}`}>
                            <td className="px-3 py-2 font-bold text-slate-200">{diff.label}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-rose-300 line-through">
                              {diff.before}
                            </td>
                            <td className="px-2 py-2 text-center text-slate-500">
                              <ArrowRight className="mx-auto h-3.5 w-3.5" />
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] font-extrabold text-emerald-300">
                              {diff.after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Existing Reviewer Note / Metadata */}
                {(chg.reviewerNote || chg.reviewedBy) && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                    <div>
                      {chg.reviewerNote && (
                        <span className="font-semibold text-amber-200">
                          <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                          Catatan Admin: {chg.reviewerNote}
                        </span>
                      )}
                    </div>
                    {chg.reviewedBy && (
                      <span>
                        Ditinjau oleh <strong className="text-slate-200">{chg.reviewedBy}</strong>
                        {chg.reviewedAt
                          ? ` · ${new Date(chg.reviewedAt).toLocaleString("id-ID")}`
                          : ""}
                      </span>
                    )}
                  </div>
                )}

                {/* Inline Flag / Reviewer Note Editor */}
                {openFlagId === chg.id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-slate-950 p-3 text-xs">
                    <input
                      value={noteDrafts[chg.id] ?? chg.reviewerNote ?? ""}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [chg.id]: e.target.value }))
                      }
                      placeholder="Tulis catatan verifikasi (mis. Konfirmasi perubahan NPWP dengan owner)..."
                      className="min-w-[240px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white focus:border-rose-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateStatus(
                          chg.id,
                          "flagged",
                          (noteDrafts[chg.id] ?? chg.reviewerNote ?? "").trim() ||
                            "Perlu verifikasi manual tim operasional.",
                        );
                        setOpenFlagId(null);
                      }}
                      className="rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-400"
                    >
                      Simpan Flag Verifikasi
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenFlagId(null)}
                      className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-300"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
