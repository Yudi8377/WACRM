import {
  composeClientRightsWhatsappMessage,
  type ClientNotificationType,
  type ClientWhatsappNotificationLog,
  type PublisherWhatsappGatewayConfig,
} from "./publisher-client-ai-engine";
import { normalizeWhatsappNumber } from "./publisher-ai-agents";
import {
  dispatchWhatsappTextServer,
  getActiveGatewayStatusSummary,
  getClientChatStore,
  getNotificationLogStore,
  isGlobalClientAutoReplyEnabled,
  lookupLiveClientContext,
  processInboundClientChat,
  recordAutonomousOutboundToClientThread,
  recordServerNotificationLog,
  setGlobalClientAutoReplyEnabled,
} from "./publisher-whatsapp-server";
import type { EditionId } from "./publisher-types";
import { getRequestedIndustryCode, type CustomerChangeLogRecord } from "./tenant-change-engine";
import { activateIndustryRequest, AUTONOMOUS_INDUSTRY_ACTOR } from "./industry-request-activation";
import type { TenantIndustryProvisionRecord } from "./industry-templates";
import { WACRM_APP_URL } from "@/lib/public-urls";

export interface AutonomousAiPolicy {
  enabled: boolean;
  autoExpiryAlerts: boolean;
  autoReplyClientChat: boolean;
  autoDataChangeAlerts: boolean;
  autoLicenseAndBillingAlerts: boolean;
  autoOnboardingAndProvisionAlerts: boolean;
  updatedAt: string;
}

export interface AutonomousPatrolReport {
  runId: string;
  triggerSource: "vercel_cron" | "dashboard_watchdog" | "manual_patrol" | "api_trigger";
  ranAt: string;
  policyEnabled: boolean;
  scannedTenants: number;
  scannedChanges: number;
  expiryAlertsDispatched: number;
  changeAlertsDispatched: number;
  welcomeDispatched: number;
  chatRepliesDispatched: number;
  industryActivated?: number;
  industryBlocked?: number;
  totalDispatched: number;
  sentApiCount: number;
  queuedDeeplinkCount: number;
  skippedAlreadySent: number;
  skippedNoPhone: number;
  gatewayMode: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink";
  logs: ClientWhatsappNotificationLog[];
}

export interface AutonomousTenantSnapshot {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  city?: string;
  editionId: EditionId;
  licenseStatus: "free_umkm" | "trial" | "active" | "grace_period" | "expired" | "suspended";
  trialEndsAt?: string | null;
  licenseKey?: string | null;
  createdAt?: string;
}

export const DEFAULT_AUTONOMOUS_AI_POLICY: AutonomousAiPolicy = {
  enabled: true,
  autoExpiryAlerts: true,
  autoReplyClientChat: true,
  autoDataChangeAlerts: true,
  autoLicenseAndBillingAlerts: true,
  autoOnboardingAndProvisionAlerts: true,
  updatedAt: new Date(0).toISOString(),
};

const gAuto = globalThis as unknown as {
  __publisherAutonomousPolicy?: AutonomousAiPolicy;
  __publisherAutonomousDedupeKeys?: Set<string>;
  __publisherAutonomousLastPatrol?: AutonomousPatrolReport | null;
  __publisherAutonomousHydratedAt?: number;
};

function getClientApiBaseUrl(): string {
  return (
    process.env.WACRM_CLIENT_API_URL?.trim() ||
    WACRM_APP_URL
  ).replace(/\/$/, "");
}

function getSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") return configured && configured !== insecureDefault ? configured : "";
  return configured || insecureDefault;
}

export function getAutonomousPolicy(): AutonomousAiPolicy {
  if (!gAuto.__publisherAutonomousPolicy) {
    gAuto.__publisherAutonomousPolicy = {
      ...DEFAULT_AUTONOMOUS_AI_POLICY,
      updatedAt: new Date().toISOString(),
    };
  }
  return gAuto.__publisherAutonomousPolicy;
}

