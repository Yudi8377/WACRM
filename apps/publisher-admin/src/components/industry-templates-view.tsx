"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookOpenCheck,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  FileText,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wand2,
  Wrench,
} from "lucide-react";
import {
  PUBLISHER_INDUSTRY_TEMPLATES,
  TIER_PROVISIONING_MATRIX,
  applySubSectorToTemplate,
  buildProvisionRecordForTenant,
  buildTierToolsForTemplate,
  loadPublisherIndustryTemplates,
  loadPublisherProvisions,
  savePublisherIndustryTemplates,
  savePublisherProvisions,
  suggestIndustryTemplateForTenant,
  type DynamicSystemBlueprint,
  type PaidSubscriptionEdition,
  type PublisherBusinessModelId,
  type PublisherIndustryTemplate,
  type TenantIndustryProvisionRecord,
} from "@/lib/industry-templates";
import {
  INDUSTRY_SUB_SECTORS,
  getSubSectorsByModelId,
  getSubSectorsByParentCode,
  inferSubSectorFromText,
} from "@/lib/industry-subsectors";
import {
  buildWhatsAppShareUrl,
  getOfficialReportDocumentNumber,
  openOfficialActivationReportPrintWindow,
} from "@/lib/official-activation-report";
import type { AiTemplateGenerateResult } from "@/lib/ai-template-generator";
import type { EditionId, LicenseRecord, TenantCustomerRecord } from "@/lib/publisher-types";

interface IndustryTemplatesViewProps {
  tenants: TenantCustomerRecord[];
  licenses: LicenseRecord[];
  actorName: string;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

type SubView = "catalog" | "provision" | "builder" | "history";

const AI_PROMPT_EXAMPLES = [
  "Penyewaan alat berat excavator, dump truck & kontraktor tambang berbasis Hour Meter (HM)",
  "Pabrik pengolahan kelapa sawit (PKS/RAM TBS CPO), kebun inti plasma & pupuk saprotan",
  "Event Organizer (EO) korporat, produksi panggung LED, sound system, MICE & sponsorship",
  "Jasa outsourcing security BUJP, cleaning service gedung & facility management bulanan",
  "Klinik gigi spesialis, laboratorium medis & apotek skincare berizin",
];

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
  const [selectedSubSectorCode, setSelectedSubSectorCode] = useState<string>("");
  const [lastActivatedRecord, setLastActivatedRecord] =
    useState<TenantIndustryProvisionRecord | null>(null);
  const [paymentRef, setPaymentRef] = useState(() => `INV-SUB-${new Date().toISOString().slice(0, 10)}`);
  const [provisioning, setProvisioning] = useState(false);
  const [refreshingRemote, setRefreshingRemote] = useState(false);

