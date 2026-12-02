import { createHash, pbkdf2Sync, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";

export const TRIAL_DURATION_DAYS = 14;
export const GROWTH_PRO_TRIAL_DAYS = 14;
export const ENTERPRISE_TRIAL_DAYS = 7;

export interface RegisteredTenantRecord {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  city: string;
  villageName?: string;
  dusun?: string;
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
  editionId: "starter" | "pro" | "enterprise" | "sovereign";
  licenseStatus: "free_umkm" | "trial" | "active" | "grace_period" | "expired" | "suspended";
  trialStartedAt: string;
  trialEndsAt: string;
  licenseKey: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Automatically maps the 12-group BusinessModelId + optional sub-sector code to the
 * 7-sector Village UMKM Census taxonomy so registrants never face conflicting dropdowns.
 */
export function mapBusinessModelToVillageSector(
  businessModel?: string,
  subSectorCode?: string,
):
  | "pertanian"
  | "peternakan_perikanan"
  | "olahan_pangan"
  | "kerajinan_konveksi"
  | "perdagangan_warung"
  | "jasa_wisata"
  | "bumdes_koperasi" {
  const code = (subSectorCode || "").toUpperCase();
  if (code === "TPL-AGR-10B") return "peternakan_perikanan";
  if (code === "TPL-AGR-10C" || code === "TPL-AGR-10D") return "bumdes_koperasi";
  if (code === "TPL-AGR-10A") return "pertanian";
  if (code === "TPL-GRC-02D" || code === "TPL-RTL-12B" || code === "TPL-B2B-11C") {
    return "kerajinan_konveksi";
  }

  switch (businessModel) {
    case "fnb_catering":
      return "olahan_pangan";
    case "agribusiness_coop":
      return "pertanian";
    case "custom_manufacturing":
    case "manufacturing_production":
      return "kerajinan_konveksi";
    case "construction_property":
    case "professional_services":
    case "media_agency":
    case "media_publishing":
    case "clinic_service_booking":
    case "healthcare_clinic":
    case "service_appointment":
    case "rental_hospitality":
    case "education_training":
    case "travel_logistics":
    case "logistics_fleet":
      return "jasa_wisata";
    case "b2b_distributor":
    case "retail_trade":
    default:
      return "perdagangan_warung";
  }
}

const globalRegStore = globalThis as unknown as {
  __wacrmRegisteredTenants?: Map<string, RegisteredTenantRecord>;
  __wacrmRegisteredPasswordHashes?: Map<string, string>;
  __wacrmRegTableReady?: boolean;
};

function getMemoryRegistry(): Map<string, RegisteredTenantRecord> {
  if (!globalRegStore.__wacrmRegisteredTenants) {
    globalRegStore.__wacrmRegisteredTenants = new Map();
  }
  return globalRegStore.__wacrmRegisteredTenants;
}

function getMemoryPasswordRegistry(): Map<string, string> {
  if (!globalRegStore.__wacrmRegisteredPasswordHashes) {
    globalRegStore.__wacrmRegisteredPasswordHashes = new Map();
  }
  return globalRegStore.__wacrmRegisteredPasswordHashes;
}

export function resetMemoryTenantRegistryForTest(): void {
  globalRegStore.__wacrmRegisteredTenants?.clear();
  globalRegStore.__wacrmRegisteredPasswordHashes?.clear();
}

// 100,000 iterations: highest PBKDF2-HMAC-SHA256 strength natively supported across BOTH
// Node.js (Vercel/Neon) AND Cloudflare Workers workerd runtime (which caps PBKDF2 at 100,000).
const PBKDF2_ITERATIONS = 100_000;
const DUMMY_TIMING_SALT = "00112233445566778899aabbccddeeff";

export function hashTenantPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, "sha256").toString("hex");
  return `pbkdf2:${PBKDF2_ITERATIONS}:${salt}:${derived}`;
}

export function needsPasswordHashUpgrade(storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts[0] === "pbkdf2" && parts.length === 4) {
    const iterations = Number(parts[1]);
    return !Number.isFinite(iterations) || iterations < PBKDF2_ITERATIONS;
  }
  return false;
}

export function verifyTenantPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts[0] === "pbkdf2" && parts.length === 4) {
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const hexDigest = parts[3];
    if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 2_000_000 || !salt || !hexDigest) {
      return false;
    }
    try {
      const derived = pbkdf2Sync(password, salt, iterations, 32, "sha256");
      const expected = Buffer.from(hexDigest, "hex");
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = scryptSync(password, salt, 32);
    const expected = Buffer.from(hexDigest, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function getPublisherSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") {
    return configured && configured !== insecureDefault ? configured : "";
  }
  return configured || process.env.CRON_SECRET?.trim() || insecureDefault;
}

/**
 * Constant-time verification of the shared Publisher HQ synchronization secret.
 */
