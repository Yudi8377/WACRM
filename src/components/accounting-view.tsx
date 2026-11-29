"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bluetooth,
  BookOpenCheck,
  Cable,
  CheckCircle2,
  Crown,
  Download,
  Lock,
  ShieldCheck,
  Wifi,
  X,
} from "lucide-react";
import { CrudToolbar, PaginationBar } from "@/components/crud-toolbar";
import { UniversalPrintPanel } from "@/components/universal-print-panel";
import {
  formatIdr,
  type AccountingEntryRecord,
  type FinancialReportSummary,
  type PosOrderRecord,
  type StoreBusinessProfile,
} from "@/lib/crm-types";
import {
  buildEscPosFinancialReport,
  printViaBluetooth,
  printViaWifiHtml,
  renderFinancialReportPrintHtml,
} from "@/lib/printer";
import {
  getDefaultAccountingBlueprint,
  type BusinessContextProfile,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import { loadTenantAccountingBlueprint } from "@/lib/industry-blueprint-sync";
import { SovereignAccountingSuite } from "@/components/sovereign-corporate-panels";
import type { AppEditionId, ErpProductRecord } from "@/lib/crm-types";
import type { WorkspaceAdapter } from "@/lib/workspace-adapter";

interface AccountingViewProps {
  adapter: WorkspaceAdapter;
  editionId?: AppEditionId;
  businessContext?: BusinessContextProfile;
  provisionedPack?: ProvisionedIndustryPack | null;
  storeProfile: StoreBusinessProfile;
  entries: AccountingEntryRecord[];
  orders: PosOrderRecord[];
  products?: ErpProductRecord[];
  report: FinancialReportSummary;
  onOpenEditions?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

const PAGE_SIZE = 8;

export function AccountingView({
  adapter,
  editionId = "starter",
  businessContext,
  provisionedPack = null,
  storeProfile,
  entries,
  orders,
  products = [],
  report,
  onOpenEditions,
  onRefresh,
  onToast,
}: AccountingViewProps) {
  const isSovereign = editionId === "sovereign";
  const accountingBlueprint = useMemo(() => {
    if (editionId === "starter") {
      return getDefaultAccountingBlueprint("retail_trade");
    }
    return (
      businessContext?.accounting ??
      provisionedPack?.systemBlueprint?.accounting ??
      loadTenantAccountingBlueprint(adapter.tenantId) ??
      getDefaultAccountingBlueprint(businessContext?.modelId ?? "retail_trade")
    );
  }, [editionId, businessContext, provisionedPack, adapter.tenantId]);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedEntryNumber, setSelectedEntryNumber] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showPrintStudio, setShowPrintStudio] = useState(false);
  const [showCoaDrawer, setShowCoaDrawer] = useState(false);

  const [kind, setKind] = useState<"expense" | "income" | "capital">("expense");
  const [categoryName, setCategoryName] = useState(
    () => accountingBlueprint.expenseCategories[0] || "Operasional & Pengiriman",
  );
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const suggestedCategoriesForKind = useMemo(() => {
    if (kind === "income") return accountingBlueprint.incomeCategories;
    if (kind === "capital") return accountingBlueprint.capitalCategories;
    return accountingBlueprint.expenseCategories;
  }, [kind, accountingBlueprint]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(
      (e) =>
        !q ||
        e.entryNumber.toLowerCase().includes(q) ||
        e.accountName.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q),
    );
  }, [entries, search]);

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedIsManual = Boolean(
    selectedEntryNumber &&
      entries.some((e) => e.entryNumber === selectedEntryNumber && e.referenceType === "manual"),
  );

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0 || !description.trim()) return;
    setSaving(true);
    try {
      const res = await adapter.createAccountingEntry({
        kind,
        categoryName: categoryName.trim() || "Umum",
        amount: numericAmount,
        description: description.trim(),
      });
      setAmount("");
      setDescription("");
      setModalOpen(false);
      await onRefresh();
      onToast(`Jurnal berpasangan ${res.entryNumber} dicatat (Debit = Kredit seimbang).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal mencatat jurnal akuntansi.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSelected() {
    if (!selectedEntryNumber || !selectedIsManual) return;
    if (!window.confirm(`Hapus pasangan jurnal manual ${selectedEntryNumber}?`)) return;
    try {
      await adapter.deleteAccountingEntry(selectedEntryNumber);
      setSelectedEntryNumber(null);
      await onRefresh();
      onToast(`Jurnal ${selectedEntryNumber} dihapus.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Gagal menghapus jurnal.", "error");
    }
  }

  function handleExportCsv() {
    const header = "No Jurnal,Tanggal,Kode Akun,Nama Akun,Tipe,Debit,Kredit,Keterangan\n";
    const rows = entries
      .map(
        (e) =>
          `"${e.entryNumber}","${e.entryDate}","${e.accountCode}","${e.accountName.replace(/"/g, '""')}","${e.accountType}",${e.debit},${e.credit},"${e.description.replace(/"/g, '""')}"`,
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jurnal-akuntansi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast("Buku besar akuntansi diekspor ke CSV.");
  }

  function handlePrintWifi() {
    const html = renderFinancialReportPrintHtml(report, storeProfile, orders);
    const res = printViaWifiHtml(`Laporan Keuangan - ${storeProfile.businessName}`, html);
    onToast(res.message, res.ok ? "ok" : "error");
  }

  async function handlePrintBluetooth() {
    const esc = buildEscPosFinancialReport(report, storeProfile, orders.length);
    const res = await printViaBluetooth(esc);
    onToast(res.message, res.ok ? "ok" : "error");
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <BookOpenCheck className="h-3.5 w-3.5" />
            {storeProfile.businessName} ·{" "}
            {isSovereign
              ? "Akuntansi Korporat PSAK & SPT Pajak (Sovereign)"
              : "Pembukuan & Akuntansi Operasional (Enterprise AI Suite)"}
          </div>
          <h2 className="mt-2 text-xl font-bold text-white">
            {isSovereign
              ? "Pembukuan Double-Entry, Neraca PSAK, SPT Pajak & Rasio Korporat"
              : "Pembukuan Operasional, Buku Kas & Laba Rugi Ringkas"}
          </h2>
          {editionId !== "starter" && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-full border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-0.5 font-bold text-indigo-200">
                Bagan Akun &amp; Pajak: {businessContext?.shortLabel ?? "Adaptif"}
                {provisionedPack
                  ? ` · ${provisionedPack.templateCode} v${provisionedPack.blueprintVersion ?? 1}`
                  : ""}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-slate-300">
                PPN {(accountingBlueprint.taxProfile.defaultPpnRate * 100).toFixed(0)}% ·{" "}
                {accountingBlueprint.taxProfile.defaultPphLabel}
              </span>
              <button
                type="button"
                onClick={() => setShowCoaDrawer((v) => !v)}
                className="font-bold text-emerald-300 underline hover:text-emerald-200"
              >
                {showCoaDrawer
                  ? "Sembunyikan Bagan Akun (COA)"
                  : `Lihat ${accountingBlueprint.coaAccounts.length} Akun COA Bidang Usaha`}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isSovereign) {
                onToast(
                  "Ekspor Buku Besar CSV Audit & Excel Multi-Sheet eksklusif di Sovereign Corporate.",
                  "error",
                );
                return;
              }
              handleExportCsv();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              isSovereign
                ? "border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800"
                : "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
            }`}
          >
            {isSovereign ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            CSV Audit {!isSovereign && "(Sovereign)"}
          </button>
          <button type="button" onClick={handlePrintBluetooth} className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25">
            <Bluetooth className="h-3.5 w-3.5" /> Cetak BT
          </button>
          <button type="button" onClick={handlePrintWifi} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400">
            <Wifi className="h-3.5 w-3.5" /> Cetak Ringkas WiFi
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isSovereign) {
                onToast(
                  "Studio Cetak A4/F4 Audit PSAK (USB/LaserJet/EDC) eksklusif di Sovereign Corporate.",
                  "error",
                );
                return;
              }
              setShowPrintStudio((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              isSovereign
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                : "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
            }`}
          >
            {isSovereign ? <Cable className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            Cetak PSAK A4/USB {!isSovereign && "(Sovereign)"}
          </button>
        </div>
      </div>

      {/* Commercial Tier Differentiation Banner for Enterprise AI Suite */}
      {!isSovereign && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
          <div className="max-w-3xl space-y-1">
            <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
              <Crown className="h-4 w-4 text-amber-400" />
              Diferensiasi Edisi: Pembukuan Operasional (Enterprise) vs Akuntansi Korporat PSAK (Sovereign)
            </div>
            <p className="text-[11px] leading-relaxed text-amber-100/90">
              Pada <strong>Enterprise AI Suite</strong>, Anda mendapatkan pembukuan harian (Laba Rugi Ringkas, Buku Kas, Piutang COD, &amp; Jurnal Beban/Pendapatan Operasional). Untuk <strong>Jurnal Ekuitas/Modal</strong>, <strong>Ekspor CSV/Excel Audit</strong>, <strong>Cetak PSAK A4/F4</strong>, <strong>Neraca Balance Sheet</strong>, <strong>COA 4-Digit</strong>, <strong>SPT Pajak PPN/PPh Badan/21/23/4(2)</strong> &amp; <strong>Rasio Keuangan</strong>, silakan upgrade ke <strong>Sovereign Corporate</strong>.
            </p>
          </div>
          {onOpenEditions && (
            <button
              type="button"
              onClick={onOpenEditions}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Crown className="h-3.5 w-3.5" /> Lihat Paket Sovereign
            </button>
          )}
        </div>
      )}

      {showPrintStudio && (
        <UniversalPrintPanel
          documentLabel="Laporan Keuangan Laba Rugi & Neraca"
          jobTitle={`Laporan Keuangan - ${storeProfile.businessName}`}
          filenameBase={`laporan-keuangan-${new Date().toISOString().slice(0, 10)}`}
          defaultPaper="a4"
          buildHtml={() => renderFinancialReportPrintHtml(report, storeProfile, orders)}
          buildEscPos={() => buildEscPosFinancialReport(report, storeProfile, orders.length)}
          onResult={(res) => onToast(res.message, res.ok ? "ok" : "error")}
        />
      )}

      {/* Balance Banner */}
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${report.isBalanced ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200" : "border-amber-500/40 bg-amber-500/15 text-amber-200"}`}>
        <div className="flex items-center gap-2 font-semibold">
          {report.isBalanced ? <ShieldCheck className="h-5 w-5 text-emerald-400" /> : <AlertTriangle className="h-5 w-5 text-amber-400" />}
          {report.isBalanced
            ? "Neraca Percobaan 100% SEIMBANG (Debit = Kredit terverifikasi otomatis)."
            : "Terdeteksi selisih Debit/Kredit — jalankan Self-Healing di menu Multi-Agent AI."}
        </div>
        <div className="font-mono">
          Debit: <strong>{formatIdr(report.totalDebits)}</strong> · Kredit: <strong>{formatIdr(report.totalCredits)}</strong>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">Pendapatan Kotor</div>
          <div className="mt-1 text-lg font-bold text-emerald-400">{formatIdr(report.totalRevenue)}</div>
          <div className="text-[11px] text-slate-400">HPP: {formatIdr(report.totalCogs)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">Laba Bersih</div>
          <div className={`mt-1 text-lg font-bold ${report.netProfit >= 0 ? "text-emerald-300" : "text-rose-400"}`}>{formatIdr(report.netProfit)}</div>
          <div className="text-[11px] text-slate-400">Margin {report.profitMarginPct.toFixed(1)}%</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">Kas &amp; Bank / QRIS</div>
          <div className="mt-1 text-lg font-bold text-cyan-300">{formatIdr(report.cashBalance)}</div>
          <div className="text-[11px] text-slate-400">Piutang: {formatIdr(report.receivablesBalance)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">Aset Persediaan &amp; PPN</div>
          <div className="mt-1 text-lg font-bold text-white">{formatIdr(report.inventoryValue)}</div>
          <div className="text-[11px] text-amber-300">Kewajiban: {formatIdr(report.totalLiabilities)}</div>
        </div>
      </div>

      {/* CRUD Toolbar */}
      <CrudToolbar
        dark
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Cari nomor jurnal, akun, keterangan..."
        onAddNew={() => setModalOpen(true)}
        addNewLabel="Tambah Jurnal Baru"
        hasSelection={selectedIsManual}
        onDeleteSelected={() => void handleDeleteSelected()}
        onRefresh={() => void onRefresh()}
      />

      {/* General Ledger Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
            <tr>
              <th className="px-3 py-3">Jurnal &amp; Tanggal</th>
              <th className="px-3 py-3">Akun</th>
              <th className="px-3 py-3 text-right">Debit</th>
              <th className="px-3 py-3 text-right">Kredit</th>
              <th className="px-3 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {paginated.map((entry) => (
              <tr
                key={entry.id}
                onClick={() => setSelectedEntryNumber(entry.entryNumber)}
                className={`cursor-pointer ${selectedEntryNumber === entry.entryNumber ? "bg-emerald-500/15" : "hover:bg-slate-800/40"}`}
              >
                <td className="px-3 py-2.5">
                  <div className="font-mono font-bold text-cyan-300">{entry.entryNumber}</div>
                  <div className="text-[10px] text-slate-400">{entry.entryDate}</div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-white">{entry.accountCode} · {entry.accountName}</div>
                  <div className="text-[11px] text-slate-400">{entry.description}</div>
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-emerald-300">{entry.debit > 0 ? formatIdr(entry.debit) : "-"}</td>
                <td className="px-3 py-2.5 text-right font-mono text-amber-300">{entry.credit > 0 ? formatIdr(entry.credit) : "-"}</td>
                <td className="px-3 py-2.5 text-right">
                  {entry.aiVerified && <CheckCircle2 className="ml-auto h-3.5 w-3.5 text-emerald-400" />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dynamic Industry COA & Tax Profile Panel */}
      {showCoaDrawer && editionId !== "starter" && (
        <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/95 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <div className="font-extrabold text-indigo-200">
                Bagan Akun (Chart of Accounts) &amp; Profil Pajak —{" "}
                {provisionedPack?.templateName ?? businessContext?.fullLabel ?? "Sektor Aktif"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {accountingBlueprint.taxProfile.notes}
              </div>
            </div>
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
              Auto-Sync dari Template Publisher HQ
            </span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {accountingBlueprint.coaAccounts.map((acc) => (
              <div
                key={acc.code}
                className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-emerald-300">
                    {acc.code}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                    {acc.type}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-white">{acc.name}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      <PaginationBar dark page={page} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />

      {/* Sub-Module Modal: Tambah Jurnal Baru */}
      {/* Sovereign Corporate Deep Accounting Suite & Desktop Report Exporter */}
      <SovereignAccountingSuite
        editionId={editionId}
        businessName={storeProfile.businessName}
        summary={report}
        orders={orders}
        products={products}
        entries={entries}
        onOpenEditions={onOpenEditions}
        onToast={onToast}
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold">Sub-Modul Tambah Jurnal Double-Entry</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEntry} className="mt-4 space-y-3 text-xs">
              <label className="block">
                Jenis Transaksi
                <select
                  value={kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as "expense" | "income" | "capital";
                    setKind(nextKind);
                    const nextList =
                      nextKind === "income"
                        ? accountingBlueprint.incomeCategories
                        : nextKind === "capital"
                          ? accountingBlueprint.capitalCategories
                          : accountingBlueprint.expenseCategories;
                    if (nextList[0]) setCategoryName(nextList[0]);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  <option value="expense">Beban Operasional (Debit Beban / Kredit Kas)</option>
                  <option value="income">Pendapatan Lain (Debit Kas / Kredit Pendapatan)</option>
                  <option value="capital" disabled={!isSovereign}>
                    Setoran Modal / Ekuitas (Debit Kas / Kredit Ekuitas) {!isSovereign ? "🔒 Eksklusif Sovereign" : ""}
                  </option>
                </select>
              </label>
              <label className="block">
                Kategori Akun *
                <div className="mt-1.5 mb-2 flex flex-wrap gap-1.5">
                  {suggestedCategoriesForKind.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryName(cat)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        categoryName === cat
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                          : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input required value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </label>
              <label className="block">
                Nominal (Rp) *
                <input required type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250000" className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </label>
              <label className="block">
                Keterangan Transaksi *
                <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Contoh: Pembayaran ongkir & listrik toko" className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300">Batal</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-emerald-500 px-4 py-2 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                  {saving ? "Mencatat..." : "Posting Jurnal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
