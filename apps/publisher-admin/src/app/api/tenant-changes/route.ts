import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { CustomerChangeLogRecord } from "@/lib/tenant-change-engine";
import { handleAutonomousCustomerDataChanged } from "@/lib/publisher-autonomous-engine";
import { activateIndustryRequest, AUTONOMOUS_INDUSTRY_ACTOR } from "@/lib/industry-request-activation";
import { getRequestedIndustryCode } from "@/lib/tenant-change-engine";
import { WACRM_APP_URL } from "../../../lib/public-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalChangeHub = globalThis as unknown as {
  __publisherCustomerChangesCache?: Map<string, CustomerChangeLogRecord>;
};

function getCache(): Map<string, CustomerChangeLogRecord> {
  if (!globalChangeHub.__publisherCustomerChangesCache) {
    globalChangeHub.__publisherCustomerChangesCache = new Map();
  }
  return globalChangeHub.__publisherCustomerChangesCache;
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
  change: z.object({
    id: z.string().min(3).max(120),
    tenantId: z.string().max(120).default(""),
    tenantEmail: z.string().email().max(160),
    businessName: z.string().max(180).default(""),
    changeType: z.enum([
      "profile_updated",
      "village_profile_updated",
      "license_activated",
      "password_reset",
      "registration_updated",
      "billing_identity_updated",
    ]),
    source: z.enum([
      "client_settings",
      "client_village_census",
      "client_license",
      "client_auth",
      "publisher_sync_diff",
    ]),
    summary: z.string().max(360).default(""),
    changedFields: z
      .array(
        z.object({
          field: z.string().max(80),
          label: z.string().max(120),
          before: z.string().max(320),
          after: z.string().max(320),
        }),
      )
      .default([]),
    reviewStatus: z.enum(["unread", "acknowledged", "synced_to_crm", "flagged"]).default("unread"),
    reviewedBy: z.string().nullable().optional().default(null),
    reviewedAt: z.string().nullable().optional().default(null),
    reviewerNote: z.string().nullable().optional().default(null),
    createdAt: z.string(),
  }),
});

const patchSchema = z.object({
  id: z.string().min(3).max(120).optional(),
  markAllRead: z.boolean().optional(),
  reviewStatus: z.enum(["unread", "acknowledged", "synced_to_crm", "flagged"]),
  reviewedBy: z.string().max(120).optional(),
  reviewerNote: z.string().max(320).optional().nullable(),
});

/**
 * GET /api/tenant-changes
 * Pulls live customer data change logs from Neon PostgreSQL via WACRM Client App
 * and merges with webhook-pushed real-time alerts.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "";
  const email = url.searchParams.get("email") || "";
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (email) qs.set("email", email);

  const cache = getCache();
  let remoteReachable = false;
  const clientUrl = getClientApiBaseUrl();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `${clientUrl}/api/publisher/tenant-changes${qs.toString() ? `?${qs.toString()}` : ""}`,
      {
        method: "GET",
        headers: { "x-publisher-sync-secret": getSyncSecret() },
        cache: "no-store",
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (res.ok) {
      const payload = (await res.json()) as {
        ok?: boolean;
        changes?: CustomerChangeLogRecord[];
      };
      if (Array.isArray(payload.changes)) {
        remoteReachable = true;
        for (const item of payload.changes) {
          cache.set(item.id, item);
        }
      }
    }
  } catch {
    remoteReachable = false;
  }

  const allChanges = Array.from(cache.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const filtered = allChanges.filter((c) => {
    if (status && status !== "all" && c.reviewStatus !== status) return false;
    if (email && c.tenantEmail.toLowerCase() !== email.toLowerCase()) return false;
    return true;
  });

  return NextResponse.json({
    ok: true,
    remoteReachable,
    syncedAt: new Date().toISOString(),
    summary: {
      total: allChanges.length,
      unread: allChanges.filter((c) => c.reviewStatus === "unread").length,
      flagged: allChanges.filter((c) => c.reviewStatus === "flagged").length,
      syncedToCrm: allChanges.filter((c) => c.reviewStatus === "synced_to_crm").length,
      acknowledged: allChanges.filter((c) => c.reviewStatus === "acknowledged").length,
    },
    changes: filtered,
  });
}

/**
 * POST /api/tenant-changes
 * Real-time webhook receiver pushed by WACRM Client App when any customer updates their data.
 */
export async function POST(request: Request) {
  if (!verifySecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }
  const body = await request.json().catch(() => null);
  const parsed = pushSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Payload webhook perubahan tidak valid." }, { status: 400 });
  }
  getCache().set(parsed.data.change.id, parsed.data.change);

  // Autonomous Multi-Agent AI (AI Concierge): immediately confirm client's data/profile change to their WhatsApp
  const autonomousWhatsapp = await handleAutonomousCustomerDataChanged(parsed.data.change).catch(
    () => null,
  );

  // Autonomous industry agent: a business-sector request is verified and activated at once.
  const industryAgent = getRequestedIndustryCode(parsed.data.change)
    ? await activateIndustryRequest({
        changeId: parsed.data.change.id,
        email: parsed.data.change.tenantEmail,
        actor: AUTONOMOUS_INDUSTRY_ACTOR,
      }).catch(() => null)
    : null;

  return NextResponse.json(
    { ok: true, id: parsed.data.change.id, autonomousWhatsapp, industryAgent },
    { status: 201 },
  );
}

/**
 * PATCH /api/tenant-changes
 * Marks a customer data change as acknowledged, synced_to_crm, flagged, or marks all unread as read.
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Payload tinjauan perubahan tidak valid." }, { status: 400 });
  }

  let remoteSynced = false;
  try {
    const res = await fetch(`${getClientApiBaseUrl()}/api/publisher/tenant-changes`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify(parsed.data),
    });
    remoteSynced = res.ok;
  } catch {
    remoteSynced = false;
  }

  if (!remoteSynced) return NextResponse.json({ ok: false, error: "Status belum tersimpan di WACRM. Silakan coba lagi." }, { status: 502 });

  const cache = getCache();
  const nowIso = new Date().toISOString();
  const actor = parsed.data.reviewedBy || "Super Admin Publisher HQ";

  if (parsed.data.markAllRead) {
    for (const [k, rec] of cache.entries()) {
      if (rec.reviewStatus === "unread") {
        cache.set(k, {
          ...rec,
          reviewStatus: parsed.data.reviewStatus,
          reviewedBy: actor,
          reviewedAt: nowIso,
        });
      }
    }
  } else if (parsed.data.id) {
    const existing = cache.get(parsed.data.id);
    if (existing) {
      cache.set(parsed.data.id, {
        ...existing,
        reviewStatus: parsed.data.reviewStatus,
        reviewedBy: actor,
        reviewedAt: nowIso,
        reviewerNote:
          parsed.data.reviewerNote !== undefined ? parsed.data.reviewerNote : existing.reviewerNote,
      });
    }
  }


  let autonomousWhatsapp = null;
  if (
    parsed.data.id &&
    (parsed.data.reviewStatus === "synced_to_crm" || parsed.data.reviewStatus === "acknowledged")
  ) {
    const reviewedRecord = cache.get(parsed.data.id);
    if (reviewedRecord) {
      autonomousWhatsapp = await handleAutonomousCustomerDataChanged(reviewedRecord).catch(
        () => null,
      );
    }
  }

  return NextResponse.json({ ok: true, remoteSynced, autonomousWhatsapp });
}
