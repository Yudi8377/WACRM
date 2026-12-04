import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as tenantsGet, POST as tenantsPost } from "@/app/api/tenants/route";
import { pruneVanishedLiveTenantsInState } from "@/lib/publisher-crud";
import { buildInitialPublisherState } from "@/lib/publisher-store";

const liveTenant = (id: string, email: string) => ({
  id, fullName: "Owner", businessName: `Toko ${id}`, email, phone: "", city: "Kediri",
  platform: "web" as const, editionId: "starter" as const, licenseStatus: "free_umkm" as const,
  trialStartedAt: "2026-01-01T00:00:00.000Z", trialEndsAt: "2026-01-15T00:00:00.000Z",
  licenseKey: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
});

describe("vanished live tenants", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; vi.restoreAllMocks(); });

  it("prunes live-origin tenants missing from the authoritative list, keeps demo and present tenants", () => {
    const base = buildInitialPublisherState();
    const state = {
      ...base,
      tenants: [
        { ...base.tenants[0], id: "ten-live-keep", picEmail: "keep@x.id", companyName: "Keep", syncedFromLive: true },
        { ...base.tenants[0], id: "ten-live-gone", picEmail: "gone@x.id", companyName: "Gone", syncedFromLive: true },
        { ...base.tenants[0], id: "ten-demo-1", picEmail: "demo@x.id", companyName: "Demo Seed", syncedFromLive: false },
      ],
      licenses: [{ ...base.licenses[0], id: "lic-gone", tenantId: "ten-live-gone", tenantName: "Gone" } as never],
    };
    const next = pruneVanishedLiveTenantsInState(state as never, new Set(["keep@x.id"]));
    expect(next.tenants.map((t) => t.id).sort()).toEqual(["ten-demo-1", "ten-live-keep"]);
    expect(next.licenses.find((l) => l.id === "lic-gone")).toBeUndefined();
    // Not a manual delete: the email must not be tombstoned, so re-registration can appear.
    expect(next.deletedTenantEmails ?? []).not.toContain("gone@x.id");
  });

  it("GET drops a cached tenant that WACRM no longer lists", async () => {
    const secret = process.env.PUBLISHER_SYNC_SECRET || "wacrm-publisher-sync-v42-default-key";
    // 1. Tenant arrives via webhook and is cached.
    globalThis.fetch = vi.fn(async () => new Response("{}", { status: 404 })) as unknown as typeof fetch;
    const posted = await tenantsPost(
      new Request("https://hq.example/api/tenants", {
        method: "POST",
        headers: { "content-type": "application/json", "x-publisher-sync-secret": secret },
        body: JSON.stringify({ tenant: liveTenant("ten-gone", "gone@x.id") }),
      }),
    );
    expect(posted.status).toBe(201);

    // 2. WACRM no longer has it (deleted there); the list is authoritative.
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/publisher/tenants")) {
        return new Response(JSON.stringify({ ok: true, tenants: [liveTenant("ten-a", "a@x.id")] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    const body = await (await tenantsGet()).json();
    expect(body.tenants.map((t: { email: string }) => t.email)).toEqual(["a@x.id"]);
    expect(body.complete).toBe(true);
  });
});
