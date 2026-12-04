import { NextResponse } from "next/server";
import { z } from "zod";
import { hasAdminSession, sameOrigin } from "@/lib/admin-session";
import { activateIndustryRequest } from "@/lib/industry-request-activation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ id: z.string().min(3).max(120), email: z.string().email().max(160) });

export async function POST(request: Request) {
  if (!hasAdminSession(request) || !sameOrigin(request)) return NextResponse.json({ ok: false, error: "Akses admin diperlukan." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Permintaan tidak valid." }, { status: 400 });
  const result = await activateIndustryRequest({
    changeId: parsed.data.id,
    email: parsed.data.email,
    actor: "Publisher HQ (admin)",
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, outcome: result.outcome, error: result.message }, { status: result.status });
  }
  return NextResponse.json({
    ok: true,
    outcome: result.outcome,
    code: result.code,
    message: result.message,
    usedInWindow: result.usedInWindow,
  });
}
