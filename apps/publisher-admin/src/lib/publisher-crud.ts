import type {
  ChartOfAccountRecord,
  CrmDealRecord,
  JournalEntryRecord,
  LicenseRecord,
  ProductSkuRecord,
  PublisherEmployeeRecord,
  PublisherEmsState,
  ResellerPartnerRecord,
  SubscriptionInvoiceRecord,
  SupportTicketRecord,
  TenantCustomerRecord,
  VendorPurchaseOrderRecord,
  VendorRecord,
} from "./publisher-types";
import type { PublisherWebsiteLead } from "./publisher-ai-agents";
import { qualifyWebsiteLead } from "./publisher-ai-agents";
import { WACRM_APP_HOST } from "@/lib/public-urls";

export function exportEmsRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  if (typeof window === "undefined") return;
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DEMO_SEED_TENANT_IDS = [
  "ten-001",
  "ten-002",
  "ten-003",
  "ten-004",
  "ten-005",
  "ten-006",
] as const;

export function isDemoSeedTenantId(tenantId: string): boolean {
  return (DEMO_SEED_TENANT_IDS as readonly string[]).includes(tenantId);
}

// ── TENANTS CRUD (WITH FULL CASCADE DELETE & PERMANENT TOMBSTONES) ──
export function updateTenantInState(
  state: PublisherEmsState,
  tenantId: string,
  patch: Partial<TenantCustomerRecord>,
): PublisherEmsState {
  return {
    ...state,
    tenants: state.tenants.map((t) => (t.id === tenantId ? { ...t, ...patch, id: t.id } : t)),
  };
}

export function deleteTenantInState(
  state: PublisherEmsState,
  tenantId: string,
): PublisherEmsState {
  const target = state.tenants.find((t) => t.id === tenantId);
  const targetEmail = target?.picEmail?.trim().toLowerCase() || "";
  const targetDomain = target?.domain?.trim().toLowerCase() || "";
  const targetCompany = target?.companyName?.trim().toLowerCase() || "";

  const nextDeletedIds = Array.from(
    new Set([...(state.deletedTenantIds ?? []), tenantId]),
  );
  const nextDeletedEmails = targetEmail
    ? Array.from(new Set([...(state.deletedTenantEmails ?? []), targetEmail]))
    : [...(state.deletedTenantEmails ?? [])];

  const removedLicenseIds = new Set(
    state.licenses
      .filter(
        (l) =>
          l.tenantId === tenantId ||
          (targetDomain &&
            targetDomain !== WACRM_APP_HOST &&
            l.domain.trim().toLowerCase() === targetDomain) ||
          (targetCompany && l.tenantName.trim().toLowerCase() === targetCompany),
      )
      .map((l) => l.id),
  );

  return {
    ...state,
    tenants: state.tenants.filter((t) => t.id !== tenantId),
    licenses: state.licenses.filter((l) => !removedLicenseIds.has(l.id)),
    invoices: state.invoices.filter(
      (i) =>
        i.tenantId !== tenantId &&
        !(i.licenseId && removedLicenseIds.has(i.licenseId)) &&
        !(targetCompany && i.tenantName.trim().toLowerCase() === targetCompany),
    ),
    tickets: state.tickets.filter(
      (tk) =>
        tk.tenantId !== tenantId &&
        !(targetCompany && tk.tenantName.trim().toLowerCase() === targetCompany),
    ),
    deals: state.deals.filter(
      (d) => !(targetCompany && d.companyName.trim().toLowerCase() === targetCompany),
    ),
    deletedTenantIds: nextDeletedIds,
    deletedTenantEmails: nextDeletedEmails,
  };
}

/**
 * Automatically purges orphaned licenses, invoices, and support tickets whose parent tenant
 * was previously deleted from M03 Master Data (and strips any tombstoned tenants).
 */
