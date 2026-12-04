"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  BookOpenCheck,
  Bot,
  Boxes,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Crown,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  LineChart,
  Lock,
  PieChart,
  RefreshCw,
  Settings,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  deleteLicenseInState,
  deleteTenantInState, pruneVanishedLiveTenantsInState,
  purgeDemoSampleTenantsInState,
} from "@/lib/publisher-crud";
import {
  buildInitialPublisherState,
  convertDealToClosedWonInState,
  issueLicenseInState,
  loadPublisherState,
  markInvoicePaidInState,
  mutateLicenseInState,
  payVendorPoInState,
  resetPublisherState,
  runMonthlyRevenueRecognitionInState,
  savePublisherState,
  type LicenseDurationMutationOptions,
} from "@/lib/publisher-store";
import type {
  BillingCycle,
  EditionId,
  PublisherCompanyProfile,
  PublisherEmployeeRecord,
  PublisherEmsState,
} from "@/lib/publisher-types";
import type {
  CommunityFeedbackItem,
  PublisherIntelligenceReport,
} from "@/lib/intelligence-types";
import {
  buildDefaultPublisherAiAgents,
  type PublisherAiAgentConfig,
  type PublisherWebsiteLead,
} from "@/lib/publisher-ai-agents";
import {
  buildNotificationLogEntry,
  composeClientRightsWhatsappMessage,
  computeDaysUntilExpiry,
  DEFAULT_WA_GATEWAY_CONFIG,
  generateWacrmClientMultiAgentReply,
  resolveClientLiveContextFromState,
  scanClientExpiryAlerts,
  type ClientChatThread,
  type ClientNotificationType,
  type ClientWhatsappNotificationLog,
  type PublisherWhatsappGatewayConfig,
} from "@/lib/publisher-client-ai-engine";
import {
  buildDefaultWebsiteLeads,
  deleteEmployeeInState,
  insertEmployeeInState,
  updateEmployeeInState,
} from "@/lib/publisher-crud";
import { PUBLISHER_EDITIONS } from "@/lib/license-engine";
import { OverviewView } from "./overview-view";
import { UsageVocView } from "./usage-voc-view";
import { EconomicRadarView } from "./economic-radar-view";
import { ForecastingView } from "./forecasting-view";
import { LicenseManagerView } from "./license-manager-view";
import { IndustryTemplatesView } from "./industry-templates-view";
import {
  buildProvisionRecordForTenant,
  loadPublisherProvisions,
  savePublisherProvisions,
  suggestIndustryTemplateForTenant,
} from "@/lib/industry-templates";
import { MasterDataView } from "./master-data-view";
import { PublisherCrmView } from "./publisher-crm-view";
import { PublisherErpView } from "./publisher-erp-view";
import { PublisherAccountingView } from "./publisher-accounting-view";
import { PublisherSettingsView } from "./publisher-settings-view";
import {
  DEFAULT_AUTONOMOUS_AI_POLICY,
  type AutonomousAiPolicy,
  type AutonomousPatrolReport,
} from "@/lib/publisher-autonomous-engine";
import { PublisherAiHubView, type AiHubSubModule } from "./publisher-ai-hub-view";
import { PublisherHrRbacView, type HrSubModule } from "./publisher-hr-rbac-view";
import { EmsRecordCommandBar } from "./ems-record-command-bar";
import { VillageEconomyView } from "./village-economy-view";
import { TenantChangesView } from "./tenant-changes-view";
import type { VillageMenuTabId } from "@/lib/village-economy-types";
import {
  applyCustomerChangeToPublisherState,
  getRequestedIndustryCode,
  detectTenantSyncDiffs,
  loadLocalCustomerChanges,
  mergeCustomerChanges,
  saveLocalCustomerChanges,
  type CustomerChangeLogRecord,
  type CustomerChangeReviewStatus,
} from "@/lib/tenant-change-engine";

type PublisherTabId =
  | "overview"
  | "ai_hub"
  | "master"
  | "licenses"
  | "industry_templates"
  | "crm"
  | "erp"
  | "accounting"
  | "hr_rbac"
  | "forecasting"
  | "usage_voc"
  | "economics"
  | "village_economy"
  | "settings";

interface EmsSubNav {
  id: string;
  label: string;
}

interface EmsNavModule {
  id: PublisherTabId;
  code: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  subModules?: EmsSubNav[];
}

const EMS_MODULES: EmsNavModule[] = [
  {
    id: "overview",
    code: "M01",
    label: "Executive Command",
    shortLabel: "Overview",
    icon: LayoutDashboard,
    subModules: [{ id: "kpi", label: "KPI, SWOT & Unit Economics" }],
  },
  {
    id: "ai_hub",
    code: "M02",
    label: "Multi-Agent AI (5 Agen)",
    shortLabel: "AI 5-Agen",
    icon: Bot,
    subModules: [
      { id: "client_chat", label: "Auto-Reply Chat Klien 24/7" },
      { id: "wa_notifications", label: "Notif WA Hak & Kadaluarsa Klien" },
      { id: "inbox_chat", label: "Inbox Prospek Website" },
      { id: "website_leads", label: "Lead Website & Follow-Up WA" },
      { id: "agent_config", label: "Konfigurasi 5 Agen AI" },
    ],
  },
  {
    id: "master",
    code: "M03",
    label: "Master Data (MDM)",
    shortLabel: "Master",
    icon: Database,
    subModules: [
      { id: "tenants", label: "Master Perusahaan Tenant" },
      { id: "change_logs", label: "Log Perubahan Data Pelanggan" },
      { id: "skus", label: "Master Produk SKU v5.3" },
      { id: "resellers", label: "Master Reseller Partner" },
      { id: "vendors", label: "Master Vendor Cloud & HW" },
      { id: "coa", label: "Master Bagan Akun (COA)" },
    ],
  },
  {
    id: "licenses",
    code: "M04",
    label: "License Management (LMS)",
    shortLabel: "Lisensi",
    icon: KeyRound,
    subModules: [{ id: "registry", label: "Terbit, Audit & Matriks v5.3" }],
  },
  {
    id: "industry_templates",
    code: "M04B",
    label: "Template Bidang Usaha & Piranti",
    shortLabel: "Template Usaha",
    icon: Layers,
    subModules: [{ id: "provisioning", label: "Katalog 12 Sektor & Provisioning" }],
  },
  {
    id: "crm",
    code: "M05",
    label: "CRM B2B & Pipeline",
    shortLabel: "CRM B2B",
    icon: Briefcase,
    subModules: [
      { id: "pipeline", label: "Pipeline Deal B2B" },
      { id: "tickets", label: "Tiket Support SLA Enterprise" },
    ],
  },
  {
    id: "erp",
    code: "M06",
    label: "ERP Billing & Procurement",
    shortLabel: "ERP",
    icon: Boxes,
    subModules: [
      { id: "billing", label: "Invoice Langganan (AR)" },
      { id: "procurement", label: "Purchase Order Vendor (AP)" },
      { id: "inventory", label: "Stok Hardware POS/Printer" },
    ],
  },
  {
    id: "accounting",
    code: "M07",
    label: "Akuntansi Korporat PSAK",
    shortLabel: "Akuntansi",
    icon: BookOpenCheck,
    subModules: [
      { id: "journals", label: "Jurnal Umum Double-Entry" },
      { id: "ledger", label: "Buku Besar (General Ledger)" },
      { id: "trial_balance", label: "Neraca Saldo (Trial Balance)" },
      { id: "income_statement", label: "Laba Rugi (P&L PSAK)" },
      { id: "balance_sheet", label: "Neraca (Balance Sheet)" },
      { id: "cash_flow", label: "Arus Kas (Cash Flow)" },
      { id: "tax", label: "Pajak PPN 11% & PPh" },
    ],
  },
  {
    id: "hr_rbac",
    code: "M08",
    label: "Human Capital & RBAC",
    shortLabel: "HR & RBAC",
    icon: Users,
    subModules: [
      { id: "directory_rbac", label: "Direktori Staf & Peran RBAC" },
      { id: "kpi_commission", label: "Target KPI & Beban Payroll" },
    ],
  },
  {
    id: "forecasting",
    code: "M09",
    label: "AI Revenue Forecasting",
    shortLabel: "Forecast",
    icon: LineChart,
  },
  {
    id: "usage_voc",
    code: "M10",
    label: "Telemetri & Voice of User",
    shortLabel: "Analitik",
    icon: PieChart,
  },
  {
    id: "economics",
    code: "M11",
    label: "Radar Ekonomi & Sensus UMKM",
    shortLabel: "Sensus & Ekonomi",
    icon: TrendingUp,
    subModules: [
      { id: "census_research", label: "Laporan Riset Pasar & Sensus BPS" },
      { id: "radar", label: "Radar Ekonomi & Tren Produk" },
    ],
  },
  {
    id: "village_economy",
    code: "M12",
    label: "Program Ekonomi Desa",
    shortLabel: "Desa Digital",
    icon: Landmark,
    subModules: [
      { id: "overview", label: "1. Ringkasan Eksekutif Desa" },
      { id: "commodities", label: "2. Produk & Komoditas Terlaris" },
      { id: "producers", label: "3. Produsen & UMKM Aktif" },
      { id: "workforce", label: "4. Tenaga Kerja & SDM Desa" },
      { id: "prospects", label: "5. Prospek & Rekomendasi KUR" },
      { id: "forecasting", label: "6. Forecasting 1–5 Thn (RPJMDes)" },
      { id: "activities", label: "7. Kegiatan & Ketahanan Pangan" },
      { id: "census_business", label: "8. Sensus M11 & Kalkulator RAB" },
    ],
  },
  {
    id: "settings",
    code: "M13",
    label: "Entitas, Integrasi & Installer",
    shortLabel: "Sistem",
    icon: Settings,
  },
];

const AI_LEADS_STORAGE_KEY = "wacrm_publisher_ai_leads_v53";
const AI_AGENTS_STORAGE_KEY = "wacrm_publisher_ai_agents_v53";
const CLIENT_CHAT_STORAGE_KEY = "wacrm_publisher_client_chat_threads_v53";
const WA_NOTIF_LOGS_STORAGE_KEY = "wacrm_publisher_wa_notif_logs_v53";
const WA_GATEWAY_STORAGE_KEY = "wacrm_publisher_wa_gateway_cfg_v53";

