"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  FileText,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  PUBLISHER_INDUSTRY_TEMPLATES,
  TIER_PROVISIONING_MATRIX,
  buildProvisionRecordForTenant,
  buildTierToolsForTemplate,
  loadPublisherIndustryTemplates,
  loadPublisherProvisions,
  savePublisherIndustryTemplates,
  savePublisherProvisions,
  suggestIndustryTemplateForTenant,
  type PaidSubscriptionEdition,
  type PublisherBusinessModelId,
  type PublisherIndustryTemplate,
  type TenantIndustryProvisionRecord,
} from "@/lib/industry-templates";
import type { EditionId, LicenseRecord, TenantCustomerRecord } from "@/lib/publisher-types";

interface IndustryTemplatesViewProps {
  tenants: TenantCustomerRecord[];
  licenses: LicenseRecord[];
  actorName: string;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

type SubView = "catalog" | "provision" | "builder" | "history";

export function IndustryTemplatesView({
  tenants,
  licenses,
  actorName,
  onToast,
}: IndustryTemplatesViewProps) {
  const [subView, setSubView] = useState<SubView>("provision");
  const [templates, setTemplates] = useState<PublisherIndustryTemplate[]>(() =>
    loadPublisherIndustryTemplates(),
  );
  const [provisions, setProvisions] = useState<TenantIndustryProvisionRecord[]>(() =>
    loadPublisherProvisions(),
  );
  const [search, setSearch] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    PUBLISHER_INDUSTRY_TEMPLATES[0].id,
  );

  const licenseByTenantId = useMemo(() => {
    const map = new Map<string, LicenseRecord>();
    for (const lic of licenses) {
      const existing = map.get(lic.tenantId);
      if (!existing || (existing.status !== "active" && lic.status === "active")) {
        map.set(lic.tenantId, lic);
      }
    }
    return map;
  }, [licenses]);

  const initialLic = tenants[0] ? licenseByTenantId.get(tenants[0].id) : undefined;