export function reconcileOrphanedTenantRecords(state: PublisherEmsState): {
  state: PublisherEmsState;
  removedCount: number;
} {
  const deletedIds = new Set(state.deletedTenantIds ?? []);
  const deletedEmails = new Set((state.deletedTenantEmails ?? []).map((e) => e.toLowerCase()));

  const cleanTenants = state.tenants.filter(
    (t) => !deletedIds.has(t.id) && !deletedEmails.has(t.picEmail.trim().toLowerCase()),
  );
  const validTenantIds = new Set(cleanTenants.map((t) => t.id));

  const cleanLicenses = state.licenses.filter(
    (l) => validTenantIds.has(l.tenantId) && !deletedIds.has(l.tenantId),
  );
  const validLicenseIds = new Set(cleanLicenses.map((l) => l.id));

  const cleanInvoices = state.invoices.filter(
    (i) =>
      validTenantIds.has(i.tenantId) &&
      !deletedIds.has(i.tenantId) &&
      (!i.licenseId || validLicenseIds.has(i.licenseId)),
  );
  const cleanTickets = state.tickets.filter(
    (tk) => validTenantIds.has(tk.tenantId) && !deletedIds.has(tk.tenantId),
  );

  const removedCount =
    state.tenants.length -
    cleanTenants.length +
    (state.licenses.length - cleanLicenses.length) +
    (state.invoices.length - cleanInvoices.length) +
    (state.tickets.length - cleanTickets.length);

  if (removedCount === 0) {
    return { state, removedCount: 0 };
  }

  return {
    removedCount,
    state: {
      ...state,
      tenants: cleanTenants,
      licenses: cleanLicenses,
      invoices: cleanInvoices,
      tickets: cleanTickets,
    },
  };
}

/**
 * 1-click purge of all 6 built-in demo/sample seed companies (ten-001..ten-006)
 * plus their sample licenses, invoices & tickets, preserving 100% of live registered clients.
 */
export function purgeDemoSampleTenantsInState(state: PublisherEmsState): PublisherEmsState {
  let next = state;
  for (const demoId of DEMO_SEED_TENANT_IDS) {
    next = deleteTenantInState(next, demoId);
  }
  return reconcileOrphanedTenantRecords(next).state;
}

// ── SKU CRUD ──
export function updateSkuInState(
  state: PublisherEmsState,
  skuId: string,
  patch: Partial<ProductSkuRecord>,
): PublisherEmsState {
  return {
    ...state,
    skus: state.skus.map((s) => (s.id === skuId ? { ...s, ...patch, id: s.id } : s)),
  };
}

export function deleteSkuInState(state: PublisherEmsState, skuId: string): PublisherEmsState {
  return {
    ...state,
    skus: state.skus.filter((s) => s.id !== skuId),
  };
}

// ── VENDOR CRUD ──
export function updateVendorInState(
  state: PublisherEmsState,
  vendorId: string,
  patch: Partial<VendorRecord>,
): PublisherEmsState {
  return {
    ...state,
    vendors: state.vendors.map((v) => (v.id === vendorId ? { ...v, ...patch, id: v.id } : v)),
  };
}

export function deleteVendorInState(state: PublisherEmsState, vendorId: string): PublisherEmsState {
  return {
    ...state,
    vendors: state.vendors.filter((v) => v.id !== vendorId),
  };
}

// ── RESELLER CRUD ──
export function updateResellerInState(
  state: PublisherEmsState,
  resellerId: string,
  patch: Partial<ResellerPartnerRecord>,
): PublisherEmsState {
  return {
    ...state,
    resellers: state.resellers.map((r) => (r.id === resellerId ? { ...r, ...patch, id: r.id } : r)),
  };
}

export function deleteResellerInState(
  state: PublisherEmsState,
  resellerId: string,
): PublisherEmsState {
  return {
    ...state,
    resellers: state.resellers.filter((r) => r.id !== resellerId),
  };
}

