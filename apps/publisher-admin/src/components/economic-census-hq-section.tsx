"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Building2,
  Download,
  FileJson,
  FileSpreadsheet,
  Landmark,
  Printer,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import {
  buildPublisherCensusCsv,
  buildPublisherCensusExcelHtml,
  buildPublisherEconomicCensusReport,
  openPublisherCensusPrintWindow,
} from "@/lib/economic-census-publisher";
import type { PublisherIntelligenceReport } from "@/lib/intelligence-types";
import type { PublisherCompanyProfile, PublisherEmsState } from "@/lib/publisher-types";

interface EconomicCensusHqSectionProps {
  report: PublisherIntelligenceReport | null;
  profile: PublisherCompanyProfile;
  emsState?: PublisherEmsState;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

function formatIdr(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function EconomicCensusHqSection({
  report,
  profile,
  emsState,
  onToast,
}: EconomicCensusHqSectionProps) {
  const [subTab, setSubTab] = useState<
    "overview" | "marketing_conclusion" | "umkm_learning"
  >("overview");

  const census = useMemo(
    () =>
      buildPublisherEconomicCensusReport({
        report,
        profile,
        emsState,
      }),
    [report, profile, emsState],
  );

  function handlePrintA4() {
    openPublisherCensusPrintWindow(census, profile);
    onToast("Dokumen A4 Laporan Riset Pasar & Sensus Ekonomi UMKM siap dicetak / disimpan PDF!");
  }

  function handleDownloadExcel() {
    const html = buildPublisherCensusExcelHtml(census);
    triggerDownload(
      html,
      `dataset-sensus-ekonomi-riset-pasar-hq-${census.documentNumber.toLowerCase()}.xls`,
      "application/vnd.ms-excel;charset=utf-8;",
    );
    onToast("Dataset Excel 6-Sheet (BPS, BI, Disperindag & Strategi AI) berhasil diunduh!");
  }

  function handleDownloadCsv() {
    const csv = buildPublisherCensusCsv(census);
    triggerDownload(
      csv,
      `dataset-sensus-ekonomi-umkm-hq-${census.documentNumber.toLowerCase()}.csv`,
      "text/csv;charset=utf-8;",
    );
    onToast("Dataset CSV Sensus Ekonomi & Riset Pasar UMKM berhasil diunduh!");
  }

  function handleDownloadJson() {
    triggerDownload(
      JSON.stringify(census, null, 2),
      `dataset-sensus-ekonomi-umkm-hq-${census.documentNumber.toLowerCase()}.json`,
      "application/json;charset=utf-8;",
    );
    onToast("Dataset JSON terstruktur untuk integrasi BPS / Instansi berhasil diunduh!");
  }

  return (
    <section
      id="publisher-economic-census-hub"
      className="space-y-5 rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-slate-900 via-emerald-950/25 to-cyan-950/25 p-4 shadow-xl sm:p-5 md:p-6"
    >
      {/* Institutional Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold text-emerald-200">
            <Landmark className="h-3.5 w-3.5 shrink-0" /> Standar BPS · Dinas Koperasi &amp; UKM · Disperindag · Bank Indonesia · Riset Pasar &amp; Edukasi UMKM
          </div>
          <h3 className="mt-2.5 text-xl font-extrabold text-white">
            Laporan Riset Pasar, Sensus Ekonomi UMKM &amp; Kesimpulan Strategi Marketing AI
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Dataset agregat ekosistem merchant WACRM di <strong>WACRM Publisher HQ</strong> untuk kebutuhan pendataan <strong>Sensus Ekonomi BPS</strong>, pelaporan <strong>Dinas Koperasi &amp; UKM / Disperindag</strong>, inklusi QRIS <strong>Bank Indonesia</strong>, pengajuan <strong>KUR Perbankan</strong>, serta modul edukasi riset pasar bagi UMKM — terintegrasi otomatis dengan <strong>Kesimpulan Strategi Marketing AI</strong>.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/90 px-3.5 py-2.5 text-left text-[11px] sm:text-right">
          <div className="font-mono font-extrabold text-emerald-300">
            No. {census.documentNumber}
          </div>
          <div className="text-slate-400">
            KBLI Ref: {census.ecosystemProfile.kbliReferenceCode}
          </div>
          <div className="text-slate-400">{census.reportingPeriodLabel}</div>
          <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            <ShieldCheck className="h-3 w-3" /> {census.ecosystemProfile.totalRegisteredMerchants} Merchant ·{" "}
            {census.ecosystemProfile.activeRegionsCount} Wilayah
          </div>
        </div>
      </div>

      {/* 4 Institutional KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Nilai Tambah Bruto (GVA / PDB)
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-emerald-300">
            {formatIdr(census.economicIndicators.estimatedGrossValueAddedIdr)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Rasio GVA {census.economicIndicators.valueAddedRatioPct}% · AOV{" "}
            {formatIdr(census.economicIndicators.averageOrderValueIdr)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Inklusi Bayar Digital (BI)
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-cyan-300">
            {census.economicIndicators.digitalPaymentInclusionPct}% Digital
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            QRIS &amp; VA vs {census.economicIndicators.codCashSharePct}% COD/Tunai
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Indeks Kematangan Digital UMKM
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-amber-300">
            {census.ecosystemProfile.digitalMaturityScore}/100
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {census.ecosystemProfile.digitalMaturityTier}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            ROAS &amp; LTV:CAC (Marketing AI)
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-violet-300">
            {census.marketingStrategyConclusion.blendedRoasTarget}x ROAS
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            BEP {census.marketingStrategyConclusion.breakEvenRoas}x · LTV:CAC{" "}
            {census.marketingStrategyConclusion.ltvToCacRatio}x
          </div>
        </div>
      </div>

      {/* Integrated Executive Verdict */}
      <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4 text-xs leading-relaxed text-cyan-100">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" /> Ringkasan Eksekutif Terpadu (Sensus Ekonomi + Riset Pasar + Strategi Marketing AI)
        </div>
        {census.integratedExecutiveVerdict}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "overview", label: "Indikator Sensus BPS & Struktur Komoditas", icon: Building2 },
            { id: "marketing_conclusion", label: "Kesimpulan Strategi Marketing AI", icon: Target },
            { id: "umkm_learning", label: "Modul Belajar Analisis Pasar UMKM (5 Pelajaran)", icon: BookOpen },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                subTab === t.id
                  ? "bg-emerald-500 text-slate-950"
                  : "border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BPS Census Indicators & Commodity Structure */}
      {subTab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              Struktur Inklusi Pembayaran Digital (Indikator Bank Indonesia &amp; BPS)
            </h4>
            <div className="mt-3 space-y-2">
              {census.economicIndicators.paymentBreakdown.map((p) => (
                <div
                  key={p.channel}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-white">{p.channel}</div>
                    <div className="text-[10px] text-slate-400">{p.category}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-extrabold text-cyan-300">{p.sharePct}%</div>
                    <div className="text-[10px] text-slate-400">
                      {formatIdr(p.estimatedGmvIdr)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-[11px] text-slate-300">
              <strong>Instansi Pengguna Dataset:</strong>{" "}
              {census.intendedInstitutions.join(" · ")}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Struktur Komoditas &amp; Konsentrasi Pasar Ekosistem (Disperindag / BPS)
            </h4>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-2">Kategori</th>
                    <th className="py-1.5 pr-2 text-right">Indeks / YoY</th>
                    <th className="py-1.5 pr-2 text-right">Est. Margin</th>
                    <th className="py-1.5 text-right">Porsi GMV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {census.economicIndicators.categoryStructure.map((c) => (
                    <tr key={c.category}>
                      <td className="py-1.5 pr-2 font-semibold text-white">{c.category}</td>
                      <td className="py-1.5 pr-2 text-right font-mono text-slate-300">
                        {c.demandIndex} / +{c.growthPct}%
                      </td>
                      <td className="py-1.5 pr-2 text-right font-mono text-emerald-300">
                        {c.estimatedGrossMarginPct}%
                      </td>
                      <td className="py-1.5 text-right font-mono font-bold text-cyan-300">
                        {c.gmvSharePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-[11px] text-slate-300">
              <strong>Klaster Skala UMKM:</strong> {census.ecosystemProfile.dominantUmkmScale}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Integrated AI Marketing Strategy Conclusion */}
      {subTab === "marketing_conclusion" && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-500/25 bg-slate-950/90 p-4 text-xs">
              <div className="font-extrabold text-emerald-300">
                Kekuatan &amp; Peluang Utama Ekosistem (SWOT — Strategi Marketing AI)
              </div>
              <ul className="mt-2 space-y-1.5 text-slate-300">
                {census.marketingStrategyConclusion.keyStrengths.map((s, i) => (
                  <li key={`str-${i}`} className="flex gap-1.5">
                    <span className="text-emerald-400">✓</span> <span>{s}</span>
                  </li>
                ))}
                {census.marketingStrategyConclusion.priorityOpportunities.map((o, i) => (
                  <li key={`opp-${i}`} className="flex gap-1.5">
                    <span className="text-cyan-400">★</span> <span>{o}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-500/25 bg-slate-950/90 p-4 text-xs">
              <div className="font-extrabold text-amber-300">
                Alokasi Kanal Pemasaran Strategis &amp; Target ROAS Nasional
              </div>
              <div className="mt-2 space-y-1.5">
                {census.marketingStrategyConclusion.channelBudgetSplit.map((ch) => (
                  <div
                    key={ch.channel}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-white">{ch.channel}</span>
                      <span className="font-mono text-[11px] text-cyan-300">
                        {ch.sharePct}% · {formatIdr(ch.monthlyBudgetIdr)} · ROAS {ch.expectedRoas}x
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{ch.strategicRole}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {census.marketingStrategyConclusion.executiveSignals.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {census.marketingStrategyConclusion.executiveSignals.map((sig, idx) => (
                <div
                  key={`${sig.title}-${idx}`}
                  className="rounded-2xl border border-violet-500/25 bg-slate-950/90 p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-extrabold text-violet-200">
                      {sig.horizon} · {sig.impact}
                    </span>
                    <span className="font-mono font-bold text-emerald-300">{sig.metricValue}</span>
                  </div>
                  <div className="mt-2 font-extrabold text-white">{sig.title}</div>
                  <p className="mt-1 text-[11px] text-slate-300">{sig.actionPlan}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 5 UMKM Market Research Learning Modules */}
      {subTab === "umkm_learning" && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {census.umkmLearningModules.map((mod) => (
            <div
              key={mod.code}
              className="flex flex-col justify-between rounded-2xl border border-emerald-500/25 bg-slate-950/90 p-4 text-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300">
                    {mod.code}
                  </span>
                  <span className="text-right text-[10px] font-semibold text-cyan-300">
                    {mod.institutionalRelevance}
                  </span>
                </div>
                <h4 className="mt-2 font-extrabold text-white">{mod.topic}</h4>
                <div className="mt-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 font-mono text-[11px] text-amber-300">
                  {mod.observedMetricLabel}: <strong>{mod.observedMetricValue}</strong>
                </div>
                <p className="mt-2 leading-relaxed text-slate-300">{mod.plainLanguageLesson}</p>
              </div>
              <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-950/30 p-2.5 text-[11px] text-emerald-200">
                <strong>Langkah Praktis:</strong> {mod.recommendedAction}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Institutional Print & 6-Sheet Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-slate-950/90 p-4">
        <div className="text-xs">
          <div className="font-extrabold text-white">
            Cetak Resmi A4 &amp; Ekspor Dataset 6-Sheet (BPS · Dinas Koperasi · Disperindag · BI · Bank KUR)
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Format siap serah-terima instansi &amp; laporan direksi {profile.companyName}.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handlePrintA4}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <Printer className="h-3.5 w-3.5" /> Cetak / PDF Resmi (A4)
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel 6-Sheet (.xls)
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Download className="h-3.5 w-3.5" /> Dataset CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <FileJson className="h-3.5 w-3.5" /> JSON API
          </button>
        </div>
      </div>
    </section>
  );
}
