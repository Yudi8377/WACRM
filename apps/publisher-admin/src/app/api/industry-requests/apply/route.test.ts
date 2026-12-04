import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/admin-session", () => ({ hasAdminSession: (r: Request) => r.headers.get("x-test-admin") === "yes", sameOrigin: (r: Request) => r.headers.get("origin") === "https://hq.example" }));
import { POST } from "./route";
const email = "customer@example.com";
const change = { id: "change-001", tenantId: "tenant-1", tenantEmail: email, businessName: "Shop", changeType: "profile_updated", source: "client_settings", summary: "Request", reviewStatus: "unread", createdAt: "2026-01-01T00:00:00.000Z", changedFields: [{ field: "tagline", after: "Pengajuan Bidang Usaha: [TPL-RTL-12D] Online Shop" }] };
const prior = { id: "prior", tenantId: "tenant-1", tenantEmail: email, companyName: "Shop", editionId: "sovereign", licenseKey: "test-license", paymentStatus: "verified_paid", paymentRef: "paid" };
const profile = { id: "tenant-1", email, businessName: "Shop", editionId: "sovereign", licenseKey: "test-license", licenseStatus: "active" };
const request = (admin = true) => new Request("https://hq.example/api/industry-requests/apply", { method: "POST", headers: { "content-type": "application/json", origin: "https://hq.example", ...(admin ? { "x-test-admin": "yes" } : {}) }, body: JSON.stringify({ id: change.id, email }) });
describe("industry request activation", () => {
  beforeEach(() => { vi.stubEnv("PUBLISHER_SYNC_SECRET", "a-test-secret"); vi.stubEnv("WACRM_CLIENT_API_URL", "https://backend.example"); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("requires an administrator before contacting the backend", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await POST(request(false))).status).toBe(403); expect(fetcher).not.toHaveBeenCalled();
  });
  it("writes and verifies the official pack before marking the log", async () => {
    let record: Record<string, unknown> | undefined; const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = new URL(url).pathname; calls.push(`${init.method || "GET"} ${path}`);
      if (path.endsWith("tenant-changes") && init.method === "PATCH") return Response.json({ ok: true });
      if (path.endsWith("tenant-changes")) return Response.json({ changes: [change] });
      if (path.endsWith("profile-sync")) return Response.json({ profile });
      if (path.endsWith("industry-requests/apply") && init.method === "POST") { record = JSON.parse(init.body as string).record; return Response.json({ ok: true }); }
      return Response.json({ provisionedPack: record || prior });
    }));
    expect((await POST(request())).status).toBe(200);
    expect(record).toMatchObject({ id: "request-change-001", tenantEmail: email, subSectorCode: "TPL-RTL-12D", templateCode: "TPL-RTL-12", licenseKey: prior.licenseKey });
    expect(calls.at(-1)).toBe("POST /api/publisher/industry-requests/apply");
  });
  it("does not write when the active license does not match", async () => {
    const fetcher = vi.fn(async (url: string) => { const path = new URL(url).pathname; return Response.json(path.endsWith("tenant-changes") ? { changes: [change] } : path.endsWith("profile-sync") ? { profile: { ...profile, licenseKey: "different" } } : { provisionedPack: prior }); });
    vi.stubGlobal("fetch", fetcher); const res = await POST(request()); expect(res.status).toBe(409);
    // Three reads, then exactly one readable decision written back to WACRM (no raw reasons).
    expect(fetcher).toHaveBeenCalledTimes(4);
    const patch = fetcher.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect(patch[1].method).toBe("PATCH");
    expect(JSON.parse(String(patch[1].body)).reviewerNote).toMatch(/^Lisensi akun tidak sesuai/);
    expect((await res.json()).error).not.toMatch(/license_|;/);
  });
  it("never marks the log if the persisted pack cannot be verified", async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("tenant-changes")) return Response.json({ changes: [change] });
      if (path.endsWith("profile-sync")) return Response.json({ profile });
      if (init.method === "POST") return Response.json({ ok: false }, { status: 503 });
      return Response.json({ provisionedPack: prior });
    });
    vi.stubGlobal("fetch", fetcher);
    expect((await POST(request())).status).toBe(503);
    expect(fetcher.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });

});