export function updateAutonomousPolicy(
  patch: Partial<AutonomousAiPolicy>,
): AutonomousAiPolicy {
  const next: AutonomousAiPolicy = {
    ...getAutonomousPolicy(),
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  gAuto.__publisherAutonomousPolicy = next;
  if (typeof patch.autoReplyClientChat === "boolean" || typeof patch.enabled === "boolean") {
    setGlobalClientAutoReplyEnabled(next.enabled && next.autoReplyClientChat);
  }
  return next;
}

export function getAutonomousDedupeSet(): Set<string> {
  if (!gAuto.__publisherAutonomousDedupeKeys) {
    gAuto.__publisherAutonomousDedupeKeys = new Set<string>();
  }
  return gAuto.__publisherAutonomousDedupeKeys;
}

export function getLastAutonomousPatrol(): AutonomousPatrolReport | null {
  return gAuto.__publisherAutonomousLastPatrol ?? null;
}

export function resetAutonomousMemoryForTests(): void {
  gAuto.__publisherAutonomousPolicy = {
    ...DEFAULT_AUTONOMOUS_AI_POLICY,
    updatedAt: new Date().toISOString(),
  };
  gAuto.__publisherAutonomousDedupeKeys = new Set<string>();
  gAuto.__publisherAutonomousLastPatrol = null;
  gAuto.__publisherAutonomousHydratedAt = 0;
  setGlobalClientAutoReplyEnabled(true);
}

/**
 * Hydrates dedupe keys, durable WA notification logs, and policy from Neon PostgreSQL
 * so Vercel serverless cold starts NEVER double-send the same WhatsApp notification.
 */
export async function hydrateAutonomousStateFromNeon(options?: {
  force?: boolean;
  fetcher?: typeof fetch;
}): Promise<{ hydrated: boolean; dedupeCount: number }> {
  const now = Date.now();
  if (!options?.force && gAuto.__publisherAutonomousHydratedAt && now - gAuto.__publisherAutonomousHydratedAt < 25_000) {
    return { hydrated: true, dedupeCount: getAutonomousDedupeSet().size };
  }
  const fetcher = options?.fetcher ?? fetch;
  try {
    const res = await fetcher(`${getClientApiBaseUrl()}/api/publisher/autonomous-logs`, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { hydrated: false, dedupeCount: getAutonomousDedupeSet().size };
    const data = (await res.json()) as {
      ok?: boolean;
      logs?: ClientWhatsappNotificationLog[];
      dedupeKeys?: string[];
      config?: Partial<AutonomousAiPolicy> & { lastPatrol?: AutonomousPatrolReport | null };
    };
    const dedupeSet = getAutonomousDedupeSet();
    if (Array.isArray(data.dedupeKeys)) {
      for (const key of data.dedupeKeys) {
        if (key) dedupeSet.add(key);
      }
    }
    if (Array.isArray(data.logs) && data.logs.length > 0) {
      const store = getNotificationLogStore();
      const existingIds = new Set(store.map((l) => l.id));
      for (const remoteLog of data.logs) {
        if (remoteLog.dedupeKey) dedupeSet.add(remoteLog.dedupeKey);
        if (!existingIds.has(remoteLog.id)) {
          store.push(remoteLog);
          existingIds.add(remoteLog.id);
        }
        // Hydrate autonomous outbound logs into unified ClientChatThread stream across cold starts
        recordAutonomousOutboundToClientThread({
          messageId: `neon-log-${remoteLog.id}`,
          tenantId: remoteLog.tenantId,
          clientName: remoteLog.clientName,
          companyName: remoteLog.companyName,
          email: remoteLog.email,
          whatsapp: remoteLog.whatsapp,
          type: remoteLog.type,
          message: remoteLog.message,
          agentId: remoteLog.agentId,
          agentName: remoteLog.agentName,
          deliveredViaWhatsapp: remoteLog.deliveryStatus === "sent_api",
          timestamp: remoteLog.createdAt,
        });
      }
      store.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (store.length > 250) store.length = 250;
    }
    if (data.config && typeof data.config === "object") {
      const { lastPatrol, ...policyFields } = data.config;
      updateAutonomousPolicy(policyFields);
      if (lastPatrol && !gAuto.__publisherAutonomousLastPatrol) {
        gAuto.__publisherAutonomousLastPatrol = lastPatrol;
      }
    }
    gAuto.__publisherAutonomousHydratedAt = now;
    return { hydrated: true, dedupeCount: dedupeSet.size };
  } catch {
    return { hydrated: false, dedupeCount: getAutonomousDedupeSet().size };
  }
}

async function persistAutonomousLogToNeon(
  log: ClientWhatsappNotificationLog,
  triggerSource: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  try {
    await fetcher(`${getClientApiBaseUrl()}/api/publisher/autonomous-logs`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({
        mode: "log",
        log: {
          ...log,
          triggerSource,
          autonomous: true,
        },
      }),
      signal: AbortSignal.timeout(4500),
    });
  } catch {
    // Non-blocking best-effort durable audit sync
  }
}

export async function persistAutonomousPolicyToNeon(
  policy: AutonomousAiPolicy,
  lastPatrol?: AutonomousPatrolReport | null,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  try {
    await fetcher(`${getClientApiBaseUrl()}/api/publisher/autonomous-logs`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({
        mode: "config",
        config: {
          ...policy,
          lastPatrol: lastPatrol ?? getLastAutonomousPatrol(),
        },
      }),
      signal: AbortSignal.timeout(4500),
    });
  } catch {
    // Non-blocking best-effort sync
  }
}

