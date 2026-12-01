import type { ProvisionedIndustryPack } from "@/lib/business-context-engine";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";

const globalProvisionStore = globalThis as unknown as {
  __wacrmIndustryProvisions?: Map<string, ProvisionedIndustryPack>;
  __wacrmIndustryProvisionTableReady?: boolean;
};

function getMemoryProvisionStore(): Map<string, ProvisionedIndustryPack> {
  if (!globalProvisionStore.__wacrmIndustryProvisions) {
    globalProvisionStore.__wacrmIndustryProvisions = new Map();
  }
  return globalProvisionStore.__wacrmIndustryProvisions;
}

export function resetMemoryIndustryProvisionsForTest(): void {
  globalProvisionStore.__wacrmIndustryProvisions?.clear();
}

async function ensureProvisionTable(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (globalProvisionStore.__wacrmIndustryProvisionTableReady) return true;
  try {
    const pool = getDbPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS publisher_industry_provisions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        tenant_email TEXT,
        company_name TEXT,
        template_id TEXT NOT NULL,
        template_code TEXT NOT NULL,
        template_name TEXT NOT NULL,
        model_id TEXT NOT NULL,
        edition_id TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'verified_paid',
        payment_ref TEXT,
        license_key TEXT,
        payload_json JSONB NOT NULL,
        provisioned_by TEXT NOT NULL,
        provisioned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_pub_ind_prov_tenant ON publisher_industry_provisions (tenant_id);
      CREATE INDEX IF NOT EXISTS idx_pub_ind_prov_email ON publisher_industry_provisions (LOWER(tenant_email));
      CREATE INDEX IF NOT EXISTS idx_pub_ind_prov_license ON publisher_industry_provisions (license_key);
    `);
    globalProvisionStore.__wacrmIndustryProvisionTableReady = true;
    return true;
  } catch {
    return false;
  }
}

export async function upsertIndustryProvision(
  pack: ProvisionedIndustryPack,
): Promise<ProvisionedIndustryPack> {
  const normalized: ProvisionedIndustryPack = {
    ...pack,
    tenantEmail: pack.tenantEmail?.trim().toLowerCase() || undefined,
    provisionedAt: pack.provisionedAt || new Date().toISOString(),
  };

  const dbReady = await ensureProvisionTable();
  if (!dbReady && process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan provisioning tidak tersedia.");
  }
  if (dbReady) {
    try {
      const pool = getDbPool();
      await pool.query(
        `INSERT INTO publisher_industry_provisions (
           id, tenant_id, tenant_email, company_name, template_id, template_code,
           template_name, model_id, edition_id, payment_status, payment_ref,
           license_key, payload_json, provisioned_by, provisioned_at, updated_at
         ) SELECT
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15::timestamptz,clock_timestamp()
         FROM (SELECT pg_advisory_xact_lock(hashtextextended(COALESCE($3::text, $2::text), 0))) AS tenant_lock
         ON CONFLICT (id) DO UPDATE SET
           tenant_id = EXCLUDED.tenant_id,
           tenant_email = EXCLUDED.tenant_email,
           company_name = EXCLUDED.company_name,
           template_id = EXCLUDED.template_id,
           template_code = EXCLUDED.template_code,
           template_name = EXCLUDED.template_name,
           model_id = EXCLUDED.model_id,
           edition_id = EXCLUDED.edition_id,
           payment_status = EXCLUDED.payment_status,
           payment_ref = EXCLUDED.payment_ref,
           license_key = EXCLUDED.license_key,
           payload_json = EXCLUDED.payload_json,
           provisioned_by = EXCLUDED.provisioned_by,
           provisioned_at = EXCLUDED.provisioned_at,
           updated_at = clock_timestamp()`,
        [
          normalized.id,
          normalized.tenantId,
          normalized.tenantEmail ?? null,
          normalized.companyName ?? null,
          normalized.templateId,
          normalized.templateCode,
          normalized.templateName,
          normalized.modelId,
          normalized.editionId,
          normalized.paymentStatus,
          normalized.paymentRef ?? null,
          normalized.licenseKey ?? null,
          JSON.stringify(normalized),
          normalized.provisionedBy,
          normalized.provisionedAt,
        ],
      );
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
      // Development-only memory fallback.
    }
  }

  getMemoryProvisionStore().set(normalized.id, normalized);
  return normalized;
}

export async function findIndustryProvisionForTenant(query: {
  tenantId?: string | null;
  email?: string | null;
  licenseKey?: string | null;
}): Promise<ProvisionedIndustryPack | null> {
  const cleanTenant = query.tenantId?.trim() || null;
  const cleanEmail = query.email?.trim().toLowerCase() || null;
  const cleanLicense = query.licenseKey?.trim() || null;

  if (!cleanTenant && !cleanEmail && !cleanLicense) return null;

  if (await ensureProvisionTable()) {
    try {
      const pool = getDbPool();
      const res = await pool.query<{ payload_json: ProvisionedIndustryPack }>(
        `SELECT payload_json
         FROM publisher_industry_provisions
         WHERE ($1::text IS NULL OR license_key = $1)
           AND ($2::text IS NULL OR LOWER(tenant_email) = $2)
           AND ($3::text IS NULL OR tenant_id = $3)
         ORDER BY updated_at DESC
         LIMIT 1`,
        [cleanLicense, cleanEmail, cleanTenant],
      );
      return res.rows[0]?.payload_json ?? null;
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan provisioning tidak tersedia.");
  }

  const all = Array.from(getMemoryProvisionStore().values()).sort((a, b) =>
    b.provisionedAt.localeCompare(a.provisionedAt),
  );
  return (
    all.find(
      (p) =>
        (!cleanLicense || p.licenseKey === cleanLicense) &&
        (!cleanEmail || p.tenantEmail?.toLowerCase() === cleanEmail) &&
        (!cleanTenant || p.tenantId === cleanTenant),
    ) ?? null
  );
}

export async function listAllIndustryProvisions(limit = 200): Promise<ProvisionedIndustryPack[]> {
  if (await ensureProvisionTable()) {
    try {
      const pool = getDbPool();
      const res = await pool.query<{ payload_json: ProvisionedIndustryPack }>(
        `SELECT payload_json
         FROM publisher_industry_provisions
         ORDER BY updated_at DESC
         LIMIT $1`,
        [Math.min(500, Math.max(1, limit))],
      );
      return res.rows.map((r) => r.payload_json);
    } catch (error) {
      if (process.env.NODE_ENV === "production") throw error;
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan provisioning tidak tersedia.");
  }
  return Array.from(getMemoryProvisionStore().values())
    .sort((a, b) => b.provisionedAt.localeCompare(a.provisionedAt))
    .slice(0, limit);
}
