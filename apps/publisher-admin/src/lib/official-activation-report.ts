import type { AccountingBlueprintConfig, TenantIndustryProvisionRecord } from "./industry-templates";
import { getParentGroupByModelId, getSubSectorByCode } from "./industry-subsectors";

export interface OfficialReportOptions {
  publisherName?: string;
  publisherSubtitle?: string;
  publisherContact?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateId(iso?: string): string {
  try {
    const d = iso ? new Date(iso) : new Date();
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(d);
  } catch {
    return iso || new Date().toISOString();
  }
}

export function editionDisplayLabel(editionId: string): string {
  if (editionId === "sovereign") return "Sovereign Corporate (FULL Unlimited)";
  if (editionId === "enterprise") return "Enterprise AI (12 Sektor)";
  if (editionId === "pro") return "Growth Pro (1 Sektor Aktif)";
  return "Starter UMKM";
}

export function computeOfficialVerificationCode(record: TenantIndustryProvisionRecord): string {
  const payload = [
    record.id,
    record.tenantId,
    record.templateCode,
    record.subSectorCode ?? "",
    record.editionId,
    record.licenseKey ?? "",
    String(record.blueprintVersion ?? 1),
  ].join("|");
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `VRF-${h1.toString(16).toUpperCase().padStart(8, "0")}-${h2.toString(16).toUpperCase().padStart(8, "0")}`;
}

export function getOfficialReportDocumentNumber(record: TenantIndustryProvisionRecord): string {
  if (record.reportDocumentNumber && record.reportDocumentNumber.trim()) {
    return record.reportDocumentNumber.trim();
  }
  const ym = (record.provisionedAt || new Date().toISOString()).slice(0, 7).replace("-", "");
  const code = (record.subSectorCode || record.templateCode || "IND")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 8)
    .toUpperCase();
  const tail = record.id.replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase() || "0001";
  return `BA-WACRM-${ym}-${code}-${tail}`;
}

export function buildOfficialWhatsAppSummaryText(record: TenantIndustryProvisionRecord): string {
  const docNo = getOfficialReportDocumentNumber(record);
  const seal = computeOfficialVerificationCode(record);
  const parent = getParentGroupByModelId(record.modelId);
  const sub = getSubSectorByCode(record.subSectorCode);
  const ver = record.blueprintVersion ?? record.systemBlueprint?.blueprintVersion ?? 1;

  const lines = [
    `*BERITA ACARA & LAPORAN RESMI AKTIVASI SISTEM WACRM*`,
    `No. Dokumen: *${docNo}*`,
    `Kode Verifikasi: \`${seal}\``,
    ``,
    `*Identitas Klien & Lisensi*`,
    `• Perusahaan/Usaha: ${record.companyName}`,
    `• Email PIC: ${record.tenantEmail}`,
    `• Paket Aktif: *${editionDisplayLabel(record.editionId)}*`,
    `• Status Pembayaran: *LUNAS / TERVERIFIKASI* (${record.paymentRef || "VERIFIED"})`,
    record.licenseKey ? `• Kode Lisensi: \`${record.licenseKey}\`` : null,
    ``,
    `*Konfigurasi Bidang Usaha Aktif (v${ver})*`,
    `• Kelompok Sektor: ${parent.groupLabel}`,
    sub
      ? `• Jenis Usaha Spesifik: *[${sub.code}] ${sub.name}*`
      : `• Template Aktif: *[${record.templateCode}] ${record.templateName}*`,
    `• Piranti Aktif: ${record.includedTools.length} modul · Kategori Master: ${record.customCategories.length} · Dokumen: ${record.documentTemplates.length}`,
    ``,
    `Sistem WACRM pada *Android & Desktop Web* Anda kini otomatis menyesuaikan Menu, Master Data, Akuntansi PSAK & Asisten AI secara seragam tanpa kehilangan data.`,
    `Silakan buka menu *Edisi & Lisensi* di WACRM untuk mengunduh/mencetak Berita Acara Resmi (PDF) kapan saja.`,
  ].filter((x): x is string => x !== null);

  return lines.join("\n");
}