  // Provisioning form state
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id ?? "__manual__");
  const [manualCompany, setManualCompany] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualLicenseKey, setManualLicenseKey] = useState(initialLic?.licenseKey ?? "");
  const [selectedEdition, setSelectedEdition] = useState<EditionId>(
    initialLic?.editionId && initialLic.editionId !== "starter" ? initialLic.editionId : "pro",
  );
  const [provisionTemplateId, setProvisionTemplateId] = useState<string>(
    PUBLISHER_INDUSTRY_TEMPLATES[0].id,
  );
  const [paymentRef, setPaymentRef] = useState(() => `INV-SUB-${new Date().toISOString().slice(0, 10)}`);
  const [provisioning, setProvisioning] = useState(false);
  const [refreshingRemote, setRefreshingRemote] = useState(false);

  // Custom Template Builder state
  const [customName, setCustomName] = useState("");
  const [customShortLabel, setCustomShortLabel] = useState("");
  const [customBaseModel, setCustomBaseModel] =
    useState<PublisherBusinessModelId>("custom_manufacturing");
  const [customTarget, setCustomTarget] = useState("");
  const [customCategoriesRaw, setCustomCategoriesRaw] = useState(
    "Layanan Utama|UTM|paket\nMaterial / Pendukung|MTR|unit\nKontrak Proyek|PRJ|kontrak",
  );
  const [customToolsRaw, setCustomToolsRaw] = useState(
    "Master Data Khusus Bidang Usaha\nTemplate Penawaran & Invoice Khusus\nWorkflow Operasional Vertikal",
  );
  const [customDocsRaw, setCustomDocsRaw] = useState(
    "Kontrak Kerjasama Khusus\nBerita Acara Serah Terima (BAST)",
  );

  // Sync provisions from Publisher HQ API / WACRM on mount
  async function syncRemoteProvisions() {
    setRefreshingRemote(true);
    try {
      const res = await fetch("/api/industry-provisioning", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          provisions?: TenantIndustryProvisionRecord[];
        };
        if (Array.isArray(data.provisions) && data.provisions.length > 0) {
          setProvisions((prev) => {
            const merged = new Map<string, TenantIndustryProvisionRecord>();
            for (const p of prev) merged.set(p.id, p);
            for (const p of data.provisions ?? []) merged.set(p.id, p);
            const next = Array.from(merged.values()).sort((a, b) =>
              b.provisionedAt.localeCompare(a.provisionedAt),
            );
            savePublisherProvisions(next);
            return next;
          });
        }
      }
    } catch {
      // ignore offline
    } finally {
      setRefreshingRemote(false);
    }
  }

  useEffect(() => {
    void syncRemoteProvisions();
  }, []);

  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? null,
    [tenants, selectedTenantId],
  );
  const activeTenantLicense = useMemo(
    () => (activeTenant ? licenseByTenantId.get(activeTenant.id) ?? null : null),
    [activeTenant, licenseByTenantId],
  );

  // Auto-suggest matching industry template & edition when selecting a tenant
  useEffect(() => {
    if (!activeTenant) return;
    setSelectedEdition(activeTenantLicense?.editionId ?? "starter");
    const suggested = suggestIndustryTemplateForTenant(
      activeTenant.companyName,
      activeTenant.industry,
    );
    setProvisionTemplateId(suggested.id);
    setManualLicenseKey(activeTenantLicense?.licenseKey ?? "");
  }, [activeTenant, activeTenantLicense]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.targetBusinesses.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q),
    );
  }, [templates, search]);

  const inspectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0],
    [templates, selectedTemplateId],
  );

  const selectedProvisionTemplate = useMemo(
    () => templates.find((t) => t.id === provisionTemplateId) ?? templates[0],
    [templates, provisionTemplateId],
  );

  const previewTierTools = useMemo(() => {
    if (selectedEdition === "starter") {
      return { includedTools: [], documentTemplates: [] };
    }
    return buildTierToolsForTemplate(
      selectedProvisionTemplate,
      selectedEdition as PaidSubscriptionEdition,
    );
  }, [selectedProvisionTemplate, selectedEdition]);

  async function handleProvisionSubmit(e: FormEvent) {
    e.preventDefault();

    if (selectedEdition === "starter") {
      onToast(
        "Versi Starter UMKM (Gratis) tidak mendapatkan penyesuaian bidang usaha. Upgrade pelanggan ke Growth Pro, Enterprise AI, atau Sovereign Corporate (FULL) setelah pembayaran diverifikasi.",
        "error",
      );
      return;
    }

    const tenantPayload = activeTenant
      ? {
          id: activeTenant.id,
          companyName: activeTenant.companyName,
          picEmail: activeTenant.picEmail,
        }
      : {
          id: `ten-${manualEmail.trim().toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
          companyName: manualCompany.trim(),
          picEmail: manualEmail.trim().toLowerCase(),
        };

    if (!tenantPayload.companyName || !tenantPayload.picEmail) {
      onToast("Pilih pelanggan WACRM atau lengkapi Nama Usaha & Email pelanggan.", "error");
      return;
    }

    const built = buildProvisionRecordForTenant({
      tenant: tenantPayload,
      template: selectedProvisionTemplate,
      editionId: selectedEdition,
      paymentRef,
      licenseKey: manualLicenseKey.trim() || activeTenantLicense?.licenseKey || "",
      provisionedBy: actorName,
    });

    if (!built.ok) {
      onToast(built.error, "error");
      return;
    }

    setProvisioning(true);
    try {
      const res = await fetch("/api/industry-provisioning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(built.record),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        provision?: TenantIndustryProvisionRecord;
        syncMessage?: string;
        error?: string;
      };

      const savedRecord = data.provision ?? built.record;
      setProvisions((prev) => {
        const next = [savedRecord, ...prev.filter((p) => p.id !== savedRecord.id)];
        savePublisherProvisions(next);
        return next;
      });

      if (res.ok && data.ok) {
        onToast(
          `Template "${savedRecord.templateName}" (${savedRecord.editionId.toUpperCase()}) berhasil diaktifkan untuk ${savedRecord.companyName}! ${data.syncMessage ?? ""}`,
          "success",
        );
      } else {
        onToast(
          data.error ||
            `Provisioning tersimpan lokal Publisher HQ untuk ${savedRecord.companyName}.`,
          "error",
        );
      }
    } catch {
      setProvisions((prev) => {
        const next = [built.record, ...prev];
        savePublisherProvisions(next);
        return next;
      });
      onToast(
        "Disimpan di Publisher HQ lokal — sinkronisasi ke WACRM akan dicoba ulang saat online.",
        "error",
      );
    } finally {
      setProvisioning(false);
    }
  }

  async function handleResyncRecord(record: TenantIndustryProvisionRecord) {
    setProvisioning(true);
    try {
      const res = await fetch("/api/industry-provisioning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        provision?: TenantIndustryProvisionRecord;
        syncMessage?: string;
      };
      if (res.ok && data.provision) {
        setProvisions((prev) => {
          const next = prev.map((p) => (p.id === record.id ? data.provision! : p));
          savePublisherProvisions(next);
          return next;
        });
        onToast(data.syncMessage || "Sinkronisasi ulang berhasil!", "success");
      } else {
        onToast("Gagal menyinkronkan ulang ke WACRM.", "error");
      }
    } catch {
      onToast("Server WACRM belum dapat dijangkau.", "error");
    } finally {
      setProvisioning(false);
    }
  }

  function handleCreateCustomTemplate(e: FormEvent) {
    e.preventDefault();
    if (!customName.trim()) {
      onToast("Masukkan nama template bidang usaha custom.", "error");
      return;
    }

    const base =
      PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.modelId === customBaseModel) ??
      PUBLISHER_INDUSTRY_TEMPLATES[0];

    const parsedCats = customCategoriesRaw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [name, code, unit] = line.split("|").map((s) => s.trim());
        return {
          id: `custom-cat-${Date.now()}-${idx}`,
          name: name || `Kategori ${idx + 1}`,
          description: `Kategori khusus ${customName.trim()}`,
          groupCode: (code || `CT${idx + 1}`).toUpperCase().slice(0, 4),
          defaultUnit: unit || "paket",
          badgeColorHex: "#10b981",
        };
      });

    const parsedTools = customToolsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedDocs = customDocsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const nextTemplate: PublisherIndustryTemplate = {
      id: `tpl-custom-${Date.now()}`,
      code: `TPL-CST-${String(templates.length + 1).padStart(2, "0")}`,
      modelId: customBaseModel,
      name: customName.trim(),
      shortLabel: customShortLabel.trim() || customName.trim().slice(0, 22),
      tagline: `Template eksklusif Publisher HQ berbasis sektor ${base.shortLabel}.`,
      targetBusinesses: customTarget.trim() || customName.trim(),
      isCustom: true,
      proTools: parsedTools.length > 0 ? parsedTools : base.proTools,
      enterpriseTools: base.enterpriseTools,
      sovereignFullTools: [
        ...base.sovereignFullTools,
        `Custom Blueprint Eksklusif: ${customName.trim()}`,
      ],
      documentTemplates: parsedDocs.length > 0 ? parsedDocs : base.documentTemplates,
      defaultCategories: parsedCats.length > 0 ? parsedCats : base.defaultCategories,
      defaultUnits: base.defaultUnits,
      aiPromptContext: `Bisnis klien menggunakan template khusus "${customName.trim()}". ${base.aiPromptContext}`,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    setTemplates((prev) => {
      const next = [nextTemplate, ...prev];
      savePublisherIndustryTemplates(next);
      return next;
    });
    setSelectedTemplateId(nextTemplate.id);
    setProvisionTemplateId(nextTemplate.id);
    setCustomName("");
    setCustomShortLabel("");
    setCustomTarget("");
    setSubView("catalog");
    onToast(
      `Template custom "${nextTemplate.name}" (${nextTemplate.code}) berhasil ditambahkan ke katalog Publisher HQ!`,
      "success",
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-slate-900 via-indigo-950/50 to-slate-900 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/15 px-3 py-1 text-[11px] font-bold text-indigo-200">
              <Briefcase className="h-3.5 w-3.5" />
              M04B · Template Bidang Usaha &amp; Piranti Publisher HQ
            </div>
            <h2 className="mt-2.5 text-2xl font-black tracking-tight text-white">
              Katalog Template Bidang Usaha, Piranti &amp; Provisioning Pasca-Pembayaran
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Penyesuaian bidang usaha <strong className="text-amber-300">tidak diberikan untuk Starter UMKM gratis</strong>.
              Setelah pelanggan WACRM berlangganan dan pembayaran diverifikasi, Publisher HQ langsung
              mengirimkan template kategori, satuan, menu, dokumen &amp; piranti sesuai paket pembelian
              (<strong>Growth Pro</strong>, <strong>Enterprise AI</strong>, hingga{" "}
              <strong className="text-violet-300">Sovereign Corporate FULL</strong>).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void syncRemoteProvisions()}
              disabled={refreshingRemote}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingRemote ? "animate-spin" : ""}`} />
              Sync dari WACRM
            </button>
          </div>
        </div>

        {/* 4-Tier Access Policy Cards */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["starter", "pro", "enterprise", "sovereign"] as EditionId[]).map((ed) => {
            const tier = TIER_PROVISIONING_MATRIX[ed];
            const toneClass =
              ed === "starter"
                ? "border-slate-700 bg-slate-950/60 text-slate-300"
                : ed === "pro"
                  ? "border-sky-500/40 bg-sky-950/35 text-sky-100"
                  : ed === "enterprise"
                    ? "border-emerald-500/40 bg-emerald-950/35 text-emerald-100"
                    : "border-violet-400/50 bg-violet-950/45 text-violet-100";
            return (
              <div key={ed} className={`rounded-2xl border p-3.5 ${toneClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{tier.label}</span>
                  {ed === "starter" ? (
                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                  ) : ed === "sovereign" ? (
                    <Crown className="h-3.5 w-3.5 text-violet-300" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                </div>
                <div className="mt-1 text-[11px] font-bold opacity-95">{tier.sectorQuota}</div>
                <p className="mt-1 text-[10px] leading-relaxed opacity-80">{tier.pirantiScope}</p>
              </div>
            );
          })}
        </div>

        {/* Sub-Navigation Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { id: "provision" as const, label: "Provisioning Pasca-Bayar", icon: Send },
            { id: "catalog" as const, label: `Katalog Template & Piranti (${templates.length})`, icon: Layers },
            { id: "builder" as const, label: "Buat Template Custom", icon: Plus },
            { id: "history" as const, label: `Riwayat Aktivasi (${provisions.length})`, icon: CheckCircle2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/20"
                    : "border border-slate-700 bg-slate-900/80 text-slate-300 hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: POST-PAYMENT PROVISIONING TO WACRM */}
      {subView === "provision" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleProvisionSubmit}
            className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Send className="h-4 w-4 text-emerald-400" />
                Aktivasi Template Bidang Usaha Setelah Pembayaran
              </h3>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Direct Sync → WACRM
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-300 sm:col-span-2">
                Pilih Pelanggan WACRM (Atau Input Manual)
                <select
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal text-white"
                >
                  {tenants.map((t) => {
                    const lic = licenseByTenantId.get(t.id);
                    const edLabel = (lic?.editionId ?? "starter").toUpperCase();
                    return (
                      <option key={t.id} value={t.id}>
                        {t.companyName} — {t.picEmail} ({edLabel})
                      </option>
                    );
                  })}
                  <option value="__manual__">+ Input Pelanggan Baru / Manual</option>
                </select>
              </label>

              {selectedTenantId === "__manual__" && (
                <>
                  <label className="block text-xs font-bold text-slate-300">
                    Nama Perusahaan / Usaha *
                    <input
                      value={manualCompany}
                      onChange={(e) => {
                        setManualCompany(e.target.value);
                        if (e.target.value.trim().length > 3) {
                          const s = suggestIndustryTemplateForTenant(e.target.value);
                          setProvisionTemplateId(s.id);
                        }
                      }}
                      placeholder="Contoh: PT. MBC BOJONEGORO INFO CYBERMEDIA"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-300">
                    Email Akun WACRM Pelanggan *
                    <input
                      type="email"
                      value={manualEmail}
                      onChange={(e) => setManualEmail(e.target.value)}
                      placeholder="owner@perusahaan.co.id"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
                    />
                  </label>
                </>
              )}

              <label className="block text-xs font-bold text-slate-300">
                Paket Langganan Dibayar *
                <select
                  value={selectedEdition}
                  onChange={(e) => setSelectedEdition(e.target.value as EditionId)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal text-white"
                >
                  <option value="starter">Starter UMKM Gratis (Ditolak — Wajib Langganan)</option>
                  <option value="pro">Growth Pro (1 Bidang Usaha Adaptif Inti)</option>
                  <option value="enterprise">Enterprise AI Suite (12 Sektor + AI Industri)</option>
                  <option value="sovereign">Sovereign Corporate (FULL UNLIMITED + Multi-Divisi)</option>
                </select>
              </label>

              <label className="block text-xs font-bold text-slate-300">
                Template Bidang Usaha &amp; Piranti *
                <select
                  value={provisionTemplateId}
                  onChange={(e) => setProvisionTemplateId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-indigo-500/40 bg-slate-950 px-3 py-2.5 text-sm font-normal text-white"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.code}] {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-slate-300">
                Nomor Referensi Pembayaran / Invoice *
                <input
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="INV-SUB-2026-001"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
                />
              </label>

              <label className="block text-xs font-bold text-slate-300">
                License Key Terkait (Opsional — Otomatis Bind saat Aktivasi)
                <input
                  value={manualLicenseKey}
                  onChange={(e) => setManualLicenseKey(e.target.value)}
                  placeholder="WACRM-SOV-20271126-..."
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs font-normal text-emerald-300"
                />
              </label>
            </div>

            {selectedEdition === "starter" ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <strong>Starter UMKM Gratis tidak dapat menerima provisioning bidang usaha.</strong>{" "}
                  Ubah pilihan ke <em>Growth Pro</em>, <em>Enterprise AI</em>, atau{" "}
                  <em>Sovereign Corporate (FULL)</em> setelah pembayaran pelanggan diverifikasi.
                </div>
              </div>
            ) : (
              <button
                type="submit"
                disabled={provisioning}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-indigo-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {provisioning
                  ? "Mengirim Template & Piranti ke WACRM..."
                  : `Verifikasi Pembayaran & Aktifkan Template (${selectedEdition.toUpperCase()}) ke WACRM`}
              </button>
            )}
          </form>

          {/* Live Preview of What Gets Unlocked for That Subscription Tier */}
          <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Wrench className="h-4 w-4 text-indigo-400" />
                Pratinjau Piranti yang Akan Aktif
              </h3>
              <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
                {selectedProvisionTemplate.code}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <div className="font-bold text-white">{selectedProvisionTemplate.name}</div>
              <p className="mt-1 text-[11px] text-slate-400">
                {selectedProvisionTemplate.tagline}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedProvisionTemplate.defaultCategories.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                  >
                    {c.groupCode} · {c.name}
                  </span>
                ))}
              </div>
            </div>

            {selectedEdition === "starter" ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                Pilih paket berlangganan (<strong>Growth Pro</strong>, <strong>Enterprise AI</strong>, atau{" "}
                <strong>Sovereign FULL</strong>) untuk melihat piranti yang aktif.
              </div>
            ) : (
              <>
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Piranti Aktif ({previewTierTools.includedTools.length} Modul)
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {previewTierTools.includedTools.map((tool) => (
                      <li
                        key={tool}
                        className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-1.5"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{tool}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Template Dokumen ({previewTierTools.documentTemplates.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {previewTierTools.documentTemplates.map((doc) => (
                      <span
                        key={doc}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200"
                      >
                        <FileText className="h-3 w-3" />
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: 12-SECTOR TEMPLATE & PIRANTI CATALOG */}
      {subView === "catalog" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari bidang usaha (Media, GRC, Klinik, Rental, dll)..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {filteredTemplates.map((tpl) => {
                const active = tpl.id === inspectedTemplate?.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? "border-indigo-500 bg-indigo-500/15"
                        : "border-slate-800 bg-slate-900/80 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-indigo-300">
                        {tpl.code}
                      </span>
                      {tpl.isCustom && (
                        <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-200">
                          CUSTOM HQ
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-white">{tpl.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{tpl.targetBusinesses}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {inspectedTemplate && (
            <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-indigo-300">
                    {inspectedTemplate.code} · {inspectedTemplate.modelId}
                  </span>
                  <h3 className="mt-1 text-lg font-black text-white">{inspectedTemplate.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">{inspectedTemplate.tagline}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProvisionTemplateId(inspectedTemplate.id);
                    setSubView("provision");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  Provision ke Pelanggan
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl border border-sky-500/30 bg-sky-950/25 p-3">
                  <div className="text-[11px] font-extrabold text-sky-300">Growth Pro (Inti)</div>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
                    {inspectedTemplate.proTools.map((x) => (
                      <li key={x}>• {x}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-3">
                  <div className="text-[11px] font-extrabold text-emerald-300">
                    + Enterprise AI
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
                    {inspectedTemplate.enterpriseTools.map((x) => (
                      <li key={x}>• {x}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-violet-500/40 bg-violet-950/30 p-3">
                  <div className="text-[11px] font-extrabold text-violet-300">
                    + Sovereign FULL
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
                    {inspectedTemplate.sovereignFullTools.map((x) => (
                      <li key={x}>• {x}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-slate-400">
                    Kategori Master Data Bawaan
                  </div>
                  <div className="mt-2 space-y-1.5 text-xs">
                    {inspectedTemplate.defaultCategories.map((c) => (
                      <div key={c.id} className="flex items-center justify-between text-slate-200">
                        <span>
                          <strong className="text-emerald-300">[{c.groupCode}]</strong> {c.name}
                        </span>
                        <span className="text-[10px] text-slate-400">{c.defaultUnit}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-slate-400">
                    Satuan &amp; Template Dokumen
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {inspectedTemplate.defaultUnits.map((u) => (
                      <span
                        key={u.id}
                        className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200"
                      >
                        {u.code}
                      </span>
                    ))}
                  </div>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-sky-200">
                    {inspectedTemplate.documentTemplates.map((d) => (
                      <li key={d}>📄 {d}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: CUSTOM TEMPLATE BUILDER */}
      {subView === "builder" && (
        <form
          onSubmit={handleCreateCustomTemplate}
          className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-6"
        >
          <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Plus className="h-4 w-4 text-violet-400" />
            Buat Template Bidang Usaha &amp; Piranti Custom (Khusus Enterprise / Sovereign Corporate)
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-300">
              Nama Template Bidang Usaha *
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Contoh: Holding Media & Event Organizer Daerah"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
              />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Label Singkat Sidebar
              <input
                value={customShortLabel}
                onChange={(e) => setCustomShortLabel(e.target.value)}
                placeholder="Media & EO"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
              />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Basis Sektor Operasi Vertikal
              <select
                value={customBaseModel}
                onChange={(e) => setCustomBaseModel(e.target.value as PublisherBusinessModelId)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
              >
                {PUBLISHER_INDUSTRY_TEMPLATES.map((t) => (
                  <option key={t.modelId} value={t.modelId}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Target Segmen Usaha
              <input
                value={customTarget}
                onChange={(e) => setCustomTarget(e.target.value)}
                placeholder="Holding, BUMD, Korporasi Khusus"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
              />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Kategori Master Data (Format: Nama|KODE|satuan per baris)
              <textarea
                rows={4}
                value={customCategoriesRaw}
                onChange={(e) => setCustomCategoriesRaw(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs font-normal text-emerald-200"
              />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Daftar Piranti Inti (1 piranti per baris)
              <textarea
                rows={4}
                value={customToolsRaw}
                onChange={(e) => setCustomToolsRaw(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-normal text-white"
              />
            </label>
            <label className="block text-xs font-bold text-slate-300 sm:col-span-2">
              Template Dokumen (1 dokumen per baris)
              <textarea
                rows={2}
                value={customDocsRaw}
                onChange={(e) => setCustomDocsRaw(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-normal text-white"
              />
            </label>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-2xl bg-violet-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Simpan ke Katalog Template Publisher HQ
          </button>
        </form>
      )}

      {/* VIEW 4: PROVISIONING HISTORY & SYNC LOG */}
      {subView === "history" && (
        <div className="space-y-3 rounded-3xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
              <Building2 className="h-4 w-4 text-emerald-400" />
              Riwayat Aktivasi Template Bidang Usaha Pelanggan ({provisions.length})
            </h3>
          </div>

          {provisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
              Belum ada aktivasi template bidang usaha. Buka tab{" "}
              <strong>Provisioning Pasca-Bayar</strong> untuk mengaktifkan template bagi pelanggan
              yang sudah berlangganan.
            </div>
          ) : (
            <div className="space-y-2.5">
              {provisions.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-white">{rec.companyName}</span>
                      <span className="text-slate-400">({rec.tenantEmail})</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          rec.editionId === "sovereign"
                            ? "bg-violet-500/20 text-violet-200"
                            : rec.editionId === "enterprise"
                              ? "bg-emerald-500/20 text-emerald-200"
                              : "bg-sky-500/20 text-sky-200"
                        }`}
                      >
                        {rec.editionId === "sovereign" ? "SOVEREIGN FULL" : rec.editionId}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          rec.syncStatus === "synced_to_wacrm"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {rec.syncStatus === "synced_to_wacrm"
                          ? "✓ Live di WACRM"
                          : "Tersimpan Lokal HQ"}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      Template: <strong>{rec.templateName}</strong> ({rec.templateCode}) ·{" "}
                      {rec.includedTools.length} piranti · Ref: {rec.paymentRef}
                    </div>
                    {rec.syncMessage && (
                      <div className="text-[11px] text-slate-400">{rec.syncMessage}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResyncRecord(rec)}
                    disabled={provisioning}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Push Ulang ke WACRM
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
