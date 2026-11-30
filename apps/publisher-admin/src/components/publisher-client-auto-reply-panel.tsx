"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BellRing,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  Power,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  buildWhatsappDeepLink,
  normalizeWhatsappNumber,
  type PublisherAiAgentConfig,
} from "@/lib/publisher-ai-agents";
import {
  composeClientRightsWhatsappMessage,
  computeDaysUntilExpiry,
  formatIndonesianDate,
  resolveClientLiveContextFromState,
  scanClientExpiryAlerts,
  type ClientChatThread,
  type ClientNotificationType,
  type ClientWhatsappNotificationLog,
  type PublisherWhatsappGatewayConfig,
} from "@/lib/publisher-client-ai-engine";
import { PUBLISHER_EDITIONS } from "@/lib/license-engine";
import type { PublisherEmsState } from "@/lib/publisher-types";

interface PublisherClientAutoReplyPanelProps {
  mode: "client_chat" | "wa_notifications";
  state: PublisherEmsState;
  agents: PublisherAiAgentConfig[];
  clientThreads: ClientChatThread[];
  notificationLogs: ClientWhatsappNotificationLog[];
  gatewayConfig: PublisherWhatsappGatewayConfig;
  serverGatewayMode: "meta_cloud_api" | "evolution_api" | "whatsapp_deeplink";
  syncingChat: boolean;
  onSyncChat: () => void;
  onUpdateGatewayConfig: (patch: Partial<PublisherWhatsappGatewayConfig>) => void;
  onSendClientChat: (params: {
    mode: "client_sim" | "admin_reply" | "ai_regenerate";
    threadKey: string;
    tenantId?: string;
    clientName: string;
    companyName: string;
    email: string;
    whatsapp: string;
    message: string;
    sendToWhatsapp?: boolean;
  }) => Promise<void>;
  onToggleThreadAutoReply: (threadId: string, enabled: boolean) => void;
  onDispatchWhatsappNotification: (params: {
    tenantId: string;
    clientName: string;
    companyName: string;
    email: string;
    whatsapp: string;
    type: ClientNotificationType;
    editionId?: PublisherEmsState["licenses"][number]["editionId"];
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
  }) => Promise<ClientWhatsappNotificationLog | null>;
  onDispatchBatchExpiryAlerts: () => Promise<void>;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

const CLIENT_QUICK_TEST_PROMPTS = [
  {
    label: "📱 Instalasi APK Android v5.3.5",
    text: "Bagaimana cara install Android APK WACRM v5.3.5 yang benar dan izin kamera/mikrofon?",
  },
  {
    label: "📝 Pengisian Form yang Benar",
    text: "Tolong pandu cara mengisi formulir pendaftaran, bidang usaha 12 sektor & input produk SKU yang benar.",
  },
  {
    label: "⏳ Cek Kadaluarsa & Hak Klien",
    text: "Kapan tanggal kadaluarsa lisensi akun saya dan apa saja hak klien resmi saya?",
  },
  {
    label: "🖨️ Printer Thermal & WhatsApp",
    text: "Bagaimana cara menghubungkan printer thermal bluetooth 58mm dan WhatsApp Cloud API?",
  },
];

const NOTIFICATION_TYPE_OPTIONS: Array<{
  id: ClientNotificationType;
  label: string;
  agent: string;
}> = [
  { id: "license_expiry_warning", label: "Peringatan Tanggal Kadaluarsa Lisensi", agent: "Damar AI" },
  { id: "license_status_change", label: "Perubahan Status Lisensi / Paket / Aktivasi", agent: "Damar AI" },
  { id: "profile_data_change", label: "Konfirmasi Perubahan Data Profil Pelanggan", agent: "Damar AI" },
  { id: "industry_pack_provisioned", label: "Aktivasi Template & Piranti Bidang Usaha", agent: "Sinta AI" },
  { id: "billing_invoice_notice", label: "Pemberitahuan Tagihan / Pelunasan Invoice", agent: "Raka AI" },
  { id: "client_rights_welcome", label: "Ringkasan Hak Klien & Panduan Mulai Cepat", agent: "Nadia AI" },
  { id: "system_update_notice", label: "Pembaruan Sistem & APK WACRM v5.3.5", agent: "Sinta AI" },
];

export function PublisherClientAutoReplyPanel({
  mode,
  state,
  agents,
  clientThreads,
  notificationLogs,
  gatewayConfig,
  serverGatewayMode,
  syncingChat,
  onSyncChat,
  onUpdateGatewayConfig,
  onSendClientChat,
  onToggleThreadAutoReply,
  onDispatchWhatsappNotification,
  onDispatchBatchExpiryAlerts,
  onToast,
}: PublisherClientAutoReplyPanelProps) {
  // Build unified directory combining real inbound chat threads + all registered tenants in M03
  const unifiedThreads = useMemo(() => {
    const byEmail = new Map<string, ClientChatThread>();
    for (const th of clientThreads) {
      const k = (th.email || th.whatsapp || th.id).toLowerCase();
      byEmail.set(k, th);
    }
    const merged: ClientChatThread[] = [...clientThreads];
    for (const t of state.tenants) {
      const k = (t.picEmail || t.picWhatsapp || t.id).toLowerCase();
      if (byEmail.has(k)) continue;
      const lic = state.licenses.find((l) => l.tenantId === t.id);
      merged.push({
        id: `tenant-thread-${t.id}`,
        tenantId: t.id,
        clientName: t.picName || t.companyName,
        companyName: t.companyName,
        email: t.picEmail,
        whatsapp: t.picWhatsapp,
        editionId: lic?.editionId ?? "starter",
        licenseStatus: lic?.status ?? t.status,
        licenseKey: lic?.licenseKey ?? null,
        expiresAt: lic?.expiresAt ?? null,
        channel: t.syncedFromLive ? "client_app" : "whatsapp",
        autoReplyEnabled: true,
        status: "ai_handled",
        unreadCount: 0,
        lastAgentName: "Siap Auto-Reply 5 Agen AI",
        messages: [],
        createdAt: t.createdAt,
        updatedAt: t.createdAt,
      });
    }
    return merged;
  }, [clientThreads, state.tenants, state.licenses]);

  const [selectedThreadId, setSelectedThreadId] = useState<string>(unifiedThreads[0]?.id ?? "");
  const [threadFilter, setThreadFilter] = useState<"all" | "credential" | "autonomous">("all");
  const [showManualTools, setShowManualTools] = useState(false);
  const [chatText, setChatText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // WA Notification Composer State
  const [selectedTenantId, setSelectedTenantId] = useState<string>(state.tenants[0]?.id ?? "");
  const [notifType, setNotifType] = useState<ClientNotificationType>("license_expiry_warning");
  const [customNote, setCustomNote] = useState("");
  const [customMessageOverride, setCustomMessageOverride] = useState("");
  const [sendingNotif, setSendingNotif] = useState(false);
  const [sendingBatch, setSendingBatch] = useState(false);
  const [showGatewayForm, setShowGatewayForm] = useState(false);

  const activeThread =
    unifiedThreads.find((t) => t.id === selectedThreadId) ?? unifiedThreads[0] ?? null;

  const expiryAlerts = useMemo(
    () => scanClientExpiryAlerts(state.tenants, state.licenses, notificationLogs),
    [state.tenants, state.licenses, notificationLogs],
  );

  const selectedTenant =
    state.tenants.find((t) => t.id === selectedTenantId) ?? state.tenants[0] ?? null;
  const selectedTenantLicense = selectedTenant
    ? state.licenses.find((l) => l.tenantId === selectedTenant.id) ?? null
    : null;

  const composedPreview = useMemo(() => {
    if (!selectedTenant) return null;
    return composeClientRightsWhatsappMessage({
      type: notifType,
      clientName: selectedTenant.picName || selectedTenant.companyName,
      companyName: selectedTenant.companyName,
      editionId: selectedTenantLicense?.editionId ?? "starter",
      licenseKey: selectedTenantLicense?.licenseKey ?? null,
      licenseStatus: selectedTenantLicense?.status ?? selectedTenant.status,
      expiresAt: selectedTenantLicense?.expiresAt ?? null,
      daysRemaining: computeDaysUntilExpiry(selectedTenantLicense?.expiresAt),
      provisionedSectorName: selectedTenant.businessSubSectorName || selectedTenant.industry,
      customNote: customNote.trim() || undefined,
    });
  }, [selectedTenant, selectedTenantLicense, notifType, customNote]);

  const effectiveGatewayBadge = useMemo(() => {
    if (
      gatewayConfig.provider === "meta_cloud" ||
      (gatewayConfig.metaAccessToken && gatewayConfig.metaPhoneNumberId) ||
      serverGatewayMode === "meta_cloud_api"
    ) {
      return { label: "Meta WhatsApp Cloud API · AUTO-SEND AKTIF", tone: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" };
    }
    if (
      gatewayConfig.provider === "evolution" ||
      (gatewayConfig.evolutionBaseUrl && gatewayConfig.evolutionApiKey) ||
      serverGatewayMode === "evolution_api"
    ) {
      return { label: "Evolution API · AUTO-SEND AKTIF", tone: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40" };
    }
    return { label: "Mode Rp 0 (Auto-Compose AI + 1-Klik Kirim WA Resmi)", tone: "bg-amber-500/20 text-amber-200 border-amber-500/40" };
  }, [gatewayConfig, serverGatewayMode]);

  async function handleSubmitChat(submitMode: "client_sim" | "admin_reply", overrideText?: string) {
    if (!activeThread) return;
    const text = (overrideText ?? chatText).trim();
    if (!text || sendingMsg) return;
    setSendingMsg(true);
    if (!overrideText) setChatText("");
    try {
      await onSendClientChat({
        mode: submitMode,
        threadKey: activeThread.id,
        tenantId: activeThread.tenantId,
        clientName: activeThread.clientName,
        companyName: activeThread.companyName,
        email: activeThread.email,
        whatsapp: activeThread.whatsapp,
        message: text,
        sendToWhatsapp: submitMode === "admin_reply",
      });
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleSendManualNotification(e: FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !composedPreview || sendingNotif) return;
    if (!normalizeWhatsappNumber(selectedTenant.picWhatsapp)) {
      onToast(
        `Nomor WhatsApp untuk ${selectedTenant.companyName} belum terisi. Lengkapi di M03 Master Data terlebih dahulu.`,
        "error",
      );
      return;
    }
    setSendingNotif(true);
    try {
      await onDispatchWhatsappNotification({
        tenantId: selectedTenant.id,
        clientName: selectedTenant.picName || selectedTenant.companyName,
        companyName: selectedTenant.companyName,
        email: selectedTenant.picEmail,
        whatsapp: selectedTenant.picWhatsapp,
        type: notifType,
        editionId: selectedTenantLicense?.editionId ?? "starter",
        licenseKey: selectedTenantLicense?.licenseKey ?? null,
        licenseStatus: selectedTenantLicense?.status ?? selectedTenant.status,
        expiresAt: selectedTenantLicense?.expiresAt ?? null,
        daysRemaining: computeDaysUntilExpiry(selectedTenantLicense?.expiresAt),
        provisionedSectorName: selectedTenant.businessSubSectorName || selectedTenant.industry,
        customNote: customNote.trim() || undefined,
        customMessageOverride: customMessageOverride.trim() || undefined,
        openDeeplinkIfNeeded: true,
      });
      setCustomMessageOverride("");
    } finally {
      setSendingNotif(false);
    }
  }

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/whatsapp/webhook`
      : "https://wacrm-publisher-hq.vercel.app/api/whatsapp/webhook";

  // ═══════════════════════════════════════════════════════════════
  // MODE 1: AUTO-REPLY CHAT KLIEN 24/7 (OTONOM PENUH MASUK & KELUAR)
  // ═══════════════════════════════════════════════════════════════
  if (mode === "client_chat") {
    const credentialThreads = unifiedThreads.filter((t) => t.status === "needs_human");
    const autonomousThreads = unifiedThreads.filter((t) => t.status !== "needs_human");
    const visibleThreads =
      threadFilter === "credential"
        ? credentialThreads
        : threadFilter === "autonomous"
          ? autonomousThreads
          : unifiedThreads;
    const totalAutoInbound = unifiedThreads.reduce(
      (sum, t) =>
        sum +
        (t.autonomousInboundCount ??
          t.messages.filter((m) => m.sender === "client").length),
      0,
    );
    const totalAutoOutbound = unifiedThreads.reduce(
      (sum, t) =>
        sum +
        (t.autonomousOutboundCount ??
          t.messages.filter((m) => m.sender === "ai_agent").length),
      0,
    );
    const liveCtx = activeThread
      ? resolveClientLiveContextFromState(state.tenants, state.licenses, state.invoices, {
          tenantId: activeThread.tenantId,
          email: activeThread.email,
          whatsapp: activeThread.whatsapp,
        })
      : undefined;
    const daysLeft = computeDaysUntilExpiry(liveCtx?.expiresAt ?? activeThread?.expiresAt);
    const isCredentialPending = activeThread?.status === "needs_human";

    return (
      <div className="space-y-4">
        {/* Status Banner — True Zero-Click Autonomous Inbound + Outbound */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
              <Bot className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-extrabold text-white">
                Auto-Reply Chat Klien 24/7 — Otonom Penuh (Chat Masuk &amp; Keluar Tanpa Klik)
              </h3>
              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${effectiveGatewayBadge.tone}`}>
                {effectiveGatewayBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Seluruh chat masuk klien (instalasi APK, form 12×54 sektor, lisensi, troubleshooting teknis) dan pesan keluar proaktif (selamat datang, pengingat kadaluarsa H-14/H-7/H-3/H-1, perubahan data/lisensi) ditangani <strong>100% OTONOM tanpa menunggu klik Anda</strong>. Admin <strong>hanya</strong> diminta keputusan untuk perkara penting &amp; kredensial (refund, hapus akun/data, kredensial/rekening, buka suspend, kontrak/MoU).
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-bold text-emerald-300">
                ⬇ Chat Masuk Otonom: {totalAutoInbound}
              </span>
              <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-bold text-cyan-300">
                ⬆ Chat Keluar Otonom: {totalAutoOutbound}
              </span>
              <span
                className={`rounded-lg border px-2.5 py-0.5 font-bold ${
                  credentialThreads.length > 0
                    ? "border-amber-500/50 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-slate-300"
                }`}
              >
                🔐 Menunggu Keputusan Kredensial: {credentialThreads.length}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateGatewayConfig({
                  autoReplyInboundEnabled: !gatewayConfig.autoReplyInboundEnabled,
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                gatewayConfig.autoReplyInboundEnabled
                  ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                  : "border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              Otonom 24/7: {gatewayConfig.autoReplyInboundEnabled ? "AKTIF PENUH" : "JEDA"}
            </button>
            <button
              type="button"
              onClick={onSyncChat}
              disabled={syncingChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingChat ? "animate-spin" : ""}`} />
              Segarkan Stream
            </button>
          </div>
        </div>

        {/* 2-Column Client Chat Workspace */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Client Threads Directory with Credential Filter */}
          <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/95 p-3 lg:col-span-4">
            <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-bold text-slate-400">
              <span>Aliran Chat Klien ({visibleThreads.length})</span>
              <span className="text-emerald-400">{agents.filter((a) => a.isActive).length}/5 Agen Siaga</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setThreadFilter("credential")}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${
                  threadFilter === "credential"
                    ? "bg-amber-500 text-slate-950"
                    : credentialThreads.length > 0
                      ? "border border-amber-500/40 bg-amber-500/15 text-amber-200"
                      : "bg-slate-800 text-slate-300"
                }`}
              >
                🔐 Kredensial ({credentialThreads.length})
              </button>
              <button
                type="button"
                onClick={() => setThreadFilter("all")}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                  threadFilter === "all"
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Semua ({unifiedThreads.length})
              </button>
              <button
                type="button"
                onClick={() => setThreadFilter("autonomous")}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                  threadFilter === "autonomous"
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                🤖 Otonom ({autonomousThreads.length})
              </button>
            </div>
            <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {visibleThreads.map((th) => {
                const selected = activeThread?.id === th.id;
                const dLeft = computeDaysUntilExpiry(th.expiresAt);
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedThreadId(th.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      selected
                        ? "border-emerald-500/60 bg-emerald-500/10"
                        : th.status === "needs_human"
                          ? "border-amber-500/40 bg-amber-950/20 hover:border-amber-400"
                          : "border-slate-800 bg-slate-950 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-extrabold text-white">
                        {th.companyName}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-bold uppercase text-cyan-300">
                        {th.editionId}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {th.clientName} · {th.whatsapp || th.email}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold ${
                          th.status === "needs_human"
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {th.status === "needs_human"
                          ? "🔐 Keputusan Kredensial"
                          : `🤖 Otonom (${th.messages.length} pesan)`}
                      </span>
                      {dLeft !== null && dLeft <= 14 && (
                        <span className="font-mono font-bold text-amber-300">
                          {dLeft <= 0 ? "Kadaluarsa" : `H-${dLeft}`}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
              {visibleThreads.length === 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-center text-xs text-slate-400">
                  {threadFilter === "credential"
                    ? "✅ Nol antrean kredensial — seluruh chat masuk & keluar sedang ditangani 100% otonom oleh AI."
                    : "Belum ada klien terdaftar."}
                </div>
              )}
            </div>
          </div>

          {/* Right: Active Client Chat Stream & Credential Decision Authority */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/95 p-4 lg:col-span-8">
            {activeThread ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-extrabold text-white">
                        {activeThread.companyName}
                      </h4>
                      <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        {PUBLISHER_EDITIONS[activeThread.editionId]?.name ?? activeThread.editionId}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        Kadaluarsa: {formatIndonesianDate(liveCtx?.expiresAt ?? activeThread.expiresAt)}
                        {daysLeft !== null ? (daysLeft <= 0 ? " (HABIS)" : ` · ${daysLeft} hr`) : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      PIC: {activeThread.clientName} · Email: {activeThread.email || "-"} · WA:{" "}
                      <span className="font-mono text-emerald-300">{activeThread.whatsapp || "Belum diisi"}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleThreadAutoReply(activeThread.id, !activeThread.autoReplyEnabled)
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        activeThread.autoReplyEnabled
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      Otonom Thread: {activeThread.autoReplyEnabled ? "AKTIF" : "JEDA"}
                    </button>
                    {activeThread.whatsapp && (
                      <a
                        href={buildWhatsappDeepLink(
                          activeThread.whatsapp,
                          `Halo Bapak/Ibu ${activeThread.clientName} (${activeThread.companyName}), ini tim WACRM Publisher HQ.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <MessageCircle className="h-3 w-3" /> Buka WA Klien
                      </a>
                    )}
                  </div>
                </div>

                {/* Credential Decision Authority Banner — ONLY shown when Human Decision is required! */}
                {isCredentialPending ? (
                  <div className="mt-3 rounded-xl border border-amber-500/50 bg-amber-950/35 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                        🔐 KEPUTUSAN KREDENSIAL DIPERLUKAN (WEWENANG ADMIN MANUSIA)
                      </div>
                      <button
                        type="button"
                        disabled={sendingMsg}
                        onClick={() =>
                          void handleSubmitChat(
                            "admin_reply",
                            chatText.trim() ||
                              `Halo Bapak/Ibu ${activeThread.clientName}, permintaan kredensial Anda telah kami verifikasi dan putuskan langsung oleh Admin Publisher HQ. Silakan balas jika masih ada kebutuhan lain — Multi-Agent AI 24/7 kembali siaga untuk Anda.`,
                          )
                        }
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        Putuskan &amp; Kembalikan ke Otonom AI 24/7
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-amber-100/90">
                      {activeThread.escalationReason ||
                        "AI menghentikan eksekusi otomatis karena perkara ini menyangkut keputusan penting/kredensial (refund, hapus akun/data, keamanan kredensial, pencabutan suspend, atau kontrak khusus)."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-200">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Status Otonom Penuh: Semua chat masuk &amp; keluar klien ini diproses otomatis 24/7 tanpa klik Anda.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowManualTools((v) => !v)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-slate-300 hover:text-white"
                    >
                      {showManualTools ? "Tutup Alat Uji / Manual" : "Alat Uji / Intervensi Manual"}
                    </button>
                  </div>
                )}

                {/* Message Stream (Unified Inbound + Autonomous Outbound + Admin Credential Decisions) */}
                <div className="mt-3 max-h-[380px] min-h-[260px] flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3">
                  {activeThread.messages.length === 0 ? (
                    <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                      <Sparkles className="h-7 w-7 text-emerald-400/70" />
                      <p className="mt-2 text-xs font-bold text-slate-300">
                        Multi-Agent AI Otonom 24/7 Siaga Penuh untuk {activeThread.companyName}
                      </p>
                      <p className="mt-1 max-w-md text-[11px] text-slate-400">
                        Tidak perlu klik apa pun — setiap chat masuk klien maupun pesan keluar proaktif (selamat datang, peringatan kadaluarsa, pembaruan lisensi &amp; data) akan otomatis dieksekusi dan tercatat di sini.
                      </p>
                    </div>
                  ) : (
                    activeThread.messages.map((m) => {
                      const isClient = m.sender === "client";
                      const isAdmin = m.sender === "publisher_admin";
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isClient ? "justify-start" : "justify-end"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              isClient
                                ? "border border-slate-700 bg-slate-900 text-slate-100"
                                : isAdmin
                                  ? "border border-amber-500/45 bg-amber-500/15 text-amber-50"
                                  : "border border-emerald-500/35 bg-emerald-500/15 text-emerald-50"
                            }`}
                          >
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold">
                              <span
                                className={
                                  isClient
                                    ? "text-amber-300"
                                    : isAdmin
                                      ? "text-amber-200"
                                      : "text-emerald-300"
                                }
                              >
                                {isClient
                                  ? `⬇ Chat Masuk · ${activeThread.clientName}`
                                  : isAdmin
                                    ? `🔐 ${m.agentName || "Keputusan Admin Publisher HQ"}`
                                    : `⬆ Otonom AI · ${m.agentName || "Multi-Agent AI"}`}
                              </span>
                              <span className="font-mono text-[9px] text-slate-400">
                                {new Date(m.timestamp).toLocaleTimeString("id-ID", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                                {m.deliveredViaWhatsapp ? " · ✓✓ WA" : ""}
                              </span>
                            </div>
                            <div className="whitespace-pre-line">{m.text}</div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Human Decision Composer (shown directly when Credential Decision pending, or on-demand via Manual Tools) */}
                {(isCredentialPending || showManualTools) && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    {showManualTools && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          Uji Skenario Otonom vs Kredensial:
                        </span>
                        {CLIENT_QUICK_TEST_PROMPTS.map((qp) => (
                          <button
                            key={qp.label}
                            type="button"
                            disabled={sendingMsg}
                            onClick={() => void handleSubmitChat("client_sim", qp.text)}
                            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
                          >
                            {qp.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={sendingMsg}
                          onClick={() =>
                            void handleSubmitChat(
                              "client_sim",
                              "Saya minta refund pembayaran Growth Pro dan ubah email owner akun saya.",
                            )
                          }
                          className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50"
                        >
                          🔐 Uji Eskalasi Kredensial (Refund + Ubah Owner)
                        </button>
                      </div>
                    )}
                    <textarea
                      rows={2}
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={
                        isCredentialPending
                          ? "Tulis keputusan resmi Admin Publisher HQ untuk perkara kredensial ini (langsung terkirim ke WA klien & mengaktifkan kembali Otonom AI)..."
                          : "Tulis catatan intervensi manual Admin atau teks uji simulasi klien..."
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!chatText.trim() || sendingMsg}
                        onClick={() => void handleSubmitChat("admin_reply")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {isCredentialPending
                          ? "Kirim Keputusan Kredensial Admin (+ WA)"
                          : "Kirim Intervensi Admin (+ WA)"}
                      </button>
                      {showManualTools && (
                        <button
                          type="button"
                          disabled={!chatText.trim() || sendingMsg}
                          onClick={() => void handleSubmitChat("client_sim")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          Uji Simulasi Chat Klien
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // MODE 2: PEMBERITAHUAN WA HAK KLIEN, PERUBAHAN & KADALUARSA
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="space-y-5">
      {/* Header & Gateway Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-extrabold text-white">
              Multi-Agent WhatsApp Notifier — Hak Klien, Perubahan &amp; Tanggal Kadaluarsa
            </h3>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${effectiveGatewayBadge.tone}`}>
              {effectiveGatewayBadge.label}
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Damar AI &amp; Raka AI secara otomatis mendeteksi lisensi yang mendekati kadaluarsa (H-14, H-7, H-3, H-1 &amp; Grace Period), perubahan status lisensi/edisi, serta perubahan data profil klien dan mengirim pemberitahuan resmi ke WhatsApp masing-masing klien.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGatewayForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {showGatewayForm ? "Tutup Pengaturan Gateway WA" : "Atur WhatsApp API & Webhook"}
          </button>
          <button
            type="button"
            disabled={expiryAlerts.length === 0 || sendingBatch}
            onClick={async () => {
              setSendingBatch(true);
              try {
                await onDispatchBatchExpiryAlerts();
              } finally {
                setSendingBatch(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Auto-Kirim WA Kadaluarsa ({expiryAlerts.length} Klien)
          </button>
        </div>
      </div>

      {/* Collapsible WhatsApp Gateway & Automation Rules */}
      {showGatewayForm && (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/95 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Konfigurasi Gateway WhatsApp &amp; Aturan Otomatisasi Multi-Agent AI
              </h4>
              <p className="text-[11px] text-slate-400">
                Hubungkan Meta WhatsApp Cloud API atau Evolution API agar pengiriman &amp; auto-reply berjalan 100% tanpa klik. Tanpa API token pun, sistem tetap bekerja Rp 0 dengan generator WA resmi 1-klik.
              </p>
            </div>
          </div>

          {/* Webhook URL Box */}
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              URL Webhook Inbound WhatsApp Auto-Reply 24/7 (Meta Cloud API &amp; Evolution API):
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(webhookUrl);
                  onToast("URL Webhook Auto-Reply WA berhasil disalin!");
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
              >
                <Copy className="h-3 w-3" /> Salin URL
              </button>
              <span className="text-[10px] text-slate-400">
                Verify Token default: <code className="text-amber-300">wacrm-publisher-hq-wa-verify-2026</code>
              </span>
            </div>
          </div>

          {/* Automation Toggles */}
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={gatewayConfig.autoReplyInboundEnabled}
                onChange={(e) =>
                  onUpdateGatewayConfig({ autoReplyInboundEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
              <span>Auto-Reply Chat Klien 24/7</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={gatewayConfig.autoNotifyLicenseChanges}
                onChange={(e) =>
                  onUpdateGatewayConfig({ autoNotifyLicenseChanges: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
              <span>Auto-Notif WA saat Perubahan Lisensi</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={gatewayConfig.autoNotifyProfileChanges}
                onChange={(e) =>
                  onUpdateGatewayConfig({ autoNotifyProfileChanges: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
              <span>Auto-Notif WA saat Perubahan Profil</span>
            </label>
          </div>

          {/* Provider Credentials */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
              <div className="text-[11px] font-bold text-emerald-300">
                Opsi A — Meta WhatsApp Cloud API Resmi
              </div>
              <input
                type="text"
                value={gatewayConfig.metaPhoneNumberId}
                onChange={(e) => onUpdateGatewayConfig({ metaPhoneNumberId: e.target.value })}
                placeholder="Meta Phone Number ID (contoh: 109876543210987)"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
              />
              <input
                type="password"
                value={gatewayConfig.metaAccessToken}
                onChange={(e) => onUpdateGatewayConfig({ metaAccessToken: e.target.value })}
                placeholder="Meta Permanent Access Token (EAAG...)"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
              <div className="text-[11px] font-bold text-cyan-300">
                Opsi B — Evolution API (Self-Hosted)
              </div>
              <input
                type="url"
                value={gatewayConfig.evolutionBaseUrl}
                onChange={(e) => onUpdateGatewayConfig({ evolutionBaseUrl: e.target.value })}
                placeholder="https://evolution.domainanda.com"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  value={gatewayConfig.evolutionApiKey}
                  onChange={(e) => onUpdateGatewayConfig({ evolutionApiKey: e.target.value })}
                  placeholder="Evolution API Key"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={gatewayConfig.evolutionInstanceName}
                  onChange={(e) => onUpdateGatewayConfig({ evolutionInstanceName: e.target.value })}
                  placeholder="Instance Name"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Radar Kadaluarsa Lisensi (H-14 s/d Kadaluarsa) */}
      <div className="rounded-2xl border border-amber-500/30 bg-slate-900/95 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Radar Otomatis Kadaluarsa Lisensi Klien (H-14 · H-7 · H-3 · H-1 · Expired)
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            {expiryAlerts.length} klien perlu pemberitahuan kadaluarsa hari ini
          </span>
        </div>

        {expiryAlerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Seluruh klien dengan masa aktif ≤ 14 hari sudah mendapatkan pengingat hari ini atau masih dalam masa aktif aman (&gt; 14 hari).
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {expiryAlerts.map((alert) => (
              <div
                key={alert.licenseId}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950 p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">{alert.companyName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                        alert.daysRemaining <= 0
                          ? "bg-rose-500/20 text-rose-300"
                          : alert.daysRemaining <= 3
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-cyan-500/20 text-cyan-300"
                      }`}
                    >
                      {alert.daysRemaining <= 0
                        ? `KADALUARSA (${Math.abs(alert.daysRemaining)} hr lalu)`
                        : `Sisa ${alert.daysRemaining} hari`}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    PIC: {alert.clientName} · WA:{" "}
                    <span className="font-mono text-emerald-300">{alert.whatsapp || "Belum diisi"}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Edisi: <strong className="text-slate-200">{alert.editionId.toUpperCase()}</strong> · Berakhir:{" "}
                    <strong className="text-amber-200">{formatIndonesianDate(alert.expiresAt)}</strong>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void onDispatchWhatsappNotification({
                        tenantId: alert.tenantId,
                        clientName: alert.clientName,
                        companyName: alert.companyName,
                        email: alert.email,
                        whatsapp: alert.whatsapp,
                        type: "license_expiry_warning",
                        editionId: alert.editionId,
                        licenseKey: alert.licenseKey,
                        licenseStatus: alert.licenseStatus,
                        expiresAt: alert.expiresAt,
                        daysRemaining: alert.daysRemaining,
                        dedupeKey: alert.dedupeKey,
                        openDeeplinkIfNeeded: true,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    <Send className="h-3 w-3" /> Kirim Pengingat WA (Damar AI)
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Composer & Audit Log Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Personal Client Rights WA Composer */}
        <form
          onSubmit={handleSendManualNotification}
          className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 lg:col-span-6"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Kirim Pemberitahuan Hak Klien ke WA (Auto-Compose Multi-Agent AI)
            </h4>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Pilih Klien Tujuan
              </label>
              <select
                value={selectedTenant?.id ?? ""}
                onChange={(e) => {
                  setSelectedTenantId(e.target.value);
                  setCustomMessageOverride("");
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {state.tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName} ({t.picWhatsapp || t.picEmail})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400">
                Jenis Pemberitahuan Hak Klien
              </label>
              <select
                value={notifType}
                onChange={(e) => {
                  setNotifType(e.target.value as ClientNotificationType);
                  setCustomMessageOverride("");
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {NOTIFICATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.agent})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-400">
              Catatan Tambahan (opsional — otomatis dimasukkan AI ke pesan WA)
            </label>
            <input
              type="text"
              value={customNote}
              onChange={(e) => {
                setCustomNote(e.target.value);
                setCustomMessageOverride("");
              }}
              placeholder="Contoh: Diskon perpanjangan tahunan 15% aktif minggu ini / Nomor Invoice INV-2026-011"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-400">
                Pratinjau Pesan WA ({composedPreview?.agentName || "Multi-Agent AI"})
              </span>
              {selectedTenant?.picWhatsapp && (
                <span className="font-mono text-emerald-300">
                  WA: +{normalizeWhatsappNumber(selectedTenant.picWhatsapp)}
                </span>
              )}
            </div>
            <textarea
              rows={9}
              value={customMessageOverride || composedPreview?.message || ""}
              onChange={(e) => setCustomMessageOverride(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200"
            />
          </div>

          <button
            type="submit"
            disabled={!selectedTenant || sendingNotif}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <MessageCircle className="h-4 w-4" />
            {sendingNotif ? "Mengirim ke WhatsApp Klien..." : "Kirim Pemberitahuan ke WhatsApp Klien Sekarang"}
          </button>
        </form>

        {/* Right: Chronological WA Notification Audit Log */}
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-cyan-400" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Riwayat Pemberitahuan WA Hak Klien ({notificationLogs.length})
              </h4>
            </div>
            <span className="text-[10px] font-bold text-emerald-400">Audit Trail Resmi</span>
          </div>

          <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
            {notificationLogs.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-xs text-slate-400">
                Belum ada riwayat pemberitahuan WA yang dikirim. Setiap kali Anda memperpanjang/mengubah lisensi, menyetujui perubahan profil, atau mengirim pengingat kadaluarsa, log resmi otomatis tampil di sini.
              </div>
            ) : (
              notificationLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-white">{log.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
                        log.deliveryStatus === "sent_api"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : log.deliveryStatus === "queued_deeplink"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {log.deliveryStatus === "sent_api"
                        ? `Terkirim API (${log.deliveryMode})`
                        : log.deliveryStatus === "queued_deeplink"
                          ? "Siap Kirim WA 1-Klik"
                          : "Gagal API"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>
                      🤖 {log.agentName} → <strong className="text-slate-200">{log.clientName}</strong> ({log.whatsapp})
                    </span>
                    <span className="font-mono">
                      {new Date(log.createdAt).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-[11px] text-slate-300">
                    {log.message}
                  </p>
                  {log.errorDetail && (
                    <p className="mt-1 text-[10px] text-rose-300">Catatan: {log.errorDetail}</p>
                  )}
                  <div className="mt-2 flex items-center gap-2">
                    <a
                      href={log.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <ExternalLink className="h-3 w-3" /> Buka / Kirim via WhatsApp
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
