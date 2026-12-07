import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => false, getDbPool: () => { throw new Error("no db"); } }));
vi.mock("@/lib/auth", () => ({ isAuthConfigured: () => false }));

import { POST } from "@/app/api/auth/forgot-password/route";

const body = JSON.stringify({ action: "request", email: "owner@example.com" });
const request = () =>
  POST(new Request("https://edge.example/api/auth/forgot-password", { method: "POST", headers: { "content-type": "application/json" }, body }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("forgot-password on the edge", () => {
  it("returns a clear retryable error when the backend cannot be reached, not an email-config message", async () => {
    vi.stubEnv("VITEST", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEON_AUTH_BACKEND_URL", "https://backend.example");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const res = await request();
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.code).toBe("RESET_BACKEND_UNREACHABLE");
    expect(data.error).not.toContain("belum");
  });

  it("relays the backend answer unchanged when the backend responds", async () => {
    vi.stubEnv("VITEST", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEON_AUTH_BACKEND_URL", "https://backend.example");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, message: "sent" }), { status: 200 })));
    const res = await request();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: "sent" });
  });
});
