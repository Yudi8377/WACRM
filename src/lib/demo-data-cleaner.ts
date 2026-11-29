import type {
  AccountingEntryRecord,
  AiAgentRecord,
  AiKnowledgeItemRecord,
  AiSecurityIncidentRecord,
  AuditLogRecord,
  ChannelRecord,
  ContactRecord,
  ConversationNoteRecord,
  ConversationRecord,
  ErpProductRecord,
  ErpStockMovementRecord,
  ErpSupplierRecord,
  MasterPaymentAccountRecord,
  MessageRecord,
  MessageTemplateRecord,
  PosOrderRecord,
  QuickReplyRecord,
  StoreBusinessProfile,
  TeamMemberRecord,
  VillageSectorId,
} from "@/lib/crm-types";

export interface CleanWorkspaceStateShape {
  workspaceName: string;
  workspaceSlug: string;
  contacts: ContactRecord[];
  channels: ChannelRecord[];
  conversations: ConversationRecord[];
  messages: Record<string, MessageRecord[]>;
  notes: Record<string, ConversationNoteRecord[]>;
  quickReplies: QuickReplyRecord[];
  templates: MessageTemplateRecord[];
  members: TeamMemberRecord[];
  auditLogs: AuditLogRecord[];
  aiAgents: AiAgentRecord[];
  aiKnowledge: AiKnowledgeItemRecord[];
  aiIncidents: AiSecurityIncidentRecord[];
  products: ErpProductRecord[];
  suppliers: ErpSupplierRecord[];
  stockMovements: ErpStockMovementRecord[];
  orders: PosOrderRecord[];
  accountingEntries: AccountingEntryRecord[];
}

export interface CleanUserHint {
  businessName?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  city?: string;
  address?: string;
  villageName?: string;
  dusun?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  businessSector?: VillageSectorId;
}

// =============================================================================
// Exact built-in Demo/Seed Signatures (NEVER match arbitrary user-created rows)
// =============================================================================

export const DEMO_CONTACT_IDS = new Set([
  "10000000-0000-4000-8000-000000000001",
  "10000000-0000-4000-8000-000000000002",
  "10000000-0000-4000-8000-000000000003",
  "10000000-0000-4000-8000-000000000004",
  "10000000-0000-4000-8000-000000000005",
]);

export const DEMO_CONTACT_SIGNATURES = new Map<string, { name: string; email: string }>([
  ["10000000-0000-4000-8000-000000000001", { name: "siti rahmawati", email: "siti.rahma@tokoberkah.id" }],
  ["10000000-0000-4000-8000-000000000002", { name: "andi pratama", email: "andi@kreatifstudio.co.id" }],
  ["10000000-0000-4000-8000-000000000003", { name: "dewi lestari", email: "dewi.lestari@gmail.com" }],
  ["10000000-0000-4000-8000-000000000004", { name: "rizky fadillah", email: "rizky@elektronikjaya.id" }],
  ["10000000-0000-4000-8000-000000000005", { name: "nadia kusuma", email: "nadia@glowskincare.id" }],
]);

export const DEMO_CHANNEL_IDS = new Set([
  "20000000-0000-4000-8000-000000000001",
  "20000000-0000-4000-8000-000000000002",
  "20000000-0000-4000-8000-000000000003",
  "20000000-0000-4000-8000-000000000004",
]);

export const DEMO_CHANNEL_EXTERNAL_IDS = new Set([
  "109823456789012",
  "ig-17841400998877",
  "fb-page-998877665",
  "tt-biz-445566",
]);

export const DEMO_CONVERSATION_IDS = new Set([
  "30000000-0000-4000-8000-000000000001",
  "30000000-0000-4000-8000-000000000002",
  "30000000-0000-4000-8000-000000000003",
  "30000000-0000-4000-8000-000000000004",
]);

