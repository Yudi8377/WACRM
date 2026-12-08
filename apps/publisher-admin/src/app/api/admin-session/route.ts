import { NextResponse } from "next/server";
import { z } from "zod";
import { adminAllowed, adminConfigured, adminCookie, hasAdminSession, issueAdminSession, sameOrigin } from "@/lib/admin-session";
import { WACRM_APP_URL } from "../../../lib/public-urls";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return NextResponse.json({ authenticated: hasAdminSession(request), configured: adminConfigured() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: "Origin tidak valid." }, { status: 403 });
  if (!adminConfigured()) return NextResponse.json({ ok: false, error: "Akses admin belum dikonfigurasi pada server." }, { status: 503 });
  if (Number(request.headers.get("content-length") || "0") > 4096) return NextResponse.json({ ok: false }, { status: 413 });
  const data = z.object({ email: z.string().trim().email().max(160), password: z.string().min(6).max(128) }).safeParse(await request.json().catch(() => null));
  if (!data.success || !adminAllowed(data.data.email)) return NextResponse.json({ ok: false, error: "Email atau kata sandi tidak valid." }, { status: 401 });
  const base = (process.env.WACRM_CLIENT_API_URL || WACRM_APP_URL).replace(/\/$/, "");
  try {
    if (!base.startsWith("https://")) throw new Error("Invalid backend");
    const res = await fetch(`${base}/api/auth/commercial-signin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data.data), cache: "no-store", signal: AbortSignal.timeout(10000) });
    const json = await res.json().catch(() => null) as { ok?: boolean; tenant?: { email?: string } } | null;
    if (!res.ok || !json?.ok || json.tenant?.email?.toLowerCase() !== data.data.email.toLowerCase()) return NextResponse.json({ ok: false, error: "Email atau kata sandi tidak valid, atau akun terkunci." }, { status: 401 });
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.headers.append("Set-Cookie", adminCookie(issueAdminSession(data.data.email)));
    return response;
  } catch { return NextResponse.json({ ok: false, error: "Layanan autentikasi tidak tersedia." }, { status: 503 }); }
}
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403 });
  const response = NextResponse.json({ ok: true }); response.headers.append("Set-Cookie", adminCookie("", 0)); return response;
}
