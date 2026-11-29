import { createHash } from "node:crypto";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import type { AppEditionId, VillageSectorId } from "@/lib/crm-types";
import { findRegisteredTenantByEmail, listRegisteredTenants } from "@/lib/publisher-sync";

export interface LiveVillageUmkmRecord {
  email: string;
  businessName: string;
  ownerName: string;
  phone: string;
  villageCode: string;
  villageName: string;
  dusun: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  sector: VillageSectorId;
  mainProduct: string;
  permanentWorkers: number;
  seasonalWorkers: number;
  femaleWorkers: number;
  monthlyPayrollIdr: number;
  monthlyCapacityUnits: number;
  hasNib: boolean;
  hasPirt: boolean;
  hasHalal: boolean;
  hasQris: boolean;
  needsKurFinancing: boolean;
  monthlyGmvIdr: number;
  monthlyOrders: number;
  qrisSharePct: number;
  editionId: AppEditionId;
  lastActiveAt: string;
  updatedAt: string;
}

export interface UpsertVillageUmkmInput {
  email: string;
  businessName: string;
  ownerName?: string;
  phone?: string;
  villageCode: string;
  villageName: string;
  dusun: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  sector?: VillageSectorId;
  mainProduct?: string;
  permanentWorkers?: number;
  seasonalWorkers?: number;
  femaleWorkers?: number;
  monthlyPayrollIdr?: number;
  monthlyCapacityUnits?: number;
  hasNib?: boolean;
  hasPirt?: boolean;
  hasHalal?: boolean;
  hasQris?: boolean;
  needsKurFinancing?: boolean;
  monthlyGmvIdr?: number;
  monthlyOrders?: number;
  qrisSharePct?: number;
  editionId?: AppEditionId;
}

const VALID_SECTORS: VillageSectorId[] = [
  "pertanian",
  "peternakan_perikanan",
  "olahan_pangan",
  "kerajinan_konveksi",
  "perdagangan_warung",
  "jasa_wisata",
  "bumdes_koperasi",
];

const globalVillageStore = globalThis as unknown as {
  __wacrmVillageProfiles?: Map<string, LiveVillageUmkmRecord>;
  __wacrmVillageOfficials?: Map<string, Record<string, unknown>>;
  __wacrmVillageTableReady?: boolean;
};

function getMemoryStore(): Map<string, LiveVillageUmkmRecord> {
  if (!globalVillageStore.__wacrmVillageProfiles) {
    globalVillageStore.__wacrmVillageProfiles = new Map();
  }
  return globalVillageStore.__wacrmVillageProfiles;
}

function getMemoryOfficialsStore(): Map<string, Record<string, unknown>> {
  if (!globalVillageStore.__wacrmVillageOfficials) {
    globalVillageStore.__wacrmVillageOfficials = new Map();
  }
  return globalVillageStore.__wacrmVillageOfficials;
}

export function resetMemoryVillageProfilesForTest(): void {
  globalVillageStore.__wacrmVillageProfiles?.clear();
  globalVillageStore.__wacrmVillageOfficials?.clear();
}

export function normalizeVillageCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 32);
}

function stripRegionPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^(desa|kelurahan|kel\.?|ds\.?|kabupaten|kab\.?|kota|kecamatan|kec\.?|provinsi|prov\.?)\s+/i, "")
    .trim();
}

