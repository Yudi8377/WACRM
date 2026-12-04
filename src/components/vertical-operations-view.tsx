"use client";

import { useMemo, useState } from "react";
import {
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileCheck2,
  Hammer,
  MessageCircle,
  Newspaper,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  formatIdr,
  type AppEditionId,
  type BusinessModelId,
  type ContactRecord,
  type StoreBusinessProfile,
} from "@/lib/crm-types";
import {
  getEditionIndustryAdaptationMeta,
  resolveBusinessContext,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import {
  buildDefaultMilestones,
  BUSINESS_VERTICAL_BLUEPRINTS,
  calculateCustomJobTotals,
  calculateMediaOrderTotals,
  computeVerticalOperationsKpis,
  CUSTOM_JOB_CATEGORY_LABELS,
  getVerticalBlueprint,
  loadVerticalOperationsState,
  MEDIA_PACKAGE_LABELS,
  MEDIA_STATUS_LABELS,
  renderCustomJobRabSpkPrintHtml,
  renderMediaInvoicePrintHtml,
  saveVerticalOperationsState,
  SERVICE_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type BomMaterialLine,
  type CustomJobCategory,
  type CustomJobStage,
  type CustomProductionJob,
  type MediaCampaignOrder,
  type MediaOrderStatus,
  type MediaPackageType,
  type ServiceBookingStatus,
  type ServiceBookingType,
  type ServiceRetainerBooking,
  type VerticalOperationsState,
} from "@/lib/vertical-operations";
import {
  getSectorOperationsUiProfile,
  type OperationsSubTab,
} from "@/lib/vertical-operations-profiles";

type SubTab = OperationsSubTab;

function openPrintHtml(html: string) {
  if (typeof window === "undefined") return;
  const w = window.open("", "_blank", "noopener,noreferrer,width=920,height=720");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => w.print(), 250);
}