  // AI Custom Template Architect state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiCompanyExample, setAiCompanyExample] = useState("");
  const [aiTargetEdition, setAiTargetEdition] = useState<PaidSubscriptionEdition>("sovereign");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiEngineUsed, setAiEngineUsed] = useState<string | null>(null);
  const [aiImpactSummary, setAiImpactSummary] = useState<
    AiTemplateGenerateResult["impactSummary"] | null
  >(null);
  const [aiBlueprintDraft, setAiBlueprintDraft] = useState<DynamicSystemBlueprint | null>(null);
  const [aiCouriersDraft, setAiCouriersDraft] = useState<
    PublisherIndustryTemplate["defaultCouriers"]
  >(undefined);
  const [aiUnitsRaw, setAiUnitsRaw] = useState("paket|Paket Layanan\nunit|Unit\njam|Jam Operasi");

  // Custom Template editable fields (auto-filled by AI or manually tweaked)
  const [customName, setCustomName] = useState("");
  const [customShortLabel, setCustomShortLabel] = useState("");
  const [customBaseModel, setCustomBaseModel] =
    useState<PublisherBusinessModelId>("custom_manufacturing");
  const [customTarget, setCustomTarget] = useState("");
  const [customTagline, setCustomTagline] = useState("");
  const [customCategoriesRaw, setCustomCategoriesRaw] = useState(
    "Layanan Utama|UTM|paket\nMaterial / Pendukung|MTR|unit\nKontrak Proyek|PRJ|kontrak",
  );
  const [customToolsRaw, setCustomToolsRaw] = useState(
    "Master Data Khusus Bidang Usaha\nTemplate Penawaran & Invoice Khusus\nWorkflow Operasional Vertikal",
  );
  const [customEnterpriseToolsRaw, setCustomEnterpriseToolsRaw] = useState("");
  const [customSovereignToolsRaw, setCustomSovereignToolsRaw] = useState("");
  const [customDocsRaw, setCustomDocsRaw] = useState(
    "Kontrak Kerjasama Khusus\nBerita Acara Serah Terima (BAST)",
  );
  const [customAiPromptContext, setCustomAiPromptContext] = useState("");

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

  useEffect(() => {
    if (!activeTenant) return;
    setSelectedEdition(activeTenantLicense?.editionId ?? "starter");

    // 1. Prioritize the exact 12x54 sub-sector & model registered by the client in Android/Web/Website!
    const exactSub = activeTenant.businessSubSectorCode
      ? INDUSTRY_SUB_SECTORS.find(
          (s) => s.code.toLowerCase() === activeTenant.businessSubSectorCode?.toLowerCase(),
        )
      : undefined;
    if (exactSub) {
      const parentTpl = templates.find(
        (t) => t.code === exactSub.parentTemplateCode || t.modelId === exactSub.parentModelId,
      );
      if (parentTpl) {
        setProvisionTemplateId(parentTpl.id);
        setSelectedSubSectorCode(exactSub.code);
        setManualLicenseKey(activeTenantLicense?.licenseKey ?? "");
        return;
      }
    }

    if (activeTenant.businessModel) {
      const modelTpl = templates.find((t) => t.modelId === activeTenant.businessModel);
      if (modelTpl) {
        setProvisionTemplateId(modelTpl.id);
        const subs = getSubSectorsByParentCode(modelTpl.code);
        setSelectedSubSectorCode(subs[0]?.code ?? "");
        setManualLicenseKey(activeTenantLicense?.licenseKey ?? "");
        return;
      }
    }

    // 2. Fallback to smart text inference from company name & industry label
    const inferredSub = inferSubSectorFromText(
      `${activeTenant.companyName} ${activeTenant.industry ?? ""}`,
    );
    if (inferredSub) {
      const parentTpl = templates.find(
        (t) => t.code === inferredSub.parentTemplateCode || t.modelId === inferredSub.parentModelId,
      );
      if (parentTpl) {
        setProvisionTemplateId(parentTpl.id);
        setSelectedSubSectorCode(inferredSub.code);
      }
    } else {
      const suggested = suggestIndustryTemplateForTenant(
        activeTenant.companyName,
        activeTenant.industry,
      );
      setProvisionTemplateId(suggested.id);
      const subs = getSubSectorsByParentCode(suggested.code);
      setSelectedSubSectorCode(subs[0]?.code ?? "");
    }
    setManualLicenseKey(activeTenantLicense?.licenseKey ?? "");
  }, [activeTenant, activeTenantLicense, templates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => {
      const subs = getSubSectorsByParentCode(t.code);
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.targetBusinesses.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        subs.some((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
      );
    });
  }, [templates, search]);

  const inspectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0],
    [templates, selectedTemplateId],
  );

  const selectedProvisionTemplate = useMemo(
    () => templates.find((t) => t.id === provisionTemplateId) ?? templates[0],
    [templates, provisionTemplateId],
  );

  const availableSubSectors = useMemo(() => {
    if (selectedProvisionTemplate.isCustom) return [];
    const byCode = getSubSectorsByParentCode(selectedProvisionTemplate.code);
    return byCode.length > 0 ? byCode : getSubSectorsByModelId(selectedProvisionTemplate.modelId);
  }, [selectedProvisionTemplate]);

  const effectiveSubSectorCode = useMemo(() => {
    if (availableSubSectors.length === 0) return "";
    if (availableSubSectors.some((s) => s.code === selectedSubSectorCode)) {
      return selectedSubSectorCode;
    }
    return availableSubSectors[0]?.code ?? "";
  }, [availableSubSectors, selectedSubSectorCode]);

  const effectiveProvisionPreview = useMemo(
    () => applySubSectorToTemplate(selectedProvisionTemplate, effectiveSubSectorCode).template,
    [selectedProvisionTemplate, effectiveSubSectorCode],
  );

  const previewTierTools = useMemo(() => {
    if (selectedEdition === "starter") {
      return { includedTools: [], documentTemplates: [] };
    }
    return buildTierToolsForTemplate(
      effectiveProvisionPreview,
      selectedEdition as PaidSubscriptionEdition,
    );
  }, [effectiveProvisionPreview, selectedEdition]);

  async function handleGenerateTemplateWithAi() {
    if (aiPrompt.trim().length < 4) {
      onToast("Tuliskan deskripsi bidang usaha klien minimal 4 karakter terlebih dahulu.", "error");
      return;
    }

    setAiGenerating(true);
    try {
      const res = await fetch("/api/industry-templates/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          targetEdition: aiTargetEdition,
          preferredModelId: "auto",
          companyExample: aiCompanyExample.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        engine?: string;
        template?: PublisherIndustryTemplate;
        impactSummary?: AiTemplateGenerateResult["impactSummary"];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.template) {
        onToast(data.error || "Gagal men-generate template dengan AI.", "error");
        return;
      }

      const tpl = data.template;
      setCustomName(tpl.name);
      setCustomShortLabel(tpl.shortLabel);
      setCustomBaseModel(tpl.modelId);
      setCustomTarget(tpl.targetBusinesses);
      setCustomTagline(tpl.tagline);
      setCustomCategoriesRaw(
        tpl.defaultCategories
          .map((c) => `${c.name}|${c.groupCode}|${c.defaultUnit || "paket"}`)
          .join("\n"),
      );
      setAiUnitsRaw(tpl.defaultUnits.map((u) => `${u.code}|${u.name}`).join("\n"));
      setCustomToolsRaw(tpl.proTools.join("\n"));
      setCustomEnterpriseToolsRaw(tpl.enterpriseTools.join("\n"));
      setCustomSovereignToolsRaw(tpl.sovereignFullTools.join("\n"));
      setCustomDocsRaw(tpl.documentTemplates.join("\n"));
      setCustomAiPromptContext(tpl.aiPromptContext);
      setAiBlueprintDraft(tpl.systemBlueprint ?? null);
      setAiCouriersDraft(tpl.defaultCouriers);
      setAiImpactSummary(data.impactSummary ?? null);
      setAiEngineUsed(
        data.engine === "openai_gpt"
          ? "OpenAI GPT Architect"
          : "WACRM AI Industry Architect Engine",
      );

      onToast(
        `AI berhasil menyusun blueprint lengkap "${tpl.name}" (Master Data, COA Akuntansi, Pajak, Menu & AI)! Periksa lalu klik Simpan.`,
        "success",
      );
    } catch {
      onToast("Koneksi ke AI Architect API terganggu.", "error");
    } finally {
      setAiGenerating(false);
    }
  }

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
      subSectorCode: effectiveSubSectorCode || undefined,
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
      setLastActivatedRecord(savedRecord);
      setProvisions((prev) => {
        const next = [savedRecord, ...prev.filter((p) => p.id !== savedRecord.id)];
        savePublisherProvisions(next);
        return next;
      });

      if (res.ok && data.ok) {
        onToast(
          `Template "${savedRecord.templateName}" v${savedRecord.blueprintVersion} (${savedRecord.editionId.toUpperCase()}) aktif untuk ${savedRecord.companyName}! Sistem WACRM (Menu, Master Data, Akuntansi COA & AI) otomatis diperbarui.`,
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

  async function handleResyncRecord(record: TenantIndustryProvisionRecord, bumpVersion = false) {
    setProvisioning(true);
    try {
      const rawTpl = templates.find((t) => t.id === record.templateId);
      const latestTpl = rawTpl
        ? applySubSectorToTemplate(rawTpl, record.subSectorCode).template
        : undefined;
      const nextVersion = bumpVersion
        ? (record.blueprintVersion ?? 1) + 1
        : (latestTpl?.blueprintVersion ?? record.blueprintVersion ?? 1);
      const payloadToPush: TenantIndustryProvisionRecord = latestTpl
        ? {
            ...record,
            templateName: latestTpl.name,
            blueprintVersion: nextVersion,
            customCategories: latestTpl.defaultCategories,
            customUnits: latestTpl.defaultUnits,
            customCouriers: latestTpl.defaultCouriers,
            documentTemplates: buildTierToolsForTemplate(latestTpl, record.editionId)
              .documentTemplates,
            includedTools: buildTierToolsForTemplate(latestTpl, record.editionId).includedTools,
            aiPromptContext: latestTpl.aiPromptContext,
            systemBlueprint: latestTpl.systemBlueprint
              ? { ...latestTpl.systemBlueprint, blueprintVersion: nextVersion }
              : record.systemBlueprint,
            provisionedAt: new Date().toISOString(),
          }
        : {
            ...record,
            blueprintVersion: nextVersion,
            provisionedAt: new Date().toISOString(),
          };

      const res = await fetch("/api/industry-provisioning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadToPush),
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
        onToast(
          `Pembaruan Sistem WACRM v${nextVersion} berhasil didorong ke ${record.companyName}!`,
          "success",
        );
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
      onToast("Masukkan nama template atau klik Generate dengan AI terlebih dahulu.", "error");
      return;
    }

    const base =
      PUBLISHER_INDUSTRY_TEMPLATES.find((t) => t.modelId === customBaseModel) ??
      PUBLISHER_INDUSTRY_TEMPLATES[0];

    const stamp = Date.now();
    const palette = ["#10b981", "#0ea5e9", "#f59e0b", "#6366f1", "#ec4899", "#8b5cf6"];
    const parsedCats = customCategoriesRaw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [name, code, unit] = line.split("|").map((s) => s.trim());
        return {
          id: `ai-cat-${stamp}-${idx + 1}`,
          name: name || `Kategori ${idx + 1}`,
          description: `Kategori khusus ${customName.trim()}`,
          groupCode: (code || `CT${idx + 1}`).toUpperCase().slice(0, 4),
          defaultUnit: unit || "paket",
          badgeColorHex: palette[idx % palette.length],
        };
      });

    const parsedUnits = aiUnitsRaw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [code, name] = line.split("|").map((s) => s.trim());
        return {
          id: `ai-u-${stamp}-${idx + 1}`,
          code: (code || `u${idx + 1}`).toLowerCase(),
          name: name || code || `Satuan ${idx + 1}`,
        };
      });

    const parsedProTools = customToolsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedEntTools = customEnterpriseToolsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedSovTools = customSovereignToolsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedDocs = customDocsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const shortLbl = customShortLabel.trim() || customName.trim().slice(0, 22);
    const mergedBlueprint: DynamicSystemBlueprint = {
      ...(aiBlueprintDraft ?? { blueprintVersion: 1 }),
      blueprintVersion: 1,
      generatedByAi: Boolean(aiBlueprintDraft?.generatedByAi),
      shortLabel: shortLbl,
      fullLabel: customName.trim(),
      tagline:
        customTagline.trim() ||
        aiBlueprintDraft?.tagline ||
        `Template eksklusif Publisher HQ berbasis sektor ${base.shortLabel}.`,
    };

    const nextTemplate: PublisherIndustryTemplate = {
      id: `tpl-custom-${stamp}`,
      code: `TPL-AI-${String(templates.length + 1).padStart(2, "0")}`,
      modelId: customBaseModel,
      name: customName.trim(),
      shortLabel: shortLbl,
      tagline: mergedBlueprint.tagline!,
      targetBusinesses: customTarget.trim() || customName.trim(),
      isCustom: true,
      generatedByAi: Boolean(aiBlueprintDraft?.generatedByAi),
      blueprintVersion: 1,
      proTools: parsedProTools.length > 0 ? parsedProTools : base.proTools,
      enterpriseTools: parsedEntTools.length > 0 ? parsedEntTools : base.enterpriseTools,
      sovereignFullTools:
        parsedSovTools.length > 0
          ? parsedSovTools
          : [...base.sovereignFullTools, `Custom Blueprint Eksklusif: ${customName.trim()}`],
      documentTemplates: parsedDocs.length > 0 ? parsedDocs : base.documentTemplates,
      defaultCategories: parsedCats.length > 0 ? parsedCats : base.defaultCategories,
      defaultUnits: parsedUnits.length > 0 ? parsedUnits : base.defaultUnits,
      defaultCouriers: aiCouriersDraft,
      aiPromptContext:
        customAiPromptContext.trim() ||
        `Bisnis klien menggunakan template khusus "${customName.trim()}". ${base.aiPromptContext}`,
      systemBlueprint: mergedBlueprint,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    setTemplates((prev) => {
      const next = [nextTemplate, ...prev];
      savePublisherIndustryTemplates(next);
      return next;
    });
    setSelectedTemplateId(nextTemplate.id);
    setProvisionTemplateId(nextTemplate.id);
    setSubView("provision");
    onToast(
      `Template "${nextTemplate.name}" (${nextTemplate.code}) tersimpan! Langsung siap di-Provision ke pelanggan & memperbarui Master Data, Akuntansi COA, Menu & AI WACRM.`,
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
              M04B · AI Template Bidang Usaha, Piranti &amp; Dynamic WACRM Updater
            </div>
            <h2 className="mt-2.5 text-2xl font-black tracking-tight text-white">
              AI Arsitek Template Bidang Usaha, Piranti &amp; Pembaruan Sistem WACRM Otomatis
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Bangun template bidang usaha apa saja dengan <strong className="text-violet-300">AI Architect</strong>{" "}
              (Master Data, Bagan Akun COA PSAK, Profil Pajak, Menu Sidebar, Dokumen &amp; Prompt AI).
              Setelah pembayaran pelanggan diverifikasi pada{" "}
              <strong>Provisioning Pasca-Bayar</strong>, seluruh subsistem WACRM pelanggan diperbarui
              otomatis sesuai template &amp; versi paketnya (<strong>tidak diberikan untuk Starter UMKM gratis</strong>).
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
            { id: "builder" as const, label: "Buat Template Custom (AI Architect)", icon: Wand2 },
            { id: "provision" as const, label: "Provisioning Pasca-Bayar", icon: Send },
            { id: "catalog" as const, label: `Katalog Template & Piranti (${templates.length})`, icon: Layers },
            { id: "history" as const, label: `Riwayat & Update WACRM (${provisions.length})`, icon: CheckCircle2 },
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
                    ? item.id === "builder"
                      ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25"
                      : "bg-indigo-600 text-white shadow-lg shadow-indigo-500/20"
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
                Aktivasi Template &amp; Auto-Update Sistem WACRM Pasca-Bayar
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
                          const inferredSub = inferSubSectorFromText(e.target.value);
                          if (inferredSub) {
                            const parentTpl = templates.find(
                              (t) =>
                                t.code === inferredSub.parentTemplateCode ||
                                t.modelId === inferredSub.parentModelId,
                            );
                            if (parentTpl) {
                              setProvisionTemplateId(parentTpl.id);
                              setSelectedSubSectorCode(inferredSub.code);
                              return;
                            }
                          }
                          const s = suggestIndustryTemplateForTenant(e.target.value);
                          setProvisionTemplateId(s.id);
                        }
                      }}
                      placeholder="Contoh: Berkah Laundry Kiloan / PT. MBC Cybermedia"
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
                1. Kelompok Sektor Utama (12 Grup + Custom AI) *
                <select
                  value={provisionTemplateId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setProvisionTemplateId(nextId);
                    const nextTpl = templates.find((t) => t.id === nextId);
                    if (nextTpl && !nextTpl.isCustom) {
                      const subs = getSubSectorsByParentCode(nextTpl.code);
                      setSelectedSubSectorCode(subs[0]?.code ?? "");
                    } else {
                      setSelectedSubSectorCode("");
                    }
                  }}
                  className="mt-1.5 w-full rounded-xl border border-indigo-500/40 bg-slate-950 px-3 py-2.5 text-sm font-normal text-white"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.code}] {t.generatedByAi ? "✨ AI · " : ""}
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              {availableSubSectors.length > 0 && (
                <label className="block text-xs font-bold text-emerald-300 sm:col-span-2">
                  2. Jenis Usaha Spesifik (Sub-Bidang Usaha dalam {selectedProvisionTemplate.code}) *
                  <select
                    value={effectiveSubSectorCode}
                    onChange={(e) => setSelectedSubSectorCode(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-emerald-500/50 bg-emerald-950/30 px-3 py-2.5 text-sm font-semibold text-white"
                  >
                    {availableSubSectors.map((sub) => (
                      <option key={sub.code} value={sub.code} className="bg-slate-950 text-white">
                        [{sub.code}] {sub.name} — {sub.shortLabel}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-normal text-slate-400">
                    Menu, kategori Master Data, satuan (UoM), alur kerja, dokumen, COA pajak &amp;
                    Asisten AI otomatis difokuskan ke sub-bidang spesifik ini di Android &amp; Desktop.
                  </span>
                </label>
              )}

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
                  ? "Mengirim Blueprint & Memperbarui Sistem WACRM..."
                  : `Verifikasi Pembayaran & Aktifkan Template (${selectedEdition.toUpperCase()}) ke WACRM`}
              </button>
            )}

            {lastActivatedRecord && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-emerald-300">
                      ✓ Berita Acara &amp; Laporan Resmi Siap Diberikan ke Klien
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-300">
                      No. Dokumen:{" "}
                      <strong className="font-mono text-white">
                        {getOfficialReportDocumentNumber(lastActivatedRecord)}
                      </strong>{" "}
                      · {lastActivatedRecord.companyName} (
                      {lastActivatedRecord.subSectorName || lastActivatedRecord.templateName})
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openOfficialActivationReportPrintWindow(lastActivatedRecord)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak / PDF Laporan Resmi
                    </button>
                    <a
                      href={buildWhatsAppShareUrl(lastActivatedRecord)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-slate-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Kirim Ringkasan via WA
                    </a>
                  </div>
                </div>
              </div>
            )}
          </form>

          {/* Live Preview of What Gets Updated in WACRM */}
          <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Wrench className="h-4 w-4 text-indigo-400" />
                Pratinjau Pembaruan Sistem WACRM
              </h3>
              <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
                {effectiveSubSectorCode || effectiveProvisionPreview.code} · v
                {effectiveProvisionPreview.blueprintVersion ?? 1}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 font-bold text-white">
                <span>{effectiveProvisionPreview.name}</span>
                {effectiveProvisionPreview.generatedByAi && (
                  <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-200">
                    AI BLUEPRINT
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {effectiveProvisionPreview.tagline}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {effectiveProvisionPreview.defaultCategories.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                  >
                    {c.groupCode} · {c.name}
                  </span>
                ))}
              </div>
              {effectiveProvisionPreview.defaultUnits.length > 0 && (
                <div className="mt-2 text-[10.5px] text-sky-300">
                  Satuan (UoM):{" "}
                  {effectiveProvisionPreview.defaultUnits
                    .map((u) => `${u.name} (${u.code})`)
                    .join(" · ")}
                </div>
              )}
            </div>

            {effectiveProvisionPreview.systemBlueprint?.operations?.workflowStages && (
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/15 p-3 text-xs">
                <div className="font-extrabold text-emerald-200">
                  Alur Operasional ({effectiveProvisionPreview.shortLabel})
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10.5px] text-slate-200">
                  {effectiveProvisionPreview.systemBlueprint.operations.workflowStages.map(
                    (st, i) => (
                      <span key={st} className="inline-flex items-center gap-1">
                        {i > 0 && <span className="text-slate-500">→</span>}
                        <span className="rounded bg-slate-900 px-2 py-0.5 font-semibold text-emerald-200">
                          {st}
                        </span>
                      </span>
                    ),
                  )}
                </div>
              </div>
            )}

            {effectiveProvisionPreview.systemBlueprint?.accounting && (
              <div className="rounded-2xl border border-violet-500/30 bg-violet-950/20 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-extrabold text-violet-200">
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Auto-Update Akuntansi &amp; Pajak WACRM
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  •{" "}
                  <strong>
                    {effectiveProvisionPreview.systemBlueprint.accounting.coaAccounts.length} Akun COA PSAK
                  </strong>{" "}
                  +{" "}
                  {effectiveProvisionPreview.systemBlueprint.accounting.incomeCategories.length}{" "}
                  Pendapatan &amp;{" "}
                  {effectiveProvisionPreview.systemBlueprint.accounting.expenseCategories.length}{" "}
                  Beban
                </div>
                <div className="mt-0.5 text-[11px] text-emerald-300">
                  • PPN{" "}
                  {(
                    effectiveProvisionPreview.systemBlueprint.accounting.taxProfile.defaultPpnRate *
                    100
                  ).toFixed(0)}
                  % ·{" "}
                  {effectiveProvisionPreview.systemBlueprint.accounting.taxProfile.defaultPphLabel}
                </div>
              </div>
            )}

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
                  <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs text-slate-200">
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

      {/* VIEW 2: 12-SECTOR + AI CUSTOM TEMPLATE CATALOG */}
      {subView === "catalog" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari bidang usaha (Media, GRC, Alat Berat, Sawit, dll)..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="max-h-[580px] space-y-2 overflow-y-auto pr-1">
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
                        {tpl.code} · v{tpl.blueprintVersion ?? 1}
                      </span>
                      <div className="flex items-center gap-1">
                        {tpl.generatedByAi && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-200">
                            AI ARCHITECT
                          </span>
                        )}
                        {tpl.isCustom && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-200">
                            CUSTOM HQ
                          </span>
                        )}
                      </div>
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
                    {inspectedTemplate.code} · {inspectedTemplate.modelId} · v
                    {inspectedTemplate.blueprintVersion ?? 1}
                  </span>
                  <h3 className="mt-1 text-lg font-black text-white">{inspectedTemplate.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">{inspectedTemplate.tagline}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProvisionTemplateId(inspectedTemplate.id);
                    const subs = getSubSectorsByParentCode(inspectedTemplate.code);
                    setSelectedSubSectorCode(subs[0]?.code ?? "");
                    setSubView("provision");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  Provision ke Pelanggan
                </button>
              </div>

              {getSubSectorsByParentCode(inspectedTemplate.code).length > 0 && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                      Breakdown Sub-Bidang Usaha Spesifik ({getSubSectorsByParentCode(inspectedTemplate.code).length} Jenis dalam {inspectedTemplate.code} · Total {INDUSTRY_SUB_SECTORS.length} Sub-Sektor)
                    </div>
                  </div>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {getSubSectorsByParentCode(inspectedTemplate.code).map((sub) => (
                      <button
                        key={sub.code}
                        type="button"
                        onClick={() => {
                          setProvisionTemplateId(inspectedTemplate.id);
                          setSelectedSubSectorCode(sub.code);
                          setSubView("provision");
                        }}
                        className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-left transition hover:border-emerald-500/60 hover:bg-slate-900"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-extrabold text-emerald-400">
                            {sub.code}
                          </span>
                          <span className="text-[10px] font-bold text-indigo-300">
                            Pilih &amp; Provision →
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-white">{sub.name}</div>
                        <div className="mt-0.5 line-clamp-2 text-[10.5px] text-slate-400">
                          {sub.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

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

              {inspectedTemplate.systemBlueprint?.accounting && (
                <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-3.5 text-xs">
                  <div className="font-extrabold text-indigo-200">
                    Dynamic System Blueprint: Bagan Akun (COA PSAK) &amp; Pajak Otomatis WACRM
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-300">
                    PPN{" "}
                    {(
                      inspectedTemplate.systemBlueprint.accounting.taxProfile.defaultPpnRate * 100
                    ).toFixed(0)}
                    % · {inspectedTemplate.systemBlueprint.accounting.taxProfile.defaultPphLabel}
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {inspectedTemplate.systemBlueprint.accounting.coaAccounts.map((acc) => (
                      <div
                        key={acc.code}
                        className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <span className="font-mono font-bold text-emerald-300">{acc.code}</span>{" "}
                        {acc.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: AI CUSTOM TEMPLATE ARCHITECT & SYSTEM BLUEPRINT BUILDER */}
      {subView === "builder" && (
        <div className="space-y-5">
          {/* AI Prompt Studio */}
          <div className="rounded-3xl border border-violet-500/40 bg-gradient-to-br from-violet-950/45 via-slate-900 to-indigo-950/45 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-[11px] font-extrabold text-violet-200">
                  <Bot className="h-3.5 w-3.5" />
                  AI Industry Template &amp; System Architect (Khusus Enterprise / Sovereign Corporate)
                </div>
                <h3 className="mt-2 text-lg font-black text-white">
                  Generate Template Bidang Usaha, Akuntansi COA, Master Data &amp; Piranti Otomatis dengan AI
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Jelaskan bidang usaha klien apa saja (termasuk industri baru yang belum ada di 12 sektor bawaan).
                  AI akan menyusun Master Data, Bagan Akun (COA PSAK), Profil Pajak, Label Menu Sidebar,
                  Workflow Operasi, Dokumen &amp; Prompt Asisten Suara agar WACRM klien otomatis ter-update saat Provisioning.
                </p>
              </div>
              {aiEngineUsed && (
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
                  ✓ {aiEngineUsed}
                </span>
              )}
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-8">
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Contoh: Usaha penyewaan alat berat excavator & dump truck untuk kontraktor tambang berbasis jam operasi (HM), kontrol solar, sparepart hydraulic, dan tagihan termin PPh 23..."
                  className="w-full rounded-2xl border border-violet-400/40 bg-slate-950/90 p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  <span className="self-center text-[10px] font-bold uppercase text-slate-400">
                    Contoh Cepat:
                  </span>
                  {AI_PROMPT_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setAiPrompt(ex)}
                      className="rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[10px] font-semibold text-slate-200 transition hover:border-violet-400 hover:text-violet-200"
                    >
                      {ex.slice(0, 42)}...
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2.5 lg:col-span-4">
                <label className="block text-[11px] font-bold text-slate-300">
                  Contoh Nama Perusahaan Klien (Opsional)
                  <input
                    value={aiCompanyExample}
                    onChange={(e) => setAiCompanyExample(e.target.value)}
                    placeholder="Contoh: PT. Kalimantan Heavy Rental"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-normal text-white"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-300">
                  Target Paket Langganan
                  <select
                    value={aiTargetEdition}
                    onChange={(e) =>
                      setAiTargetEdition(e.target.value as PaidSubscriptionEdition)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-normal text-white"
                  >
                    <option value="sovereign">Sovereign Corporate (FULL System Blueprint)</option>
                    <option value="enterprise">Enterprise AI Suite (12 Sektor + AI)</option>
                    <option value="pro">Growth Pro (Inti)</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => void handleGenerateTemplateWithAi()}
                  disabled={aiGenerating}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 via-indigo-500 to-emerald-500 px-4 py-3 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
                >
                  <Wand2 className={`h-4 w-4 ${aiGenerating ? "animate-spin" : ""}`} />
                  {aiGenerating
                    ? "AI Sedang Merancang Sistem WACRM..."
                    : "Generate Template Lengkap dengan AI"}
                </button>
              </div>
            </div>

            {/* Dynamic WACRM System Impact Preview after AI Generation */}
            {aiImpactSummary && (
              <div className="mt-5 rounded-2xl border border-emerald-500/35 bg-slate-950/85 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <span className="font-extrabold text-emerald-300">
                    ⚡ Dampak Pembaruan Otomatis Sistem WACRM Saat Template Ini Di-Provision:
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                    Aman Non-Destruktif (Data Transaksi Lama Utuh)
                  </span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <div className="font-bold text-sky-300">1. Master Data</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {aiImpactSummary.masterDataChanges.map((x) => (
                        <li key={x}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-emerald-300">2. Akuntansi &amp; Pajak</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {aiImpactSummary.accountingChanges.map((x) => (
                        <li key={x}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-amber-300">3. Menu &amp; Navigasi</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {aiImpactSummary.navigationChanges.map((x) => (
                        <li key={x}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-indigo-300">4. Operasi &amp; Dokumen</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {aiImpactSummary.operationsChanges.map((x) => (
                        <li key={x}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-violet-300">5. Asisten AI &amp; SEO</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
                      {aiImpactSummary.aiAndSeoChanges.map((x) => (
                        <li key={x}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Editable Blueprint Review Form */}
          <form
            onSubmit={handleCreateCustomTemplate}
            className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/90 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Plus className="h-4 w-4 text-violet-400" />
                Review, Sesuaikan &amp; Simpan Template Bidang Usaha ke Katalog
              </h3>
              {aiBlueprintDraft?.accounting && (
                <span className="rounded-full bg-indigo-500/20 px-2.5 py-1 text-[10px] font-bold text-indigo-200">
                  ✓ Termasuk {aiBlueprintDraft.accounting.coaAccounts.length} Akun COA PSAK + Profil Pajak + Menu Adaptif
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-300">
                Nama Template Bidang Usaha *
                <input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Otomatis terisi oleh AI atau ketik manual..."
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300">
                Label Singkat Sidebar WACRM
                <input
                  value={customShortLabel}
                  onChange={(e) => setCustomShortLabel(e.target.value)}
                  placeholder="Contoh: Alat Berat & Tambang"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-normal text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300">
                Basis Engine Operasi Vertikal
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
                Satuan Operasi (Format: kode|Nama Satuan per baris)
                <textarea
                  rows={4}
                  value={aiUnitsRaw}
                  onChange={(e) => setAiUnitsRaw(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs font-normal text-sky-200"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300">
                Daftar Piranti Inti Growth Pro (1 piranti per baris)
                <textarea
                  rows={4}
                  value={customToolsRaw}
                  onChange={(e) => setCustomToolsRaw(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-normal text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300">
                Template Dokumen Bisnis (1 dokumen per baris)
                <textarea
                  rows={4}
                  value={customDocsRaw}
                  onChange={(e) => setCustomDocsRaw(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-normal text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300 sm:col-span-2">
                Konteks Prompt 9 Agen AI &amp; Asisten Suara WACRM
                <textarea
                  rows={2}
                  value={customAiPromptContext}
                  onChange={(e) => setCustomAiPromptContext(e.target.value)}
                  placeholder="Instruksi bisnis yang akan otomatis memandu AI CS & Asisten Suara pelanggan..."
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs font-normal text-white"
                />
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-emerald-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Simpan Template ke Katalog &amp; Lanjut ke Provisioning Pasca-Bayar →
            </button>
          </form>
        </div>
      )}

      {/* VIEW 4: PROVISIONING HISTORY & LIVE WACRM SYSTEM UPDATE PUSH */}
      {subView === "history" && (
        <div className="space-y-3 rounded-3xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Building2 className="h-4 w-4 text-emerald-400" />
                Riwayat Aktivasi &amp; Pembaruan Sistem WACRM Pelanggan ({provisions.length})
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Gunakan tombol <strong>Dorong Update Sistem WACRM</strong> untuk memperbarui Master Data,
                Bagan Akun COA, Menu &amp; AI pada tenant kapan saja template berubah.
              </p>
            </div>
          </div>

          {provisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
              Belum ada aktivasi template bidang usaha. Buat template dengan{" "}
              <strong>AI Architect</strong> atau buka tab <strong>Provisioning Pasca-Bayar</strong>{" "}
              untuk mengaktifkan template bagi pelanggan yang sudah berlangganan.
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
                      <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-200">
                        v{rec.blueprintVersion ?? 1}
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
                      Template: <strong>{rec.subSectorName || rec.templateName}</strong> (
                      {rec.subSectorCode || rec.templateCode}) · {rec.includedTools.length} piranti
                      ·{" "}
                      {rec.systemBlueprint?.accounting
                        ? `${rec.systemBlueprint.accounting.coaAccounts.length} akun COA`
                        : "COA standar sektor"}{" "}
                      · Ref: {rec.paymentRef} · Dok:{" "}
                      <span className="font-mono text-emerald-300">
                        {getOfficialReportDocumentNumber(rec)}
                      </span>
                    </div>
                    {rec.syncMessage && (
                      <div className="text-[11px] text-slate-400">{rec.syncMessage}</div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openOfficialActivationReportPrintWindow(rec)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-500"
                    >
                      <Printer className="h-3 w-3" />
                      Laporan Resmi (PDF)
                    </button>
                    <a
                      href={buildWhatsAppShareUrl(rec)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/50"
                    >
                      <MessageSquare className="h-3 w-3" />
                      Kirim WA
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleResyncRecord(rec, true)}
                      disabled={provisioning}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-indigo-500"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Dorong Update WACRM (v{(rec.blueprintVersion ?? 1) + 1})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
