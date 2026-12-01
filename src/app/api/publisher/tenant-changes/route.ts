import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPublisherSyncSecret } from "@/lib/publisher-sync";
import {
  listTenantChangeLogs,
  updateTenantChangeReview,
} from "@/lib/tenant-change-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchReviewSchema = z.object({
  id: z.string().trim().min(3).max(120).optional(),
  markAllRead: z.boolean().optional(),
  reviewStatus: z.enum(["unread", "acknowledged", "synced_to_crm", "flagged"]),
  reviewedBy: z.string().trim().max(120).optional(),
  reviewerNote: z.string().trim().max(320).optional().nullable(),
});

export async function GET(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const status = url.searchParams.get("status") || undefined;
  const email = url.searchParams.get("email") || undefined;
  const limitParam = Number.parseInt(url.searchParams.get("limit") || "150", 10);
  const limit = Number.isFinite(limitParam) ? limitParam : 150;

  try {
  const changes = await listTenantChangeLogs({ status, email, limit });
  const allRecent = status ? await listTenantChangeLogs({ email, limit: 300 }) : changes;

  return NextResponse.json({
    ok: true,
    source: "wacrm-client-neon",
    syncedAt: new Date().toISOString(),
    summary: {
      total: allRecent.length,
      unread: allRecent.filter((c) => c.reviewStatus === "unread").length,
      flagged: allRecent.filter((c) => c.reviewStatus === "flagged").length,
      syncedToCrm: allRecent.filter((c) => c.reviewStatus === "synced_to_crm").length,
      acknowledged: allRecent.filter((c) => c.reviewStatus === "acknowledged").length,
    },
    changes,
  }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Penyimpanan log perubahan tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PATCH(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = patchReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload pembaruan status tinjauan perubahan tidak valid." },
      { status: 400 },
    );
  }

  if (!parsed.data.markAllRead && !parsed.data.id) {
    return NextResponse.json(
      { ok: false, error: "Sertakan id perubahan atau markAllRead: true." },
      { status: 400 },
    );
  }

  let result;
  try { result = await updateTenantChangeReview(parsed.data); }
  catch { return NextResponse.json({ ok: false, error: "Penyimpanan log perubahan tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
  if (!parsed.data.markAllRead && result.updatedCount === 0) {
    return NextResponse.json(
      { ok: false, error: "Catatan perubahan pelanggan tidak ditemukan." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    updatedCount: result.updatedCount,
    change: result.change ?? null,
  });
}