export function verifyPublisherSyncSecret(request: Request): boolean {
  const expected = getPublisherSyncSecret();
  const headerSecret = request.headers.get("x-publisher-sync-secret")?.trim() || "";
  const authHeader = request.headers.get("authorization")?.trim() || "";
  const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const provided = headerSecret || bearerSecret;
  if (!provided || !expected) return false;

  const expectedHash = createHash("sha256").update(expected).digest();
  const providedHash = createHash("sha256").update(provided).digest();
  return timingSafeEqual(expectedHash, providedHash);
}

async function ensureRegistrationTable(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (globalRegStore.__wacrmRegTableReady) return true;
  try {
    const pool = getDbPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS publisher_tenant_registrations (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        business_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT 'Indonesia',
        platform TEXT NOT NULL DEFAULT 'web',
        edition_id TEXT NOT NULL DEFAULT 'starter',
        license_status TEXT NOT NULL DEFAULT 'trial',
        trial_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
        license_key TEXT,
        password_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS npwp TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS tagline TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS custom_domain TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS village_name TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS dusun TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS kecamatan TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS kabupaten TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS provinsi TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS business_sector TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS business_model TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS business_sub_sector_code TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS business_sub_sector_name TEXT NOT NULL DEFAULT '';
      ALTER TABLE publisher_tenant_registrations ADD COLUMN IF NOT EXISTS registration_source TEXT NOT NULL DEFAULT '';
      CREATE INDEX IF NOT EXISTS idx_pub_tenant_reg_created
        ON publisher_tenant_registrations (created_at DESC);
    `);
    globalRegStore.__wacrmRegTableReady = true;
    return true;
  } catch {
    return false;
  }
}

function mapRow(row: Record<string, unknown>): RegisteredTenantRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    businessName: String(row.business_name),
    email: String(row.email),
    phone: String(row.phone ?? ""),
    city: String(row.city ?? "Indonesia"),
    villageName: row.village_name ? String(row.village_name) : "",
    dusun: row.dusun ? String(row.dusun) : "",
    kecamatan: row.kecamatan ? String(row.kecamatan) : "",
    kabupaten: row.kabupaten ? String(row.kabupaten) : "",
    provinsi: row.provinsi ? String(row.provinsi) : "",
    businessSector: row.business_sector ? String(row.business_sector) : "",
    businessModel: row.business_model ? String(row.business_model) : "",
    businessSubSectorCode: row.business_sub_sector_code ? String(row.business_sub_sector_code) : "",
    businessSubSectorName: row.business_sub_sector_name ? String(row.business_sub_sector_name) : "",
    registrationSource: row.registration_source ? String(row.registration_source) : "",
    npwp: row.npwp ? String(row.npwp) : "",
    address: row.address ? String(row.address) : "",
    tagline: row.tagline ? String(row.tagline) : "",
    customDomain: row.custom_domain ? String(row.custom_domain) : "",
    platform: String(row.platform) === "android" ? "android" : "web",
    editionId: (["starter", "pro", "enterprise", "sovereign"].includes(String(row.edition_id))
      ? String(row.edition_id)
      : "starter") as RegisteredTenantRecord["editionId"],
    licenseStatus: (["free_umkm", "trial", "active", "grace_period", "expired", "suspended"].includes(
      String(row.license_status),
    )
      ? String(row.license_status)
      : "free_umkm") as RegisteredTenantRecord["licenseStatus"],
    trialStartedAt: new Date(String(row.trial_started_at)).toISOString(),
    trialEndsAt: new Date(String(row.trial_ends_at)).toISOString(),
    licenseKey: row.license_key ? String(row.license_key) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

/**
 * Checks whether an email already has a password-protected account so new sign-up
 * attempts with a different password return a helpful 409 conflict instead of
 * silently overwriting an existing customer's password.
 * Accounts pre-created via Marketing Website leads (without a password yet) are
 * cleanly allowed to bind their password on first workspace activation.
 */
export async function checkRegistrationEmailConflict(
  emailRaw: string,
  candidatePassword?: string,
): Promise<{ conflict: boolean; existingTenant?: RegisteredTenantRecord }> {
  const email = emailRaw.trim().toLowerCase();
  if (!email) return { conflict: false };

  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `SELECT * FROM publisher_tenant_registrations WHERE lower(email) = $1 LIMIT 1`,
        [email],
      );
      const row = res.rows[0] as Record<string, unknown> | undefined;
      if (row) {
        const storedHash = row.password_hash ? String(row.password_hash) : "";
        if (storedHash) {
          if (candidatePassword && verifyTenantPassword(candidatePassword, storedHash)) {
            return { conflict: false, existingTenant: mapRow(row) };
          }
          return { conflict: true, existingTenant: mapRow(row) };
        }
        return { conflict: false, existingTenant: mapRow(row) };
      }
      return { conflict: false };
    } catch {
      // fall through to memory check
    }
  }

  const memTenant = getMemoryRegistry().get(email);
  const memHash = getMemoryPasswordRegistry().get(email);
  if (memTenant && memHash) {
    if (candidatePassword && verifyTenantPassword(candidatePassword, memHash)) {
      return { conflict: false, existingTenant: memTenant };
    }
    return { conflict: true, existingTenant: memTenant };
  }
  return { conflict: false, existingTenant: memTenant };
}

export async function recordTenantRegistration(input: {
  fullName: string;
  businessName: string;
  email: string;
  phone?: string;
  city?: string;
  address?: string;
  villageName?: string;
  dusun?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  businessSector?: string;
  businessModel?: string;
  businessSubSectorCode?: string;
  businessSubSectorName?: string;
  registrationSource?: string;
  platform: "web" | "android";
  editionId?: "starter" | "pro" | "enterprise";
  password?: string;
  createOnly?: boolean;
}): Promise<RegisteredTenantRecord> {
  const email = input.email.trim().toLowerCase();
  const passwordHash =
    input.password && input.password.length >= 8 ? hashTenantPassword(input.password) : null;
  const now = new Date();
  const requestedEdition: "starter" | "pro" | "enterprise" =
    input.editionId === "pro" || input.editionId === "enterprise" ? input.editionId : "starter";
  const trialDays =
    requestedEdition === "enterprise"
      ? ENTERPRISE_TRIAL_DAYS
      : requestedEdition === "pro"
        ? GROWTH_PRO_TRIAL_DAYS
        : 0;
  const trialEnds =
    trialDays > 0
      ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000)
      : new Date("2099-12-31T23:59:59.000Z"); // Starter UMKM = Gratis Selamanya
  const licenseStatus: RegisteredTenantRecord["licenseStatus"] =
    trialDays > 0 ? "trial" : "free_umkm";
  const stableId = `ten-live-${createHash("sha256").update(email).digest("hex").slice(0, 12)}`;

  const cleanKabupaten = (input.kabupaten ?? "").trim();
  const cleanCity = cleanKabupaten || (input.city ?? "").trim() || "Indonesia";
  const cleanBusinessModel = (input.businessModel ?? "").trim();
  const cleanSubSectorCode = (input.businessSubSectorCode ?? "").trim();
  const cleanSubSectorName = (input.businessSubSectorName ?? "").trim();
  const cleanRegistrationSource = (input.registrationSource ?? "").trim();
  const resolvedSector =
    (input.businessSector ?? "").trim() ||
    (cleanBusinessModel
      ? mapBusinessModelToVillageSector(cleanBusinessModel, cleanSubSectorCode)
      : "");

  const fallbackRecord: RegisteredTenantRecord = {
    id: stableId,
    fullName: input.fullName.trim(),
    businessName: input.businessName.trim() || input.fullName.trim(),
    email,
    phone: (input.phone ?? "").trim(),
    city: cleanCity,
    address: (input.address ?? "").trim(),
    villageName: (input.villageName ?? "").trim(),
    dusun: (input.dusun ?? "").trim(),
    kecamatan: (input.kecamatan ?? "").trim(),
    kabupaten: cleanKabupaten || cleanCity,
    provinsi: (input.provinsi ?? "").trim(),
    businessSector: resolvedSector,
    businessModel: cleanBusinessModel,
    businessSubSectorCode: cleanSubSectorCode,
    businessSubSectorName: cleanSubSectorName,
    registrationSource: cleanRegistrationSource,
    platform: input.platform,
    editionId: requestedEdition,
    licenseStatus,
    trialStartedAt: now.toISOString(),
    trialEndsAt: trialEnds.toISOString(),
    licenseKey: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  // Public registration must be create-only, atomically. A preflight lookup
  // alone cannot prevent two simultaneous signups from claiming the same email.
  if (input.createOnly) {
    const dbReady = await ensureRegistrationTable();
    if (dbReady) {
      const pool = getDbPool();
      const result = await pool.query(
        `INSERT INTO publisher_tenant_registrations
          (id, full_name, business_name, email, phone, city, address, village_name, dusun, kecamatan, kabupaten, provinsi, business_sector, business_model, business_sub_sector_code, business_sub_sector_name, registration_source, platform, edition_id, license_status, trial_started_at, trial_ends_at, password_hash)
         SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::timestamptz,$22::timestamptz,$23
         WHERE NOT EXISTS (SELECT 1 FROM publisher_tenant_registrations WHERE lower(email) = $4)
         ON CONFLICT DO NOTHING RETURNING *`,
        [stableId, fallbackRecord.fullName, fallbackRecord.businessName, email, fallbackRecord.phone, fallbackRecord.city, fallbackRecord.address ?? "", fallbackRecord.villageName ?? "", fallbackRecord.dusun ?? "", fallbackRecord.kecamatan ?? "", fallbackRecord.kabupaten ?? "", fallbackRecord.provinsi ?? "", fallbackRecord.businessSector ?? "", fallbackRecord.businessModel ?? "", fallbackRecord.businessSubSectorCode ?? "", fallbackRecord.businessSubSectorName ?? "", fallbackRecord.registrationSource ?? "", fallbackRecord.platform, fallbackRecord.editionId, fallbackRecord.licenseStatus, fallbackRecord.trialStartedAt, fallbackRecord.trialEndsAt, passwordHash],
      );
      if (!result.rows[0]) throw new Error("REGISTRATION_CONFLICT");
      const saved = mapRow(result.rows[0] as Record<string, unknown>);
      getMemoryRegistry().set(email, saved);
      if (passwordHash) getMemoryPasswordRegistry().set(email, passwordHash);
      return saved;
    }
    if (process.env.NODE_ENV === "production") throw new Error("REGISTRATION_STORAGE_UNAVAILABLE");
    if (getMemoryRegistry().has(email)) throw new Error("REGISTRATION_CONFLICT");
  }

  // Always save to in-memory registry for immediate local availability
  const mem = getMemoryRegistry();
  const existingMem = mem.get(email);
  if (passwordHash) {
    getMemoryPasswordRegistry().set(email, passwordHash);
  }
  if (!existingMem) {
    mem.set(email, fallbackRecord);
  } else {
    mem.set(email, {
      ...existingMem,
      fullName: fallbackRecord.fullName,
      businessName: fallbackRecord.businessName,
      phone: fallbackRecord.phone || existingMem.phone,
      city: fallbackRecord.city || existingMem.city,
      address: fallbackRecord.address || existingMem.address,
      villageName: fallbackRecord.villageName || existingMem.villageName,
      dusun: fallbackRecord.dusun || existingMem.dusun,
      kecamatan: fallbackRecord.kecamatan || existingMem.kecamatan,
      kabupaten: fallbackRecord.kabupaten || existingMem.kabupaten,
      provinsi: fallbackRecord.provinsi || existingMem.provinsi,
      businessSector: fallbackRecord.businessSector || existingMem.businessSector,
      businessModel: fallbackRecord.businessModel || existingMem.businessModel,
      businessSubSectorCode:
        fallbackRecord.businessSubSectorCode || existingMem.businessSubSectorCode,
      businessSubSectorName:
        fallbackRecord.businessSubSectorName || existingMem.businessSubSectorName,
      registrationSource: fallbackRecord.registrationSource || existingMem.registrationSource,
      platform: fallbackRecord.platform,
      updatedAt: now.toISOString(),
    });
  }

  // Persist durably into Neon PostgreSQL when configured
  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `INSERT INTO publisher_tenant_registrations
          (id, full_name, business_name, email, phone, city, address, village_name, dusun, kecamatan, kabupaten, provinsi, business_sector, business_model, business_sub_sector_code, business_sub_sector_name, registration_source, platform, edition_id, license_status, trial_started_at, trial_ends_at, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21::timestamptz, $22::timestamptz, $23)
         ON CONFLICT (email) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           business_name = EXCLUDED.business_name,
           phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE publisher_tenant_registrations.phone END,
           city = CASE WHEN EXCLUDED.city <> '' THEN EXCLUDED.city ELSE publisher_tenant_registrations.city END,
           address = CASE WHEN EXCLUDED.address <> '' THEN EXCLUDED.address ELSE publisher_tenant_registrations.address END,
           village_name = CASE WHEN EXCLUDED.village_name <> '' THEN EXCLUDED.village_name ELSE publisher_tenant_registrations.village_name END,
           dusun = CASE WHEN EXCLUDED.dusun <> '' THEN EXCLUDED.dusun ELSE publisher_tenant_registrations.dusun END,
           kecamatan = CASE WHEN EXCLUDED.kecamatan <> '' THEN EXCLUDED.kecamatan ELSE publisher_tenant_registrations.kecamatan END,
           kabupaten = CASE WHEN EXCLUDED.kabupaten <> '' THEN EXCLUDED.kabupaten ELSE publisher_tenant_registrations.kabupaten END,
           provinsi = CASE WHEN EXCLUDED.provinsi <> '' THEN EXCLUDED.provinsi ELSE publisher_tenant_registrations.provinsi END,
           business_sector = CASE WHEN EXCLUDED.business_sector <> '' THEN EXCLUDED.business_sector ELSE publisher_tenant_registrations.business_sector END,
           business_model = CASE WHEN EXCLUDED.business_model <> '' THEN EXCLUDED.business_model ELSE publisher_tenant_registrations.business_model END,
           business_sub_sector_code = CASE WHEN EXCLUDED.business_sub_sector_code <> '' THEN EXCLUDED.business_sub_sector_code ELSE publisher_tenant_registrations.business_sub_sector_code END,
           business_sub_sector_name = CASE WHEN EXCLUDED.business_sub_sector_name <> '' THEN EXCLUDED.business_sub_sector_name ELSE publisher_tenant_registrations.business_sub_sector_name END,
           registration_source = CASE WHEN EXCLUDED.registration_source <> '' THEN EXCLUDED.registration_source ELSE publisher_tenant_registrations.registration_source END,
           platform = EXCLUDED.platform,
           password_hash = COALESCE(publisher_tenant_registrations.password_hash, EXCLUDED.password_hash),
           updated_at = now()
         RETURNING *`,
        [
          stableId,
          fallbackRecord.fullName,
          fallbackRecord.businessName,
          email,
          fallbackRecord.phone,
          fallbackRecord.city,
          fallbackRecord.address ?? "",
          fallbackRecord.villageName ?? "",
          fallbackRecord.dusun ?? "",
          fallbackRecord.kecamatan ?? "",
          fallbackRecord.kabupaten ?? "",
          fallbackRecord.provinsi ?? "",
          fallbackRecord.businessSector ?? "",
          fallbackRecord.businessModel ?? "",
          fallbackRecord.businessSubSectorCode ?? "",
          fallbackRecord.businessSubSectorName ?? "",
          fallbackRecord.registrationSource ?? "",
          fallbackRecord.platform,
          fallbackRecord.editionId,
          fallbackRecord.licenseStatus,
          fallbackRecord.trialStartedAt,
          fallbackRecord.trialEndsAt,
          passwordHash,
        ],
      );
      if (res.rows[0]) {
        const saved = mapRow(res.rows[0] as Record<string, unknown>);
        mem.set(email, saved);
        return saved;
      }
    } catch {
      // Fall back safely to memory record if DB call fails transiently
    }
  }

  return mem.get(email) ?? fallbackRecord;
}

export async function listRegisteredTenants(limit = 200): Promise<RegisteredTenantRecord[]> {
  const safeLimit = Math.min(500, Math.max(1, limit));
  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `SELECT * FROM publisher_tenant_registrations ORDER BY created_at DESC LIMIT $1`,
        [safeLimit],
      );
      return res.rows.map((r) => mapRow(r as Record<string, unknown>));
    } catch {
      // Fall back to memory
    }
  }
  return Array.from(getMemoryRegistry().values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, safeLimit);
}

export async function updateRegisteredTenantLicense(input: {
  email?: string;
  tenantId?: string;
  editionId: RegisteredTenantRecord["editionId"];
  licenseStatus: RegisteredTenantRecord["licenseStatus"];
  licenseKey?: string | null;
  trialEndsAt?: string | null;
}): Promise<RegisteredTenantRecord | null> {
  const email = input.email?.trim().toLowerCase();
  const tenantId = input.tenantId?.trim();
  if (!email && !tenantId) return null;

  let normalizedEndsAt: string | null = null;
  if (input.trialEndsAt) {
    const raw = input.trialEndsAt.trim();
    const candidate = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59.000Z` : raw;
    const parsedMs = Date.parse(candidate);
    if (!Number.isNaN(parsedMs)) {
      normalizedEndsAt = new Date(parsedMs).toISOString();
    }
  }

  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `UPDATE publisher_tenant_registrations
            SET edition_id = $1,
                license_status = $2,
                license_key = COALESCE($3, license_key),
                trial_ends_at = COALESCE($4::timestamptz, trial_ends_at),
                updated_at = now()
          WHERE ($5::text IS NOT NULL AND lower(email) = $5::text)
             OR ($6::text IS NOT NULL AND id = $6::text)
          RETURNING *`,
        [
          input.editionId,
          input.licenseStatus,
          input.licenseKey ?? null,
          normalizedEndsAt,
          email ?? null,
          tenantId ?? null,
        ],
      );
      if (res.rows[0]) {
        const updated = mapRow(res.rows[0] as Record<string, unknown>);
        getMemoryRegistry().set(updated.email, updated);
        return updated;
      }
    } catch {
      // Fallback below
    }
  }

  const mem = getMemoryRegistry();
  const found = email
    ? mem.get(email)
    : Array.from(mem.values()).find((t) => t.id === tenantId);
  if (!found) return null;
  const updated: RegisteredTenantRecord = {
    ...found,
    editionId: input.editionId,
    licenseStatus: input.licenseStatus,
    licenseKey: input.licenseKey ?? found.licenseKey,
    trialEndsAt: normalizedEndsAt ?? found.trialEndsAt,
    updatedAt: new Date().toISOString(),
  };
  mem.set(updated.email, updated);
  return updated;
}

