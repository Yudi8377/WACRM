import { createHash } from "node:crypto";
import type { RegisteredTenantRecord } from "@/lib/publisher-sync";

const FEDERATION_HEADER = "x-wacrm-federated";

export function isFederatedRequest(request: Request): boolean {
  return request.headers.get(FEDERATION_HEADER) === "1";
}

export function getNeonAuthBackendUrl(): string | null {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return null;
  }
  const raw = (process.env.NEON_AUTH_BACKEND_URL || "").trim().replace(/\/$/, "");
  if (!raw || !/^https:\/\//i.test(raw)) return null;
  return raw;
}

function isSameOrigin(request: Request, targetOrigin: string): boolean {
  try {
    return new URL(request.url).origin.toLowerCase() === new URL(targetOrigin).origin.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Federates Commercial Sign-In against the Neon PostgreSQL-connected WACRM auth backend
 * so users who registered previously on Neon (either via CommercialAuthGate or Better Auth
 * /sign-up) can sign in seamlessly from Cloudflare Workers and the Android APK.
 */
export async function federateCommercialSignIn(
  request: Request,
  email: string,
  password: string,
): Promise<{
  attempted: boolean;
  ok: boolean;
  status: number;
  tenant?: RegisteredTenantRecord;
  error?: string;
}> {
  const origin = getNeonAuthBackendUrl();
  if (!origin || isFederatedRequest(request) || isSameOrigin(request, origin)) {
    return { attempted: false, ok: false, status: 401 };
  }

  let primaryError: string | undefined;
  let primaryStatus = 401;

  // 1. Verify against Neon `publisher_tenant_registrations`
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${origin}/api/auth/commercial-signin`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [FEDERATION_HEADER]: "1",
      },
      body: JSON.stringify({ email, password }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    primaryStatus = res.status;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      tenant?: RegisteredTenantRecord;
      error?: string;
    } | null;

    if (res.ok && data?.ok && data.tenant) {
      return { attempted: true, ok: true, status: 200, tenant: data.tenant };
    }
    if (data?.error) {
      primaryError = data.error;
    }
  } catch {
    // Fall through to Better Auth check below
  }

  // 2. Fallback: verify against Neon Better Auth (`user` + `account` tables) for accounts
  //    that originally signed up through `/sign-up` or Better Auth email/password flow.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const baRes = await fetch(`${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        [FEDERATION_HEADER]: "1",
      },
      body: JSON.stringify({ email, password }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const baData = (await baRes.json().catch(() => null)) as {
      user?: { id?: string; email?: string; name?: string; createdAt?: string };
    } | null;

    if (baRes.ok && baData?.user?.email) {
      const cleanEmail = baData.user.email.trim().toLowerCase();
      const nowIso = new Date().toISOString();
      const displayName = baData.user.name?.trim() || cleanEmail.split("@")[0] || "Pemilik Usaha";
      const stableId =
        baData.user.id ||
        `ten-live-${createHash("sha256").update(cleanEmail).digest("hex").slice(0, 12)}`;

      // Best-effort sync into `publisher_tenant_registrations` so subsequent sign-ins hit Step 1 directly
      void fetch(`${origin}/api/auth/register-tenant`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [FEDERATION_HEADER]: "1",
        },
        body: JSON.stringify({
          fullName: displayName,
          businessName: `Toko ${displayName}`,
          email: cleanEmail,
          city: "Indonesia",
          platform: "android",
          editionId: "starter",
          password,
        }),
      }).catch(() => undefined);

      const tenant: RegisteredTenantRecord = {
        id: stableId,
        fullName: displayName,
        businessName: `Toko ${displayName}`,
        email: cleanEmail,
        phone: "",
        city: "Indonesia",
        platform: "android",
        editionId: "starter",
        licenseStatus: "free_umkm",
        trialStartedAt: baData.user.createdAt || nowIso,
        trialEndsAt: "2099-12-31T23:59:59.000Z",
        licenseKey: null,
        createdAt: baData.user.createdAt || nowIso,
        updatedAt: nowIso,
      };
      return { attempted: true, ok: true, status: 200, tenant };
    }
  } catch {
    // ignore transient fallback failure
  }

  return {
    attempted: true,
    ok: false,
    status: primaryStatus === 429 ? 429 : 401,
    error:
      primaryError ||
      "Email belum terdaftar atau kata sandi tidak cocok. Pastikan email sesuai saat mendaftar, atau klik 'Lupa Sandi'.",
  };
}

/**
 * Federates new tenant registration to the Neon PostgreSQL auth backend when the current
 * edge runtime does not yet hold direct DATABASE_URL credentials.
 */
export async function federateTenantRegistration(
  request: Request,
  payload: {
    fullName: string;
    businessName: string;
    email: string;
    phone?: string;
    city?: string;
    address?: string;
    villageName?: string;
    dusun?: string;
    kecamatan?: string;
    kabupaten?: string;
    provinsi?: string;
    businessSector?: string;
    platform: "web" | "android";
    editionId: "starter" | "pro" | "enterprise";
    password?: string;
  },
): Promise<RegisteredTenantRecord | null> {
  const origin = getNeonAuthBackendUrl();
  if (!origin || isFederatedRequest(request) || isSameOrigin(request, origin)) {
    return null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${origin}/api/auth/register-tenant`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [FEDERATION_HEADER]: "1",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      tenant?: RegisteredTenantRecord;
    } | null;
    return data?.ok && data.tenant ? data.tenant : null;
  } catch {
    return null;
  }
}

export async function federateForgotPassword(
  request: Request,
  payload: unknown,
): Promise<Response | null> {
  const origin = getNeonAuthBackendUrl();
  if (!origin || isFederatedRequest(request) || isSameOrigin(request, origin)) {
    return null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${origin}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [FEDERATION_HEADER]: "1",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return null;
  }
}