export interface AutonomousDispatchOutcome {
  dispatched: boolean;
  skippedReason?: "policy_disabled" | "already_dispatched" | "missing_whatsapp";
  log?: ClientWhatsappNotificationLog;
}

/**
 * Core autonomous dispatcher used by ALL Publisher HQ webhooks, API mutations, and Cron sweeps.
 * Guarantees dedup protection, official Multi-Agent AI message formatting, automatic WhatsApp
 * API / deep-link delivery, and durable Neon logging.
 */
export async function autonomousDispatchClientWhatsapp(params: {
  tenantId: string;
  clientName: string;
  companyName: string;
  email: string;
  whatsapp: string;
  type: ClientNotificationType;
  editionId?: EditionId;
  licenseKey?: string | null;
  licenseStatus?: string;
  expiresAt?: string | null;
  daysRemaining?: number | null;
  changedFieldsSummary?: string;
  provisionedSectorName?: string;
  invoiceNumber?: string;
  amountIdr?: number;
  customNote?: string;
  dedupeKey: string;
  triggerSource: string;
  gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
  fetcher?: typeof fetch;
  skipNeonSync?: boolean;
}): Promise<AutonomousDispatchOutcome> {
  const policy = getAutonomousPolicy();
  if (!policy.enabled) {
    return { dispatched: false, skippedReason: "policy_disabled" };
  }
  if (params.type === "license_expiry_warning" && !policy.autoExpiryAlerts) {
    return { dispatched: false, skippedReason: "policy_disabled" };
  }
  if (params.type === "profile_data_change" && !policy.autoDataChangeAlerts) {
    return { dispatched: false, skippedReason: "policy_disabled" };
  }
  if (
    (params.type === "license_status_change" || params.type === "billing_invoice_notice") &&
    !policy.autoLicenseAndBillingAlerts
  ) {
    return { dispatched: false, skippedReason: "policy_disabled" };
  }
  if (
    (params.type === "client_rights_welcome" || params.type === "industry_pack_provisioned") &&
    !policy.autoOnboardingAndProvisionAlerts
  ) {
    return { dispatched: false, skippedReason: "policy_disabled" };
  }

  const normalizedPhone = normalizeWhatsappNumber(params.whatsapp || "");
  if (!normalizedPhone || normalizedPhone.length < 9) {
    return { dispatched: false, skippedReason: "missing_whatsapp" };
  }

  const dedupeSet = getAutonomousDedupeSet();
  const inMemoryDuplicate =
    dedupeSet.has(params.dedupeKey) ||
    getNotificationLogStore().some((item) => item.dedupeKey === params.dedupeKey);
  if (inMemoryDuplicate) {
    return { dispatched: false, skippedReason: "already_dispatched" };
  }

  const composed = composeClientRightsWhatsappMessage({
    type: params.type,
    clientName: params.clientName,
    companyName: params.companyName,
    editionId: params.editionId,
    licenseKey: params.licenseKey,
    licenseStatus: params.licenseStatus,
    expiresAt: params.expiresAt,
    daysRemaining: params.daysRemaining,
    changedFieldsSummary: params.changedFieldsSummary,
    provisionedSectorName: params.provisionedSectorName,
    invoiceNumber: params.invoiceNumber,
    amountIdr: params.amountIdr,
    customNote: params.customNote,
  });

  const sendResult = await dispatchWhatsappTextServer({
    to: normalizedPhone,
    text: composed.message,
    gatewayOverride: params.gatewayOverride,
    fetcher: params.fetcher,
  });

  const logEntry = recordServerNotificationLog({
    tenantId: params.tenantId,
    clientName: params.clientName,
    companyName: params.companyName,
    email: params.email,
    whatsapp: normalizedPhone,
    type: params.type,
    title: composed.title,
    message: composed.message,
    agentId: composed.agentId,
    agentName: composed.agentName,
    result: sendResult,
    dedupeKey: params.dedupeKey,
  });

  dedupeSet.add(params.dedupeKey);

  if (!params.skipNeonSync) {
    await persistAutonomousLogToNeon(logEntry, params.triggerSource, params.fetcher);
  }

  return { dispatched: true, log: logEntry };
}

