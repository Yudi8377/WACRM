import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  handleAutonomousLicenseChanged,
  handleAutonomousTenantRegistered,
} from "@/lib/publisher-autonomous-engine";
import { WACRM_APP_URL } from "../../../lib/public-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REMOTE_TENANT_LIMIT = 1000;

export interface LiveRegisteredTenant {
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

const globalHub = globalThis as unknown as {
  __publisherLiveTenants?: Map<string, LiveRegisteredTenant>;
};

function getLiveCache(): Map<string, LiveRegisteredTenant> {
  if (!globalHub.__publisherLiveTenants) {
    globalHub.__publisherLiveTenants = new Map();
  }
  return globalHub.__publisherLiveTenants;
}

function getSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") return configured && configured !== insecureDefault ? configured : "";
  return configured || insecureDefault;
}

function getClientApiBaseUrl(): string {
  return (
    process.env.WACRM_CLIENT_API_URL?.trim() ||
    WACRM_APP_URL
  ).replace(/\/$/, "");
}

function verifySecret(request: Request): boolean {
  const expected = getSyncSecret();
  const provided = request.headers.get("x-publisher-sync-secret")?.trim() || "";
  if (!expected || !provided) return false;
  const h1 = createHash("sha256").update(expected).digest();
  const h2 = createHash("sha256").update(provided).digest();
  return timingSafeEqual(h1, h2);
}

const pushSchema = z.object({
  tenant: z.object({
    id: z.string().min(3).max(120),
    fullName: z.string().min(1).max(160),
    businessName: z.string().min(1).max(160),
    email: z.string().email().max(160),
    phone: z.string().max(40).default(""),
    city: z.string().max(80).default("Indonesia"),
    villageName: z.string().max(120).optional(),
    dusun: z.string().max(120).optional(),
    kecamatan: z.string().max(120).optional(),
    kabupaten: z.string().max(120).optional(),
    provinsi: z.string().max(120).optional(),
    businessSector: z.string().max(60).optional(),
    businessModel: z.string().max(60).optional(),
    businessSubSectorCode: z.string().max(40).optional(),
    businessSubSectorName: z.string().max(160).optional(),
    registrationSource: z.string().max(60).optional(),
    npwp: z.string().max(40).optional(),
    address: z.string().max(300).optional(),
    tagline: z.string().max(160).optional(),
    customDomain: z.string().max(160).optional(),
    platform: z.enum(["web", "android"]).default("web"),
    editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]).default("starter"),
    licenseStatus: z
      .enum(["free_umkm", "trial", "active", "grace_period", "expired", "suspended"])
      .default("free_umkm"),
    trialStartedAt: z.string(),
    trialEndsAt: z.string(),
    licenseKey: z.string().nullable().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
});

const patchSchema = z.object({
  email: z.string().email().optional(),
  tenantId: z.string().min(3).max(120).optional(),
  editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]),
  licenseStatus: z.enum(["free_umkm", "trial", "active", "grace_period", "expired", "suspended"]),
  licenseKey: z.string().max(100).optional().nullable(),
  trialEndsAt: z.string().min(8).max(40).optional().nullable(),
});

/**
 * GET /api/tenants
 * Pulls live newly-registered users from WACRM Client App (Neon PostgreSQL)
 * and merges with any webhook-pushed tenants in memory.
 */