function cleanRegionToken(raw: string, fallback: string): string {
  const letters = stripRegionPrefix(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return (letters.slice(0, 3) || fallback).padEnd(3, "X");
}

/**
 * Deterministically maps a tenant's structured business domicile (Desa/Kelurahan,
 * Kecamatan, Kabupaten/Kota, Provinsi) into a standardized Smart Village code
 * used automatically by Publisher HQ Command Center Desa & Sensus UMKM.
 */
export function deriveVillageCodeFromDomicile(input: {
  villageName?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  city?: string;
}): {
  villageCode: string;
  villageName: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
} {
  const rawVillage = (input.villageName ?? "").trim();
  const rawKec = (input.kecamatan ?? "").trim();
  const rawKab = (input.kabupaten ?? "").trim() || (input.city ?? "").trim();
  const rawProv = (input.provinsi ?? "").trim();

  const normVillage = stripRegionPrefix(rawVillage).toLowerCase();
  const normKab = stripRegionPrefix(rawKab).toLowerCase();

  // Match official Smart Village pilot ecosystems automatically
  if (normVillage.includes("sumberagung") && (!normKab || normKab.includes("kediri"))) {
    return {
      villageCode: "DESA-KDR-001",
      villageName: rawVillage || "Desa Sumberagung",
      kecamatan: rawKec || "Kecamatan Wates",
      kabupaten: rawKab || "Kabupaten Kediri",
      provinsi: rawProv || "Jawa Timur",
    };
  }
  if (normVillage.includes("ketapanrame") && (!normKab || normKab.includes("mojokerto"))) {
    return {
      villageCode: "DESA-MJK-002",
      villageName: rawVillage || "Desa Ketapanrame",
      kecamatan: rawKec || "Kecamatan Trawas",
      kabupaten: rawKab || "Kabupaten Mojokerto",
      provinsi: rawProv || "Jawa Timur",
    };
  }

  const resolvedKab = rawKab || "Indonesia";
  const resolvedVillage =
    rawVillage ||
    (resolvedKab.toLowerCase() !== "indonesia"
      ? `Wilayah ${stripRegionPrefix(resolvedKab)}`
      : "Wilayah UMKM Nasional");

  const kabToken = cleanRegionToken(resolvedKab, "IDN");
  const desaToken = cleanRegionToken(resolvedVillage, "UMK");
  const hashKey = `${stripRegionPrefix(resolvedVillage).toLowerCase()}|${stripRegionPrefix(rawKec).toLowerCase()}|${stripRegionPrefix(resolvedKab).toLowerCase()}`;
  const suffix = createHash("sha256").update(hashKey).digest("hex").slice(0, 2).toUpperCase();

  return {
    villageCode: normalizeVillageCode(`DESA-${kabToken}-${desaToken}-${suffix}`),
    villageName: resolvedVillage,
    kecamatan: rawKec,
    kabupaten: resolvedKab,
    provinsi: rawProv || "Indonesia",
  };
}

async function ensureVillageTable(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (globalVillageStore.__wacrmVillageTableReady) return true;
  try {
    const pool = getDbPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS village_umkm_profiles (
        email TEXT PRIMARY KEY,
        business_name TEXT NOT NULL,
        owner_name TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        village_code TEXT NOT NULL,
        village_name TEXT NOT NULL DEFAULT '',
        dusun TEXT NOT NULL DEFAULT 'Dusun Krajan',
        kecamatan TEXT NOT NULL DEFAULT '',
        kabupaten TEXT NOT NULL DEFAULT '',
        provinsi TEXT NOT NULL DEFAULT '',
        sector TEXT NOT NULL DEFAULT 'olahan_pangan',
        main_product TEXT NOT NULL DEFAULT '',
        permanent_workers INTEGER NOT NULL DEFAULT 1,
        seasonal_workers INTEGER NOT NULL DEFAULT 0,
        female_workers INTEGER NOT NULL DEFAULT 0,
        monthly_payroll_idr BIGINT NOT NULL DEFAULT 0,
        monthly_capacity_units INTEGER NOT NULL DEFAULT 0,
        has_nib BOOLEAN NOT NULL DEFAULT false,
        has_pirt BOOLEAN NOT NULL DEFAULT false,
        has_halal BOOLEAN NOT NULL DEFAULT false,
        has_qris BOOLEAN NOT NULL DEFAULT false,
        needs_kur_financing BOOLEAN NOT NULL DEFAULT false,
        monthly_gmv_idr BIGINT NOT NULL DEFAULT 0,
        monthly_orders INTEGER NOT NULL DEFAULT 0,
        qris_share_pct INTEGER NOT NULL DEFAULT 0,
        edition_id TEXT NOT NULL DEFAULT 'starter',
        last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE village_umkm_profiles ADD COLUMN IF NOT EXISTS provinsi TEXT NOT NULL DEFAULT '';
      CREATE INDEX IF NOT EXISTS idx_village_umkm_code
        ON village_umkm_profiles (village_code, updated_at DESC);
      CREATE TABLE IF NOT EXISTS village_official_profiles (
        village_code TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    globalVillageStore.__wacrmVillageTableReady = true;
    return true;
  } catch {
    return false;
  }
}

function mapRow(row: Record<string, unknown>): LiveVillageUmkmRecord {
  const sectorRaw = String(row.sector ?? "olahan_pangan") as VillageSectorId;
  const editionRaw = String(row.edition_id ?? "starter") as AppEditionId;
  return {
    email: String(row.email),
    businessName: String(row.business_name ?? ""),
    ownerName: String(row.owner_name ?? ""),
    phone: String(row.phone ?? ""),
    villageCode: normalizeVillageCode(String(row.village_code ?? "")),
    villageName: String(row.village_name ?? ""),
    dusun: String(row.dusun ?? "Dusun Krajan"),
    kecamatan: String(row.kecamatan ?? ""),
    kabupaten: String(row.kabupaten ?? ""),
    provinsi: String(row.provinsi ?? ""),
    sector: VALID_SECTORS.includes(sectorRaw) ? sectorRaw : "olahan_pangan",
    mainProduct: String(row.main_product ?? ""),
    permanentWorkers: Math.max(0, Number(row.permanent_workers ?? 0)),
    seasonalWorkers: Math.max(0, Number(row.seasonal_workers ?? 0)),
    femaleWorkers: Math.max(0, Number(row.female_workers ?? 0)),
    monthlyPayrollIdr: Math.max(0, Number(row.monthly_payroll_idr ?? 0)),
    monthlyCapacityUnits: Math.max(0, Number(row.monthly_capacity_units ?? 0)),
    hasNib: Boolean(row.has_nib),
    hasPirt: Boolean(row.has_pirt),
    hasHalal: Boolean(row.has_halal),
    hasQris: Boolean(row.has_qris),
    needsKurFinancing: Boolean(row.needs_kur_financing),
    monthlyGmvIdr: Math.max(0, Number(row.monthly_gmv_idr ?? 0)),
    monthlyOrders: Math.max(0, Number(row.monthly_orders ?? 0)),
    qrisSharePct: Math.min(100, Math.max(0, Number(row.qris_share_pct ?? 0))),
    editionId: (["starter", "pro", "enterprise", "sovereign"].includes(editionRaw)
      ? editionRaw
      : "starter") as AppEditionId,
    lastActiveAt: row.last_active_at
      ? new Date(String(row.last_active_at)).toISOString()
      : new Date().toISOString(),
    updatedAt: row.updated_at
      ? new Date(String(row.updated_at)).toISOString()
      : new Date().toISOString(),
  };
}

export async function upsertVillageUmkmProfile(
  input: UpsertVillageUmkmInput,
): Promise<LiveVillageUmkmRecord> {
  const email = input.email.trim().toLowerCase();
  const villageCode = normalizeVillageCode(input.villageCode);
  const now = new Date().toISOString();

  const existing = getMemoryStore().get(email);
  const permanentWorkers = Math.max(0, Math.round(input.permanentWorkers ?? existing?.permanentWorkers ?? 1));
  const seasonalWorkers = Math.max(0, Math.round(input.seasonalWorkers ?? existing?.seasonalWorkers ?? 0));
  const totalWorkers = permanentWorkers + seasonalWorkers;
  const femaleWorkers = Math.min(
    totalWorkers,
    Math.max(0, Math.round(input.femaleWorkers ?? existing?.femaleWorkers ?? 0)),
  );

  const record: LiveVillageUmkmRecord = {
    email,
    businessName: input.businessName.trim() || existing?.businessName || "UMKM Desa",
    ownerName: (input.ownerName ?? existing?.ownerName ?? "").trim(),
    phone: (input.phone ?? existing?.phone ?? "").trim(),
    villageCode,
    villageName: (input.villageName ?? existing?.villageName ?? "").trim(),
    dusun: (input.dusun ?? existing?.dusun ?? "Dusun Krajan").trim() || "Dusun Krajan",
    kecamatan: (input.kecamatan ?? existing?.kecamatan ?? "").trim(),
    kabupaten: (input.kabupaten ?? existing?.kabupaten ?? "").trim(),
    provinsi: (input.provinsi ?? existing?.provinsi ?? "").trim(),
    sector:
      input.sector && VALID_SECTORS.includes(input.sector)
        ? input.sector
        : (existing?.sector ?? "olahan_pangan"),
    mainProduct: (input.mainProduct ?? existing?.mainProduct ?? "").trim(),
    permanentWorkers,
    seasonalWorkers,
    femaleWorkers,
    monthlyPayrollIdr: Math.max(0, Math.round(input.monthlyPayrollIdr ?? existing?.monthlyPayrollIdr ?? 0)),
    monthlyCapacityUnits: Math.max(
      0,
      Math.round(input.monthlyCapacityUnits ?? existing?.monthlyCapacityUnits ?? 0),
    ),
    hasNib: input.hasNib ?? existing?.hasNib ?? false,
    hasPirt: input.hasPirt ?? existing?.hasPirt ?? false,
    hasHalal: input.hasHalal ?? existing?.hasHalal ?? false,
    hasQris: input.hasQris ?? existing?.hasQris ?? false,
    needsKurFinancing: input.needsKurFinancing ?? existing?.needsKurFinancing ?? false,
    monthlyGmvIdr: Math.max(0, Math.round(input.monthlyGmvIdr ?? existing?.monthlyGmvIdr ?? 0)),
    monthlyOrders: Math.max(0, Math.round(input.monthlyOrders ?? existing?.monthlyOrders ?? 0)),
    qrisSharePct: Math.min(100, Math.max(0, Math.round(input.qrisSharePct ?? existing?.qrisSharePct ?? 0))),
    editionId: input.editionId ?? existing?.editionId ?? "starter",
    lastActiveAt: now,
    updatedAt: now,
  };

  getMemoryStore().set(email, record);

  const dbReady = await ensureVillageTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `INSERT INTO village_umkm_profiles (
          email, business_name, owner_name, phone, village_code, village_name, dusun,
          kecamatan, kabupaten, provinsi, sector, main_product,
          permanent_workers, seasonal_workers, female_workers, monthly_payroll_idr, monthly_capacity_units,
          has_nib, has_pirt, has_halal, has_qris, needs_kur_financing,
          monthly_gmv_idr, monthly_orders, qris_share_pct, edition_id, last_active_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17,
          $18, $19, $20, $21, $22,
          $23, $24, $25, $26, now(), now()
        )
        ON CONFLICT (email) DO UPDATE SET
          business_name = EXCLUDED.business_name,
          owner_name = CASE WHEN EXCLUDED.owner_name <> '' THEN EXCLUDED.owner_name ELSE village_umkm_profiles.owner_name END,
          phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE village_umkm_profiles.phone END,
          village_code = EXCLUDED.village_code,
          village_name = EXCLUDED.village_name,
          dusun = EXCLUDED.dusun,
          kecamatan = EXCLUDED.kecamatan,
          kabupaten = EXCLUDED.kabupaten,
          provinsi = CASE WHEN EXCLUDED.provinsi <> '' THEN EXCLUDED.provinsi ELSE village_umkm_profiles.provinsi END,
          sector = EXCLUDED.sector,
          main_product = CASE WHEN EXCLUDED.main_product <> '' THEN EXCLUDED.main_product ELSE village_umkm_profiles.main_product END,
          permanent_workers = EXCLUDED.permanent_workers,
          seasonal_workers = EXCLUDED.seasonal_workers,
          female_workers = EXCLUDED.female_workers,
          monthly_payroll_idr = EXCLUDED.monthly_payroll_idr,
          monthly_capacity_units = EXCLUDED.monthly_capacity_units,
          has_nib = EXCLUDED.has_nib,
          has_pirt = EXCLUDED.has_pirt,
          has_halal = EXCLUDED.has_halal,
          has_qris = EXCLUDED.has_qris,
          needs_kur_financing = EXCLUDED.needs_kur_financing,
          monthly_gmv_idr = GREATEST(EXCLUDED.monthly_gmv_idr, village_umkm_profiles.monthly_gmv_idr),
          monthly_orders = GREATEST(EXCLUDED.monthly_orders, village_umkm_profiles.monthly_orders),
          qris_share_pct = EXCLUDED.qris_share_pct,
          edition_id = EXCLUDED.edition_id,
          last_active_at = now(),
          updated_at = now()
        RETURNING *`,
        [
          record.email,
          record.businessName,
          record.ownerName,
          record.phone,
          record.villageCode,
          record.villageName,
          record.dusun,
          record.kecamatan,
          record.kabupaten,
          record.provinsi,
          record.sector,
          record.mainProduct,
          record.permanentWorkers,
          record.seasonalWorkers,
          record.femaleWorkers,
          record.monthlyPayrollIdr,
          record.monthlyCapacityUnits,
          record.hasNib,
          record.hasPirt,
          record.hasHalal,
          record.hasQris,
          record.needsKurFinancing,
          record.monthlyGmvIdr,
          record.monthlyOrders,
          record.qrisSharePct,
          record.editionId,
        ],
      );
      if (res.rows[0]) {
        const saved = mapRow(res.rows[0] as Record<string, unknown>);
        getMemoryStore().set(email, saved);
        return saved;
      }
    } catch {
      // keep memory record
    }
  }

  return record;
}

