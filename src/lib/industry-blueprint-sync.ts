import {
  getDefaultAccountingBlueprint,
  isUntouchedLegacyRetailCategories,
  isUntouchedLegacyRetailCouriers,
  isUntouchedLegacyRetailUnits,
  resolveBusinessContext,
  type AccountingBlueprintConfig,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import type {
  MasterCategoryRecord,
  MasterCourierRecord,
  MasterUnitRecord,
  StoreBusinessProfile,
} from "@/lib/crm-types";
import {
  loadLocalMasterData,
  saveLocalMasterData,
  saveStoreProfile,
} from "@/lib/store-profile";

export interface BlueprintSyncRecord {
  signature: string;
  templateId: string;
  templateCode: string;
  templateName: string;
  blueprintVersion: number;
  appliedAt: string;
  updatedModules: string[];
  categoriesCount: number;
  unitsCount: number;
  coaCount: number;
}

const APPLIED_SIG_KEY = "wacrm_blueprint_applied_sig_v1_";
const ACCOUNTING_BP_KEY = "wacrm_accounting_blueprint_v1_";
const SYNC_LOG_KEY = "wacrm_blueprint_sync_log_v1_";

export function computeProvisionedPackSignature(pack: ProvisionedIndustryPack): string {
  const version = pack.blueprintVersion ?? pack.systemBlueprint?.blueprintVersion ?? 1;
  return `${pack.id}|${pack.templateId}|${pack.subSectorCode ?? ""}|v${version}|${pack.provisionedAt}`;
}

export function loadAppliedBlueprintSignature(tenantId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${APPLIED_SIG_KEY}${tenantId}`);
  } catch {
    return null;
  }
}

export function loadTenantAccountingBlueprint(
  tenantId: string,
): AccountingBlueprintConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${ACCOUNTING_BP_KEY}${tenantId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountingBlueprintConfig;
    if (!parsed || !Array.isArray(parsed.incomeCategories)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTenantAccountingBlueprint(
  tenantId: string,
  config: AccountingBlueprintConfig,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${ACCOUNTING_BP_KEY}${tenantId}`, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function loadBlueprintSyncHistory(tenantId: string): BlueprintSyncRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${SYNC_LOG_KEY}${tenantId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BlueprintSyncRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isTemplateOrSystemCategory(cat: MasterCategoryRecord): boolean {
  return (
    cat.id.startsWith("cat-") ||
    cat.id.startsWith("tpl-") ||
    cat.id.startsWith("ai-cat-") ||
    cat.id.startsWith("sub-cat-") ||
    cat.id.startsWith("custom-cat-") ||
    /^(med|mfg|con|pro|cln|rnt|edu|trv|fnb|agr|b2b)-/.test(cat.id)
  );
}

function isTemplateOrSystemUnit(unit: MasterUnitRecord): boolean {
  return (
    unit.id.startsWith("u-") ||
    unit.id.startsWith("tpl-") ||
    unit.id.startsWith("ai-u-") ||
    unit.id.startsWith("sub-u-") ||
    /^(mu|mfu|cu|pu|clu|ru|eu|tu|fu|au|bu)-/.test(unit.id)
  );
}

function isTemplateOrSystemCourier(courier: MasterCourierRecord): boolean {
  return (
    courier.id.startsWith("cur-") ||
    courier.id.startsWith("tpl-cur-") ||
    courier.id.startsWith("ai-cur-")
  );
}

/**
 * Safely and non-destructively updates the WACRM workspace (Store Profile, Master Data,
 * Accounting COA/Categories/Tax, Navigation & AI Context) whenever Publisher HQ provisions
 * a new or updated custom Industry Template.
 *
 * Existing products, invoices, contacts, bank accounts, and accounting entries are NEVER deleted.
 */
export function syncWorkspaceWithProvisionedBlueprint(params: {
  tenantId: string;
  storeProfile: StoreBusinessProfile;
  pack: ProvisionedIndustryPack;
  force?: boolean;
}): {
  changed: boolean;
  updatedStoreProfile: StoreBusinessProfile;
  syncRecord: BlueprintSyncRecord | null;
} {
  const { tenantId, storeProfile, pack, force = false } = params;
  const signature = computeProvisionedPackSignature(pack);
  const previousSig = loadAppliedBlueprintSignature(tenantId);

  if (!force && previousSig === signature) {
    return { changed: false, updatedStoreProfile: storeProfile, syncRecord: null };
  }

  // 1. Update StoreBusinessProfile.businessModel + specific Sub-Sector while preserving all user identity fields
  const updatedStoreProfile: StoreBusinessProfile = {
    ...storeProfile,
    businessModel: pack.modelId,
    businessSubSectorCode: pack.subSectorCode ?? storeProfile.businessSubSectorCode,
    businessSubSectorName: pack.subSectorName ?? storeProfile.businessSubSectorName,
  };
  saveStoreProfile(tenantId, updatedStoreProfile);

  // 2. Resolve full dynamic context from pack
  const resolved = resolveBusinessContext(updatedStoreProfile, undefined, {
    editionId: pack.editionId,
    provisionedPack: pack,
  });

  // 3. Non-destructively update Master Data (preserve user-added rows & bank paymentAccounts)
  const currentMaster = loadLocalMasterData(tenantId, pack.modelId);
  const incomingCategories: MasterCategoryRecord[] =
    pack.customCategories && pack.customCategories.length > 0
      ? pack.customCategories
      : resolved.masterData.defaultCategories;
  const incomingUnits: MasterUnitRecord[] =
    pack.customUnits && pack.customUnits.length > 0
      ? pack.customUnits
      : resolved.masterData.defaultUnits;
  const incomingCouriers: MasterCourierRecord[] | null =
    pack.customCouriers && pack.customCouriers.length > 0 ? pack.customCouriers : null;

  const userCreatedCategories = isUntouchedLegacyRetailCategories(currentMaster.categories)
    ? []
    : currentMaster.categories.filter((c) => !isTemplateOrSystemCategory(c));
  const mergedCategories: MasterCategoryRecord[] = [
    ...incomingCategories,
    ...userCreatedCategories.filter(
      (uc) => !incomingCategories.some((ic) => ic.name.toLowerCase() === uc.name.toLowerCase()),
    ),
  ];

  const userCreatedUnits = isUntouchedLegacyRetailUnits(currentMaster.units)
    ? []
    : currentMaster.units.filter((u) => !isTemplateOrSystemUnit(u));
  const mergedUnits: MasterUnitRecord[] = [
    ...incomingUnits,
    ...userCreatedUnits.filter(
      (uu) => !incomingUnits.some((iu) => iu.code.toLowerCase() === uu.code.toLowerCase()),
    ),
  ];

  let mergedCouriers = currentMaster.couriers;
  if (incomingCouriers) {
    const userCreatedCouriers = isUntouchedLegacyRetailCouriers(currentMaster.couriers)
      ? []
      : currentMaster.couriers.filter((c) => !isTemplateOrSystemCourier(c));
    mergedCouriers = [
      ...incomingCouriers,
      ...userCreatedCouriers.filter(
        (uc) => !incomingCouriers.some((ic) => ic.name.toLowerCase() === uc.name.toLowerCase()),
      ),
    ];
  }

  saveLocalMasterData(tenantId, {
    ...currentMaster,
    categories: mergedCategories,
    units: mergedUnits,
    couriers: mergedCouriers,
  });

  // 4. Persist Dynamic Accounting Blueprint (COA + Income/Expense/Capital Categories + Tax Profile)
  const accountingConfig: AccountingBlueprintConfig =
    pack.systemBlueprint?.accounting ?? getDefaultAccountingBlueprint(pack.modelId);
  saveTenantAccountingBlueprint(tenantId, accountingConfig);

  // 5. Save applied signature & audit log
  const blueprintVersion = pack.blueprintVersion ?? pack.systemBlueprint?.blueprintVersion ?? 1;
  const updatedModules: string[] = [
    "Menu Sidebar & Mobile Adaptif",
    `Master Data (${mergedCategories.length} Kategori & ${mergedUnits.length} Satuan)`,
    `Akuntansi (${accountingConfig.coaAccounts.length} Akun COA, Kategori Jurnal & Profil Pajak)`,
    `Operasi Vertikal & ${pack.documentTemplates.length} Template Dokumen`,
    "Asisten Suara AI & SEO Kontekstual",
  ];

  const syncRecord: BlueprintSyncRecord = {
    signature,
    templateId: pack.templateId,
    templateCode: pack.templateCode,
    templateName: pack.templateName,
    blueprintVersion,
    appliedAt: new Date().toISOString(),
    updatedModules,
    categoriesCount: mergedCategories.length,
    unitsCount: mergedUnits.length,
    coaCount: accountingConfig.coaAccounts.length,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${APPLIED_SIG_KEY}${tenantId}`, signature);
      const history = loadBlueprintSyncHistory(tenantId);
      const nextHistory = [syncRecord, ...history.filter((h) => h.signature !== signature)].slice(
        0,
        20,
      );
      window.localStorage.setItem(`${SYNC_LOG_KEY}${tenantId}`, JSON.stringify(nextHistory));
    } catch {
      // ignore
    }
  }

  return {
    changed: true,
    updatedStoreProfile,
    syncRecord,
  };
}
