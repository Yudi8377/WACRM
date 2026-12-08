import type {
  PublisherCompanyProfile,
  PublisherEmsState,
  TenantCustomerRecord,
} from "./publisher-types";
import { WACRM_APP_HOST } from "@/lib/public-urls";

export type CustomerChangeType =
  | "profile_updated"
  | "village_profile_updated"
  | "license_activated"
  | "password_reset"
  | "registration_updated"
  | "billing_identity_updated";

export type CustomerChangeSource =
  | "client_settings"
  | "client_village_census"
  | "client_license"
  | "client_auth"
  | "publisher_sync_diff";

export type CustomerChangeReviewStatus =
  | "unread"
  | "acknowledged"
  | "synced_to_crm"
  | "flagged";

export interface CustomerChangeFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface CustomerChangeLogRecord {
  id: string;
  tenantId: string;
  tenantEmail: string;
  businessName: string;
  changeType: CustomerChangeType;
  source: CustomerChangeSource;
  summary: string;
  changedFields: CustomerChangeFieldDiff[];
  reviewStatus: CustomerChangeReviewStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewerNote: string | null;
  createdAt: string;
}

export const CHANGE_TYPE_LABELS: Record<CustomerChangeType, string> = {
  profile_updated: "Perubahan Profil Usaha",
  billing_identity_updated: "Perubahan NPWP / Domain",
  village_profile_updated: "Perubahan Data Sensus Desa",
  license_activated: "Aktivasi / Perubahan Lisensi",
  password_reset: "Reset Kata Sandi (Keamanan)",
  registration_updated: "Pembaruan Identitas Akun",
};

export const CHANGE_SOURCE_LABELS: Record<CustomerChangeSource, string> = {
  client_settings: "Pengaturan App Klien",
  client_village_census: "Form Sensus UMKM Desa",
  client_license: "Aktivasi Lisensi Klien",
  client_auth: "Portal Auth / Akun Klien",
  publisher_sync_diff: "Deteksi Diff Sinkronisasi Live",
};

export const REVIEW_STATUS_LABELS: Record<CustomerChangeReviewStatus, string> = {
  unread: "Belum Ditinjau",
  acknowledged: "Sudah Dicek",
  synced_to_crm: "Diterapkan ke Master",
  flagged: "Perlu Verifikasi",
};

const CHANGES_STORAGE_KEY = "wacrm_publisher_customer_changes_v54";

export function loadLocalCustomerChanges(): CustomerChangeLogRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHANGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomerChangeLogRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomerChanges(changes: CustomerChangeLogRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHANGES_STORAGE_KEY, JSON.stringify(changes.slice(0, 300)));
  } catch {
    // ignore quota error
  }
}

export function mergeCustomerChanges(
  local: CustomerChangeLogRecord[],
  remote: CustomerChangeLogRecord[],
): CustomerChangeLogRecord[] {
  const map = new Map<string, CustomerChangeLogRecord>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    // Remote Neon state is authoritative for shared IDs
    map.set(item.id, item);
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300);
}

/** Old client versions encode an industry request in the tagline diff. */
export function getRequestedIndustryCode(change: CustomerChangeLogRecord): string | null {
  const text = change.changedFields.find((field) => field.field === "tagline" && field.after.startsWith("Pengajuan Bidang Usaha:"))?.after;
  return text?.match(/\[([^\]]+)\]/)?.[1] ?? null;
}

export interface IncomingSyncTenantSnapshot {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  city: string;
  npwp?: string;
  address?: string;
  tagline?: string;
  customDomain?: string;
}

/**
 * Compares live synced tenants from Neon against Publisher HQ's existing Master Tenant records
 * and produces diff alerts for any customer data change not yet logged.
 */