/**
 * Autonomous Hook 1 — Fires immediately when a new WACRM client registers (`POST /api/tenants`).
 */
export async function handleAutonomousTenantRegistered(
  tenant: AutonomousTenantSnapshot,
  options?: {
    gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
    fetcher?: typeof fetch;
    skipNeonSync?: boolean;
  },
): Promise<AutonomousDispatchOutcome> {
  return autonomousDispatchClientWhatsapp({
    tenantId: tenant.id,
    clientName: tenant.fullName,
    companyName: tenant.businessName,
    email: tenant.email,
    whatsapp: tenant.phone,
    type: "client_rights_welcome",
    editionId: tenant.editionId,
    licenseKey: tenant.licenseKey,
    licenseStatus: tenant.licenseStatus,
    expiresAt: tenant.trialEndsAt,
    dedupeKey: `auto-welcome:${tenant.id}`,
    triggerSource: "webhook_tenant_registered",
    gatewayOverride: options?.gatewayOverride,
    fetcher: options?.fetcher,
    skipNeonSync: options?.skipNeonSync,
  });
}

/**
 * Autonomous Hook 2 — Fires immediately when a client's license/edition/expiry/status is updated (`PATCH /api/tenants`).
 */
export async function handleAutonomousLicenseChanged(
  params: {
    tenantId?: string;
    email?: string;
    clientName?: string;
    companyName?: string;
    whatsapp?: string;
    editionId: EditionId;
    licenseStatus: string;
    licenseKey?: string | null;
    expiresAt?: string | null;
    customNote?: string;
  },
  options?: {
    gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
    fetcher?: typeof fetch;
    skipNeonSync?: boolean;
  },
): Promise<AutonomousDispatchOutcome> {
  let whatsapp = params.whatsapp || "";
  let clientName = params.clientName || "";
  let companyName = params.companyName || "";
  let tenantId = params.tenantId || "";
  let email = params.email || "";

  if (!whatsapp) {
    const live = await lookupLiveClientContext({
      tenantId: params.tenantId,
      email: params.email,
    });
    if (live) {
      whatsapp = live.whatsapp || "";
      clientName = clientName || live.clientName || "Klien WACRM";
      companyName = companyName || live.companyName || "Workspace WACRM";
      tenantId = tenantId || live.tenantId || email || "tenant";
      email = email || live.email || "";
    }
  }

  const dayKey = new Date().toISOString().slice(0, 10);
  const keyStamp = `${params.editionId}:${params.licenseStatus}:${params.licenseKey || "none"}:${(params.expiresAt || "").slice(0, 10)}:${dayKey}`;

  return autonomousDispatchClientWhatsapp({
    tenantId: tenantId || email || "tenant",
    clientName: clientName || "Pemilik Bisnis",
    companyName: companyName || "Workspace WACRM",
    email,
    whatsapp,
    type: "license_status_change",
    editionId: params.editionId,
    licenseKey: params.licenseKey ?? null,
    licenseStatus: params.licenseStatus,
    expiresAt: params.expiresAt ?? null,
    customNote: params.customNote,
    dedupeKey: `auto-license:${tenantId || email}:${keyStamp}`,
    triggerSource: "api_license_updated",
    gatewayOverride: options?.gatewayOverride,
    fetcher: options?.fetcher,
    skipNeonSync: options?.skipNeonSync,
  });
}

