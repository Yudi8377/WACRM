import { createHash } from "node:crypto";
import type { RegisteredTenantRecord } from "@/lib/publisher-sync";

const FEDERATION_HEADER = "x-wacrm-federated";

/**
 * The federated backend sees only the edge worker's address, so every end user
 * would share one rate-limit bucket. Forward the real client address instead.
 */
export function federatedClientIpHeaders(request: Request): Record<string, string> {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-forwarded-for")?.split(",")[0],
    request.headers.get("x-real-ip"),
  ];
  for (const raw of candidates) {
    const ip = raw?.trim();
    if (ip && ip !== "unknown" && ip.length <= 64) return { "x-forwarded-for": ip };
  }
  return {};
}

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
  sessionToken?: string;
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
        ...federatedClientIpHeaders(request),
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
      const token = res.headers.get("set-cookie")?.match(/(?:^|,\s*)wacrm_csess=([A-Za-z0-9._%-]+)/)?.[1];
      return { attempted: true, ok: true, status: 200, tenant: data.tenant, sessionToken: token ? decodeURIComponent(token) : undefined };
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
        ...federatedClientIpHeaders(request),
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
          ...federatedClientIpHeaders(request),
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
 * Generic loop-safe HTTPS federation helper for Cloudflare Workers Edge runtime
 * when direct Neon PostgreSQL `DATABASE_URL` is not bound on the worker isolate.
 * Guarantees Android APK (Cloudflare Workers) and Desktop Web (Vercel) share the
 * EXACT SAME Neon PostgreSQL source of truth for provisioning, profiles, licenses,
 * village census, community feedback, and telemetry.
 */
export async function federateApiRequest(
  request: Request,
  pathAndQuery: string,
  options?: {
    method?: "GET" | "POST" | "PATCH";
    body?: unknown;
    timeoutMs?: number;
    forwardHeaders?: string[];
  },
): Promise<Response | null> {
  const origin = getNeonAuthBackendUrl();
  if (!origin || isFederatedRequest(request) || isSameOrigin(request, origin)) {
    return null;
  }

  const method = options?.method ?? (request.method === "GET" ? "GET" : "POST");
  const normalizedPath = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  const headers: Record<string, string> = {
    [FEDERATION_HEADER]: "1",
    ...federatedClientIpHeaders(request),
  };
  if (method !== "GET") {
    headers["content-type"] = "application/json";
  }
  const extraHeaders = options?.forwardHeaders ?? [
    "user-agent",
    "x-publisher-sync-secret",
    "authorization",
  ];
  for (const hName of extraHeaders) {
    const val = request.headers.get(hName);
    if (val) headers[hName] = val;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 9000);
    const res = await fetch(`${origin}${normalizedPath}`, {
      method,
      headers,
      body: method === "GET" || options?.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        "content-type": res.headers.get("content-type") || "application/json",
        "cache-control": "no-store",
        "x-wacrm-federated-source": origin,
      },
    });
  } catch {
    return null;
  }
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
    businessModel?: string;
    businessSubSectorCode?: string;
    businessSubSectorName?: string;
    registrationSource?: string;
    platform: "web" | "android";
    editionId: "starter" | "pro" | "enterprise";
    password?: string;
  },
): Promise<{
  attempted: boolean;
  status: number;
  tenant: RegisteredTenantRecord | null;
  syncedToPublisherHq?: boolean;
  sessionToken?: string;
  error?: string;
  code?: string;
}> {
  const origin = getNeonAuthBackendUrl();
  if (!origin || isFederatedRequest(request) || isSameOrigin(request, origin)) {
    return { attempted: false, status: 0, tenant: null };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(`${origin}/api/auth/register-tenant`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [FEDERATION_HEADER]: "1",
        ...federatedClientIpHeaders(request),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      tenant?: RegisteredTenantRecord;
      syncedToPublisherHq?: boolean;
      error?: string;
      code?: string;
    } | null;
    if (!res.ok) {
      return {
        attempted: true,
        status: res.status,
        tenant: null,
        error: data?.error,
        code: data?.code,
      };
    }
    return {
      attempted: true,
      status: res.status,
      tenant: data?.ok && data.tenant ? data.tenant : null,
      syncedToPublisherHq: Boolean(data?.syncedToPublisherHq),
      sessionToken: (() => { const token = res.headers.get("set-cookie")?.match(/(?:^|,\s*)wacrm_csess=([A-Za-z0-9._%-]+)/)?.[1]; return token ? decodeURIComponent(token) : undefined; })(),
    };
  } catch {
    return { attempted: true, status: 502, tenant: null };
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

  // Reset needs the backend's database and email provider. Never fall back to this edge's
  // local branch when the backend is unreachable: that branch reports a misleading "email not
  // configured" error. Answer with an explicit, retryable failure instead.
  const unreachable = () =>
    new Response(
      JSON.stringify({
        ok: false,
        code: "RESET_BACKEND_UNREACHABLE",
        error: "Layanan reset kata sandi sedang tidak dapat dihubungi. Coba lagi dalam satu menit.",
      }),
      { status: 503, headers: { "content-type": "application/json", "Cache-Control": "no-store" } },
    );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), 25000);
    const res = await fetch(`${origin}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [FEDERATION_HEADER]: "1",
        ...federatedClientIpHeaders(request),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { "content-type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return unreachable();
  } finally {
    if (timer) clearTimeout(timer);
  }
}
