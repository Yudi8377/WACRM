import { NextResponse } from "next/server";
import { z } from "zod";
import { getPublisherProvisionCache } from "@/app/api/industry-provisioning/route";
import { verifySignedLicenseKey } from "@/lib/license-engine";

const VerifySchema = z.object({
  licenseKey: z.string().min(10).max(80),
  tenantId: z.string().max(120).optional(),
  email: z.string().email().optional(),
  domain: z.string().max(200).optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET() {
  return NextResponse.json({
    service: "WACRM Publisher HQ License Verification API",
    publisher: "PT WACRM Digital Nusantara",
    status: "operational",
    protocol: "WACRM-LMS-SIGNED-V1",
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { valid: false, error: "Payload licenseKey tidak valid." },
      { status: 400 },
    );
  }

  const result = verifySignedLicenseKey(parsed.data.licenseKey);
  const cache = Array.from(getPublisherProvisionCache().values()).sort((a, b) =>
    b.provisionedAt.localeCompare(a.provisionedAt),
  );
  const cleanEmail = parsed.data.email?.trim().toLowerCase();
  const provisionedPack = result.valid
    ? (cache.find(
        (p) =>
          (parsed.data.licenseKey && p.licenseKey === parsed.data.licenseKey.trim()) ||
          (cleanEmail && p.tenantEmail.toLowerCase() === cleanEmail) ||
          (parsed.data.tenantId && p.tenantId === parsed.data.tenantId.trim()),
      ) ?? null)
    : null;

  return NextResponse.json(
    {
      ...result,
      provisionedPack,
      publisher: "PT WACRM Digital Nusantara",
      verifiedAt: new Date().toISOString(),
    },
    { status: result.valid ? 200 : 422 },
  );
}
