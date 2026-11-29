"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Calculator,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  Landmark,
  Layers,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { PublisherCompanyProfile } from "@/lib/publisher-types";
import {
  buildDefaultBusinessCalcInput,
  buildInitialVillageEconomyState,
  calculateVillageBusinessModel,
  computeVillageAnalytics,
  DEFAULT_FORECAST_PARAMS,
  loadVillageEconomyState,
  mergeLiveVillageProfiles,
  saveVillageEconomyState,
  VILLAGE_ACTIVITY_LABELS,
  VILLAGE_PACKAGES,
  VILLAGE_SECTOR_LABELS,
  type RemoteLiveVillageProfile,
} from "@/lib/village-economy-engine";
import {
  buildContextualVillageCsv,
  buildContextualVillageExcelHtml,
  buildContextualVillageReport,
  openContextualVillagePrintWindow,
} from "@/lib/village-print-engine";
import type {
  VillageActivityStatus,
  VillageBusinessCalcInput,
  VillageCommodityRecord,
  VillageEconomyStoreState,
  VillageForecastParams,
  VillageMenuTabId,
  VillageOfficialProfile,
  VillagePackageId,
  VillagePrintReportScope,
  VillageProducerRecord,
  VillageSectorId,
} from "@/lib/village-economy-types";