// ── COA CRUD ──
export function updateCoaInState(
  state: PublisherEmsState,
  code: string,
  patch: Partial<ChartOfAccountRecord>,
): PublisherEmsState {
  return {
    ...state,
    coa: state.coa.map((c) => (c.code === code ? { ...c, ...patch, code: c.code } : c)),
  };
}

export function deleteCoaInState(state: PublisherEmsState, code: string): PublisherEmsState {
  return {
    ...state,
    coa: state.coa.filter((c) => c.code !== code || c.isSystem),
  };
}

// ── LICENSE CRUD ──
export function updateLicenseInState(
  state: PublisherEmsState,
  licenseId: string,
  patch: Partial<LicenseRecord>,
): PublisherEmsState {
  return {
    ...state,
    licenses: state.licenses.map((l) => (l.id === licenseId ? { ...l, ...patch, id: l.id } : l)),
  };
}

export function deleteLicenseInState(
  state: PublisherEmsState,
  licenseId: string,
): PublisherEmsState {
  return {
    ...state,
    licenses: state.licenses.filter((l) => l.id !== licenseId),
  };
}

// ── CRM DEALS & TICKETS CRUD ──
export function updateDealInState(
  state: PublisherEmsState,
  dealId: string,
  patch: Partial<CrmDealRecord>,
): PublisherEmsState {
  return {
    ...state,
    deals: state.deals.map((d) => (d.id === dealId ? { ...d, ...patch, id: d.id } : d)),
  };
}

export function deleteDealInState(state: PublisherEmsState, dealId: string): PublisherEmsState {
  return {
    ...state,
    deals: state.deals.filter((d) => d.id !== dealId),
  };
}

export function updateTicketInState(
  state: PublisherEmsState,
  ticketId: string,
  patch: Partial<SupportTicketRecord>,
): PublisherEmsState {
  return {
    ...state,
    tickets: state.tickets.map((t) => (t.id === ticketId ? { ...t, ...patch, id: t.id } : t)),
  };
}

export function deleteTicketInState(state: PublisherEmsState, ticketId: string): PublisherEmsState {
  return {
    ...state,
    tickets: state.tickets.filter((t) => t.id !== ticketId),
  };
}

// ── ERP INVOICE & PO CRUD ──
export function updateInvoiceInState(
  state: PublisherEmsState,
  invoiceId: string,
  patch: Partial<SubscriptionInvoiceRecord>,
): PublisherEmsState {
  return {
    ...state,
    invoices: state.invoices.map((i) => (i.id === invoiceId ? { ...i, ...patch, id: i.id } : i)),
  };
}

export function deleteInvoiceInState(
  state: PublisherEmsState,
  invoiceId: string,
): PublisherEmsState {
  return {
    ...state,
    invoices: state.invoices.filter((i) => i.id !== invoiceId),
  };
}

export function updatePoInState(
  state: PublisherEmsState,
  poId: string,
  patch: Partial<VendorPurchaseOrderRecord>,
): PublisherEmsState {
  return {
    ...state,
    purchaseOrders: state.purchaseOrders.map((p) => (p.id === poId ? { ...p, ...patch, id: p.id } : p)),
  };
}

export function deletePoInState(state: PublisherEmsState, poId: string): PublisherEmsState {
  return {
    ...state,
    purchaseOrders: state.purchaseOrders.filter((p) => p.id !== poId),
  };
}

// ── ACCOUNTING JOURNAL CRUD ──
export function updateJournalInState(
  state: PublisherEmsState,
  journalId: string,
  patch: Partial<Pick<JournalEntryRecord, "date" | "reference" | "description">>,
): PublisherEmsState {
  return {
    ...state,
    journals: state.journals.map((j) => (j.id === journalId ? { ...j, ...patch } : j)),
  };
}

export function deleteJournalInState(
  state: PublisherEmsState,
  journalId: string,
): PublisherEmsState {
  return {
    ...state,
    journals: state.journals.filter((j) => j.id !== journalId || j.sourceModule === "opening"),
  };
}