export function detectTenantSyncDiffs(
  existingTenants: TenantCustomerRecord[],
  incomingTenants: IncomingSyncTenantSnapshot[],
  existingChanges: CustomerChangeLogRecord[],
): CustomerChangeLogRecord[] {
  const byEmail = new Map(existingTenants.map((t) => [t.picEmail.toLowerCase(), t]));
  const recentKeys = new Set(
    existingChanges
      .slice(0, 80)
      .map((c) => `${c.tenantEmail.toLowerCase()}::${c.changedFields.map((f) => `${f.field}=${f.after}`).join("|")}`),
  );
  const generated: CustomerChangeLogRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const reg of incomingTenants) {
    const emailKey = reg.email.toLowerCase();
    const prev = byEmail.get(emailKey);
    if (!prev) continue;

    const diffs: CustomerChangeFieldDiff[] = [];
    const check = (field: string, label: string, oldVal: string | undefined, newVal: string | undefined) => {
      const a = (oldVal ?? "").trim();
      const b = (newVal ?? "").trim();
      if (!b || b === "-" || a === b) return;
      diffs.push({ field, label, before: a || "(kosong)", after: b });
    };

    check("businessName", "Nama Usaha / Toko", prev.companyName, reg.businessName);
    check("fullName", "Nama PIC / Pemilik", prev.picName, reg.fullName);
    check("phone", "No. WhatsApp / Telepon", prev.picWhatsapp, reg.phone);
    check("city", "Kota / Kabupaten", prev.city, reg.city);
    check("npwp", "NPWP / Identitas Pajak", prev.npwp === "-" ? "" : prev.npwp, reg.npwp);
    check(
      "customDomain",
      "Custom Domain",
      prev.domain === WACRM_APP_HOST ? "" : prev.domain,
      reg.customDomain,
    );

    if (diffs.length === 0) continue;

    const sig = `${emailKey}::${diffs.map((f) => `${f.field}=${f.after}`).join("|")}`;
    if (recentKeys.has(sig)) continue;
    recentKeys.add(sig);

    const isBilling = diffs.some((d) => d.field === "npwp" || d.field === "customDomain");
    generated.push({
      id: `chg-diff-${Date.now().toString(36)}-${reg.id.slice(-4)}`,
      tenantId: prev.id,
      tenantEmail: emailKey,
      businessName: reg.businessName || prev.companyName,
      changeType: isBilling ? "billing_identity_updated" : "profile_updated",
      source: "publisher_sync_diff",
      summary: `Terdeteksi perubahan data pelanggan pada sinkronisasi live: ${diffs.map((d) => d.label).join(", ")}.`,
      changedFields: diffs,
      reviewStatus: "unread",
      reviewedBy: null,
      reviewedAt: null,
      reviewerNote: null,
      createdAt: nowIso,
    });
  }

  return generated;
}

/**
 * 1-Click applies a customer's reported field changes cleanly into Publisher HQ's
 * Master Tenants & License Registry (updating companyName, picName, picWhatsapp, city, npwp, domain).
 */
export function applyCustomerChangeToPublisherState(
  state: PublisherEmsState,
  change: CustomerChangeLogRecord,
): { state: PublisherEmsState; appliedFieldCount: number; matchedTenantName: string | null } {
  const emailKey = change.tenantEmail.trim().toLowerCase();
  const tenantIdx = state.tenants.findIndex(
    (t) => t.picEmail.toLowerCase() === emailKey || (change.tenantId && t.id === change.tenantId),
  );
  if (tenantIdx < 0) {
    return { state, appliedFieldCount: 0, matchedTenantName: null };
  }

  const target = state.tenants[tenantIdx];
  const updatedTenant: TenantCustomerRecord = { ...target };
  let appliedFieldCount = 0;

  for (const diff of change.changedFields) {
    if (!diff.after || diff.after === "(dihapus)") continue;
    if (diff.field === "businessName") {
      updatedTenant.companyName = diff.after;
      appliedFieldCount += 1;
    } else if (diff.field === "fullName") {
      updatedTenant.picName = diff.after;
      appliedFieldCount += 1;
    } else if (diff.field === "phone") {
      updatedTenant.picWhatsapp = diff.after;
      appliedFieldCount += 1;
    } else if (diff.field === "city") {
      updatedTenant.city = diff.after;
      appliedFieldCount += 1;
    } else if (diff.field === "npwp") {
      updatedTenant.npwp = diff.after;
      appliedFieldCount += 1;
    } else if (diff.field === "customDomain") {
      updatedTenant.domain = diff.after;
      appliedFieldCount += 1;
    }
  }

  if (appliedFieldCount === 0) {
    return { state, appliedFieldCount: 0, matchedTenantName: target.companyName };
  }

  const nextTenants = state.tenants.map((t, idx) => (idx === tenantIdx ? updatedTenant : t));
  const nextLicenses = state.licenses.map((lic) =>
    lic.tenantId === updatedTenant.id
      ? {
          ...lic,
          tenantName: updatedTenant.companyName,
          domain: updatedTenant.domain,
        }
      : lic,
  );

  return {
    state: {
      ...state,
      tenants: nextTenants,
      licenses: nextLicenses,
    },
    appliedFieldCount,
    matchedTenantName: updatedTenant.companyName,
  };
}

