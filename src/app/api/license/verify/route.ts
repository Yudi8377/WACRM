import { NextResponse } from "next/server";
import { z } from "zod";
import { federateApiRequest } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";
import { findIndustryProvisionForTenant } from "@/lib/industry-provisioning-store";
import { verifySignedLicenseKey } from "@/lib/license-crypto";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

const VerifySchema = z.object({
  licenseKey: z.string().min(10).max(80),
  tenantId: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  domain: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromRequest(request);
    const rate = checkRateLimit(`license_verify:${ip}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          valid: false,
          error: `Terlalu banyak percobaan verifikasi lisensi. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          valid: false,
          error: "License Key harus diisi minimal 10 karakter.",
        },
        { status: 400 },
      );
    }

    if (!isDatabaseConfigured()) {
      const federated = await federateApiRequest(request, "/api/license/verify", { method: "POST", body: parsed.data, forwardHeaders: ["cookie", "x-wacrm-session"] });
      if (federated) return federated;
      if (process.env.NODE_ENV === "production") return NextResponse.json({ valid: false, error: "Layanan verifikasi lisensi tidak tersedia." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    const fetchProvisionedPack = async () => {
      const localPack = await findIndustryProvisionForTenant({
        licenseKey: parsed.data.licenseKey,
        email: parsed.data.email,
      });
      if (localPack || isDatabaseConfigured()) return localPack;
      const qs = new URLSearchParams();
      if (parsed.data.licenseKey) qs.set("licenseKey", parsed.data.licenseKey);
      if (parsed.data.email) qs.set("email", parsed.data.email);
      if (parsed.data.tenantId) qs.set("tenantId", parsed.data.tenantId);
      const federated = await federateApiRequest(
        request,
        `/api/publisher/industry-provisioning?${qs.toString()}`,
        { method: "GET" },
      );
      if (!federated?.ok) return null;
      const json = (await federated.json().catch(() => null)) as {
        provisionedPack?: unknown;
      } | null;
      return json?.provisionedPack ?? null;
    };

    const publisherApiUrl = process.env.PUBLISHER_LICENSE_API_URL?.trim();

    if (publisherApiUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`${publisherApiUrl.replace(/\/$/, "")}/api/licenses/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const remote = (await res.json()) as Record<string, unknown>;
          const provisionedPack =
            remote.valid === true
              ? ((remote.provisionedPack as unknown) ?? (await fetchProvisionedPack()))
              : null;
          return NextResponse.json({
            ...remote,
            provisionedPack,
            verificationMode: "publisher_live",
          });
        }
      } catch {
        // Fall through to deterministic cryptographic offline verification
      }
    }

    const verified = verifySignedLicenseKey(parsed.data.licenseKey);
    const provisionedPack = verified.valid ? await fetchProvisionedPack() : null;
    return NextResponse.json(
      { ...verified, provisionedPack },
      { status: verified.valid ? 200 : 422 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        valid: false,
        error: err instanceof Error ? err.message : "Gagal memverifikasi License Key.",
      },
      { status: 500 },
    );
  }
}