export async function updateRegisteredTenantPassword(
  emailRaw: string,
  newPassword: string,
): Promise<boolean> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || newPassword.length < 8) return false;
  const hash = hashTenantPassword(newPassword);
  getMemoryPasswordRegistry().set(email, hash);

  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `UPDATE publisher_tenant_registrations
            SET password_hash = $2, updated_at = now()
          WHERE lower(email) = $1
          RETURNING id`,
        [email, hash],
      );
      return (res.rowCount ?? 0) > 0;
    } catch {
      return false;
    }
  }
  return getMemoryRegistry().has(email);
}

/**
 * Verifies a returning commercial user's email & password durably against Neon PostgreSQL
 * (`publisher_tenant_registrations`) so signing back in after Sign Out works across all
 * devices (Android APK, mobile browser, desktop, or after cache clear).
 */
export async function authenticateRegisteredTenant(
  emailRaw: string,
  password: string,
): Promise<{ ok: boolean; tenant?: RegisteredTenantRecord; error?: string }> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    return { ok: false, error: "Masukkan email dan kata sandi Anda." };
  }

  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `SELECT * FROM publisher_tenant_registrations WHERE lower(email) = $1 LIMIT 1`,
        [email],
      );
      const row = res.rows[0] as Record<string, unknown> | undefined;
      if (row) {
        const storedHash = row.password_hash ? String(row.password_hash) : "";
        if (storedHash) {
          if (!verifyTenantPassword(password, storedHash)) {
            return {
              ok: false,
              error: "Kata sandi tidak cocok untuk email ini. Klik 'Lupa Sandi' untuk mereset.",
            };
          }
          // Transparently upgrade legacy lower-iteration hashes to OWASP 210,000-iteration PBKDF2-SHA256
          if (needsPasswordHashUpgrade(storedHash)) {
            const upgradedHash = hashTenantPassword(password);
            await pool
              .query(
                `UPDATE publisher_tenant_registrations SET password_hash = $2, updated_at = now() WHERE lower(email) = $1`,
                [email, upgradedHash],
              )
              .catch(() => undefined);
            getMemoryPasswordRegistry().set(email, upgradedHash);
          }
        } else {
          // Possession of an email address is not proof of ownership. Legacy
          // accounts without a password must complete verified recovery first.
          return { ok: false, error: "Akun belum memiliki kata sandi. Gunakan pemulihan akun melalui email." };
        }
        const tenant = mapRow(row);
        getMemoryRegistry().set(email, tenant);
        return { ok: true, tenant };
      }
      // Perform constant-time dummy KDF work on the authoritative DB backend to neutralize
      // timing-based email enumeration without consuming Cloudflare Edge Worker CPU budget.
      try {
        pbkdf2Sync(password, DUMMY_TIMING_SALT, PBKDF2_ITERATIONS, 32, "sha256");
      } catch {
        // Non-fatal on constrained edge runtimes
      }
      return { ok: false, error: "Email belum terdaftar di server." };
    } catch {
      if (process.env.NODE_ENV === "production") return { ok: false, error: "Layanan autentikasi sementara tidak tersedia." };
    }
  } else if (process.env.NODE_ENV === "production" && isDatabaseConfigured()) {
    return { ok: false, error: "Layanan autentikasi sementara tidak tersedia." };
  }

  if (dbReady || (process.env.NODE_ENV === "production" && isDatabaseConfigured())) {
    // The database is authoritative. Never fall back to per-instance memory,
    // which can still hold accounts deleted on another instance.
    return { ok: false, error: "Email atau kata sandi tidak valid." };
  }
  const memTenant = getMemoryRegistry().get(email);
  if (!memTenant) {
    return { ok: false, error: "Email belum terdaftar di server." };
  }
  const memHash = getMemoryPasswordRegistry().get(email);
  if (!memHash) return { ok: false, error: "Akun belum memiliki kata sandi. Gunakan pemulihan akun melalui email." };
  if (memHash) {
    if (!verifyTenantPassword(password, memHash)) {
      return { ok: false, error: "Kata sandi tidak cocok. Klik 'Lupa Sandi' untuk mereset." };
    }
    if (needsPasswordHashUpgrade(memHash)) {
      getMemoryPasswordRegistry().set(email, hashTenantPassword(password));
    }
  }
  return { ok: true, tenant: memTenant };
}