function getFallbackAccounting(record: TenantIndustryProvisionRecord): AccountingBlueprintConfig {
  const sub = getSubSectorByCode(record.subSectorCode);
  return (
    record.systemBlueprint?.accounting ?? {
      incomeCategories: sub?.specificIncomeCategories ?? ["Pendapatan Operasional Utama", "Pendapatan Layanan Tambahan"],
      expenseCategories: sub?.specificExpenseCategories ?? ["Beban Pokok / Material", "Beban Gaji & Operasional"],
      capitalCategories: ["Setoran Modal Pemilik", "Laba Ditahan"],
      coaAccounts: [
        { code: "1101", name: "Kas & Bank Operasional", type: "asset" },
        { code: "1102", name: "Piutang Pelanggan", type: "asset" },
        { code: "2101", name: "Utang Usaha / DP Pelanggan", type: "liability" },
        { code: "3101", name: "Modal Usaha", type: "equity" },
        { code: "4101", name: "Pendapatan Utama Usaha", type: "revenue" },
        { code: "5101", name: "Harga Pokok / Biaya Langsung", type: "cogs" },
        { code: "6101", name: "Beban Operasional & Umum", type: "expense" },
      ],
      taxProfile: {
        defaultPpnRate: 0.11,
        defaultPphLabel: "PPh Final UMKM 0,5% / PPh 23 2%",
        defaultPphRate: 0.005,
        notes: sub?.specificTaxNote ?? "Konfigurasi pajak default sesuai sektor usaha.",
      },
    }
  );
}

