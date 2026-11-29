import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPublisherSyncSecret } from "@/lib/publisher-sync";
import {
  listVillageUmkmProfiles,
  normalizeVillageCode,
  upsertVillageUmkmProfile,
} from "@/lib/village-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const upsertSchema = z.object({
  email: z.string().trim().email().max(160),
  businessName: z.string().trim().min(2).max(140),
  ownerName: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  villageCode: z.string().trim().min(3).max(32),
  villageName: z.string().trim().min(2).max(120),
  dusun: z.string().trim().min(2).max(80),
  kecamatan: z.string().trim().max(80).optional().default(""),
  kabupaten: z.string().trim().max(80).optional().default(""),
  sector: z
    .enum([
      "pertanian",
      "peternakan_perikanan",
      "olahan_pangan",
      "kerajinan_konveksi",
      "perdagangan_warung",
      "jasa_wisata",
      "bumdes_koperasi",
    ])
    .optional()
    .default("olahan_pangan"),
  mainProduct: z.string().trim().max(140).optional().default(""),
  permanentWorkers: z.number().int().min(0).max(5000).optional().default(1),
  seasonalWorkers: z.number().int().min(0).max(5000).optional().default(0),
  femaleWorkers: z.number().int().min(0).max(5000).optional().default(0),
  monthlyPayrollIdr: z.number().min(0).max(50_000_000_000).optional().default(0),
  monthlyCapacityUnits: z.number().int().min(0).max(10_000_000).optional().default(0),
  hasNib: z.boolean().optional().default(false),
  hasPirt: z.boolean().optional().default(false),
  hasHalal: z.boolean().optional().default(false),
  hasQris: z.boolean().optional().default(false),
  needsKurFinancing: z.boolean().optional().default(false),
  monthlyGmvIdr: z.number().min(0).max(100_000_000_000).optional().default(0),
  monthlyOrders: z.number().int().min(0).max(1_000_000).optional().default(0),
  qrisSharePct: z.number().int().min(0).max(100).optional().default(0),
  editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]).optional().default("starter"),
});

export async function GET(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const rawCode = url.searchParams.get("code") || "";
  const villageCode = rawCode ? normalizeVillageCode(rawCode) : undefined;
  const profiles = await listVillageUmkmProfiles(villageCode, 400);

  return NextResponse.json({
    ok: true,
    source: "wacrm-client-neon",
    villageCode: villageCode ?? null,
    count: profiles.length,
    syncedAt: new Date().toISOString(),
    profiles,
  });
}

export async function POST(request: Request) {
  if (!verifyPublisherSyncSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized — X-Publisher-Sync-Secret tidak valid." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Payload produsen desa tidak valid." },
      { status: 400 },
    );
  }

  const saved = await upsertVillageUmkmProfile(parsed.data);
  return NextResponse.json({ ok: true, profile: saved }, { status: 201 });
}