export function PublisherEmsApp() {
  const [tab, setTab] = useState<PublisherTabId>("overview");
  const [activeSub, setActiveSub] = useState<string>("kpi");
  const [expandedModule, setExpandedModule] = useState<PublisherTabId>("ai_hub");

  const [state, setState] = useState<PublisherEmsState>(() => buildInitialPublisherState());
  const [leads, setLeads] = useState<PublisherWebsiteLead[]>(() => buildDefaultWebsiteLeads());
  const [aiAgents, setAiAgents] = useState<PublisherAiAgentConfig[]>(() =>
    buildDefaultPublisherAiAgents(),
  );
  const [clientThreads, setClientThreads] = useState<ClientChatThread[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<ClientWhatsappNotificationLog[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PublisherWhatsappGatewayConfig>(
    DEFAULT_WA_GATEWAY_CONFIG,
  );
  const [serverGatewayMode, setServerGatewayMode] = useState<
    "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink"
  >("whatsapp_deeplink");
  const [autonomousPolicy, setAutonomousPolicy] = useState<AutonomousAiPolicy>(
    DEFAULT_AUTONOMOUS_AI_POLICY,
  );
  const [lastAutonomousPatrol, setLastAutonomousPatrol] = useState<AutonomousPatrolReport | null>(
    null,
  );
  const [runningAutonomousPatrol, setRunningAutonomousPatrol] = useState(false);
  const [syncingClientChat, setSyncingClientChat] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncingLeads, setSyncingLeads] = useState(false);
  const [customerChanges, setCustomerChanges] = useState<CustomerChangeLogRecord[]>([]);
  const [syncingChanges, setSyncingChanges] = useState(false);
  const [changeFilterEmail, setChangeFilterEmail] = useState("");
  const prevUnreadChangesRef = useRef<number | null>(null);
  const [intelligence, setIntelligence] = useState<PublisherIntelligenceReport | null>(null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [liveSyncInfo, setLiveSyncInfo] = useState<{ count: number; lastSyncedAt: string | null }>({
    count: 0,
    lastSyncedAt: null,
  });
  const [toast, setToast] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  const showToast = useCallback((text: string, tone: "success" | "error" = "success") => {
    setToast({ text, tone });
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4500);
  }, []);

  const updateState = useCallback((updater: (prev: PublisherEmsState) => PublisherEmsState) => {
    setState((prev) => {
      const next = updater(prev);
      savePublisherState(next);
      return next;
    });
  }, []);

  const persistLeads = useCallback((next: PublisherWebsiteLead[]) => {
    try {
      window.localStorage.setItem(AI_LEADS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistAgents = useCallback((next: PublisherAiAgentConfig[]) => {
    try {
      window.localStorage.setItem(AI_AGENTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistClientThreads = useCallback((next: ClientChatThread[]) => {
    try {
      window.localStorage.setItem(CLIENT_CHAT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistNotificationLogs = useCallback((next: ClientWhatsappNotificationLog[]) => {
    try {
      window.localStorage.setItem(WA_NOTIF_LOGS_STORAGE_KEY, JSON.stringify(next.slice(0, 200)));
    } catch {
      // ignore
    }
  }, []);

  const persistGatewayConfig = useCallback((next: PublisherWhatsappGatewayConfig) => {
    try {
      window.localStorage.setItem(WA_GATEWAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const syncClientChatAndNotifications = useCallback(
    async (silent = false) => {
      if (!silent) setSyncingClientChat(true);
      try {
        const [chatRes, notifRes] = await Promise.all([
          fetch("/api/client-chat", { cache: "no-store" }).catch(() => null),
          fetch("/api/whatsapp/dispatch", { cache: "no-store" }).catch(() => null),
        ]);
        if (chatRes?.ok) {
          const data = (await chatRes.json()) as {
            threads?: ClientChatThread[];
            gateway?: { activeMode?: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink" };
          };
          if (data.gateway?.activeMode) setServerGatewayMode(data.gateway.activeMode);
          if (Array.isArray(data.threads) && data.threads.length > 0) {
            setClientThreads((prev) => {
              const byKey = new Map(
                prev.map((t) => [(t.email || t.whatsapp || t.id).toLowerCase(), t]),
              );
              for (const remote of data.threads!) {
                const k = (remote.email || remote.whatsapp || remote.id).toLowerCase();
                const local = byKey.get(k);
                if (!local || remote.messages.length >= local.messages.length) {
                  byKey.set(k, remote);
                }
              }
              const merged = Array.from(byKey.values()).sort((a, b) =>
                b.updatedAt.localeCompare(a.updatedAt),
              );
              persistClientThreads(merged);
              return merged;
            });
          }
        }
        if (notifRes?.ok) {
          const data = (await notifRes.json()) as {
            logs?: ClientWhatsappNotificationLog[];
            autonomousPolicy?: AutonomousAiPolicy;
            lastPatrol?: AutonomousPatrolReport | null;
            gateway?: { activeMode?: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink" };
          };
          if (data.gateway?.activeMode) setServerGatewayMode(data.gateway.activeMode);
          if (data.autonomousPolicy) setAutonomousPolicy(data.autonomousPolicy);
          if (data.lastPatrol) setLastAutonomousPatrol(data.lastPatrol);
          if (Array.isArray(data.logs) && data.logs.length > 0) {
            setNotificationLogs((prev) => {
              const byId = new Map(prev.map((l) => [l.id, l]));
              for (const l of data.logs!) byId.set(l.id, l);
              const merged = Array.from(byId.values())
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 200);
              persistNotificationLogs(merged);
              return merged;
            });
          }
        }
        if (!silent) showToast("Chat Klien & Log Notifikasi WhatsApp berhasil disinkronkan.");
      } finally {
        if (!silent) setSyncingClientChat(false);
      }
    },
    [persistClientThreads, persistNotificationLogs, showToast],
  );

  const runAutonomousPatrol = useCallback(
    async (
      silent = true,
      triggerSource: "dashboard_watchdog" | "manual_patrol" = "dashboard_watchdog",
    ) => {
      setRunningAutonomousPatrol(true);
      try {
        const res = await fetch("/api/cron/autonomous-ai", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            triggerSource,
            gatewayOverride: gatewayConfig,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            policy?: AutonomousAiPolicy;
            gateway?: { activeMode?: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink" };
            report?: AutonomousPatrolReport;
            logs?: ClientWhatsappNotificationLog[];
          };
          if (data.policy) setAutonomousPolicy(data.policy);
          if (data.gateway?.activeMode) setServerGatewayMode(data.gateway.activeMode);
          if (data.report) setLastAutonomousPatrol(data.report);
          if (Array.isArray(data.logs) && data.logs.length > 0) {
            setNotificationLogs((prev) => {
              const byId = new Map(prev.map((l) => [l.id, l]));
              for (const l of data.logs!) byId.set(l.id, l);
              const merged = Array.from(byId.values())
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 200);
              persistNotificationLogs(merged);
              return merged;
            });
          }
          if (!silent && data.report) {
            const r = data.report;
            showToast(
              r.totalDispatched > 0
                ? `Patroli Otonom Multi-Agent AI selesai: ${r.totalDispatched} tindakan WA (${r.expiryAlertsDispatched} kedaluwarsa, ${r.changeAlertsDispatched} perubahan data, ${r.welcomeDispatched} welcome, ${r.chatRepliesDispatched} auto-reply).`
                : `Patroli Otonom Multi-Agent AI selesai: ${r.scannedTenants} tenant & ${r.scannedChanges} perubahan terpantau aman (0 antrean baru).`,
            );
          }
        }
      } catch {
        if (!silent) showToast("Gagal menjalankan Patroli Otonom Multi-Agent AI.", "error");
      } finally {
        setRunningAutonomousPatrol(false);
      }
    },
    [gatewayConfig, persistNotificationLogs, showToast],
  );

  const handleUpdateAutonomousPolicy = useCallback(
    async (patch: Partial<AutonomousAiPolicy>) => {
      setAutonomousPolicy((prev) => ({
        ...prev,
        ...patch,
        updatedAt: new Date().toISOString(),
      }));
      try {
        const res = await fetch("/api/cron/autonomous-ai", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = (await res.json()) as { policy?: AutonomousAiPolicy };
          if (data.policy) setAutonomousPolicy(data.policy);
        }
        showToast("Kebijakan Otonom Multi-Agent AI 24/7 berhasil diperbarui & disinkronkan ke Neon.");
      } catch {
        showToast("Kebijakan otonom disimpan lokal (sinkronisasi server tertunda).", "error");
      }
    },
    [showToast],
  );

  const handleUpdateGatewayConfig = useCallback(
    (patch: Partial<PublisherWhatsappGatewayConfig>) => {
      setGatewayConfig((prev) => {
        const next = { ...prev, ...patch };
        persistGatewayConfig(next);
        if (patch.autoReplyInboundEnabled !== undefined) {
          void fetch("/api/client-chat", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              action: "toggle_global_auto_reply",
              enabled: patch.autoReplyInboundEnabled,
            }),
          }).catch(() => undefined);
        }
        return next;
      });
      showToast("Pengaturan Multi-Agent Auto-Reply & WhatsApp Gateway disimpan.");
    },
    [persistGatewayConfig, showToast],
  );

  const handleDispatchWhatsappNotification = useCallback(
    async (params: {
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
      customMessageOverride?: string;
      dedupeKey?: string;
      openDeeplinkIfNeeded?: boolean;
      silent?: boolean;
    }): Promise<ClientWhatsappNotificationLog | null> => {
      try {
        const res = await fetch("/api/whatsapp/dispatch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                tenantId: params.tenantId,
                clientName: params.clientName,
                companyName: params.companyName,
                email: params.email,
                whatsapp: params.whatsapp,
                type: params.type,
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
                customMessageOverride: params.customMessageOverride,
                dedupeKey: params.dedupeKey,
              },
            ],
            gatewayOverride: gatewayConfig,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { logs?: ClientWhatsappNotificationLog[] };
          const entry = data.logs?.[0] ?? null;
          if (entry) {
            setNotificationLogs((prev) => {
              const next = [entry, ...prev].slice(0, 200);
              persistNotificationLogs(next);
              return next;
            });
            if (
              params.openDeeplinkIfNeeded &&
              entry.deliveryStatus === "queued_deeplink" &&
              typeof window !== "undefined"
            ) {
              window.open(entry.whatsappUrl, "_blank", "noopener,noreferrer");
            }
            if (!params.silent) {
              showToast(
                entry.deliveryStatus === "sent_api"
                  ? `Pemberitahuan WA otomatis terkirim via ${entry.deliveryMode} ke ${params.companyName}!`
                  : `Pesan WA resmi dari ${entry.agentName} siap dikirim ke ${params.companyName} (tercatat di Audit Log).`,
              );
            }
            return entry;
          }
        }
      } catch {
        // Fallback local audit log if offline
      }
      const composed = composeClientRightsWhatsappMessage(params);
      const fallbackEntry = buildNotificationLogEntry({
        tenantId: params.tenantId,
        clientName: params.clientName,
        companyName: params.companyName,
        email: params.email,
        whatsapp: params.whatsapp,
        type: params.type,
        title: composed.title,
        message: params.customMessageOverride?.trim() || composed.message,
        agentId: composed.agentId,
        agentName: composed.agentName,
        deliveryMode: "whatsapp_deeplink",
        deliveryStatus: "queued_deeplink",
        dedupeKey: params.dedupeKey,
      });
      setNotificationLogs((prev) => {
        const next = [fallbackEntry, ...prev].slice(0, 200);
        persistNotificationLogs(next);
        return next;
      });
      if (params.openDeeplinkIfNeeded && typeof window !== "undefined") {
        window.open(fallbackEntry.whatsappUrl, "_blank", "noopener,noreferrer");
      }
      if (!params.silent) {
        showToast(`Pemberitahuan WA (${composed.agentName}) dicatat & siap kirim ke ${params.companyName}.`);
      }
      return fallbackEntry;
    },
    [gatewayConfig, persistNotificationLogs, showToast],
  );

  const handleDispatchBatchExpiryAlerts = useCallback(async () => {
    const alerts = scanClientExpiryAlerts(state.tenants, state.licenses, notificationLogs);
    const withPhone = alerts.filter((a) => a.whatsapp && a.whatsapp.replace(/\D/g, "").length >= 8);
    if (withPhone.length === 0) {
      showToast("Tidak ada klien dengan nomor WA valid yang membutuhkan pengingat kadaluarsa hari ini.", "error");
      return;
    }
    try {
      const res = await fetch("/api/whatsapp/dispatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: withPhone.map((a) => ({
            tenantId: a.tenantId,
            clientName: a.clientName,
            companyName: a.companyName,
            email: a.email,
            whatsapp: a.whatsapp,
            type: "license_expiry_warning",
            editionId: a.editionId,
            licenseKey: a.licenseKey,
            licenseStatus: a.licenseStatus,
            expiresAt: a.expiresAt,
            daysRemaining: a.daysRemaining,
            dedupeKey: a.dedupeKey,
          })),
          gatewayOverride: gatewayConfig,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          dispatchedCount: number;
          sentApiCount: number;
          queuedDeeplinkCount: number;
          logs: ClientWhatsappNotificationLog[];
        };
        setNotificationLogs((prev) => {
          const next = [...(data.logs ?? []), ...prev].slice(0, 200);
          persistNotificationLogs(next);
          return next;
        });
        showToast(
          `Batch Damar AI selesai untuk ${data.dispatchedCount} klien (${data.sentApiCount} terkirim via API, ${data.queuedDeeplinkCount} siap klik di Log WA).`,
        );
      }
    } catch {
      showToast("Gagal memproses batch notifikasi WA.", "error");
    }
  }, [gatewayConfig, notificationLogs, persistNotificationLogs, showToast, state.licenses, state.tenants]);

  const handleSendClientChat = useCallback(
    async (params: {
      mode: "client_sim" | "admin_reply" | "ai_regenerate";
      threadKey: string;
      tenantId?: string;
      clientName: string;
      companyName: string;
      email: string;
      whatsapp: string;
      message: string;
      sendToWhatsapp?: boolean;
    }) => {
      const now = new Date().toISOString();
      const liveCtx = resolveClientLiveContextFromState(
        state.tenants,
        state.licenses,
        state.invoices,
        { tenantId: params.tenantId, email: params.email, whatsapp: params.whatsapp },
      );

      if (params.mode === "admin_reply") {
        setClientThreads((prev) => {
          const keyLower = (params.email || params.whatsapp || params.threadKey).toLowerCase();
          const existing = prev.find(
            (t) =>
              t.id === params.threadKey ||
              (t.email || t.whatsapp || t.id).toLowerCase() === keyLower,
          );
          const msgObj = {
            id: `cmsg-${Date.now()}-adm`,
            sender: "publisher_admin" as const,
            direction: "outbound_admin" as const,
            agentName: "Admin Publisher HQ (Keputusan Kredensial)",
            text: params.message,
            timestamp: now,
          };
          const updated: ClientChatThread = existing
            ? {
                ...existing,
                status: "ai_handled",
                escalationCategory: null,
                escalationReason: null,
                autoReplyEnabled: true,
                unreadCount: 0,
                lastAgentName: "Keputusan Admin Selesai · AI Otonom Aktif",
                updatedAt: now,
                messages: [...existing.messages, msgObj],
              }
            : {
                id: params.threadKey,
                tenantId: params.tenantId,
                clientName: params.clientName,
                companyName: params.companyName,
                email: params.email,
                whatsapp: params.whatsapp,
                editionId: liveCtx?.editionId ?? "starter",
                licenseStatus: liveCtx?.licenseStatus ?? "active",
                licenseKey: liveCtx?.licenseKey ?? null,
                expiresAt: liveCtx?.expiresAt ?? null,
                channel: "publisher_hq",
                autoReplyEnabled: true,
                status: "ai_handled",
                escalationCategory: null,
                escalationReason: null,
                unreadCount: 0,
                lastAgentName: "Admin Publisher HQ",
                messages: [msgObj],
                createdAt: now,
                updatedAt: now,
              };
          const next = [updated, ...prev.filter((t) => t.id !== updated.id)];
          persistClientThreads(next);
          return next;
        });
        void fetch("/api/client-chat", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "approve_credential_decision",
            threadId: params.threadKey,
            email: params.email,
            message: params.message,
            sendToWhatsapp: params.sendToWhatsapp !== false,
            gatewayOverride: gatewayConfig,
          }),
        }).catch(() => undefined);
        showToast(
          `Keputusan Admin dikirim ke ${params.companyName} — Mode Auto-Reply Otonom 24/7 kembali aktif penuh.`,
        );
        return;
      }

      // Client inbound message -> Multi-Agent AI auto-reply (server + immediate local state)
      try {
        const res = await fetch("/api/client-chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: params.message,
            channel: "publisher_hq",
            tenantId: params.tenantId,
            clientName: params.clientName,
            companyName: params.companyName,
            email: params.email,
            whatsapp: params.whatsapp,
            editionId: liveCtx?.editionId,
            licenseStatus: liveCtx?.licenseStatus,
            licenseKey: liveCtx?.licenseKey,
            expiresAt: liveCtx?.expiresAt,
            forceAutoReply: gatewayConfig.autoReplyInboundEnabled,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { thread?: ClientChatThread };
          if (data.thread) {
            setClientThreads((prev) => {
              const k = (data.thread!.email || data.thread!.whatsapp || data.thread!.id).toLowerCase();
              const next = [
                data.thread!,
                ...prev.filter(
                  (t) =>
                    t.id !== data.thread!.id &&
                    (t.email || t.whatsapp || t.id).toLowerCase() !== k,
                ),
              ];
              persistClientThreads(next);
              return next;
            });
            return;
          }
        }
      } catch {
        // Fallback to instant local Multi-Agent AI engine below
      }

      const ai = generateWacrmClientMultiAgentReply(params.message, liveCtx, aiAgents);
      setClientThreads((prev) => {
        const keyLower = (params.email || params.whatsapp || params.threadKey).toLowerCase();
        const existing = prev.find(
          (t) =>
            t.id === params.threadKey ||
            (t.email || t.whatsapp || t.id).toLowerCase() === keyLower,
        );
        const newMsgs = [
          {
            id: `cmsg-${Date.now()}-u`,
            sender: "client" as const,
            direction: "inbound" as const,
            text: params.message,
            timestamp: now,
          },
          ...(gatewayConfig.autoReplyInboundEnabled
            ? [
                {
                  id: `cmsg-${Date.now()}-ai`,
                  sender: "ai_agent" as const,
                  direction: "outbound_autonomous" as const,
                  agentId: ai.agentId,
                  agentName: ai.agentName,
                  intent: ai.intent,
                  text: ai.reply,
                  timestamp: new Date().toISOString(),
                },
              ]
            : []),
        ];
        const updated: ClientChatThread = existing
          ? {
              ...existing,
              status: ai.needsHumanEscalation ? "needs_human" : "ai_handled",
              escalationCategory: ai.needsHumanEscalation ? (ai.escalationCategory ?? null) : null,
              escalationReason: ai.needsHumanEscalation ? (ai.escalationReason ?? null) : null,
              autonomousInboundCount: (existing.autonomousInboundCount ?? 0) + 1,
              lastAgentName: ai.agentName,
              updatedAt: now,
              messages: [...existing.messages, ...newMsgs],
            }
          : {
              id: params.threadKey,
              tenantId: params.tenantId,
              clientName: params.clientName,
              companyName: params.companyName,
              email: params.email,
              whatsapp: params.whatsapp,
              editionId: liveCtx?.editionId ?? "starter",
              licenseStatus: liveCtx?.licenseStatus ?? "active",
              licenseKey: liveCtx?.licenseKey ?? null,
              expiresAt: liveCtx?.expiresAt ?? null,
              channel: "publisher_hq",
              autoReplyEnabled: true,
              status: ai.needsHumanEscalation ? "needs_human" : "ai_handled",
              unreadCount: 0,
              lastAgentName: ai.agentName,
              messages: newMsgs,
              createdAt: now,
              updatedAt: now,
            };
        const next = [updated, ...prev.filter((t) => t.id !== updated.id)];
        persistClientThreads(next);
        return next;
      });
    },
    [
      aiAgents,
      gatewayConfig,
      persistClientThreads,
      showToast,
      state.invoices,
      state.licenses,
      state.tenants,
    ],
  );

  const handleToggleThreadAutoReply = useCallback(
    (threadId: string, enabled: boolean) => {
      setClientThreads((prev) => {
        const next = prev.map((t) => (t.id === threadId ? { ...t, autoReplyEnabled: enabled } : t));
        persistClientThreads(next);
        return next;
      });
      void fetch("/api/client-chat", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "toggle_thread_auto_reply", threadId, enabled }),
      }).catch(() => undefined);
      showToast(`Auto-Reply AI untuk thread ini ${enabled ? "diaktifkan" : "dijeda"}.`);
    },
    [persistClientThreads, showToast],
  );

  const selectModuleAndSub = useCallback((modId: PublisherTabId, subId?: string) => {
    setTab(modId);
    setExpandedModule(modId);
    const mod = EMS_MODULES.find((m) => m.id === modId);
    setActiveSub(subId ?? mod?.subModules?.[0]?.id ?? "main");
  }, []);

  const syncWebsiteLeads = useCallback(
    async (silent = false) => {
      setSyncingLeads(true);
      try {
        const res = await fetch("/api/leads", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { leads?: PublisherWebsiteLead[] };
        const remoteLeads = data.leads ?? [];
        if (remoteLeads.length > 0) {
          setLeads((prev) => {
            const byId = new Map<string, PublisherWebsiteLead>();
            for (const r of remoteLeads) byId.set(r.id, r);
            for (const p of prev) {
              if (!byId.has(p.id)) byId.set(p.id, p);
            }
            const merged = Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
            persistLeads(merged);
            return merged;
          });
        }
        if (!silent) {
          showToast(
            remoteLeads.length > 0
              ? `Sinkronisasi Multi-Agent AI sukses: ${remoteLeads.length} lead live dari Website Enterprise!`
              : "Konektor Lead Website aktif — siap menerima pendaftar otomatis 24/7.",
          );
        }
      } catch {
        if (!silent) {
          showToast("Gagal menarik lead live website — menggunakan cache lokal.", "error");
        }
      } finally {
        setSyncingLeads(false);
      }
    },
    [persistLeads, showToast],
  );

  const syncLiveRegistrations = useCallback(
    async (silent = false) => {
      setSyncingLive(true);
      try {
        const res = await fetch("/api/tenants", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          ok?: boolean;
          count?: number;
          syncedAt?: string;
          tenants?: Array<{
            id: string;
            fullName: string;
            businessName: string;
            email: string;
            phone: string;
            city: string;
            villageName?: string;
            kecamatan?: string;
            kabupaten?: string;
            provinsi?: string;
            businessSector?: string;
            businessModel?: string;
            businessSubSectorCode?: string;
            businessSubSectorName?: string;
            registrationSource?: string;
            npwp?: string;
            address?: string;
            tagline?: string;
            customDomain?: string;
            platform: "web" | "android";
            editionId: EditionId;
            licenseStatus:
              | "free_umkm"
              | "trial"
              | "active"
              | "grace_period"
              | "expired"
              | "suspended";
            trialStartedAt: string;
            trialEndsAt: string;
            licenseKey: string | null;
            createdAt: string;
          }>;
        };

        const liveList = payload.tenants ?? [];
        setLiveSyncInfo({
          count: liveList.length,
          lastSyncedAt: payload.syncedAt ?? new Date().toISOString(),
        });

        const listIsComplete = (payload as { complete?: boolean }).complete === true;
        if (liveList.length > 0 || listIsComplete) {
          let detectedDiffs: CustomerChangeLogRecord[] = [];
          updateState((prevRaw) => {
            // WACRM is authoritative: live-origin tenants missing from a complete list were
            // deleted there, so drop them (and their licenses) instead of showing them forever.
            const prev = listIsComplete
              ? pruneVanishedLiveTenantsInState(
                  prevRaw,
                  new Set(liveList.map((r) => r.email.trim().toLowerCase())),
                )
              : prevRaw;
            const deletedIds = new Set(prev.deletedTenantIds ?? []);
            const deletedEmails = new Set(
              (prev.deletedTenantEmails ?? []).map((e) => e.toLowerCase()),
            );
            const activeLiveList = liveList.filter(
              (reg) =>
                !deletedIds.has(reg.id) &&
                !deletedEmails.has(reg.email.trim().toLowerCase()),
            );
            const existingByEmail = new Map(
              prev.tenants.map((t) => [t.picEmail.toLowerCase(), t]),
            );
            detectedDiffs = detectTenantSyncDiffs(
              prev.tenants,
              activeLiveList,
              loadLocalCustomerChanges(),
            );
            const mergedTenants = [...prev.tenants];
            const mergedLicenses = [...prev.licenses];

            for (const reg of activeLiveList) {
              const emailKey = reg.email.toLowerCase();
              const existing = existingByEmail.get(emailKey);
              const tenantId = existing?.id ?? reg.id;

              const liveIndustryLabel = reg.businessSubSectorName
                ? reg.businessSubSectorCode
                  ? `[${reg.businessSubSectorCode}] ${reg.businessSubSectorName}`
                  : reg.businessSubSectorName
                : reg.businessModel
                  ? reg.businessModel.replaceAll("_", " ")
                  : reg.businessSector
                    ? reg.businessSector.replaceAll("_", " ")
                    : null;

              const mappedTenant = {
                id: tenantId,
                code: existing?.code ?? `LIVE-${reg.id.slice(-4).toUpperCase()}`,
                companyName: reg.businessName || reg.fullName,
                npwp: (reg.npwp && reg.npwp.trim()) || existing?.npwp || "-",
                industry:
                  liveIndustryLabel ||
                  existing?.industry ||
                  (reg.platform === "android" ? "UMKM · Android APK" : "UMKM · Web SaaS"),
                picName: reg.fullName,
                picEmail: reg.email,
                picWhatsapp: reg.phone || existing?.picWhatsapp || "-",
                domain:
                  (reg.customDomain && reg.customDomain.trim()) ||
                  existing?.domain ||
                  "wacrm-seven-dusky.vercel.app",
                city: reg.kabupaten || reg.city || "Indonesia",
                resellerId: existing?.resellerId ?? null,
                status:
                  reg.licenseStatus === "active"
                    ? ("active" as const)
                    : ("onboarding" as const),
                monthlyCloudCogsIdr: existing?.monthlyCloudCogsIdr ?? 35000,
                monthlyAiTokenCostIdr: existing?.monthlyAiTokenCostIdr ?? 20000,
                healthScore: existing?.healthScore ?? 92,
                createdAt: reg.createdAt,
                trialEndsAt: reg.trialEndsAt,
                signupPlatform: reg.platform,
                syncedFromLive: true,
                businessModel: reg.businessModel || existing?.businessModel,
                businessSubSectorCode:
                  reg.businessSubSectorCode || existing?.businessSubSectorCode,
                businessSubSectorName:
                  reg.businessSubSectorName || existing?.businessSubSectorName,
                registrationSource: reg.registrationSource || existing?.registrationSource,
                villageName: reg.villageName || existing?.villageName,
                kecamatan: reg.kecamatan || existing?.kecamatan,
                kabupaten: reg.kabupaten || existing?.kabupaten,
                provinsi: reg.provinsi || existing?.provinsi,
              };

              if (existing) {
                const idx = mergedTenants.findIndex((t) => t.id === existing.id);
                if (idx >= 0) mergedTenants[idx] = mappedTenant;
              } else {
                mergedTenants.unshift(mappedTenant);
              }

              const existingLicIdx = mergedLicenses.findIndex((l) => l.tenantId === tenantId);
              const spec = PUBLISHER_EDITIONS[reg.editionId];
              const mappedStatus =
                reg.licenseStatus === "active" || reg.licenseStatus === "free_umkm"
                  ? ("active" as const)
                  : reg.licenseStatus === "suspended"
                    ? ("suspended" as const)
                    : reg.licenseStatus === "grace_period"
                      ? ("grace_period" as const)
                      : reg.licenseStatus === "expired"
                        ? ("expired" as const)
                        : ("trial" as const);
              const mappedCycle =
                reg.licenseStatus === "active"
                  ? ("monthly" as const)
                  : reg.licenseStatus === "free_umkm"
                    ? ("perpetual" as const)
                    : ("trial" as const);
              const cleanIssuedAt = (reg.trialStartedAt || reg.createdAt).slice(0, 10);
              const cleanExpiresAt = (reg.trialEndsAt || reg.createdAt).slice(0, 10);

              if (existingLicIdx < 0) {
                const defaultKey =
                  reg.licenseKey ||
                  (reg.editionId === "starter"
                    ? `FREE-UMKM-FOREVER-${tenantId.slice(-4).toUpperCase()}`
                    : reg.editionId === "pro"
                      ? `TRIAL-PRO-14D-${tenantId.slice(-4).toUpperCase()}`
                      : `TRIAL-ENT-7D-${tenantId.slice(-4).toUpperCase()}`);
                mergedLicenses.unshift({
                  id: `lic-live-${tenantId}`,
                  licenseKey: defaultKey,
                  tenantId,
                  tenantName: mappedTenant.companyName,
                  domain: "wacrm-seven-dusky.vercel.app",
                  editionId: reg.editionId,
                  status: mappedStatus,
                  billingCycle: mappedCycle,
                  maxSeats: spec.defaultSeats,
                  usedSeats: 1,
                  maxAiAgents: spec.maxAiAgents,
                  maxBranches: spec.maxBranches,
                  monthlyValueIdr:
                    reg.licenseStatus === "active" ? spec.monthlyPriceIdr : 0,
                  issuedAt: cleanIssuedAt,
                  expiresAt: cleanExpiresAt,
                  lastHeartbeatAt: reg.createdAt,
                  entitlements: [...spec.entitlements],
                  notes: `${spec.name} via ${reg.platform === "android" ? "Android APK" : "Web"}`,
                });
              } else {
                const curr = mergedLicenses[existingLicIdx];
                mergedLicenses[existingLicIdx] = {
                  ...curr,
                  editionId: reg.editionId,
                  status: mappedStatus,
                  billingCycle:
                    reg.licenseStatus === "trial"
                      ? "trial"
                      : curr.billingCycle === "annual" && reg.licenseStatus === "active"
                        ? "annual"
                        : mappedCycle,
                  licenseKey: reg.licenseKey || curr.licenseKey,
                  expiresAt: cleanExpiresAt || curr.expiresAt.slice(0, 10),
                  maxAiAgents: spec.maxAiAgents,
                  maxBranches: spec.maxBranches,
                  entitlements: [...spec.entitlements],
                };
              }
            }

            return {
              ...prev,
              tenants: mergedTenants,
              licenses: mergedLicenses,
            };
          });
          if (detectedDiffs.length > 0) {
            setCustomerChanges((prevChg) => {
              const merged = mergeCustomerChanges(prevChg, detectedDiffs);
              saveLocalCustomerChanges(merged);
              return merged;
            });
            showToast(
              `Terdeteksi ${detectedDiffs.length} perubahan data baru dari pelanggan! Buka Log Perubahan untuk meninjau.`,
            );
          }
        }
        if (!silent) {
          showToast(
            liveList.length > 0
              ? `Sinkronisasi berhasil: ${liveList.length} pendaftar live terhubung!`
              : "Terhubung ke server WACRM — belum ada pendaftar baru.",
          );
        }
      } catch {
        if (!silent) {
          showToast("Gagal menyinkronkan pendaftar live dari server WACRM.", "error");
        }
      } finally {
        setSyncingLive(false);
      }
    },
    [showToast, updateState],
  );

  const syncIntelligenceReport = useCallback(
    async (silent = false) => {
      setLoadingIntel(true);
      try {
        const res = await fetch("/api/intelligence", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          ok?: boolean;
          report?: PublisherIntelligenceReport | null;
        };
        if (payload.report) {
          setIntelligence(payload.report);
          if (!silent) {
            showToast("Analitik penggunaan, suara user & statistik ekonomi disinkronkan!");
          }
        }
      } catch {
        if (!silent) {
          showToast("Gagal menarik laporan intelijen dari server WACRM.", "error");
        }
      } finally {
        setLoadingIntel(false);
      }
    },
    [showToast],
  );

  const handleUpdateFeedbackStatus = useCallback(
    async (feedbackId: string, actionStatus: CommunityFeedbackItem["actionStatus"]) => {
      setIntelligence((prev) =>
        prev
          ? {
              ...prev,
              voiceOfCustomer: {
                ...prev.voiceOfCustomer,
                recentFeedback: prev.voiceOfCustomer.recentFeedback.map((f) =>
                  f.id === feedbackId ? { ...f, actionStatus } : f,
                ),
                testimonials: prev.voiceOfCustomer.testimonials.map((t) =>
                  t.id === feedbackId ? { ...t, actionStatus } : t,
                ),
              },
            }
          : prev,
      );
      try {
        const res = await fetch("/api/intelligence", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ feedbackId, actionStatus }),
        });
        if (res.ok) showToast(`Status tindak lanjut diperbarui menjadi "${actionStatus}".`);
      } catch {
        showToast("Status tersimpan lokal, gagal sinkron ke Neon.", "error");
      }
    },
    [showToast],
  );

  const syncCustomerChanges = useCallback(
    async (silent = false) => {
      setSyncingChanges(true);
      try {
        const res = await fetch("/api/tenant-changes", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          ok?: boolean;
          remoteReachable?: boolean;
          changes?: CustomerChangeLogRecord[];
        };
        if (!payload.ok || !payload.remoteReachable) throw new Error("Backend unavailable");
        const remoteList = Array.isArray(payload.changes) ? payload.changes : [];
        let nextUnread = 0;
        setCustomerChanges((prev) => {
          const merged = mergeCustomerChanges(prev, remoteList);
          saveLocalCustomerChanges(merged);
          nextUnread = merged.filter((c) => c.reviewStatus === "unread").length;
          return merged;
        });

        if (
          prevUnreadChangesRef.current !== null &&
          nextUnread > prevUnreadChangesRef.current
        ) {
          const diffCount = nextUnread - prevUnreadChangesRef.current;
          showToast(
            `Notifikasi Pelanggan: ${diffCount} perubahan data baru masuk dari aplikasi WACRM!`,
          );
        } else if (!silent) {
          showToast(
            remoteList.length > 0
              ? `Log perubahan pelanggan disinkronkan (${remoteList.length} catatan · ${nextUnread} belum ditinjau).`
              : "Monitor perubahan data pelanggan aktif — belum ada perubahan baru dari klien.",
          );
        }
        prevUnreadChangesRef.current = nextUnread;
      } catch {
        if (!silent) {
          showToast("Gagal menarik log perubahan pelanggan dari Neon — menggunakan cache lokal.", "error");
        }
      } finally {
        setSyncingChanges(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    const loaded = loadPublisherState();
    setState(loaded);
    const localChanges = loadLocalCustomerChanges();
    setCustomerChanges(localChanges);
    prevUnreadChangesRef.current = localChanges.filter((c) => c.reviewStatus === "unread").length;
    try {
      const savedLeads = window.localStorage.getItem(AI_LEADS_STORAGE_KEY);
      if (savedLeads) {
        const parsed = JSON.parse(savedLeads) as PublisherWebsiteLead[];
        if (Array.isArray(parsed) && parsed.length > 0) setLeads(parsed);
      }
      const savedAgents = window.localStorage.getItem(AI_AGENTS_STORAGE_KEY);
      if (savedAgents) {
        const parsedA = JSON.parse(savedAgents) as PublisherAiAgentConfig[];
        if (Array.isArray(parsedA) && parsedA.length > 0) setAiAgents(parsedA);
      }
      const savedThreads = window.localStorage.getItem(CLIENT_CHAT_STORAGE_KEY);
      if (savedThreads) {
        const parsedTh = JSON.parse(savedThreads) as ClientChatThread[];
        if (Array.isArray(parsedTh)) setClientThreads(parsedTh);
      }
      const savedLogs = window.localStorage.getItem(WA_NOTIF_LOGS_STORAGE_KEY);
      if (savedLogs) {
        const parsedLogs = JSON.parse(savedLogs) as ClientWhatsappNotificationLog[];
        if (Array.isArray(parsedLogs)) setNotificationLogs(parsedLogs);
      }
      const savedGw = window.localStorage.getItem(WA_GATEWAY_STORAGE_KEY);
      if (savedGw) {
        const parsedGw = JSON.parse(savedGw) as Partial<PublisherWhatsappGatewayConfig>;
        setGatewayConfig({ ...DEFAULT_WA_GATEWAY_CONFIG, ...parsedGw });
      }
    } catch {
      // ignore
    }
    setHydrated(true);
    void syncLiveRegistrations(true);
    void syncWebsiteLeads(true);
    void syncIntelligenceReport(true);
    void syncCustomerChanges(true);
    void syncClientChatAndNotifications(true);

    // Real-time background polling every 30s across ALL live client streams (Tenants + Website Leads + Changes + Client Chat)
    const runRealtimeSync = () => {
      void syncLiveRegistrations(true);
      void syncWebsiteLeads(true);
      void syncCustomerChanges(true);
      void syncClientChatAndNotifications(true);
    };
    const pollId = window.setInterval(runRealtimeSync, 30_000);
    // Autonomous 24/7 Multi-Agent AI Patrol Watchdog: runs 3s after boot & every 5 minutes automatically
    const bootPatrolTimer = window.setTimeout(() => {
      void runAutonomousPatrol(true, "dashboard_watchdog");
    }, 3_000);
    const patrolIntervalId = window.setInterval(() => {
      void runAutonomousPatrol(true, "dashboard_watchdog");
    }, 300_000);
    const onFocus = () => runRealtimeSync();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(pollId);
      window.clearTimeout(bootPatrolTimer);
      window.clearInterval(patrolIntervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, [
    syncLiveRegistrations,
    syncWebsiteLeads,
    syncIntelligenceReport,
    syncCustomerChanges,
    syncClientChatAndNotifications,
    runAutonomousPatrol,
  ]);

  // ── CUSTOMER DATA CHANGE REVIEW & RECONCILIATION HANDLERS ──
  const handleUpdateCustomerChangeStatus = useCallback(
    async (id: string, reviewStatus: CustomerChangeReviewStatus, note?: string) => {
      try {
        const res = await fetch("/api/tenant-changes", {
          method: "PATCH", headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, reviewStatus, reviewedBy: "Super Admin Publisher HQ", reviewerNote: note }),
        });
        if (!res.ok) throw new Error("Review not saved");
        const nowIso = new Date().toISOString();
        setCustomerChanges((prev) => {
          const next = prev.map((c) => c.id === id ? { ...c, reviewStatus, reviewedBy: "Super Admin Publisher HQ", reviewedAt: nowIso, reviewerNote: note !== undefined ? note : c.reviewerNote } : c);
          saveLocalCustomerChanges(next);
          prevUnreadChangesRef.current = next.filter((c) => c.reviewStatus === "unread").length;
          return next;
        });
        showToast(reviewStatus === "flagged" ? "Perubahan ditandai perlu verifikasi." : "Status tinjauan tersimpan di WACRM.");
      } catch { showToast("Status belum tersimpan di WACRM. Coba lagi.", "error"); }
    },
    [showToast],
  );

  const handleApplyIndustryRequest = useCallback(async (change: CustomerChangeLogRecord) => {
    try {
      const res = await fetch("/api/industry-requests/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: change.id, email: change.tenantEmail }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) { showToast(data.error || "Aktivasi belum terkonfirmasi.", "error"); return; }
      showToast(data.message || "Bidang usaha telah diperbarui di WACRM.");
      await syncCustomerChanges(true);
    } catch { showToast("Koneksi terganggu. Aktivasi belum terkonfirmasi.", "error"); }
  }, [showToast, syncCustomerChanges]);

  const handleApplyCustomerChange = useCallback(
    (change: CustomerChangeLogRecord) => {
      if (getRequestedIndustryCode(change)) {
        showToast("Pengajuan bidang usaha harus diaktifkan melalui Template Bidang Usaha, bukan sekadar Master & Lisensi.", "error");
        return;
      }
      const result = applyCustomerChangeToPublisherState(state, change);
      if (!result.appliedFieldCount) {
        showToast("Tidak ada field master yang dapat diterapkan atau pelanggan tidak ditemukan.", "error");
        return;
      }
      updateState(() => result.state);
      handleUpdateCustomerChangeStatus(
        change.id,
        "synced_to_crm",
        `${result.appliedFieldCount} field diterapkan ke Master Tenant & Lisensi (${result.matchedTenantName}).`,
      );
      if (gatewayConfig.autoNotifyProfileChanges) {
        const matchedTenant = state.tenants.find(
          (t) =>
            t.picEmail.toLowerCase() === change.tenantEmail.toLowerCase() ||
            t.id === change.tenantId,
        );
        if (matchedTenant?.picWhatsapp) {
          const summary = change.changedFields
            .map((d) => `• ${d.label}: "${d.before || "-"}" → "${d.after || "-"}"`)
            .join("\n");
          void handleDispatchWhatsappNotification({
            tenantId: matchedTenant.id,
            clientName: matchedTenant.picName || matchedTenant.companyName,
            companyName: matchedTenant.companyName,
            email: matchedTenant.picEmail,
            whatsapp: matchedTenant.picWhatsapp,
            type: "profile_data_change",
            changedFieldsSummary: summary,
            silent: true,
          });
        }
      }
    },
    [
      gatewayConfig.autoNotifyProfileChanges,
      handleDispatchWhatsappNotification,
      handleUpdateCustomerChangeStatus,
      state,
      updateState,
    ],
  );

  const handleMarkAllCustomerChangesRead = useCallback(() => {
    const nowIso = new Date().toISOString();
    setCustomerChanges((prev) => {
      const next = prev.map((c) =>
        c.reviewStatus === "unread"
          ? {
              ...c,
              reviewStatus: "acknowledged" as const,
              reviewedBy: "Super Admin Publisher HQ",
              reviewedAt: nowIso,
            }
          : c,
      );
      saveLocalCustomerChanges(next);
      prevUnreadChangesRef.current = 0;
      return next;
    });
    void fetch("/api/tenant-changes", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        markAllRead: true,
        reviewStatus: "acknowledged",
        reviewedBy: "Super Admin Publisher HQ",
      }),
    }).catch(() => undefined);
    showToast("Seluruh notifikasi perubahan pelanggan ditandai sudah dibaca.");
  }, [showToast]);

  const unreadCustomerChangesCount = useMemo(
    () => customerChanges.filter((c) => c.reviewStatus === "unread").length,
    [customerChanges],
  );

  const unreadChangesByEmail = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of customerChanges) {
      if (c.reviewStatus === "unread" || c.reviewStatus === "flagged") {
        const k = c.tenantEmail.toLowerCase();
        counts[k] = (counts[k] ?? 0) + 1;
      }
    }
    return counts;
  }, [customerChanges]);

  // ── MULTI-AGENT AI LEAD HANDLERS ──
  function handleInsertLead(lead: PublisherWebsiteLead) {
    setLeads((prev) => {
      const next = [lead, ...prev];
      persistLeads(next);
      return next;
    });
    void fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: lead.fullName,
        companyName: lead.companyName,
        email: lead.email,
        whatsapp: lead.whatsapp || "081200000000",
        city: lead.city,
        industry: lead.industry,
        teamSize: lead.teamSize,
        interestedEdition: lead.interestedEdition,
        source: lead.source,
        notes: lead.notes,
      }),
    }).catch(() => undefined);
    showToast(`Lead baru "${lead.companyName}" ditambahkan & langsung dianalisis 5 Agen AI.`);
  }

  function handleUpdateLead(id: string, patch: Partial<PublisherWebsiteLead>) {
    setLeads((prev) => {
      const next = prev.map((l) =>
        l.id === id ? { ...l, ...patch, updatedAt: new Date().toISOString() } : l,
      );
      persistLeads(next);
      return next;
    });
    void fetch("/api/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    }).catch(() => undefined);
  }

  function handleDeleteLead(id: string) {
    setLeads((prev) => {
      const next = prev.filter((l) => l.id !== id);
      persistLeads(next);
      return next;
    });
    void fetch(`/api/leads?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(
      () => undefined,
    );
    showToast("Lead dihapus dari Multi-Agent AI Hub.");
  }

  function handleConvertLeadToDeal(lead: PublisherWebsiteLead) {
    const spec = PUBLISHER_EDITIONS[lead.aiRecommendedEdition];
    updateState((prev) => ({
      ...prev,
      deals: [
        {
          id: `deal-ai-${Date.now()}`,
          code: `DEAL-${String(prev.deals.length + 1).padStart(3, "0")}`,
          companyName: lead.companyName,
          contactName: lead.fullName,
          contactWhatsapp: lead.whatsapp,
          contactEmail: lead.email,
          industry: lead.industry,
          targetEdition: lead.aiRecommendedEdition,
          billingCycle: "annual",
          requestedSeats: spec.defaultSeats,
          dealValueIdr: spec.annualPriceIdr || 2_390_000,
          probability: Math.min(90, Math.max(40, lead.aiScore)),
          stage: "proposal",
          ownerEmployeeId: prev.employees[0]?.id ?? "emp-01",
          resellerId: null,
          expectedCloseDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
          notes: `Konversi otomatis dari Multi-Agent AI (${lead.registrationCode}) · ${lead.notes}`,
        },
        ...prev.deals,
      ],
    }));
    handleUpdateLead(lead.id, { status: "converted", followUpStage: "closed" });
    showToast(`Lead "${lead.companyName}" berhasil dikonversi ke Pipeline CRM B2B!`);
    selectModuleAndSub("crm", "pipeline");
  }

  function handleUpdateAiAgent(
    id: PublisherAiAgentConfig["id"],
    patch: Partial<PublisherAiAgentConfig>,
  ) {
    setAiAgents((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, ...patch } : a));
      persistAgents(next);
      return next;
    });
    showToast("Konfigurasi Agen AI diperbarui.");
  }

  // ── HR & RBAC HANDLERS ──
  function handleInsertEmployee(emp: Omit<PublisherEmployeeRecord, "id" | "code">) {
    updateState((prev) => insertEmployeeInState(prev, emp));
    showToast(`Staf baru "${emp.name}" berhasil ditambahkan (INSERT).`);
  }

  function handleUpdateEmployee(id: string, patch: Partial<PublisherEmployeeRecord>) {
    updateState((prev) => updateEmployeeInState(prev, id, patch));
    showToast("Data staf & RBAC diperbarui (UPDATE).");
  }

  function handleDeleteEmployee(id: string) {
    updateState((prev) => deleteEmployeeInState(prev, id));
    showToast("Data staf dihapus (DELETE).");
  }

  // ── LICENSE, CRM, ERP, ACCOUNTING HANDLERS ──
  function pushLicenseChangeToRemote(
    tenant: PublisherEmsState["tenants"][number] | undefined,
    lic: PublisherEmsState["licenses"][number] | undefined,
  ) {
    if (!tenant?.syncedFromLive || !lic) return;
    const mappedStatus: "free_umkm" | "trial" | "active" | "grace_period" | "expired" | "suspended" =
      lic.status === "revoked" || lic.status === "suspended"
        ? "suspended"
        : lic.status === "expired"
          ? "expired"
          : lic.status === "grace_period"
            ? "grace_period"
            : lic.status === "trial" || lic.billingCycle === "trial"
              ? "trial"
              : lic.editionId === "starter" && lic.monthlyValueIdr === 0
                ? "free_umkm"
                : "active";

    void fetch("/api/tenants", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: tenant.picEmail,
        tenantId: tenant.id,
        editionId: lic.editionId,
        licenseStatus: mappedStatus,
        licenseKey: lic.licenseKey,
        trialEndsAt: lic.expiresAt,
      }),
    }).catch(() => undefined);
  }

  function handleIssueLicense(input: {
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
  }) {
    try {
      let issuedLic: PublisherEmsState["licenses"][number] | undefined;
      updateState((prev) => {
        const res = issueLicenseInState(prev, input);
        issuedLic = res.license;
        return res.state;
      });
      if (issuedLic) {
        const targetTenant = state.tenants.find((t) => t.id === input.tenantId);
        pushLicenseChangeToRemote(targetTenant, issuedLic);

        if (gatewayConfig.autoNotifyLicenseChanges && targetTenant?.picWhatsapp) {
          void handleDispatchWhatsappNotification({
            tenantId: targetTenant.id,
            clientName: targetTenant.picName || targetTenant.companyName,
            companyName: targetTenant.companyName,
            email: targetTenant.picEmail,
            whatsapp: targetTenant.picWhatsapp,
            type: "license_status_change",
            editionId: issuedLic.editionId,
            licenseKey: issuedLic.licenseKey,
            licenseStatus: issuedLic.status,
            expiresAt: issuedLic.expiresAt,
            daysRemaining: computeDaysUntilExpiry(issuedLic.expiresAt),
            customNote: `Lisensi resmi baru telah diterbitkan (${issuedLic.billingCycle}).`,
            silent: true,
          });
        }

        // Auto-provision matching Industry Template & Piranti for paid subscriptions (never for Starter UMKM)
        if (targetTenant && input.editionId !== "starter") {
          const suggestedTpl = suggestIndustryTemplateForTenant(
            targetTenant.companyName,
            targetTenant.industry,
          );
          const built = buildProvisionRecordForTenant({
            tenant: targetTenant,
            template: suggestedTpl,
            editionId: input.editionId,
            paymentRef: `LIC-${issuedLic.licenseKey.slice(-8)}`,
            licenseKey: issuedLic.licenseKey,
            provisionedBy: state.profile.companyName || "Publisher HQ",
          });
          if (built.ok) {
            const existing = loadPublisherProvisions();
            savePublisherProvisions([built.record, ...existing]);
            void fetch("/api/industry-provisioning", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(built.record),
            }).catch(() => undefined);
          }
          showToast(
            `License Key ${issuedLic.licenseKey} diterbitkan & template bidang usaha "${suggestedTpl.shortLabel}" (${input.editionId.toUpperCase()}) otomatis dikirim ke WACRM!`,
          );
        } else {
          showToast(
            `License Key resmi diterbitkan: ${issuedLic.licenseKey} (berlaku s/d ${issuedLic.expiresAt})`,
          );
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menerbitkan lisensi.", "error");
    }
  }

  function handleMutateLicense(
    licenseId: string,
    action: "renew_12m" | "suspend" | "reactivate" | "revoke" | "upgrade" | "configure_plan",
    upgradeEdition?: EditionId,
    options?: LicenseDurationMutationOptions,
  ) {
    let updatedLic: PublisherEmsState["licenses"][number] | undefined;
    let targetTenant: PublisherEmsState["tenants"][number] | undefined;
    updateState((prev) => {
      const next = mutateLicenseInState(prev, licenseId, action, upgradeEdition, options);
      updatedLic = next.licenses.find((l) => l.id === licenseId);
      targetTenant = updatedLic
        ? next.tenants.find((t) => t.id === updatedLic!.tenantId)
        : undefined;
      return next;
    });
    if (updatedLic) {
      pushLicenseChangeToRemote(targetTenant, updatedLic);
      if (gatewayConfig.autoNotifyLicenseChanges && targetTenant?.picWhatsapp) {
        const actionHuman =
          action === "renew_12m"
            ? "Perpanjangan masa aktif lisensi berhasil diproses."
            : action === "upgrade"
              ? `Paket lisensi di-upgrade ke ${PUBLISHER_EDITIONS[updatedLic.editionId].name}.`
              : action === "configure_plan"
                ? `Durasi & masa berlaku lisensi diperbarui s/d ${updatedLic.expiresAt}.`
                : action === "suspend"
                  ? "Lisensi ditangguhkan sementara (suspended). Hubungi Publisher HQ untuk aktivasi ulang."
                  : action === "revoke"
                    ? "Lisensi dicabut (revoked) oleh Publisher HQ."
                    : "Lisensi diaktifkan kembali (reactivated).";
        void handleDispatchWhatsappNotification({
          tenantId: targetTenant.id,
          clientName: targetTenant.picName || targetTenant.companyName,
          companyName: targetTenant.companyName,
          email: targetTenant.picEmail,
          whatsapp: targetTenant.picWhatsapp,
          type: "license_status_change",
          editionId: updatedLic.editionId,
          licenseKey: updatedLic.licenseKey,
          licenseStatus: updatedLic.status,
          expiresAt: updatedLic.expiresAt,
          daysRemaining: computeDaysUntilExpiry(updatedLic.expiresAt),
          customNote: actionHuman,
          silent: true,
        });
      }
      const actionLabel =
        action === "configure_plan"
          ? `Masa berlaku ${updatedLic.tenantName} diperbarui s/d ${updatedLic.expiresAt} (${updatedLic.billingCycle})`
          : action === "renew_12m"
            ? `Lisensi ${updatedLic.tenantName} diperpanjang s/d ${updatedLic.expiresAt}`
            : action === "upgrade"
              ? `Paket ${updatedLic.tenantName} di-upgrade ke ${PUBLISHER_EDITIONS[updatedLic.editionId].name} (s/d ${updatedLic.expiresAt})`
              : `Status lisensi ${updatedLic.tenantName} diperbarui (${action})`;
      showToast(
        targetTenant?.syncedFromLive
          ? `${actionLabel} · Tersinkron ke server WACRM (Neon DB).`
          : actionLabel,
      );
    } else {
      showToast(`Status lisensi diperbarui (${action}).`);
    }
  }

  function handleDeleteTenant(tenantId: string) {
    const target = state.tenants.find((t) => t.id === tenantId);
    if (!target) return;

    updateState((prev) => deleteTenantInState(prev, tenantId));

    // If tenant originated from live Neon DB (or has an email), also delete durably on Neon backend
    if (target.syncedFromLive || target.id.startsWith("ten-live-")) {
      const qs = new URLSearchParams();
      qs.set("tenantId", target.id);
      if (target.picEmail) qs.set("email", target.picEmail);
      void fetch(`/api/tenants?${qs.toString()}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId: target.id, email: target.picEmail }),
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
          if (!res.ok || !data?.ok) {
            showToast(data?.error || `Penghapusan "${target.companyName}" di server WACRM gagal. Coba ulang.`, "error");
            return;
          }
          showToast(
            `Tenant "${target.companyName}" beserta seluruh lisensi, tagihan & tiket terkait berhasil dihapus permanen.`,
          );
        })
        .catch(() => showToast(`Penghapusan "${target.companyName}" gagal dikirim ke server WACRM. Coba ulang.`, "error"));
      return;
    }

    showToast(
      `Tenant "${target.companyName}" beserta seluruh lisensi, tagihan & tiket terkait berhasil dihapus permanen.`,
    );
  }

  function handleDeleteLicense(licenseId: string) {
    const targetLic = state.licenses.find((l) => l.id === licenseId);
    if (!targetLic) return;
    const targetTenant = state.tenants.find((t) => t.id === targetLic.tenantId);

    updateState((prev) => deleteLicenseInState(prev, licenseId));

    if (targetTenant?.syncedFromLive) {
      void fetch("/api/tenants", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: targetTenant.picEmail,
          tenantId: targetTenant.id,
          editionId: "starter",
          licenseStatus: "suspended",
          licenseKey: null,
        }),
      }).catch(() => undefined);
    }

    showToast(`Lisensi "${targetLic.tenantName}" (${targetLic.domain}) berhasil dihapus permanen.`);
  }

  function handlePurgeDemoSamples() {
    updateState((prev) => purgeDemoSampleTenantsInState(prev));
    showToast(
      "Seluruh data contoh bawaan (demo) beserta lisensi, tagihan & tiketnya telah dibersihkan permanen. Hanya data klien real Anda yang tersisa.",
    );
  }

  function handleConvertDealWon(dealId: string) {
    try {
      let key = "";
      let invNo = "";
      updateState((prev) => {
        const res = convertDealToClosedWonInState(prev, dealId);
        key = res.license.licenseKey;
        invNo = res.invoice.invoiceNumber;
        return res.state;
      });
      showToast(`Deal Closed Won! Lisensi ${key}, Invoice ${invNo}, & Jurnal PSAK otomatis terbit.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengonversi deal.", "error");
    }
  }

  function handleMarkInvoicePaid(invoiceId: string) {
    const inv = state.invoices.find((i) => i.id === invoiceId);
    const tenant = inv ? state.tenants.find((t) => t.id === inv.tenantId) : undefined;
    const lic = inv ? state.licenses.find((l) => l.tenantId === inv.tenantId) : undefined;
    updateState((prev) => markInvoicePaidInState(prev, invoiceId));
    if (inv && tenant?.picWhatsapp) {
      void handleDispatchWhatsappNotification({
        tenantId: tenant.id,
        clientName: tenant.picName || tenant.companyName,
        companyName: tenant.companyName,
        email: tenant.picEmail,
        whatsapp: tenant.picWhatsapp,
        type: "billing_invoice_notice",
        editionId: lic?.editionId ?? "pro",
        invoiceNumber: inv.invoiceNumber,
        amountIdr: inv.totalIdr,
        expiresAt: lic?.expiresAt ?? null,
        customNote: "Pembayaran telah diterima & LUNAS. Hak akses lisensi Anda aktif penuh.",
        silent: true,
      });
    }
    showToast("Invoice dilunasi — Jurnal Double-Entry PSAK, lisensi & notifikasi WA otomatis diperbarui.");
  }

  function handlePayVendorPo(poId: string) {
    updateState((prev) => payVendorPoInState(prev, poId));
    showToast("PO Vendor dibayar — Stok Hardware & Jurnal COGS/PPN otomatis diposting.");
  }

  function handleRunRevRec(amountIdr: number, periodLabel: string) {
    try {
      updateState((prev) => runMonthlyRevenueRecognitionInState(prev, amountIdr, periodLabel));
      showToast(`Pengakuan Pendapatan Bulanan PSAK 72 (${periodLabel}) berhasil diposting!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menjalankan amortisasi.", "error");
    }
  }

  function handleSaveProfile(profile: PublisherCompanyProfile) {
    updateState((prev) => ({ ...prev, profile }));
    showToast("Profil legal perusahaan penerbit disimpan.");
  }

  function handleResetDemo() {
    if (!window.confirm("Kembalikan seluruh data Publisher HQ ke dataset awal?")) return;
    const fresh = resetPublisherState();
    setState(fresh);
    const freshLeads = buildDefaultWebsiteLeads();
    setLeads(freshLeads);
    persistLeads(freshLeads);
    showToast("Data Publisher HQ direset ke kondisi awal.");
  }

  const currentModuleObj = EMS_MODULES.find((m) => m.id === tab) ?? EMS_MODULES[0];
  const currentSubObj = currentModuleObj.subModules?.find((s) => s.id === activeSub);
  const activeAgentsCount = aiAgents.filter((a) => a.isActive).length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Standard Enterprise Header */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/95 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-emerald-500 text-slate-950 shadow-lg">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold tracking-tight text-white">
                WACRM Publisher HQ
              </span>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                Standard EMS v5.3.1
              </span>
              <button
                type="button"
                onClick={() => selectModuleAndSub("ai_hub", "client_chat")}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300 hover:bg-emerald-500/30"
              >
                <Bot className="h-3 w-3" /> {activeAgentsCount} Agen AI Auto-Reply 24/7
              </button>
            </div>
            <div className="text-[11px] text-slate-400">
              {state.profile.companyName} · NPWP {state.profile.npwp} ·{" "}
              <span className="text-emerald-400">
                EMS / {currentModuleObj.code} {currentModuleObj.label}
                {currentSubObj ? ` / ${currentSubObj.label}` : ""}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => selectModuleAndSub("ai_hub", "wa_notifications")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition ${
              autonomousPolicy.enabled
                ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                : "border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800"
            }`}
            title="Multi-Agent AI menangani kadaluarsa, auto-reply chat WA 24/7, perubahan data & lisensi secara otonom"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autonomousPolicy.enabled ? "animate-pulse bg-emerald-400" : "bg-slate-500"
              }`}
            />
            {runningAutonomousPatrol
              ? "Patroli AI Berjalan..."
              : autonomousPolicy.enabled
                ? "AI Otonom 24/7 AKTIF"
                : "AI Otonom Dijeda"}
          </button>
          <button
            type="button"
            onClick={() => {
              setChangeFilterEmail("");
              selectModuleAndSub("master", "change_logs");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition ${
              unreadCustomerChangesCount > 0
                ? "border-amber-400 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
            title="Monitor Perubahan Data dari Pelanggan (Real-Time Before -> After Diff)"
          >
            <BellRing
              className={`h-3.5 w-3.5 ${
                unreadCustomerChangesCount > 0 ? "text-amber-300" : "text-slate-400"
              }`}
            />
            Perubahan Pelanggan
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                unreadCustomerChangesCount > 0
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {unreadCustomerChangesCount}
            </span>
          </button>
          <a
            href="/downloads/WACRM-Publisher-HQ-v5.3-Windows-Offline-Installer.zip"
            download
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
            title="Unduh Offline Windows Installer (instalasi 100% offline, operasi online)"
          >
            <Download className="h-3.5 w-3.5" />
            Windows Offline Installer
          </a>
          <button
            type="button"
            disabled={syncingLive || syncingLeads || syncingChanges}
            onClick={() => {
              void syncLiveRegistrations(false);
              void syncWebsiteLeads(false);
              void syncCustomerChanges(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingLive || syncingLeads || syncingChanges ? "animate-spin" : ""}`}
            />
            Sync Live ({liveSyncInfo.count} Tenant · {leads.length} Lead)
          </button>
          <a
            href="https://wacrm-seven-dusky.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20 xl:inline-flex"
          >
            <ExternalLink className="h-3.5 w-3.5" /> App Klien
          </a>
          <span className="hidden items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 2xl:inline-flex">
            <Lock className="h-3 w-3 text-emerald-400" />
            Internal Private EMS
          </span>
        </div>
      </header>

      {/* Main Enterprise Shell */}
      <div className="flex flex-1">
        {/* Hierarchical Standard Enterprise Sidebar (Modules -> Sub-Modules) */}
        <aside className="hidden w-72 shrink-0 flex-col justify-between border-r border-slate-800 bg-slate-950 p-3.5 md:flex">
          <div className="space-y-1 overflow-y-auto pr-1">
            <div className="mb-2 flex items-center justify-between px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <span>Struktur Modul EMS (12 Modul)</span>
              <span className="text-emerald-400">{hydrated ? "ONLINE" : "..."}</span>
            </div>
            {EMS_MODULES.map((mod) => {
              const Icon = mod.icon;
              const isActiveMod = tab === mod.id;
              const isExpanded = expandedModule === mod.id || isActiveMod;
              const hasSubs = Boolean(mod.subModules && mod.subModules.length > 0);
              return (
                <div key={mod.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isActiveMod && hasSubs) {
                        setExpandedModule(expandedModule === mod.id ? "overview" : mod.id);
                      } else {
                        selectModuleAndSub(mod.id);
                      }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      isActiveMod
                        ? "bg-emerald-500 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:bg-slate-900 hover:text-white"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        <span className="mr-1 font-mono text-[10px] opacity-70">{mod.code}</span>
                        {mod.label}
                      </span>
                    </span>
                    <span className="flex items-center gap-1">
                      {mod.id === "ai_hub" && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                            isActiveMod
                              ? "bg-slate-950/20 text-slate-950"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {leads.length}
                        </span>
                      )}
                      {mod.id === "master" && unreadCustomerChangesCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                            isActiveMod
                              ? "bg-slate-950 text-amber-300"
                              : "bg-amber-400 text-slate-950"
                          }`}
                        >
                          {unreadCustomerChangesCount}
                        </span>
                      )}
                      {hasSubs &&
                        (isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                        ))}
                    </span>
                  </button>

                  {hasSubs && isExpanded && (
                    <div className="ml-4 space-y-0.5 border-l border-slate-800 pl-2.5 pt-0.5">
                      {mod.subModules!.map((sub) => {
                        const subActive = isActiveMod && activeSub === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              if (sub.id === "change_logs") setChangeFilterEmail("");
                              selectModuleAndSub(mod.id, sub.id);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold transition ${
                              subActive
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                            }`}
                          >
                            <span className="truncate">• {sub.label}</span>
                            {sub.id === "change_logs" && unreadCustomerChangesCount > 0 && (
                              <span className="ml-1 shrink-0 rounded-full bg-amber-400 px-1.5 py-0.2 font-mono text-[9px] font-extrabold text-slate-950">
                                {unreadCustomerChangesCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-3 text-[11px] text-slate-400">
            <div className="font-bold text-amber-300">Standard Enterprise EMS</div>
            <p className="mt-1 leading-relaxed">
              Seluruh modul dilengkapi navigasi sub-modul, tombol <strong>Insert, Update, Delete, Cetak &amp; CSV</strong>, serta <strong>5 Agen AI</strong> yang terhubung ke Website Enterprise.
            </p>
          </div>
        </aside>

        {/* Active Module Content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
          <div className="mx-auto max-w-7xl">
            {tab === "overview" && (
              <>
                <EmsRecordCommandBar
                  target="overview"
                  moduleTitle="Executive Command Center"
                  state={state}
                  onUpdateState={updateState}
                  onToast={showToast}
                />
                <OverviewView
                  state={state}
                  onNavigate={(next) => selectModuleAndSub(next as PublisherTabId)}
                  onQuickCollectOverdue={handleMarkInvoicePaid}
                  onSyncLive={() => {
                    void syncLiveRegistrations(false);
                    void syncWebsiteLeads(false);
                    void syncIntelligenceReport(true);
                    void syncCustomerChanges(true);
                  }}
                  syncingLive={syncingLive}
                  unreadCustomerChangesCount={unreadCustomerChangesCount}
                  onOpenCustomerChanges={() => {
                    setChangeFilterEmail("");
                    selectModuleAndSub("master", "change_logs");
                  }}
                />
              </>
            )}

            {tab === "ai_hub" && (
              <PublisherAiHubView
                profile={state.profile}
                state={state}
                subModule={
                  ([
                    "client_chat",
                    "wa_notifications",
                    "inbox_chat",
                    "website_leads",
                    "agent_config",
                  ].includes(activeSub)
                    ? activeSub
                    : "client_chat") as AiHubSubModule
                }
                onSelectSubModule={(sub) => setActiveSub(sub)}
                leads={leads}
                agents={aiAgents}
                clientThreads={clientThreads}
                notificationLogs={notificationLogs}
                gatewayConfig={gatewayConfig}
                serverGatewayMode={serverGatewayMode}
                autonomousPolicy={autonomousPolicy}
                lastAutonomousPatrol={lastAutonomousPatrol}
                runningAutonomousPatrol={runningAutonomousPatrol}
                onRunAutonomousPatrol={() => void runAutonomousPatrol(false, "manual_patrol")}
                onUpdateAutonomousPolicy={handleUpdateAutonomousPolicy}
                syncingLeads={syncingLeads}
                syncingClientChat={syncingClientChat}
                onSyncLeads={() => void syncWebsiteLeads(false)}
                onSyncClientChat={() => void syncClientChatAndNotifications(false)}
                onUpdateGatewayConfig={handleUpdateGatewayConfig}
                onSendClientChat={handleSendClientChat}
                onToggleThreadAutoReply={handleToggleThreadAutoReply}
                onDispatchWhatsappNotification={handleDispatchWhatsappNotification}
                onDispatchBatchExpiryAlerts={handleDispatchBatchExpiryAlerts}
                onInsertLead={handleInsertLead}
                onUpdateLead={handleUpdateLead}
                onDeleteLead={handleDeleteLead}
                onConvertLeadToDeal={handleConvertLeadToDeal}
                onUpdateAgent={handleUpdateAiAgent}
                onToast={showToast}
              />
            )}

            {tab === "master" &&
              (activeSub === "change_logs" ? (
                <TenantChangesView
                  key={changeFilterEmail || "all"}
                  profile={state.profile}
                  tenants={state.tenants}
                  changes={customerChanges}
                  syncing={syncingChanges}
                  initialEmailFilter={changeFilterEmail}
                  onSyncNow={() => {
                    void syncCustomerChanges(false);
                    void syncLiveRegistrations(true);
                  }}
                  onApplyToMaster={handleApplyCustomerChange}
                  onApplyIndustry={handleApplyIndustryRequest}
                  onOpenIndustryTemplates={() => setTab("industry_templates")}
                  onUpdateStatus={handleUpdateCustomerChangeStatus}
                  onMarkAllRead={handleMarkAllCustomerChangesRead}
                  onToast={showToast}
                />
              ) : (
                <>
                  <EmsRecordCommandBar
                    target={activeSub === "skus" ? "master_skus" : "master_tenants"}
                    moduleTitle={
                      activeSub === "skus" ? "Master Produk SKU v5.3" : "Master Data Perusahaan Tenant"
                    }
                    state={state}
                    onUpdateState={updateState}
                    onDeleteTenant={handleDeleteTenant}
                    onDeleteLicense={handleDeleteLicense}
                    onToast={showToast}
                  />
                  <MasterDataView
                    state={state}
                    onUpdateState={updateState}
                    onDeleteTenant={handleDeleteTenant}
                    onPurgeDemoSamples={handlePurgeDemoSamples}
                    onToast={showToast}
                    unreadChangesByEmail={unreadChangesByEmail}
                    onOpenChangesForEmail={(email) => {
                      setChangeFilterEmail(email);
                      selectModuleAndSub("master", "change_logs");
                    }}
                    externalSubTab={
                      (["tenants", "skus", "resellers", "vendors", "employees", "coa"].includes(
                        activeSub,
                      )
                        ? activeSub
                        : "tenants") as "tenants" | "skus" | "resellers" | "vendors" | "employees" | "coa"
                    }
                  />
                </>
              ))}

            {tab === "licenses" && (
              <>
                <EmsRecordCommandBar
                  target="licenses"
                  moduleTitle="License Management (LMS)"
                  state={state}
                  onUpdateState={updateState}
                  onDeleteLicense={handleDeleteLicense}
                  onToast={showToast}
                />
                <LicenseManagerView
                  state={state}
                  onIssueLicense={handleIssueLicense}
                  onMutateLicense={handleMutateLicense}
                  onDeleteLicense={handleDeleteLicense}
                  onToast={showToast}
                />
              </>
            )}

            {tab === "industry_templates" && (
              <IndustryTemplatesView
                tenants={state.tenants}
                licenses={state.licenses}
                actorName={state.profile.companyName || "Publisher HQ"}
                onToast={showToast}
              />
            )}

            {tab === "crm" && (
              <>
                <EmsRecordCommandBar
                  target={activeSub === "tickets" ? "crm_tickets" : "crm_deals"}
                  moduleTitle={
                    activeSub === "tickets" ? "Tiket Support SLA Enterprise" : "Pipeline Deal B2B CRM"
                  }
                  state={state}
                  onUpdateState={updateState}
                  onToast={showToast}
                />
                <PublisherCrmView
                  state={state}
                  onUpdateState={updateState}
                  onConvertDealWon={handleConvertDealWon}
                  onToast={showToast}
                  externalSubTab={activeSub === "tickets" ? "tickets" : "pipeline"}
                />
              </>
            )}

            {tab === "erp" && (
              <>
                <EmsRecordCommandBar
                  target={activeSub === "procurement" ? "erp_pos" : "erp_invoices"}
                  moduleTitle={
                    activeSub === "procurement"
                      ? "Purchase Order Vendor (AP)"
                      : "Commercial Invoice & Billing (AR)"
                  }
                  state={state}
                  onUpdateState={updateState}
                  onToast={showToast}
                />
                <PublisherErpView
                  state={state}
                  onUpdateState={updateState}
                  onMarkInvoicePaid={handleMarkInvoicePaid}
                  onPayVendorPo={handlePayVendorPo}
                  onToast={showToast}
                  externalSubTab={
                    (["billing", "procurement", "inventory"].includes(activeSub)
                      ? activeSub
                      : "billing") as "billing" | "procurement" | "inventory"
                  }
                />
              </>
            )}

            {tab === "accounting" && (
              <>
                <EmsRecordCommandBar
                  target="accounting"
                  moduleTitle="Akuntansi Korporat PSAK 72"
                  state={state}
                  onUpdateState={updateState}
                  onToast={showToast}
                />
                <PublisherAccountingView
                  state={state}
                  onUpdateState={updateState}
                  onRunRevenueRecognition={handleRunRevRec}
                  onToast={showToast}
                  externalSubTab={
                    ([
                      "journals",
                      "ledger",
                      "trial_balance",
                      "income_statement",
                      "balance_sheet",
                      "cash_flow",
                      "tax",
                    ].includes(activeSub)
                      ? activeSub
                      : "journals") as
                      | "journals"
                      | "ledger"
                      | "trial_balance"
                      | "income_statement"
                      | "balance_sheet"
                      | "cash_flow"
                      | "tax"
                  }
                />
              </>
            )}

            {tab === "hr_rbac" && (
              <PublisherHrRbacView
                profile={state.profile}
                subModule={activeSub === "kpi_commission" ? "kpi_commission" : "directory_rbac"}
                onSelectSubModule={(s) => setActiveSub(s)}
                employees={state.employees}
                onInsertEmployee={handleInsertEmployee}
                onUpdateEmployee={handleUpdateEmployee}
                onDeleteEmployee={handleDeleteEmployee}
              />
            )}

            {tab === "forecasting" && (
              <ForecastingView
                report={intelligence}
                loading={loadingIntel}
                onRefresh={() => void syncIntelligenceReport(false)}
              />
            )}

            {tab === "usage_voc" && (
              <UsageVocView
                report={intelligence}
                loading={loadingIntel}
                onRefresh={() => void syncIntelligenceReport(false)}
                onUpdateFeedbackStatus={handleUpdateFeedbackStatus}
              />
            )}

            {tab === "economics" && (
              <EconomicRadarView
                report={intelligence}
                profile={state.profile}
                emsState={state}
                activeSub={activeSub === "radar" ? "radar" : "census_research"}
                onSelectSub={(s) => setActiveSub(s)}
                onOpenVillageProgram={() => selectModuleAndSub("village_economy", "overview")}
                loading={loadingIntel}
                onRefresh={() => void syncIntelligenceReport(false)}
                onToast={showToast}
              />
            )}

            {tab === "village_economy" && (
              <VillageEconomyView
                profile={state.profile}
                mode="publisher"
                activeSub={
                  ([
                    "overview",
                    "commodities",
                    "producers",
                    "workforce",
                    "prospects",
                    "forecasting",
                    "census_business",
                  ].includes(activeSub)
                    ? activeSub
                    : "overview") as VillageMenuTabId
                }
                onSelectSub={(sub) => setActiveSub(sub)}
                onToast={showToast}
              />
            )}

            {tab === "settings" && (
              <PublisherSettingsView
                state={state}
                onSaveProfile={handleSaveProfile}
                onResetDemo={handleResetDemo}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex overflow-x-auto border-t border-slate-800 bg-slate-950/95 backdrop-blur md:hidden">
        {EMS_MODULES.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectModuleAndSub(item.id)}
              className={`flex min-w-[72px] flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-bold ${
                active ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-2xl md:bottom-6 ${
            toast.tone === "error" ? "bg-rose-600" : "bg-emerald-600"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