export async function GET() {
  const cache = getLiveCache();
  let remoteReachable = false;
  let remoteError: string | null = null;
  let remoteCount = 0;
  const clientUrl = getClientApiBaseUrl();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${clientUrl}/api/publisher/tenants`, {
      method: "GET",
      headers: {
        "x-publisher-sync-secret": getSyncSecret(),
      },
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const payload = (await res.json()) as { ok?: boolean; tenants?: LiveRegisteredTenant[] };
      if (Array.isArray(payload.tenants)) {
        remoteReachable = true;
        // WACRM is the authority: replace, don't merge. Merging kept accounts that were
        // deleted in WACRM (or on another instance) alive in this cache indefinitely.
        cache.clear();
        for (const t of payload.tenants) {
          cache.set(t.email.toLowerCase(), t);
        }
        remoteCount = payload.tenants.length;
      }
    } else {
      remoteError = `Remote HTTP ${res.status}`;
    }
  } catch (err) {
    remoteError = err instanceof Error ? err.message : "Remote unreachable";
  }

  const tenants = Array.from(cache.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  return NextResponse.json({
    ok: true,
    remoteReachable,
    remoteUrl: clientUrl,
    remoteError,
    // The list is complete only when WACRM answered below its page limit; clients must
    // not prune tenants from a truncated list.
    complete: remoteReachable && remoteCount < REMOTE_TENANT_LIMIT,
    syncedAt: new Date().toISOString(),
    count: tenants.length,
    tenants,
  });
}

/**
 * POST /api/tenants
 * Authenticated webhook endpoint receiving real-time new user registrations from WACRM.
 */
export async function POST(request: Request) {
  if (!verifySecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized sync webhook." },
      { status: 401 },
    );
  }
  const body = await request.json().catch(() => null);
  const parsed = pushSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload tenant tidak valid." },
      { status: 400 },
    );
  }
  const t: LiveRegisteredTenant = {
    ...parsed.data.tenant,
    licenseKey: parsed.data.tenant.licenseKey ?? null,
  };
  getLiveCache().set(t.email.toLowerCase(), t);

  // Autonomous Multi-Agent AI (AI Onboarding): immediately welcome new WACRM registrant via WhatsApp
  const autonomousWelcome = await handleAutonomousTenantRegistered(t).catch(() => null);

  return NextResponse.json(
    { ok: true, tenant: t, autonomousWhatsapp: autonomousWelcome },
    { status: 201 },
  );
}

/**
 * PATCH /api/tenants
 * Syncs newly issued License Keys & upgraded editions from Publisher HQ back to WACRM Neon DB.
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Payload update lisensi tidak valid." }, { status: 400 });
  }

  const clientUrl = getClientApiBaseUrl();
  // Optimistically keep local in-memory cache synchronized too
  const cache = getLiveCache();
  const cachedKey = parsed.data.email?.toLowerCase();
  const cachedEntry = cachedKey
    ? cache.get(cachedKey)
    : Array.from(cache.values()).find((item) => item.id === parsed.data.tenantId);
  if (cachedEntry) {
    const normalizedEnds = parsed.data.trialEndsAt
      ? /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.trialEndsAt.trim())
        ? `${parsed.data.trialEndsAt.trim()}T23:59:59.000Z`
        : parsed.data.trialEndsAt.trim()
      : cachedEntry.trialEndsAt;
    cache.set(cachedEntry.email.toLowerCase(), {
      ...cachedEntry,
      editionId: parsed.data.editionId,
      licenseStatus: parsed.data.licenseStatus,
      licenseKey: parsed.data.licenseKey ?? cachedEntry.licenseKey,
      trialEndsAt: normalizedEnds,
      updatedAt: new Date().toISOString(),
    });
  }

  try {
    const res = await fetch(`${clientUrl}/api/publisher/tenants`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify(parsed.data),
    });
    const data = await res.json().catch(() => ({}));

    // Autonomous Multi-Agent AI (AI Retention): immediately notify client's WhatsApp about license/expiry update
    const autonomousWhatsapp = res.ok
      ? await handleAutonomousLicenseChanged({
          tenantId: parsed.data.tenantId || cachedEntry?.id,
          email: parsed.data.email || cachedEntry?.email,
          clientName: cachedEntry?.fullName,
          companyName: cachedEntry?.businessName,
          whatsapp: cachedEntry?.phone,
          editionId: parsed.data.editionId,
          licenseStatus: parsed.data.licenseStatus,
          licenseKey: parsed.data.licenseKey ?? cachedEntry?.licenseKey ?? null,
          expiresAt: parsed.data.trialEndsAt ?? cachedEntry?.trialEndsAt ?? null,
        }).catch(() => null)
      : null;

    return NextResponse.json(
      { ok: res.ok, remote: data, autonomousWhatsapp },
      { status: res.ok ? 200 : res.status },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal sinkron ke server WACRM." }, { status: 502 });
  }
}

/**
 * DELETE /api/tenants
 * Permanently removes a tenant from Publisher HQ's live cache AND Neon PostgreSQL
 * so deleted tenants never resurrect on background polling.
 */
export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string;
    id?: string;
    email?: string;
  } | null;

  const tenantId =
    url.searchParams.get("tenantId")?.trim() ||
    url.searchParams.get("id")?.trim() ||
    body?.tenantId?.trim() ||
    body?.id?.trim() ||
    "";
  const email =
    url.searchParams.get("email")?.trim().toLowerCase() ||
    body?.email?.trim().toLowerCase() ||
    "";

  if (!tenantId && !email) {
    return NextResponse.json(
      { ok: false, error: "Sertakan tenantId atau email untuk menghapus tenant." },
      { status: 400 },
    );
  }

  // 1. Immediately evict from in-memory live cache
  const cache = getLiveCache();
  for (const [key, item] of Array.from(cache.entries())) {
    if ((email && key === email) || (tenantId && item.id === tenantId)) {
      cache.delete(key);
    }
  }

  // 2. Delete durably in Neon PostgreSQL via main WACRM backend
  const clientUrl = getClientApiBaseUrl();
  try {
    const qs = new URLSearchParams();
    if (tenantId) qs.set("tenantId", tenantId);
    if (email) qs.set("email", email);
    const res = await fetch(`${clientUrl}/api/publisher/tenants?${qs.toString()}`, {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({ tenantId: tenantId || undefined, email: email || undefined }),
      signal: AbortSignal.timeout(7000),
    });
    const remote = (await res.json().catch(() => null)) as { ok?: boolean; deleted?: boolean } | null;
    if (!res.ok || remote?.ok !== true) {
      // Never report a permanent deletion that the authoritative WACRM database did not confirm.
      return NextResponse.json(
        { ok: false, remoteDeleted: false, error: "Penghapusan di server WACRM belum dikonfirmasi. Akun belum dihapus permanen; coba ulang." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ ok: true, remoteDeleted: true, remote }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { ok: false, remoteDeleted: false, error: "Server WACRM tidak terjangkau. Akun belum dihapus permanen; coba ulang." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