export const DEMO_MEMBER_USER_IDS = new Set([
  "40000000-0000-4000-8000-000000000001",
  "40000000-0000-4000-8000-000000000002",
  "40000000-0000-4000-8000-000000000003",
]);

export const DEMO_MEMBER_DISPLAY_NAMES = new Set([
  "yudi (owner)",
  "rina cs",
  "dika sales",
]);

export const DEMO_PRODUCT_SIGNATURES = new Map<string, string>([
  ["60000000-0000-4000-8000-000000000001", "GROSIR-50"],
  ["60000000-0000-4000-8000-000000000002", "KOPI-GAYO"],
  ["60000000-0000-4000-8000-000000000003", "TUMBLER-PRO"],
  ["60000000-0000-4000-8000-000000000004", "MATCHA-PREM"],
  ["60000000-0000-4000-8000-000000000005", "PRINTER-BT58"],
  ["60000000-0000-4000-8000-000000000006", "BUNDLE-UMKM"],
]);

export const DEMO_SUPPLIER_SIGNATURES = new Map<string, string>([
  ["70000000-0000-4000-8000-000000000001", "pt agro nusantara sentosa"],
  ["70000000-0000-4000-8000-000000000002", "cv kopi gayo mandiri"],
  ["70000000-0000-4000-8000-000000000003", "pt techpos indonesia"],
]);

export const DEMO_STOCK_MOVEMENT_IDS = new Set([
  "75000000-0000-4000-8000-000000000001",
  "75000000-0000-4000-8000-000000000002",
  "75000000-0000-4000-8000-000000000003",
]);

export const DEMO_ORDER_IDS = new Set([
  "80000000-0000-4000-8000-000000000001",
  "80000000-0000-4000-8000-000000000002",
  "80000000-0000-4000-8000-000000000003",
]);

export const DEMO_ORDER_INVOICES = new Set([
  "INV-20261126-1001",
  "INV-20261126-1002",
  "INV-20261126-1003",
]);

export const DEMO_AUDIT_LOG_IDS = new Set(["102", "103", "104"]);

export const DEMO_INCIDENT_IDS = new Set([
  "52000000-0000-4000-8000-000000000001",
  "52000000-0000-4000-8000-000000000002",
]);

const DEMO_QUICK_REPLY_BODIES = new Map<string, string>([
  [
    "salam",
    "Halo Kak! Terima kasih telah menghubungi kami melalui WACRM. Ada yang bisa kami bantu hari ini?",
  ],
  [
    "stok_ready",
    "Kabar baik Kak, stok produk saat ini tersedia dan siap dikirim hari ini juga. Apakah ingin kami buatkan invoice sekarang?",
  ],
  [
    "resi",
    "Mohon ditunggu sebentar ya Kak, tim kami sedang memeriksa status resi pengiriman pesanan Anda.",
  ],
  [
    "terimakasih",
    "Terima kasih kembali Kak! Jika ada pertanyaan lain, silakan hubungi kami kapan saja.",
  ],
]);

const DEMO_TEMPLATE_BODIES = new Map<string, string>([
  [
    "konfirmasi_pesanan_baru",
    "Halo {{1}}, pesanan #{{2}} senilai Rp {{3}} telah kami terima dan sedang diproses. Terima kasih!",
  ],
  [
    "update_resi_pengiriman",
    "Pesanan #{{1}} telah dikirim melalui {{2}} dengan nomor resi {{3}}. Pantau pengiriman secara berkala.",
  ],
  [
    "promo_pelanggan_vip",
    "Khusus pelanggan VIP {{1}}: nikmati potongan {{2}}% untuk pemesanan bulan ini. Balas pesan ini untuk klaim.",
  ],
]);

const DEMO_PAYMENT_SIGNATURES = new Map<string, string>([
  ["pay-1", "ID1020260008899"],
  ["pay-2", "033-889-1122"],
  ["pay-3", "141-00-8899112-3"],
]);