/**
 * Automatically routes a tenant's registered/updated business domicile into
 * `village_umkm_profiles` for Publisher HQ (Command Center Desa & Sensus UMKM)
 * without requiring any manual Program Desa form inside WACRM.
 */
export async function autoSyncTenantDomicileToVillage(input: {
  email: string;
  businessName: string;
  ownerName?: string;
  phone?: string;
  city?: string;
  address?: string;
  villageName?: string;
  dusun?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  businessSector?: string;
  mainProduct?: string;
  hasNib?: boolean;
  editionId?: AppEditionId;
  monthlyGmvIdr?: number;
  monthlyOrders?: number;
  permanentWorkers?: number;
}): Promise<LiveVillageUmkmRecord | null> {
  const email = input.email.trim().toLowerCase();
  if (!email) return null;

  const derived = deriveVillageCodeFromDomicile({
    villageName: input.villageName,
    kecamatan: input.kecamatan,
    kabupaten: input.kabupaten,
    provinsi: input.provinsi,
    city: input.city,
  });

  const sectorCandidate = (input.businessSector ?? "").trim() as VillageSectorId;
  const validSector = VALID_SECTORS.includes(sectorCandidate) ? sectorCandidate : undefined;
  const resolvedDusun =
    (input.dusun ?? "").trim() ||
    (input.address ?? "").trim().split(",")[0]?.trim().slice(0, 60) ||
    "Lingkungan Utama";

  return upsertVillageUmkmProfile({
    email,
    businessName: input.businessName.trim() || email.split("@")[0] || "UMKM WACRM",
    ownerName: input.ownerName,
    phone: input.phone,
    villageCode: derived.villageCode,
    villageName: derived.villageName,
    dusun: resolvedDusun,
    kecamatan: derived.kecamatan,
    kabupaten: derived.kabupaten,
    provinsi: derived.provinsi,
    sector: validSector,
    mainProduct: input.mainProduct,
    hasNib: input.hasNib,
    editionId: input.editionId,
    monthlyGmvIdr: input.monthlyGmvIdr,
    monthlyOrders: input.monthlyOrders,
    permanentWorkers: input.permanentWorkers,
  });
}