/**
 * Autonomous Hook 3 — Fires immediately when a client updates profile/domicile/industry data (`POST/PATCH /api/tenant-changes`).
 */
export async function handleAutonomousCustomerDataChanged(
  change: CustomerChangeLogRecord,
  options?: {
    whatsapp?: string;
    clientName?: string;
    gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
    fetcher?: typeof fetch;
    skipNeonSync?: boolean;
  },
): Promise<AutonomousDispatchOutcome> {
  let whatsapp = options?.whatsapp || "";
  let clientName = options?.clientName || "";
  let companyName = change.businessName || "";
  let editionId: EditionId | undefined;

  if (!whatsapp) {
    const live = await lookupLiveClientContext({
      tenantId: change.tenantId,
      email: change.tenantEmail,
    });
    if (live) {
      whatsapp = live.whatsapp || "";
      clientName = clientName || live.clientName || "Pemilik Bisnis";
      companyName = companyName || live.companyName || "Workspace WACRM";
      editionId = live.editionId;
    }
  }

  const fieldsSummary =
    change.changedFields.length > 0
      ? change.changedFields
          .map((f) => `• ${f.label}: "${f.before || "-"}" → "${f.after || "-"}"`)
          .join("\n")
      : change.summary || `Perubahan tipe ${change.changeType} berhasil disinkronkan.`;

  return autonomousDispatchClientWhatsapp({
    tenantId: change.tenantId || change.tenantEmail,
    clientName: clientName || "Pemilik Bisnis",
    companyName: companyName || "Workspace WACRM",
    email: change.tenantEmail,
    whatsapp,
    type: "profile_data_change",
    editionId,
    changedFieldsSummary: fieldsSummary,
    dedupeKey: `auto-change:${change.id}`,
    triggerSource: "webhook_customer_data_change",
    gatewayOverride: options?.gatewayOverride,
    fetcher: options?.fetcher,
    skipNeonSync: options?.skipNeonSync,
  });
}

/**
 * Autonomous Hook 4 — Fires immediately when a 12x54 industry template pack is provisioned (`POST /api/industry-provisioning`).
 */
export async function handleAutonomousIndustryProvisioned(
  record: TenantIndustryProvisionRecord,
  options?: {
    whatsapp?: string;
    clientName?: string;
    gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
    fetcher?: typeof fetch;
    skipNeonSync?: boolean;
  },
): Promise<AutonomousDispatchOutcome> {
  let whatsapp = options?.whatsapp || "";
  let clientName = options?.clientName || "";

  if (!whatsapp) {
    const live = await lookupLiveClientContext({
      tenantId: record.tenantId,
      email: record.tenantEmail,
    });
    if (live) {
      whatsapp = live.whatsapp || "";
      clientName = clientName || live.clientName || "Pemilik Bisnis";
    }
  }

  return autonomousDispatchClientWhatsapp({
    tenantId: record.tenantId,
    clientName: clientName || "Pemilik Bisnis",
    companyName: record.companyName,
    email: record.tenantEmail,
    whatsapp,
    type: "industry_pack_provisioned",
    editionId: record.editionId,
    licenseKey: record.licenseKey || null,
    provisionedSectorName: record.subSectorName
      ? `${record.templateName} — ${record.subSectorName}`
      : record.templateName,
    customNote:
      record.includedTools.length > 0
        ? `Piranti aktif otomatis: ${record.includedTools.slice(0, 5).join(", ")}.`
        : undefined,
    dedupeKey: `auto-provision:${record.id}`,
    triggerSource: "api_industry_provisioned",
    gatewayOverride: options?.gatewayOverride,
    fetcher: options?.fetcher,
    skipNeonSync: options?.skipNeonSync,
  });
}

