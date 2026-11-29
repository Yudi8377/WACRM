"use client";

import { useEffect, useMemo, useState } from "react";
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
  CUSTOM_JOB_STAGE_LABELS,
  getVerticalBlueprint,
  GRC_KERAWANGAN_BOM_PRESET,
  GRC_LISTPLANK_BOM_PRESET,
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

type SubTab = "media" | "production" | "services" | "blueprints";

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

  const [subTab, setSubTab] = useState<SubTab>(activeBlueprint.defaultSubTab);
  const [opsState, setOpsState] = useState<VerticalOperationsState>(() =>
    loadVerticalOperationsState(tenantId),
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setOpsState(loadVerticalOperationsState(tenantId));
  }, [tenantId]);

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
    contractDppIdr: 2_500_000,
    applyPpn11: false,
    applyPph23: true,
    contributorFeeIdr: 350_000,
    proofUrl: "",
    notes: "",
  });

  // ---- PRODUCTION JOB MODAL STATE ----
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobForm, setJobForm] = useState({
    projectName: "",
    clientName: "",
    clientWhatsapp: "",
    siteLocation: "",
    category: "grc_kerawangan" as CustomJobCategory,
    volumeQty: 25,
    volumeUnit: "m2" as CustomProductionJob["volumeUnit"],
    unitPriceIdr: 450_000,
    laborCostIdr: 3_200_000,
    overheadCostIdr: 750_000,
    targetFinishDate: todayStr,
    notes: "",
  });
  const [jobBomItems, setJobBomItems] = useState<BomMaterialLine[]>([]);
  const [newBomRow, setNewBomRow] = useState({
    materialName: "",
    qty: 1,
    unit: "sak",
    unitCostIdr: 68_000,
  });

  // ---- SERVICE / RETAINER / RENTAL MODAL STATE ----
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState({
    type: "retainer_bulanan" as ServiceBookingType,
    customerName: "",
    customerWhatsapp: "",
    serviceTitle: "",
    assetOrUnitRef: "",
    startDate: todayStr,
    endDate: todayStr,
    feeIdr: 1_500_000,
    depositIdr: 0,
    notes: "",
  });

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

  // ---- HANDLERS: PRODUCTION / GRC / CUSTOM ----
  const handleAddBomRow = () => {
    if (!newBomRow.materialName.trim()) return;
    setJobBomItems((prev) => [
      ...prev,
      {
        id: `bom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        materialName: newBomRow.materialName.trim(),
        qty: Math.max(0.1, Number(newBomRow.qty) || 1),
        unit: newBomRow.unit.trim() || "pcs",
        unitCostIdr: Math.max(0, Number(newBomRow.unitCostIdr) || 0),
      },
    ]);
    setNewBomRow({ materialName: "", qty: 1, unit: "sak", unitCostIdr: 50_000 });
  };

  const applyBomPreset = (preset: Array<Omit<BomMaterialLine, "id">>, label: string) => {
    setJobBomItems(
      preset.map((item, idx) => ({
        ...item,
        id: `bom-preset-${Date.now()}-${idx}`,
      })),
    );
    showToast(`Template BOM "${label}" dimasukkan. Silakan sesuaikan qty/harga sesuai proyek.`);
  };

  const handleCreateCustomJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.projectName.trim() || !jobForm.clientName.trim()) return;
    const spkCode = `SPK-${new Date().toISOString().slice(2, 7).replace("-", "")}-${String(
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
      milestones: buildDefaultMilestones(rabTotal, todayStr),
      notes: jobForm.notes.trim(),
      createdAt: new Date().toISOString(),
    };
    commitState((prev) => ({ ...prev, productionJobs: [job, ...prev.productionJobs] }));
    setJobModalOpen(false);
    setJobBomItems([]);
    setJobForm((prev) => ({
      ...prev,
      projectName: "",
      clientName: "",
      clientWhatsapp: "",
      siteLocation: "",
      notes: "",
    }));
    showToast(`SPK & RAB ${spkCode} (${formatIdr(rabTotal)}) berhasil dibuat.`);
  };

  const handlePayMilestone = async (job: CustomProductionJob, milestoneId: string) => {
    const ms = job.milestones.find((m) => m.id === milestoneId);
    if (!ms || ms.paid) return;
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "income",
      categoryName: "Pendapatan Termin Proyek / Produksi Custom",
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
      showToast("Isi BOM bahan baku / upah tukang terlebih dahulu.");
      return;
    }
    await onCreateAccountingEntry({
      entryDate: todayStr,
      kind: "expense",
      categoryName: "HPP Bahan Baku & Upah Produksi Proyek",
      amount: totals.totalHppIdr,
      description: `HPP ${job.spkCode} · ${job.projectName} (Bahan ${formatIdr(
        totals.materialCostIdr,
      )} + Upah ${formatIdr(totals.laborCostIdr)} + Overhead ${formatIdr(totals.overheadCostIdr)})`,
    });
    showToast(`HPP Proyek ${job.spkCode} (${formatIdr(totals.totalHppIdr)}) diposting ke Akuntansi.`);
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
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-500/40 bg-emerald-950 px-4 py-3 text-xs font-bold text-emerald-100 shadow-2xl">
          {toast}
        </div>
      )}

      {/* HEADER */}
      <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" /> Multi-Industry Operations OS · 12 Sektor Usaha
            </div>
            <h2 className="mt-2 text-lg font-black tracking-tight sm:text-xl">
              Proyek, Jasa, Media &amp; Produksi Custom
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-slate-300">
              Dirancang khusus untuk usaha <strong>non-retail / tanpa stok toko</strong> maupun{" "}
              <strong>produksi custom (Make-to-Order)</strong>: Perusahaan Media/Cybermedia (iklan,
              advertorial, MOU instansi &amp; PPh 23), Produksi GRC/Kerawangan/Listplank/Konstruksi
              (RAB, BOM bahan baku, SPK, termin &amp; BAST), hingga Jasa Profesional, Klinik,
              Bengkel, Rental, Pendidikan &amp; Travel.
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs">
            <div className="text-[10px] font-bold uppercase text-indigo-200">
              Profil Usaha Aktif
            </div>
            <div className="mt-0.5 font-extrabold text-white">{activeBlueprint.shortLabel}</div>
            <button
              type="button"
              onClick={() => setSubTab("blueprints")}
              className="mt-1 text-[11px] font-bold text-amber-300 underline hover:text-amber-200"
            >
              Ubah / Lihat 12 Sektor →
            </button>
          </div>
        </div>

        {/* TIER ENTITLEMENT & PUBLISHER HQ PROVISIONED TOOLS RIBBON */}
        <div
          className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            editionId === "sovereign"
              ? "border-violet-400/50 bg-violet-500/20 text-violet-100"
              : editionId === "enterprise"
                ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                : "border-amber-400/40 bg-amber-500/15 text-amber-100"
          }`}
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 font-extrabold">
              <span>{tierMeta.badgeLabel}</span>
              {provisionedPack && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                  Template Publisher HQ: {provisionedPack.templateName} ({provisionedPack.templateCode})
                </span>
              )}
            </div>
            <p className="text-[11px] opacity-90">{tierMeta.summary}</p>
            {provisionedPack && provisionedPack.includedTools.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1 pt-0.5">
                {provisionedPack.includedTools.slice(0, 6).map((tool) => (
                  <span
                    key={tool}
                    className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold"
                  >
                    ✓ {tool}
                  </span>
                ))}
              </div>
            )}
            {resolvedContext.operations?.workflowStages?.length ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] opacity-90">
                <span className="font-bold">Alur Operasi Template:</span>
                {resolvedContext.operations.workflowStages.map((stage, i) => (
                  <span key={stage} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="opacity-60">→</span>}
                    <span className="rounded bg-black/20 px-1.5 py-0.5 font-semibold">{stage}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          {editionId !== "sovereign" && onUpgradeRequest && (
            <button
              type="button"
              onClick={onUpgradeRequest}
              className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:bg-amber-200"
            >
              Upgrade ke Sovereign FULL
            </button>
          )}
        </div>

        {/* KPI STRIP */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10px] font-bold uppercase text-sky-300">Order Media &amp; MOU</div>
            <div className="mt-1 text-lg font-black">{kpis.mediaCount} order</div>
            <div className="text-[11px] text-slate-300">
              Nilai: {formatIdr(kpis.mediaPipelineIdr)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10px] font-bold uppercase text-amber-300">
              Proyek Custom &amp; SPK (GRC/Las/Konstruksi)
            </div>
            <div className="mt-1 text-lg font-black">{kpis.projectCount} proyek</div>
            <div className="text-[11px] text-slate-300">
              RAB: {formatIdr(kpis.projectValueIdr)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10px] font-bold uppercase text-indigo-300">
              Jasa, Retainer, Booking &amp; Sewa
            </div>
            <div className="mt-1 text-lg font-black">{kpis.serviceCount} layanan</div>
            <div className="text-[11px] text-slate-300">
              Nilai: {formatIdr(kpis.serviceValueIdr)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3">
            <div className="text-[10px] font-bold uppercase text-emerald-300">
              Total Sudah Tertagih / Lunas
            </div>
            <div className="mt-1 text-lg font-black text-emerald-200">
              {formatIdr(kpis.totalCollectedIdr)}
            </div>
            <div className="text-[11px] text-emerald-100/80">
              dari total {formatIdr(kpis.totalPipelineIdr)}
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TABS */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: "media" as SubTab,
            label: `Media, Iklan & MOU (${opsState.mediaOrders.length})`,
            icon: Newspaper,
          },
          {
            id: "production" as SubTab,
            label: `Produksi Custom, RAB & SPK (${opsState.productionJobs.length})`,
            icon: Hammer,
          },
          {
            id: "services" as SubTab,
            label: `Jasa, Retainer, Booking & Sewa (${opsState.serviceBookings.length})`,
            icon: CalendarClock,
          },
          {
            id: "blueprints" as SubTab,
            label: `Panduan 12 Sektor Usaha`,
            icon: Compass,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Manajemen Slot Iklan, Advertorial, Liputan &amp; Kontrak MOU Instansi
              </h3>
              <p className="text-xs text-slate-500">
                Cocok untuk perusahaan media online/cybermedia, radio, agensi digital &amp; EO tanpa
                inventori barang fisik. Otomatis hitung PPN 11%, potongan PPh 23 (2%), Honor
                Kontributor, bukti tayang &amp; posting Akuntansi PSAK.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMediaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" /> Buat Order Media / MOU
            </button>
          </div>

          {opsState.mediaOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Newspaper className="mx-auto h-10 w-10 text-indigo-400" />
              <h4 className="mt-3 text-sm font-extrabold text-slate-900">
                Belum Ada Order Media / Kontrak MOU
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Klik <strong>+ Buat Order Media / MOU</strong> untuk mencatat advertorial, pemasangan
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
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-indigo-700">
                            {order.orderCode}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                            {MEDIA_PACKAGE_LABELS[order.packageType]}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                              order.status === "paid"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {MEDIA_STATUS_LABELS[order.status]}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-black text-slate-900">
                          {order.campaignTitle}
                        </h4>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Klien/Instansi: <strong>{order.clientName}</strong>{" "}
                          {order.clientWhatsapp ? `(${order.clientWhatsapp})` : ""} · Slot:{" "}
                          <strong>{order.channelSlot}</strong> · Periode: {order.startDate} s/d{" "}
                          {order.endDate} ({order.publishCount}x tayang)
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Net Tagihan (DPP{order.applyPpn11 ? "+PPN" : ""}
                          {order.applyPph23 ? "-PPh23" : ""})
                        </div>
                        <div className="text-base font-black text-emerald-700">
                          {formatIdr(t.netReceivableIdr)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Honor Kontributor: {formatIdr(t.contributorFee)} · Margin {t.marginPct}%
                        </div>
                      </div>
                    </div>

                    {/* Bukti Tayang & Status Controls */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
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
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-bold text-sky-700 hover:bg-sky-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Buka Bukti Tayang
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPrintHtml(renderMediaInvoicePrintHtml(order, storeProfile))}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> Kirim WA
                          </a>
                        )}
                        {!order.journalPosted ? (
                          <button
                            type="button"
                            onClick={() => void handlePostMediaToAccounting(order)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-500"
                          >
                            <BookOpenCheck className="h-3.5 w-3.5" /> Lunas &amp; Post Akuntansi
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1.5 font-bold text-emerald-700">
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
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Produksi Custom, RAB m²/m¹, BOM Bahan Baku, SPK, Termin &amp; BAST
              </h3>
              <p className="text-xs text-slate-500">
                Dirancang untuk produksi GRC (Kerawangan, Listplank, Kubah, Ornamen), Kontraktor,
                Interior, Bengkel Las/Aluminium, Mebel Custom &amp; Percetakan. Hitung HPP bahan
                baku + upah tukang, pantau progres cetak/curing/pasang, dan tagih per termin DP →
                Pelunasan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setJobModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-amber-500"
            >
              <Plus className="h-4 w-4" /> Buat SPK &amp; RAB Proyek Custom
            </button>
          </div>

          {opsState.productionJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Hammer className="mx-auto h-10 w-10 text-amber-500" />
              <h4 className="mt-3 text-sm font-extrabold text-slate-900">
                Belum Ada Proyek / SPK Produksi Custom
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Klik <strong>+ Buat SPK &amp; RAB Proyek Custom</strong> untuk menghitung RAB per m²
                / m¹, menyusun BOM bahan (tersedia preset GRC Kerawangan &amp; Listplank 1-klik),
                mencetak SPK &amp; BAST, serta mengelola termin pembayaran.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {opsState.productionJobs.map((job) => {
                const t = calculateCustomJobTotals(job);
                return (
                  <div
                    key={job.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-amber-900">
                            {job.spkCode}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                            {CUSTOM_JOB_CATEGORY_LABELS[job.category]}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                            {job.volumeQty} {job.volumeUnit} × {formatIdr(job.unitPriceIdr)}
                          </span>
                        </div>
                        <h4 className="mt-1.5 text-sm font-black text-slate-900">
                          {job.projectName}
                        </h4>
                        <div className="text-xs text-slate-600">
                          Klien: <strong>{job.clientName}</strong>{" "}
                          {job.clientWhatsapp ? `(${job.clientWhatsapp})` : ""} · Lokasi:{" "}
                          <strong>{job.siteLocation || "-"}</strong> · Target Selesai:{" "}
                          {job.targetFinishDate}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Nilai Kontrak RAB
                        </div>
                        <div className="text-base font-black text-slate-900">
                          {formatIdr(t.rabTotalIdr)}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          HPP: {formatIdr(t.totalHppIdr)} ·{" "}
                          <strong
                            className={
                              t.estimatedProfitIdr >= 0 ? "text-emerald-700" : "text-rose-600"
                            }
                          >
                            Est. Laba {formatIdr(t.estimatedProfitIdr)} ({t.marginPct}%)
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Stage + Progress Bar */}
                    <div className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 md:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-500">
                          Tahap Produksi &amp; Pemasangan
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
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                        >
                          {Object.entries(CUSTOM_JOB_STAGE_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500">
                          <span>Progres Fisik Lapangan</span>
                          <span className="text-indigo-700">{job.progressPct}%</span>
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
                          className="mt-2 w-full accent-indigo-600"
                        />
                      </div>
                    </div>

                    {/* Termin Pembayaran */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
                        <span>Jadwal Termin Pembayaran (Terbayar: {formatIdr(t.paidAmountIdr)})</span>
                        <span className="text-amber-700">
                          Sisa Tagihan: {formatIdr(t.remainingReceivableIdr)}
                        </span>
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-3">
                        {job.milestones.map((ms) => (
                          <div
                            key={ms.id}
                            className={`rounded-xl border p-2.5 text-xs ${
                              ms.paid
                                ? "border-emerald-200 bg-emerald-50/70"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="font-bold text-slate-800">{ms.label}</div>
                            <div className="mt-1 text-sm font-black text-slate-900">
                              {formatIdr(ms.amountIdr)}
                            </div>
                            <div className="mt-2">
                              {ms.paid ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Lunas ({ms.paidAt})
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handlePayMilestone(job, ms.id)}
                                  className="w-full rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-500"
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
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(renderCustomJobRabSpkPrintHtml(job, storeProfile, "rab"))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5" /> Cetak RAB
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(renderCustomJobRabSpkPrintHtml(job, storeProfile, "spk"))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-bold text-amber-800 hover:bg-amber-100"
                        >
                          <Hammer className="h-3.5 w-3.5" /> Cetak SPK + BOM
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openPrintHtml(renderCustomJobRabSpkPrintHtml(job, storeProfile, "bast"))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100"
                        >
                          <FileCheck2 className="h-3.5 w-3.5" /> Cetak BAST
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePostJobHppExpense(job)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <BookOpenCheck className="h-3.5 w-3.5" /> Catat Beban HPP ({formatIdr(t.totalHppIdr)})
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {job.clientWhatsapp && (
                          <a
                            href={toWaHref(
                              job.clientWhatsapp,
                              `Halo ${job.clientName}, update progres proyek ${job.spkCode} (${job.projectName}): tahap ${
                                CUSTOM_JOB_STAGE_LABELS[job.stage]
                              } (${job.progressPct}%). Total RAB: ${formatIdr(
                                t.rabTotalIdr,
                              )}, sisa tagihan: ${formatIdr(t.remainingReceivableIdr)}.`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 hover:bg-emerald-100"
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
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
      {/* TAB 3: JASA, RETAINER, BOOKING, SERVIS & SEWA                     */}
      {/* ================================================================= */}
      {subTab === "services" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Jasa Retainer, Booking Jadwal, Rental Aset &amp; Work Order Servis
              </h3>
              <p className="text-xs text-slate-500">
                Untuk Konsultan, Notaris, Hukum, IT, Klinik, Salon, Bengkel, Laundry, Rental
                Mobil/Alat Berat/Tenda/Kos, Pendidikan (SPP) &amp; Travel/Umrah.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSvcModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-teal-500"
            >
              <Plus className="h-4 w-4" /> Tambah Layanan / Booking / Sewa
            </button>
          </div>

          {opsState.serviceBookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Briefcase className="mx-auto h-10 w-10 text-teal-500" />
              <h4 className="mt-3 text-sm font-extrabold text-slate-900">
                Belum Ada Jadwal Jasa, Retainer, atau Sewa
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Klik <strong>+ Tambah Layanan / Booking / Sewa</strong> untuk mencatat kontrak
                retainer bulanan, booking jadwal pasien/klien, sewa unit &amp; deposit, SPP, atau
                work order servis.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {opsState.serviceBookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-teal-800">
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
                        className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-800"
                      >
                        {Object.entries(SERVICE_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mt-1.5 text-[11px] font-bold text-indigo-700">
                      {SERVICE_TYPE_LABELS[b.type]}
                    </div>
                    <h4 className="text-sm font-black text-slate-900">{b.serviceTitle}</h4>
                    <div className="mt-0.5 text-xs text-slate-600">
                      Pelanggan: <strong>{b.customerName}</strong>{" "}
                      {b.assetOrUnitRef ? `· Unit/Ref: ${b.assetOrUnitRef}` : ""}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Jadwal: {b.startDate} s/d {b.endDate}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs">
                      <span className="font-black text-emerald-700">
                        Biaya: {formatIdr(b.feeIdr)}
                      </span>
                      {b.depositIdr > 0 && (
                        <span className="font-bold text-amber-700">
                          Deposit/Jaminan: {formatIdr(b.depositIdr)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    {b.customerWhatsapp ? (
                      <a
                        href={toWaHref(
                          b.customerWhatsapp,
                          `Halo ${b.customerName}, pengingat layanan ${b.code} (${b.serviceTitle}) jadwal ${b.startDate} s/d ${b.endDate}. Total biaya: ${formatIdr(b.feeIdr)}.`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700"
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
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-extrabold text-white hover:bg-emerald-500"
                        >
                          <BookOpenCheck className="h-3.5 w-3.5" /> Lunas &amp; Jurnal
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 font-bold text-emerald-700">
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
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
                className={`rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "border-indigo-500 bg-indigo-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-black text-slate-900">
                      <Building2 className="h-4 w-4 text-indigo-600" />
                      {bp.label}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        bp.needsPhysicalInventory
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {bp.needsPhysicalInventory ? "Dengan Bahan/Stok" : "Non-Produk / Jasa"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    <strong>Contoh:</strong> {bp.examples}
                  </p>
                  <div className="mt-2.5">
                    <div className="text-[10px] font-extrabold uppercase text-slate-500">
                      Modul WACRM yang Dipakai:
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-700">
                      {bp.keyModules.map((m) => (
                        <li key={m}>• {m}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBusinessModel(bp.id);
                      setSubTab(bp.defaultSubTab);
                      showToast(`Profil usaha diubah ke "${bp.shortLabel}".`);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                      isSelected
                        ? "bg-emerald-600 text-white"
                        : "bg-indigo-600 text-white hover:bg-indigo-500"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Buat Order Media, Iklan, Advertorial / Kontrak MOU
              </h3>
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMediaOrder} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-slate-700">Klien / Pengiklan / Instansi *</label>
                  <input
                    required
                    list="vertical-contacts-list"
                    placeholder="Contoh: Diskominfo Kab. Bojonegoro / PT XYZ"
                    value={mediaForm.clientName}
                    onChange={(e) => setMediaForm({ ...mediaForm, clientName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                  <datalist id="vertical-contacts-list">
                    {contacts.map((c) => (
                      <option key={c.id} value={c.displayName} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-slate-700">No. WhatsApp PIC</label>
                  <input
                    placeholder="0812xxxxxxxx"
                    value={mediaForm.clientWhatsapp}
                    onChange={(e) => setMediaForm({ ...mediaForm, clientWhatsapp: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700">Judul Kampanye / Paket MOU *</label>
                  <input
                    required
                    placeholder="Contoh: Publikasi Advertorial HUT Kabupaten + Banner 30 Hari"
                    value={mediaForm.campaignTitle}
                    onChange={(e) => setMediaForm({ ...mediaForm, campaignTitle: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Jenis Layanan Media</label>
                  <select
                    value={mediaForm.packageType}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, packageType: e.target.value as MediaPackageType })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    {Object.entries(MEDIA_PACKAGE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Slot / Kanal Tayang</label>
                  <input
                    value={mediaForm.channelSlot}
                    onChange={(e) => setMediaForm({ ...mediaForm, channelSlot: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Tanggal Mulai Tayang</label>
                  <input
                    type="date"
                    value={mediaForm.startDate}
                    onChange={(e) => setMediaForm({ ...mediaForm, startDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Tanggal Selesai Tayang</label>
                  <input
                    type="date"
                    value={mediaForm.endDate}
                    onChange={(e) => setMediaForm({ ...mediaForm, endDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Nilai Kontrak DPP (Rp) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={mediaForm.contractDppIdr}
                    onChange={(e) =>
                      setMediaForm({ ...mediaForm, contractDppIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Honor Wartawan/Kontributor (Rp)</label>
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
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={mediaForm.applyPpn11}
                    onChange={(e) => setMediaForm({ ...mediaForm, applyPpn11: e.target.checked })}
                  />
                  Tambahkan PPN 11% (PKP)
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={mediaForm.applyPph23}
                    onChange={(e) => setMediaForm({ ...mediaForm, applyPph23: e.target.checked })}
                  />
                  Potong PPh Pasal 23 Jasa Iklan/Media (2%)
                </label>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
                <div className="flex justify-between">
                  <span>Nilai Tagihan Bersih (Net Receivable):</span>
                  <strong className="text-indigo-900">
                    {formatIdr(liveMediaPreview.netReceivableIdr)}
                  </strong>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600 mt-1">
                  <span>Estimasi Margin Bersih setelah Honor Kontributor:</span>
                  <strong>
                    {formatIdr(liveMediaPreview.grossMarginIdr)} ({liveMediaPreview.marginPct}%)
                  </strong>
                </div>
              </div>

              <input
                placeholder="URL Bukti Tayang (opsional, bisa diisi setelah berita/iklan live)"
                value={mediaForm.proofUrl}
                onChange={(e) => setMediaForm({ ...mediaForm, proofUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMediaModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-bold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 font-extrabold text-white hover:bg-indigo-500"
                >
                  Simpan Order Media
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: BUAT SPK & RAB PROYEK CUSTOM (GRC / KONSTRUKSI / LAS)    */}
      {/* ================================================================= */}
      {jobModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Buat SPK, RAB &amp; BOM Produksi Custom (GRC, Kerawangan, Listplank, Proyek)
              </h3>
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomJob} className="mt-4 space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700">Nama Proyek / Pekerjaan *</label>
                  <input
                    required
                    placeholder="Contoh: Pembuatan & Pasang GRC Kerawangan Masjid Al-Ikhlas 35 m²"
                    value={jobForm.projectName}
                    onChange={(e) => setJobForm({ ...jobForm, projectName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Nama Klien / Pemilik Proyek *</label>
                  <input
                    required
                    placeholder="Nama klien / kontraktor"
                    value={jobForm.clientName}
                    onChange={(e) => setJobForm({ ...jobForm, clientName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">No. WhatsApp Klien</label>
                  <input
                    placeholder="0812xxxxxxxx"
                    value={jobForm.clientWhatsapp}
                    onChange={(e) => setJobForm({ ...jobForm, clientWhatsapp: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Kategori Produksi</label>
                  <select
                    value={jobForm.category}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, category: e.target.value as CustomJobCategory })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    {Object.entries(CUSTOM_JOB_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Lokasi Pemasangan</label>
                  <input
                    placeholder="Alamat / Kota lokasi proyek"
                    value={jobForm.siteLocation}
                    onChange={(e) => setJobForm({ ...jobForm, siteLocation: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="font-bold text-slate-700">Volume / Qty *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    step="0.5"
                    value={jobForm.volumeQty}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, volumeQty: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Satuan</label>
                  <select
                    value={jobForm.volumeUnit}
                    onChange={(e) =>
                      setJobForm({
                        ...jobForm,
                        volumeUnit: e.target.value as CustomProductionJob["volumeUnit"],
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="m2">m² (Meter Persegi)</option>
                    <option value="m1">m¹ (Meter Lari)</option>
                    <option value="unit">Unit / Panel</option>
                    <option value="set">Set</option>
                    <option value="paket">Paket Borongan</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Harga Jual / Satuan (Rp) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={jobForm.unitPriceIdr}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, unitPriceIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Target Selesai</label>
                  <input
                    type="date"
                    value={jobForm.targetFinishDate}
                    onChange={(e) => setJobForm({ ...jobForm, targetFinishDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* BOM BAHAN BAKU */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-amber-900">
                    BOM Bahan Baku (Opsional — untuk Hitung HPP &amp; Margin Otomatis)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyBomPreset(GRC_KERAWANGAN_BOM_PRESET, "GRC Kerawangan")
                      }
                      className="rounded-lg border border-amber-400 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      + Preset BOM GRC Kerawangan
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBomPreset(GRC_LISTPLANK_BOM_PRESET, "GRC Listplank")}
                      className="rounded-lg border border-amber-400 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      + Preset BOM GRC Listplank
                    </button>
                  </div>
                </div>

                {jobBomItems.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {jobBomItems.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 border border-amber-100"
                      >
                        <span className="font-semibold text-slate-800">
                          {b.materialName} ({b.qty} {b.unit} × {formatIdr(b.unitCostIdr)})
                        </span>
                        <div className="flex items-center gap-2">
                          <strong className="text-slate-900">
                            {formatIdr(Math.round(b.qty * b.unitCostIdr))}
                          </strong>
                          <button
                            type="button"
                            onClick={() =>
                              setJobBomItems((prev) => prev.filter((x) => x.id !== b.id))
                            }
                            className="text-rose-500 hover:text-rose-700"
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
                    placeholder="Nama bahan (mis. Semen / Serat AR)"
                    value={newBomRow.materialName}
                    onChange={(e) =>
                      setNewBomRow({ ...newBomRow, materialName: e.target.value })
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    min={0.1}
                    step="0.5"
                    placeholder="Qty"
                    value={newBomRow.qty}
                    onChange={(e) => setNewBomRow({ ...newBomRow, qty: Number(e.target.value) })}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Harga satuan"
                    value={newBomRow.unitCostIdr}
                    onChange={(e) =>
                      setNewBomRow({ ...newBomRow, unitCostIdr: Number(e.target.value) })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={handleAddBomRow}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
                  >
                    + Bahan
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700">
                      Upah Tukang Cetak &amp; Pasang (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={jobForm.laborCostIdr}
                      onChange={(e) =>
                        setJobForm({ ...jobForm, laborCostIdr: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700">
                      Biaya Angkut / Cetakan / Overhead (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={jobForm.overheadCostIdr}
                      onChange={(e) =>
                        setJobForm({ ...jobForm, overheadCostIdr: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* LIVE RAB & MARGIN SUMMARY */}
              <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Total RAB</div>
                  <div className="text-sm font-black text-slate-900">
                    {formatIdr(liveJobPreview.rabTotalIdr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Total HPP (Bahan + Upah + Alat)
                  </div>
                  <div className="text-sm font-black text-amber-800">
                    {formatIdr(liveJobPreview.totalHppIdr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Estimasi Laba Bersih Proyek
                  </div>
                  <div className="text-sm font-black text-emerald-700">
                    {formatIdr(liveJobPreview.estimatedProfitIdr)} ({liveJobPreview.marginPct}%)
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setJobModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-bold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-5 py-2 font-extrabold text-white hover:bg-amber-500"
                >
                  Simpan SPK &amp; RAB (Auto 3 Termin)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: TAMBAH JASA, RETAINER, BOOKING, SERVIS / RENTAL          */}
      {/* ================================================================= */}
      {svcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Tambah Kontrak Jasa, Booking, Sewa / Work Order
              </h3>
              <button
                type="button"
                onClick={() => setSvcModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateServiceBooking} className="mt-4 space-y-3 text-xs">
              <select
                value={svcForm.type}
                onChange={(e) =>
                  setSvcForm({ ...svcForm, type: e.target.value as ServiceBookingType })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
              >
                {Object.entries(SERVICE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  required
                  placeholder="Nama Klien / Pasien / Penyewa *"
                  value={svcForm.customerName}
                  onChange={(e) => setSvcForm({ ...svcForm, customerName: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="No. WhatsApp"
                  value={svcForm.customerWhatsapp}
                  onChange={(e) => setSvcForm({ ...svcForm, customerWhatsapp: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <input
                required
                placeholder="Nama Layanan / Paket (mis. Retainer Pajak Bulanan / Sewa Avanza 3 Hari) *"
                value={svcForm.serviceTitle}
                onChange={(e) => setSvcForm({ ...svcForm, serviceTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                placeholder="Unit / Aset / Plat Nomor / Kelas (opsional)"
                value={svcForm.assetOrUnitRef}
                onChange={(e) => setSvcForm({ ...svcForm, assetOrUnitRef: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-slate-700">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={svcForm.startDate}
                    onChange={(e) => setSvcForm({ ...svcForm, startDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Tanggal Selesai / Jatuh Tempo</label>
                  <input
                    type="date"
                    value={svcForm.endDate}
                    onChange={(e) => setSvcForm({ ...svcForm, endDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Biaya / Tagihan (Rp) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={svcForm.feeIdr}
                    onChange={(e) =>
                      setSvcForm({ ...svcForm, feeIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Uang Jaminan / Deposit (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={svcForm.depositIdr}
                    onChange={(e) =>
                      setSvcForm({ ...svcForm, depositIdr: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSvcModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-bold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-5 py-2 font-extrabold text-white hover:bg-teal-500"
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