/**
 * Ensures any registered tenant in `publisher_tenant_registrations` that hasn't yet been
 * mapped to `village_umkm_profiles` is automatically backfilled using its business domicile.
 */
export async function backfillRegisteredTenantsToVillage(): Promise<number> {
  try {
    const [tenants, existingProfiles] = await Promise.all([
      listRegisteredTenants(300),
      listVillageUmkmProfiles(undefined, 500),
    ]);
    const existingEmails = new Set(existingProfiles.map((p) => p.email.toLowerCase()));
    let synced = 0;
    for (const t of tenants) {
      const email = t.email.trim().toLowerCase();
      if (!email || existingEmails.has(email)) continue;
      await autoSyncTenantDomicileToVillage({
        email,
        businessName: t.businessName,
        ownerName: t.fullName,
        phone: t.phone,
        city: t.city,
        address: t.address,
        villageName: t.villageName,
        dusun: t.dusun,
        kecamatan: t.kecamatan,
        kabupaten: t.kabupaten,
        provinsi: t.provinsi,
        businessSector: t.businessSector,
        hasNib: Boolean(t.npwp && t.npwp.trim().length >= 8),
        editionId: t.editionId,
      });
      existingEmails.add(email);
      synced += 1;
    }
    return synced;
  } catch {
    return 0;
  }
}

