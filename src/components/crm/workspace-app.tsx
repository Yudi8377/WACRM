"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  Bot,
  Boxes,
  Briefcase,
  ClipboardList,
  CloudCheck,
  Compass,
  Database,
  FileText,
  Inbox,
  KeyRound,
  Layers,
  LineChart,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquareHeart,
  Mic,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Volume2,
  Zap,
} from "lucide-react";
import {
  detectClientPlatform,
  evaluateEditionQuota,
  evaluateTabAccess,
  evaluateTrialStatus,
  isAiAgentAllowedInEdition,
  revertCommercialSessionToTrial,
  startCommercialEditionTrial,
  upgradeCommercialSessionWithLicense,
  type CommercialUserSession,
  type WorkspaceTabId,
} from "@/lib/access-control";
import { authClient } from "@/lib/auth-client";
import type { AppEditionId, ContactRecord, StoreBusinessProfile } from "@/lib/crm-types";
import { scrubAllClientStorageDemoData } from "@/lib/demo-data-cleaner";
import { editionHasFeature, getEditionById, saveTenantEdition } from "@/lib/editions";
import {
  clearLegacyUnscopedLicenseStorage,
  resolveStrictSessionEntitlement,
} from "@/lib/license-crypto";
import {
  detectUserRegionHint,
  getOrCreateSessionId,
  sendMarketSignalTelemetry,
  sendUsageTelemetry,
} from "@/lib/usage-telemetry";
import { playWarmActivationChime, primeMobileSpeechEngine } from "@/lib/warm-voice";
import { loadStoreProfile, saveStoreProfile } from "@/lib/store-profile";
import { mapBusinessModelToVillageSector } from "@/lib/village-sector-map";
import {
  loadProvisionedIndustryPack,
  resolveBusinessContext,
  saveProvisionedIndustryPack,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import { syncWorkspaceWithProvisionedBlueprint } from "@/lib/industry-blueprint-sync";
import type { WorkspaceAdapter, WorkspaceSnapshot } from "@/lib/workspace-adapter";
import { notifyAndroid } from "@/components/pwa-register";
import { AiAgentsView } from "@/components/ai-agents-view";
import { AiCompanion } from "@/components/ai-companion";
import { PosView } from "@/components/pos-view";
import { ErpView } from "@/components/erp-view";
import { AccountingView } from "@/components/accounting-view";
import { HrdPayrollView } from "@/components/hrd-payroll-view";
import { EnterpriseMarketingStrategyView } from "@/components/enterprise-marketing-strategy-view";
import { MasterDataView } from "@/components/master-data-view";
import { SeoGrowthView } from "@/components/seo-growth-view";
import { EditionsView } from "@/components/editions-view";
import { CommunityHubView } from "@/components/community-hub-view";
import { QrScannerStudio } from "@/components/qr-scanner-studio";
import { MarketForecastView } from "@/components/market-forecast-view";
import { VerticalOperationsView } from "@/components/vertical-operations-view";
import { InboxView } from "./inbox-view";
import { ContactsView } from "./contacts-view";
import { ChannelsView } from "./channels-view";
import { TemplatesView } from "./templates-view";
import { AnalyticsView } from "./analytics-view";
import { SettingsView } from "./settings-view";

type TabId = WorkspaceTabId;

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: typeof Inbox;
  group: "core" | "crm" | "platform";
}> = [
  { id: "inbox", label: "Inbox AI Otomatis", shortLabel: "Inbox", icon: Inbox, group: "core" },
  { id: "master", label: "Master Data", shortLabel: "Master", icon: Database, group: "core" },
  {
    id: "operations_vertical",
    label: "Pesanan Khusus & Layanan",
    shortLabel: "PO/Layanan",
    icon: ClipboardList,
    group: "core",
  },
  { id: "pos", label: "POS, COD & Lacak QR", shortLabel: "POS COD", icon: Receipt, group: "core" },
  { id: "qr_scanner", label: "QR Scanner & FIFO", shortLabel: "Scan QR", icon: QrCode, group: "core" },
  { id: "erp", label: "ERP & Gudang", shortLabel: "ERP", icon: Boxes, group: "core" },
  { id: "accounting", label: "Akuntansi", shortLabel: "Akuntansi", icon: BookOpenCheck, group: "core" },
  { id: "hrd_payroll", label: "HRD & Payroll", shortLabel: "HRD", icon: Briefcase, group: "core" },
  { id: "marketing_strategy", label: "Strategi Marketing AI", shortLabel: "Strategi", icon: Compass, group: "core" },
  { id: "ai", label: "Multi-Agent AI", shortLabel: "AI 9x", icon: Bot, group: "core" },
  { id: "forecast", label: "Tren Minat & AI Produk", shortLabel: "Forecast", icon: LineChart, group: "core" },
  { id: "seo_growth", label: "SEO & Growth AI", shortLabel: "SEO AI", icon: TrendingUp, group: "core" },
  { id: "contacts", label: "Kontak CRM", shortLabel: "Kontak", icon: Users, group: "crm" },
  { id: "channels", label: "Kanal Omnichannel", shortLabel: "Kanal", icon: Link2, group: "crm" },
  { id: "templates", label: "Template & Cepat", shortLabel: "Template", icon: FileText, group: "crm" },
  { id: "analytics", label: "Analitik & Audit", shortLabel: "Analitik", icon: BarChart3, group: "crm" },
  { id: "community", label: "FAQ AI & Testimoni", shortLabel: "FAQ/Ulasan", icon: MessageSquareHeart, group: "platform" },
  { id: "editions", label: "Edisi & Lisensi", shortLabel: "Lisensi", icon: Layers, group: "platform" },
  { id: "settings", label: "Pengaturan", shortLabel: "Atur", icon: Settings, group: "platform" },
];

