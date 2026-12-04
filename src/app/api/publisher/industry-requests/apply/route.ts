import { NextResponse } from "next/server";
import { z } from "zod";
import { getDbPool, isDatabaseConfigured } from "@/lib/db";
import { verifyPublisherSyncSecret } from "@/lib/publisher-sync";
import { ProvisionPayloadSchema } from "@/lib/industry-provision-schema";
import { getSubSectorByCode } from "@/lib/industry-subsectors";
import { mapBusinessModelToVillageSector } from "@/lib/village-sector-map";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ changeId: z.string().min(3).max(120), record: ProvisionPayloadSchema });
class Conflict extends Error {}

// The same per-account advisory lock is acquired by request submissions and
// ordinary provisioning writes. All checks and both writes share one transaction.
export async function POST(request: Request) {
  if (!verifyPublisherSyncSecret(request)) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  if (!isDatabaseConfigured()) return NextResponse.json({ ok: false, error: "Database tidak tersedia." }, { status: 503 });
  const { changeId, record } = parsed.data;
  const email = record.tenantEmail?.trim().toLowerCase();
  if (!email || record.id !== `request-${changeId}`) return NextResponse.json({ ok: false, error: "Identitas provisioning tidak valid." }, { status: 400 });
  let client;
  try {
    client = await getDbPool().connect();
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [email]);
    const account = await client.query("SELECT id, email, edition_id, license_status, license_key FROM publisher_tenant_registrations WHERE lower(email) = $1 FOR UPDATE", [email]);
    const tenant = account.rows[0];
    if (!tenant || tenant.id !== record.tenantId || tenant.license_status !== "active" || !tenant.license_key || tenant.license_key !== record.licenseKey || tenant.edition_id !== record.editionId) throw new Conflict("Lisensi atau identitas pelanggan tidak cocok.");
    const latest = await client.query(`SELECT id, tenant_id, changed_fields FROM publisher_tenant_change_logs
      WHERE lower(tenant_email) = $1 AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(changed_fields) AS f
        WHERE f->>'field' = 'tagline' AND f->>'after' LIKE 'Pengajuan Bidang Usaha:%'
      ) ORDER BY created_at DESC, id DESC LIMIT 1`, [email]);
    const change = latest.rows[0];
    if (!change || change.id !== changeId || change.tenant_id !== tenant.id) throw new Conflict("Pengajuan tidak ditemukan atau sudah digantikan pengajuan lebih baru.");
    const fields = change.changed_fields as Array<{ field?: string; after?: string }>;
    const text = fields.find((f) => f.field === "tagline" && f.after?.startsWith("Pengajuan Bidang Usaha:"))?.after || "";
    const code = text.match(/\[([^\]]+)\]/)?.[1];
    const sub = getSubSectorByCode(code);
    if (!sub || record.subSectorCode !== sub.code || record.templateCode !== sub.parentTemplateCode || record.modelId !== sub.parentModelId) throw new Conflict("Template tidak cocok dengan pengajuan resmi.");
    const old = await client.query("SELECT payload_json FROM publisher_industry_provisions WHERE lower(tenant_email) = $1 ORDER BY updated_at DESC, id DESC LIMIT 1", [email]);
    const prior = old.rows[0]?.payload_json;
    if (!prior || prior.tenantId !== tenant.id || prior.tenantEmail?.toLowerCase() !== email || prior.licenseKey !== tenant.license_key || prior.editionId !== tenant.edition_id || prior.paymentStatus !== "verified_paid") throw new Conflict("Provisioning berbayar sebelumnya tidak cocok.");
    if (prior.id !== record.id) {
      const normalized = { ...record, tenantEmail: email, provisionedAt: new Date().toISOString() };
      await client.query(`INSERT INTO publisher_industry_provisions
        (id, tenant_id, tenant_email, company_name, template_id, template_code, template_name, model_id, edition_id, payment_status, payment_ref, license_key, payload_json, provisioned_by, provisioned_at, updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15::timestamptz,clock_timestamp())
        ON CONFLICT (id) DO NOTHING`, [normalized.id, normalized.tenantId, email, normalized.companyName ?? null, normalized.templateId, normalized.templateCode, normalized.templateName, normalized.modelId, normalized.editionId, normalized.paymentStatus, normalized.paymentRef ?? null, normalized.licenseKey ?? null, JSON.stringify(normalized), normalized.provisionedBy, normalized.provisionedAt]);
      const verify = await client.query("SELECT id, payload_json FROM publisher_industry_provisions WHERE lower(tenant_email) = $1 ORDER BY updated_at DESC, id DESC LIMIT 1", [email]);
      if (verify.rows[0]?.id !== normalized.id || verify.rows[0]?.payload_json?.subSectorCode !== sub.code) throw new Conflict("Provisioning belum dapat diverifikasi.");
    } else if (prior.subSectorCode !== sub.code) throw new Conflict("Provisioning sebelumnya tidak cocok.");
    // The activated sub-sector is the tenant's official business sector too. Persist it in the
    // same transaction so the profile the customer reloads (and HQ master data) match the pack.
    const profileUpdate = await client.query(
      `UPDATE publisher_tenant_registrations
         SET business_model = $2, business_sector = $3, business_sub_sector_code = $4, business_sub_sector_name = $5, updated_at = now()
       WHERE id = $1`,
      [tenant.id, sub.parentModelId, mapBusinessModelToVillageSector(sub.parentModelId, sub.code), sub.code, sub.name],
    );
    if (profileUpdate.rowCount !== 1) throw new Conflict("Profil usaha tidak dapat diperbarui. Aktivasi dibatalkan.");
    await client.query("UPDATE publisher_tenant_change_logs SET review_status='synced_to_crm', reviewed_by='Publisher HQ', reviewed_at=clock_timestamp(), reviewer_note=$2 WHERE id=$1", [changeId, `Aktivasi ${sub.code} tersimpan dan terverifikasi di WACRM.`]);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, code: sub.code }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json({ ok: false, error: error instanceof Conflict ? error.message : "Aktivasi belum terkonfirmasi. Coba lagi." }, { status: error instanceof Conflict ? 409 : 503, headers: { "Cache-Control": "no-store" } });
  } finally { client?.release(); }
}
