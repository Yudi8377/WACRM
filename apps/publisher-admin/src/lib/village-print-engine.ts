import type { PublisherCompanyProfile } from "./publisher-types";
import {
  VILLAGE_ACTIVITY_CATEGORY_LABELS,
  VILLAGE_ACTIVITY_LABELS,
  VILLAGE_PACKAGES,
  VILLAGE_SECTOR_LABELS,
} from "./village-economy-engine";
import type {
  VillageBusinessCalcResult,
  VillageComputedAnalytics,
  VillagePrintReportScope,
  VillageProducerRecord,
} from "./village-economy-types";

export function sanitizeVillageLogoUrl(raw?: string | null): string | null {
  const clean = (raw ?? "").trim();
  if (!clean) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(clean)) {
    return clean;
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(clean)) {
    return clean;
  }
  return null;
}

export interface ContextualVillagePrintDocument {
  scope: VillagePrintReportScope;
  documentCode: string;
  documentTitle: string;
  subtitle: string;
  filenameSlug: string;
  html: string;
  csvHeaders: string[];
  csvRows: Array<Array<string | number>>;
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDateId(date = new Date()): string {
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function buildSuratNumber(prefix: string, scopeTag: string): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return `${prefix}/${scopeTag}/${ym}`;
}

function buildOfficialKopDesaHtml(
  analytics: VillageComputedAnalytics,
  docNo: string,
  perihal: string,
  lampiran: string,
): string {
  const { village } = analytics;
  const safeLogo = sanitizeVillageLogoUrl(village.logoDataUrl);
  const emblemHtml = safeLogo
    ? `<div class="kop-emblem" style="padding:3px;background:#ffffff;border-color:#0f172a;"><img src="${safeLogo}" alt="Logo ${esc(village.villageName)}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;" /></div>`
    : `<div class="kop-emblem">DESA<br/>DIGITAL</div>`;
  return `
    <div class="kop-desa">
      ${emblemHtml}
      <div class="kop-center">
        <div class="kop-line1">PEMERINTAH ${esc(village.kabupaten.toUpperCase())}</div>
        <div class="kop-line2">${esc(village.kecamatan.toUpperCase())}</div>
        <div class="kop-line3">PEMERINTAH ${esc(village.villageName.toUpperCase())}</div>
        <div class="kop-addr">${esc(village.balaiDesaAddress)} · Telp: ${esc(village.phone)} · Email: ${esc(village.email)}</div>
      </div>
      <div class="kop-badge">
        <div>KODE DESA</div>
        <strong>${esc(village.villageCode)}</strong>
      </div>
    </div>
    <div class="kop-rule"></div>
    <div class="meta-letter">
      <div><strong>Nomor Surat</strong>: ${esc(docNo)}</div>
      <div><strong>Tanggal Cetak</strong>: ${esc(formatDateId())}</div>
      <div><strong>Lampiran</strong>: ${esc(lampiran)}</div>
      <div><strong>Sumber Data</strong>: Sistem M11/M12 WACRM Desa Real-Time</div>
      <div style="grid-column: 1 / -1;"><strong>Perihal</strong>: ${esc(perihal)}</div>
    </div>
  `;
}

function buildOfficialSignatureBlock(
  analytics: VillageComputedAnalytics,
  leftRole: string,
  leftName: string,
  rightRole: string,
  rightName: string,
): string {
  const { village } = analytics;
  const nipLine =
    village.kepalaDesaNip && rightName === village.kepalaDesaName
      ? `<div style="font-size:9px;color:#475569;margin-top:2px;">NIP / SK: ${esc(village.kepalaDesaNip)}</div>`
      : "";
  return `
    <div class="sig-grid">
      <div class="sig-box">
        <div class="sig-place">Mengetahui / Diperiksa Oleh,</div>
        <div class="sig-role">${esc(leftRole)}</div>
        <div class="sig-space"></div>
        <div class="sig-name">${esc(leftName)}</div>
      </div>
      <div class="sig-box">
        <div class="sig-place">${esc(village.villageName)}, ${esc(formatDateId())}</div>
        <div class="sig-role">${esc(rightRole)}</div>
        <div class="sig-space"></div>
        <div class="sig-name">${esc(rightName)}</div>
        ${nipLine}
      </div>
    </div>
  `;
}

function wrapA4PrintShell(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 18px; background: #fff; font-size: 11px; line-height: 1.48; }
    .print-toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px dashed #cbd5e1; }
    .btn-print { background: #047857; color: #fff; border: 0; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .btn-close { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer; font-size: 12px; }
    @media print { body { padding: 0; } .print-toolbar { display: none !important; } }
    .kop-desa { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .kop-emblem { width: 58px; height: 58px; border-radius: 12px; border: 2px solid #047857; background: #ecfdf5; color: #065f46; font-weight: 900; font-size: 10px; display: flex; align-items: center; justify-content: center; text-align: center; flex-shrink: 0; }
    .kop-center { text-align: center; flex: 1; }
    .kop-line1 { font-size: 12px; font-weight: 700; letter-spacing: 0.4px; }
    .kop-line2 { font-size: 12px; font-weight: 700; }
    .kop-line3 { font-size: 16px; font-weight: 900; color: #064e3b; margin-top: 1px; }
    .kop-addr { font-size: 9.5px; color: #475569; margin-top: 2px; }
    .kop-badge { border: 1px solid #0f766e; border-radius: 8px; padding: 6px 10px; text-align: center; font-size: 9px; color: #115e59; background: #f0fdfa; flex-shrink: 0; }
    .kop-badge strong { display: block; font-size: 11px; font-family: monospace; margin-top: 2px; }
    .kop-rule { border-top: 3px solid #0f172a; border-bottom: 1px solid #0f172a; height: 5px; margin: 10px 0 12px; }
    .meta-letter { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; font-size: 10.5px; margin-bottom: 14px; }
    .doc-banner { background: #064e3b; color: #fff; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; }
    .doc-banner h1 { margin: 0; font-size: 14px; font-weight: 800; letter-spacing: 0.2px; }
    .doc-banner p { margin: 3px 0 0; font-size: 10px; color: #d1fae5; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
    .kpi-label { font-size: 9px; font-weight: 700; color: #475569; text-transform: uppercase; }
    .kpi-val { font-size: 13.5px; font-weight: 900; color: #0f172a; margin-top: 3px; }
    .kpi-sub { font-size: 9px; color: #047857; margin-top: 2px; }
    h2 { font-size: 12px; font-weight: 800; color: #064e3b; border-left: 4px solid #059669; padding-left: 8px; margin: 16px 0 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10px; }
    th { background: #0f172a; color: #fff; text-align: left; padding: 6px 7px; font-weight: 700; border: 1px solid #1e293b; }
    td { padding: 5.5px 7px; border: 1px solid #cbd5e1; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .ctr { text-align: center; }
    .pill { display: inline-block; padding: 2px 6px; border-radius: 999px; font-size: 9px; font-weight: 700; }
    .pill-ok { background: #dcfce7; color: #166534; }
    .pill-warn { background: #fef3c7; color: #92400e; }
    .pill-bad { background: #fee2e2; color: #991b1b; }
    .pill-info { background: #e0f2fe; color: #075985; }
    .callout { border: 1px solid #a7f3d0; background: #ecfdf5; border-radius: 8px; padding: 10px 12px; margin: 10px 0 14px; font-size: 10.5px; color: #064e3b; }
    .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 24px; page-break-inside: avoid; }
    .sig-box { text-align: center; font-size: 10.5px; }
    .sig-role { font-weight: 700; margin-top: 2px; }
    .sig-space { height: 56px; }
    .sig-name { font-weight: 800; text-decoration: underline; }
    .footer-note { margin-top: 18px; padding-top: 8px; border-top: 1px solid #e2e8f0; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <button class="btn-print" onclick="window.print()">🖨️ Cetak Dokumen A4 / Simpan PDF</button>
    <button class="btn-close" onclick="window.close()">Tutup</button>
  </div>
  ${bodyHtml}
</body>
</html>`;
}

/**
 * Generates a strictly NON-GENERIC contextual A4/PDF HTML report + matching CSV rows
 * tailored to the exact active Village Economy menu!
 */
export function buildContextualVillageReport(params: {
  scope: VillagePrintReportScope;
  analytics: VillageComputedAnalytics;
  publisherProfile: PublisherCompanyProfile;
  businessCalc?: VillageBusinessCalcResult;
}): ContextualVillagePrintDocument {
  const { scope, analytics, publisherProfile, businessCalc } = params;
  const { village, kpis, producers, commodities, dusunBreakdown, sectorBreakdown, prospects, forecast5Years } =
    analytics;
  const dateStamp = new Date().toISOString().slice(0, 10);

  // =========================================================================
  // 1. OVERVIEW — Laporan Eksekutif Kondisi Ekonomi Desa (Kades & BPD)
  // =========================================================================
  if (scope === "overview") {
    const docCode = buildSuratNumber(village.suratPrefix, "EKSEKUTIF");
    const title = `LAPORAN EKSEKUTIF KONDISI EKONOMI ${village.villageName.toUpperCase()}`;
    const subtitle = "Ringkasan Kinerja PDRB Mikro Desa, Distribusi Per Dusun & Kesiapan Digital UMKM (Executive Brief Kades & BPD)";

    const dusunRowsHtml = dusunBreakdown
      .map(
        (d, idx) => `
      <tr>
        <td class="ctr">${idx + 1}</td>
        <td><strong>${esc(d.dusun)}</strong></td>
        <td class="num">${d.totalUmkm} (${d.activeUmkm} aktif)</td>
        <td class="num">${fmtRp(d.monthlyGmvIdr)}</td>
        <td class="num">${d.totalWorkers} org</td>
        <td class="num">${d.qrisCount} / ${d.totalUmkm}</td>
        <td>${esc(VILLAGE_SECTOR_LABELS[d.topSector])}</td>
      </tr>`,
      )
      .join("");

    const sectorRowsHtml = sectorBreakdown
      .map(
        (s) => `
      <tr>
        <td><strong>${esc(s.label)}</strong></td>
        <td class="num">${s.umkmCount} UMKM</td>
        <td class="num">${fmtRp(s.monthlyGmvIdr)}</td>
        <td class="num">${s.gmvSharePct}%</td>
        <td class="num">${s.totalWorkers} org</td>
      </tr>`,
      )
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Laporan Eksekutif Kondisi Ekonomi Desa (Bahan Rapat Kades, BPD & Kecamatan)", "1 Berkas Ringkasan Eksekutif")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Perputaran Omzet / Bln</div>
          <div class="kpi-val">${fmtRp(kpis.monthlyVillageGmvIdr)}</div>
          <div class="kpi-sub">Setara ${fmtRp(kpis.annualizedVillageGmvIdr)} / thn</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">UMKM Terdaftar & Aktif</div>
          <div class="kpi-val">${kpis.activeUmkmCount} / ${kpis.totalRegisteredUmkm}</div>
          <div class="kpi-sub">Kuota Desa: ${kpis.quotaUsagePct}% dari ${village.maxUmkmQuota}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Pekerja Terserap</div>
          <div class="kpi-val">${kpis.totalWorkers} Warga</div>
          <div class="kpi-sub">Upah: ${fmtRp(kpis.monthlyVillagePayrollIdr)} / bln</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Skor Kematangan Digital</div>
          <div class="kpi-val">${kpis.digitalMaturityScore} / 100</div>
          <div class="kpi-sub">QRIS: ${kpis.qrisAdoptionPct}% · Luar Desa: ${kpis.outsideVillageSalesPct}%</div>
        </div>
      </div>

      <h2>I. Peta Kinerja Ekonomi per Dusun / Wilayah</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:32px;">No</th>
            <th>Nama Dusun / Lingkungan</th>
            <th class="num">UMKM (Aktif)</th>
            <th class="num">Omzet Bulanan</th>
            <th class="num">Tenaga Kerja</th>
            <th class="num">QRIS Aktif</th>
            <th>Sektor Dominan</th>
          </tr>
        </thead>
        <tbody>${dusunRowsHtml}</tbody>
      </table>

      <h2>II. Struktur Ekonomi Desa Menurut Sektor Usaha</h2>
      <table>
        <thead>
          <tr>
            <th>Sektor Ekonomi Desa</th>
            <th class="num">Jumlah Pelaku</th>
            <th class="num">Omzet Bulanan</th>
            <th class="num">Kontribusi (%)</th>
            <th class="num">Serapan SDM</th>
          </tr>
        </thead>
        <tbody>${sectorRowsHtml}</tbody>
      </table>

      <div class="callout">
        <strong>Kesimpulan Eksekutif untuk Kepala Desa &amp; BPD:</strong>
        Ekonomi <strong>${esc(village.villageName)}</strong> mencatat perputaran transaksi terpantau sebesar <strong>${fmtRp(kpis.monthlyVillageGmvIdr)}/bulan</strong> (proyeksi tahunan <strong>${fmtRp(kpis.annualizedVillageGmvIdr)}</strong>) dengan <strong>${kpis.activeUmkmCount} produsen aktif</strong> dan menyerap <strong>${kpis.totalWorkers} tenaga kerja warga desa</strong>. Dusun terkuat saat ini adalah <strong>${esc(dusunBreakdown[0]?.dusun || "-")}</strong>. Prioritas intervensi desa selanjutnya adalah pendampingan terhadap <strong>${kpis.needsMentoringCount + kpis.passiveCount} UMKM</strong> yang membutuhkan pembinaan serta percepatan legalitas NIB (baru ${kpis.nibCompliancePct}%).
      </div>

      ${buildOfficialSignatureBlock(
        analytics,
        `Sekretaris ${village.villageName}`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Ringkasan Eksekutif Ekonomi Desa</span>
        <span>${esc(docCode)} · Powered by ${esc(publisherProfile.companyName)}</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `laporan-eksekutif-ekonomi-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "Dusun",
        "Total UMKM",
        "UMKM Aktif",
        "Omzet Bulanan (IDR)",
        "Tenaga Kerja (Org)",
        "QRIS Aktif",
        "NIB Terdaftar",
        "Sektor Dominan",
      ],
      csvRows: dusunBreakdown.map((d) => [
        d.dusun,
        d.totalUmkm,
        d.activeUmkm,
        d.monthlyGmvIdr,
        d.totalWorkers,
        d.qrisCount,
        d.nibCount,
        VILLAGE_SECTOR_LABELS[d.topSector],
      ]),
    };
  }

  // =========================================================================
  // 2. COMMODITIES — Laporan Analisis Komoditas Unggulan & Produk Terlaris
  // =========================================================================
  if (scope === "commodities") {
    const docCode = buildSuratNumber(village.suratPrefix, "KOMODITAS");
    const title = `LAPORAN ANALISIS KOMODITAS UNGGULAN & VOLUME PERDAGANGAN ${village.villageName.toUpperCase()}`;
    const subtitle = "Pemeringkatan Produk Terlaris Desa, Volume Penjualan, Harga Rata-Rata, Margin & Permintaan Luar Desa";
    const totalCmdGmv = commodities.reduce((a, b) => a + b.monthlyGmvIdr, 0);
    const totalCmdUnits = commodities.reduce((a, b) => a + b.monthlyUnitsSold, 0);
    const topCmd = commodities[0];

    const rowsHtml = commodities
      .map((c, idx) => {
        const share = totalCmdGmv > 0 ? ((c.monthlyGmvIdr / totalCmdGmv) * 100).toFixed(1) : "0.0";
        const pillClass =
          c.momentum === "Naik Tajam"
            ? "pill-ok"
            : c.momentum === "Peluang Ekspor Desa"
              ? "pill-info"
              : "pill-warn";
        return `
          <tr>
            <td class="ctr"><strong>#${idx + 1}</strong></td>
            <td><strong>${esc(c.commodityName)}</strong><br/><span style="color:#64748b;font-size:9px;">${esc(VILLAGE_SECTOR_LABELS[c.sector])} · Puncak: ${esc(c.seasonalPeak)}</span></td>
            <td class="num">${c.activeProducersCount}</td>
            <td class="num">${c.monthlyUnitsSold.toLocaleString("id-ID")} ${esc(c.unitLabel)}</td>
            <td class="num">${fmtRp(c.avgPriceIdr)}</td>
            <td class="num"><strong>${fmtRp(c.monthlyGmvIdr)}</strong><br/><span style="color:#64748b;font-size:9px;">Pangsa ${share}%</span></td>
            <td class="num">${c.grossMarginPct}% / +${c.yoyGrowthPct}%</td>
            <td class="ctr"><span class="pill ${pillClass}">${esc(c.momentum)}</span><br/><span style="font-size:8.5px;color:#475569;">Luar Desa ${c.outsideVillageBuyerPct}%</span></td>
          </tr>`;
      })
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Laporan Pemetaan Komoditas Unggulan, Volume Perdagangan & Produk Terlaris Desa", "1 Berkas Analisis Komoditas")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Komoditas Terpantau</div>
          <div class="kpi-val">${commodities.length} Produk Utama</div>
          <div class="kpi-sub">Tersinkron POS &amp; Katalog WA</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Volume / Bulan</div>
          <div class="kpi-val">${totalCmdUnits.toLocaleString("id-ID")} Unit</div>
          <div class="kpi-sub">Lintas seluruh produsen desa</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Nilai Perdagangan / Bln</div>
          <div class="kpi-val">${fmtRp(totalCmdGmv)}</div>
          <div class="kpi-sub">AOV Desa: ${fmtRp(kpis.avgOrderValueIdr)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Komoditas #1 Terlaris</div>
          <div class="kpi-val" style="font-size:11px;">${esc(topCmd?.commodityName || "-")}</div>
          <div class="kpi-sub">Tumbuh +${topCmd?.yoyGrowthPct ?? 0}% YoY</div>
        </div>
      </div>

      <h2>Daftar Pemeringkatan Komoditas &amp; Produk Paling Laku di ${esc(village.villageName)}</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:32px;">Rank</th>
            <th>Nama Komoditas / Produk &amp; Pola Musiman</th>
            <th class="num">Produsen</th>
            <th class="num">Volume / Bln</th>
            <th class="num">Harga Rata2</th>
            <th class="num">Nilai Omzet / Bln</th>
            <th class="num">Margin / YoY</th>
            <th class="ctr">Momentum &amp; Pasar</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="callout">
        <strong>Rekomendasi Pengelolaan Komoditas untuk ${esc(village.bumdesName)}:</strong>
        Komoditas <strong>${esc(topCmd?.commodityName || "-")}</strong> menjadi kontributor perdagangan terbesar desa dengan permintaan luar desa mencapai <strong>${topCmd?.outsideVillageBuyerPct ?? 0}%</strong>. Disarankan agar BUMDes menyusun kalender panen &amp; kemasan standar sebelum periode puncak (<em>${esc(topCmd?.seasonalPeak || "-")}</em>) untuk menjaga kontinuitas pasokan dan menaikkan harga jual petani/pengrajin sebesar 12%–18%.
      </div>

      ${buildOfficialSignatureBlock(
        analytics,
        `Direktur ${village.bumdesName}`,
        village.bumdesDirectorName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Produk &amp; Komoditas Terlaris Desa</span>
        <span>${esc(docCode)} · Data POS &amp; Katalog UMKM Desa</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `analisis-komoditas-terlaris-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "Ranking",
        "Komoditas",
        "Sektor",
        "Jumlah Produsen",
        "Volume Bulanan",
        "Satuan",
        "Harga Rata-Rata (IDR)",
        "Omzet Bulanan (IDR)",
        "Gross Margin (%)",
        "Pertumbuhan YoY (%)",
        "Pembeli Luar Desa (%)",
        "Puncak Musiman",
        "Momentum",
      ],
      csvRows: commodities.map((c, idx) => [
        idx + 1,
        c.commodityName,
        VILLAGE_SECTOR_LABELS[c.sector],
        c.activeProducersCount,
        c.monthlyUnitsSold,
        c.unitLabel,
        c.avgPriceIdr,
        c.monthlyGmvIdr,
        c.grossMarginPct,
        c.yoyGrowthPct,
        c.outsideVillageBuyerPct,
        c.seasonalPeak,
        c.momentum,
      ]),
    };
  }

  // =========================================================================
  // 3. PRODUCERS — Buku Induk & Direktori Produsen / UMKM Aktif Desa
  // =========================================================================
  if (scope === "producers") {
    const docCode = buildSuratNumber(village.suratPrefix, "PRODUSEN");
    const title = `BUKU INDUK & DIREKTORI PRODUSEN / UMKM AKTIF ${village.villageName.toUpperCase()}`;
    const subtitle = "Registrasi By-Name By-Dusun, Status Keaktifan Transaksi, Kapasitas Produksi & Matriks Legalitas (NIB/PIRT/Halal/QRIS)";

    const rowsHtml = producers
      .map((p, idx) => {
        const statusClass =
          p.activityStatus === "aktif_kuat"
            ? "pill-ok"
            : p.activityStatus === "aktif_stabil"
              ? "pill-info"
              : p.activityStatus === "perlu_pendampingan"
                ? "pill-warn"
                : "pill-bad";
        const legalTags = [
          p.hasNib ? "NIB ✓" : "NIB ✗",
          p.hasPirt ? "PIRT ✓" : "PIRT ✗",
          p.hasHalal ? "Halal ✓" : "Halal ✗",
          p.hasQris ? "QRIS ✓" : "QRIS ✗",
        ].join(" · ");
        return `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(p.businessName)}</strong><br/><span style="font-size:9px;color:#475569;">Pemilik: ${esc(p.ownerName)} · WA: ${esc(p.phone)}</span></td>
            <td>${esc(p.dusun)}<br/><span style="font-size:9px;color:#64748b;">${esc(VILLAGE_SECTOR_LABELS[p.sector])}</span></td>
            <td>${esc(p.mainProduct)}<br/><span style="font-size:9px;color:#475569;">Kap: ${p.monthlyCapacityUnits.toLocaleString("id-ID")}/bln</span></td>
            <td class="ctr"><span class="pill ${statusClass}">${esc(VILLAGE_ACTIVITY_LABELS[p.activityStatus])}</span></td>
            <td class="num">${fmtRp(p.monthlyGmvIdr)}<br/><span style="font-size:9px;color:#64748b;">${p.monthlyOrders} trx/bln</span></td>
            <td style="font-size:9px;">${esc(legalTags)}</td>
          </tr>`;
      })
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Buku Induk Registrasi Produsen, Keaktifan Transaksi & Status Legalitas UMKM Desa", "1 Berkas Direktori UMKM")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Aktif Kuat &amp; Stabil</div>
          <div class="kpi-val">${kpis.activeUmkmCount} Produsen</div>
          <div class="kpi-sub">${kpis.strongActiveCount} Aktif Kuat</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Perlu Binaan / Pasif</div>
          <div class="kpi-val">${kpis.needsMentoringCount + kpis.passiveCount} Produsen</div>
          <div class="kpi-sub">${kpis.needsMentoringCount} Binaan · ${kpis.passiveCount} Pasif</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kepemilikan NIB &amp; Halal</div>
          <div class="kpi-val">${kpis.nibCompliancePct}% / ${kpis.halalCompliancePct}%</div>
          <div class="kpi-sub">PIRT Terdaftar: ${kpis.pirtCompliancePct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Inklusi QRIS Merchant</div>
          <div class="kpi-val">${kpis.qrisAdoptionPct}%</div>
          <div class="kpi-sub">Kandidat KUR: ${kpis.kurCandidateCount} UMKM</div>
        </div>
      </div>

      <h2>Direktori Resmi Produsen &amp; UMKM Terdaftar di ${esc(village.villageName)}</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Nama Usaha, Pemilik &amp; Kontak</th>
            <th>Dusun &amp; Sektor</th>
            <th>Produk Utama &amp; Kapasitas</th>
            <th class="ctr">Status Aktif</th>
            <th class="num">Omzet &amp; Trx/Bln</th>
            <th>Status Legalitas &amp; QRIS</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      ${buildOfficialSignatureBlock(
        analytics,
        `Sekretaris ${village.villageName}`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Produsen &amp; Direktori UMKM Aktif Desa</span>
        <span>${esc(docCode)} · Validasi By-Name By-Dusun</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `direktori-produsen-umkm-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "No",
        "Nama Usaha",
        "Pemilik",
        "No WA",
        "Dusun",
        "Sektor",
        "Produk Utama",
        "Status Keaktifan",
        "Omzet Bulanan (IDR)",
        "Order/Bln",
        "Kapasitas/Bln",
        "NIB",
        "PIRT",
        "Halal",
        "QRIS",
        "Butuh KUR",
      ],
      csvRows: producers.map((p, idx) => [
        idx + 1,
        p.businessName,
        p.ownerName,
        p.phone,
        p.dusun,
        VILLAGE_SECTOR_LABELS[p.sector],
        p.mainProduct,
        VILLAGE_ACTIVITY_LABELS[p.activityStatus],
        p.monthlyGmvIdr,
        p.monthlyOrders,
        p.monthlyCapacityUnits,
        p.hasNib ? "YA" : "BELUM",
        p.hasPirt ? "YA" : "BELUM",
        p.hasHalal ? "YA" : "BELUM",
        p.hasQris ? "YA" : "BELUM",
        p.needsKurFinancing ? "YA" : "TIDAK",
      ]),
    };
  }

  // =========================================================================
  // 4. WORKFORCE — Laporan Penyerapan Tenaga Kerja & Demografi SDM Desa
  // =========================================================================
  if (scope === "workforce") {
    const docCode = buildSuratNumber(village.suratPrefix, "NAKER");
    const title = `LAPORAN PENYERAPAN TENAGA KERJA & DEMOGRAFI PEKERJA UMKM ${village.villageName.toUpperCase()}`;
    const subtitle = "Rekapitulasi Pekerja Tetap vs Harian/Musiman, Keterlibatan Perempuan, Distribusi Per Dusun & Perputaran Upah Desa";
    const avgWagePerWorker =
      kpis.totalWorkers > 0 ? Math.round(kpis.monthlyVillagePayrollIdr / kpis.totalWorkers) : 0;

    const dusunWorkforceHtml = dusunBreakdown
      .map(
        (d, idx) => `
        <tr>
          <td class="ctr">${idx + 1}</td>
          <td><strong>${esc(d.dusun)}</strong></td>
          <td class="num">${d.totalUmkm} UMKM</td>
          <td class="num">${d.permanentWorkers} org</td>
          <td class="num">${d.seasonalWorkers} org</td>
          <td class="num"><strong>${d.totalWorkers} org</strong></td>
          <td class="num">${d.femaleWorkers} org (${d.totalWorkers > 0 ? Math.round((d.femaleWorkers / d.totalWorkers) * 100) : 0}%)</td>
          <td class="num">${fmtRp(d.monthlyPayrollIdr)}</td>
        </tr>`,
      )
      .join("");

    const topEmployersHtml = [...producers]
      .sort((a, b) => b.permanentWorkers + b.seasonalWorkers - (a.permanentWorkers + a.seasonalWorkers))
      .map((p, idx) => {
        const tot = p.permanentWorkers + p.seasonalWorkers;
        return `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(p.businessName)}</strong> (${esc(p.dusun)})</td>
            <td>${esc(VILLAGE_SECTOR_LABELS[p.sector])}</td>
            <td class="num">${p.permanentWorkers}</td>
            <td class="num">${p.seasonalWorkers}</td>
            <td class="num"><strong>${tot} org</strong></td>
            <td class="num">${p.femaleWorkers} org</td>
            <td class="num">${fmtRp(p.monthlyPayrollIdr)}</td>
          </tr>`;
      })
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Laporan Resmi Penyerapan Tenaga Kerja & Distribusi Upah Sektor UMKM Desa", "1 Berkas Demografi Tenaga Kerja")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Pekerja UMKM</div>
          <div class="kpi-val">${kpis.totalWorkers} Orang</div>
          <div class="kpi-sub">${kpis.workingAgeAbsorptionPct}% dari usia produktif (${village.workingAgePopulation.toLocaleString("id-ID")})</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tetap vs Harian/Musiman</div>
          <div class="kpi-val">${kpis.permanentWorkers} / ${kpis.seasonalWorkers}</div>
          <div class="kpi-sub">Tetap: ${kpis.totalWorkers > 0 ? Math.round((kpis.permanentWorkers / kpis.totalWorkers) * 100) : 0}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Pekerja Perempuan</div>
          <div class="kpi-val">${kpis.femaleWorkers} Orang</div>
          <div class="kpi-sub">Pangsa gender: ${kpis.femaleSharePct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Perputaran Upah / Bln</div>
          <div class="kpi-val">${fmtRp(kpis.monthlyVillagePayrollIdr)}</div>
          <div class="kpi-sub">Rata2 ${fmtRp(avgWagePerWorker)}/pekerja/bln</div>
        </div>
      </div>

      <h2>I. Distribusi Penyerapan Tenaga Kerja &amp; Upah per Dusun</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Dusun</th>
            <th class="num">Unit UMKM</th>
            <th class="num">Tetap</th>
            <th class="num">Musiman</th>
            <th class="num">Total SDM</th>
            <th class="num">Perempuan</th>
            <th class="num">Total Upah / Bln</th>
          </tr>
        </thead>
        <tbody>${dusunWorkforceHtml}</tbody>
      </table>

      <h2>II. Rincian Penyerapan Tenaga Kerja per Pelaku Usaha / Produsen</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Nama Usaha &amp; Dusun</th>
            <th>Sektor</th>
            <th class="num">Tetap</th>
            <th class="num">Musiman</th>
            <th class="num">Total</th>
            <th class="num">Perempuan</th>
            <th class="num">Payroll / Bln</th>
          </tr>
        </thead>
        <tbody>${topEmployersHtml}</tbody>
      </table>

      <div class="callout">
        <strong>Dampak Sosial-Ketenagakerjaan Desa (SDGs Desa Tujuan 8):</strong>
        Sektor UMKM &amp; BUMDes di ${esc(village.villageName)} menyalurkan perputaran upah langsung ke rumah tangga warga sebesar <strong>${fmtRp(kpis.annualVillagePayrollIdr)} per tahun</strong> dengan partisipasi tenaga kerja perempuan mencapai <strong>${kpis.femaleSharePct}%</strong>. Data ini dapat digunakan langsung sebagai bukti capaian pengurangan pengangguran terbuka desa dalam laporan LPPD &amp; Musrenbangdes.
      </div>

      ${buildOfficialSignatureBlock(
        analytics,
        `Kasi Kesejahteraan / Sekdes ${village.villageName}`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Tenaga Kerja &amp; Penyerapan SDM Desa</span>
        <span>${esc(docCode)} · Sumber Data HRD &amp; Profil UMKM Desa</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `laporan-tenaga-kerja-sdm-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "Nama Usaha",
        "Dusun",
        "Sektor",
        "Pekerja Tetap",
        "Pekerja Harian/Musiman",
        "Total Pekerja",
        "Pekerja Perempuan",
        "Total Upah Bulanan (IDR)",
        "Total Upah Tahunan (IDR)",
      ],
      csvRows: producers.map((p) => [
        p.businessName,
        p.dusun,
        VILLAGE_SECTOR_LABELS[p.sector],
        p.permanentWorkers,
        p.seasonalWorkers,
        p.permanentWorkers + p.seasonalWorkers,
        p.femaleWorkers,
        p.monthlyPayrollIdr,
        p.monthlyPayrollIdr * 12,
      ]),
    };
  }

  // =========================================================================
  // 5. PROSPECTS — Naskah Prospek Usaha, Potensi KUR & Rekomendasi Intervensi
  // =========================================================================
  if (scope === "prospects") {
    const docCode = buildSuratNumber(village.suratPrefix, "PROSPEK");
    const title = `NASKAH ANALISIS PROSPEK USAHA, POTENSI KUR & REKOMENDASI INTERVENSI ${village.villageName.toUpperCase()}`;
    const subtitle = "Peluang Ekspansi Pasar Luar Desa, Daftar Kandidat Penerima KUR/Bantuan Alat & Rencana Aksi Pemberdayaan";
    const totalEstImpact = prospects.reduce((a, b) => a + b.estimatedAnnualImpactIdr, 0);
    const kurList = producers.filter((p) => p.needsKurFinancing);

    const prospectRowsHtml = prospects
      .map(
        (pr, idx) => `
        <tr>
          <td class="ctr">${idx + 1}</td>
          <td><span class="pill ${pr.priority === "TINGGI" ? "pill-bad" : pr.priority === "STRATEGIS" ? "pill-ok" : "pill-warn"}">${esc(pr.priority)}</span><br/><strong>${esc(pr.category)}</strong></td>
          <td><strong>${esc(pr.title)}</strong><br/><span style="font-size:9px;color:#475569;">Sasaran: ${esc(pr.targetGroup)}</span></td>
          <td class="num">${pr.affectedCount} unit</td>
          <td class="num"><strong>+${fmtRp(pr.estimatedAnnualImpactIdr)}</strong>/thn</td>
          <td>${esc(pr.actionPlan)}<br/><span style="font-size:9px;color:#047857;">PIC: ${esc(pr.picInstitusi)}</span></td>
        </tr>`,
      )
      .join("");

    const kurTableHtml = kurList
      .map(
        (p, idx) => `
        <tr>
          <td class="ctr">${idx + 1}</td>
          <td><strong>${esc(p.businessName)}</strong> (${esc(p.ownerName)})</td>
          <td>${esc(p.dusun)}</td>
          <td>${esc(p.mainProduct)}</td>
          <td class="num">${fmtRp(p.monthlyGmvIdr)}/bln</td>
          <td class="num">${p.permanentWorkers + p.seasonalWorkers} org</td>
          <td class="ctr">${p.hasNib ? "Siap Bank (NIB ✓)" : "Perlu NIB Dahulu"}</td>
        </tr>`,
      )
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Naskah Rekomendasi Prospek Ekonomi, Pengajuan KUR Kolektif & Program Intervensi Desa", "1 Berkas Analisis Prospek")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Potensi Tambahan Omzet</div>
          <div class="kpi-val">+${fmtRp(totalEstImpact)}</div>
          <div class="kpi-sub">Estimasi dampak tahunan terukur</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kandidat Prioritas KUR</div>
          <div class="kpi-val">${kurList.length} UMKM</div>
          <div class="kpi-sub">Berbasis riwayat transaksi riil</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Gap Legalitas (NIB/Halal)</div>
          <div class="kpi-val">${producers.filter((p) => !p.hasNib || !p.hasHalal).length} UMKM</div>
          <div class="kpi-sub">Target klinik 1-hari jadi Balai Desa</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Penetrasi Pasar Luar Desa</div>
          <div class="kpi-val">${kpis.outsideVillageSalesPct}%</div>
          <div class="kpi-sub">Siap diagregasi ${esc(village.bumdesName)}</div>
        </div>
      </div>

      <h2>I. Matriks Prospek Pertumbuhan &amp; Rekomendasi Kebijakan Desa</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Prioritas &amp; Pilar</th>
            <th>Program Prospek &amp; Kelompok Sasaran</th>
            <th class="num">Cakupan</th>
            <th class="num">Est. Dampak/Thn</th>
            <th>Rencana Aksi &amp; Penanggung Jawab</th>
          </tr>
        </thead>
        <tbody>${prospectRowsHtml}</tbody>
      </table>

      <h2>II. Daftar Nominatif Kandidat Penerima Rekomendasi KUR &amp; Bantuan Modal Desa</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Nama UMKM &amp; Pemilik</th>
            <th>Dusun</th>
            <th>Produk Utama</th>
            <th class="num">Omzet Terverifikasi</th>
            <th class="num">Pekerja</th>
            <th class="ctr">Kesiapan Administrasi</th>
          </tr>
        </thead>
        <tbody>${kurTableHtml || `<tr><td colspan="7" class="ctr">Belum ada UMKM yang mengajukan rekomendasi KUR.</td></tr>`}</tbody>
      </table>

      ${buildOfficialSignatureBlock(
        analytics,
        `Direktur ${village.bumdesName}`,
        village.bumdesDirectorName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Prospek Pasar &amp; Rekomendasi Intervensi Desa</span>
        <span>${esc(docCode)} · Rekomendasi Berbasis Data Transaksi Nyata</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `naskah-prospek-intervensi-kur-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "Prioritas",
        "Kategori Prospek",
        "Judul Program",
        "Kelompok Sasaran",
        "Jumlah Terdampak",
        "Estimasi Dampak Tahunan (IDR)",
        "Rencana Aksi",
        "PIC Institusi",
      ],
      csvRows: prospects.map((pr) => [
        pr.priority,
        pr.category,
        pr.title,
        pr.targetGroup,
        pr.affectedCount,
        pr.estimatedAnnualImpactIdr,
        pr.actionPlan,
        pr.picInstitusi,
      ]),
    };
  }

  // =========================================================================
  // 6. FORECASTING — Dokumen Proyeksi Ekonomi Desa 1–5 Tahun (RPJMDes/RKPDes)
  // =========================================================================
  if (scope === "forecasting") {
    const docCode = buildSuratNumber(village.suratPrefix, "FORECAST-5TH");
    const title = `DOKUMEN PROYEKSI & FORECASTING EKONOMI ${village.villageName.toUpperCase()} (TAHUN 1–5)`;
    const subtitle = `Lampiran Kuantitatif Penyusunan RPJMDes, RKPDes & Musrenbangdes (${forecast5Years[0]?.calendarYear}–${forecast5Years[4]?.calendarYear}) · 3 Skenario`;
    const yr5 = forecast5Years[4];

    const forecastTableHtml = forecast5Years
      .map(
        (r) => `
        <tr>
          <td class="ctr"><strong>Th ${r.yearIndex} (${r.calendarYear})</strong></td>
          <td class="num">${fmtRp(r.conservative.annualGmvIdr)}<br/><span style="font-size:8.5px;color:#64748b;">${r.conservative.activeUmkm} UMKM · ${r.conservative.totalWorkers} SDM</span></td>
          <td class="num" style="background:#ecfdf5;"><strong>${fmtRp(r.moderate.annualGmvIdr)}</strong><br/><span style="font-size:8.5px;color:#065f46;">${r.moderate.activeUmkm} UMKM · ${r.moderate.totalWorkers} SDM (+${r.moderate.cumulativeNewJobs})</span></td>
          <td class="num"><strong>${fmtRp(r.accelerated.annualGmvIdr)}</strong><br/><span style="font-size:8.5px;color:#0369a1;">${r.accelerated.activeUmkm} UMKM · ${r.accelerated.totalWorkers} SDM (+${r.accelerated.cumulativeNewJobs})</span></td>
          <td class="num">${fmtRp(r.moderate.bumdesAnnualTurnoverIdr)}</td>
          <td class="num"><strong>${fmtRp(r.moderate.padesContributionIdr)}</strong></td>
          <td class="ctr">${r.moderate.qrisAdoptionPct}%</td>
        </tr>`,
      )
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Dokumen Proyeksi & Forecasting Ekonomi Desa 1–5 Tahun (Lampiran RPJMDes / RKPDes / Musrenbangdes)", "1 Berkas Proyeksi 5 Tahun")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Baseline PDRB Mikro (${analytics.forecastParams.baseYear})</div>
          <div class="kpi-val">${fmtRp(kpis.annualizedVillageGmvIdr)}</div>
          <div class="kpi-sub">${kpis.totalRegisteredUmkm} UMKM · ${kpis.totalWorkers} Pekerja</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Target Th-5 (Moderat)</div>
          <div class="kpi-val">${fmtRp(yr5?.moderate.annualGmvIdr ?? 0)}</div>
          <div class="kpi-sub">Akselerasi: ${fmtRp(yr5?.accelerated.annualGmvIdr ?? 0)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Lapangan Kerja Baru (Th-5)</div>
          <div class="kpi-val">+${yr5?.moderate.cumulativeNewJobs ?? 0} Orang</div>
          <div class="kpi-sub">Total SDM Moderat: ${yr5?.moderate.totalWorkers ?? 0} org</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kontribusi PADes (Th-5)</div>
          <div class="kpi-val">${fmtRp(yr5?.moderate.padesContributionIdr ?? 0)}</div>
          <div class="kpi-sub">Akselerasi: ${fmtRp(yr5?.accelerated.padesContributionIdr ?? 0)}/thn</div>
        </div>
      </div>

      <h2>I. Tabel Proyeksi Multi-Skenario Ekonomi Desa Tahun 1 s.d. Tahun 5</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr">Horizon Tahun</th>
            <th class="num">Konservatif (Baseline)</th>
            <th class="num">Moderat (Pendampingan Desa)</th>
            <th class="num">Akselerasi (BUMDes + Digital Penuh)</th>
            <th class="num">Omzet BUMDes (Mod)</th>
            <th class="num">Kontribusi PADes (Mod)</th>
            <th class="ctr">QRIS (Mod)</th>
          </tr>
        </thead>
        <tbody>${forecastTableHtml}</tbody>
      </table>

      <h2>II. Asumsi Metodologi &amp; Parameter Perhitungan Forecasting</h2>
      <div class="callout">
        <ul style="margin:0;padding-left:16px;">
          <li><strong>Baseline Historis:</strong> Omzet tahunan terpantau dari aplikasi UMKM desa sebesar ${fmtRp(kpis.annualizedVillageGmvIdr)} dengan ${kpis.totalWorkers} tenaga kerja aktif.</li>
          <li><strong>Parameter Pertumbuhan Permintaan:</strong> ${analytics.forecastParams.annualDemandGrowthPct}%/tahun (Moderat), akselerasi tambahan +${analytics.forecastParams.bumdesAggregationLiftPct}% melalui agregasi pemasaran luar kota oleh ${esc(village.bumdesName)}.</li>
          <li><strong>Parameter Onboarding UMKM Baru:</strong> +${analytics.forecastParams.umkmOnboardingGrowthPct}%/tahun dan target inklusi pembayaran digital QRIS mencapai ${analytics.forecastParams.qrisTargetYear5Pct}% pada Tahun ke-5.</li>
          <li><strong>Estimasi Kontribusi PADes:</strong> Dihitung konservatif sebesar ${analytics.forecastParams.padesShareOfBumdesPct}% dari estimasi laba bersih (14%) transaksi yang diagregasi BUMDes.</li>
        </ul>
      </div>

      ${buildOfficialSignatureBlock(
        analytics,
        `Sekretaris ${village.villageName} (Tim Penyusun RPJMDes)`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Forecasting Ekonomi Desa 1–5 Tahun (RPJMDes / RKPDes)</span>
        <span>${esc(docCode)} · Simulasi 3-Skenario Kuantitatif</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `forecasting-ekonomi-desa-5tahun-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "Tahun Ke",
        "Tahun Kalender",
        "Omzet Konservatif (IDR)",
        "Omzet Moderat (IDR)",
        "Omzet Akselerasi (IDR)",
        "UMKM Aktif Moderat",
        "Total Pekerja Moderat",
        "Lapangan Kerja Baru Moderat",
        "Omzet BUMDes Moderat (IDR)",
        "Kontribusi PADes Moderat (IDR)",
        "Adopsi QRIS Moderat (%)",
      ],
      csvRows: forecast5Years.map((r) => [
        r.yearIndex,
        r.calendarYear,
        r.conservative.annualGmvIdr,
        r.moderate.annualGmvIdr,
        r.accelerated.annualGmvIdr,
        r.moderate.activeUmkm,
        r.moderate.totalWorkers,
        r.moderate.cumulativeNewJobs,
        r.moderate.bumdesAnnualTurnoverIdr,
        r.moderate.padesContributionIdr,
        r.moderate.qrisAdoptionPct,
      ]),
    };
  }

  // =========================================================================
  // 7. CENSUS M11 — Rekapitulasi Sensus Ekonomi UMKM Desa Standar BPS / BI
  // =========================================================================
  if (scope === "census_m11") {
    const docCode = buildSuratNumber(village.suratPrefix, "SENSUS-M11");
    const title = `REKAPITULASI SENSUS EKONOMI UMKM DESA (STANDAR BPS · DINAS PMD · BANK INDONESIA)`;
    const subtitle = `Integrasi M11 Radar Ekonomi & Sensus UMKM — ${village.villageName}, ${village.kecamatan}, ${village.kabupaten}`;
    const estimatedValueAddedAnnual = Math.round(kpis.annualizedVillageGmvIdr * 0.36);

    const censusIndicators: Array<[string, string, string]> = [
      ["Identitas Wilayah Administrasi", `${village.villageName}, ${village.kecamatan}, ${village.kabupaten}, ${village.provinsi}`, "BPS Wilayah / Kemendagri"],
      ["Jumlah Populasi & Usia Produktif", `${village.totalPopulation.toLocaleString("id-ID")} jiwa (${village.workingAgePopulation.toLocaleString("id-ID")} usia kerja)`, "Profil Kependudukan Desa"],
      ["Total Unit Usaha UMKM Terdata", `${kpis.totalRegisteredUmkm} unit (${kpis.activeUmkmCount} aktif bertransaksi)`, "Sensus Ekonomi BPS"],
      ["Nilai Perdagangan Bruto (Observed GMV/Thn)", fmtRp(kpis.annualizedVillageGmvIdr), "Indikator PDRB Mikro Desa"],
      ["Estimasi Nilai Tambah Bruto (NTB ~36%)", fmtRp(estimatedValueAddedAnnual), "Metodologi BPS NTB UMKM"],
      ["Penyerapan Tenaga Kerja Sektor UMKM", `${kpis.totalWorkers} pekerja (${kpis.permanentWorkers} tetap, ${kpis.seasonalWorkers} harian, ${kpis.femaleWorkers} perempuan)`, "SDGs Desa Tujuan 8 / Disnaker"],
      ["Total Kompensasi / Upah Warga (Tahunan)", fmtRp(kpis.annualVillagePayrollIdr), "Distribusi Pendapatan Rumah Tangga"],
      ["Inklusi Pembayaran Digital QRIS (Merchant / GMV)", `${kpis.qrisAdoptionPct}% merchant · ${kpis.weightedQrisGmvPct}% nilai transaksi`, "Bank Indonesia (QRIS)"],
      ["Formalisasi Legalitas Usaha (NIB / Halal / PIRT)", `NIB ${kpis.nibCompliancePct}% · Halal ${kpis.halalCompliancePct}% · PIRT ${kpis.pirtCompliancePct}%`, "Dinas Koperasi UKM & OSS BKPM"],
      ["Orientasi Pasar Luar Desa (Ekspor Mikro)", `${kpis.outsideVillageSalesPct}% dari total omzet desa`, "Disperindag & BUMDes"],
    ];

    const indicatorRowsHtml = censusIndicators
      .map(
        ([label, val, std], idx) => `
        <tr>
          <td class="ctr">${idx + 1}</td>
          <td><strong>${esc(label)}</strong></td>
          <td><strong>${esc(val)}</strong></td>
          <td>${esc(std)}</td>
        </tr>`,
      )
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Penyampaian Rekapitulasi Sensus Ekonomi UMKM Desa (Standar BPS, Dinas PMD, Dinas Koperasi & Bank Indonesia)", "1 Berkas Dataset Sensus M11")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>

      <h2>I. Indikator Baku Sensus Ekonomi Desa Terverifikasi Sistem M11</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Indikator Sensus Ekonomi &amp; Inklusi</th>
            <th>Capaian Terukur (Real-Time)</th>
            <th>Rujukan Instansi / Standar</th>
          </tr>
        </thead>
        <tbody>${indicatorRowsHtml}</tbody>
      </table>

      <h2>II. Distribusi Sensus Menurut Sektor Usaha Desa</h2>
      <table>
        <thead>
          <tr>
            <th>Sektor KBLI / Usaha Desa</th>
            <th class="num">Unit Usaha</th>
            <th class="num">Aktif</th>
            <th class="num">GMV Tahunan (Est.)</th>
            <th class="num">Pangsa (%)</th>
            <th class="num">Tenaga Kerja</th>
          </tr>
        </thead>
        <tbody>
          ${sectorBreakdown
            .map(
              (s) => `
            <tr>
              <td><strong>${esc(s.label)}</strong></td>
              <td class="num">${s.umkmCount}</td>
              <td class="num">${s.activeCount}</td>
              <td class="num">${fmtRp(s.monthlyGmvIdr * 12)}</td>
              <td class="num">${s.gmvSharePct}%</td>
              <td class="num">${s.totalWorkers} org</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>

      ${buildOfficialSignatureBlock(
        analytics,
        `Sekretaris ${village.villageName}`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Sensus Ekonomi UMKM Desa Standar BPS / BI (M11)</span>
        <span>${esc(docCode)} · Siap Serah Terima Kecamatan / Dinas PMD / BPS</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `sensus-ekonomi-bps-m11-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: ["No", "Indikator Sensus", "Capaian Terukur", "Rujukan Instansi"],
      csvRows: censusIndicators.map(([label, val, std], idx) => [idx + 1, label, val, std]),
    };
  }

  // =========================================================================
  // 7B. ACTIVITIES — Laporan Realisasi Kegiatan Desa, Ketahanan Pangan 20% & LPJ
  // =========================================================================
  if (scope === "activities") {
    const docCode = buildSuratNumber(village.suratPrefix, "KEGIATAN-LPJ");
    const title = `LAPORAN REALISASI KEGIATAN PEMBERDAYAAN UMKM & KETAHANAN PANGAN ${village.villageName.toUpperCase()}`;
    const subtitle = "Pertanggungjawaban Serapan Dana Desa 20% Ketahanan Pangan, APBDes Pemberdayaan & Program BUMDes (Lampiran LPJ / LPPD / Musdes)";
    const acts = analytics.activities;
    const totalBudget = acts.reduce((a, b) => a + b.budgetIdr, 0);
    const totalRealized = acts.reduce((a, b) => a + b.realizedIdr, 0);
    const absorptionPct = totalBudget > 0 ? Math.round((totalRealized / totalBudget) * 100) : 0;
    const totalBeneficiaryUmkm = acts.reduce((a, b) => a + b.beneficiaryUmkmCount, 0);

    const rowsHtml = acts
      .map((a, idx) => {
        const pct = a.budgetIdr > 0 ? Math.round((a.realizedIdr / a.budgetIdr) * 100) : 0;
        const statusCls =
          a.status === "selesai" ? "pill-ok" : a.status === "berjalan" ? "pill-info" : "pill-warn";
        return `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(a.title)}</strong><br/><span style="font-size:9px;color:#475569;">${esc(VILLAGE_ACTIVITY_CATEGORY_LABELS[a.category])} · Jadwal: ${esc(a.dateLabel)}</span></td>
            <td>${esc(a.fundingSource)}<br/><span style="font-size:9px;color:#64748b;">PIC: ${esc(a.picName)}</span></td>
            <td class="num">${fmtRp(a.budgetIdr)}</td>
            <td class="num"><strong>${fmtRp(a.realizedIdr)}</strong><br/><span style="font-size:9px;color:#047857;">Serapan ${pct}%</span></td>
            <td class="num">${a.beneficiaryUmkmCount} UMKM<br/><span style="font-size:9px;color:#64748b;">${a.beneficiaryCitizensCount} warga</span></td>
            <td class="ctr"><span class="pill ${statusCls}">${esc(a.status.toUpperCase())}</span></td>
          </tr>`;
      })
      .join("");

    const body = `
      ${buildOfficialKopDesaHtml(analytics, docCode, "Laporan Realisasi Kegiatan Pemberdayaan Ekonomi, Ketahanan Pangan 20% Dana Desa & Serapan Anggaran", "1 Berkas Lampiran LPJ / Musdes")}
      <div class="doc-banner">
        <h1>${esc(title)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Pagu Kegiatan</div>
          <div class="kpi-val">${fmtRp(totalBudget)}</div>
          <div class="kpi-sub">${acts.length} Program Terdaftar</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Realisasi Serapan</div>
          <div class="kpi-val">${fmtRp(totalRealized)}</div>
          <div class="kpi-sub">Tingkat Serapan: ${absorptionPct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Status Ketahanan Pangan</div>
          <div class="kpi-val" style="font-size:11px;">${esc(analytics.foodSecurity.statusLabel)}</div>
          <div class="kpi-sub">${analytics.foodSecurity.foodProducersCount} Produsen · ${analytics.foodSecurity.monthlyFoodSupplyUnits.toLocaleString("id-ID")} unit/bln</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Penerima Manfaat</div>
          <div class="kpi-val">${totalBeneficiaryUmkm} UMKM</div>
          <div class="kpi-sub">Indeks SDGs Desa 8: ${analytics.sdgsGoal8Score}/100</div>
        </div>
      </div>

      <h2>I. Rekapitulasi Pelaksanaan Program Pemberdayaan &amp; Ketahanan Pangan Desa</h2>
      <table>
        <thead>
          <tr>
            <th class="ctr" style="width:28px;">No</th>
            <th>Nama Kegiatan &amp; Kategori</th>
            <th>Sumber Dana &amp; Pelaksana</th>
            <th class="num">Pagu (IDR)</th>
            <th class="num">Realisasi</th>
            <th class="num">Manfaat</th>
            <th class="ctr">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || `<tr><td colspan="7" class="ctr">Belum ada kegiatan desa yang dicatat.</td></tr>`}</tbody>
      </table>

      <div class="callout">
        <strong>Evaluasi Ketahanan Pangan &amp; SDGs Desa Tujuan 8:</strong>
        Sektor pangan ${esc(village.villageName)} ditopang oleh <strong>${analytics.foodSecurity.foodProducersCount} produsen pangan aktif</strong> dengan kapasitas pasokan <strong>${analytics.foodSecurity.monthlyFoodSupplyUnits.toLocaleString("id-ID")} unit/bulan</strong> (omzet pangan ${fmtRp(analytics.foodSecurity.monthlyFoodGmvIdr)}/bulan) dan menyerap <strong>${analytics.foodSecurity.foodWorkersCount} pekerja warga</strong>. Realisasi program ketahanan pangan &amp; pemberdayaan ini menjadi lampiran resmi LPJ APBDes dan bahan evaluasi Musyawarah Desa (Musdes).
      </div>

      ${buildOfficialSignatureBlock(
        analytics,
        `Sekretaris ${village.villageName} (PPKD)`,
        village.sekdesName,
        `Kepala ${village.villageName}`,
        village.kepalaDesaName,
      )}
      <div class="footer-note">
        <span>Dokumen Kontekstual Menu: Kegiatan Desa, Ketahanan Pangan 20% &amp; LPJ Pemberdayaan</span>
        <span>${esc(docCode)} · Lampiran Resmi LPJ APBDes / LPPD / Musdes</span>
      </div>
    `;

    return {
      scope,
      documentCode: docCode,
      documentTitle: title,
      subtitle,
      filenameSlug: `lpj-kegiatan-ketahanan-pangan-${village.villageCode.toLowerCase()}-${dateStamp}`,
      html: wrapA4PrintShell(title, body),
      csvHeaders: [
        "No",
        "Nama Kegiatan",
        "Kategori",
        "Sumber Dana",
        "Pagu Anggaran (IDR)",
        "Realisasi (IDR)",
        "Serapan (%)",
        "Penerima UMKM",
        "Penerima Warga",
        "Status",
        "Jadwal",
        "Pelaksana / PIC",
      ],
      csvRows: acts.map((a, idx) => [
        idx + 1,
        a.title,
        VILLAGE_ACTIVITY_CATEGORY_LABELS[a.category],
        a.fundingSource,
        a.budgetIdr,
        a.realizedIdr,
        a.budgetIdr > 0 ? Math.round((a.realizedIdr / a.budgetIdr) * 100) : 0,
        a.beneficiaryUmkmCount,
        a.beneficiaryCitizensCount,
        a.status.toUpperCase(),
        a.dateLabel,
        a.picName,
      ]),
    };
  }

  // =========================================================================
  // 8. BUSINESS PROPOSAL — Proposal Penawaran & Simulasi RAB Program Desa
  // =========================================================================
  const pkgSpec = VILLAGE_PACKAGES[businessCalc?.input.packageId ?? village.packageId];
  const docCode = `PROP-DESA/${village.villageCode}/${new Date().getFullYear()}`;
  const title = `PROPOSAL PENAWARAN & SIMULASI RAB PROGRAM DESA DIGITAL (${pkgSpec.name.toUpperCase()})`;
  const subtitle = `Naskah Penawaran Resmi ${publisherProfile.companyName} · Skema Pendanaan ${businessCalc?.input.fundingSource ?? "APBDes / Dana Desa"}`;

  const villagesCount = businessCalc?.input.villageCount ?? 1;
  const umkmPerVillage = businessCalc?.input.umkmPerVillage ?? village.maxUmkmQuota;
  const setupFee = businessCalc?.input.setupFeePerVillageIdr ?? village.setupFeeIdr;
  const annualFee = businessCalc?.input.annualFeePerVillageIdr ?? village.annualFeeIdr;
  const totalUmkmCovered = businessCalc?.totalUmkmCovered ?? umkmPerVillage;
  const effCostPerUmkm = businessCalc?.effectiveCostPerUmkmPerMonthIdr ?? Math.round(annualFee / (umkmPerVillage * 12));
  const y1Total = businessCalc?.year1TotalContractRevenueIdr ?? setupFee + annualFee;
  const y2Rec = businessCalc?.year2AnnualRecurringIdr ?? annualFee;
  const bumdesShare = businessCalc?.bumdesPadesRevShareAnnualIdr ?? 0;
  const roiMult = businessCalc?.villageEconomicRoiMultiple ?? 12.5;

  const rabRows: Array<[string, string, string, number]> = [
    [
      "Implementasi Awal, Setup Kop Desa, Sensus Baseline & Pelatihan Perangkat/Kader Desa (One-Time)",
      `${villagesCount} Desa`,
      fmtRp(setupFee),
      setupFee * villagesCount,
    ],
    [
      `Langganan Platform WACRM Desa Digital + Portal Command Center Kades + M11/M12 (${umkmPerVillage} UMKM/Desa)`,
      `${villagesCount} Desa × 12 Bln`,
      fmtRp(annualFee),
      annualFee * villagesCount,
    ],
  ];

  const body = `
    <div class="kop-desa">
      <div class="kop-emblem" style="border-color:#0f172a;background:#0f172a;color:#34d399;">WACRM<br/>DESA</div>
      <div class="kop-center">
        <div class="kop-line3" style="color:#0f172a;">${esc(publisherProfile.companyName.toUpperCase())}</div>
        <div class="kop-line2" style="font-size:11px;color:#047857;">Program Ekosistem UMKM &amp; Radar Ekonomi Desa Real-Time (M11/M12)</div>
        <div class="kop-addr">${esc(publisherProfile.address)} · Telp: ${esc(publisherProfile.phone)} · Email: ${esc(publisherProfile.email)}</div>
      </div>
      <div class="kop-badge">
        <div>NO. PROPOSAL</div>
        <strong>${esc(docCode)}</strong>
      </div>
    </div>
    <div class="kop-rule"></div>
    <div class="doc-banner">
      <h1>${esc(title)}</h1>
      <p>${esc(subtitle)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Cakupan Program</div>
        <div class="kpi-val">${villagesCount} Desa · ${totalUmkmCovered.toLocaleString("id-ID")} UMKM</div>
        <div class="kpi-sub">Paket: ${esc(pkgSpec.name)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Biaya Efektif / UMKM / Bln</div>
        <div class="kpi-val">${fmtRp(effCostPerUmkm)}</div>
        <div class="kpi-sub">Jauh lebih hemat dari SaaS satuan</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total RAB Tahun Ke-1</div>
        <div class="kpi-val">${fmtRp(y1Total)}</div>
        <div class="kpi-sub">Perpanjangan Th-2+: ${fmtRp(y2Rec)}/thn</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Estimasi Dampak ROI Desa</div>
        <div class="kpi-val">${roiMult}x Lipat</div>
        <div class="kpi-sub">Est. Bagi Hasil PADes/BUMDes: ${fmtRp(bumdesShare)}/thn</div>
      </div>
    </div>

    <h2>I. Nomenklatur Pos Anggaran yang Direkomendasikan (${esc(businessCalc?.input.fundingSource ?? "APBDes / Dana Desa")})</h2>
    <div class="callout">
      <strong>Nomenklatur Kegiatan RKPDes / APBDes / Proposal CSR:</strong><br/>
      <em>"${esc(pkgSpec.apbdesNomenclature)}"</em>
    </div>

    <h2>II. Rincian Anggaran Biaya (RAB) Program Desa Digital</h2>
    <table>
      <thead>
        <tr>
          <th class="ctr" style="width:28px;">No</th>
          <th>Komponen Program &amp; Ruang Lingkup</th>
          <th class="ctr">Volume</th>
          <th class="num">Tarif Satuan</th>
          <th class="num">Jumlah (IDR)</th>
        </tr>
      </thead>
      <tbody>
        ${rabRows
          .map(
            ([desc, vol, unit, total], idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td>${esc(desc)}</td>
            <td class="ctr">${esc(vol)}</td>
            <td class="num">${esc(unit)}</td>
            <td class="num"><strong>${fmtRp(total)}</strong></td>
          </tr>`,
          )
          .join("")}
        <tr>
          <td colspan="4" class="num"><strong>TOTAL INVESTASI PROGRAM TAHUN KE-1</strong></td>
          <td class="num"><strong>${fmtRp(y1Total)}</strong></td>
        </tr>
        <tr>
          <td colspan="4" class="num"><strong>BIAYA LANGGANAN &amp; PEMELIHARAAN TAHUN KE-2 DST (PER TAHUN)</strong></td>
          <td class="num"><strong>${fmtRp(y2Rec)}</strong></td>
        </tr>
      </tbody>
    </table>

    <h2>III. Ruang Lingkup Fitur &amp; Manfaat Utama bagi Pemerintah Desa</h2>
    <ul style="margin:6px 0 12px;padding-left:18px;">
      ${pkgSpec.includedHighlights.map((h) => `<li style="margin-bottom:4px;">${esc(h)}</li>`).join("")}
      <li><strong>Skema Bagi Hasil BUMDes / PADes (${businessCalc?.input.bumdesRevSharePct ?? village.bumdesRevSharePct}%):</strong> Setiap UMKM desa yang berkembang pesat dan memilih upgrade mandiri ke paket komersial (dengan diskon khusus desa 20%) menghasilkan komisi berkelanjutan bagi ${esc(village.bumdesName)}.</li>
    </ul>

    <div class="sig-grid">
      <div class="sig-box">
        <div class="sig-place">Diajukan Oleh Penyedia Teknologi,</div>
        <div class="sig-role">${esc(publisherProfile.companyName)}</div>
        <div class="sig-space"></div>
        <div class="sig-name">Manajemen Program Desa Digital</div>
      </div>
      <div class="sig-box">
        <div class="sig-place">Menyetujui / Pihak Pemerintah Desa,</div>
        <div class="sig-role">Kepala ${esc(village.villageName)} / ${esc(village.bumdesName)}</div>
        <div class="sig-space"></div>
        <div class="sig-name">${esc(village.kepalaDesaName)}</div>
      </div>
    </div>
    <div class="footer-note">
      <span>Dokumen Kontekstual Menu: Proposal Penawaran &amp; Simulasi RAB Program Desa Digital</span>
      <span>${esc(docCode)} · ${esc(publisherProfile.website)}</span>
    </div>
  `;

  return {
    scope: "business_proposal",
    documentCode: docCode,
    documentTitle: title,
    subtitle,
    filenameSlug: `proposal-rab-program-desa-${village.villageCode.toLowerCase()}-${dateStamp}`,
    html: wrapA4PrintShell(title, body),
    csvHeaders: ["Komponen RAB", "Volume", "Tarif Satuan", "Total (IDR)"],
    csvRows: [
      ...rabRows,
      ["TOTAL TAHUN KE-1", `${villagesCount} Desa`, "-", y1Total],
      ["LANGGANAN PERPANJANGAN TAHUN KE-2+", `${villagesCount} Desa/Thn`, "-", y2Rec],
      ["BIAYA EFEKTIF PER UMKM PER BULAN", `${totalUmkmCovered} UMKM`, "-", effCostPerUmkm],
      ["ESTIMASI BAGI HASIL PADES / BUMDES PER TAHUN", `${businessCalc?.input.bumdesRevSharePct ?? village.bumdesRevSharePct}%`, "-", bumdesShare],
    ],
  };
}

export function buildContextualVillageCsv(doc: ContextualVillagePrintDocument): string {
  const lines = [
    doc.csvHeaders.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(","),
    ...doc.csvRows.map((row) =>
      row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","),
    ),
  ];
  return `\uFEFF${lines.join("\n")}`;
}

export function buildContextualVillageExcelHtml(doc: ContextualVillagePrintDocument): string {
  return `<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" lang="id">
<head><meta charset="utf-8" /><title>${esc(doc.documentTitle)}</title></head>
<body>
  <h3>${esc(doc.documentTitle)}</h3>
  <p>${esc(doc.subtitle)} · Nomor: ${esc(doc.documentCode)}</p>
  <table border="1" cellspacing="0" cellpadding="4">
    <thead>
      <tr style="background:#0f172a;color:#ffffff;font-weight:bold;">
        ${doc.csvHeaders.map((h) => `<th>${esc(h)}</th>`).join("")}
      </tr>
    </thead>
    <tbody>
      ${doc.csvRows
        .map(
          (row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`,
        )
        .join("")}
    </tbody>
  </table>
</body>
</html>`;
}

export function openContextualVillagePrintWindow(doc: ContextualVillagePrintDocument): boolean {
  if (typeof window === "undefined") return false;
  const win = window.open("", "_blank", "width=980,height=780");
  if (!win) return false;
  win.document.open();
  win.document.write(doc.html);
  win.document.close();
  return true;
}

/**
 * 1-Click Official Village Economic Letter #1:
 * SURAT KETERANGAN USAHA (SKU) RESMI BERBASIS DATA TRANSAKSI RIIL UMKM DESA
 */
export function buildOfficialSkuLetterDoc(
  analytics: VillageComputedAnalytics,
  producer: VillageProducerRecord,
): ContextualVillagePrintDocument {
  const { village } = analytics;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const docCode = `470/${village.villageCode}/SKU/${dateStamp.replace(/-/g, "")}`;
  const title = `SURAT KETERANGAN USAHA (SKU) — ${producer.businessName.toUpperCase()}`;
  const subtitle = `Penerbitan Resmi Pemerintah ${village.villageName} Berbasis Verifikasi Sistem Ekonomi Desa`;
  const totalWorkers = producer.permanentWorkers + producer.seasonalWorkers;

  const body = `
    ${buildOfficialKopDesaHtml(analytics, docCode, `Surat Keterangan Usaha (SKU) atas nama ${producer.ownerName} — ${producer.businessName}`, "-")}
    <div style="text-align:center;margin:14px 0 12px;">
      <div style="font-size:15px;font-weight:900;text-decoration:underline;letter-spacing:0.6px;color:#0f172a;">SURAT KETERANGAN USAHA (SKU)</div>
      <div style="font-size:11px;font-weight:700;color:#475569;margin-top:2px;">Nomor: ${esc(docCode)}</div>
    </div>
    <p style="text-align:justify;">
      Yang bertanda tangan di bawah ini Kepala <strong>${esc(village.villageName)}</strong>, ${esc(village.kecamatan)}, ${esc(village.kabupaten)}, ${esc(village.provinsi)}, menerangkan dengan sesungguhnya bahwa pelaku usaha berikut tercatat aktif dan berdomisili di wilayah ${esc(village.villageName)}:
    </p>
    <table>
      <tbody>
        <tr><td style="width:210px;"><strong>Nama Pemilik / Penanggung Jawab</strong></td><td><strong>${esc(producer.ownerName)}</strong></td></tr>
        <tr><td><strong>Nama Usaha / UMKM</strong></td><td><strong>${esc(producer.businessName)}</strong></td></tr>
        <tr><td><strong>Alamat Lokasi Usaha</strong></td><td>${esc(producer.dusun)}, ${esc(village.villageName)}, ${esc(village.kecamatan)}, ${esc(village.kabupaten)}</td></tr>
        <tr><td><strong>Nomor Telepon / WhatsApp</strong></td><td>${esc(producer.phone)}</td></tr>
        <tr><td><strong>Sektor &amp; Jenis Produk Utama</strong></td><td>${esc(VILLAGE_SECTOR_LABELS[producer.sector])} — ${esc(producer.mainProduct)}</td></tr>
        <tr><td><strong>Status Keaktifan Usaha (Terpantau)</strong></td><td><span class="pill pill-ok">${esc(VILLAGE_ACTIVITY_LABELS[producer.activityStatus])}</span> (${producer.monthlyOrders} transaksi/bulan terverifikasi WACRM Desa)</td></tr>
        <tr><td><strong>Penyerapan Tenaga Kerja Warga</strong></td><td>${totalWorkers} orang (${producer.permanentWorkers} pekerja tetap, ${producer.seasonalWorkers} harian/musiman)</td></tr>
        <tr><td><strong>Kelengkapan Legalitas Saat Ini</strong></td><td>NIB: ${producer.hasNib ? "Sudah Terdaftar" : "Dalam Proses"} · PIRT: ${producer.hasPirt ? "Ada" : "Belum"} · Halal: ${producer.hasHalal ? "Ada" : "Belum"} · QRIS: ${producer.hasQris ? "Aktif" : "Belum"}</td></tr>
      </tbody>
    </table>
    <p style="text-align:justify;">
      Demikian Surat Keterangan Usaha (SKU) ini dibuat dengan sebenarnya berdasarkan pendataan Sistem Informasi Ekonomi ${esc(village.villageName)} untuk dapat dipergunakan sebagaimana mestinya (pengurusan NIB OSS, Sertifikasi Halal/PIRT, pembukaan QRIS, pengajuan KUR Perbankan, maupun kemitraan pemasaran).
    </p>
    ${buildOfficialSignatureBlock(
      analytics,
      `Sekretaris ${village.villageName}`,
      village.sekdesName,
      `Kepala ${village.villageName}`,
      village.kepalaDesaName,
    )}
    <div class="footer-note">
      <span>Layanan Surat Ekonomi Desa: Surat Keterangan Usaha (SKU)</span>
      <span>${esc(docCode)} · Terverifikasi Command Center ${esc(village.villageName)}</span>
    </div>
  `;

  return {
    scope: "producers",
    documentCode: docCode,
    documentTitle: title,
    subtitle,
    filenameSlug: `sku-${producer.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${dateStamp}`,
    html: wrapA4PrintShell(title, body),
    csvHeaders: ["Nomor SKU", "Pemilik", "Nama Usaha", "Dusun", "Produk Utama", "Status", "Tenaga Kerja"],
    csvRows: [
      [docCode, producer.ownerName, producer.businessName, producer.dusun, producer.mainProduct, VILLAGE_ACTIVITY_LABELS[producer.activityStatus], totalWorkers],
    ],
  };
}

/**
 * 1-Click Official Village Economic Letter #2:
 * SURAT REKOMENDASI KREDIT USAHA RAKYAT (KUR) / PERMODALAN PERBANKAN BERBASIS OMZET RIIL
 */
export function buildOfficialKurLetterDoc(
  analytics: VillageComputedAnalytics,
  producer: VillageProducerRecord,
): ContextualVillagePrintDocument {
  const { village } = analytics;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const docCode = `580/${village.villageCode}/REK-KUR/${dateStamp.replace(/-/g, "")}`;
  const title = `SURAT REKOMENDASI KUR & PERMODALAN — ${producer.businessName.toUpperCase()}`;
  const subtitle = `Rekomendasi Resmi Pemerintah ${village.villageName} & ${village.bumdesName} Berbasis Riwayat Omzet Terverifikasi`;
  const totalWorkers = producer.permanentWorkers + producer.seasonalWorkers;
  const estimatedRecommendedPlafond = Math.max(
    10_000_000,
    Math.min(100_000_000, Math.round((producer.monthlyGmvIdr * 3) / 5_000_000) * 5_000_000),
  );

  const body = `
    ${buildOfficialKopDesaHtml(analytics, docCode, `Rekomendasi Fasilitasi Kredit Usaha Rakyat (KUR) / Permodalan UMKM bagi ${producer.businessName}`, "1 Lembar Profil Transaksi Terverifikasi")}
    <div style="text-align:center;margin:14px 0 12px;">
      <div style="font-size:14.5px;font-weight:900;text-decoration:underline;letter-spacing:0.5px;color:#0f172a;">SURAT REKOMENDASI KREDIT USAHA RAKYAT (KUR) / PERMODALAN UMKM</div>
      <div style="font-size:11px;font-weight:700;color:#475569;margin-top:2px;">Nomor: ${esc(docCode)}</div>
    </div>
    <p style="text-align:justify;">
      Kepada Yth. Pimpinan Bank Penyalur KUR (BRI / Bank Jatim / Bank Mandiri / BNI / BPD) / Lembaga Permodalan Mitra di Tempat.<br/>
      Berdasarkan pemantauan transaksi riil dan aktivitas usaha pada Sistem Command Center Ekonomi <strong>${esc(village.villageName)}</strong>, kami merekomendasikan pelaku UMKM binaan desa berikut untuk memperoleh fasilitasi pembiayaan modal kerja / investasi alat produksi:
    </p>
    <table>
      <tbody>
        <tr><td style="width:220px;"><strong>Nama Usaha &amp; Pemilik</strong></td><td><strong>${esc(producer.businessName)}</strong> (Pemilik: ${esc(producer.ownerName)})</td></tr>
        <tr><td><strong>Lokasi Dusun &amp; Kontak</strong></td><td>${esc(producer.dusun)}, ${esc(village.villageName)} · WA: ${esc(producer.phone)}</td></tr>
        <tr><td><strong>Bidang &amp; Produk Unggulan</strong></td><td>${esc(VILLAGE_SECTOR_LABELS[producer.sector])} — ${esc(producer.mainProduct)}</td></tr>
        <tr><td><strong>Omzet Bulanan Terverifikasi Sistem</strong></td><td><strong>${fmtRp(producer.monthlyGmvIdr)} / bulan</strong> (Est. ${fmtRp(producer.monthlyGmvIdr * 12)} / tahun)</td></tr>
        <tr><td><strong>Volume Transaksi &amp; Inklusi QRIS</strong></td><td>${producer.monthlyOrders} transaksi/bulan · Pangsa QRIS: ${producer.qrisSharePct}% · Pembeli Luar Desa: ${producer.outsideVillageSalesPct}%</td></tr>
        <tr><td><strong>Dampak Serapan Tenaga Kerja Desa</strong></td><td>${totalWorkers} warga (${producer.permanentWorkers} tetap, ${producer.seasonalWorkers} musiman · Payroll ${fmtRp(producer.monthlyPayrollIdr)}/bln)</td></tr>
        <tr><td><strong>Indikasi Plafon Layak (3× Omzet Bln)</strong></td><td><strong>${fmtRp(estimatedRecommendedPlafond)}</strong> (tetap mengikuti analisis kredit pihak perbankan)</td></tr>
      </tbody>
    </table>
    <div class="callout">
      <strong>Catatan Pendampingan ${esc(village.bumdesName)}:</strong>
      Pelaku usaha tersebut merupakan mitra binaan aktif ${esc(village.villageName)} dengan pencatatan digital rutin pada platform WACRM Desa. ${esc(village.bumdesName)} siap mendampingi agregasi pemasaran produk untuk menjaga kelancaran arus kas pembayaran angsuran.
    </div>
    ${buildOfficialSignatureBlock(
      analytics,
      `Direktur ${village.bumdesName}`,
      village.bumdesDirectorName,
      `Kepala ${village.villageName}`,
      village.kepalaDesaName,
    )}
    <div class="footer-note">
      <span>Layanan Surat Ekonomi Desa: Rekomendasi KUR Berbasis Omzet Terverifikasi</span>
      <span>${esc(docCode)} · ${esc(village.villageName)}</span>
    </div>
  `;

  return {
    scope: "prospects",
    documentCode: docCode,
    documentTitle: title,
    subtitle,
    filenameSlug: `rekomendasi-kur-${producer.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${dateStamp}`,
    html: wrapA4PrintShell(title, body),
    csvHeaders: ["Nomor Surat", "Nama Usaha", "Pemilik", "Dusun", "Omzet Bulanan", "Order/Bln", "Indikasi Plafon KUR"],
    csvRows: [
      [docCode, producer.businessName, producer.ownerName, producer.dusun, producer.monthlyGmvIdr, producer.monthlyOrders, estimatedRecommendedPlafond],
    ],
  };
}

/**
 * Deterministic visual QR-style SVG badge + printable A4 Village Showcase Poster
 * pointing citizens & tourists to `/desa/katalog?kode=...`.
 */
function buildSimpleQrSvg(seedText: string): string {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects: string[] = [];
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let dark = false;
      if (isFinder(r, c)) {
        const lr = r < 7 ? r : r - (size - 7);
        const lc = c < 7 ? c : c - (size - 7);
        dark =
          lr === 0 ||
          lr === 6 ||
          lc === 0 ||
          lc === 6 ||
          (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
      } else {
        const bit = Math.abs(Math.imul(hash ^ (r * 31 + c * 17), 2654435761)) % 7;
        dark = bit < 3;
      }
      if (dark) {
        rects.push(`<rect x="${c * 8 + 8}" y="${r * 8 + 8}" width="8" height="8" fill="#0f172a" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 184 184" width="164" height="164" style="background:#fff;border:2px solid #0f172a;border-radius:12px;">${rects.join("")}</svg>`;
}

export function buildVillageCatalogPosterDoc(
  analytics: VillageComputedAnalytics,
  catalogUrl: string,
): ContextualVillagePrintDocument {
  const { village, commodities } = analytics;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeLogo = sanitizeVillageLogoUrl(village.logoDataUrl);
  const title = `POSTER KATALOG PRODUK UNGGULAN ${village.villageName.toUpperCase()}`;
  const subtitle = "Poster Promosi Siap Cetak A4 untuk Balai Desa, Pasar Desa, Pos Wisata & Pameran Pemda";

  const top5Html = commodities
    .slice(0, 5)
    .map(
      (c, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;border:1px solid #cbd5e1;border-radius:10px;padding:10px 14px;background:#f8fafc;">
        <div>
          <div style="font-size:12px;font-weight:800;color:#0f172a;">#${i + 1} ${esc(c.commodityName)}</div>
          <div style="font-size:10px;color:#475569;">${esc(VILLAGE_SECTOR_LABELS[c.sector])} · ${c.activeProducersCount} Produsen Aktif Desa</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12px;font-weight:900;color:#047857;">Mulai ${fmtRp(c.avgPriceIdr)}</div>
          <div style="font-size:9.5px;color:#64748b;">per ${esc(c.unitLabel)}</div>
        </div>
      </div>`,
    )
    .join("");

  const body = `
    <div style="border:3px solid #065f46;border-radius:18px;padding:22px;background:linear-gradient(180deg,#ecfdf5 0%,#ffffff 35%);">
      <div style="text-align:center;">
        ${
          safeLogo
            ? `<img src="${safeLogo}" alt="Logo ${esc(village.villageName)}" style="width:74px;height:74px;object-fit:contain;margin:0 auto 8px;display:block;" />`
            : `<div style="width:68px;height:68px;border-radius:16px;background:#065f46;color:#fff;font-weight:900;font-size:12px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:8px;">DESA<br/>DIGITAL</div>`
        }
        <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;color:#047857;">BELANJA LANGSUNG DARI PRODUSEN &amp; UMKM WARGA</div>
        <h1 style="margin:4px 0 2px;font-size:24px;font-weight:900;color:#064e3b;">KATALOG PRODUK UNGGULAN ${esc(village.villageName.toUpperCase())}</h1>
        <div style="font-size:12px;font-weight:700;color:#334155;">${esc(village.kecamatan)}, ${esc(village.kabupaten)} · Dikelola bersama ${esc(village.bumdesName)}</div>
      </div>

      <div style="display:grid;grid-template-columns:190px 1fr;gap:18px;align-items:center;margin:20px 0;background:#ffffff;border:2px solid #059669;border-radius:14px;padding:16px;">
        <div style="text-align:center;">
          ${buildSimpleQrSvg(catalogUrl)}
          <div style="font-size:9.5px;font-weight:800;color:#065f46;margin-top:6px;">PINDAI / BUKA KATALOG ONLINE</div>
        </div>
        <div>
          <div style="font-size:14px;font-weight:900;color:#0f172a;">Pesan Langsung Produk Asli ${esc(village.villageName)} via WhatsApp!</div>
          <p style="font-size:11px;color:#475569;margin:6px 0 10px;">
            Dukung ekonomi lokal warga desa. Tersedia pembayaran tunai maupun <strong>QRIS</strong>, siap pengiriman lokal maupun luar kota melalui agregasi <strong>${esc(village.bumdesName)}</strong>.
          </p>
          <div style="background:#f1f5f9;border-radius:8px;padding:8px 10px;font-family:monospace;font-size:10.5px;font-weight:700;color:#0f172a;word-break:break-all;">
            ${esc(catalogUrl)}
          </div>
          <div style="margin-top:8px;font-size:11px;font-weight:700;color:#047857;">
            Hotline Balai Desa / BUMDes: ${esc(village.phone)} · Kode Desa: ${esc(village.villageCode)}
          </div>
        </div>
      </div>

      <div style="font-size:12px;font-weight:900;color:#064e3b;margin-bottom:8px;">5 KOMODITAS PRIMADONA ${esc(village.villageName.toUpperCase())}:</div>
      <div style="display:grid;gap:8px;">${top5Html}</div>

      <div style="margin-top:16px;text-align:center;font-size:10px;color:#64748b;">
        Pemerintah ${esc(village.villageName)} · ${esc(village.balaiDesaAddress)} · Didukung Sistem WACRM Desa Digital
      </div>
    </div>
  `;

  return {
    scope: "commodities",
    documentCode: `POSTER-${village.villageCode}`,
    documentTitle: title,
    subtitle,
    filenameSlug: `poster-qr-katalog-${village.villageCode.toLowerCase()}-${dateStamp}`,
    html: wrapA4PrintShell(title, body),
    csvHeaders: ["Komoditas", "Harga Rata-Rata", "URL Katalog Desa"],
    csvRows: commodities.slice(0, 5).map((c) => [c.commodityName, c.avgPriceIdr, catalogUrl]),
  };
}
