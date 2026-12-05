import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => ({ backend: "https://backend.example" }));
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => false }));
vi.mock("@/lib/publisher-sync", async (importOriginal) => { const original = await importOriginal<typeof import("@/lib/publisher-sync")>(); return { ...original, authenticateRegisteredTenant: vi.fn().mockResolvedValue({ ok: false, error: "belum terdaftar" }) }; });
// Federation is tested separately in real server runtime; here ensure the edge
// relays the backend session instead of trying to sign with a different secret.
vi.mock("@/lib/auth-federation", () => ({ federateCommercialSignIn: vi.fn().mockResolvedValue({ attempted: true, ok: true, tenant: { id: "t1", email: "owner@example.com", editionId: "pro" }, sessionToken: "backend.signed.token" }) }));
import { POST } from "@/app/api/auth/commercial-signin/route";
import { verifyCommercialSessionToken } from "@/lib/data-security";
afterEach(() => vi.unstubAllEnvs());
describe("federated commercial session", () => {
  it("sets a backend-issued session even without a local signing key", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AUTH_SECRET", ""); vi.stubEnv("BETTER_AUTH_SECRET", ""); vi.stubEnv("PUBLISHER_SYNC_SECRET", "");
    const res = await POST(new Request("https://edge.example/api/auth/commercial-signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password123" }) }));
    expect(res.status).toBe(200); expect(res.headers.get("set-cookie")).toContain("wacrm_csess=backend.signed.token"); expect(res.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("signs the edge session with its own key when one is configured, so a backend secret mismatch cannot void it", async () => {
    const secret = "edge-local-session-signing-key-0123456789";
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AUTH_SECRET", secret);
    const res = await POST(new Request("https://edge.example/api/auth/commercial-signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password123" }) }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    const token = decodeURIComponent(cookie.match(/wacrm_csess=([^;]+)/)?.[1] ?? "");
    expect(token).not.toBe("backend.signed.token");
    const verified = verifyCommercialSessionToken(token, { secret });
    expect(verified.valid).toBe(true);
    if (verified.valid) expect(verified.payload.tenantId).toBe("t1");
  });
});