export async function recordVillageTransactionSignal(input: {
  tenantEmail: string;
  orderValueIdr: number;
  isQris: boolean;
}): Promise<void> {
  const email = input.tenantEmail.trim().toLowerCase();
  if (!email) return;

  // Ensure the tenant is automatically enrolled into village_umkm_profiles based on business domicile
  if (!getMemoryStore().has(email)) {
    const tenant = await findRegisteredTenantByEmail(email).catch(() => null);
    if (tenant) {
      await autoSyncTenantDomicileToVillage({
        email: tenant.email,
        businessName: tenant.businessName,
        ownerName: tenant.fullName,
        phone: tenant.phone,
        city: tenant.city,
        address: tenant.address,
        villageName: tenant.villageName,
        dusun: tenant.dusun,
        kecamatan: tenant.kecamatan,
        kabupaten: tenant.kabupaten,
        provinsi: tenant.provinsi,
        businessSector: tenant.businessSector,
        editionId: tenant.editionId,
      }).catch(() => null);
    }
  }

  const mem = getMemoryStore().get(email);
  if (mem) {
    const nextOrders = mem.monthlyOrders + 1;
    const prevQrisCount = Math.round((mem.qrisSharePct / 100) * mem.monthlyOrders);
    const nextQrisPct = Math.round(((prevQrisCount + (input.isQris ? 1 : 0)) / Math.max(1, nextOrders)) * 100);
    getMemoryStore().set(email, {
      ...mem,
      monthlyGmvIdr: mem.monthlyGmvIdr + Math.max(0, Math.round(input.orderValueIdr)),
      monthlyOrders: nextOrders,
      qrisSharePct: Math.min(100, Math.max(0, nextQrisPct)),
      lastActiveAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const dbReady = await ensureVillageTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      await pool.query(
        `UPDATE village_umkm_profiles
            SET monthly_gmv_idr = monthly_gmv_idr + $1,
                monthly_orders = monthly_orders + 1,
                qris_share_pct = LEAST(100, GREATEST(0, ROUND(((qris_share_pct::numeric * monthly_orders / 100.0) + $2) / GREATEST(1, monthly_orders + 1) * 100)::int)),
                has_qris = CASE WHEN $2 = 1 THEN true ELSE has_qris END,
                last_active_at = now(),
                updated_at = now()
          WHERE lower(email) = $3`,
        [Math.max(0, Math.round(input.orderValueIdr)), input.isQris ? 1 : 0, email],
      );
    } catch {
      // non-fatal telemetry update
    }
  }
}

export async function listVillageUmkmProfiles(
  villageCode?: string,
  limit = 300,
): Promise<LiveVillageUmkmRecord[]> {
  const safeLimit = Math.min(500, Math.max(1, limit));
  const normalizedCode = villageCode ? normalizeVillageCode(villageCode) : "";

  const dbReady = await ensureVillageTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = normalizedCode
        ? await pool.query(
            `SELECT * FROM village_umkm_profiles WHERE village_code = $1 ORDER BY monthly_gmv_idr DESC, updated_at DESC LIMIT $2`,
            [normalizedCode, safeLimit],
          )
        : await pool.query(
            `SELECT * FROM village_umkm_profiles ORDER BY updated_at DESC LIMIT $1`,
            [safeLimit],
          );
      return res.rows.map((r) => mapRow(r as Record<string, unknown>));
    } catch {
      // fall back to memory
    }
  }

  return Array.from(getMemoryStore().values())
    .filter((item) => !normalizedCode || item.villageCode === normalizedCode)
    .sort((a, b) => b.monthlyGmvIdr - a.monthlyGmvIdr || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, safeLimit);
}