export function buildCustomerChangesCsv(changes: CustomerChangeLogRecord[]): string {
  const headers = [
    "ID Log",
    "Waktu Perubahan",
    "Nama Usaha",
    "Email Pelanggan",
    "Kategori",
    "Sumber",
    "Ringkasan",
    "Detail Perubahan (Sebelum -> Sesudah)",
    "Status Tinjauan",
    "Ditinjau Oleh",
    "Catatan Admin",
  ];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = changes.map((c) => [
    c.id,
    c.createdAt,
    c.businessName,
    c.tenantEmail,
    CHANGE_TYPE_LABELS[c.changeType] ?? c.changeType,
    CHANGE_SOURCE_LABELS[c.source] ?? c.source,
    c.summary,
    c.changedFields.map((f) => `${f.label}: ${f.before} -> ${f.after}`).join(" | "),
    REVIEW_STATUS_LABELS[c.reviewStatus] ?? c.reviewStatus,
    c.reviewedBy ?? "-",
    c.reviewerNote ?? "-",
  ]);
  return `\uFEFF${[headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n")}`;
}

export function buildCustomerChangesPrintHtml(
  changes: CustomerChangeLogRecord[],
  profile: PublisherCompanyProfile,
): string {
  const escHtml = (v: unknown) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const rowsHtml = changes
    .map(
      (c, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${escHtml(new Date(c.createdAt).toLocaleString("id-ID"))}</td>
        <td><strong>${escHtml(c.businessName)}</strong><br/><span style="font-size:9px;color:#475569;">${escHtml(c.tenantEmail)}</span></td>
        <td>${escHtml(CHANGE_TYPE_LABELS[c.changeType] ?? c.changeType)}<br/><span style="font-size:9px;color:#0f766e;">${escHtml(CHANGE_SOURCE_LABELS[c.source] ?? c.source)}</span></td>
        <td>${c.changedFields
          .map(
            (f) =>
              `<div style="margin-bottom:2px;"><strong>${escHtml(f.label)}:</strong> <span style="color:#be123c;text-decoration:line-through;">${escHtml(f.before)}</span> &rarr; <strong style="color:#047857;">${escHtml(f.after)}</strong></div>`,
          )
          .join("")}</td>
        <td style="text-align:center;"><strong>${escHtml(REVIEW_STATUS_LABELS[c.reviewStatus] ?? c.reviewStatus)}</strong>${c.reviewerNote ? `<div style="font-size:9px;color:#475569;">${escHtml(c.reviewerNote)}</div>` : ""}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Audit Perubahan Data Pelanggan — ${escHtml(profile.companyName)}</title>
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    body { font-family: Arial, sans-serif; font-size: 10.5px; color: #0f172a; }
    h1 { margin: 0 0 4px; font-size: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; }
    th { background: #0f172a; color: #fff; font-size: 10px; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:8px;">
    <div>
      <h1>LAPORAN AUDIT PERUBAHAN DATA PELANGGAN (TENANT CHANGE LOG)</h1>
      <div>${escHtml(profile.companyName)} · NPWP ${escHtml(profile.npwp)} · ${escHtml(profile.address)}</div>
    </div>
    <div style="text-align:right;font-size:10px;">
      <div>Tanggal Cetak: ${escHtml(new Date().toLocaleString("id-ID"))}</div>
      <div>Total Catatan: <strong>${changes.length} perubahan</strong></div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">No</th>
        <th style="width:110px;">Waktu</th>
        <th style="width:160px;">Pelanggan / Usaha</th>
        <th style="width:130px;">Kategori &amp; Sumber</th>
        <th>Rincian Perubahan (Sebelum &rarr; Sesudah)</th>
        <th style="width:110px;">Status Tinjauan</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">Belum ada catatan perubahan pelanggan.</td></tr>'}</tbody>
  </table>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;
}