const DEMO_HRD_EMPLOYEES = new Map<string, string>([
  ["emp-1", "andi pratama, s.e."],
  ["emp-2", "nadia kusuma"],
  ["emp-3", "rizky hidayat"],
  ["emp-4", "sinta wulandari"],
]);

const DEMO_HRD_ATTENDANCE_IDS = new Set(["att-1", "att-2", "att-3", "att-4"]);
const DEMO_HRD_LEAVE_IDS = new Set(["lv-1"]);
const DEMO_HRD_ADJUSTMENT_IDS = new Set(["adj-1"]);
const DEMO_HRD_KPI_IDS = new Set(["kpi-1", "kpi-2"]);

const DEMO_MARKETING_INITIATIVES = new Map<string, string>([
  ["cmp-1", "tim crm & cs ai"],
  ["cmp-2", "tim konten & live"],
]);

function norm(v?: string | null): string {
  return (v ?? "").trim().toLowerCase();
}

export function isDemoTeamMember(m: Pick<TeamMemberRecord, "userId" | "displayName">): boolean {
  const name = norm(m.displayName);
  if (DEMO_MEMBER_DISPLAY_NAMES.has(name)) return true;
  // Also match exact seeded userId when name wasn't changed to a real custom person
  if (DEMO_MEMBER_USER_IDS.has(m.userId) && (name === "" || DEMO_MEMBER_DISPLAY_NAMES.has(name))) {
    return true;
  }
  return false;
}

export function isDemoContact(c: Pick<ContactRecord, "id" | "displayName" | "email">): boolean {
  const sig = DEMO_CONTACT_SIGNATURES.get(c.id);
  if (!sig) return false;
  // Only remove if it still has the demo name OR demo email (preserves user-repurposed rows)
  return norm(c.displayName) === sig.name || norm(c.email) === sig.email;
}

export function isDemoChannel(ch: Pick<ChannelRecord, "id" | "externalAccountId">): boolean {
  return DEMO_CHANNEL_IDS.has(ch.id) && DEMO_CHANNEL_EXTERNAL_IDS.has(ch.externalAccountId);
}

export function isDemoProduct(p: Pick<ErpProductRecord, "id" | "sku">): boolean {
  const expectedSku = DEMO_PRODUCT_SIGNATURES.get(p.id);
  return Boolean(expectedSku && p.sku.trim().toUpperCase() === expectedSku);
}

export function isDemoSupplier(s: Pick<ErpSupplierRecord, "id" | "name">): boolean {
  const expectedName = DEMO_SUPPLIER_SIGNATURES.get(s.id);
  return Boolean(expectedName && norm(s.name) === expectedName);
}

export function isDemoOrder(o: Pick<PosOrderRecord, "id" | "invoiceNumber">): boolean {
  return DEMO_ORDER_IDS.has(o.id) || DEMO_ORDER_INVOICES.has(o.invoiceNumber);
}

export function isDemoAccountingEntry(e: Pick<AccountingEntryRecord, "id" | "entryNumber" | "referenceId">): boolean {
  if (e.id.startsWith("90000000-0000-4000-8000-")) return true;
  if (e.referenceId && DEMO_ORDER_IDS.has(e.referenceId)) return true;
  return false;
}

export function isDemoKnowledgeItem(k: Pick<AiKnowledgeItemRecord, "id" | "sourceId">): boolean {
  if (k.id.startsWith("51000000-0000-4000-8000-")) return true;
  if (k.sourceId && DEMO_PRODUCT_SIGNATURES.has(k.sourceId)) return true;
  return false;
}

/**
 * Surgically scrubs ONLY known demo/sample records from a workspace state while
 * preserving 100% of data entered, created, or modified by the user.
 */
