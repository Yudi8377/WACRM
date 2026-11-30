import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`system_sql:${ip}`, 30, 15 * 60 * 1000);
  if (!rate.allowed) {
    return new Response("-- Terlalu banyak permintaan. Coba lagi nanti.", {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" },
    });
  }

  try {
    const sqlPath = resolve(process.cwd(), "db/neon-production-setup.sql");
    const sql = await readFile(sqlPath, "utf8");
    return new Response(sql, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'inline; filename="neon-production-setup.sql"',
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("-- File db/neon-production-setup.sql tidak ditemukan.", { status: 404 });
  }
}