// ── INTERNAL HR & RBAC STAFF CRUD ──
export function insertEmployeeInState(
  state: PublisherEmsState,
  emp: Omit<PublisherEmployeeRecord, "id" | "code">,
): PublisherEmsState {
  const num = state.employees.length + 1;
  const record: PublisherEmployeeRecord = {
    ...emp,
    id: `emp-${Date.now()}`,
    code: `EMP-${String(num).padStart(3, "0")}`,
  };
  return {
    ...state,
    employees: [record, ...state.employees],
  };
}

export function updateEmployeeInState(
  state: PublisherEmsState,
  employeeId: string,
  patch: Partial<PublisherEmployeeRecord>,
): PublisherEmsState {
  return {
    ...state,
    employees: state.employees.map((e) => (e.id === employeeId ? { ...e, ...patch, id: e.id } : e)),
  };
}

export function deleteEmployeeInState(
  state: PublisherEmsState,
  employeeId: string,
): PublisherEmsState {
  return {
    ...state,
    employees: state.employees.filter((e) => e.id !== employeeId),
  };
}

export function buildDefaultWebsiteLeads(): PublisherWebsiteLead[] {
  const q1 = qualifyWebsiteLead({
    fullName: "Hendra Kusuma",
    companyName: "PT Sinar Logistik Nusantara",
    interestedEdition: "sovereign",
    teamSize: "50-150 orang",
    industry: "Distribusi & Multi-Cabang",
    city: "Surabaya",
    notes: "Butuh ERP Multi-Cabang, HRD Payroll 80 karyawan, Akuntansi PSAK/SPT dan Strategi Marketing AI.",
  });
  const q2 = qualifyWebsiteLead({
    fullName: "Siti Rahmawati",
    companyName: "CV Kedai Kopi & Bakery Harmoni",
    interestedEdition: "pro",
    teamSize: "10-20 orang",
    industry: "F&B & Retail",
    city: "Kediri",
    notes: "Cari POS kasir thermal, scanner QR FIFO gudang bahan baku, dan balas chat WA otomatis.",
  });
  return [
    {
      id: "lead-demo-01",
      registrationCode: "WCRM-2026-8401",
      fullName: "Hendra Kusuma",
      companyName: "PT Sinar Logistik Nusantara",
      email: "hendra@sinarlogistik.co.id",
      whatsapp: "081234556677",
      city: "Surabaya",
      industry: "Distribusi & Multi-Cabang",
      teamSize: "50-150 orang",
      interestedEdition: "sovereign",
      source: "enterprise_website",
      notes: "Butuh ERP Multi-Cabang, HRD Payroll 80 karyawan, Akuntansi PSAK/SPT dan Strategi Marketing AI.",
      status: "qualified",
      aiScore: q1.aiScore,
      aiRecommendedEdition: q1.aiRecommendedEdition,
      aiWelcomeReply: q1.aiWelcomeReply,
      followUpStage: "H+1",
      lastFollowUpAt: "2026-11-26T08:15:00.000Z",
      messages: [
        {
          id: "m1",
          sender: "prospect",
          text: "Kami punya 6 cabang distribusi dan 80 staf. Apakah WACRM Sovereign sudah ada HRD Payroll + Akuntansi PSAK?",
          timestamp: "2026-11-26T08:10:00.000Z",
        },
        {
          id: "m2",
          sender: "ai_agent",
          agentId: "ai_concierge",
          agentName: "Nadia AI · Sales Concierge 24/7",
          text: q1.aiWelcomeReply,
          timestamp: "2026-11-26T08:10:04.000Z",
        },
      ],
      createdAt: "2026-11-26T08:10:00.000Z",
      updatedAt: "2026-11-26T08:15:00.000Z",
    },
    {
      id: "lead-demo-02",
      registrationCode: "WCRM-2026-8402",
      fullName: "Siti Rahmawati",
      companyName: "CV Kedai Kopi & Bakery Harmoni",
      email: "siti@harmonikopi.id",
      whatsapp: "085611223344",
      city: "Kediri",
      industry: "F&B & Retail",
      teamSize: "10-20 orang",
      interestedEdition: "pro",
      source: "website_ai_chat",
      notes: "Cari POS kasir thermal, scanner QR FIFO gudang bahan baku, dan balas chat WA otomatis.",
      status: "ai_engaged",
      aiScore: q2.aiScore,
      aiRecommendedEdition: q2.aiRecommendedEdition,
      aiWelcomeReply: q2.aiWelcomeReply,
      followUpStage: "H+0",
      lastFollowUpAt: "2026-11-26T10:20:00.000Z",
      messages: [
        {
          id: "m3",
          sender: "prospect",
          text: "Halo, apakah ada trial 14 hari untuk Growth Pro dan printer kasir bluetooth?",
          timestamp: "2026-11-26T10:19:00.000Z",
        },
        {
          id: "m4",
          sender: "ai_agent",
          agentId: "ai_qualifier",
          agentName: "Bima AI · BANT Deal Qualifier",
          text: q2.aiWelcomeReply,
          timestamp: "2026-11-26T10:19:03.000Z",
        },
      ],
      createdAt: "2026-11-26T10:19:00.000Z",
      updatedAt: "2026-11-26T10:20:00.000Z",
    },
  ];
}