export async function findRegisteredTenantByEmail(
  emailRaw: string,
): Promise<RegisteredTenantRecord | null> {
  const email = emailRaw.trim().toLowerCase();
  if (!email) return null;
  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `SELECT * FROM publisher_tenant_registrations WHERE lower(email) = $1 LIMIT 1`,
        [email],
      );
      if (res.rows[0]) {
        const mapped = mapRow(res.rows[0] as Record<string, unknown>);
        getMemoryRegistry().set(email, mapped);
        return mapped;
      }
      return null;
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
    }
  } else if (process.env.NODE_ENV === "production" && isDatabaseConfigured()) {
    throw new Error("Database akun tidak tersedia.");
  }
  return getMemoryRegistry().get(email) ?? null;
}

/**
 * Updates a customer's business profile inside `publisher_tenant_registrations`
 * and returns both the previous snapshot and the updated tenant record so
 * Publisher HQ receives an exact field-by-field diff.
 */
export async function updateRegisteredTenantProfile(input: {
  email: string;
  businessName?: string;
  fullName?: string;
  phone?: string;
  city?: string;
  villageName?: string;
  dusun?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  businessSector?: string;
  businessModel?: string;
  businessSubSectorCode?: string;
  businessSubSectorName?: string;
  npwp?: string;
  address?: string;
  tagline?: string;
  customDomain?: string;
}): Promise<{ previous: RegisteredTenantRecord | null; updated: RegisteredTenantRecord }> {
  const email = input.email.trim().toLowerCase();
  const previous = await findRegisteredTenantByEmail(email);
  const nowIso = new Date().toISOString();
  const stableId =
    previous?.id ||
    `ten-live-${createHash("sha256").update(email).digest("hex").slice(0, 12)}`;

  const nextKabupaten =
    input.kabupaten !== undefined
      ? input.kabupaten.trim().slice(0, 100)
      : (previous?.kabupaten ?? "");
  const nextCity =
    input.city !== undefined
      ? (input.city.trim() || nextKabupaten || "Indonesia").slice(0, 80)
      : nextKabupaten || (previous?.city ?? "Indonesia");

  const nextRecord: RegisteredTenantRecord = {
    id: stableId,
    fullName: (input.fullName?.trim() || previous?.fullName || input.businessName?.trim() || email).slice(0, 140),
    businessName: (input.businessName?.trim() || previous?.businessName || email).slice(0, 160),
    email,
    phone: input.phone !== undefined ? input.phone.trim().slice(0, 40) : (previous?.phone ?? ""),
    city: nextCity,
    villageName:
      input.villageName !== undefined
        ? input.villageName.trim().slice(0, 120)
        : (previous?.villageName ?? ""),
    dusun:
      input.dusun !== undefined ? input.dusun.trim().slice(0, 120) : (previous?.dusun ?? ""),
    kecamatan:
      input.kecamatan !== undefined
        ? input.kecamatan.trim().slice(0, 100)
        : (previous?.kecamatan ?? ""),
    kabupaten: nextKabupaten || nextCity,
    provinsi:
      input.provinsi !== undefined
        ? input.provinsi.trim().slice(0, 100)
        : (previous?.provinsi ?? ""),
    businessSector:
      input.businessSector !== undefined
        ? input.businessSector.trim().slice(0, 40)
        : (previous?.businessSector ?? ""),
    businessModel:
      input.businessModel !== undefined
        ? input.businessModel.trim().slice(0, 60)
        : (previous?.businessModel ?? ""),
    businessSubSectorCode:
      input.businessSubSectorCode !== undefined
        ? input.businessSubSectorCode.trim().slice(0, 40)
        : (previous?.businessSubSectorCode ?? ""),
    businessSubSectorName:
      input.businessSubSectorName !== undefined
        ? input.businessSubSectorName.trim().slice(0, 160)
        : (previous?.businessSubSectorName ?? ""),
    registrationSource: previous?.registrationSource ?? "",
    npwp: input.npwp !== undefined ? input.npwp.trim().slice(0, 40) : (previous?.npwp ?? ""),
    address: input.address !== undefined ? input.address.trim().slice(0, 260) : (previous?.address ?? ""),
    tagline: input.tagline !== undefined ? input.tagline.trim().slice(0, 160) : (previous?.tagline ?? ""),
    customDomain: input.customDomain !== undefined ? input.customDomain.trim().slice(0, 160) : (previous?.customDomain ?? ""),
    platform: previous?.platform ?? "web",
    editionId: previous?.editionId ?? "starter",
    licenseStatus: previous?.licenseStatus ?? "free_umkm",
    trialStartedAt: previous?.trialStartedAt ?? nowIso,
    trialEndsAt: previous?.trialEndsAt ?? "2099-12-31T23:59:59.000Z",
    licenseKey: previous?.licenseKey ?? null,
    createdAt: previous?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  getMemoryRegistry().set(email, nextRecord);

  const dbReady = await ensureRegistrationTable();
  if (dbReady) {
    try {
      const pool = getDbPool();
      const res = await pool.query(
        `INSERT INTO publisher_tenant_registrations
          (id, full_name, business_name, email, phone, city, village_name, dusun, kecamatan, kabupaten, provinsi, business_sector, business_model, business_sub_sector_code, business_sub_sector_name, npwp, address, tagline, custom_domain, platform, edition_id, license_status, trial_started_at, trial_ends_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23::timestamptz, $24::timestamptz)
         ON CONFLICT (email) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           business_name = EXCLUDED.business_name,
           phone = EXCLUDED.phone,
           city = EXCLUDED.city,
           village_name = EXCLUDED.village_name,
           dusun = EXCLUDED.dusun,
           kecamatan = EXCLUDED.kecamatan,
           kabupaten = EXCLUDED.kabupaten,
           provinsi = EXCLUDED.provinsi,
           business_sector = EXCLUDED.business_sector,
           business_model = CASE WHEN EXCLUDED.business_model <> '' THEN EXCLUDED.business_model ELSE publisher_tenant_registrations.business_model END,
           business_sub_sector_code = CASE WHEN EXCLUDED.business_sub_sector_code <> '' THEN EXCLUDED.business_sub_sector_code ELSE publisher_tenant_registrations.business_sub_sector_code END,
           business_sub_sector_name = CASE WHEN EXCLUDED.business_sub_sector_name <> '' THEN EXCLUDED.business_sub_sector_name ELSE publisher_tenant_registrations.business_sub_sector_name END,
           npwp = EXCLUDED.npwp,
           address = EXCLUDED.address,
           tagline = EXCLUDED.tagline,
           custom_domain = EXCLUDED.custom_domain,
           updated_at = now()
         RETURNING *`,
        [
          nextRecord.id,
          nextRecord.fullName,
          nextRecord.businessName,
          nextRecord.email,
          nextRecord.phone,
          nextRecord.city,
          nextRecord.villageName ?? "",
          nextRecord.dusun ?? "",
          nextRecord.kecamatan ?? "",
          nextRecord.kabupaten ?? "",
          nextRecord.provinsi ?? "",
          nextRecord.businessSector ?? "",
          nextRecord.businessModel ?? "",
          nextRecord.businessSubSectorCode ?? "",
          nextRecord.businessSubSectorName ?? "",
          nextRecord.npwp ?? "",
          nextRecord.address ?? "",
          nextRecord.tagline ?? "",
          nextRecord.customDomain ?? "",
          nextRecord.platform,
          nextRecord.editionId,
          nextRecord.licenseStatus,
          nextRecord.trialStartedAt,
          nextRecord.trialEndsAt,
        ],
      );
      if (res.rows[0]) {
        const saved = mapRow(res.rows[0] as Record<string, unknown>);
        getMemoryRegistry().set(email, saved);
        return { previous, updated: saved };
      }
    } catch {
      // Fallback already persisted in memory
    }
  }

  return { previous, updated: nextRecord };
}

/**
 * Permanently deletes a registered tenant from Neon PostgreSQL & memory caches
 * (called by Publisher HQ M03 Master Data DELETE so removed tenants NEVER reappear on live sync).
 */
export async function deleteRegisteredTenant(input: {
  tenantId?: string;
  email?: string;
}): Promise<{ deleted: boolean; deletedId?: string; deletedEmail?: string }> {
  const cleanEmail = input.email?.trim().toLowerCase() || "";
  const cleanId = input.tenantId?.trim() || "";
  if (!cleanEmail && !cleanId) return { deleted: false };

  let deleted = false;
  let deletedId = cleanId || undefined;
  let deletedEmail = cleanEmail || undefined;

  // 1. Remove from in-memory caches immediately
  const mem = getMemoryRegistry();
  const pwMap = getMemoryPasswordRegistry();
  for (const [key, item] of Array.from(mem.entries())) {
    if ((cleanEmail && key === cleanEmail) || (cleanId && item.id === cleanId)) {
      deleted = true;
      deletedId = deletedId || item.id;
      deletedEmail = deletedEmail || key;
      mem.delete(key);
      pwMap.delete(key);
    }
  }

  // 2. Delete durably from Neon PostgreSQL (registrations + industry provisions)
  if (isDatabaseConfigured()) {
    try {
      await ensureRegistrationTable();
      const pool = getDbPool();
      const res = cleanEmail
        ? await pool.query(
            `DELETE FROM publisher_tenant_registrations
             WHERE LOWER(email) = $1 OR ($2 <> '' AND id = $2)
             RETURNING id, email`,
            [cleanEmail, cleanId],
          )
        : await pool.query(
            `DELETE FROM publisher_tenant_registrations
             WHERE id = $1
             RETURNING id, email`,
            [cleanId],
          );
      if (res.rows[0]) {
        deleted = true;
        deletedId = String(res.rows[0].id);
        deletedEmail = String(res.rows[0].email).toLowerCase();
        mem.delete(deletedEmail);
        pwMap.delete(deletedEmail);
      }

      // Clean up any provisioned industry packs tied to the deleted tenant (non-fatal if table absent)
      try {
        await pool.query(
          `DELETE FROM publisher_industry_provisions
           WHERE ($1 <> '' AND tenant_id = $1) OR ($2 <> '' AND LOWER(tenant_email) = $2)`,
          [deletedId ?? "", deletedEmail ?? ""],
        );
      } catch {
        // Table may not exist yet — safe to ignore
      }
    } catch (error) {
      // A failed durable delete must never look successful: the account would
      // remain able to sign in from the authoritative database.
      throw error instanceof Error ? error : new Error("Penghapusan akun gagal.");
    }
  }

  return { deleted, deletedId, deletedEmail };
}

/**
 * Stateless commercial cookies stay cryptographically valid after an account is
 * deleted, so stateful endpoints must confirm the account still exists and still
 * belongs to the same tenant. Throws on authoritative-store failure in production.
 */
export async function isCommercialSessionAccountActive(session: {
  email: string;
  tenantId: string;
}): Promise<boolean> {
  if (!isDatabaseConfigured()) return true; // enforced by the federated backend
  const tenant = await findRegisteredTenantByEmail(session.email);
  return Boolean(tenant && tenant.id === session.tenantId);
}