export function WorkspaceApp({
  adapter,
  accountEmail,
  commercialUser,
  onCommercialSessionUpdate,
  onSignOut,
}: {
  adapter: WorkspaceAdapter;
  accountEmail?: string | null;
  commercialUser?: CommercialUserSession | null;
  onCommercialSessionUpdate?: (next: CommercialUserSession) => void;
  onSignOut?: () => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("inbox");
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [storeProfile, setStoreProfile] = useState<StoreBusinessProfile>(() =>
    loadStoreProfile(adapter.tenantId),
  );
  const activeAccountEmail = commercialUser?.email ?? accountEmail ?? null;
  const [licenseRevision, setLicenseRevision] = useState(0);
  const [companionOpenSignal, setCompanionOpenSignal] = useState(0);
  const [compactMode, setCompactMode] = useState(false);
  const [showAllModules, setShowAllModules] = useState(false);
  const [blueprintRevision, setBlueprintRevision] = useState(0);
  const [provisionedPack, setProvisionedPack] = useState<ProvisionedIndustryPack | null>(() =>
    loadProvisionedIndustryPack(adapter.tenantId),
  );

  const resolvedEntitlement = useMemo(() => {
    void licenseRevision;
    return resolveStrictSessionEntitlement({
      tenantId: adapter.tenantId,
      accountEmail: activeAccountEmail,
      sessionEditionId: commercialUser?.editionId,
      sessionLicenseKey: commercialUser?.licenseKey ?? null,
      sessionHasPaidLicense: commercialUser ? Boolean(commercialUser.hasPaidLicense) : undefined,
      trialEndsAt: commercialUser?.trialEndsAt ?? null,
      workspaceName: storeProfile.businessName || snapshot?.workspaceName,
    });
  }, [
    activeAccountEmail,
    adapter.tenantId,
    commercialUser,
    licenseRevision,
    snapshot?.workspaceName,
    storeProfile.businessName,
  ]);
  const baseEditionId: AppEditionId = resolvedEntitlement.editionId;
  const EDITION_ORDER: Record<AppEditionId, number> = {
    starter: 0,
    pro: 1,
    enterprise: 2,
    sovereign: 3,
  };
  // Single Source of Truth: If Publisher HQ has verified payment & provisioned a paid industry pack
  // in Neon PostgreSQL, BOTH Android & Desktop automatically adopt that verified edition & blueprint!
  const verifiedPackEdition: AppEditionId | null =
    provisionedPack && provisionedPack.paymentStatus === "verified_paid"
      ? provisionedPack.editionId
      : null;
  const editionId: AppEditionId =
    verifiedPackEdition && EDITION_ORDER[verifiedPackEdition] > EDITION_ORDER[baseEditionId]
      ? verifiedPackEdition
      : baseEditionId;
  const licenseMaxSeats: number | null = resolvedEntitlement.licenseMaxSeats;

  const pullCloudStateFromServer = useCallback(
    async (notifyIfUpdated = false) => {
      const params = new URLSearchParams();
      params.set("tenantId", adapter.tenantId);
      if (activeAccountEmail) params.set("email", activeAccountEmail);
      if (resolvedEntitlement.activeLicense?.licenseKey) {
        params.set("licenseKey", resolvedEntitlement.activeLicense.licenseKey);
      }
      try {
        const res = await fetch(`/api/publisher/industry-provisioning?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            provisionedPack?: ProvisionedIndustryPack | null;
          };
          if (data?.provisionedPack) {
            const incoming = data.provisionedPack;
            saveProvisionedIndustryPack(adapter.tenantId, incoming);
            // The activated pack is the official sector: keep the displayed profile in line with it,
            // otherwise the "Sektor Usaha" and sub-sector fields keep showing the old value.
            const packSector = mapBusinessModelToVillageSector(incoming.modelId, incoming.subSectorCode);
            setStoreProfile((prev) => {
              const next: StoreBusinessProfile = {
                ...prev,
                businessSector: packSector,
                businessModel: incoming.modelId,
                businessSubSectorCode: incoming.subSectorCode ?? prev.businessSubSectorCode,
                businessSubSectorName: incoming.subSectorName ?? prev.businessSubSectorName,
              };
              if (JSON.stringify(next) === JSON.stringify(prev)) return prev;
              saveStoreProfile(adapter.tenantId, next);
              return next;
            });
            setProvisionedPack((prev) => {
              const prevSig = prev ? `${prev.id}|${prev.subSectorCode ?? ""}|v${prev.blueprintVersion ?? 1}|${prev.provisionedAt}` : "";
              const nextSig = `${incoming.id}|${incoming.subSectorCode ?? ""}|v${incoming.blueprintVersion ?? 1}|${incoming.provisionedAt}`;
              return prevSig === nextSig ? prev : incoming;
            });
            if (incoming.paymentStatus === "verified_paid") {
              saveTenantEdition(adapter.tenantId, incoming.editionId);
              if (
                commercialUser &&
                (commercialUser.editionId !== incoming.editionId ||
                  (incoming.licenseKey && commercialUser.licenseKey !== incoming.licenseKey))
              ) {
                onCommercialSessionUpdate?.({
                  ...commercialUser,
                  editionId: incoming.editionId,
                  hasPaidLicense: true,
                  licenseKey: incoming.licenseKey || commercialUser.licenseKey,
                });
              }
            }
          }
        }
      } catch {
        // ignore transient network error
      }

      // Two-way Cloud Profile Sync (Android <-> Desktop via Neon PostgreSQL)
      if (activeAccountEmail) {
        try {
          const profRes = await fetch(
            `/api/tenant/profile-sync?email=${encodeURIComponent(activeAccountEmail)}`,
            { cache: "no-store" },
          );
          if (profRes.ok) {
            const profData = (await profRes.json()) as {
              ok?: boolean;
              profile?: {
                businessName?: string;
                phone?: string;
                address?: string;
                city?: string;
                villageName?: string;
                dusun?: string;
                kecamatan?: string;
                kabupaten?: string;
                provinsi?: string;
                npwp?: string;
                tagline?: string;
                businessSector?: string;
                businessModel?: string;
                businessSubSectorCode?: string;
                businessSubSectorName?: string;
              } | null;
            };
            const p = profData?.profile;
            if (p && p.businessName) {
              setStoreProfile((prev) => {
                const next: StoreBusinessProfile = {
                  ...prev,
                  businessName: p.businessName || prev.businessName,
                  phone: p.phone || prev.phone,
                  address: p.address || prev.address,
                  city: p.city || prev.city,
                  villageName: p.villageName || prev.villageName,
                  dusun: p.dusun || prev.dusun,
                  kecamatan: p.kecamatan || prev.kecamatan,
                  kabupaten: p.kabupaten || prev.kabupaten,
                  provinsi: p.provinsi || prev.provinsi,
                  taxId: p.npwp || prev.taxId,
                  businessTagline: p.tagline || prev.businessTagline,
                  businessSector: (p.businessSector as StoreBusinessProfile["businessSector"]) || prev.businessSector,
                  businessModel: (p.businessModel as StoreBusinessProfile["businessModel"]) || prev.businessModel,
                  businessSubSectorCode: p.businessSubSectorCode || prev.businessSubSectorCode,
                  businessSubSectorName: p.businessSubSectorName || prev.businessSubSectorName,
                };
                if (JSON.stringify(next) === JSON.stringify(prev)) return prev;
                saveStoreProfile(adapter.tenantId, next);
                return next;
              });
            }
          }
        } catch {
          // ignore transient network error
        }
      }

      if (notifyIfUpdated) {
        setLicenseRevision((r) => r + 1);
      }
    },
    [
      adapter.tenantId,
      activeAccountEmail,
      resolvedEntitlement.activeLicense,
      commercialUser,
      onCommercialSessionUpdate,
    ],
  );

  // ALWAYS auto-pull Publisher HQ post-payment provisioning & cloud profile on BOTH Android & Desktop
  // (never blocked by local `starter` state!), on mount, focus, visibility return, and every 30s.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- subscribes to server state (mount, focus, visibility, interval); updates arrive asynchronously
    void pullCloudStateFromServer(false);
    if (typeof window === "undefined") return;
    const onFocus = () => void pullCloudStateFromServer(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void pullCloudStateFromServer(false);
      }
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void pullCloudStateFromServer(false);
      }
    }, 30_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pullCloudStateFromServer]);

  const businessContext = useMemo(
    () =>
      resolveBusinessContext(
        {
          ...storeProfile,
          businessName: storeProfile.businessName || snapshot?.workspaceName || "",
        },
        snapshot?.workspaceName,
        {
          editionId,
          provisionedPack: editionId === "starter" ? null : provisionedPack,
        },
      ),
    [storeProfile, snapshot?.workspaceName, editionId, provisionedPack],
  );

  const adaptedNavItems = useMemo(() => {
    const navCfg = businessContext.nav;
    const hiddenSet = new Set(
      showAllModules || businessContext.adaptationLocked ? [] : navCfg.hiddenTabs,
    );
    const rankMap = new Map<TabId, number>();
    navCfg.priorityCoreOrder.forEach((id, idx) => rankMap.set(id, idx));

    const mapped = NAV_ITEMS.filter((item) => !hiddenSet.has(item.id)).map((item) => {
      const override = businessContext.adaptationLocked ? undefined : navCfg.labelOverrides[item.id];
      return {
        ...item,
        label: override?.label ?? item.label,
        shortLabel: override?.shortLabel ?? item.shortLabel,
      };
    });

    const core = mapped
      .filter((item) => item.group === "core")
      .sort((a, b) => (rankMap.get(a.id) ?? 99) - (rankMap.get(b.id) ?? 99));
    const crm = mapped.filter((item) => item.group === "crm");
    const platform = mapped.filter((item) => item.group === "platform");
    return {
      core,
      crm,
      platform,
      all: [...core, ...crm, ...platform],
      hiddenCount: businessContext.adaptationLocked ? 0 : navCfg.hiddenTabs.length,
    };
  }, [businessContext, showAllModules]);

  // If business context hides the currently selected tab while in Focus Mode, navigate safely.
  // Adjusting state during render (not in an effect): the fallback tab is never hidden, so this settles in one pass.
  if (
    !showAllModules &&
    !businessContext.adaptationLocked &&
    businessContext.nav.hiddenTabs.includes(tab)
  ) {
    setTab(adaptedNavItems.core[0]?.id ?? "inbox");
  }

  useEffect(() => {
    // Scrub legacy unscoped v4 license/edition keys so old Sovereign/Enterprise keys
    // never leak into a Starter UMKM or Trial account on the same browser.
    clearLegacyUnscopedLicenseStorage(adapter.tenantId);
  }, [adapter.tenantId, activeAccountEmail]);

  // --- Real-Time Usage Telemetry Tracker (Duration, Feature, Peak Hour, Region -> Publisher HQ) ---
  const tabEnteredAtRef = useRef<number>(0);
  const trackedOrdersCountRef = useRef<number>(0);

  useEffect(() => {
    tabEnteredAtRef.current = Date.now();
    const sessionId = getOrCreateSessionId();
    const region = detectUserRegionHint(commercialUser?.city || storeProfile.address);
    const platform = commercialUser?.platform ?? detectClientPlatform();
    const email = activeAccountEmail || "guest@umkm.id";
    const business = storeProfile.businessName || commercialUser?.businessName || "";

    const flush = (useBeacon = false) => {
      const elapsedSec = Math.round((Date.now() - tabEnteredAtRef.current) / 1000);
      if (elapsedSec < 4) return;
      tabEnteredAtRef.current = Date.now();
      sendUsageTelemetry(
        {
          tenantEmail: email,
          businessName: business,
          editionId,
          platform,
          region,
          featureKey: tab,
          durationSeconds: elapsedSec,
          sessionId,
        },
        useBeacon,
      );
    };

    // Initial ping after 8s so even short visits record feature & hour telemetry
    const initTimer = window.setTimeout(() => flush(false), 8_000);
    const heartbeat = window.setInterval(() => flush(false), 45_000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    window.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(heartbeat);
      window.removeEventListener("visibilitychange", onVisibility);
      flush(true);
    };
  }, [
    activeAccountEmail,
    commercialUser?.businessName,
    commercialUser?.city,
    commercialUser?.platform,
    editionId,
    storeProfile.address,
    storeProfile.businessName,
    tab,
  ]);

  // Stream anonymized economic/market trend signals when new POS orders are recorded
  useEffect(() => {
    if (!snapshot) return;
    if (trackedOrdersCountRef.current === 0) {
      trackedOrdersCountRef.current = snapshot.orders.length;
      return;
    }
    if (snapshot.orders.length > trackedOrdersCountRef.current) {
      const newest = snapshot.orders[0];
      trackedOrdersCountRef.current = snapshot.orders.length;
      if (newest) {
        const firstItem = newest.items[0];
        const prod = snapshot.products.find((p) => p.id === firstItem?.productId);
        const totalUnits = newest.items.reduce((s, it) => s + (it.quantity || 1), 0);
        const payRaw = (newest.paymentMethod || "qris").toLowerCase();
        const paymentMethod = payRaw.includes("qris")
          ? "qris"
          : payRaw.includes("cod")
            ? "cod"
            : payRaw.includes("tunai") || payRaw.includes("cash")
              ? "cash"
              : "transfer";
        sendMarketSignalTelemetry({
          tenantEmail: activeAccountEmail || "",
          region: detectUserRegionHint(commercialUser?.city || storeProfile.address),
          productCategory: prod?.category || "UMKM Umum",
          productName: firstItem?.productName || "Produk UMKM",
          avgPriceIdr: firstItem?.unitPrice || newest.totalAmount,
          unitsSold: Math.max(1, totalUnits),
          orderValueIdr: newest.totalAmount,
          paymentMethod,
          channel: newest.conversationId ? "whatsapp" : "pos",
          repeatBuyer: snapshot.orders.filter((o) => o.customerPhone === newest.customerPhone).length > 1,
        });
      }
    }
  }, [activeAccountEmail, commercialUser?.city, snapshot, storeProfile.address]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(null);
  const [pendingPosSku, setPendingPosSku] = useState<string | null>(null);
  const [pendingQrProductSku, setPendingQrProductSku] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "success" | "error" } | null>(null);
  const [companionTrigger, setCompanionTrigger] = useState<{
    id: number;
    prompt: string;
    speakImmediately?: boolean;
  } | null>(null);

  const showToast = useCallback((text: string, tone: "success" | "error" | "ok" = "success") => {
    const normalizedTone = tone === "error" ? "error" : "success";
    setToast({ text, tone: normalizedTone });
    notifyAndroid(text);
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4000);
  }, []);

  // Apply dynamic system blueprint updates (Master Data, Accounting COA/Tax, Menus, AI) non-destructively
  useEffect(() => {
    if (editionId === "starter" || !provisionedPack) return;
    const synced = syncWorkspaceWithProvisionedBlueprint({
      tenantId: adapter.tenantId,
      storeProfile,
      pack: provisionedPack,
    });
    if (synced.changed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- subscribes to server state (mount, focus, visibility, interval); updates arrive asynchronously
      setStoreProfile(synced.updatedStoreProfile);
      setBlueprintRevision((r) => r + 1);
      const ver = synced.syncRecord?.blueprintVersion ?? 1;
      showToast(
        `Sistem WACRM diperbarui otomatis sesuai Template "${provisionedPack.templateName}" v${ver} (Menu, Master Data, Akuntansi COA & AI)!`,
      );
    }
  }, [adapter.tenantId, editionId, provisionedPack, storeProfile, showToast]);

  const triggerCompanion = useCallback((prompt: string, speakImmediately = true) => {
    setCompanionTrigger({ id: Date.now(), prompt, speakImmediately });
  }, []);

  const refresh = useCallback(async () => {
    setSyncing(true);
    try {
      const next = await adapter.loadAll();
      setSnapshot(next);
      setStoreProfile(loadStoreProfile(adapter.tenantId, next.workspaceName));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Data workspace belum dapat dimuat.");
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [adapter]);

  useEffect(() => {
    let active = true;
    // Automatically & non-destructively scrub any built-in sample/demo data
    // from existing or fresh installations while preserving 100% of user data.
    scrubAllClientStorageDemoData(adapter.tenantId, {
      businessName: commercialUser?.businessName,
      displayName: commercialUser?.displayName,
      email: commercialUser?.email,
      phone: commercialUser?.phone,
      city: commercialUser?.kabupaten || commercialUser?.city,
      address: commercialUser?.address,
      villageName: commercialUser?.villageName,
      dusun: commercialUser?.dusun,
      kecamatan: commercialUser?.kecamatan,
      kabupaten: commercialUser?.kabupaten,
      provinsi: commercialUser?.provinsi,
      businessSector: commercialUser?.businessSector,
    });

    adapter
      .loadAll()
      .then((next) => {
        if (!active) return;
        const cleanProfile = loadStoreProfile(adapter.tenantId, next.workspaceName);
        setSnapshot(next);
        setStoreProfile(cleanProfile);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Data workspace belum dapat dimuat.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void adapter
          .loadAll()
          .then((next) => {
            if (active) setSnapshot(next);
          })
          .catch(() => undefined);
      }
    }, 25_000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- scrub runs once per adapter by design; commercial profile fields are an intentional mount-time snapshot
  }, [adapter]);

  function handleSaveStoreProfile(next: StoreBusinessProfile) {
    saveStoreProfile(adapter.tenantId, next);
    setStoreProfile(next);
  }

  function handleSelectEdition(
    nextEdition: AppEditionId,
    verifiedLicenseKey?: string,
    maxSeats?: number,
    nextProvisionedPack?: ProvisionedIndustryPack | null,
  ) {
    void maxSeats;
    saveTenantEdition(adapter.tenantId, nextEdition);
    if (nextProvisionedPack && nextEdition !== "starter") {
      saveProvisionedIndustryPack(adapter.tenantId, nextProvisionedPack);
      setProvisionedPack(nextProvisionedPack);
      const synced = syncWorkspaceWithProvisionedBlueprint({
        tenantId: adapter.tenantId,
        storeProfile,
        pack: nextProvisionedPack,
        force: true,
      });
      setStoreProfile(synced.updatedStoreProfile);
      setBlueprintRevision((r) => r + 1);
    } else if (nextEdition === "starter") {
      setProvisionedPack(null);
    }
    if (verifiedLicenseKey) {
      if (commercialUser) {
        const upgraded = upgradeCommercialSessionWithLicense(
          commercialUser,
          nextEdition,
          verifiedLicenseKey,
        );
        onCommercialSessionUpdate?.(upgraded);
      }
    } else if (nextEdition === "starter" && commercialUser) {
      const reverted = revertCommercialSessionToTrial(commercialUser);
      onCommercialSessionUpdate?.(reverted);
    }
    setLicenseRevision((r) => r + 1);
    const ed = getEditionById(nextEdition);
    showToast(
      verifiedLicenseKey
        ? `Lisensi resmi ${ed.name} berhasil diaktifkan! Seluruh menu, template bidang usaha & fitur otomatis disesuaikan.`
        : `Edisi workspace aktif diubah ke ${ed.name} (${ed.badge}).`,
    );
  }

  function handleStartEditionTrial(targetEdition: "pro" | "enterprise") {
    if (!commercialUser) {
      showToast("Silakan masuk akun terlebih dahulu untuk mengaktifkan Trial gratis.", "error");
      setTab("editions");
      return;
    }
    const res = startCommercialEditionTrial(commercialUser, targetEdition);
    if (!res.ok) {
      showToast(res.error || "Trial edisi ini sudah pernah digunakan pada akun ini.", "error");
      setTab("editions");
      return;
    }
    saveTenantEdition(adapter.tenantId, targetEdition);
    onCommercialSessionUpdate?.(res.session);
    setLicenseRevision((r) => r + 1);
    const edName = getEditionById(targetEdition).name;
    showToast(
      `Selamat! Trial Gratis ${res.trialDays} Hari ${edName} aktif sekarang. Setelah ${res.trialDays} hari tanpa License Key, akun otomatis kembali ke Starter UMKM (Gratis Selamanya).`,
    );
  }

  function handleClearLicense() {
    saveTenantEdition(adapter.tenantId, "starter");
    clearLegacyUnscopedLicenseStorage(adapter.tenantId);
    if (commercialUser) {
      const reverted = revertCommercialSessionToTrial(commercialUser);
      onCommercialSessionUpdate?.(reverted);
    }
    setLicenseRevision((r) => r + 1);
  }

  const activeEdition = useMemo(() => getEditionById(editionId), [editionId]);
  const effectiveRole = commercialUser?.role ?? snapshot?.currentRole ?? "owner";
  const trialStatus = useMemo(() => evaluateTrialStatus(commercialUser), [commercialUser]);

  const currentTabAccess = useMemo(
    () => evaluateTabAccess(editionId, effectiveRole, tab),
    [editionId, effectiveRole, tab],
  );
  // Starter UMKM is FREE FOREVER; expired Pro/Enterprise trials gracefully fall back to Starter UMKM (never locked out!)
  const isPreviewRestricted = !currentTabAccess.allowed;

  const quotaSnapshot = useMemo(() => {
    if (!snapshot) return null;
    const enabledAgents = snapshot.aiAgents.filter((a) => a.enabled).length;
    return {
      contacts: evaluateEditionQuota(editionId, "contacts", snapshot.contacts.length),
      channels: evaluateEditionQuota(editionId, "channels", snapshot.channels.length),
      aiAgents: evaluateEditionQuota(editionId, "aiAgents", enabledAgents),
    };
  }, [editionId, snapshot]);

  async function handleSignOutClick() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (onSignOut) {
        onSignOut();
        return;
      }
      await authClient.signOut().catch(() => undefined);
      router.replace("/sign-in");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleStartChat(contact: ContactRecord) {
    try {
      const existing = snapshot?.conversations.find((c) => c.contactId === contact.id);
      if (existing) {
        setActiveConversationId(existing.id);
        setTab("inbox");
        return;
      }
      const created = await adapter.createConversation({
        contactId: contact.id,
        channel: "whatsapp",
        priority: "normal",
        subject: `Percakapan dengan ${contact.displayName}`,
      });
      await refresh();
      setActiveConversationId(created.id);
      setTab("inbox");
      showToast(`Percakapan dengan ${contact.displayName} dibuka.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal membuka percakapan.", "error");
    }
  }

  const unreadTotal = snapshot?.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0) ?? 0;
  const escalationTotal =
    snapshot?.conversations.filter((c) => c.tags.includes("perlu-admin")).length ?? 0;
  const activeAiCount =
    snapshot?.aiAgents.filter(
      (a) => a.enabled && isAiAgentAllowedInEdition(editionId, a.agentKey),
    ).length ?? 0;

  // --- WORKSPACE-WIDE 24/7 AUTONOMOUS AI INBOUND & OUTBOUND DISPATCHER (ZERO CLICK!) ---
  // Automatically handles ALL open conversations across ALL tabs without waiting for the user
  // to open Inbox or click any button. Strictly yields to Human Authority ONLY on credential,
  // financial refund, bank/OTP, contract, or anti-fraud decisions.
  const autonomousHandledInboundIdsRef = useRef<Set<string>>(new Set());
  const autonomousFollowUpIdsRef = useRef<Set<string>>(new Set());
  const autonomousSweepRunningRef = useRef(false);
  const [autonomousHandledCount, setAutonomousHandledCount] = useState(0);

  useEffect(() => {
    if (!snapshot || !adapter.runAiAutoReply) return;
    const csSalesEnabled = snapshot.aiAgents.some(
      (a) =>
        a.agentKey === "cs_sales" &&
        a.enabled &&
        isAiAgentAllowedInEdition(editionId, a.agentKey),
    );
    if (!csSalesEnabled) return;

    let cancelled = false;

    const runWorkspaceAutonomousSweep = async () => {
      if (cancelled || autonomousSweepRunningRef.current || !adapter.runAiAutoReply) return;
      autonomousSweepRunningRef.current = true;
      let didMutate = false;
      try {
        const candidates = snapshot.conversations
          .filter((c) => c.status !== "resolved" && !c.tags.includes("perlu-admin"))
          .slice(0, 8);

        for (const conv of candidates) {
          if (cancelled) break;
          const detail = await adapter.loadConversationDetail(conv.id).catch(() => null);
          if (!detail || detail.messages.length === 0) continue;

          const latest = detail.messages[detail.messages.length - 1];
          // 1) Autonomous Inbound Auto-Reply (Zero-Click!)
          if (
            latest.direction === "inbound" &&
            !autonomousHandledInboundIdsRef.current.has(latest.id)
          ) {
            autonomousHandledInboundIdsRef.current.add(latest.id);
            const result = await adapter.runAiAutoReply(conv.id).catch(() => null);
            if (result) {
              didMutate = true;
              setAutonomousHandledCount((c) => c + 1);
              if (result.escalationRequired) {
                showToast(
                  `🔐 Keputusan Kredensial diperlukan (${conv.contactName}): ${result.escalationReason ?? "Menunggu persetujuan Admin."}`,
                  "error",
                );
              }
            }
            continue;
          }

          // 2) Autonomous Proactive Outbound Follow-Up (Zero-Click for idle leads >= 30 mins!)
          if (
            latest.direction === "outbound" &&
            adapter.runAiProactiveFollowUp &&
            !conv.tags.includes("ai-cross-sell")
          ) {
            const idleMs = Date.now() - new Date(latest.createdAt).getTime();
            const attempt: 1 | 2 = conv.tags.includes("ai-follow-up") ? 2 : 1;
            const followKey = `${conv.id}:${latest.id}:a${attempt}`;
            if (idleMs >= 30 * 60 * 1000 && !autonomousFollowUpIdsRef.current.has(followKey)) {
              autonomousFollowUpIdsRef.current.add(followKey);
              const sentFollow = await adapter
                .runAiProactiveFollowUp(conv.id, attempt)
                .catch(() => null);
              if (sentFollow) {
                didMutate = true;
                setAutonomousHandledCount((c) => c + 1);
              }
            }
          }
        }
        if (didMutate && !cancelled) {
          await refresh();
        }
      } finally {
        autonomousSweepRunningRef.current = false;
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runWorkspaceAutonomousSweep();
    }, 650);
    const intervalId = window.setInterval(() => {
      void runWorkspaceAutonomousSweep();
    }, 12_000);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [adapter, editionId, refresh, showToast, snapshot]);
  const voiceCompanionUnlocked = editionHasFeature(editionId, "voice_companion_24_7");
  const syncedClock = snapshot?.syncedAt
    ? new Date(snapshot.syncedAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "--:--";

  return (
    <div className="flex h-dvh w-full max-w-[100vw] flex-col overflow-hidden bg-[#F5F5F5]">
      {/* TOP BAR (Unified WACRM Enterprise Brand Chrome — Adaptive for 360px+ Android) */}
      <header className="safe-top flex h-13 shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-2.5 shadow-xs sm:h-14 sm:px-4 md:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className="flex shrink-0 items-center gap-1.5 text-left sm:gap-2"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#00A885] font-heading text-sm font-extrabold text-white shadow-xs">
              W
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-heading text-sm font-extrabold tracking-tight text-[#222222] sm:text-base">
                WACRM<span className="text-[#00A885]">.</span>
              </span>
              <span className="hidden rounded bg-[#222222] px-1.5 py-0.5 text-[10px] font-bold text-[#00D4A8] sm:inline">
                v5.3.5
              </span>
            </div>
          </button>
          <span className="hidden text-zinc-300 sm:inline">/</span>
          <button
            type="button"
            onClick={() => setTab("settings")}
            title="Klik untuk ubah profil toko/usaha"
            className="min-w-0 truncate font-heading text-xs font-bold text-[#222222] hover:text-[#00A885] sm:text-sm"
          >
            {storeProfile.businessName}
          </button>
          <button
            type="button"
            onClick={() => setTab("editions")}
            title="Klik untuk lihat & ubah Edisi WACRM"
            className="hidden items-center gap-1 rounded-full border border-[#00A885]/35 bg-[#E6F7F3] px-2.5 py-0.5 font-heading text-[10px] font-bold text-[#008C6F] hover:bg-[#d5f2eb] md:inline-flex"
          >
            <Layers className="h-3 w-3" />
            {activeEdition.name}
          </button>
          {adapter.mode === "neon" && (
            <span className="hidden items-center gap-1 rounded-full border border-[#00A885]/30 bg-[#E6F7F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#006B54] lg:inline-flex">
              <CloudCheck className="h-3.5 w-3.5 text-[#00A885]" />
              Sinkron · {syncedClock}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              escalationTotal > 0
                ? "border-amber-400 bg-amber-50 text-amber-900 shadow-xs"
                : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
            title={
              escalationTotal > 0
                ? `${escalationTotal} chat kredensial/sensitif menunggu keputusan Anda di Kotak Masuk.`
                : "AI Auto-Reply 24/7 aktif penuh di latar belakang (masuk & keluar tanpa klik)."
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                escalationTotal > 0 ? "animate-ping bg-amber-500" : "animate-pulse bg-emerald-500"
              }`}
            />
            <span className="hidden sm:inline">
              {escalationTotal > 0
                ? `Kredensial (${escalationTotal})`
                : `AI Otonom 24/7${autonomousHandledCount > 0 ? ` · ${autonomousHandledCount}` : ""}`}
            </span>
            <span className="sm:hidden">
              {escalationTotal > 0 ? `🔐 ${escalationTotal}` : "AI 24/7"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCompactMode((prev) => {
                const next = !prev;
                showToast(
                  next
                    ? "Mode Ringkas UMKM Aktif — hanya menampilkan 5 menu inti harian agar cepat & tidak ribet!"
                    : "Mode Lengkap Enterprise Aktif — seluruh modul ditampilkan.",
                );
                return next;
              });
            }}
            className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition md:inline-flex ${
              compactMode
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
            title="Saklar tampilan Mode Ringkas UMKM vs Mode Lengkap Enterprise"
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            <span>{compactMode ? "Mode Ringkas" : "Ringkas"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab(businessContext.adaptationLocked ? "editions" : "settings")}
            className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition lg:inline-flex ${
              businessContext.adaptationLocked
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : editionId === "sovereign"
                  ? "border-violet-400 bg-violet-50 text-violet-800 hover:bg-violet-100"
                  : "border-[#00A885]/35 bg-[#E6F7F3] text-[#008C6F] hover:bg-[#d5f2eb]"
            }`}
            title={
              businessContext.adaptationLocked
                ? "Mode Standar UMKM — Berlangganan Growth Pro / Enterprise / Sovereign FULL untuk membuka penyesuaian bidang usaha 12 sektor."
                : `Konteks bisnis aktif: ${businessContext.fullLabel} (${businessContext.tierMeta?.badgeLabel ?? ""}). Klik untuk ubah.`
            }
          >
            {businessContext.adaptationLocked ? (
              <Lock className="h-3 w-3 text-amber-600" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[#00A885]" />
            )}
            <span>
              {businessContext.adaptationLocked
                ? "Standar UMKM · Upgrade"
                : editionId === "sovereign"
                  ? `${businessContext.shortLabel} · FULL`
                  : businessContext.shortLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              primeMobileSpeechEngine();
              playWarmActivationChime();
              setCompanionOpenSignal((s) => s + 1);
            }}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-heading text-xs font-bold ring-1 transition ${
              voiceCompanionUnlocked
                ? "bg-[#00A885] text-white ring-[#00A885] shadow-xs hover:bg-[#008C6F]"
                : "bg-[#E6F7F3] text-[#008C6F] ring-[#00A885]/35 hover:bg-[#d5f2eb]"
            }`}
            title="Buka Asisten Pribadi & Pemandu Suara AI 24/7 (Suara Ramah & Hangat)"
          >
            {voiceCompanionUnlocked ? (
              <Mic className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
            )}
            <span className="hidden sm:inline">
              {voiceCompanionUnlocked ? "Asisten Suara 24/7" : "Asisten Suara AI"}
            </span>
          </button>
          <Link
            href="/privacy"
            title="Kebijakan Privasi Resmi WACRM (UU PDP No. 27/2022)"
            className="hidden items-center gap-1.5 rounded border border-[#00A885]/35 bg-[#E6F7F3] px-2.5 py-1.5 font-heading text-[11px] font-bold text-[#008C6F] transition hover:bg-[#00A885] hover:text-white lg:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Privasi (UU PDP)</span>
          </Link>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Muat ulang & sinkronkan data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-emerald-600" : ""}`} />
            <span className="hidden md:inline">{syncing ? "Sinkron..." : "Sync"}</span>
          </button>
          {commercialUser && (
            <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] xl:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span className="max-w-[140px] truncate font-bold text-slate-800">{commercialUser.displayName}</span>
              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                {effectiveRole}
              </span>
            </div>
          )}
          {onSignOut || adapter.mode === "neon" ? (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOutClick()}
              aria-label="Keluar (Sign Out) dari sesi WACRM"
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50 sm:px-3"
              title="Keluar (Sign Out) dari sesi WACRM"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden min-[400px]:inline">{signingOut ? "Keluar..." : "Sign Out"}</span>
            </button>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-1.5 rounded bg-[#222222] px-3 py-1.5 font-heading text-xs font-bold text-white hover:bg-[#00A885]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Masuk</span>
            </Link>
          )}
        </div>
      </header>

      {/* BODY: Desktop Sidebar + Main View */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <nav className="hidden w-60 shrink-0 flex-col justify-between overflow-y-auto border-r border-zinc-200 bg-white p-3 md:flex">
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between px-3">
                <p className="font-heading text-[10px] font-extrabold uppercase tracking-wider text-[#00A885]">
                  Operasional {businessContext.shortLabel}
                </p>
                {adaptedNavItems.hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllModules((prev) => !prev)}
                    className="text-[10px] font-bold text-slate-500 underline-offset-2 hover:text-[#00A885] hover:underline"
                    title={
                      showAllModules
                        ? "Sembunyikan modul yang kurang relevan untuk bidang usaha ini"
                        : "Tampilkan seluruh modul ERP/Gudang/QR lainnya"
                    }
                  >
                    {showAllModules ? "Mode Fokus" : `+${adaptedNavItems.hiddenCount} Modul`}
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {(compactMode
                  ? adaptedNavItems.all.filter((n) =>
                      businessContext.nav.priorityCoreOrder
                        .slice(0, 5)
                        .concat(["settings"])
                        .includes(n.id),
                    )
                  : adaptedNavItems.core
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const access = evaluateTabAccess(editionId, effectiveRole, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold transition ${
                        active
                          ? "bg-[#E6F7F3] text-[#008C6F]"
                          : access.allowed
                            ? "text-[#444444] hover:bg-[#F5F5F5] hover:text-[#222222]"
                            : "text-[#888888] hover:bg-[#F5F5F5]"
                      }`}
                      title={access.allowed ? item.label : access.reason ?? "Terkunci oleh Edisi/Role"}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? "text-[#00A885]" : "text-[#797979]"}`} />
                        {item.label}
                      </span>
                      {!access.allowed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          {access.requiredEditionId === "pro"
                            ? "Pro"
                            : access.requiredEditionId === "enterprise"
                              ? "Ent"
                              : "Sov"}
                        </span>
                      ) : item.id === "inbox" && (unreadTotal > 0 || escalationTotal > 0) ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                            escalationTotal > 0 ? "bg-amber-600" : "bg-emerald-600"
                          }`}
                        >
                          {escalationTotal > 0 ? `${escalationTotal}!` : unreadTotal}
                        </span>
                      ) : item.id === "ai" ? (
                        <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold text-cyan-800">
                          {activeEdition.limits.maxAiAgents}/9 AI
                        </span>
                      ) : item.id === "pos" && snapshot && snapshot.orders.length > 0 ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {snapshot.orders.length}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {!compactMode && (
            <div>
              <p className="mb-1.5 px-3 font-heading text-[10px] font-extrabold uppercase tracking-wider text-[#797979]">
                CRM &amp; Kanal
              </p>
              <div className="space-y-1">
                {adaptedNavItems.crm.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const access = evaluateTabAccess(editionId, effectiveRole, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold transition ${
                        active
                          ? "bg-[#E6F7F3] text-[#008C6F]"
                          : access.allowed
                            ? "text-[#444444] hover:bg-[#F5F5F5] hover:text-[#222222]"
                            : "text-[#888888] hover:bg-[#F5F5F5]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? "text-[#00A885]" : "text-[#797979]"}`} />
                        {item.label}
                      </span>
                      {!access.allowed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          {access.requiredEditionId === "pro" ? "Pro" : "Ent"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            <div>
              <p className="mb-1.5 px-3 font-heading text-[10px] font-extrabold uppercase tracking-wider text-[#222222]">
                Platform &amp; Edisi v5.3.5
              </p>
              <div className="space-y-1">
                {adaptedNavItems.platform.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const access = evaluateTabAccess(editionId, effectiveRole, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold transition ${
                        active
                          ? "bg-[#E6F7F3] text-[#008C6F]"
                          : access.allowed
                            ? "text-[#444444] hover:bg-[#F5F5F5] hover:text-[#222222]"
                            : "text-[#888888] hover:bg-[#F5F5F5]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? "text-[#00A885]" : "text-[#797979]"}`} />
                        {item.label}
                      </span>
                      {!access.allowed ? (
                        <Lock className="h-3.5 w-3.5 text-amber-500" />
                      ) : item.id === "editions" ? (
                        <span className="rounded-full bg-[#222222] px-2 py-0.5 text-[10px] font-bold text-[#00D4A8]">
                          {activeEdition.id.toUpperCase()}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#00A885]/30 bg-[#E6F7F3] p-3 text-xs">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate font-heading font-extrabold text-[#222222]">{activeEdition.name}</p>
              <button
                type="button"
                onClick={() => setTab("editions")}
                className="text-[10px] font-bold text-[#00A885] hover:underline"
              >
                Upgrade
              </button>
            </div>
            {quotaSnapshot && (
              <div className="mt-2 space-y-1 text-[10px] text-[#333333]">
                <div className="flex justify-between">
                  <span>Kontak CRM</span>
                  <strong className={!quotaSnapshot.contacts.withinQuota ? "text-rose-600" : ""}>
                    {quotaSnapshot.contacts.label}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Kanal</span>
                  <strong className={!quotaSnapshot.channels.withinQuota ? "text-rose-600" : ""}>
                    {quotaSnapshot.channels.label}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Agen AI</span>
                  <strong className={!quotaSnapshot.aiAgents.withinQuota ? "text-rose-600" : ""}>
                    {quotaSnapshot.aiAgents.label}
                  </strong>
                </div>
              </div>
            )}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 border-t border-[#00A885]/20 pt-2 text-[10px]">
              <Link
                href="/privacy"
                className="inline-flex items-center gap-1 font-bold text-[#008C6F] hover:text-[#00A885] hover:underline"
              >
                <ShieldCheck className="h-3 w-3 text-[#00A885]" />
                Privasi (UU PDP)
              </Link>
              <Link href="/terms" className="text-[#555555] hover:text-[#00A885] hover:underline">
                Syarat &amp; Legal
              </Link>
            </div>
          </div>
        </nav>

        {/* MAIN CONTENT */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {/* EDITION & TRIAL STATUS BANNER (Starter UMKM = Free Forever; Pro = 14d Trial; Enterprise = 7d Trial) */}
          {commercialUser && !resolvedEntitlement.isLicensed && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
                trialStatus.isTrial && !trialStatus.isExpired
                  ? "border-cyan-500/40 bg-slate-900 text-cyan-100"
                  : trialStatus.isExpired
                    ? "border-amber-500/40 bg-amber-950/95 text-amber-100"
                    : "border-emerald-500/30 bg-emerald-950/95 text-emerald-100"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                  {trialStatus.isTrial && !trialStatus.isExpired
                    ? `Trial ${trialStatus.totalTrialDays} Hari · ${activeEdition.name}`
                    : "Starter UMKM · Gratis Selamanya"}
                </span>
                <span className="font-semibold">{trialStatus.label}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {editionId === "starter" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartEditionTrial("pro")}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-400"
                    >
                      <Sparkles className="h-3 w-3" /> Trial 14h Growth Pro
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEditionTrial("enterprise")}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-violet-400"
                    >
                      <Sparkles className="h-3 w-3" /> Trial 7h Enterprise
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setTab("editions")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <KeyRound className="h-3.5 w-3.5" /> License Key
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              Memuat ruang kerja bisnis...
            </div>
          ) : error && !snapshot ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-red-700">{error}</p>
              <button
                type="button"
                onClick={() => void refresh()}
                className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Coba Lagi
              </button>
            </div>
          ) : snapshot ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* PREVIEW-ONLY BANNER WHEN MODULE IS ABOVE ACTIVE EDITION */}
              {isPreviewRestricted && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#00A885]/40 bg-[#222222] px-4 py-3 text-xs text-white">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#00A885]/20 text-[#00D4A8]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-heading font-extrabold text-[#00D4A8]">
                        Mode Pratinjau Tampilan — Tombol Aksi Dibatasi ({activeEdition.name})
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-300">
                        {currentTabAccess.reason ||
                          `Modul ini membutuhkan minimal edisi ${currentTabAccess.requiredEditionName}. Coba gratis dengan Trial atau aktifkan License Key untuk membuka seluruh tombol & otomatisasi.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {currentTabAccess.requiredEditionId === "pro" && (
                      <button
                        type="button"
                        onClick={() => handleStartEditionTrial("pro")}
                        className="inline-flex items-center gap-1.5 rounded bg-white/15 px-3.5 py-2 font-heading text-xs font-extrabold text-white hover:bg-white/25"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#00D4A8]" /> Coba Gratis 14 Hari Pro
                      </button>
                    )}
                    {currentTabAccess.requiredEditionId === "enterprise" && (
                      <button
                        type="button"
                        onClick={() => handleStartEditionTrial("enterprise")}
                        className="inline-flex items-center gap-1.5 rounded bg-white/15 px-3.5 py-2 font-heading text-xs font-extrabold text-white hover:bg-white/25"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#00D4A8]" /> Coba Gratis 7 Hari Enterprise
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab("editions")}
                      className="inline-flex items-center gap-1.5 rounded bg-[#00A885] px-3.5 py-2 font-heading text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#008C6F]"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Buka dengan License Key
                    </button>
                  </div>
                </div>
              )}

              <div
                aria-disabled={isPreviewRestricted || undefined}
                data-preview-locked={isPreviewRestricted ? "true" : "false"}
                className={`relative flex min-h-0 flex-1 flex-col ${
                  isPreviewRestricted ? "overflow-y-auto select-none" : "overflow-hidden"
                }`}
              >
                <div
                  className={`flex min-h-0 flex-1 flex-col ${
                    isPreviewRestricted ? "pointer-events-none opacity-85" : "overflow-hidden"
                  }`}
                >
              {tab === "inbox" && (
                <InboxView
                  key={activeConversationId ?? "default-inbox"}
                  adapter={adapter}
                  editionId={editionId}
                  conversations={snapshot.conversations}
                  contacts={snapshot.contacts}
                  channels={snapshot.channels}
                  quickReplies={snapshot.quickReplies}
                  members={snapshot.members}
                  initialConversationId={activeConversationId}
                  onUpgradeRequest={() => setTab("editions")}
                  onRefresh={refresh}
                  onOpenPos={(orderId) => {
                    if (orderId) setHighlightOrderId(orderId);
                    setTab("pos");
                  }}
                  onToast={showToast}
                />
              )}
              {tab === "master" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <MasterDataView
                    adapter={adapter}
                    editionId={editionId}
                    provisionedPack={editionId === "starter" ? null : provisionedPack}
                    blueprintRevision={blueprintRevision}
                    storeProfile={storeProfile}
                    products={snapshot.products}
                    suppliers={snapshot.suppliers}
                    contacts={snapshot.contacts}
                    onRefresh={refresh}
                    onUpgradeRequest={() => setTab("editions")}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                    onOpenQrGenerator={(sku) => {
                      if (editionHasFeature(editionId, "qr_camera_fifo_scanner")) {
                        setPendingQrProductSku(sku ?? null);
                        setTab("qr_scanner");
                      } else {
                        setTab("editions");
                        showToast(
                          "Aktifkan Uji Coba Gratis Pro 14 Hari untuk menggunakan Generator & Scanner QR Barang Datang.",
                          "error",
                        );
                      }
                    }}
                  />
                </div>
              )}
              {tab === "ai" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <AiAgentsView
                    adapter={adapter}
                    editionId={editionId}
                    agents={snapshot.aiAgents}
                    knowledge={snapshot.aiKnowledge}
                    incidents={snapshot.aiIncidents}
                    onUpgradeRequest={() => setTab("editions")}
                    onRefresh={refresh}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "seo_growth" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <SeoGrowthView
                    adapter={adapter}
                    editionId={editionId}
                    storeProfile={storeProfile}
                    onUpdateStoreProfile={handleSaveStoreProfile}
                    products={snapshot.products}
                    onOpenEditions={() => setTab("editions")}
                    onRefresh={refresh}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "community" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <CommunityHubView
                    editionId={editionId}
                    accountEmail={activeAccountEmail}
                    displayName={commercialUser?.displayName}
                    businessName={storeProfile.businessName || snapshot.workspaceName}
                    defaultCity={commercialUser?.city || storeProfile.address}
                    onNavigateTab={(nextTab) => setTab(nextTab as TabId)}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "editions" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <EditionsView
                    key={`${adapter.tenantId}-${activeAccountEmail ?? "anon"}-${editionId}`}
                    tenantId={adapter.tenantId}
                    accountEmail={activeAccountEmail}
                    workspaceName={storeProfile.businessName || snapshot.workspaceName}
                    currentEditionId={editionId}
                    activeLicense={resolvedEntitlement.activeLicense}
                    provisionedPack={provisionedPack}
                    onSyncCloudNow={async () => {
                      await pullCloudStateFromServer(true);
                      showToast("Sinkronisasi Cloud Android ↔ Desktop ↔ Publisher HQ selesai!");
                    }}
                    isTrialActive={resolvedEntitlement.isTrialActive}
                    trialEndsAt={resolvedEntitlement.trialEndsAt}
                    usedTrialEditions={commercialUser?.usedTrialEditions}
                    activeAgentsCount={activeAiCount}
                    membersCount={snapshot.members.length}
                    contactsCount={snapshot.contacts.length}
                    productsCount={snapshot.products.length}
                    channelsCount={snapshot.channels.length}
                    onSelectEdition={handleSelectEdition}
                    onStartTrial={handleStartEditionTrial}
                    onClearLicense={handleClearLicense}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "operations_vertical" && (
                <div className="flex-1 overflow-y-auto bg-[#F1F5F9] p-3 text-[#0F172A] sm:p-6">
                  <VerticalOperationsView
                    tenantId={adapter.tenantId}
                    editionId={editionId}
                    provisionedPack={editionId === "starter" ? null : provisionedPack}
                    storeProfile={storeProfile}
                    contacts={snapshot.contacts}
                    onUpgradeRequest={() => setTab("editions")}
                    onSaveBusinessModel={(modelId) => {
                      const nextProfile: StoreBusinessProfile = {
                        ...storeProfile,
                        businessModel: modelId,
                      };
                      saveStoreProfile(adapter.tenantId, nextProfile);
                      setStoreProfile(nextProfile);
                    }}
                    onCreateAccountingEntry={async (input) => {
                      await adapter.createAccountingEntry(input);
                      await refresh();
                    }}
                    onNotify={(msg) => showToast(msg, "success")}
                  />
                </div>
              )}
              {tab === "pos" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <PosView
                    key={`${highlightOrderId ?? "pos"}-${pendingPosSku ?? "none"}`}
                    adapter={adapter}
                    editionId={editionId}
                    storeProfile={storeProfile}
                    products={snapshot.products}
                    orders={snapshot.orders}
                    highlightOrderId={highlightOrderId}
                    onClearHighlight={() => setHighlightOrderId(null)}
                    initialScannedSku={pendingPosSku}
                    onClearScannedSku={() => setPendingPosSku(null)}
                    onOpenEditions={() => setTab("editions")}
                    onRefresh={refresh}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "qr_scanner" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <QrScannerStudio
                    key={pendingQrProductSku ?? "qr-default"}
                    tenantId={adapter.tenantId}
                    products={snapshot.products}
                    suppliers={snapshot.suppliers}
                    orders={snapshot.orders}
                    storeProfile={storeProfile}
                    initialProductSku={pendingQrProductSku}
                    onClearInitialProductSku={() => setPendingQrProductSku(null)}
                    onCreateProduct={async (input) => {
                      const created = await adapter.createProduct(input);
                      await refresh();
                      return created;
                    }}
                    onAdjustProductStock={async (productId, newStockQty, note) => {
                      await adapter.updateProduct(productId, {
                        stockQty: newStockQty,
                        stockReason: note,
                      });
                      await refresh();
                    }}
                    onRecordAccountingEntry={async (entry) => {
                      const amount = Math.max(entry.debit, entry.credit);
                      if (amount > 0) {
                        await adapter.createAccountingEntry({
                          kind:
                            entry.accountType === "revenue"
                              ? "income"
                              : entry.accountType === "equity"
                                ? "capital"
                                : "expense",
                          categoryName: entry.accountName,
                          amount,
                          description: entry.description,
                        });
                        await refresh();
                      }
                    }}
                    onOpenPosWithSku={(sku) => {
                      setPendingPosSku(sku);
                      setTab("pos");
                    }}
                    onOpenMasterData={() => setTab("master")}
                    onNotify={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "forecast" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <MarketForecastView
                    tenantId={adapter.tenantId}
                    editionId={editionId}
                    products={snapshot.products}
                    orders={snapshot.orders}
                    conversations={snapshot.conversations}
                    contacts={snapshot.contacts}
                    report={snapshot.financialReport}
                    storeProfile={storeProfile}
                    onCreateProduct={async (input) => {
                      await adapter.createProduct(input);
                      await refresh();
                    }}
                    onOpenMarketingStrategy={() => setTab("marketing_strategy")}
                    onOpenEditions={() => setTab("editions")}
                    onNotify={(msg) => showToast(msg, "success")}
                  />
                </div>
              )}
              {tab === "erp" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <ErpView
                    adapter={adapter}
                    editionId={editionId}
                    storeProfile={storeProfile}
                    products={snapshot.products}
                    orders={snapshot.orders}
                    suppliers={snapshot.suppliers}
                    movements={snapshot.stockMovements}
                    onOpenQrGenerator={(sku) => {
                      if (editionHasFeature(editionId, "qr_camera_fifo_scanner")) {
                        setPendingQrProductSku(sku ?? null);
                        setTab("qr_scanner");
                      } else {
                        setTab("editions");
                        showToast(
                          "Aktifkan Uji Coba Gratis Pro 14 Hari untuk menggunakan Generator & Scanner QR Barang Datang.",
                          "error",
                        );
                      }
                    }}
                    onOpenEditions={() => setTab("editions")}
                    onRefresh={refresh}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "accounting" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <AccountingView
                    adapter={adapter}
                    editionId={editionId}
                    businessContext={businessContext}
                    provisionedPack={editionId === "starter" ? null : provisionedPack}
                    storeProfile={storeProfile}
                    entries={snapshot.accountingEntries}
                    orders={snapshot.orders}
                    products={snapshot.products}
                    report={snapshot.financialReport}
                    onOpenEditions={() => setTab("editions")}
                    onRefresh={refresh}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "hrd_payroll" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <HrdPayrollView
                    tenantId={adapter.tenantId}
                    editionId={editionId}
                    storeProfile={storeProfile}
                    onPostPayrollToAccounting={async (payrollSum) => {
                      await adapter.createAccountingEntry({
                        kind: "expense",
                        categoryName: "6102 · Beban Gaji, BPJS & PPh 21 Karyawan",
                        amount: payrollSum.totalCompanyCostIdr,
                        description: `Payroll ${payrollSum.periodLabel} · THP Rp ${payrollSum.totalTakeHomePayIdr.toLocaleString("id-ID")} · PPh 21 Rp ${payrollSum.totalPph21Idr.toLocaleString("id-ID")} · BPJS Corp Rp ${payrollSum.totalCompanyBpjsIdr.toLocaleString("id-ID")}`,
                      });
                      await refresh();
                    }}
                    onOpenEditions={() => setTab("editions")}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "marketing_strategy" && (
                <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100">
                  <EnterpriseMarketingStrategyView
                    tenantId={adapter.tenantId}
                    editionId={editionId}
                    storeProfile={storeProfile}
                    products={snapshot.products}
                    orders={snapshot.orders}
                    contacts={snapshot.contacts}
                    conversations={snapshot.conversations}
                    report={snapshot.financialReport}
                    onOpenMarketForecast={() => setTab("forecast")}
                    onOpenEditions={() => setTab("editions")}
                    onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
                  />
                </div>
              )}
              {tab === "contacts" && (
                <ContactsView
                  adapter={adapter}
                  editionId={editionId}
                  businessName={storeProfile.businessName || snapshot.workspaceName}
                  contacts={snapshot.contacts}
                  orders={snapshot.orders}
                  onUpgradeRequest={() => setTab("editions")}
                  onRefresh={refresh}
                  onStartChat={handleStartChat}
                  onToast={showToast}
                />
              )}
              {tab === "channels" && (
                <ChannelsView
                  adapter={adapter}
                  editionId={editionId}
                  channels={snapshot.channels}
                  onUpgradeRequest={() => setTab("editions")}
                  onRefresh={refresh}
                  onAskCompanion={triggerCompanion}
                  onToast={showToast}
                />
              )}
              {tab === "templates" && (
                <TemplatesView
                  adapter={adapter}
                  quickReplies={snapshot.quickReplies}
                  templates={snapshot.templates}
                  storeProfile={storeProfile}
                  products={snapshot.products}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}
              {tab === "analytics" && (
                <AnalyticsView
                  analytics={snapshot.analytics}
                  editionId={editionId}
                  onUpgradeRequest={() => setTab("editions")}
                />
              )}
              {tab === "settings" && (
                <SettingsView
                  adapter={adapter}
                  editionId={editionId}
                  licenseMaxSeats={licenseMaxSeats}
                  commercialUser={commercialUser}
                  workspaceName={snapshot.workspaceName}
                  workspaceSlug={snapshot.workspaceSlug}
                  storeProfile={storeProfile}
                  provisionedPack={provisionedPack}
                  onSyncCloudNow={async () => {
                    await pullCloudStateFromServer(true);
                    showToast("Sinkronisasi Cloud Android ↔ Desktop ↔ Publisher HQ selesai!");
                  }}
                  onSaveStoreProfile={handleSaveStoreProfile}
                  onUpgradeRequest={() => setTab("editions")}
                  currentRole={effectiveRole}
                  members={snapshot.members}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}
                </div>
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {/* MOBILE / ANDROID SCROLLABLE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Navigasi modul mobile"
        className="safe-bottom no-scrollbar flex shrink-0 snap-x overflow-x-auto border-t border-zinc-200 bg-white md:hidden"
      >
        {adaptedNavItems.all.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const access = evaluateTabAccess(editionId, effectiveRole, item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex min-w-[68px] shrink-0 snap-start flex-col items-center justify-center gap-0.5 px-2 py-2.5 text-[10px] font-semibold transition ${
                active
                  ? "border-t-2 border-[#00A885] bg-[#E6F7F3] font-bold text-[#00695C]"
                  : access.allowed
                    ? "text-[#334155]"
                    : "text-[#64748B]"
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="truncate">{item.shortLabel}</span>
              {!access.allowed && (
                <span className="absolute right-1.5 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <Lock className="h-2.5 w-2.5" />
                </span>
              )}
              {access.allowed && item.id === "inbox" && unreadTotal > 0 && (
                <span className="absolute right-2 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#00A885] px-1 text-[9px] font-bold text-white">
                  {unreadTotal}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 24/7 PERSONAL AI COMPANION (WARM HUMAN VOICE + TEXT + CONTINUOUS MEMORY) */}
      {snapshot && (
        <AiCompanion
          adapter={adapter}
          editionId={editionId}
          provisionedPack={editionId === "starter" ? null : provisionedPack}
          userName={commercialUser?.displayName}
          snapshot={snapshot}
          storeProfile={storeProfile}
          activeTab={tab}
          onNavigateTab={(nextTab) => setTab(nextTab as TabId)}
          onUpgradeRequest={() => setTab("editions")}
          onStartEnterpriseTrial={() => handleStartEditionTrial("enterprise")}
          onRefresh={refresh}
          onToast={(msg, tone) => showToast(msg, tone === "error" ? "error" : "success")}
          externalPrompt={companionTrigger}
          externalOpenSignal={companionOpenSignal}
        />
      )}

      {/* TOAST */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-xl md:bottom-6 ${
            toast.tone === "error" ? "bg-rose-600" : "bg-[#222222]"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
