import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveEdgeSessionToken, verifyCommercialSessionToken } from "@/lib/data-security";

const input = { email: "owner@example.com", tenantId: "t1", editionId: "pro" };
const SECRET = "edge-local-session-signing-key-0123456789";

afterEach(() => vi.unstubAllEnvs());

describe("resolveEdgeSessionToken", () => {
  it("signs with the edge's own key when configured, ignoring a backend token", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", SECRET);
    const token = resolveEdgeSessionToken(input, "backend.signed.token");
    expect(token).not.toBe("backend.signed.token");
    const verified = verifyCommercialSessionToken(token, { secret: SECRET });
    expect(verified.valid).toBe(true);
    if (verified.valid) expect(verified.payload.tenantId).toBe("t1");
  });

  it("relays the backend token only when this deployment has no signing key", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "");
    expect(resolveEdgeSessionToken(input, "backend.signed.token")).toBe("backend.signed.token");
  });

  it("returns null when there is neither a local key nor a backend token", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "");
    expect(resolveEdgeSessionToken(input, undefined)).toBeNull();
  });
});
