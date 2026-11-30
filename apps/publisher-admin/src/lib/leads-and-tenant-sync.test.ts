import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as leadsPost } from "@/app/api/leads/route";
import { POST as tenantsPost } from "@/app/api/tenants/route";

describe("Publisher HQ Leads & Tenant Webhook Integration", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("accepts both enterprise_website and legacy enterprise_website_made_corporate sources, auto-syncs tenant, and returns pre-filled client workspace + APK links", async () => {
    const fetchCalls: Array<{ url: string; body?: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls.push({
        url: String(input),
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const res = await leadsPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName: "Dewi Kartika",
          companyName: "PT Karya Arsitektur Mandiri",
          email: "dewi@karyaarsitektur.co.id",
          whatsapp: "081299887766",
          city: "Surabaya",
          industry: "Konstruksi, Kontraktor, Arsitektur & Properti",
          businessModel: "construction_property",
          businessSubSectorCode: "TPL-CON-01",
          businessSubSectorName: "Konstruksi, Kontraktor, Arsitektur & Properti",
          teamSize: "10-50 Staf",
          interestedEdition: "enterprise",
          source: "enterprise_website_made_corporate",
          notes: "Butuh multi-cabang & RAB proyek",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const data = (await res.json()) as {
      ok: boolean;
      registrationCode: string;
      aiWelcomeMessage: string;
      aiWelcomeReply: string;
      aiTier: string;
      privateAccessUrl: string;
      androidDownloadUrl: string;
      persistedToNeon: boolean;
      registeredTenantSynced: boolean;
      lead: { source: string };
    };

    expect(data.ok).toBe(true);
    expect(data.lead.source).toBe("enterprise_website");
    expect(data.registrationCode).toMatch(/^WCRM-/);
    expect(data.aiWelcomeMessage.length).toBeGreaterThan(20);
    expect(data.aiWelcomeMessage).toBe(data.aiWelcomeReply);
    expect(data.aiTier).toBeTruthy();
    expect(data.persistedToNeon).toBe(true);
    expect(data.registeredTenantSynced).toBe(true);
    expect(data.privateAccessUrl).toContain("/sign-up?");
    expect(data.privateAccessUrl).toContain("model=construction_property");
    expect(data.privateAccessUrl).toContain("sub=TPL-CON-01");
    expect(data.privateAccessUrl).toContain("email=dewi%40karyaarsitektur.co.id");
    expect(data.androidDownloadUrl).toContain("/android");

    // Verify BOTH /api/publisher/leads AND /api/auth/register-tenant were called!
    expect(fetchCalls.some((c) => c.url.includes("/api/publisher/leads"))).toBe(true);
    expect(fetchCalls.some((c) => c.url.includes("/api/auth/register-tenant"))).toBe(true);
  });

  it("preserves full domicile and 12x54 industry sub-sector fields on POST /api/tenants webhook", async () => {
    const now = new Date().toISOString();
    const res = await tenantsPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/tenants", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": "wacrm-publisher-sync-v42-default-key",
        },
        body: JSON.stringify({
          tenant: {
            id: "ten-test-1234",
            fullName: "Andi Pratama",
            businessName: "Bengkel Pratama Motor",
            email: "andi@pratamamotor.id",
            phone: "081344556677",
            city: "Kab. Kediri",
            kabupaten: "Kab. Kediri",
            provinsi: "Jawa Timur",
            businessSector: "jasa_wisata",
            businessModel: "service_appointment",
            businessSubSectorCode: "TPL-SVC-02",
            businessSubSectorName: "Bengkel Mobil, Motor & Servis AC",
            registrationSource: "android_apk",
            platform: "android",
            editionId: "starter",
            licenseStatus: "free_umkm",
            trialStartedAt: now,
            trialEndsAt: now,
            licenseKey: null,
            createdAt: now,
            updatedAt: now,
          },
        }),
      }),
    );

    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      ok: boolean;
      tenant: {
        businessModel?: string;
        businessSubSectorCode?: string;
        businessSubSectorName?: string;
        registrationSource?: string;
        kabupaten?: string;
        provinsi?: string;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.tenant.businessModel).toBe("service_appointment");
    expect(json.tenant.businessSubSectorCode).toBe("TPL-SVC-02");
    expect(json.tenant.businessSubSectorName).toBe("Bengkel Mobil, Motor & Servis AC");
    expect(json.tenant.registrationSource).toBe("android_apk");
    expect(json.tenant.kabupaten).toBe("Kab. Kediri");
    expect(json.tenant.provinsi).toBe("Jawa Timur");
  });
});
