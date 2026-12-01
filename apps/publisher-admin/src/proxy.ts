import { NextRequest, NextResponse } from "next/server";
import { hasAdminSession, sameOrigin } from "@/lib/admin-session";

/** Publisher administrative surface is private by default. Only explicit public
 * endpoints and server-to-server webhooks with their own authentication bypass it. */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const publicPath = path === "/admin-login" || path.startsWith("/api/admin-session") ||
    path === "/api/health" || path === "/robots.txt" || path === "/desa" || path.startsWith("/desa/") ||
    path === "/api/licenses/verify" || path === "/api/whatsapp/webhook" || path === "/api/cron/autonomous-ai" ||
    (request.method === "POST" && ["/api/tenant-changes", "/api/tenants", "/api/leads"].includes(path));
  if (!publicPath && !hasAdminSession(request)) {
    if (path.startsWith("/api/")) return NextResponse.json({ ok: false, error: "Akses admin diperlukan." }, { status: 401, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
    return NextResponse.redirect(new URL("/admin-login", request.url));
  }
  if (!publicPath && !["GET", "HEAD", "OPTIONS"].includes(request.method) && !sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Origin tidak valid." }, { status: 403 });
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
