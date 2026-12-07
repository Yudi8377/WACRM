import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => false, getDbPool: () => { throw new Error("no db"); } }));
vi.mock("@/lib/auth", () => ({ isAuthConfigured: () => false }));
vi.mock("@/lib/commercial-runtime-config", () => ({
  getEffectiveCommercialConfig: async () => {
    throw new Error("config store unavailable");
  },
}));

import { POST } from "@/app/api/auth/forgot-password/route";

afterEach(() => vi.unstubAllEnvs());

describe("forgot-password error responses", () => {
  it("answers with a JSON error instead of an HTML page when an unexpected failure occurs", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await POST(
      new Request("https://example.com/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "request", email: "owner@example.com" }),
      }),
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe("RESET_INTERNAL_ERROR");
    expect(typeof body.error).toBe("string");
  });
});