export function scrubDemoWorkspaceState(
  state: CleanWorkspaceStateShape,
  userHint?: CleanUserHint | null,
): { state: CleanWorkspaceStateShape; removedCount: number; changed: boolean } {
  let removedCount = 0;
  let changed = false;

  const removedContactIds = new Set<string>();
  const contacts = (state.contacts ?? []).filter((c) => {
    if (isDemoContact(c)) {
      removedContactIds.add(c.id);
      removedCount += 1;
      return false;
    }
    return true;
  });

  const channels = (state.channels ?? []).filter((ch) => {
    if (isDemoChannel(ch)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const removedConvIds = new Set<string>();
  const conversations = (state.conversations ?? []).filter((conv) => {
    if (DEMO_CONVERSATION_IDS.has(conv.id) || removedContactIds.has(conv.contactId)) {
      removedConvIds.add(conv.id);
      removedCount += 1;
      return false;
    }
    return true;
  });

  const messages: Record<string, MessageRecord[]> = {};
  for (const [convId, list] of Object.entries(state.messages ?? {})) {
    if (removedConvIds.has(convId) || DEMO_CONVERSATION_IDS.has(convId)) {
      removedCount += list.length;
      continue;
    }
    const cleanList = list.filter((m) => {
      if (m.externalMessageId && /^(wamid|ig|tt)\.demo\d+$/i.test(m.externalMessageId)) {
        removedCount += 1;
        return false;
      }
      return true;
    });
    messages[convId] = cleanList;
  }

  const notes: Record<string, ConversationNoteRecord[]> = {};
  for (const [convId, list] of Object.entries(state.notes ?? {})) {
    if (removedConvIds.has(convId) || DEMO_CONVERSATION_IDS.has(convId)) {
      removedCount += list.length;
      continue;
    }
    const cleanNotes = list.filter((n) => {
      if (DEMO_MEMBER_DISPLAY_NAMES.has(norm(n.authorName)) && DEMO_MEMBER_USER_IDS.has(n.authorUserId ?? "")) {
        removedCount += 1;
        return false;
      }
      return true;
    });
    notes[convId] = cleanNotes;
  }

  const members = (state.members ?? []).filter((m) => {
    if (isDemoTeamMember(m)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const auditLogs = (state.auditLogs ?? []).filter((log) => {
    if (
      DEMO_AUDIT_LOG_IDS.has(log.id) ||
      (log.actorUserId && DEMO_MEMBER_USER_IDS.has(log.actorUserId)) ||
      DEMO_MEMBER_DISPLAY_NAMES.has(norm(log.actorName))
    ) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const removedProductIds = new Set<string>();
  const products = (state.products ?? []).filter((p) => {
    if (isDemoProduct(p)) {
      removedProductIds.add(p.id);
      removedCount += 1;
      return false;
    }
    return true;
  });

  const suppliers = (state.suppliers ?? []).filter((s) => {
    if (isDemoSupplier(s)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const orders = (state.orders ?? []).filter((o) => {
    if (isDemoOrder(o)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const stockMovements = (state.stockMovements ?? []).filter((mv) => {
    if (
      DEMO_STOCK_MOVEMENT_IDS.has(mv.id) ||
      removedProductIds.has(mv.productId) ||
      (mv.referenceId && DEMO_ORDER_IDS.has(mv.referenceId))
    ) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const accountingEntries = (state.accountingEntries ?? []).filter((e) => {
    if (isDemoAccountingEntry(e)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const aiKnowledge = (state.aiKnowledge ?? []).filter((k) => {
    if (isDemoKnowledgeItem(k)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const aiIncidents = (state.aiIncidents ?? []).filter((inc) => {
    if (DEMO_INCIDENT_IDS.has(inc.id)) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const quickReplies = (state.quickReplies ?? []).filter((qr) => {
    const demoBody = DEMO_QUICK_REPLY_BODIES.get(norm(qr.shortcut));
    if (demoBody && qr.bodyText.trim() === demoBody) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const templates = (state.templates ?? []).filter((t) => {
    const demoBody = DEMO_TEMPLATE_BODIES.get(norm(t.name));
    if (demoBody && t.bodyText.trim() === demoBody) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  let workspaceName = state.workspaceName;
  let workspaceSlug = state.workspaceSlug;
  if (
    !workspaceName ||
    norm(workspaceName) === "toko berkah nusantara" ||
    /^wacrm(\s+(ai|demo))?\s*enterprise$/i.test(workspaceName.trim())
  ) {
    const nextName = userHint?.businessName?.trim() || "Usaha Saya";
    if (workspaceName !== nextName) {
      workspaceName = nextName;
      changed = true;
    }
  }
  if (workspaceSlug === "wacrm-ai-enterprise") {
    workspaceSlug = "usaha-saya";
    changed = true;
  }

  if (removedCount > 0) changed = true;

  return {
    state: {
      ...state,
      workspaceName,
      workspaceSlug,
      contacts,
      channels,
      conversations,
      messages,
      notes,
      quickReplies,
      templates,
      members,
      auditLogs,
      aiKnowledge,
      aiIncidents,
      products,
      suppliers,
      stockMovements,
      orders,
      accountingEntries,
    },
    removedCount,
    changed,
  };
}

/**
 * Scrubs untouched demo placeholder values from a user's StoreBusinessProfile
 * while preserving every custom field the user has entered.
 */
export function scrubDemoStoreProfile(
  profile: StoreBusinessProfile,
  userHint?: CleanUserHint | null,
): { profile: StoreBusinessProfile; changed: boolean } {
  let changed = false;
  const next: StoreBusinessProfile = {
    ...profile,
    socialHandles: profile.socialHandles ? { ...profile.socialHandles } : undefined,
  };

  if (
    norm(next.businessName) === "toko berkah nusantara" ||
    /^wacrm(\s+(ai|demo))?\s*enterprise$/i.test(next.businessName.trim())
  ) {
    next.businessName = userHint?.businessName?.trim() || "";
    changed = true;
  } else if (!next.businessName.trim() && userHint?.businessName?.trim()) {
    next.businessName = userHint.businessName.trim();
    changed = true;
  }

  if (norm(next.businessTagline) === "grosir & retail produk pilihan") {
    next.businessTagline = "";
    changed = true;
  }
  if (next.phone.trim() === "+62 812-3456-7890") {
    next.phone = userHint?.phone?.trim() || "";
    changed = true;
  } else if (!next.phone.trim() && userHint?.phone?.trim()) {
    next.phone = userHint.phone.trim();
    changed = true;
  }
  if (norm(next.email) === "cs@tokoberkahnusantara.id") {
    next.email = userHint?.email?.trim() || "";
    changed = true;
  } else if (!next.email.trim() && userHint?.email?.trim()) {
    next.email = userHint.email.trim();
    changed = true;
  }
  if (norm(next.address) === "jl. dhoho no. 88, kota kediri, jawa timur") {
    next.address = userHint?.address?.trim() || "";
    changed = true;
  }
  if (norm(next.city) === "kota kediri" && !userHint?.kabupaten) {
    // Only clear if the profile also looked like demo defaults (no custom business name or address)
    if (changed || !next.address.trim()) {
      next.city = userHint?.city?.trim() || "";
      changed = true;
    }
  }

  if (next.socialHandles) {
    if (next.socialHandles.whatsapp.trim() === "081234567890") {
      next.socialHandles.whatsapp = userHint?.phone?.trim() || "";
      changed = true;
    }
    if (norm(next.socialHandles.instagram) === "@tokoberkahnusantara") {
      next.socialHandles.instagram = "";
      changed = true;
    }
    if (norm(next.socialHandles.facebook) === "tokoberkahnusantara") {
      next.socialHandles.facebook = "";
      changed = true;
    }
    if (norm(next.socialHandles.tiktok) === "@tokoberkahnusantara") {
      next.socialHandles.tiktok = "";
      changed = true;
    }
    if (norm(next.socialHandles.youtube) === "@tokoberkahnusantara") {
      next.socialHandles.youtube = "";
      changed = true;
    }
  }

  // Fill structured domicile from user registration if missing
  if (!next.villageName && userHint?.villageName) {
    next.villageName = userHint.villageName.trim();
    changed = true;
  }
  if (!next.dusun && userHint?.dusun) {
    next.dusun = userHint.dusun.trim();
    changed = true;
  }
  if (!next.kecamatan && userHint?.kecamatan) {
    next.kecamatan = userHint.kecamatan.trim();
    changed = true;
  }
  if (!next.kabupaten && userHint?.kabupaten) {
    next.kabupaten = userHint.kabupaten.trim();
    changed = true;
  }
  if (!next.provinsi && userHint?.provinsi) {
    next.provinsi = userHint.provinsi.trim();
    changed = true;
  }
  if (!next.businessSector && userHint?.businessSector) {
    next.businessSector = userHint.businessSector;
    changed = true;
  }

  return { profile: next, changed };
}

/**
 * Removes ONLY fake demo bank/QRIS accounts ("Toko Berkah Nusantara") from master data
 * while preserving every real payment account added by the user.
 */
export function scrubDemoPaymentAccounts(
  accounts: MasterPaymentAccountRecord[],
): { accounts: MasterPaymentAccountRecord[]; removedCount: number } {
  let removedCount = 0;
  const clean = accounts.filter((acc) => {
    const demoNum = DEMO_PAYMENT_SIGNATURES.get(acc.id);
    if (
      (demoNum && acc.accountNumber.trim() === demoNum) ||
      norm(acc.accountHolder) === "toko berkah nusantara"
    ) {
      removedCount += 1;
      return false;
    }
    return true;
  });
  return { accounts: clean, removedCount };
}

export interface HrdScrubbableState {
  employees: Array<{ id: string; fullName: string } & Record<string, unknown>>;
  attendance: Array<{ id: string; employeeId: string } & Record<string, unknown>>;
  leaveRequests: Array<{ id: string; employeeId: string } & Record<string, unknown>>;
  bonusByEmployeeId: Record<string, number>;
  adjustments: Array<{ id: string; employeeId: string } & Record<string, unknown>>;
  kpiEvaluations: Array<{ id: string; employeeId: string } & Record<string, unknown>>;
  lastPostedPeriod: string | null;
}

/**
 * Removes ONLY untouched demo HRD employees/attendance/leaves/adjustments/KPI
 * while preserving 100% of user-created or user-renamed HRD records.
 */
export function scrubDemoHrdState<T extends HrdScrubbableState>(
  state: T,
): { state: T; removedCount: number; changed: boolean } {
  let removedCount = 0;
  const removedEmpIds = new Set<string>();

  const employees = (state.employees ?? []).filter((e) => {
    const demoName = DEMO_HRD_EMPLOYEES.get(e.id);
    if (demoName && norm(e.fullName) === demoName) {
      removedEmpIds.add(e.id);
      removedCount += 1;
      return false;
    }
    return true;
  });

  const attendance = (state.attendance ?? []).filter((a) => {
    if (DEMO_HRD_ATTENDANCE_IDS.has(a.id) && (removedEmpIds.has(a.employeeId) || DEMO_HRD_EMPLOYEES.has(a.employeeId))) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const leaveRequests = (state.leaveRequests ?? []).filter((lv) => {
    if (DEMO_HRD_LEAVE_IDS.has(lv.id) && (removedEmpIds.has(lv.employeeId) || DEMO_HRD_EMPLOYEES.has(lv.employeeId))) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const adjustments = (state.adjustments ?? []).filter((adj) => {
    if (DEMO_HRD_ADJUSTMENT_IDS.has(adj.id) && (removedEmpIds.has(adj.employeeId) || DEMO_HRD_EMPLOYEES.has(adj.employeeId))) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const kpiEvaluations = (state.kpiEvaluations ?? []).filter((kpi) => {
    if (DEMO_HRD_KPI_IDS.has(kpi.id) && (removedEmpIds.has(kpi.employeeId) || DEMO_HRD_EMPLOYEES.has(kpi.employeeId))) {
      removedCount += 1;
      return false;
    }
    return true;
  });

  const bonusByEmployeeId: Record<string, number> = {};
  for (const [empId, val] of Object.entries(state.bonusByEmployeeId ?? {})) {
    if (removedEmpIds.has(empId)) {
      removedCount += 1;
      continue;
    }
    bonusByEmployeeId[empId] = val;
  }

  return {
    state: {
      ...state,
      employees,
      attendance,
      leaveRequests,
      adjustments,
      kpiEvaluations,
      bonusByEmployeeId,
    },
    removedCount,
    changed: removedCount > 0,
  };
}

export function scrubDemoFifoBatches<T extends { id: string; productId?: string }>(
  batches: T[],
): { batches: T[]; removedCount: number } {
  let removedCount = 0;
  const clean = batches.filter((b) => {
    if (
      b.id.startsWith("fifo-seed-") ||
      (b.productId && DEMO_PRODUCT_SIGNATURES.has(b.productId))
    ) {
      removedCount += 1;
      return false;
    }
    return true;
  });
  return { batches: clean, removedCount };
}

export function scrubDemoShipmentTrackings<T extends { orderId?: string; invoiceNumber?: string }>(
  map: Record<string, T>,
): { map: Record<string, T>; removedCount: number } {
  let removedCount = 0;
  const clean: Record<string, T> = {};
  for (const [key, rec] of Object.entries(map ?? {})) {
    if (
      DEMO_ORDER_IDS.has(key) ||
      (rec.orderId && DEMO_ORDER_IDS.has(rec.orderId)) ||
      (rec.invoiceNumber && DEMO_ORDER_INVOICES.has(rec.invoiceNumber))
    ) {
      removedCount += 1;
      continue;
    }
    clean[key] = rec;
  }
  return { map: clean, removedCount };
}

export function scrubDemoMarketingInitiatives<T extends { id: string; ownerPic?: string }>(
  items: T[],
): { items: T[]; removedCount: number } {
  let removedCount = 0;
  const clean = items.filter((item) => {
    const demoOwner = DEMO_MARKETING_INITIATIVES.get(item.id);
    if (demoOwner && norm(item.ownerPic) === demoOwner) {
      removedCount += 1;
      return false;
    }
    return true;
  });
  return { items: clean, removedCount };
}

export interface StorageScrubReport {
  totalRemoved: number;
  keysUpdated: string[];
}

/**
 * Runs a complete, idempotent, NON-DESTRUCTIVE demo-data cleanup across ALL
 * client-side localStorage keys for an existing or newly installed WACRM app.
 * Every single user-created record is 100% preserved.
 */
export function scrubAllClientStorageDemoData(
  tenantId: string,
  userHint?: CleanUserHint | null,
): StorageScrubReport {
  const report: StorageScrubReport = { totalRemoved: 0, keysUpdated: [] };
  if (typeof window === "undefined") return report;

  const tenantKeys = Array.from(new Set([tenantId, "demo-workspace"].filter(Boolean)));

  // 1. Main workspace state (wacrm_demo_workspace_v3)
  try {
    const rawWs = window.localStorage.getItem("wacrm_demo_workspace_v3");
    if (rawWs) {
      const parsed = JSON.parse(rawWs) as CleanWorkspaceStateShape;
      const res = scrubDemoWorkspaceState(parsed, userHint);
      if (res.changed) {
        window.localStorage.setItem("wacrm_demo_workspace_v3", JSON.stringify(res.state));
        report.totalRemoved += res.removedCount;
        report.keysUpdated.push("wacrm_demo_workspace_v3");
      }
    }
  } catch {
    // ignore corrupt storage
  }

  for (const tid of tenantKeys) {
    // 2. Store Profile
    try {
      const key = `wacrm_store_profile_v3_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as StoreBusinessProfile;
        const res = scrubDemoStoreProfile(parsed, userHint);
        if (res.changed) {
          window.localStorage.setItem(key, JSON.stringify(res.profile));
          report.keysUpdated.push(key);
        }
      }
    } catch {
      // ignore
    }

    // 3. Master Data (fake bank accounts only)
    try {
      const key = `wacrm_master_data_v3_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as { paymentAccounts?: MasterPaymentAccountRecord[] };
        if (Array.isArray(parsed.paymentAccounts)) {
          const res = scrubDemoPaymentAccounts(parsed.paymentAccounts);
          if (res.removedCount > 0) {
            window.localStorage.setItem(
              key,
              JSON.stringify({ ...parsed, paymentAccounts: res.accounts }),
            );
            report.totalRemoved += res.removedCount;
            report.keysUpdated.push(key);
          }
        }
      }
    } catch {
      // ignore
    }

    // 4. HRD & Payroll
    try {
      const key = `wacrm_sovereign_hrd_v52_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as HrdScrubbableState;
        const res = scrubDemoHrdState(parsed);
        if (res.changed) {
          window.localStorage.setItem(key, JSON.stringify(res.state));
          report.totalRemoved += res.removedCount;
          report.keysUpdated.push(key);
        }
      }
    } catch {
      // ignore
    }

    // 5. FIFO Batches
    try {
      const key = `wacrm_fifo_batches_v5_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Array<{ id: string; productId?: string }>;
        if (Array.isArray(parsed)) {
          const res = scrubDemoFifoBatches(parsed);
          if (res.removedCount > 0) {
            window.localStorage.setItem(key, JSON.stringify(res.batches));
            report.totalRemoved += res.removedCount;
            report.keysUpdated.push(key);
          }
        }
      }
    } catch {
      // ignore
    }

    // 6. COD Shipment Trackings
    try {
      const key = `wacrm_cod_tracking_v5_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, { orderId?: string; invoiceNumber?: string }>;
        const res = scrubDemoShipmentTrackings(parsed);
        if (res.removedCount > 0) {
          window.localStorage.setItem(key, JSON.stringify(res.map));
          report.totalRemoved += res.removedCount;
          report.keysUpdated.push(key);
        }
      }
    } catch {
      // ignore
    }

    // 7. Marketing Initiatives
    try {
      const key = `wacrm_sovereign_mkt_initiatives_v53_${tid}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Array<{ id: string; ownerPic?: string }>;
        if (Array.isArray(parsed)) {
          const res = scrubDemoMarketingInitiatives(parsed);
          if (res.removedCount > 0) {
            window.localStorage.setItem(key, JSON.stringify(res.items));
            report.totalRemoved += res.removedCount;
            report.keysUpdated.push(key);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // 8. Super Admin client tenant cache (strip built-in fake demo tenants)
  try {
    const key = "wacrm_super_admin_tenants_v4";
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<{ tenantId?: string }>;
      if (Array.isArray(parsed)) {
        const demoIds = new Set([
          "tenant-kopi-gayo",
          "tenant-fashion-bdg",
          "tenant-herbal-solo",
          "tenant-frozen-malang",
        ]);
        const cleaned = parsed.filter((t) => !t.tenantId || !demoIds.has(t.tenantId));
        if (cleaned.length !== parsed.length) {
          window.localStorage.setItem(key, JSON.stringify(cleaned));
          report.totalRemoved += parsed.length - cleaned.length;
          report.keysUpdated.push(key);
        }
      }
    }
  } catch {
    // ignore
  }

  return report;
}