function computeDaysUntilExpiry(expiresAt: string, nowMs: number): number | null {
  const ts = Date.parse(expiresAt);
  if (Number.isNaN(ts)) return null;
  return Math.ceil((ts - nowMs) / (1000 * 60 * 60 * 24));
}

async function fetchLiveTenantsForPatrol(
  fetcher: typeof fetch,
): Promise<AutonomousTenantSnapshot[]> {
  try {
    const res = await fetcher(`${getClientApiBaseUrl()}/api/publisher/tenants`, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { tenants?: AutonomousTenantSnapshot[] };
    return Array.isArray(data.tenants) ? data.tenants : [];
  } catch {
    return [];
  }
}

async function fetchLiveChangesForPatrol(
  fetcher: typeof fetch,
): Promise<CustomerChangeLogRecord[]> {
  try {
    const res = await fetcher(`${getClientApiBaseUrl()}/api/publisher/tenant-changes?status=unread`, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { changes?: CustomerChangeLogRecord[] };
    return Array.isArray(data.changes) ? data.changes : [];
  } catch {
    return [];
  }
}

/**
 * Full 24/7 Autonomous Multi-Agent AI Operations Patrol:
 * 1. Scans ALL live tenants for H-14 / H-7 / H-3 / H-1 / Hari-H / Expired dates -> auto-dispatches WA warning
 * 2. Scans ALL unread customer data changes -> auto-dispatches WA confirmation of exact changed fields
 * 3. Scans newly registered tenants (last 48h) -> auto-dispatches Official Welcome & Rights Guide to WA
 * 4. Scans inbound chat threads with unanswered client messages -> auto-replies via 5 Multi-Agent AI & WA
 */
export async function runAutonomousMultiAgentPatrol(options?: {
  triggerSource?: AutonomousPatrolReport["triggerSource"];
  gatewayOverride?: Partial<PublisherWhatsappGatewayConfig>;
  fetcher?: typeof fetch;
  nowIso?: string;
  tenantsOverride?: AutonomousTenantSnapshot[];
  changesOverride?: CustomerChangeLogRecord[];
  skipNeonSync?: boolean;
}): Promise<AutonomousPatrolReport> {
  const fetcher = options?.fetcher ?? fetch;
  const triggerSource = options?.triggerSource ?? "api_trigger";
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const todayKey = nowIso.slice(0, 10);
  const runId = `patrol-${nowMs}`;

  if (!options?.skipNeonSync) {
    await hydrateAutonomousStateFromNeon({ force: true, fetcher });
  }

  const policy = getAutonomousPolicy();
  const gateway = getActiveGatewayStatusSummary();

  if (!policy.enabled) {
    const report: AutonomousPatrolReport = {
      runId,
      triggerSource,
      ranAt: nowIso,
      policyEnabled: false,
      scannedTenants: 0,
      scannedChanges: 0,
      expiryAlertsDispatched: 0,
      changeAlertsDispatched: 0,
      welcomeDispatched: 0,
      chatRepliesDispatched: 0,
      industryActivated: 0,
      industryBlocked: 0,
      totalDispatched: 0,
      sentApiCount: 0,
      queuedDeeplinkCount: 0,
      skippedAlreadySent: 0,
      skippedNoPhone: 0,
      gatewayMode: gateway.activeMode,
      logs: [],
    };
    gAuto.__publisherAutonomousLastPatrol = report;
    return report;
  }

  const [tenants, unreadChanges] = await Promise.all([
    options?.tenantsOverride
      ? Promise.resolve(options.tenantsOverride)
      : fetchLiveTenantsForPatrol(fetcher),
    options?.changesOverride
      ? Promise.resolve(options.changesOverride)
      : fetchLiveChangesForPatrol(fetcher),
  ]);

  const tenantByEmail = new Map(tenants.map((t) => [t.email.toLowerCase(), t]));
  const tenantById = new Map(tenants.map((t) => [t.id, t]));

  const dispatchedLogs: ClientWhatsappNotificationLog[] = [];
  let expiryAlertsDispatched = 0;
  let changeAlertsDispatched = 0;
  let welcomeDispatched = 0;
  let chatRepliesDispatched = 0;
  let industryActivated = 0;
  let industryBlocked = 0;
  let skippedAlreadySent = 0;
  let skippedNoPhone = 0;

  // --- PILLAR 1: Autonomous License & Trial Expiry Sweeper (H-14, H-7, H-3, H-1, Hari-H, Expired) ---
  if (policy.autoExpiryAlerts) {
    for (const tenant of tenants) {
      if (tenant.licenseStatus === "free_umkm" && tenant.editionId === "starter" && !tenant.licenseKey) {
        continue;
      }
      if (!tenant.trialEndsAt) continue;
      const daysRemaining = computeDaysUntilExpiry(tenant.trialEndsAt, nowMs);
      if (daysRemaining === null) continue;
      // Trigger alerts for H-14 through Expired up to -30 days past due
      if (daysRemaining > 14 || daysRemaining < -30) continue;

      const outcome = await autonomousDispatchClientWhatsapp({
        tenantId: tenant.id,
        clientName: tenant.fullName,
        companyName: tenant.businessName,
        email: tenant.email,
        whatsapp: tenant.phone,
        type: "license_expiry_warning",
        editionId: tenant.editionId,
        licenseKey: tenant.licenseKey,
        licenseStatus: tenant.licenseStatus,
        expiresAt: tenant.trialEndsAt,
        daysRemaining,
        dedupeKey: `auto-expiry:${tenant.id}:${daysRemaining}:${todayKey}`,
        triggerSource,
        gatewayOverride: options?.gatewayOverride,
        fetcher,
        skipNeonSync: options?.skipNeonSync,
      });

      if (outcome.dispatched && outcome.log) {
        expiryAlertsDispatched += 1;
        dispatchedLogs.push(outcome.log);
      } else if (outcome.skippedReason === "already_dispatched") {
        skippedAlreadySent += 1;
      } else if (outcome.skippedReason === "missing_whatsapp") {
        skippedNoPhone += 1;
      }
    }
  }

  // --- PILLAR 2: Autonomous Unread Customer Data Change Notifications ---
  if (policy.autoDataChangeAlerts) {
    const cutoffMs = nowMs - 72 * 60 * 60 * 1000;
    for (const change of unreadChanges) {
      const createdMs = Date.parse(change.createdAt);
      if (!Number.isNaN(createdMs) && createdMs < cutoffMs) continue;
      const matchedTenant =
        tenantById.get(change.tenantId) || tenantByEmail.get(change.tenantEmail.toLowerCase());
      const outcome = await handleAutonomousCustomerDataChanged(change, {
        whatsapp: matchedTenant?.phone,
        clientName: matchedTenant?.fullName,
        gatewayOverride: options?.gatewayOverride,
        fetcher,
        skipNeonSync: options?.skipNeonSync,
      });
      if (outcome.dispatched && outcome.log) {
        changeAlertsDispatched += 1;
        dispatchedLogs.push(outcome.log);
      } else if (outcome.skippedReason === "already_dispatched") {
        skippedAlreadySent += 1;
      } else if (outcome.skippedReason === "missing_whatsapp") {
        skippedNoPhone += 1;
      }
    }
  }

  // --- PILLAR 2b: Autonomous Industry (Bidang Usaha) Activation Agent ---
  // Verified requests are activated by the agent itself; blocked ones are reported with reasons.
  for (const change of unreadChanges) {
    if (!getRequestedIndustryCode(change)) continue;
    const result = await activateIndustryRequest({
      changeId: change.id,
      email: change.tenantEmail,
      actor: AUTONOMOUS_INDUSTRY_ACTOR,
      fetcher,
    });
    if (result.ok) industryActivated += 1;
    else if (result.status !== 409 || !result.reasons.includes("already_activated")) industryBlocked += 1;
  }

  // --- PILLAR 3: Autonomous New Client Welcome & Rights Guide (Last 48h) ---
  if (policy.autoOnboardingAndProvisionAlerts) {
    const welcomeCutoffMs = nowMs - 48 * 60 * 60 * 1000;
    for (const tenant of tenants) {
      if (!tenant.createdAt) continue;
      const createdMs = Date.parse(tenant.createdAt);
      if (Number.isNaN(createdMs) || createdMs < welcomeCutoffMs) continue;
      const outcome = await handleAutonomousTenantRegistered(tenant, {
        gatewayOverride: options?.gatewayOverride,
        fetcher,
        skipNeonSync: options?.skipNeonSync,
      });
      if (outcome.dispatched && outcome.log) {
        welcomeDispatched += 1;
        dispatchedLogs.push(outcome.log);
      } else if (outcome.skippedReason === "already_dispatched") {
        skippedAlreadySent += 1;
      } else if (outcome.skippedReason === "missing_whatsapp") {
        skippedNoPhone += 1;
      }
    }
  }

  // --- PILLAR 4: Autonomous Unanswered Inbound Client Chat Recovery ---
  const PROACTIVE_NOTIFICATION_INTENTS = new Set<string>([
    "license_expiry_warning",
    "license_status_change",
    "profile_data_change",
    "industry_pack_provisioned",
    "billing_invoice_notice",
    "client_rights_welcome",
    "system_update_notice",
  ]);
  if (policy.autoReplyClientChat && isGlobalClientAutoReplyEnabled()) {
    const chatStore = getClientChatStore();
    for (const thread of chatStore.values()) {
      if (!thread.autoReplyEnabled) continue;
      // Find the latest inbound client message and verify whether a conversational AI/Admin reply
      // has already answered it (proactive outbound alerts do NOT count as answering a client question!).
      let lastClientIdx = -1;
      for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
        if (thread.messages[i]?.sender === "client") {
          lastClientIdx = i;
          break;
        }
      }
      if (lastClientIdx === -1) continue;
      const alreadyAnswered = thread.messages.slice(lastClientIdx + 1).some((m) => {
        if (m.sender === "publisher_admin") return true;
        if (m.sender === "ai_agent" && !PROACTIVE_NOTIFICATION_INTENTS.has(m.intent || "")) {
          return true;
        }
        return false;
      });
      if (alreadyAnswered) continue;
      const lastMsg = thread.messages[lastClientIdx];
      const chatRes = await processInboundClientChat({
        message: lastMsg.text,
        channel: thread.channel,
        tenantId: thread.tenantId,
        clientName: thread.clientName,
        companyName: thread.companyName,
        email: thread.email,
        whatsapp: thread.whatsapp,
        editionId: thread.editionId,
        licenseStatus: thread.licenseStatus,
        licenseKey: thread.licenseKey,
        expiresAt: thread.expiresAt,
        forceAutoReply: true,
        sendReplyToWhatsapp: Boolean(thread.whatsapp),
        gatewayOverride: options?.gatewayOverride,
        fetcher,
      });
      if (chatRes.aiReply) {
        chatRepliesDispatched += 1;
      }
    }
  }

  const report: AutonomousPatrolReport = {
    runId,
    triggerSource,
    ranAt: nowIso,
    policyEnabled: true,
    scannedTenants: tenants.length,
    scannedChanges: unreadChanges.length,
    expiryAlertsDispatched,
    changeAlertsDispatched,
    welcomeDispatched,
    chatRepliesDispatched,
    industryActivated,
    industryBlocked,
    totalDispatched: dispatchedLogs.length + chatRepliesDispatched,
    sentApiCount: dispatchedLogs.filter((l) => l.deliveryStatus === "sent_api").length,
    queuedDeeplinkCount: dispatchedLogs.filter((l) => l.deliveryStatus === "queued_deeplink").length,
    skippedAlreadySent,
    skippedNoPhone,
    gatewayMode: gateway.activeMode,
    logs: dispatchedLogs,
  };

  gAuto.__publisherAutonomousLastPatrol = report;

  if (!options?.skipNeonSync) {
    await persistAutonomousPolicyToNeon(policy, report, fetcher);
  }

  return report;
}