/**
 * Removes live-registered tenants that no longer exist in the authoritative WACRM list,
 * together with their licenses, invoices, tickets and deals. Unlike a manual delete this
 * does NOT tombstone the email, so an account that registers again later can appear.
 * Demo/seeded tenants (not from live sync) are never touched.
 */
export function pruneVanishedLiveTenantsInState(
  state: PublisherEmsState,
  liveEmails: Set<string>,
): PublisherEmsState {
  const vanished = state.tenants.filter((t) => {
    const isLive = Boolean(t.syncedFromLive) || t.id.startsWith("ten-live-");
    if (!isLive) return false;
    const email = t.picEmail?.trim().toLowerCase() || "";
    return !email || !liveEmails.has(email);
  });
  if (vanished.length === 0) return state;

  const vanishedIds = new Set(vanished.map((t) => t.id));
  const vanishedCompanies = new Set(
    vanished.map((t) => t.companyName?.trim().toLowerCase()).filter(Boolean) as string[],
  );
  const vanishedDomains = new Set(
    vanished
      .map((t) => t.domain?.trim().toLowerCase())
      .filter((d): d is string => Boolean(d) && d !== WACRM_APP_HOST),
  );
  const removedLicenseIds = new Set(
    state.licenses
      .filter(
        (l) =>
          vanishedIds.has(l.tenantId) ||
          vanishedDomains.has(l.domain.trim().toLowerCase()) ||
          vanishedCompanies.has(l.tenantName.trim().toLowerCase()),
      )
      .map((l) => l.id),
  );

  return {
    ...state,
    tenants: state.tenants.filter((t) => !vanishedIds.has(t.id)),
    licenses: state.licenses.filter((l) => !removedLicenseIds.has(l.id)),
    invoices: state.invoices.filter(
      (i) =>
        !vanishedIds.has(i.tenantId) &&
        !(i.licenseId && removedLicenseIds.has(i.licenseId)) &&
        !vanishedCompanies.has(i.tenantName.trim().toLowerCase()),
    ),
    tickets: state.tickets.filter(
      (tk) =>
        !vanishedIds.has(tk.tenantId) && !vanishedCompanies.has(tk.tenantName.trim().toLowerCase()),
    ),
    deals: state.deals.filter((d) => !vanishedCompanies.has(d.companyName.trim().toLowerCase())),
  };
}
