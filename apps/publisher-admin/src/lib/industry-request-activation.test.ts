import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activateIndustryRequest, INDUSTRY_CHANGE_RULE, INDUSTRY_MSG_ADMIN, INDUSTRY_MSG_SUBSCRIPTION } from "@/lib/industry-request-activation";

const email = "klien@example.id";
const change = {
  id: "chg-9", tenantId: "ten-wacrm-1", tenantEmail: email, businessName: "Toko", changeType: "profile_updated",
  source: "client_settings", summary: "", createdAt: "2026-11-20T00:00:00.000Z", reviewStatus: "unread",
  changedFields: [{ field: "tagline", label: "Pengajuan", before: "", after: "Pengajuan Bidang Usaha: [TPL-RTL-12D] Online Shop (TPL-RTL-12)" }],
};
const pack = { id: "prov-old", tenantId: "hq-generated", tenantEmail: email, companyName: "Toko", templateId: "t", templateCode: "TPL-RTL-12", templateName: "Retail", modelId: "retail_trade", editionId: "sovereign", paymentStatus: "verified_paid", paymentRef: "LIC-1", licenseKey: "KEY-1", includedTools: [], documentTemplates: [], provisionedBy: "HQ", provisionedAt: "2026-11-01T00:00:00.000Z" };
const profile = { id: "ten-wacrm-1", email, businessName: "Toko", editionId: "sovereign", licenseStatus: "active", licenseKey: "KEY-1" };

function fakeFetch(opts: { profile?: object | null; pack?: object | null; applyOk?: boolean; applyCalls?: unknown[] }) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/api/publisher/tenant-changes")) return json({ ok: true, changes: [change] });
    if (url.includes("/api/publisher/industry-provisioning")) return json({ ok: true, provisionedPack: opts.pack === undefined ? pack : opts.pack });
    if (url.includes("/api/tenant/profile-sync")) return json({ ok: true, profile: opts.profile === undefined ? profile : opts.profile });
    if (url.includes("/api/publisher/industry-requests/apply")) {
      opts.applyCalls?.push(JSON.parse(String(init?.body)));
      return opts.applyOk === false ? json({ ok: false, error: "Provisioning belum dapat diverifikasi." }, 409) : json({ ok: true });
    }
    return json({}, 404);
  }) as unknown as typeof fetch;
}

describe("activateIndustryRequest", () => {
  beforeEach(() => { vi.stubEnv("PUBLISHER_SYNC_SECRET", "test-secret-value"); vi.stubEnv("WACRM_CLIENT_API_URL", "https://wacrm.example"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("activates a verified request, using the registration id even if the old pack carries another id", async () => {
    const calls: Array<{ record: { tenantId: string; subSectorCode: string } }> = [];
    const res = await activateIndustryRequest({ changeId: "chg-9", email, actor: "AI Agent", fetcher: fakeFetch({ applyCalls: calls }) });
    expect(res.ok).toBe(true);
    expect(calls[0].record.tenantId).toBe("ten-wacrm-1");
    expect(calls[0].record.subSectorCode).toBe("TPL-RTL-12D");
  });

  it("returns explicit reasons instead of one generic message when the license changed", async () => {
    const res = await activateIndustryRequest({ changeId: "chg-9", email, actor: "AI Agent", fetcher: fakeFetch({ profile: { ...profile, licenseKey: "KEY-2" } }) });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.outcome).toBe("needs_admin");
      expect(res.message).toBe(INDUSTRY_MSG_ADMIN);
      expect(res.reasons).toContain("license_key_differs_from_pack");
    }
  });

  it("blocks when the license is not active", async () => {
    const res = await activateIndustryRequest({ changeId: "chg-9", email, actor: "AI Agent", fetcher: fakeFetch({ profile: { ...profile, licenseStatus: "free_umkm" } }) });
    expect(!res.ok && res.outcome).toBe("needs_subscription");
    expect(!res.ok && res.message).toBe(INDUSTRY_MSG_SUBSCRIPTION);
    expect(!res.ok && res.reasons).toEqual(["license_not_active:free_umkm"]);
  });

  it("the trial account from the report gets one subscription message, never a raw reason list", async () => {
    const trialProfile = { ...profile, licenseStatus: "trial", licenseKey: null };
    const res = await activateIndustryRequest({ changeId: "chg-9", email, actor: "AI Agent", fetcher: fakeFetch({ profile: trialProfile, pack: null }) });
    expect(!res.ok && res.outcome).toBe("needs_subscription");
    expect(!res.ok && res.message).toBe(INDUSTRY_MSG_SUBSCRIPTION);
    expect(!res.ok && res.message).not.toMatch(/license_|no_existing_pack|;/);
  });

  it("does not enforce the 3-per-month rule yet, but the rule is defined", () => {
    expect(INDUSTRY_CHANGE_RULE).toEqual({ maxPerWindow: 3, windowDays: 30, enforced: false });
  });
});
