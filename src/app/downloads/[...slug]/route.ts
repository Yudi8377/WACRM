import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Bulletproof fallback handler for `/downloads/*` requests (especially on Vercel where
 * the 2 MB signed Android APK binary is served via Cloudflare Edge Static Assets & GitHub
 * Releases CDN rather than committed directly into Git).
 *
 * Prevents users on Vercel from ever receiving a 404 HTML error page saved as `.apk`
 * (which causes Android Package Installer "Parse Error / Aplikasi tidak terinstal").
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> },
) {
  const { slug } = await context.params;
  const filename = (slug?.[slug.length - 1] || "").toLowerCase();

  if (filename.endsWith(".apk")) {
    const target = new URL("/api/download/android-apk", request.nextUrl.origin);
    return NextResponse.redirect(target, 302);
  }

  return NextResponse.json(
    { ok: false, error: "File unduhan tidak ditemukan." },
    { status: 404 },
  );
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> },
) {
  const { slug } = await context.params;
  const filename = (slug?.[slug.length - 1] || "").toLowerCase();

  if (filename.endsWith(".apk")) {
    const target = new URL("/api/download/android-apk", request.nextUrl.origin);
    return NextResponse.redirect(target, 302);
  }

  return new NextResponse(null, { status: 404 });
}