export async function upsertVillageOfficialProfile(
  villageCode: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const code = normalizeVillageCode(villageCode);
  const sanitized = {
    ...payload,
    villageCode: code,
    updatedAt: new Date().toISOString(),
  };

  getMemoryOfficialsStore().set(code, sanitized);

  const dbReady = await ensureVillageTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      await pool.query(
        `INSERT INTO village_official_profiles (village_code, payload, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (village_code) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = now()`,
        [code, JSON.stringify(sanitized)],
      );
    } catch {
      // keep memory store
    }
  }

  return sanitized;
}

export async function listVillageOfficialProfiles(
  villageCode?: string,
): Promise<Array<Record<string, unknown>>> {
  const normalizedCode = villageCode ? normalizeVillageCode(villageCode) : "";
  const dbReady = await ensureVillageTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = normalizedCode
        ? await pool.query(
            `SELECT payload FROM village_official_profiles WHERE village_code = $1`,
            [normalizedCode],
          )
        : await pool.query(
            `SELECT payload FROM village_official_profiles ORDER BY updated_at DESC LIMIT 200`,
          );
      return res.rows
        .map((r) => (r as { payload?: Record<string, unknown> }).payload)
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"));
    } catch {
      // fall back to memory
    }
  }

  return Array.from(getMemoryOfficialsStore().values()).filter(
    (p) => !normalizedCode || String(p.villageCode ?? "") === normalizedCode,
  );
}

