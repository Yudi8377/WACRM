import { NextResponse } from "next/server";
import { WACRM_APP_URL } from "../../../lib/public-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

/**
 * GET /api/village?code=DESA-KDR-001
 * Pulls live Village UMKM Profiles (workers, legalities, monthly POS GMV, orders, QRIS)
 * from the Neon PostgreSQL backed WACRM Client App.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = (url.searchParams.get("code") || "").trim().toUpperCase();
  const baseUrl = getClientApiBaseUrl();
  const target = code
    ? `${baseUrl}/api/publisher/village?code=${encodeURIComponent(code)}`
    : `${baseUrl}/api/publisher/village`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(target, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json({
        ok: true,
        remoteReachable: false,
        syncedAt: new Date().toISOString(),
        profiles: [],
      });
    }

    const payload = (await res.json()) as { profiles?: unknown[]; officials?: unknown[] };
    return NextResponse.json({
      ok: true,
      remoteReachable: true,
      syncedAt: new Date().toISOString(),
      profiles: Array.isArray(payload.profiles) ? payload.profiles : [],
      officials: Array.isArray(payload.officials) ? payload.officials : [],
    });
  } catch {
    return NextResponse.json({
      ok: true,
      remoteReachable: false,
      syncedAt: new Date().toISOString(),
      profiles: [],
      officials: [],
    });
  }
}

/**
 * PUT /api/village
 * Persists official village profile metadata (including Village Logo picture, Kop Surat,
 * Kepala Desa / BUMDes names & access PIN) into Neon PostgreSQL so /desa & /desa/katalog
 * stay synced across all devices.
 */
export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Payload profil resmi desa tidak valid." }, { status: 400 });
  }

  const baseUrl = getClientApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/publisher/village`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ ok: res.ok }));
    return NextResponse.json(data, { status: res.ok ? 200 : res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Gagal menyinkronkan profil & logo desa ke server Neon." },
      { status: 502 },
    );
  }
}

/**
 * POST /api/village
 * Forwards a new/updated Village UMKM producer profile from Publisher HQ / Village Portal
 * into the Neon PostgreSQL backed WACRM Client App.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Payload desa tidak valid." }, { status: 400 });
  }

  const baseUrl = getClientApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/publisher/village`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ ok: res.ok }));
    return NextResponse.json(data, { status: res.ok ? 201 : res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Gagal menyinkronkan produsen desa ke server Neon." },
      { status: 502 },
    );
  }
}