export function buildOfficialActivationReportHtml(
  record: TenantIndustryProvisionRecord,
  options: OfficialReportOptions = {},
): string {
  const publisherName = options.publisherName || "WACRM COMMERCIAL OS — PUBLISHER HQ";
  const publisherSubtitle =
    options.publisherSubtitle ||
    "Pusat Manajemen Lisensi, Provisioning Bidang Usaha & Kepatuhan Sistem SaaS Indonesia";
  const publisherContact =
    options.publisherContact || "Portal Resmi: wacrm-publisher-hq.vercel.app · Support: support@wacrm.id";

  const docNo = getOfficialReportDocumentNumber(record);
  const seal = computeOfficialVerificationCode(record);
  const parent = getParentGroupByModelId(record.modelId);
  const sub = getSubSectorByCode(record.subSectorCode);
  const ver = record.blueprintVersion ?? record.systemBlueprint?.blueprintVersion ?? 1;
  const bp = record.systemBlueprint;
  const accounting = getFallbackAccounting(record);
  const workflowStages = bp?.operations?.workflowStages ?? sub?.specificWorkflowStages ?? [];
  const voicePrompts = bp?.voiceQuickPrompts ?? sub?.specificVoicePrompts ?? [];
  const navOverrides = Object.entries(bp?.nav?.labelOverrides ?? {});

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Laporan Resmi Aktivasi WACRM - ${escapeHtml(docNo)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      font-size: 12px;
      line-height: 1.5;
    }
    .toolbar {
      position: sticky; top: 0; z-index: 10;
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
      background: #0f172a; color: #fff; padding: 10px 18px;
      border-bottom: 2px solid #10b981;
    }
    .toolbar button {
      border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-size: 12px;
    }
    .btn-print { background: #10b981; color: #052e16; }
    .btn-close { background: #334155; color: #f8fafc; }
    .sheet {
      max-width: 820px; margin: 18px auto; background: #fff; padding: 28px 32px;
      border-radius: 12px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
    }
    .header {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
      border-bottom: 3px double #0f172a; padding-bottom: 14px; margin-bottom: 18px;
    }
    .brand-title { font-size: 17px; font-weight: 800; letter-spacing: 0.4px; color: #064e3b; }
    .brand-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .doc-badge {
      text-align: right; background: #ecfdf5; border: 1px solid #6ee7b7;
      border-radius: 8px; padding: 8px 12px;
    }
    .doc-badge .status { font-size: 10px; font-weight: 800; color: #047857; letter-spacing: 0.6px; }
    .doc-badge .no { font-family: monospace; font-size: 12px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .doc-badge .seal { font-family: monospace; font-size: 10px; color: #475569; margin-top: 2px; }
    .title-block { text-align: center; margin-bottom: 18px; }
    .title-block h1 { margin: 0; font-size: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
    .title-block p { margin: 4px 0 0; font-size: 11px; color: #475569; }
    h2 {
      font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;
      color: #065f46; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 18px 0 10px;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .pill-wrap { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .pill { display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 10.5px; background: #e2e8f0; color: #0f172a; font-weight: 600; }
    .pill-green { background: #d1fae5; color: #065f46; }
    .pill-indigo { background: #e0e7ff; color: #3730a3; }
    .workflow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
    .step { background: #ecfdf5; border: 1px solid #6ee7b7; color: #065f46; padding: 4px 9px; border-radius: 6px; font-weight: 700; font-size: 11px; }
    .arrow { color: #64748b; font-weight: 700; }
    .notice { background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 10px 12px; font-size: 11px; color: #78350f; margin-top: 14px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 22px; }
    .sign-box { border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px; text-align: center; }
    .stamp { display: inline-block; margin: 10px 0 8px; padding: 5px 12px; border: 2px solid #059669; color: #059669; border-radius: 6px; font-weight: 800; font-size: 10px; letter-spacing: 0.7px; }
    .footer-meta { margin-top: 18px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; margin: 0; padding: 0; max-width: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>Laporan Resmi Aktivasi WACRM</strong> · ${escapeHtml(docNo)}</div>
    <div style="display:flex;gap:8px;">
      <button class="btn-print" onclick="window.print()">Cetak / Simpan PDF (A4)</button>
      <button class="btn-close" onclick="window.close()">Tutup</button>
    </div>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand-title">${escapeHtml(publisherName)}</div>
        <div class="brand-sub">${escapeHtml(publisherSubtitle)}</div>
        <div class="brand-sub">${escapeHtml(publisherContact)}</div>
      </div>
      <div class="doc-badge">
        <div class="status">TERVERIFIKASI &amp; AKTIF</div>
        <div class="no">${escapeHtml(docNo)}</div>
        <div class="seal">${escapeHtml(seal)}</div>
      </div>
    </div>

    <div class="title-block">
      <h1>Berita Acara &amp; Laporan Resmi Aktivasi Sistem Bidang Usaha</h1>
      <p>Diterbitkan oleh WACRM Publisher HQ pada ${escapeHtml(formatDateId(record.provisionedAt))} · Sinkronisasi Cloud Android &amp; Desktop</p>
    </div>

    <h2>1. Identitas Klien, Verifikasi Pembayaran &amp; Lisensi</h2>
    <table>
      <tbody>
        <tr>
          <th style="width:26%;">Nama Perusahaan / Usaha</th>
          <td style="width:24%;"><strong>${escapeHtml(record.companyName)}</strong></td>
          <th style="width:24%;">Edisi / Paket Aktif</th>
          <td style="width:26%;"><strong>${escapeHtml(editionDisplayLabel(record.editionId))}</strong></td>
        </tr>
        <tr>
          <th>Email PIC / Akun Utama</th>
          <td>${escapeHtml(record.tenantEmail)}</td>
          <th>Status Pembayaran</th>
          <td><strong>${record.paymentStatus === "verified_paid" ? "LUNAS / TERVERIFIKASI" : "TRIAL TEROTORISASI"}</strong></td>
        </tr>
        <tr>
          <th>Tenant ID</th>
          <td style="font-family:monospace;">${escapeHtml(record.tenantId)}</td>
          <th>Referensi Pembayaran</th>
          <td style="font-family:monospace;">${escapeHtml(record.paymentRef)}</td>
        </tr>
        <tr>
          <th>Kode Lisensi Resmi</th>
          <td style="font-family:monospace;">${escapeHtml(record.licenseKey || "Terikat Akun Cloud")}</td>
          <th>Diaktifkan Oleh</th>
          <td>${escapeHtml(record.provisionedBy)}</td>
        </tr>
      </tbody>
    </table>

    <h2>2. Konfigurasi Bidang Usaha &amp; Blueprint Sistem Aktif (v${ver})</h2>
    <table>
      <tbody>
        <tr>
          <th style="width:28%;">Kelompok Sektor Utama (12 Grup)</th>
          <td>${escapeHtml(parent.groupLabel)}</td>
        </tr>
        <tr>
          <th>Jenis Usaha Spesifik (Sub-Bidang)</th>
          <td><strong>${
            sub
              ? `[${escapeHtml(sub.code)}] ${escapeHtml(sub.name)}`
              : `[${escapeHtml(record.templateCode)}] ${escapeHtml(record.templateName)}`
          }</strong></td>
        </tr>
        <tr>
          <th>Sinkronisasi Perangkat</th>
          <td>Otomatis terapkan seragam ke <strong>WACRM Android APK &amp; Dashboard Desktop Web</strong> melalui database Cloud Neon PostgreSQL.</td>
        </tr>
      </tbody>
    </table>

    <h2>3. Piranti, Modul &amp; Penyesuaian Menu Aktif</h2>
    <div class="grid-2">
      <div class="card">
        <strong>Piranti &amp; Fitur Dibuka (${record.includedTools.length})</strong>
        <div class="pill-wrap">${record.includedTools.map((t) => `<span class="pill pill-green">${escapeHtml(t)}</span>`).join("")}</div>
      </div>
      <div class="card">
        <strong>Dokumen Operasional Resmi (${record.documentTemplates.length})</strong>
        <div class="pill-wrap">${record.documentTemplates.map((d) => `<span class="pill pill-indigo">${escapeHtml(d)}</span>`).join("")}</div>
        ${navOverrides.length > 0 ? `<div style="margin-top:8px;font-size:11px;"><strong>Penyesuaian Menu:</strong> ${navOverrides.map(([, v]) => escapeHtml(v.label)).join(" · ")}</div>` : ""}
      </div>
    </div>

    ${
      workflowStages.length > 0
        ? `<h2>4. Alur Operasional (Workflow) &amp; Asisten Suara AI</h2>
           <div class="card">
             <strong>Tahapan Alur Kerja:</strong>
             <div class="workflow">${workflowStages.map((s, idx) => `${idx > 0 ? '<span class="arrow">→</span>' : ""}<span class="step">${idx + 1}. ${escapeHtml(s)}</span>`).join("")}</div>
             ${voicePrompts.length > 0 ? `<div style="margin-top:10px;"><strong>Prompt Suara Cepat AI:</strong><div class="pill-wrap">${voicePrompts.map((vp) => `<span class="pill">"${escapeHtml(vp.label)}": ${escapeHtml(vp.prompt)}</span>`).join("")}</div></div>` : ""}
           </div>`
        : ""
    }

    <h2>5. Konfigurasi Master Data (Kategori &amp; Satuan/UoM)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:14%;">Kode Grup</th>
          <th style="width:32%;">Nama Kategori</th>
          <th style="width:40%;">Keterangan</th>
          <th style="width:14%;">Satuan</th>
        </tr>
      </thead>
      <tbody>
        ${record.customCategories
          .map(
            (c) => `<tr>
              <td style="font-family:monospace;"><strong>${escapeHtml(c.groupCode)}</strong></td>
              <td>${escapeHtml(c.name)}</td>
              <td>${escapeHtml(c.description)}</td>
              <td>${escapeHtml(c.defaultUnit || "pcs")}</td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>
    <div style="font-size:11px;margin-bottom:8px;"><strong>Satuan / UoM Aktif:</strong> ${record.customUnits.map((u) => `${escapeHtml(u.name)} (${escapeHtml(u.code)})`).join(" · ")}</div>

    <h2>6. Bagan Akun (COA PSAK) &amp; Profil Pajak Usaha</h2>
    <div class="grid-2" style="margin-bottom:8px;">
      <div class="card">
        <strong>Profil Pajak Bawaan</strong>
        <div style="margin-top:4px;">PPN Default: <strong>${Math.round(accounting.taxProfile.defaultPpnRate * 100)}%</strong></div>
        <div>PPh Acuan: <strong>${escapeHtml(accounting.taxProfile.defaultPphLabel)}</strong></div>
        <div style="margin-top:4px;font-size:10.5px;color:#475569;">${escapeHtml(accounting.taxProfile.notes)}</div>
      </div>
      <div class="card">
        <strong>Kategori Jurnal Pemasukan &amp; Pengeluaran</strong>
        <div style="margin-top:4px;font-size:11px;"><strong>Pemasukan:</strong> ${accounting.incomeCategories.map(escapeHtml).join(", ")}</div>
        <div style="margin-top:4px;font-size:11px;"><strong>Pengeluaran:</strong> ${accounting.expenseCategories.map(escapeHtml).join(", ")}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr><th style="width:18%;">Kode Akun</th><th style="width:58%;">Nama Akun (PSAK)</th><th style="width:24%;">Klasifikasi</th></tr>
      </thead>
      <tbody>
        ${accounting.coaAccounts.map((a) => `<tr><td style="font-family:monospace;"><strong>${escapeHtml(a.code)}</strong></td><td>${escapeHtml(a.name)}</td><td style="text-transform:uppercase;">${escapeHtml(a.type)}</td></tr>`).join("")}
      </tbody>
    </table>

    <div class="notice">
      <strong>Catatan Kepatuhan &amp; Jaminan Keamanan Data:</strong><br/>
      1. Konfigurasi bidang usaha ini ditetapkan resmi oleh Publisher HQ pasca-pembayaran dan berlaku seragam di Android &amp; Desktop.<br/>
      2. Pembaruan versi sistem berikutnya bersifat <em>non-destruktif</em> sehingga data bisnis milik klien tetap utuh.<br/>
      3. Perubahan jenis usaha atau penambahan divisi dapat diajukan langsung ke Publisher HQ melalui menu Pengaturan WACRM.
    </div>

    <div class="sign-grid">
      <div class="sign-box">
        <div style="font-weight:700;">Disahkan Secara Elektronik Oleh</div>
        <div class="stamp">VERIFIED · PUBLISHER HQ</div>
        <div style="font-weight:700;">${escapeHtml(record.provisionedBy)}</div>
        <div style="font-size:10.5px;color:#475569;">${escapeHtml(publisherName)}</div>
      </div>
      <div class="sign-box">
        <div style="font-weight:700;">Diterima Oleh Klien / Pemilik Akun</div>
        <div style="height:44px;"></div>
        <div style="font-weight:700;">${escapeHtml(record.companyName)}</div>
        <div style="font-size:10.5px;color:#475569;">${escapeHtml(record.tenantEmail)}</div>
      </div>
    </div>

    <div class="footer-meta">
      <span>Dokumen Resmi Elektronik — Sah Tanpa Tanda Tangan Basah</span>
      <span>No: ${escapeHtml(docNo)} · Seal: ${escapeHtml(seal)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function openOfficialActivationReportPrintWindow(
  record: TenantIndustryProvisionRecord,
  options?: OfficialReportOptions,
): boolean {
  if (typeof window === "undefined") return false;
  const html = buildOfficialActivationReportHtml(record, options);
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    return true;
  }
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${getOfficialReportDocumentNumber(record)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

export function buildWhatsAppShareUrl(record: TenantIndustryProvisionRecord, phone?: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const normalizedPhone = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const text = encodeURIComponent(buildOfficialWhatsAppSummaryText(record));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}
