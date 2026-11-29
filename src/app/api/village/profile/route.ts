import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";
import {
  normalizeVillageCode,
  upsertVillageUmkmProfile,
} from "@/lib/village-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const villageProfileSchema = z.object({
  email: z.string().trim().email("Email usaha tidak valid.").max(160),
  businessName: z.string().trim().min(2, "Nama usaha minimal 2 karakter.").max(140),
  ownerName: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  villageCode: z.string().trim().min(3, "Kode Desa minimal 3 karakter.").max(32),
  villageName: z.string().trim().min(2, "Nama Desa minimal 2 karakter.").max(120),
  dusun: z.string().trim().min(2, "Nama Dusun/RW minimal 2 karakter.").max(80),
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

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`village_profile:${ip}`, 40, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Terlalu banyak pembaruan profil desa. Coba sebentar lagi." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = villageProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || "Data profil desa UMKM tidak valid." },
      { status: 400 },
    );
  }

  const normalizedCode = normalizeVillageCode(parsed.data.villageCode);
  if (normalizedCode.length < 3) {
    return NextResponse.json(
      { ok: false, error: "Kode Desa harus memuat minimal 3 karakter alfanumerik." },
      { status: 400 },
    );
  }

  const saved = await upsertVillageUmkmProfile({
    ...parsed.data,
    villageCode: normalizedCode,
  });

  return NextResponse.json(
    {
      ok: true,
      profile: saved,
      syncedAt: saved.updatedAt,
    },
    { status: 201 },
  );
}