interface VillageEconomyViewProps {
  profile: PublisherCompanyProfile;
  mode?: "publisher" | "village_portal";
  lockedVillageCode?: string;
  activeSub?: VillageMenuTabId;
  onSelectSub?: (sub: VillageMenuTabId) => void;
  onToast: (msg: string, tone?: "success" | "error") => void;
  onLogoutPortal?: () => void;
}

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function fmtCompactRp(n: number): string {
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(2)} M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)} Jt`;
  return fmtRp(n);
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const MENU_TABS: Array<{
  id: VillageMenuTabId;
  label: string;
  shortLabel: string;
  icon: typeof Landmark;
  reportLabel: string;
}> = [
  {
    id: "overview",
    label: "1. Ringkasan Eksekutif",
    shortLabel: "Ringkasan",
    icon: Landmark,
    reportLabel: "Laporan Eksekutif Ekonomi Desa (Kades & BPD)",
  },
  {
    id: "commodities",
    label: "2. Produk & Komoditas Terlaris",
    shortLabel: "Komoditas",
    icon: ShoppingBag,
    reportLabel: "Laporan Analisis Komoditas Unggulan Desa",
  },
  {
    id: "producers",
    label: "3. Produsen & UMKM Aktif",
    shortLabel: "Produsen",
    icon: Building2,
    reportLabel: "Buku Induk & Direktori Produsen UMKM Desa",
  },
  {
    id: "workforce",
    label: "4. Tenaga Kerja & SDM",
    shortLabel: "Tenaga Kerja",
    icon: Users,
    reportLabel: "Laporan Penyerapan Tenaga Kerja & SDM Desa",
  },
  {
    id: "prospects",
    label: "5. Prospek & Rekomendasi KUR",
    shortLabel: "Prospek",
    icon: Target,
    reportLabel: "Naskah Prospek Usaha, KUR & Intervensi Desa",
  },
  {
    id: "forecasting",
    label: "6. Forecasting 1–5 Tahun",
    shortLabel: "Forecast 5Th",
    icon: TrendingUp,
    reportLabel: "Dokumen Proyeksi Ekonomi 1–5 Thn (RPJMDes/RKPDes)",
  },
  {
    id: "census_business",
    label: "7. Sensus M11 & Skema Bisnis",
    shortLabel: "Sensus & RAB",
    icon: Calculator,
    reportLabel: "Sensus BPS/BI M11 & Proposal RAB APBDes",
  },
];

export function VillageEconomyView({
  profile,
  mode = "publisher",
  lockedVillageCode,
  activeSub,
  onSelectSub,
  onToast,
  onLogoutPortal,
}: VillageEconomyViewProps) {
  const [store, setStore] = useState<VillageEconomyStoreState>(() =>
    buildInitialVillageEconomyState(),
  );
  const [internalTab, setInternalTab] = useState<VillageMenuTabId>("overview");
  const currentTab: VillageMenuTabId = activeSub ?? internalTab;

  const [syncingLive, setSyncingLive] = useState(false);
  const [liveCount, setLiveCount] = useState(0);
  const [forecastParams, setForecastParams] = useState<VillageForecastParams>(
    DEFAULT_FORECAST_PARAMS,
  );
  const [bizInput, setBizInput] = useState<VillageBusinessCalcInput>(() =>
    buildDefaultBusinessCalcInput("desa_maju_bumdes"),
  );

  // Filters on Producers tab
  const [filterDusun, setFilterDusun] = useState("ALL");
  const [filterSector, setFilterSector] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");

  // Modals
  const [showVillageModal, setShowVillageModal] = useState(false);
  const [editingVillage, setEditingVillage] = useState<VillageOfficialProfile | null>(null);
  const [showProducerModal, setShowProducerModal] = useState(false);
  const [showCommodityModal, setShowCommodityModal] = useState(false);

  // Producer form state
  const [pBizName, setPBizName] = useState("");
  const [pOwner, setPOwner] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pDusun, setPDusun] = useState("Dusun Krajan");
  const [pSector, setPSector] = useState<VillageSectorId>("olahan_pangan");
  const [pMainProd, setPMainProd] = useState("");
  const [pStatus, setPStatus] = useState<VillageActivityStatus>("aktif_kuat");
  const [pGmv, setPGmv] = useState("18000000");
  const [pOrders, setPOrders] = useState("120");
  const [pPerm, setPPerm] = useState("3");
  const [pSeas, setPSeas] = useState("2");
  const [pFem, setPFem] = useState("3");
  const [pPayroll, setPPayroll] = useState("6500000");
  const [pHasNib, setPHasNib] = useState(true);
  const [pHasPirt, setPHasPirt] = useState(false);
  const [pHasHalal, setPHasHalal] = useState(true);
  const [pHasQris, setPHasQris] = useState(true);
  const [pNeedsKur, setPNeedsKur] = useState(false);

  // Commodity form state
  const [cName, setCName] = useState("");
  const [cSector, setCSector] = useState<VillageSectorId>("olahan_pangan");
  const [cUnit, setCUnit] = useState("Pack");
  const [cProducers, setCProducers] = useState("5");
  const [cUnitsSold, setCUnitsSold] = useState("850");
  const [cAvgPrice, setCAvgPrice] = useState("25000");
  const [cMargin, setCMargin] = useState("40");
  const [cGrowth, setCGrowth] = useState("24");
  const [cOutside, setCOutside] = useState("65");
  const [cPeak, setCPeak] = useState("Libur Lebaran & Akhir Pekan");
  const [cMomentum, setCMomentum] = useState<VillageCommodityRecord["momentum"]>("Naik Tajam");

  const updateStore = useCallback(
    (updater: (prev: VillageEconomyStoreState) => VillageEconomyStoreState) => {
      setStore((prev) => {
        const next = updater(prev);
        saveVillageEconomyState(next);
        return next;
      });
    },
    [],
  );

  // Hydrate from localStorage on client
  useEffect(() => {
    const loaded = loadVillageEconomyState();
    if (lockedVillageCode) {
      const normalized = lockedVillageCode.trim().toUpperCase();
      setStore({ ...loaded, activeVillageCode: normalized });
    } else {
      setStore(loaded);
    }
  }, [lockedVillageCode]);

  // Sync live village UMKM profiles from Neon PostgreSQL
  const syncLiveVillageData = useCallback(
    async (silent = false) => {
      setSyncingLive(true);
      try {
        const q = lockedVillageCode
          ? `?code=${encodeURIComponent(lockedVillageCode.trim().toUpperCase())}`
          : "";
        const res = await fetch(`/api/village${q}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          remoteReachable?: boolean;
          profiles?: RemoteLiveVillageProfile[];
        };
        const list = data.profiles ?? [];
        setLiveCount(list.length);
        if (list.length > 0) {
          updateStore((prev) => mergeLiveVillageProfiles(prev, list));
          if (!silent) {
            onToast(`${list.length} profil UMKM Desa live tersinkron dari Neon PostgreSQL!`);
          }
        } else if (!silent) {
          onToast(
            "Terhubung ke Neon — belum ada UMKM desa baru yang mengirim profil (menampilkan dataset binaan aktif).",
          );
        }
      } catch {
        if (!silent) {
          onToast("Sinkronisasi live sedang offline — menampilkan data binaan desa lokal.", "error");
        }
      } finally {
        setSyncingLive(false);
      }
    },
    [lockedVillageCode, onToast, updateStore],
  );

  useEffect(() => {
    void syncLiveVillageData(true);
  }, [syncLiveVillageData]);

  const activeVillageCode = lockedVillageCode
    ? lockedVillageCode.trim().toUpperCase()
    : store.activeVillageCode;

  const activeVillage = useMemo(() => {
    return (
      store.villages.find((v) => v.villageCode === activeVillageCode) ?? store.villages[0]
    );
  }, [activeVillageCode, store.villages]);

  const analytics = useMemo(
    () =>
      computeVillageAnalytics(
        activeVillage,
        store.producers,
        store.commodities,
        forecastParams,
      ),
    [activeVillage, forecastParams, store.commodities, store.producers],
  );

  const businessCalc = useMemo(
    () => calculateVillageBusinessModel(bizInput),
    [bizInput],
  );

  const filteredProducers = useMemo(() => {
    return analytics.producers.filter((p) => {
      if (filterDusun !== "ALL" && p.dusun !== filterDusun) return false;
      if (filterSector !== "ALL" && p.sector !== filterSector) return false;
      if (filterStatus !== "ALL" && p.activityStatus !== filterStatus) return false;
      return true;
    });
  }, [analytics.producers, filterDusun, filterSector, filterStatus]);

  function selectTab(next: VillageMenuTabId) {
    if (onSelectSub) onSelectSub(next);
    else setInternalTab(next);
  }

  // Contextual NON-GENERIC Print & Export handler
  function handleContextualExport(
    scope: VillagePrintReportScope,
    format: "print" | "excel" | "csv",
  ) {
    const doc = buildContextualVillageReport({
      scope,
      analytics,
      publisherProfile: profile,
      businessCalc,
    });

    if (format === "print") {
      const opened = openContextualVillagePrintWindow(doc);
      if (opened) {
        onToast(`Dokumen A4 Kontekstual "${doc.documentTitle}" siap dicetak / disimpan PDF!`);
      } else {
        onToast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak laporan A4.", "error");
      }
      return;
    }

    if (format === "excel") {
      const html = buildContextualVillageExcelHtml(doc);
      triggerDownload(
        html,
        `${doc.filenameSlug}.xls`,
        "application/vnd.ms-excel;charset=utf-8;",
      );
      onToast(`File Excel kontekstual (${doc.documentCode}) berhasil diunduh!`);
      return;
    }

    const csv = buildContextualVillageCsv(doc);
    triggerDownload(csv, `${doc.filenameSlug}.csv`, "text/csv;charset=utf-8;");
    onToast(`Dataset CSV kontekstual (${doc.documentCode}) berhasil diunduh!`);
  }

  function renderContextualPrintBar(
    scope: VillagePrintReportScope,
    title: string,
    description: string,
  ) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
            <Printer className="h-3.5 w-3.5" /> Cetak Laporan Resmi Kontekstual: {title}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-300">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleContextualExport(scope, "print")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-emerald-400"
          >
            <Printer className="h-3.5 w-3.5" /> Cetak A4 / PDF Resmi
          </button>
          <button
            type="button"
            onClick={() => handleContextualExport(scope, "excel")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-slate-900 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xls)
          </button>
          <button
            type="button"
            onClick={() => handleContextualExport(scope, "csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>
    );
  }

  function handleCopyPortalLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/desa?kode=${encodeURIComponent(activeVillage.villageCode)}`;
    void navigator.clipboard?.writeText(url);
    onToast(`Link Portal Kades disalin: ${url} (PIN Akses: ${activeVillage.accessPin})`);
  }

  function openEditVillageModal(existing?: VillageOfficialProfile) {
    if (existing) {
      setEditingVillage({ ...existing });
    } else {
      const nextNum = store.villages.length + 1;
      const spec = VILLAGE_PACKAGES.desa_rintisan;
      setEditingVillage({
        id: `vil-${Date.now().toString(36)}`,
        villageCode: `DESA-JTM-00${nextNum}`,
        accessPin: `20260${nextNum}`,
        villageName: "",
        kecamatan: "",
        kabupaten: "Kab. Kediri",
        provinsi: "Jawa Timur",
        balaiDesaAddress: "",
        phone: "",
        email: "",
        kepalaDesaName: "",
        sekdesName: "",
        bumdesName: "",
        bumdesDirectorName: "",
        suratPrefix: `410/EKON-DS0${nextNum}`,
        dusunList: ["Dusun Krajan", "Dusun Tengah", "Dusun Selatan"],
        packageId: "desa_rintisan",
        maxUmkmQuota: spec.defaultMaxUmkm,
        contractStartDate: new Date().toISOString().slice(0, 10),
        contractEndDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        setupFeeIdr: spec.defaultSetupFeeIdr,
        annualFeeIdr: spec.defaultAnnualFeeIdr,
        bumdesRevSharePct: spec.defaultBumdesRevSharePct,
        totalPopulation: 4500,
        workingAgePopulation: 2700,
      });
    }
    setShowVillageModal(true);
  }

  function handleSaveVillageProfile(e: FormEvent) {
    e.preventDefault();
    if (!editingVillage) return;
    const cleanCode = editingVillage.villageCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    if (cleanCode.length < 3 || !editingVillage.villageName.trim()) {
      onToast("Kode Desa & Nama Desa wajib diisi.", "error");
      return;
    }
    const saved: VillageOfficialProfile = {
      ...editingVillage,
      villageCode: cleanCode,
      villageName: editingVillage.villageName.trim(),
    };
    updateStore((prev) => {
      const exists = prev.villages.some((v) => v.id === saved.id);
      const nextVillages = exists
        ? prev.villages.map((v) => (v.id === saved.id ? saved : v))
        : [saved, ...prev.villages];
      return {
        ...prev,
        villages: nextVillages,
        activeVillageCode: saved.villageCode,
      };
    });
    setShowVillageModal(false);
    onToast(`Profil ${saved.villageName} (${saved.villageCode}) & Kop Surat Desa berhasil disimpan!`);
  }

  function handleAddProducer(e: FormEvent) {
    e.preventDefault();
    if (!pBizName.trim()) return;
    const perm = Math.max(0, Number.parseInt(pPerm, 10) || 0);
    const seas = Math.max(0, Number.parseInt(pSeas, 10) || 0);
    const fem = Math.min(perm + seas, Math.max(0, Number.parseInt(pFem, 10) || 0));
    const rec: VillageProducerRecord = {
      id: `prd-${Date.now().toString(36)}`,
      villageCode: activeVillage.villageCode,
      businessName: pBizName.trim(),
      ownerName: pOwner.trim() || pBizName.trim(),
      phone: pPhone.trim() || "-",
      email:
        pEmail.trim().toLowerCase() ||
        `${pBizName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16)}@desa.wacrm.id`,
      dusun: pDusun,
      sector: pSector,
      mainProduct: pMainProd.trim() || "Produk Unggulan Desa",
      activityStatus: pStatus,
      monthlyGmvIdr: Math.max(0, Number.parseInt(pGmv, 10) || 0),
      monthlyOrders: Math.max(0, Number.parseInt(pOrders, 10) || 0),
      qrisSharePct: pHasQris ? 55 : 0,
      outsideVillageSalesPct: 48,
      permanentWorkers: perm,
      seasonalWorkers: seas,
      femaleWorkers: fem,
      monthlyPayrollIdr: Math.max(0, Number.parseInt(pPayroll, 10) || 0),
      monthlyCapacityUnits: 600,
      hasNib: pHasNib,
      hasPirt: pHasPirt,
      hasHalal: pHasHalal,
      hasQris: pHasQris,
      needsKurFinancing: pNeedsKur,
      editionId: "starter",
      lastActiveAt: new Date().toISOString(),
    };

    updateStore((prev) => ({
      ...prev,
      producers: [rec, ...prev.producers],
    }));

    // Best-effort sync to Neon PostgreSQL
    void fetch("/api/village", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: rec.email,
        businessName: rec.businessName,
        ownerName: rec.ownerName,
        phone: rec.phone,
        villageCode: activeVillage.villageCode,
        villageName: activeVillage.villageName,
        dusun: rec.dusun,
        kecamatan: activeVillage.kecamatan,
        kabupaten: activeVillage.kabupaten,
        sector: rec.sector,
        mainProduct: rec.mainProduct,
        permanentWorkers: rec.permanentWorkers,
        seasonalWorkers: rec.seasonalWorkers,
        femaleWorkers: rec.femaleWorkers,
        monthlyPayrollIdr: rec.monthlyPayrollIdr,
        monthlyCapacityUnits: rec.monthlyCapacityUnits,
        hasNib: rec.hasNib,
        hasPirt: rec.hasPirt,
        hasHalal: rec.hasHalal,
        hasQris: rec.hasQris,
        needsKurFinancing: rec.needsKurFinancing,
        monthlyGmvIdr: rec.monthlyGmvIdr,
        monthlyOrders: rec.monthlyOrders,
        qrisSharePct: rec.qrisSharePct,
        editionId: rec.editionId,
      }),
    }).catch(() => undefined);

    setPBizName("");
    setPOwner("");
    setPPhone("");
    setPEmail("");
    setPMainProd("");
    setShowProducerModal(false);
    onToast(`Produsen "${rec.businessName}" berhasil ditambahkan ke ${activeVillage.villageName}!`);
  }

  function handleAddCommodity(e: FormEvent) {
    e.preventDefault();
    if (!cName.trim()) return;
    const units = Math.max(1, Number.parseInt(cUnitsSold, 10) || 1);
    const price = Math.max(1000, Number.parseInt(cAvgPrice, 10) || 10000);
    const rec: VillageCommodityRecord = {
      id: `cmd-${Date.now().toString(36)}`,
      villageCode: activeVillage.villageCode,
      commodityName: cName.trim(),
      sector: cSector,
      unitLabel: cUnit.trim() || "Unit",
      activeProducersCount: Math.max(1, Number.parseInt(cProducers, 10) || 1),
      monthlyUnitsSold: units,
      avgPriceIdr: price,
      monthlyGmvIdr: units * price,
      grossMarginPct: Math.min(85, Math.max(5, Number.parseInt(cMargin, 10) || 35)),
      qrisSharePct: 58,
      outsideVillageBuyerPct: Math.min(100, Math.max(0, Number.parseInt(cOutside, 10) || 50)),
      yoyGrowthPct: Number.parseFloat(cGrowth) || 18,
      seasonalPeak: cPeak.trim() || "Sepanjang Tahun",
      momentum: cMomentum,
    };
    updateStore((prev) => ({
      ...prev,
      commodities: [rec, ...prev.commodities],
    }));
    setCName("");
    setShowCommodityModal(false);
    onToast(`Komoditas "${rec.commodityName}" ditambahkan ke Radar Komoditas Desa!`);
  }

  const { kpis } = analytics;
  const activePkgSpec = VILLAGE_PACKAGES[activeVillage.packageId];

  // Multi-scenario SVG chart helper for Forecasting 1–5 Years
  const maxForecastGmv = Math.max(
    1,
    ...analytics.forecast5Years.map((r) => r.accelerated.annualGmvIdr),
  );

  return (
    <div className="space-y-5 p-4 md:p-6">
      {/* =====================================================================
          HEADER BANNER — VILLAGE COMMAND CENTER
      ====================================================================== */}
      <div className="rounded-3xl border border-teal-500/40 bg-gradient-to-br from-slate-900 via-teal-950/45 to-emerald-950/35 p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-teal-400/40 bg-teal-500/15 px-3 py-1 text-[11px] font-extrabold text-teal-200">
              <Landmark className="h-3.5 w-3.5" />
              {mode === "village_portal"
                ? `PORTAL COMMAND CENTER PEMERINTAH ${activeVillage.villageName.toUpperCase()}`
                : "M12 · PROGRAM EKOSISTEM EKONOMI DESA & RADAR SENSUS UMKM (SMART VILLAGE)"}
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                {activeVillage.villageCode}
              </span>
            </div>
            <h2 className="mt-2.5 text-xl font-extrabold text-white md:text-2xl">
              {activeVillage.villageName} · {activeVillage.kecamatan}, {activeVillage.kabupaten}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Kepala Desa: <strong className="text-white">{activeVillage.kepalaDesaName}</strong> ·{" "}
              {activeVillage.bumdesName} (<strong className="text-teal-200">{activeVillage.bumdesDirectorName}</strong>) ·
              Paket <strong className="text-emerald-300">{activePkgSpec.name}</strong> (Kuota {kpis.totalRegisteredUmkm}/{activeVillage.maxUmkmQuota} UMKM · Kontrak s.d. {activeVillage.contractEndDate})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "publisher" && (
              <>
                <select
                  aria-label="Pilih Desa Binaan"
                  value={activeVillage.villageCode}
                  onChange={(e) =>
                    updateStore((prev) => ({ ...prev, activeVillageCode: e.target.value }))
                  }
                  className="rounded-xl border border-teal-500/40 bg-slate-950 px-3 py-2 text-xs font-bold text-teal-100 focus:border-teal-400 focus:outline-none"
                >
                  {store.villages.map((v) => (
                    <option key={v.id} value={v.villageCode}>
                      {v.villageCode} — {v.villageName} ({v.kabupaten})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openEditVillageModal(activeVillage)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  Edit Kop &amp; Profil Desa
                </button>
                <button
                  type="button"
                  onClick={() => openEditVillageModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-teal-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Desa Binaan
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void syncLiveVillageData(false)}
              disabled={syncingLive}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? "animate-spin" : ""}`} />
              Sinkron Neon {liveCount > 0 ? `(${liveCount} Live)` : ""}
            </button>

            {mode === "publisher" && (
              <div className="flex items-center gap-1.5">
                <a
                  href={`/desa?kode=${encodeURIComponent(activeVillage.villageCode)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Portal Kades (PIN: {activeVillage.accessPin})
                </a>
                <button
                  type="button"
                  onClick={handleCopyPortalLink}
                  title="Salin link Portal Khusus Desa"
                  className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {mode === "village_portal" && onLogoutPortal && (
              <button
                type="button"
                onClick={onLogoutPortal}
                className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/50"
              >
                Keluar Portal Desa
              </button>
            )}
          </div>
        </div>

        {/* 7 Contextual Sub-Menu Navigation Pills */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-teal-500/20 pt-3.5">
          {MENU_TABS.map((m) => {
            const Icon = m.icon;
            const active = currentTab === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectTab(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                  active
                    ? "bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20"
                    : "border border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-teal-500/50 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          TAB 1: RINGKASAN EKSEKUTIF EKONOMI DESA
      ====================================================================== */}
      {currentTab === "overview" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "overview",
            "Laporan Eksekutif Kondisi Ekonomi Desa (Executive Brief Kades & BPD)",
            "Berisi kop Pemerintah Desa, indikator PDRB mikro desa, pemetaan kinerja per dusun, struktur sektor & kesimpulan rapat BPD/Kecamatan.",
          )}

          {/* 4 Main Executive KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Perputaran Omzet Desa / Bln
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {fmtCompactRp(kpis.monthlyVillageGmvIdr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Setara <strong className="text-emerald-300">{fmtCompactRp(kpis.annualizedVillageGmvIdr)}</strong> / tahun · {kpis.monthlyTotalOrders.toLocaleString("id-ID")} trx/bln
              </div>
            </div>

            <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Produsen &amp; UMKM Aktif
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {kpis.activeUmkmCount}{" "}
                <span className="text-sm font-semibold text-slate-400">/ {kpis.totalRegisteredUmkm} Terdata</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {kpis.strongActiveCount} Aktif Kuat · {kpis.needsMentoringCount + kpis.passiveCount} Perlu Binaan/Pasif
              </div>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Tenaga Kerja Warga Terserap
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {kpis.totalWorkers} <span className="text-sm font-semibold text-slate-400">Orang</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Upah: <strong className="text-amber-300">{fmtCompactRp(kpis.monthlyVillagePayrollIdr)}/bln</strong> · {kpis.femaleSharePct}% Perempuan
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                Kematangan Digital &amp; QRIS
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {kpis.digitalMaturityScore} <span className="text-sm font-semibold text-slate-400">/ 100</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                QRIS {kpis.qrisAdoptionPct}% · Pasar Luar Desa {kpis.outsideVillageSalesPct}% · NIB {kpis.nibCompliancePct}%
              </div>
            </div>
          </div>

          {/* Per-Dusun Matrix + Sector Structure */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <MapPin className="h-4 w-4 text-emerald-400" />
                  Peta Kinerja Ekonomi per Dusun — {activeVillage.villageName}
                </h3>
                <span className="text-[11px] text-slate-400">
                  {analytics.dusunBreakdown.length} Dusun Terpantau
                </span>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                      <th className="pb-2">Dusun</th>
                      <th className="pb-2 text-right">UMKM (Aktif)</th>
                      <th className="pb-2 text-right">Omzet / Bln</th>
                      <th className="pb-2 text-right">Pekerja</th>
                      <th className="pb-2 text-right">QRIS / NIB</th>
                      <th className="pb-2 pl-3">Sektor Unggulan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {analytics.dusunBreakdown.map((d) => (
                      <tr key={d.dusun} className="hover:bg-slate-800/40">
                        <td className="py-2.5 font-bold text-white">{d.dusun}</td>
                        <td className="py-2.5 text-right text-slate-200">
                          {d.totalUmkm}{" "}
                          <span className="text-emerald-400">({d.activeUmkm} aktif)</span>
                        </td>
                        <td className="py-2.5 text-right font-extrabold text-emerald-300">
                          {fmtRp(d.monthlyGmvIdr)}
                        </td>
                        <td className="py-2.5 text-right text-slate-200">{d.totalWorkers} org</td>
                        <td className="py-2.5 text-right text-slate-300">
                          {d.qrisCount} / {d.nibCount}
                        </td>
                        <td className="py-2.5 pl-3 text-[11px] text-cyan-300">
                          {VILLAGE_SECTOR_LABELS[d.topSector]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Layers className="h-4 w-4 text-cyan-400" />
                Kontribusi Sektor Ekonomi Desa
              </h3>
              <div className="mt-4 space-y-3">
                {analytics.sectorBreakdown.map((s) => (
                  <div key={s.sector}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{s.label}</span>
                      <span className="font-bold text-emerald-300">
                        {s.gmvSharePct}% ({fmtCompactRp(s.monthlyGmvIdr)})
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                        style={{ width: `${Math.max(4, s.gmvSharePct)}%` }}
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {s.umkmCount} UMKM · {s.totalWorkers} Pekerja · Upah {fmtCompactRp(s.monthlyPayrollIdr)}/bln
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: PRODUK & KOMODITAS TERLARIS DESA
      ====================================================================== */}
      {currentTab === "commodities" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "commodities",
            "Laporan Analisis Komoditas Unggulan & Volume Perdagangan Desa",
            "Mencetak ranking produk paling laku, volume terjual, harga rata-rata, margin, puncak musiman & rekomendasi agregasi BUMDes.",
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white">
                Produk &amp; Komoditas Paling Laku — {activeVillage.villageName}
              </h3>
              <p className="text-xs text-slate-400">
                Agregasi langsung dari transaksi POS &amp; Katalog WhatsApp UMKM Desa — mengidentifikasi komoditas primadona dan peluang ekspor desa.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCommodityModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
            >
              <Plus className="h-3.5 w-3.5" /> Catat Komoditas Baru
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {analytics.commodities.slice(0, 3).map((c, idx) => (
              <div
                key={c.id}
                className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 to-cyan-950/30 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                    <Flame className="h-3 w-3" /> TOP #{idx + 1} TERLARIS
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    +{c.yoyGrowthPct}% YoY
                  </span>
                </div>
                <h4 className="mt-2.5 text-sm font-extrabold text-white">{c.commodityName}</h4>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {VILLAGE_SECTOR_LABELS[c.sector]} · {c.activeProducersCount} Produsen Aktif
                </p>
                <div className="mt-3 flex items-end justify-between border-t border-slate-800 pt-2.5">
                  <div>
                    <div className="text-[10px] text-slate-400">Omzet / Bulan</div>
                    <div className="text-base font-extrabold text-emerald-300">
                      {fmtCompactRp(c.monthlyGmvIdr)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Volume / Bln</div>
                    <div className="text-xs font-bold text-white">
                      {c.monthlyUnitsSold.toLocaleString("id-ID")} {c.unitLabel}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="pb-2.5">Rank</th>
                  <th className="pb-2.5">Komoditas &amp; Puncak Musiman</th>
                  <th className="pb-2.5 text-right">Produsen</th>
                  <th className="pb-2.5 text-right">Volume / Bln</th>
                  <th className="pb-2.5 text-right">Harga Rata2</th>
                  <th className="pb-2.5 text-right">Omzet / Bln</th>
                  <th className="pb-2.5 text-right">Margin / YoY</th>
                  <th className="pb-2.5 text-right">Luar Desa</th>
                  <th className="pb-2.5 text-center">Momentum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {analytics.commodities.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-slate-800/40">
                    <td className="py-3 font-extrabold text-amber-300">#{idx + 1}</td>
                    <td className="py-3">
                      <div className="font-bold text-white">{c.commodityName}</div>
                      <div className="text-[10px] text-slate-400">
                        {VILLAGE_SECTOR_LABELS[c.sector]} · Puncak: {c.seasonalPeak}
                      </div>
                    </td>
                    <td className="py-3 text-right text-slate-200">{c.activeProducersCount}</td>
                    <td className="py-3 text-right font-semibold text-white">
                      {c.monthlyUnitsSold.toLocaleString("id-ID")} {c.unitLabel}
                    </td>
                    <td className="py-3 text-right text-slate-300">{fmtRp(c.avgPriceIdr)}</td>
                    <td className="py-3 text-right font-extrabold text-emerald-300">
                      {fmtRp(c.monthlyGmvIdr)}
                    </td>
                    <td className="py-3 text-right text-slate-200">
                      {c.grossMarginPct}% / <span className="text-emerald-400">+{c.yoyGrowthPct}%</span>
                    </td>
                    <td className="py-3 text-right font-bold text-cyan-300">
                      {c.outsideVillageBuyerPct}%
                    </td>
                    <td className="py-3 text-center">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          c.momentum === "Naik Tajam"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : c.momentum === "Peluang Ekspor Desa"
                              ? "bg-cyan-500/20 text-cyan-200"
                              : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {c.momentum}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: PRODUSEN & DIREKTORI UMKM AKTIF
      ====================================================================== */}
      {currentTab === "producers" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "producers",
            "Buku Induk & Direktori Produsen / UMKM Aktif Desa (Per Dusun & Legalitas)",
            "Mencetak daftar by-name by-dusun seluruh pelaku usaha desa, status keaktifan transaksi, kapasitas produksi & matriks NIB/PIRT/Halal/QRIS.",
          )}

          {/* Filter & Add Producer Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterDusun}
                onChange={(e) => setFilterDusun(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                <option value="ALL">Semua Dusun ({analytics.dusunBreakdown.length})</option>
                {analytics.dusunBreakdown.map((d) => (
                  <option key={d.dusun} value={d.dusun}>
                    {d.dusun} ({d.totalUmkm})
                  </option>
                ))}
              </select>
              <select
                value={filterSector}
                onChange={(e) => setFilterSector(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                <option value="ALL">Semua Sektor</option>
                {(Object.keys(VILLAGE_SECTOR_LABELS) as VillageSectorId[]).map((sec) => (
                  <option key={sec} value={sec}>
                    {VILLAGE_SECTOR_LABELS[sec]}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                <option value="ALL">Semua Status Keaktifan</option>
                <option value="aktif_kuat">Aktif Kuat ({kpis.strongActiveCount})</option>
                <option value="aktif_stabil">Aktif Stabil</option>
                <option value="perlu_pendampingan">Perlu Pendampingan ({kpis.needsMentoringCount})</option>
                <option value="pasif">Pasif / Lesu ({kpis.passiveCount})</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setPDusun(activeVillage.dusunList[0] ?? "Dusun Krajan");
                setShowProducerModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Produsen / UMKM Desa
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="pb-2.5">Nama Usaha &amp; Pemilik</th>
                  <th className="pb-2.5">Dusun &amp; Sektor</th>
                  <th className="pb-2.5">Produk Utama</th>
                  <th className="pb-2.5 text-center">Status Aktif</th>
                  <th className="pb-2.5 text-right">Omzet &amp; Trx/Bln</th>
                  <th className="pb-2.5 text-right">Pekerja</th>
                  <th className="pb-2.5">Legalitas &amp; Inklusi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredProducers.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="py-3">
                      <div className="flex items-center gap-1.5 font-bold text-white">
                        <span>{p.businessName}</span>
                        {p.syncedFromLive && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                            LIVE NEON
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.ownerName} · {p.phone} · Edisi {p.editionId.toUpperCase()}
                      </div>
                    </td>
                    <td className="py-3">
                      <div className="font-semibold text-slate-200">{p.dusun}</div>
                      <div className="text-[10px] text-slate-400">{VILLAGE_SECTOR_LABELS[p.sector]}</div>
                    </td>
                    <td className="py-3 text-slate-200">{p.mainProduct}</td>
                    <td className="py-3 text-center">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          p.activityStatus === "aktif_kuat"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : p.activityStatus === "aktif_stabil"
                              ? "bg-cyan-500/20 text-cyan-200"
                              : p.activityStatus === "perlu_pendampingan"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {VILLAGE_ACTIVITY_LABELS[p.activityStatus]}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="font-extrabold text-emerald-300">{fmtRp(p.monthlyGmvIdr)}</div>
                      <div className="text-[10px] text-slate-400">{p.monthlyOrders} trx · QRIS {p.qrisSharePct}%</div>
                    </td>
                    <td className="py-3 text-right font-bold text-white">
                      {p.permanentWorkers + p.seasonalWorkers} org
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${p.hasNib ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-500"}`}>
                          NIB
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${p.hasPirt ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-500"}`}>
                          PIRT
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${p.hasHalal ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-500"}`}>
                          Halal
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${p.hasQris ? "bg-cyan-500/20 text-cyan-200" : "bg-slate-800 text-slate-500"}`}>
                          QRIS
                        </span>
                        {p.needsKurFinancing && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                            KUR
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: TENAGA KERJA & PENYERAPAN SDM DESA
      ====================================================================== */}
      {currentTab === "workforce" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "workforce",
            "Laporan Penyerapan Tenaga Kerja & Demografi Pekerja UMKM Desa",
            "Mencetak rekapitulasi pekerja tetap vs harian/musiman, keterlibatan pekerja perempuan, distribusi SDM per dusun & total perputaran upah warga.",
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase text-emerald-300">Total Pekerja Terserap</div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">{kpis.totalWorkers} Orang</div>
              <div className="mt-1 text-[11px] text-slate-400">
                {kpis.workingAgeAbsorptionPct}% dari {activeVillage.workingAgePopulation.toLocaleString("id-ID")} warga usia kerja
              </div>
            </div>
            <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase text-cyan-300">Pekerja Tetap vs Musiman</div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {kpis.permanentWorkers}{" "}
                <span className="text-sm text-slate-400">/ {kpis.seasonalWorkers}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Tetap {kpis.totalWorkers > 0 ? Math.round((kpis.permanentWorkers / kpis.totalWorkers) * 100) : 0}% · Harian/Musiman{" "}
                {kpis.totalWorkers > 0 ? Math.round((kpis.seasonalWorkers / kpis.totalWorkers) * 100) : 0}%
              </div>
            </div>
            <div className="rounded-2xl border border-pink-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase text-pink-300">Pemberdayaan Perempuan</div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">{kpis.femaleWorkers} Orang</div>
              <div className="mt-1 text-[11px] text-slate-400">
                Pangsa tenaga kerja perempuan: <strong className="text-pink-300">{kpis.femaleSharePct}%</strong>
              </div>
            </div>
            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-4">
              <div className="text-[11px] font-bold uppercase text-amber-300">Perputaran Upah Warga</div>
              <div className="mt-1.5 text-2xl font-extrabold text-white">
                {fmtCompactRp(kpis.monthlyVillagePayrollIdr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Setara <strong className="text-amber-300">{fmtCompactRp(kpis.annualVillagePayrollIdr)}/tahun</strong> masuk rumah tangga desa
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <UserCheck className="h-4 w-4 text-emerald-400" />
                Serapan Tenaga Kerja &amp; Upah per Dusun
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                      <th className="pb-2">Dusun</th>
                      <th className="pb-2 text-right">Tetap</th>
                      <th className="pb-2 text-right">Musiman</th>
                      <th className="pb-2 text-right">Total</th>
                      <th className="pb-2 text-right">Perempuan</th>
                      <th className="pb-2 text-right">Upah / Bln</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {analytics.dusunBreakdown.map((d) => (
                      <tr key={d.dusun}>
                        <td className="py-2.5 font-bold text-white">{d.dusun}</td>
                        <td className="py-2.5 text-right text-slate-200">{d.permanentWorkers}</td>
                        <td className="py-2.5 text-right text-slate-300">{d.seasonalWorkers}</td>
                        <td className="py-2.5 text-right font-extrabold text-emerald-300">{d.totalWorkers}</td>
                        <td className="py-2.5 text-right text-pink-300">{d.femaleWorkers}</td>
                        <td className="py-2.5 text-right font-semibold text-amber-200">
                          {fmtRp(d.monthlyPayrollIdr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Briefcase className="h-4 w-4 text-cyan-400" />
                Penyerap Tenaga Kerja Terbesar di {activeVillage.villageName}
              </h3>
              <div className="mt-3 space-y-2.5">
                {[...analytics.producers]
                  .sort(
                    (a, b) =>
                      b.permanentWorkers + b.seasonalWorkers - (a.permanentWorkers + a.seasonalWorkers),
                  )
                  .slice(0, 7)
                  .map((p) => {
                    const tot = p.permanentWorkers + p.seasonalWorkers;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-bold text-white">{p.businessName}</div>
                          <div className="text-[10px] text-slate-400">
                            {p.dusun} · {p.permanentWorkers} tetap + {p.seasonalWorkers} musiman ({p.femaleWorkers} perempuan)
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-extrabold text-emerald-300">{tot} Pekerja</div>
                          <div className="text-[10px] text-amber-200">
                            {fmtCompactRp(p.monthlyPayrollIdr)}/bln
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: PROSPEK PASAR & REKOMENDASI INTERVENSI DESA
      ====================================================================== */}
      {currentTab === "prospects" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "prospects",
            "Naskah Analisis Prospek Usaha, Potensi KUR & Rekomendasi Intervensi Desa",
            "Mencetak rekomendasi kebijakan berbasis data nyata: UMKM siap naik kelas, daftar nominatif penerima KUR, agregasi BUMDes & klinik legalitas.",
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {analytics.prospects.map((pr) => (
              <div
                key={pr.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      pr.priority === "TINGGI"
                        ? "bg-rose-500/20 text-rose-300"
                        : pr.priority === "STRATEGIS"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    PRIORITAS {pr.priority} · {pr.category}
                  </span>
                  <span className="text-xs font-extrabold text-emerald-300">
                    +{fmtCompactRp(pr.estimatedAnnualImpactIdr)}/thn
                  </span>
                </div>
                <h4 className="mt-2.5 text-sm font-extrabold text-white">{pr.title}</h4>
                <p className="mt-1 text-[11px] text-cyan-300">
                  <strong>Sasaran ({pr.affectedCount} unit):</strong> {pr.targetGroup}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{pr.actionPlan}</p>
                <div className="mt-3 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  Penanggung Jawab: <strong className="text-slate-200">{pr.picInstitusi}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-5">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-amber-200">
              <Award className="h-4 w-4" />
              Daftar Nominatif Kandidat Prioritas KUR &amp; Bantuan Alat Produksi ({kpis.kurCandidateCount} UMKM)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Setiap kandidat memiliki riwayat transaksi terverifikasi dari aplikasi WACRM untuk memperkuat rekomendasi Surat Keterangan Usaha (SKU) ke Perbankan.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                    <th className="pb-2">Nama UMKM</th>
                    <th className="pb-2">Dusun</th>
                    <th className="pb-2">Produk</th>
                    <th className="pb-2 text-right">Omzet Terverifikasi</th>
                    <th className="pb-2 text-right">Pekerja</th>
                    <th className="pb-2 text-center">Kesiapan Bank (NIB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {analytics.producers
                    .filter((p) => p.needsKurFinancing)
                    .map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 font-bold text-white">
                          {p.businessName}{" "}
                          <span className="text-[10px] font-normal text-slate-400">({p.ownerName})</span>
                        </td>
                        <td className="py-2.5 text-slate-300">{p.dusun}</td>
                        <td className="py-2.5 text-slate-300">{p.mainProduct}</td>
                        <td className="py-2.5 text-right font-bold text-emerald-300">
                          {fmtRp(p.monthlyGmvIdr)}/bln
                        </td>
                        <td className="py-2.5 text-right text-slate-200">
                          {p.permanentWorkers + p.seasonalWorkers} org
                        </td>
                        <td className="py-2.5 text-center">
                          {p.hasNib ? (
                            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              Siap Bank (NIB ✓)
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                              Terbitkan NIB Dahulu
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: FORECASTING EKONOMI DESA 1–5 TAHUN (RPJMDES / RKPDES)
      ====================================================================== */}
      {currentTab === "forecasting" && (
        <div className="space-y-5">
          {renderContextualPrintBar(
            "forecasting",
            "Dokumen Proyeksi & Forecasting Ekonomi Desa 1–5 Tahun (Lampiran RPJMDes / RKPDes)",
            "Mencetak proyeksi kuantitatif 3-skenario Tahun 1–5 (PDRB mikro desa, lapangan kerja baru, omzet BUMDes & PADes) siap Musrenbangdes.",
          )}

          {/* Interactive Scenario Controls */}
          <div className="grid gap-4 rounded-2xl border border-indigo-500/35 bg-slate-900/90 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block text-xs">
              <span className="font-bold text-slate-300">
                Tumbuh Permintaan: <strong className="text-emerald-300">{forecastParams.annualDemandGrowthPct}%/thn</strong>
              </span>
              <input
                type="range"
                min={6}
                max={35}
                value={forecastParams.annualDemandGrowthPct}
                onChange={(e) =>
                  setForecastParams((p) => ({
                    ...p,
                    annualDemandGrowthPct: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-emerald-400"
              />
            </label>
            <label className="block text-xs">
              <span className="font-bold text-slate-300">
                Onboarding UMKM: <strong className="text-cyan-300">+{forecastParams.umkmOnboardingGrowthPct}%/thn</strong>
              </span>
              <input
                type="range"
                min={8}
                max={45}
                value={forecastParams.umkmOnboardingGrowthPct}
                onChange={(e) =>
                  setForecastParams((p) => ({
                    ...p,
                    umkmOnboardingGrowthPct: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-cyan-400"
              />
            </label>
            <label className="block text-xs">
              <span className="font-bold text-slate-300">
                Lift Agregasi BUMDes: <strong className="text-amber-300">+{forecastParams.bumdesAggregationLiftPct}%</strong>
              </span>
              <input
                type="range"
                min={5}
                max={30}
                value={forecastParams.bumdesAggregationLiftPct}
                onChange={(e) =>
                  setForecastParams((p) => ({
                    ...p,
                    bumdesAggregationLiftPct: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-amber-400"
              />
            </label>
            <label className="block text-xs">
              <span className="font-bold text-slate-300">
                Target QRIS Th-5: <strong className="text-indigo-300">{forecastParams.qrisTargetYear5Pct}%</strong>
              </span>
              <input
                type="range"
                min={50}
                max={96}
                value={forecastParams.qrisTargetYear5Pct}
                onChange={(e) =>
                  setForecastParams((p) => ({
                    ...p,
                    qrisTargetYear5Pct: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-indigo-400"
              />
            </label>
            <label className="block text-xs">
              <span className="font-bold text-slate-300">
                Porsi PADes BUMDes: <strong className="text-teal-300">{forecastParams.padesShareOfBumdesPct}%</strong>
              </span>
              <input
                type="range"
                min={15}
                max={40}
                value={forecastParams.padesShareOfBumdesPct}
                onChange={(e) =>
                  setForecastParams((p) => ({
                    ...p,
                    padesShareOfBumdesPct: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-teal-400"
              />
            </label>
          </div>

          {/* 3-Scenario Visual Bar Trajectory (Years 1–5) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <BarChart3 className="h-4 w-4 text-emerald-400" />
                Grafik Proyeksi Omzet / PDRB Mikro Desa Tahun 1–5 (3 Skenario)
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" /> Konservatif
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Moderat (Pendampingan Desa)
                </span>
                <span className="inline-flex items-center gap-1.5 text-cyan-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" /> Akselerasi (BUMDes + Digital)
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-5 gap-3">
              {analytics.forecast5Years.map((r) => {
                const cPct = Math.max(12, Math.round((r.conservative.annualGmvIdr / maxForecastGmv) * 100));
                const mPct = Math.max(18, Math.round((r.moderate.annualGmvIdr / maxForecastGmv) * 100));
                const aPct = Math.max(24, Math.round((r.accelerated.annualGmvIdr / maxForecastGmv) * 100));
                return (
                  <div key={r.yearIndex} className="flex flex-col items-center">
                    <div className="flex h-44 w-full items-end justify-center gap-1.5 rounded-xl bg-slate-950/70 px-2 pb-2 pt-4">
                      <div
                        title={`Konservatif: ${fmtRp(r.conservative.annualGmvIdr)}`}
                        className="w-1/3 rounded-t-md bg-slate-500/80 transition-all"
                        style={{ height: `${cPct}%` }}
                      />
                      <div
                        title={`Moderat: ${fmtRp(r.moderate.annualGmvIdr)}`}
                        className="w-1/3 rounded-t-md bg-emerald-400 transition-all"
                        style={{ height: `${mPct}%` }}
                      />
                      <div
                        title={`Akselerasi: ${fmtRp(r.accelerated.annualGmvIdr)}`}
                        className="w-1/3 rounded-t-md bg-cyan-400 transition-all"
                        style={{ height: `${aPct}%` }}
                      />
                    </div>
                    <div className="mt-2 text-center">
                      <div className="text-xs font-extrabold text-white">
                        Th-{r.yearIndex} ({r.calendarYear})
                      </div>
                      <div className="text-[10px] font-bold text-emerald-300">
                        {fmtCompactRp(r.moderate.annualGmvIdr)}
                      </div>
                      <div className="text-[10px] text-cyan-300">
                        +{r.moderate.cumulativeNewJobs} SDM baru
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detailed 5-Year Quantitative Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="pb-2.5">Tahun</th>
                  <th className="pb-2.5 text-right">Konservatif (Omzet/Thn)</th>
                  <th className="pb-2.5 text-right">Moderat (Omzet/Thn)</th>
                  <th className="pb-2.5 text-right">Akselerasi (Omzet/Thn)</th>
                  <th className="pb-2.5 text-right">UMKM Aktif (Mod)</th>
                  <th className="pb-2.5 text-right">Total Pekerja (Baru)</th>
                  <th className="pb-2.5 text-right">Omzet BUMDes</th>
                  <th className="pb-2.5 text-right">Est. PADes / Thn</th>
                  <th className="pb-2.5 text-center">QRIS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {analytics.forecast5Years.map((r) => (
                  <tr key={r.yearIndex} className="hover:bg-slate-800/40">
                    <td className="py-3 font-extrabold text-white">
                      Tahun {r.yearIndex} ({r.calendarYear})
                    </td>
                    <td className="py-3 text-right text-slate-300">
                      {fmtCompactRp(r.conservative.annualGmvIdr)}
                    </td>
                    <td className="py-3 text-right font-extrabold text-emerald-300">
                      {fmtCompactRp(r.moderate.annualGmvIdr)}
                    </td>
                    <td className="py-3 text-right font-extrabold text-cyan-300">
                      {fmtCompactRp(r.accelerated.annualGmvIdr)}
                    </td>
                    <td className="py-3 text-right text-slate-200">{r.moderate.activeUmkm} UMKM</td>
                    <td className="py-3 text-right text-white">
                      {r.moderate.totalWorkers}{" "}
                      <span className="text-emerald-400">(+{r.moderate.cumulativeNewJobs})</span>
                    </td>
                    <td className="py-3 text-right text-amber-200">
                      {fmtCompactRp(r.moderate.bumdesAnnualTurnoverIdr)}
                    </td>
                    <td className="py-3 text-right font-extrabold text-teal-300">
                      {fmtRp(r.moderate.padesContributionIdr)}
                    </td>
                    <td className="py-3 text-center font-bold text-indigo-300">
                      {r.moderate.qrisAdoptionPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 7: SENSUS RESMI M11 (BPS/BI) & KALKULATOR BISNIS / RAB APBDES
      ====================================================================== */}
      {currentTab === "census_business" && (
        <div className="space-y-6">
          {/* Block A: Official M11 Village Census (BPS / Dinas PMD / BI) */}
          <div className="space-y-4 rounded-3xl border border-emerald-500/35 bg-slate-900/95 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Integrasi M11 · Standar BPS · Dinas PMD · Dinas Koperasi · Bank Indonesia
                </div>
                <h3 className="mt-2 text-lg font-extrabold text-white">
                  Rekapitulasi Sensus Ekonomi UMKM Desa ({activeVillage.villageName})
                </h3>
                <p className="text-xs text-slate-400">
                  Format data resmi yang siap diserahkan oleh Pemerintah Desa ke Kecamatan, Dinas PMD, Dinas Koperasi &amp; UKM, Disperindag, maupun Bank Indonesia.
                </p>
              </div>
            </div>

            {renderContextualPrintBar(
              "census_m11",
              "Rekapitulasi Sensus Ekonomi UMKM Desa Standar BPS / BI (M11)",
              "Mencetak 10 indikator baku Sensus Ekonomi Desa (PDRB Mikro, Nilai Tambah Bruto ~36%, Serapan SDM, Inklusi QRIS BI & Formalisasi NIB).",
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Estimasi PDRB Mikro / Thn</div>
                <div className="mt-1 text-lg font-extrabold text-emerald-300">
                  {fmtCompactRp(kpis.annualizedVillageGmvIdr)}
                </div>
                <div className="text-[10px] text-slate-400">
                  NTB (36%): {fmtCompactRp(Math.round(kpis.annualizedVillageGmvIdr * 0.36))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Inklusi QRIS (Bank Indonesia)</div>
                <div className="mt-1 text-lg font-extrabold text-cyan-300">{kpis.qrisAdoptionPct}% Merchant</div>
                <div className="text-[10px] text-slate-400">{kpis.weightedQrisGmvPct}% dari total nilai transaksi</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">Formalisasi Legalitas</div>
                <div className="mt-1 text-lg font-extrabold text-amber-300">NIB {kpis.nibCompliancePct}%</div>
                <div className="text-[10px] text-slate-400">
                  Halal {kpis.halalCompliancePct}% · PIRT {kpis.pirtCompliancePct}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">SDGs Desa Tujuan 8</div>
                <div className="mt-1 text-lg font-extrabold text-white">{kpis.totalWorkers} SDM Aktif</div>
                <div className="text-[10px] text-slate-400">
                  Upah Tahunan: {fmtCompactRp(kpis.annualVillagePayrollIdr)}
                </div>
              </div>
            </div>
          </div>

          {/* Block B: B2G Village Business Model & APBDes / BUMDes / CSR Calculator */}
          <div className="space-y-4 rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/35 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1 text-[11px] font-extrabold text-cyan-200">
                  <Sparkles className="h-3.5 w-3.5" /> Perhitungan Bisnis B2G Program Desa (APBDes · BUMDes · Pemkab · CSR)
                </div>
                <h3 className="mt-2 text-lg font-extrabold text-white">
                  Kalkulator Skema Paket, Unit Economics &amp; Generator Proposal RAB Desa Digital
                </h3>
                <p className="text-xs text-slate-300">
                  Berbeda dari lisensi SaaS satuan — model kontrak tahunan per desa membuat biaya per UMKM sangat terjangkau (~Rp 10rb–25rb/UMKM/bln) dengan margin sehat dan bagi hasil PADes/BUMDes.
                </p>
              </div>
            </div>

            {renderContextualPrintBar(
              "business_proposal",
              "Proposal Penawaran & Simulasi RAB Program Desa Digital (APBDes / BUMDes / CSR)",
              "Mencetak proposal penawaran resmi lengkap dengan nomenklatur pos APBDes/RKPDes, tabel RAB Tahun 1 & Tahun 2+, bagi hasil BUMDes & tanda tangan.",
            )}

            {/* 3 Package Cards */}
            <div className="grid gap-3 md:grid-cols-3">
              {(Object.values(VILLAGE_PACKAGES) as Array<(typeof VILLAGE_PACKAGES)[VillagePackageId]>).map(
                (pkg) => {
                  const selected = bizInput.packageId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setBizInput(buildDefaultBusinessCalcInput(pkg.id))}
                      className={`rounded-2xl border p-4 text-left transition ${
                        selected
                          ? "border-cyan-400 bg-cyan-500/15 shadow-lg shadow-cyan-500/10"
                          : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white">{pkg.name}</span>
                        {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-300" />}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{pkg.targetAudience}</p>
                      <div className="mt-3 space-y-0.5 text-xs">
                        <div className="text-slate-300">
                          Setup Awal: <strong className="text-white">{fmtRp(pkg.defaultSetupFeeIdr)}</strong>
                        </div>
                        <div className="text-emerald-300">
                          Tahunan: <strong>{fmtRp(pkg.defaultAnnualFeeIdr)} / desa / thn</strong>
                        </div>
                        <div className="text-[10px] text-amber-300">
                          Bagi Hasil BUMDes: {pkg.defaultBumdesRevSharePct}% dari UMKM naik kelas
                        </div>
                      </div>
                    </button>
                  );
                },
              )}
            </div>

            {/* Interactive Pricing Sliders / Inputs */}
            <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <label className="block font-semibold text-slate-300">
                Jumlah Desa Binaan
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={bizInput.villageCount}
                  onChange={(e) =>
                    setBizInput((b) => ({ ...b, villageCount: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Kuota UMKM / Desa
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={bizInput.umkmPerVillage}
                  onChange={(e) =>
                    setBizInput((b) => ({ ...b, umkmPerVillage: Math.max(10, Number(e.target.value) || 50) }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Setup &amp; Pelatihan / Desa (Rp)
                <input
                  type="number"
                  min={0}
                  step={500000}
                  value={bizInput.setupFeePerVillageIdr}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      setupFeePerVillageIdr: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Langganan Tahunan / Desa (Rp)
                <input
                  type="number"
                  min={0}
                  step={500000}
                  value={bizInput.annualFeePerVillageIdr}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      annualFeePerVillageIdr: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Sumber Pendanaan Proposal
                <select
                  value={bizInput.fundingSource}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      fundingSource: e.target.value as VillageBusinessCalcInput["fundingSource"],
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                >
                  <option value="APBDes / Dana Desa">APBDes / Dana Desa</option>
                  <option value="BUMDes & PADes">BUMDes &amp; PADes</option>
                  <option value="APBD Kabupaten / Dinas">APBD Kabupaten / Dinas</option>
                  <option value="CSR Perbankan / BUMN">CSR Perbankan / BUMN</option>
                </select>
              </label>
              <label className="block font-semibold text-slate-300">
                Konversi UMKM Naik Kelas (%)
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={bizInput.upsellConversionPct}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      upsellConversionPct: Math.min(60, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Bagi Hasil BUMDes / PADes (%)
                <input
                  type="number"
                  min={0}
                  max={35}
                  value={bizInput.bumdesRevSharePct}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      bumdesRevSharePct: Math.min(35, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
              <label className="block font-semibold text-slate-300">
                Biaya Cloud/AI / Desa / Bln (Rp)
                <input
                  type="number"
                  min={50000}
                  step={25000}
                  value={bizInput.monthlyCloudCostPerVillageIdr}
                  onChange={(e) =>
                    setBizInput((b) => ({
                      ...b,
                      monthlyCloudCostPerVillageIdr: Math.max(50000, Number(e.target.value) || 185000),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-white"
                />
              </label>
            </div>

            {/* Live Financial Output Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/30 p-4">
                <div className="text-[10px] font-bold uppercase text-emerald-300">
                  Nilai Kontrak Tahun Ke-1
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {fmtCompactRp(businessCalc.year1TotalContractRevenueIdr)}
                </div>
                <div className="mt-1 text-[11px] text-emerald-200">
                  + Upsell Net: <strong>{fmtCompactRp(businessCalc.year1TotalRevenueWithUpsellIdr)}</strong>
                </div>
                {mode === "publisher" && (
                  <div className="mt-1 text-[10px] text-slate-300">
                    Gross Margin Th-1: <strong className="text-emerald-300">{businessCalc.year1GrossMarginPct}%</strong>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-cyan-500/35 bg-cyan-950/30 p-4">
                <div className="text-[10px] font-bold uppercase text-cyan-300">
                  Recurring Tahunan (Th-2+)
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {fmtCompactRp(businessCalc.year2AnnualRecurringIdr)}
                </div>
                <div className="mt-1 text-[11px] text-cyan-200">
                  + Upsell Net: <strong>{fmtCompactRp(businessCalc.year2TotalRevenueWithUpsellIdr)}</strong>
                </div>
                {mode === "publisher" && (
                  <div className="mt-1 text-[10px] text-slate-300">
                    Gross Margin Th-2+: <strong className="text-cyan-300">{businessCalc.year2GrossMarginPct}%</strong>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-amber-500/35 bg-amber-950/25 p-4">
                <div className="text-[10px] font-bold uppercase text-amber-300">
                  Biaya Efektif / UMKM / Bln
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {fmtRp(businessCalc.effectiveCostPerUmkmPerMonthIdr)}
                </div>
                <div className="mt-1 text-[11px] text-amber-200">
                  Cakupan: <strong>{businessCalc.totalUmkmCovered.toLocaleString("id-ID")} UMKM</strong>
                </div>
                <div className="mt-1 text-[10px] text-slate-300">
                  ROI Ekonomi Desa: <strong className="text-emerald-300">{businessCalc.villageEconomicRoiMultiple}x lipat</strong>
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-500/35 bg-indigo-950/30 p-4">
                <div className="text-[10px] font-bold uppercase text-indigo-300">
                  Bagi Hasil PADes / BUMDes
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {fmtCompactRp(businessCalc.bumdesPadesRevShareAnnualIdr)}
                </div>
                <div className="mt-1 text-[11px] text-indigo-200">
                  Per tahun dari {bizInput.bumdesRevSharePct}% upsell UMKM naik kelas
                </div>
                <div className="mt-1 text-[10px] text-slate-300">
                  Membuat BUMDes ikut aktif menggerakkan adopsi warga!
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: TAMBAH / EDIT PROFIL DESA & KOP SURAT
      ====================================================================== */}
      {showVillageModal && editingVillage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-teal-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                Konfigurasi Profil Desa, Kop Surat Resmi &amp; Kontrak Program
              </h3>
              <button
                type="button"
                onClick={() => setShowVillageModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVillageProfile} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-300">
                  Kode Desa *
                  <input
                    required
                    value={editingVillage.villageCode}
                    onChange={(e) =>
                      setEditingVillage({ ...editingVillage, villageCode: e.target.value.toUpperCase() })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono font-bold text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  PIN Portal Kades (6 Digit)
                  <input
                    required
                    value={editingVillage.accessPin}
                    onChange={(e) => setEditingVillage({ ...editingVillage, accessPin: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono font-bold text-emerald-300"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Prefix Nomor Surat Desa
                  <input
                    value={editingVillage.suratPrefix}
                    onChange={(e) => setEditingVillage({ ...editingVillage, suratPrefix: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-300">
                  Nama Desa *
                  <input
                    required
                    value={editingVillage.villageName}
                    onChange={(e) => setEditingVillage({ ...editingVillage, villageName: e.target.value })}
                    placeholder="Desa Sumberagung"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Kecamatan
                  <input
                    value={editingVillage.kecamatan}
                    onChange={(e) => setEditingVillage({ ...editingVillage, kecamatan: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Kabupaten / Kota
                  <input
                    value={editingVillage.kabupaten}
                    onChange={(e) => setEditingVillage({ ...editingVillage, kabupaten: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <label className="block font-semibold text-slate-300">
                Alamat Balai Desa (Kop Surat Resmi)
                <input
                  value={editingVillage.balaiDesaAddress}
                  onChange={(e) =>
                    setEditingVillage({ ...editingVillage, balaiDesaAddress: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-300">
                  Nama Kepala Desa (Tanda Tangan Laporan)
                  <input
                    value={editingVillage.kepalaDesaName}
                    onChange={(e) =>
                      setEditingVillage({ ...editingVillage, kepalaDesaName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Nama Sekretaris Desa
                  <input
                    value={editingVillage.sekdesName}
                    onChange={(e) => setEditingVillage({ ...editingVillage, sekdesName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Nama BUMDes / Koperasi Desa
                  <input
                    value={editingVillage.bumdesName}
                    onChange={(e) => setEditingVillage({ ...editingVillage, bumdesName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Nama Direktur BUMDes
                  <input
                    value={editingVillage.bumdesDirectorName}
                    onChange={(e) =>
                      setEditingVillage({ ...editingVillage, bumdesDirectorName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-300">
                  Paket Program Desa
                  <select
                    value={editingVillage.packageId}
                    onChange={(e) => {
                      const nextPkg = e.target.value as VillagePackageId;
                      const spec = VILLAGE_PACKAGES[nextPkg];
                      setEditingVillage({
                        ...editingVillage,
                        packageId: nextPkg,
                        maxUmkmQuota: spec.defaultMaxUmkm,
                        setupFeeIdr: spec.defaultSetupFeeIdr,
                        annualFeeIdr: spec.defaultAnnualFeeIdr,
                        bumdesRevSharePct: spec.defaultBumdesRevSharePct,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="desa_rintisan">Desa Rintisan (50 UMKM)</option>
                    <option value="desa_maju_bumdes">Desa Maju &amp; BUMDes (200 UMKM)</option>
                    <option value="kecamatan_pemkab_csr">Paket Kecamatan / Pemkab / CSR</option>
                  </select>
                </label>
                <label className="block font-semibold text-slate-300">
                  Kuota UMKM Desa
                  <input
                    type="number"
                    min={10}
                    value={editingVillage.maxUmkmQuota}
                    onChange={(e) =>
                      setEditingVillage({ ...editingVillage, maxUmkmQuota: Number(e.target.value) || 50 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Berlaku Kontrak s.d.
                  <input
                    type="date"
                    value={editingVillage.contractEndDate}
                    onChange={(e) =>
                      setEditingVillage({ ...editingVillage, contractEndDate: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowVillageModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-5 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  Simpan Profil Desa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: TAMBAH PRODUSEN / UMKM DESA
      ====================================================================== */}
      {showProducerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                Catat Produsen / UMKM Baru — {activeVillage.villageName}
              </h3>
              <button
                type="button"
                onClick={() => setShowProducerModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddProducer} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-300">
                  Nama Usaha / UMKM *
                  <input
                    required
                    value={pBizName}
                    onChange={(e) => setPBizName(e.target.value)}
                    placeholder="Contoh: Keripik Tempe Bu Sari"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Nama Pemilik
                  <input
                    value={pOwner}
                    onChange={(e) => setPOwner(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Dusun
                  <input
                    value={pDusun}
                    onChange={(e) => setPDusun(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Sektor Usaha
                  <select
                    value={pSector}
                    onChange={(e) => setPSector(e.target.value as VillageSectorId)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {(Object.keys(VILLAGE_SECTOR_LABELS) as VillageSectorId[]).map((s) => (
                      <option key={s} value={s}>
                        {VILLAGE_SECTOR_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-slate-300">
                  Produk Utama
                  <input
                    value={pMainProd}
                    onChange={(e) => setPMainProd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Status Keaktifan
                  <select
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as VillageActivityStatus)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="aktif_kuat">Aktif Kuat</option>
                    <option value="aktif_stabil">Aktif Stabil</option>
                    <option value="perlu_pendampingan">Perlu Pendampingan</option>
                    <option value="pasif">Pasif / Lesu</option>
                  </select>
                </label>
                <label className="block font-semibold text-slate-300">
                  No. WhatsApp
                  <input
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Email Akun WACRM
                  <input
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-300">
                  Omzet / Bln (Rp)
                  <input
                    type="number"
                    value={pGmv}
                    onChange={(e) => setPGmv(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Transaksi / Bln
                  <input
                    type="number"
                    value={pOrders}
                    onChange={(e) => setPOrders(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Upah Pekerja / Bln (Rp)
                  <input
                    type="number"
                    value={pPayroll}
                    onChange={(e) => setPPayroll(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Pekerja Tetap
                  <input
                    type="number"
                    value={pPerm}
                    onChange={(e) => setPPerm(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Pekerja Musiman
                  <input
                    type="number"
                    value={pSeas}
                    onChange={(e) => setPSeas(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Pekerja Perempuan
                  <input
                    type="number"
                    value={pFem}
                    onChange={(e) => setPFem(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3 text-slate-200">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={pHasNib} onChange={(e) => setPHasNib(e.target.checked)} /> NIB
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={pHasPirt} onChange={(e) => setPHasPirt(e.target.checked)} /> PIRT
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={pHasHalal} onChange={(e) => setPHasHalal(e.target.checked)} /> Halal
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={pHasQris} onChange={(e) => setPHasQris(e.target.checked)} /> QRIS
                </label>
                <label className="inline-flex items-center gap-1.5 text-amber-300">
                  <input type="checkbox" checked={pNeedsKur} onChange={(e) => setPNeedsKur(e.target.checked)} /> Kandidat KUR
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProducerModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-5 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  Simpan Produsen Desa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: CATAT KOMODITAS DESA BARU
      ====================================================================== */}
      {showCommodityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-cyan-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">Catat Komoditas Unggulan Desa</h3>
              <button
                type="button"
                onClick={() => setShowCommodityModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddCommodity} className="mt-4 space-y-3 text-xs">
              <label className="block font-semibold text-slate-300">
                Nama Komoditas / Produk *
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Contoh: Madu Hutan Lereng Kelud 500ml"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-300">
                  Sektor
                  <select
                    value={cSector}
                    onChange={(e) => setCSector(e.target.value as VillageSectorId)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {(Object.keys(VILLAGE_SECTOR_LABELS) as VillageSectorId[]).map((s) => (
                      <option key={s} value={s}>
                        {VILLAGE_SECTOR_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-slate-300">
                  Satuan (Kg / Pack / Botol)
                  <input
                    value={cUnit}
                    onChange={(e) => setCUnit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Volume Terjual / Bln
                  <input
                    type="number"
                    value={cUnitsSold}
                    onChange={(e) => setCUnitsSold(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Harga Rata-Rata (Rp)
                  <input
                    type="number"
                    value={cAvgPrice}
                    onChange={(e) => setCAvgPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Jumlah Produsen Aktif
                  <input
                    type="number"
                    value={cProducers}
                    onChange={(e) => setCProducers(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
                <label className="block font-semibold text-slate-300">
                  Momentum Pasar
                  <select
                    value={cMomentum}
                    onChange={(e) =>
                      setCMomentum(e.target.value as VillageCommodityRecord["momentum"])
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="Naik Tajam">Naik Tajam</option>
                    <option value="Stabil Kuat">Stabil Kuat</option>
                    <option value="Peluang Ekspor Desa">Peluang Ekspor Desa</option>
                  </select>
                </label>
                <label className="block font-semibold text-slate-300">
                  Margin (%) / YoY (%)
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={cMargin}
                      onChange={(e) => setCMargin(e.target.value)}
                      className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                    />
                    <input
                      type="number"
                      value={cGrowth}
                      onChange={(e) => setCGrowth(e.target.value)}
                      className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                    />
                  </div>
                </label>
                <label className="block font-semibold text-slate-300">
                  Pembeli Luar Desa (%)
                  <input
                    type="number"
                    value={cOutside}
                    onChange={(e) => setCOutside(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </label>
              </div>
              <label className="block font-semibold text-slate-300">
                Puncak Musiman
                <input
                  value={cPeak}
                  onChange={(e) => setCPeak(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCommodityModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-bold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-500 px-5 py-2 font-extrabold text-slate-950 hover:bg-cyan-400"
                >
                  Simpan Komoditas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