function toWaHref(phone: string, text: string): string {
  const digits = (phone || "").replace(/[^0-9]/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function VerticalOperationsView({
  tenantId,
  editionId = "pro",
  provisionedPack = null,
  storeProfile,
  contacts,
  onUpgradeRequest,
  onSaveBusinessModel,
  onCreateAccountingEntry,
  onNotify,
}: {
  tenantId: string;
  editionId?: AppEditionId;
  provisionedPack?: ProvisionedIndustryPack | null;
  storeProfile: StoreBusinessProfile;
  contacts: ContactRecord[];
  onUpgradeRequest?: () => void;
  onSaveBusinessModel: (modelId: BusinessModelId) => void;
  onCreateAccountingEntry: (input: {
    entryDate?: string;
    kind: "expense" | "income" | "capital";
    categoryName: string;
    amount: number;
    description: string;
  }) => Promise<void>;
  onNotify?: (msg: string) => void;
}) {
  const tierMeta = useMemo(() => getEditionIndustryAdaptationMeta(editionId), [editionId]);
  const resolvedContext = useMemo(
    () => resolveBusinessContext(storeProfile, undefined, { editionId, provisionedPack }),
    [storeProfile, editionId, provisionedPack],
  );
  const activeBlueprint = useMemo(
    () => getVerticalBlueprint(resolvedContext.modelId),
    [resolvedContext.modelId],
  );
  const activeSubSectorCode =
    provisionedPack?.templateCode || storeProfile.businessSubSectorCode || undefined;
  const sectorProfile = useMemo(
    () => getSectorOperationsUiProfile(resolvedContext.modelId, activeSubSectorCode),
    [resolvedContext.modelId, activeSubSectorCode],
  );
  const projUi = sectorProfile.projectTab;
  const svcUi = sectorProfile.serviceTab;
  const mediaUi = sectorProfile.mediaTab;

  const [subTabState, setSubTab] = useState<SubTab>(sectorProfile.defaultSubTab);
  // A tab that the current sector does not expose falls back to the sector default (derived, no effect).
  const subTab: SubTab = sectorProfile.visibleTabs.includes(subTabState)
    ? subTabState
    : sectorProfile.defaultSubTab;
  const [opsState, setOpsState] = useState<VerticalOperationsState>(() =>
    loadVerticalOperationsState(tenantId),
  );
  const [opsTenantId, setOpsTenantId] = useState(tenantId);
  const [toast, setToast] = useState<string | null>(null);

  // Reload operations state when the tenant changes (adjusting state during render, not in an effect).
  if (opsTenantId !== tenantId) {
    setOpsTenantId(tenantId);
    setOpsState(loadVerticalOperationsState(tenantId));
  }

  const showToast = (msg: string) => {
    setToast(msg);
    onNotify?.(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 4000);
  };

  const commitState = (updater: (prev: VerticalOperationsState) => VerticalOperationsState) => {
    setOpsState((prev) => {
      const next = updater(prev);
      saveVerticalOperationsState(tenantId, next);
      return next;
    });
  };

  const kpis = useMemo(() => computeVerticalOperationsKpis(opsState), [opsState]);
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // ---- MEDIA MODAL STATE ----
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaForm, setMediaForm] = useState({
    clientName: "",
    clientWhatsapp: "",
    campaignTitle: "",
    packageType: "advertorial" as MediaPackageType,
    channelSlot: "Portal Berita · Headline + Share Sosmed",
    startDate: todayStr,
    endDate: todayStr,
    publishCount: 1,
    contractDppIdr: 0,
    applyPpn11: false,
    applyPph23: true,
    contributorFeeIdr: 0,
    proofUrl: "",
    notes: "",
  });

  // ---- PRODUCTION / PROJECT MODAL STATE (100% SECTOR-AWARE & CLEAN DEFAULTS) ----
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobForm, setJobForm] = useState({
    projectName: "",
    clientName: "",
    clientWhatsapp: "",
    siteLocation: "",
    category: projUi.categories[0]?.value ?? ("it_software_app" as CustomJobCategory),
    volumeQty: 1,
    volumeUnit: projUi.units[0]?.value ?? ("paket" as CustomProductionJob["volumeUnit"]),
    unitPriceIdr: 0,
    laborCostIdr: 0,
    overheadCostIdr: 0,
    targetFinishDate: todayStr,
    notes: "",
  });
  const [jobBomItems, setJobBomItems] = useState<BomMaterialLine[]>([]);
  const [newBomRow, setNewBomRow] = useState({
    materialName: "",
    qty: 1,
    unit: projUi.costItemUnitDefault,
    unitCostIdr: 0,
  });

  const openJobModal = () => {
    setJobForm({
      projectName: "",
      clientName: "",
      clientWhatsapp: "",
      siteLocation: "",
      category: projUi.categories[0]?.value ?? ("it_software_app" as CustomJobCategory),
      volumeQty: 1,
      volumeUnit: projUi.units[0]?.value ?? ("paket" as CustomProductionJob["volumeUnit"]),
      unitPriceIdr: 0,
      laborCostIdr: 0,
      overheadCostIdr: 0,
      targetFinishDate: todayStr,
      notes: "",
    });
    setJobBomItems([]);
    setNewBomRow({
      materialName: "",
      qty: 1,
      unit: projUi.costItemUnitDefault,
      unitCostIdr: 0,
    });
    setJobModalOpen(true);
  };

  // ---- SERVICE / RETAINER / RENTAL MODAL STATE (100% SECTOR-AWARE & CLEAN DEFAULTS) ----
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState({
    type: svcUi.allowedTypes[0]?.value ?? ("retainer_bulanan" as ServiceBookingType),
    customerName: "",
    customerWhatsapp: "",
    serviceTitle: "",
    assetOrUnitRef: "",
    startDate: todayStr,
    endDate: todayStr,
    feeIdr: 0,
    depositIdr: 0,
    notes: "",
  });

  const openServiceModal = () => {
    setSvcForm({
      type: svcUi.allowedTypes[0]?.value ?? ("retainer_bulanan" as ServiceBookingType),
      customerName: "",
      customerWhatsapp: "",
      serviceTitle: "",
      assetOrUnitRef: "",
      startDate: todayStr,
      endDate: todayStr,
      feeIdr: 0,
      depositIdr: 0,
      notes: "",
    });
    setSvcModalOpen(true);
  };

  // ---- HANDLERS: MEDIA ----
  const handleCreateMediaOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaForm.clientName.trim() || !mediaForm.campaignTitle.trim()) return;
    const code = `MED-${new Date().toISOString().slice(2, 7).replace("-", "")}-${String(
      opsState.mediaOrders.length + 1,
    ).padStart(3, "0")}`;
    const nextOrder: MediaCampaignOrder = {
      id: `med-${Date.now()}`,
      orderCode: code,
      clientName: mediaForm.clientName.trim(),
      clientWhatsapp: mediaForm.clientWhatsapp.trim(),
      campaignTitle: mediaForm.campaignTitle.trim(),
      packageType: mediaForm.packageType,
      channelSlot: mediaForm.channelSlot.trim(),
      startDate: mediaForm.startDate,
      endDate: mediaForm.endDate,
      publishCount: Math.max(1, Number(mediaForm.publishCount) || 1),
      contractDppIdr: Math.max(0, Number(mediaForm.contractDppIdr) || 0),
      applyPpn11: mediaForm.applyPpn11,
      applyPph23: mediaForm.applyPph23,
      contributorFeeIdr: Math.max(0, Number(mediaForm.contributorFeeIdr) || 0),
      proofUrl: mediaForm.proofUrl.trim(),
      status: "draft_mou",
      notes: mediaForm.notes.trim(),
      journalPosted: false,
      createdAt: new Date().toISOString(),
    };
    commitState((prev) => ({ ...prev, mediaOrders: [nextOrder, ...prev.mediaOrders] }));
    setMediaModalOpen(false);
    setMediaForm((prev) => ({
      ...prev,
      clientName: "",
      clientWhatsapp: "",
      campaignTitle: "",
      proofUrl: "",
      notes: "",
    }));
    showToast(`Order Media ${code} berhasil dibuat.`);
  };

  const handlePostMediaToAccounting = async (order: MediaCampaignOrder) => {
    const totals = calculateMediaOrderTotals(order);
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "income",
      categoryName: "Pendapatan Jasa Media & Publikasi",
      amount: totals.netReceivableIdr,
      description: `${order.orderCode} · ${order.clientName} — ${order.campaignTitle} (DPP ${formatIdr(
        totals.dpp,
      )}${totals.pph23 > 0 ? `, PPh 23 -${formatIdr(totals.pph23)}` : ""})`,
    });
    if (totals.contributorFee > 0) {
      await onCreateAccountingEntry({
        entryDate: todayStr,
        kind: "expense",
        categoryName: "Honor Kontributor / Redaksi Media",
        amount: totals.contributorFee,
        description: `Honor produksi/liputan ${order.orderCode} (${order.campaignTitle})`,
      });
    }
    commitState((prev) => ({
      ...prev,
      mediaOrders: prev.mediaOrders.map((o) =>
        o.id === order.id ? { ...o, status: "paid", journalPosted: true } : o,
      ),
    }));
    showToast(`Order ${order.orderCode} ditandai Lunas & diposting ke Akuntansi PSAK.`);
  };

  // ---- HANDLERS: PROJECT / PRODUCTION ----
  const handleAddBomRow = () => {
    if (!newBomRow.materialName.trim()) return;
    setJobBomItems((prev) => [
      ...prev,
      {
        id: `bom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        materialName: newBomRow.materialName.trim(),
        qty: Math.max(0.1, Number(newBomRow.qty) || 1),
        unit: newBomRow.unit.trim() || projUi.costItemUnitDefault || "paket",
        unitCostIdr: Math.max(0, Number(newBomRow.unitCostIdr) || 0),
      },
    ]);
    setNewBomRow({
      materialName: "",
      qty: 1,
      unit: projUi.costItemUnitDefault,
      unitCostIdr: 0,
    });
  };

  const applyBomPreset = (preset: Array<Omit<BomMaterialLine, "id">>, label: string) => {
    setJobBomItems(
      preset.map((item, idx) => ({
        ...item,
        id: `bom-preset-${Date.now()}-${idx}`,
      })),
    );
    showToast(`Template biaya "${label}" dimasukkan. Silakan sesuaikan qty/harga sesuai proyek.`);
  };

  const handleCreateCustomJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.projectName.trim() || !jobForm.clientName.trim()) return;
    const spkCode = `${projUi.codePrefix}-${new Date().toISOString().slice(2, 7).replace("-", "")}-${String(
      opsState.productionJobs.length + 1,
    ).padStart(3, "0")}`;
    const rabTotal = Math.round((Number(jobForm.volumeQty) || 0) * (Number(jobForm.unitPriceIdr) || 0));
    const job: CustomProductionJob = {
      id: `job-${Date.now()}`,
      spkCode,
      projectName: jobForm.projectName.trim(),
      clientName: jobForm.clientName.trim(),
      clientWhatsapp: jobForm.clientWhatsapp.trim(),
      siteLocation: jobForm.siteLocation.trim(),
      category: jobForm.category,
      volumeQty: Math.max(1, Number(jobForm.volumeQty) || 1),
      volumeUnit: jobForm.volumeUnit,
      unitPriceIdr: Math.max(0, Number(jobForm.unitPriceIdr) || 0),
      bomItems: jobBomItems,
      laborCostIdr: Math.max(0, Number(jobForm.laborCostIdr) || 0),
      overheadCostIdr: Math.max(0, Number(jobForm.overheadCostIdr) || 0),
      stage: "rab_quotation",
      progressPct: 15,
      targetFinishDate: jobForm.targetFinishDate,
      milestones: buildDefaultMilestones(rabTotal, todayStr, projUi.midMilestoneLabel),
      notes: jobForm.notes.trim(),
      createdAt: new Date().toISOString(),
    };
    commitState((prev) => ({ ...prev, productionJobs: [job, ...prev.productionJobs] }));
    setJobModalOpen(false);
    setJobBomItems([]);
    showToast(`${spkCode} (${formatIdr(rabTotal)}) berhasil disimpan.`);
  };

  const handlePayMilestone = async (job: CustomProductionJob, milestoneId: string) => {
    const ms = job.milestones.find((m) => m.id === milestoneId);
    if (!ms || ms.paid) return;
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "income",
      categoryName: projUi.accountingIncomeCategory,
      amount: ms.amountIdr,
      description: `${job.spkCode} · ${ms.label} — ${job.projectName} (${job.clientName})`,
    });
    commitState((prev) => ({
      ...prev,
      productionJobs: prev.productionJobs.map((j) => {
        if (j.id !== job.id) return j;
        const nextMilestones = j.milestones.map((m) =>
          m.id === milestoneId
            ? { ...m, paid: true, paidAt: todayStr, journalPosted: true }
            : m,
        );
        const allPaid = nextMilestones.every((m) => m.paid);
        return {
          ...j,
          milestones: nextMilestones,
          stage: allPaid ? "completed" : j.stage,
          progressPct: allPaid ? 100 : j.progressPct,
        };
      }),
    }));
    showToast(`${ms.label} (${formatIdr(ms.amountIdr)}) dicatat Lunas & masuk Jurnal Akuntansi!`);
  };

  const handlePostJobHppExpense = async (job: CustomProductionJob) => {
    const totals = calculateCustomJobTotals(job);
    if (totals.totalHppIdr <= 0) {
      showToast("Isi rincian komponen biaya atau biaya tim terlebih dahulu.");
      return;
    }
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "expense",
      categoryName: projUi.accountingHppCategory,
      amount: totals.totalHppIdr,
      description: `Biaya Proyek ${job.spkCode} · ${job.projectName} (Komponen ${formatIdr(
        totals.materialCostIdr,
      )} + Tim ${formatIdr(totals.laborCostIdr)} + Operasional ${formatIdr(totals.overheadCostIdr)})`,
    });
    showToast(`Beban Proyek ${job.spkCode} (${formatIdr(totals.totalHppIdr)}) diposting ke Akuntansi.`);
  };

  // ---- HANDLERS: SERVICE / RETAINER / BOOKING / RENTAL ----
  const handleCreateServiceBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcForm.customerName.trim() || !svcForm.serviceTitle.trim()) return;
    const code = `SRV-${new Date().toISOString().slice(2, 7).replace("-", "")}-${String(
      opsState.serviceBookings.length + 1,
    ).padStart(3, "0")}`;
    const booking: ServiceRetainerBooking = {
      id: `srv-${Date.now()}`,
      code,
      type: svcForm.type,
      customerName: svcForm.customerName.trim(),
      customerWhatsapp: svcForm.customerWhatsapp.trim(),
      serviceTitle: svcForm.serviceTitle.trim(),
      assetOrUnitRef: svcForm.assetOrUnitRef.trim(),
      startDate: svcForm.startDate,
      endDate: svcForm.endDate,
      feeIdr: Math.max(0, Number(svcForm.feeIdr) || 0),
      depositIdr: Math.max(0, Number(svcForm.depositIdr) || 0),
      status: "scheduled",
      notes: svcForm.notes.trim(),
      journalPosted: false,
      createdAt: new Date().toISOString(),
    };
    commitState((prev) => ({ ...prev, serviceBookings: [booking, ...prev.serviceBookings] }));
    setSvcModalOpen(false);
    setSvcForm((prev) => ({
      ...prev,
      customerName: "",
      customerWhatsapp: "",
      serviceTitle: "",
      assetOrUnitRef: "",
      depositIdr: 0,
      notes: "",
    }));
    showToast(`Order Jasa/Sewa ${code} berhasil dibuat.`);
  };

  const handlePayServiceBooking = async (b: ServiceRetainerBooking) => {
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "income",
      categoryName: `Pendapatan ${SERVICE_TYPE_LABELS[b.type]}`,
      amount: b.feeIdr,
      description: `${b.code} · ${b.customerName} — ${b.serviceTitle}${
        b.assetOrUnitRef ? ` (${b.assetOrUnitRef})` : ""
      }`,
    });
    commitState((prev) => ({
      ...prev,
      serviceBookings: prev.serviceBookings.map((x) =>
        x.id === b.id ? { ...x, status: "completed", journalPosted: true } : x,
      ),
    }));
    showToast(`${b.code} (${formatIdr(b.feeIdr)}) dicatat Lunas & masuk Jurnal Akuntansi!`);
  };

  const liveJobPreview = useMemo(() => {
    return calculateCustomJobTotals({
      volumeQty: Number(jobForm.volumeQty) || 0,
      unitPriceIdr: Number(jobForm.unitPriceIdr) || 0,
      bomItems: jobBomItems,
      laborCostIdr: Number(jobForm.laborCostIdr) || 0,
      overheadCostIdr: Number(jobForm.overheadCostIdr) || 0,
      milestones: [],
    });
  }, [jobForm, jobBomItems]);

  const liveMediaPreview = useMemo(() => calculateMediaOrderTotals(mediaForm), [mediaForm]);

  return (
    <div className="space-y-5 text-[#0F172A]">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border-2 border-[#34D399] bg-[#064E3B] px-4 py-3 text-xs font-bold text-white shadow-2xl">
          {toast}
        </div>
      )}

      {/* HEADER — 100% ADAPTIVE TO ACTIVE BUSINESS SECTOR (HIGH-CONTRAST SOLID DARK SURFACE FOR ANDROID WEBVIEW) */}
      <div
        className="rounded-2xl border-2 border-[#334155] bg-[#0F172A] p-4 text-white shadow-md sm:p-5"
        style={{
          backgroundColor: "#0F172A",
          backgroundImage: "linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #1E1B4B 100%)",
          color: "#FFFFFF",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#818CF8] bg-[#312E81] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
              <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" /> {sectorProfile.headerBadge}
            </div>
            <h2 className="mt-2.5 text-lg font-black tracking-tight text-white sm:text-xl">
              {sectorProfile.headerTitle}
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#E2E8F0]">
              {sectorProfile.headerSubtitle}
            </p>
          </div>
          <div className="rounded-xl border border-[#475569] bg-[#1E293B] px-3.5 py-2.5 text-xs shadow-sm">
            <div className="text-[10px] font-bold uppercase tracking-wide text-[#93C5FD]">
              Profil Usaha Aktif
            </div>
            <div className="mt-0.5 font-extrabold text-white">{activeBlueprint.shortLabel}</div>
            <button
              type="button"
              onClick={() => setSubTab("blueprints")}
              className="mt-1.5 text-[11px] font-extrabold text-[#FDE047] underline decoration-[#FDE047]/70 underline-offset-2 hover:text-[#FEF08A]"
            >
              Profil Sektor Usaha →
            </button>
          </div>
        </div>

        {/* TIER ENTITLEMENT & PUBLISHER HQ PROVISIONED TOOLS RIBBON */}
        <div
          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-3 text-xs ${
            editionId === "sovereign"
              ? "border-[#A78BFA] bg-[#2E1065] text-white"
              : editionId === "enterprise"
                ? "border-[#34D399] bg-[#064E3B] text-white"
                : "border-[#FBBF24] bg-[#451A03] text-[#FEF3C7]"
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-extrabold text-white">
              <span>{tierMeta.badgeLabel}</span>
              {provisionedPack && (
                <span className="rounded-full border border-white/40 bg-[#0F172A] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Template Publisher HQ: {provisionedPack.templateName} ({provisionedPack.templateCode})
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-[#F8FAFC]">{tierMeta.summary}</p>
            {provisionedPack && provisionedPack.includedTools.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5 pt-0.5">
                {provisionedPack.includedTools.slice(0, 6).map((tool) => (
                  <span
                    key={tool}
                    className="rounded-md border border-white/30 bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-white"
                  >
                    ✓ {tool}
                  </span>
                ))}
              </div>
            )}
            {resolvedContext.operations?.workflowStages?.length ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#F8FAFC]">
                <span className="font-extrabold text-white">Alur Operasi Template:</span>
                {resolvedContext.operations.workflowStages.map((stage, i) => (
                  <span key={stage} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="font-bold text-[#FDE047]">→</span>}
                    <span className="rounded-md border border-white/30 bg-[#0F172A] px-2 py-0.5 font-bold text-white">
                      {stage}
                    </span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          {editionId !== "sovereign" && onUpgradeRequest && (
            <button
              type="button"
              onClick={onUpgradeRequest}
              className="shrink-0 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-[11px] font-black text-[#0F172A] shadow-sm transition hover:bg-[#FBBF24]"
            >
              Upgrade ke Sovereign FULL
            </button>
          )}
        </div>

        {/* KPI STRIP — ONLY SHOW KPIs RELEVANT TO ACTIVE SECTOR */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sectorProfile.visibleTabs.includes("media") && (
            <div className="rounded-xl border border-[#475569] bg-[#1E293B] p-3.5 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#7DD3FC]">
                {sectorProfile.kpiLabels.mediaTitle}
              </div>
              <div className="mt-1 text-lg font-black text-white">{kpis.mediaCount} order</div>
              <div className="text-xs font-semibold text-[#E2E8F0]">
                Nilai: {formatIdr(kpis.mediaPipelineIdr)}
              </div>
            </div>
          )}
          {sectorProfile.visibleTabs.includes("production") && (
            <div className="rounded-xl border border-[#475569] bg-[#1E293B] p-3.5 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#FDE047]">
                {sectorProfile.kpiLabels.productionTitle}
              </div>
              <div className="mt-1 text-lg font-black text-white">{kpis.projectCount} proyek</div>
              <div className="text-xs font-semibold text-[#E2E8F0]">
                Nilai: {formatIdr(kpis.projectValueIdr)}
              </div>
            </div>
          )}
          {sectorProfile.visibleTabs.includes("services") && (
            <div className="rounded-xl border border-[#475569] bg-[#1E293B] p-3.5 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#C4B5FD]">
                {sectorProfile.kpiLabels.servicesTitle}
              </div>
              <div className="mt-1 text-lg font-black text-white">{kpis.serviceCount} layanan</div>
              <div className="text-xs font-semibold text-[#E2E8F0]">
                Nilai: {formatIdr(kpis.serviceValueIdr)}
              </div>
            </div>
          )}
          <div className="rounded-xl border-2 border-[#34D399] bg-[#064E3B] p-3.5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#A7F3D0]">
              {sectorProfile.kpiLabels.collectedTitle}
            </div>
            <div className="mt-1 text-lg font-black text-white">
              {formatIdr(kpis.totalCollectedIdr)}
            </div>
            <div className="text-xs font-semibold text-[#D1FAE5]">
              dari total {formatIdr(kpis.totalPipelineIdr)}
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TABS — STRICTLY FILTERED TO ACTIVE SECTOR */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#CBD5E1] bg-white p-2 shadow-sm">
        {(
          [
            {
              id: "media" as SubTab,
              label: `${mediaUi.tabLabel} (${opsState.mediaOrders.length})`,
              icon: Newspaper,
            },
            {
              id: "services" as SubTab,
              label: `${svcUi.tabLabel} (${opsState.serviceBookings.length})`,
              icon: CalendarClock,
            },
            {
              id: "production" as SubTab,
              label: `${projUi.tabLabel} (${opsState.productionJobs.length})`,
              icon: resolvedContext.modelId === "professional_services" ? Briefcase : Hammer,
            },
            {
              id: "blueprints" as SubTab,
              label: `Profil Sektor Usaha`,
              icon: Compass,
            },
          ] as const
        )
          .filter((t) => sectorProfile.visibleTabs.includes(t.id))
          .sort(
            (a, b) =>
              sectorProfile.visibleTabs.indexOf(a.id) - sectorProfile.visibleTabs.indexOf(b.id),
          )
          .map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                  active
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "border border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: MEDIA, IKLAN & MOU                                         */}
      {/* ================================================================= */}
      {subTab === "media" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Manajemen Slot Iklan, Advertorial, Liputan &amp; Kontrak MOU Instansi
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#334155]">
                Cocok untuk perusahaan media online/cybermedia, radio, agensi digital &amp; EO tanpa
                inventori barang fisik. Otomatis hitung PPN 11%, potongan PPh 23 (2%), Honor
                Kontributor, bukti tayang &amp; posting Akuntansi PSAK.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMediaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4338CA] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#3730A3]"
            >
              <Plus className="h-4 w-4" /> Buat Order Media / MOU
            </button>
          </div>

          {opsState.mediaOrders.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#94A3B8] bg-white p-8 text-center text-[#0F172A] sm:p-10">
              <Newspaper className="mx-auto h-10 w-10 text-[#4338CA]" />
              <h4 className="mt-3 text-sm font-extrabold text-[#0F172A]">
                Belum Ada Order Media / Kontrak MOU
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#334155]">
                Klik <strong className="text-[#0F172A]">+ Buat Order Media / MOU</strong> untuk mencatat advertorial, pemasangan
                banner portal berita, kerjasama publikasi Pemda/Instansi, atau retainer PR bulanan.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {opsState.mediaOrders.map((order) => {
                const t = calculateMediaOrderTotals(order);
                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-[#A5B4FC] bg-[#E0E7FF] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#1E1B4B]">
                            {order.orderCode}
                          </span>
                          <span className="rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
                            {MEDIA_PACKAGE_LABELS[order.packageType]}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                              order.status === "paid"
                                ? "border-[#6EE7B7] bg-[#D1FAE5] text-[#064E3B]"
                                : "border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]"
                            }`}
                          >
                            {MEDIA_STATUS_LABELS[order.status]}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-black text-[#0F172A]">
                          {order.campaignTitle}
                        </h4>
                        <div className="mt-0.5 text-xs text-[#334155]">
                          Klien/Instansi: <strong className="text-[#0F172A]">{order.clientName}</strong>{" "}
                          {order.clientWhatsapp ? `(${order.clientWhatsapp})` : ""} · Slot:{" "}
                          <strong className="text-[#0F172A]">{order.channelSlot}</strong> · Periode: {order.startDate} s/d{" "}
                          {order.endDate} ({order.publishCount}x tayang)
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[11px] font-bold uppercase text-[#475569]">
                          Net Tagihan (DPP{order.applyPpn11 ? "+PPN" : ""}
                          {order.applyPph23 ? "-PPh23" : ""})
                        </div>
                        <div className="text-base font-black text-[#047857]">
                          {formatIdr(t.netReceivableIdr)}
                        </div>
                        <div className="text-[11px] font-medium text-[#334155]">
                          Honor Kontributor: {formatIdr(t.contributorFee)} · Margin {t.marginPct}%
                        </div>
                      </div>
                    </div>

                    {/* Bukti Tayang & Status Controls */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={order.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as MediaOrderStatus;
                            commitState((prev) => ({
                              ...prev,
                              mediaOrders: prev.mediaOrders.map((o) =>
                                o.id === order.id ? { ...o, status: nextStatus } : o,
                              ),
                            }));
                          }}
                          className="rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A]"
                        >
                          {Object.entries(MEDIA_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                        {order.proofUrl && (
                          <a
                            href={order.proofUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#7DD3FC] bg-[#E0F2FE] px-2.5 py-1.5 font-bold text-[#0C4A6E] hover:bg-[#BAE6FD]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Buka Bukti Tayang
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPrintHtml(renderMediaInvoicePrintHtml(order, storeProfile))}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Printer className="h-3.5 w-3.5" /> Invoice Media A4
                        </button>
                        {order.clientWhatsapp && (
                          <a
                            href={toWaHref(
                              order.clientWhatsapp,
                              `Halo ${order.clientName}, berikut update order publikasi ${order.orderCode} (${order.campaignTitle}) dari ${
                                storeProfile.businessName || "kami"
                              }. Nilai tagihan bersih: ${formatIdr(t.netReceivableIdr)}.${
                                order.proofUrl ? ` Bukti tayang: ${order.proofUrl}` : ""
                              }`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#34D399] bg-[#ECFDF5] px-2.5 py-1.5 font-bold text-[#065F46] hover:bg-[#D1FAE5]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> Kirim WA
                          </a>
                        )}
                        {!order.journalPosted ? (
                          <button
                            type="button"
                            onClick={() => void handlePostMediaToAccounting(order)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 font-extrabold text-white hover:bg-[#065F46]"
                          >
                            <BookOpenCheck className="h-3.5 w-3.5" /> Lunas &amp; Post Akuntansi
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#6EE7B7] bg-[#D1FAE5] px-2.5 py-1.5 font-bold text-[#064E3B]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Tercatat di Jurnal
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            commitState((prev) => ({
                              ...prev,
                              mediaOrders: prev.mediaOrders.filter((o) => o.id !== order.id),
                            }))
                          }
                          className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                          title="Hapus order"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: PRODUKSI CUSTOM, RAB, BOM & SPK (GRC / KONSTRUKSI / LAS)   */}
      {/* ================================================================= */}
      {subTab === "production" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {projUi.sectionTitle}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#334155]">
                {projUi.sectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={openJobModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#92400E]"
            >
              <Plus className="h-4 w-4" /> {projUi.ctaButtonLabel.replace(/^\+\s*/, "")}
            </button>
          </div>

          {opsState.productionJobs.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#94A3B8] bg-white p-8 text-center text-[#0F172A] sm:p-10">
              {resolvedContext.modelId === "professional_services" ? (
                <Briefcase className="mx-auto h-10 w-10 text-[#4338CA]" />
              ) : (
                <Hammer className="mx-auto h-10 w-10 text-[#B45309]" />
              )}
              <h4 className="mt-3 text-sm font-extrabold text-[#0F172A]">
                {projUi.emptyTitle}
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#334155]">
                {projUi.emptySubtitle}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {opsState.productionJobs.map((job) => {
                const t = calculateCustomJobTotals(job);
                return (
                  <div
                    key={job.id}
                    className="space-y-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-[#FCD34D] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#78350F]">
                            {job.spkCode}
                          </span>
                          <span className="rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
                            {CUSTOM_JOB_CATEGORY_LABELS[job.category]}
                          </span>
                          <span className="rounded-full border border-[#A5B4FC] bg-[#E0E7FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1E1B4B]">
                            {job.volumeQty} {job.volumeUnit} × {formatIdr(job.unitPriceIdr)}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-black text-[#0F172A]">
                          {job.projectName}
                        </h4>
                        <div className="text-xs text-[#334155]">
                          Klien: <strong className="text-[#0F172A]">{job.clientName}</strong>{" "}
                          {job.clientWhatsapp ? `(${job.clientWhatsapp})` : ""} · {projUi.locationLabel}:{" "}
                          <strong className="text-[#0F172A]">{job.siteLocation || "-"}</strong> · Target Selesai:{" "}
                          {job.targetFinishDate}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[11px] font-bold uppercase text-[#475569]">
                          {projUi.totalRabLabel}
                        </div>
                        <div className="text-base font-black text-[#0F172A]">
                          {formatIdr(t.rabTotalIdr)}
                        </div>
                        <div className="text-[11px] font-medium text-[#334155]">
                          Biaya/HPP: {formatIdr(t.totalHppIdr)} ·{" "}
                          <strong
                            className={
                              t.estimatedProfitIdr >= 0 ? "text-[#047857]" : "text-[#B91C1C]"
                            }
                          >
                            Est. Margin {formatIdr(t.estimatedProfitIdr)} ({t.marginPct}%)
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Stage + Progress Bar */}
                    <div className="grid gap-3 rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] p-3 md:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-extrabold uppercase text-[#334155]">
                          {projUi.stageSectionLabel}
                        </label>
                        <select
                          value={job.stage}
                          onChange={(e) => {
                            const nextStage = e.target.value as CustomJobStage;
                            commitState((prev) => ({
                              ...prev,
                              productionJobs: prev.productionJobs.map((j) =>
                                j.id === job.id ? { ...j, stage: nextStage } : j,
                              ),
                            }));
                          }}
                          className="mt-1 w-full rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A]"
                        >
                          {Object.entries(projUi.stageLabels).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase text-[#334155]">
                          <span>{projUi.progressLabel}</span>
                          <span className="font-black text-[#3730A3]">{job.progressPct}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={job.progressPct}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            commitState((prev) => ({
                              ...prev,
                              productionJobs: prev.productionJobs.map((j) =>
                                j.id === job.id ? { ...j, progressPct: pct } : j,
                              ),
                            }));
                          }}
                          className="mt-2 w-full accent-[#4338CA]"
                        />
                      </div>
                    </div>

                    {/* Termin Pembayaran */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-extrabold text-[#1E293B]">
                        <span>Jadwal Termin Pembayaran (Terbayar: {formatIdr(t.paidAmountIdr)})</span>
                        <span className="text-[#92400E]">
                          Sisa Tagihan: {formatIdr(t.remainingReceivableIdr)}
                        </span>
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-3">
                        {job.milestones.map((ms) => (
                          <div
                            key={ms.id}
                            className={`rounded-xl border p-2.5 text-xs ${
                              ms.paid
                                ? "border-[#6EE7B7] bg-[#ECFDF5] text-[#064E3B]"
                                : "border-[#CBD5E1] bg-white text-[#0F172A]"
                            }`}
                          >
                            <div className="font-bold text-[#0F172A]">{ms.label}</div>
                            <div className="mt-1 text-sm font-black text-[#0F172A]">
                              {formatIdr(ms.amountIdr)}
                            </div>
                            <div className="mt-2">
                              {ms.paid ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#047857]">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Lunas ({ms.paidAt})
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handlePayMilestone(job, ms.id)}
                                  className="w-full rounded-lg bg-[#047857] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#065F46]"
                                >
                                  Tandai Lunas &amp; Jurnal
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(
                              renderCustomJobRabSpkPrintHtml(job, storeProfile, "rab", {
                                ...projUi.printLabels,
                                stageLabel: projUi.stageLabels[job.stage],
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Printer className="h-3.5 w-3.5" /> {projUi.printLabels.rabButtonLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(
                              renderCustomJobRabSpkPrintHtml(job, storeProfile, "spk", {
                                ...projUi.printLabels,
                                stageLabel: projUi.stageLabels[job.stage],
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1.5 font-bold text-[#78350F] hover:bg-[#FEF3C7]"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" /> {projUi.printLabels.spkButtonLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(
                              renderCustomJobRabSpkPrintHtml(job, storeProfile, "bast", {
                                ...projUi.printLabels,
                                stageLabel: projUi.stageLabels[job.stage],
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#818CF8] bg-[#EEF2FF] px-2.5 py-1.5 font-bold text-[#1E1B4B] hover:bg-[#E0E7FF]"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" /> {projUi.printLabels.bastButtonLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePostJobHppExpense(job)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#94A3B8] bg-[#F1F5F9] px-2.5 py-1.5 font-bold text-[#0F172A] hover:bg-[#E2E8F0]"
                        >
                          <BookOpenCheck className="h-3.5 w-3.5" /> Catat Beban Biaya ({formatIdr(t.totalHppIdr)})
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {job.clientWhatsapp && (
                          <a
                            href={toWaHref(
                              job.clientWhatsapp,
                              `Halo ${job.clientName}, update progres proyek ${job.spkCode} (${job.projectName}): tahap ${
                                projUi.stageLabels[job.stage]
                              } (${job.progressPct}%). Total nilai: ${formatIdr(
                                t.rabTotalIdr,
                              )}, sisa tagihan: ${formatIdr(t.remainingReceivableIdr)}.`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#34D399] bg-[#ECFDF5] px-2.5 py-1.5 font-bold text-[#065F46] hover:bg-[#D1FAE5]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> Update WA
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            commitState((prev) => ({
                              ...prev,
                              productionJobs: prev.productionJobs.filter((j) => j.id !== job.id),
                            }))
                          }
                          className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                          title="Hapus proyek"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: LAYANAN / RETAINER / BOOKING / SEWA (100% SECTOR-AWARE)    */}
      {/* ================================================================= */}
      {subTab === "services" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {svcUi.sectionTitle}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#334155]">
                {svcUi.sectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={openServiceModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#115E59]"
            >
              <Plus className="h-4 w-4" /> {svcUi.ctaButtonLabel.replace(/^\+\s*/, "")}
            </button>
          </div>

          {opsState.serviceBookings.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#94A3B8] bg-white p-8 text-center text-[#0F172A] sm:p-10">
              <Briefcase className="mx-auto h-10 w-10 text-[#0F766E]" />
              <h4 className="mt-3 text-sm font-extrabold text-[#0F172A]">
                {svcUi.emptyTitle}
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#334155]">
                {svcUi.emptySubtitle}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {opsState.serviceBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#0F172A] shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-[#5EEAD4] bg-[#CCFBF1] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#134E4A]">
                        {b.code}
                      </span>
                      <select
                        value={b.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as ServiceBookingStatus;
                          commitState((prev) => ({
                            ...prev,
                            serviceBookings: prev.serviceBookings.map((x) =>
                              x.id === b.id ? { ...x, status: nextStatus } : x,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-[#94A3B8] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A]"
                      >
                        {Object.entries(SERVICE_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mt-1.5 text-[11px] font-extrabold text-[#3730A3]">
                      {svcUi.allowedTypes.find((x) => x.value === b.type)?.label ??
                        SERVICE_TYPE_LABELS[b.type]}
                    </div>
                    <h4 className="text-sm font-black text-[#0F172A]">{b.serviceTitle}</h4>
                    <div className="mt-0.5 text-xs text-[#334155]">
                      Pelanggan: <strong className="text-[#0F172A]">{b.customerName}</strong>{" "}
                      {b.assetOrUnitRef ? `· Unit/Ref: ${b.assetOrUnitRef}` : ""}
                    </div>
                    <div className="text-[11px] font-medium text-[#475569]">
                      Jadwal: {b.startDate} s/d {b.endDate}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs">
                      <span className="font-black text-[#047857]">
                        Biaya: {formatIdr(b.feeIdr)}
                      </span>
                      {b.depositIdr > 0 && (
                        <span className="font-bold text-[#92400E]">
                          Deposit/Jaminan: {formatIdr(b.depositIdr)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                    {b.customerWhatsapp ? (
                      <a
                        href={toWaHref(
                          b.customerWhatsapp,
                          `Halo ${b.customerName}, pengingat layanan ${b.code} (${b.serviceTitle}) jadwal ${b.startDate} s/d ${b.endDate}. Total biaya: ${formatIdr(b.feeIdr)}.`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#34D399] bg-[#ECFDF5] px-2.5 py-1 font-bold text-[#065F46] hover:bg-[#D1FAE5]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Pengingat WA
                      </a>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5">
                      {!b.journalPosted ? (
                        <button
                          type="button"
                          onClick={() => void handlePayServiceBooking(b)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-2.5 py-1.5 font-extrabold text-white hover:bg-[#065F46]"
                        >
                          <BookOpenCheck className="h-3.5 w-3.5" /> Lunas &amp; Jurnal
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#6EE7B7] bg-[#D1FAE5] px-2.5 py-1 font-bold text-[#064E3B]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Tercatat
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          commitState((prev) => ({
                            ...prev,
                            serviceBookings: prev.serviceBookings.filter((x) => x.id !== b.id),
                          }))
                        }
                        className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: PANDUAN 12 SEKTOR USAHA & PROFIL MODE                      */}
      {/* ================================================================= */}
      {subTab === "blueprints" && (
        <div className="grid gap-4 md:grid-cols-2">
          {BUSINESS_VERTICAL_BLUEPRINTS.map((bp) => {
            const isSelected = resolvedContext.modelId === bp.id;
            return (
              <div
                key={bp.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border-2 p-4 text-[#0F172A] shadow-sm ${
                  isSelected
                    ? "border-[#4338CA] bg-[#EEF2FF]"
                    : "border-[#CBD5E1] bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#0F172A]">
                      <Building2 className="h-4 w-4 text-[#4338CA]" />
                      {bp.label}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                        bp.needsPhysicalInventory
                          ? "border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]"
                          : "border-[#7DD3FC] bg-[#E0F2FE] text-[#0C4A6E]"
                      }`}
                    >
                      {bp.needsPhysicalInventory ? "Dengan Bahan/Stok" : "Non-Produk / Jasa"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                    <strong className="text-[#0F172A]">Contoh:</strong> {bp.examples}
                  </p>
                  <div className="mt-2.5">
                    <div className="text-[11px] font-extrabold uppercase text-[#334155]">
                      Modul WACRM yang Dipakai:
                    </div>
                    <ul className="mt-1 space-y-1 text-xs text-[#1E293B]">
                      {bp.keyModules.map((m) => (
                        <li key={m}>• {m}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#CBD5E1] pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBusinessModel(bp.id);
                      setSubTab(getSectorOperationsUiProfile(bp.id).defaultSubTab);
                      showToast(`Profil usaha diubah ke "${bp.shortLabel}".`);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-extrabold text-white shadow-sm ${
                      isSelected
                        ? "bg-[#047857]"
                        : "bg-[#4338CA] hover:bg-[#3730A3]"
                    }`}
                  >
                    {isSelected ? "✓ Profil Usaha Aktif" : "Terapkan Profil Sektor Ini"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: BUAT ORDER MEDIA / IKLAN / MOU                           */}
      {/* ================================================================= */}
      {mediaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0F172A]/75 p-4">
          <div className="my-6 w-full max-w-2xl rounded-2xl border border-[#CBD5E1] bg-white p-5 text-[#0F172A] shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-black text-[#0F172A]">
                Buat Order Media, Iklan, Advertorial / Kontrak MOU
              </h3>
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1.5 text-[#0F172A] hover:bg-[#E2E8F0]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMediaOrder} className="mt-4 space-y-3 text-xs text-[#0F172A]">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-[#1E293B]">Klien / Pengiklan / Instansi *</label>
                  <input
                    required
                    list="vertical-contacts-list"
                    placeholder="Contoh: Diskominfo Kab. Bojonegoro / PT XYZ"
                    value={mediaForm.clientName}
                    onChange={(e) => setMediaForm({ ...mediaForm, clientName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                  <datalist id="vertical-contacts-list">
                    {contacts.map((c) => (
                      <option key={c.id} value={c.displayName} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">No. WhatsApp PIC</label>
                  <input
                    placeholder="0812xxxxxxxx"
                    value={mediaForm.clientWhatsapp}
                    onChange={(e) => setMediaForm({ ...mediaForm, clientWhatsapp: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-[#1E293B]">Judul Kampanye / Paket MOU *</label>
                  <input
                    required
                    placeholder="Contoh: Publikasi Advertorial HUT Kabupaten + Banner 30 Hari"
                    value={mediaForm.campaignTitle}
                    onChange={(e) => setMediaForm({ ...mediaForm, campaignTitle: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Jenis Layanan Media</label>
                  <select
                    value={mediaForm.packageType}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, packageType: e.target.value as MediaPackageType })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-semibold text-[#0F172A]"
                  >
                    {Object.entries(MEDIA_PACKAGE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Slot / Kanal Tayang</label>
                  <input
                    value={mediaForm.channelSlot}
                    onChange={(e) => setMediaForm({ ...mediaForm, channelSlot: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Tanggal Mulai Tayang</label>
                  <input
                    type="date"
                    value={mediaForm.startDate}
                    onChange={(e) => setMediaForm({ ...mediaForm, startDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Tanggal Selesai Tayang</label>
                  <input
                    type="date"
                    value={mediaForm.endDate}
                    onChange={(e) => setMediaForm({ ...mediaForm, endDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Nilai Kontrak DPP (Rp) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={mediaForm.contractDppIdr}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, contractDppIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-bold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Honor Wartawan/Kontributor (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={mediaForm.contributorFeeIdr}
                    onChange={(e) =>
                      setMediaForm({
                        ...mediaForm,
                        contributorFeeIdr: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] p-3">
                <label className="inline-flex items-center gap-2 font-bold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={mediaForm.applyPpn11}
                    onChange={(e) => setMediaForm({ ...mediaForm, applyPpn11: e.target.checked })}
                  />
                  Tambahkan PPN 11% (PKP)
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={mediaForm.applyPph23}
                    onChange={(e) => setMediaForm({ ...mediaForm, applyPph23: e.target.checked })}
                  />
                  Potong PPh Pasal 23 Jasa Iklan/Media (2%)
                </label>
              </div>

              <div className="rounded-xl border border-[#818CF8] bg-[#EEF2FF] p-3 text-xs text-[#1E1B4B]">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">Nilai Tagihan Bersih (Net Receivable):</span>
                  <strong className="font-black text-[#1E1B4B]">
                    {formatIdr(liveMediaPreview.netReceivableIdr)}
                  </strong>
                </div>
                <div className="mt-1 flex justify-between gap-2 text-[11px] text-[#312E81]">
                  <span>Estimasi Margin Bersih setelah Honor Kontributor:</span>
                  <strong className="font-bold">
                    {formatIdr(liveMediaPreview.grossMarginIdr)} ({liveMediaPreview.marginPct}%)
                  </strong>
                </div>
              </div>

              <input
                placeholder="URL Bukti Tayang (opsional, bisa diisi setelah berita/iklan live)"
                value={mediaForm.proofUrl}
                onChange={(e) => setMediaForm({ ...mediaForm, proofUrl: e.target.value })}
                className="w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMediaModalOpen(false)}
                  className="rounded-xl border border-[#94A3B8] bg-white px-4 py-2 font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#4338CA] px-5 py-2 font-extrabold text-white hover:bg-[#3730A3]"
                >
                  Simpan Order Media
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: BUAT PROYEK / SPK & RAB (100% SECTOR-AWARE)              */}
      {/* ================================================================= */}
      {jobModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0F172A]/75 p-4">
          <div className="my-6 w-full max-w-3xl rounded-2xl border border-[#CBD5E1] bg-white p-5 text-[#0F172A] shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-black text-[#0F172A]">
                {projUi.modalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1.5 text-[#0F172A] hover:bg-[#E2E8F0]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomJob} className="mt-4 space-y-3.5 text-xs text-[#0F172A]">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="font-bold text-[#1E293B]">{projUi.projectNameLabel}</label>
                  <input
                    required
                    placeholder={projUi.projectNamePlaceholder}
                    value={jobForm.projectName}
                    onChange={(e) => setJobForm({ ...jobForm, projectName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.clientNameLabel}</label>
                  <input
                    required
                    placeholder={projUi.clientNamePlaceholder}
                    value={jobForm.clientName}
                    onChange={(e) => setJobForm({ ...jobForm, clientName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">No. WhatsApp Klien</label>
                  <input
                    placeholder="0812xxxxxxxx"
                    value={jobForm.clientWhatsapp}
                    onChange={(e) => setJobForm({ ...jobForm, clientWhatsapp: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.categoryLabel}</label>
                  <select
                    value={jobForm.category}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, category: e.target.value as CustomJobCategory })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-semibold text-[#0F172A]"
                  >
                    {projUi.categories.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.locationLabel}</label>
                  <input
                    placeholder={projUi.locationPlaceholder}
                    value={jobForm.siteLocation}
                    onChange={(e) => setJobForm({ ...jobForm, siteLocation: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.qtyLabel} *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    step="0.5"
                    value={jobForm.volumeQty}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, volumeQty: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-bold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.unitLabel}</label>
                  <select
                    value={jobForm.volumeUnit}
                    onChange={(e) =>
                      setJobForm({
                        ...jobForm,
                        volumeUnit: e.target.value as CustomProductionJob["volumeUnit"],
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-semibold text-[#0F172A]"
                  >
                    {projUi.units.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">{projUi.unitPriceLabel} *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={jobForm.unitPriceIdr}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, unitPriceIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-bold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Target Selesai</label>
                  <input
                    type="date"
                    value={jobForm.targetFinishDate}
                    onChange={(e) => setJobForm({ ...jobForm, targetFinishDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
              </div>

              {/* KOMPONEN BIAYA / BOM — 100% SECTOR-AWARE */}
              <div className="space-y-2.5 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] p-3 text-[#0F172A]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#78350F]">
                    {projUi.costSectionTitle}
                  </span>
                  {projUi.costPresets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {projUi.costPresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyBomPreset(preset.items, preset.label)}
                          className="rounded-lg border border-[#D97706] bg-white px-2.5 py-1 text-[11px] font-bold text-[#78350F] hover:bg-[#FEF3C7]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {jobBomItems.length > 0 && (
                  <div className="max-h-36 space-y-1 overflow-y-auto">
                    {jobBomItems.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1.5"
                      >
                        <span className="font-semibold text-[#0F172A]">
                          {b.materialName} ({b.qty} {b.unit} × {formatIdr(b.unitCostIdr)})
                        </span>
                        <div className="flex items-center gap-2">
                          <strong className="text-[#0F172A]">
                            {formatIdr(Math.round(b.qty * b.unitCostIdr))}
                          </strong>
                          <button
                            type="button"
                            onClick={() =>
                              setJobBomItems((prev) => prev.filter((x) => x.id !== b.id))
                            }
                            className="text-[#B91C1C] hover:text-[#7F1D1D]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-5">
                  <input
                    placeholder={projUi.costItemNamePlaceholder}
                    value={newBomRow.materialName}
                    onChange={(e) =>
                      setNewBomRow({ ...newBomRow, materialName: e.target.value })
                    }
                    className="rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-medium text-[#0F172A] placeholder:text-[#64748B] sm:col-span-2"
                  />
                  <input
                    type="number"
                    min={0.1}
                    step="0.5"
                    placeholder="Qty"
                    value={newBomRow.qty}
                    onChange={(e) => setNewBomRow({ ...newBomRow, qty: Number(e.target.value) })}
                    className="rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Harga satuan (Rp)"
                    value={newBomRow.unitCostIdr}
                    onChange={(e) =>
                      setNewBomRow({ ...newBomRow, unitCostIdr: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                  <button
                    type="button"
                    onClick={handleAddBomRow}
                    className="rounded-lg bg-[#0F172A] px-3 py-1.5 font-bold text-white hover:bg-[#1E293B]"
                  >
                    {projUi.costItemAddButtonLabel}
                  </button>
                </div>

                <div className="grid gap-2 pt-1 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold text-[#1E293B]">
                      {projUi.laborCostLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={jobForm.laborCostIdr}
                      onChange={(e) =>
                        setJobForm({ ...jobForm, laborCostIdr: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-medium text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#1E293B]">
                      {projUi.overheadCostLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={jobForm.overheadCostIdr}
                      onChange={(e) =>
                        setJobForm({ ...jobForm, overheadCostIdr: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-lg border border-[#94A3B8] bg-white px-2.5 py-1.5 font-medium text-[#0F172A]"
                    />
                  </div>
                </div>
              </div>

              {/* LIVE RAB & MARGIN SUMMARY */}
              <div className="grid gap-2 rounded-xl border border-[#10B981] bg-[#ECFDF5] p-3 sm:grid-cols-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-[#334155]">
                    {projUi.totalRabLabel}
                  </div>
                  <div className="text-sm font-black text-[#0F172A]">
                    {formatIdr(liveJobPreview.rabTotalIdr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-[#334155]">
                    {projUi.totalHppLabel}
                  </div>
                  <div className="text-sm font-black text-[#92400E]">
                    {formatIdr(liveJobPreview.totalHppIdr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-[#334155]">
                    {projUi.estimatedProfitLabel}
                  </div>
                  <div className="text-sm font-black text-[#047857]">
                    {formatIdr(liveJobPreview.estimatedProfitIdr)} ({liveJobPreview.marginPct}%)
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setJobModalOpen(false)}
                  className="rounded-xl border border-[#94A3B8] bg-white px-4 py-2 font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#B45309] px-5 py-2 font-extrabold text-white hover:bg-[#92400E]"
                >
                  {projUi.submitButtonLabel} (Auto 3 Termin)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: TAMBAH JASA / RETAINER / BOOKING / SEWA (SECTOR-AWARE)   */}
      {/* ================================================================= */}
      {svcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0F172A]/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#CBD5E1] bg-white p-5 text-[#0F172A] shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-black text-[#0F172A]">
                {svcUi.modalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setSvcModalOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1.5 text-[#0F172A] hover:bg-[#E2E8F0]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateServiceBooking} className="mt-4 space-y-3 text-xs text-[#0F172A]">
              <select
                value={svcForm.type}
                onChange={(e) =>
                  setSvcForm({ ...svcForm, type: e.target.value as ServiceBookingType })
                }
                className="w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-bold text-[#0F172A]"
              >
                {svcUi.allowedTypes.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  required
                  placeholder={svcUi.customerPlaceholder}
                  value={svcForm.customerName}
                  onChange={(e) => setSvcForm({ ...svcForm, customerName: e.target.value })}
                  className="rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
                <input
                  placeholder="No. WhatsApp"
                  value={svcForm.customerWhatsapp}
                  onChange={(e) => setSvcForm({ ...svcForm, customerWhatsapp: e.target.value })}
                  className="rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>
              <input
                required
                placeholder={svcUi.serviceTitlePlaceholder}
                value={svcForm.serviceTitle}
                onChange={(e) => setSvcForm({ ...svcForm, serviceTitle: e.target.value })}
                className="w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
              <input
                placeholder={svcUi.assetRefPlaceholder}
                value={svcForm.assetOrUnitRef}
                onChange={(e) => setSvcForm({ ...svcForm, assetOrUnitRef: e.target.value })}
                className="w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-[#1E293B]">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={svcForm.startDate}
                    onChange={(e) => setSvcForm({ ...svcForm, startDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1E293B]">Tanggal Selesai / Jatuh Tempo</label>
                  <input
                    type="date"
                    value={svcForm.endDate}
                    onChange={(e) => setSvcForm({ ...svcForm, endDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                  />
                </div>
                <div className={svcUi.showDepositField ? "" : "sm:col-span-2"}>
                  <label className="font-bold text-[#1E293B]">{svcUi.feeLabel} *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={svcForm.feeIdr}
                    onChange={(e) =>
                      setSvcForm({ ...svcForm, feeIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-bold text-[#0F172A]"
                  />
                </div>
                {svcUi.showDepositField && (
                  <div>
                    <label className="font-bold text-[#1E293B]">{svcUi.depositLabel}</label>
                    <input
                      type="number"
                      min={0}
                      value={svcForm.depositIdr}
                      onChange={(e) =>
                        setSvcForm({ ...svcForm, depositIdr: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-xl border border-[#94A3B8] bg-white px-3 py-2 font-medium text-[#0F172A]"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSvcModalOpen(false)}
                  className="rounded-xl border border-[#94A3B8] bg-white px-4 py-2 font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F766E] px-5 py-2 font-extrabold text-white hover:bg-[#115E59]"
                >
                  Simpan Layanan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
