import { afterEach, describe, expect, it, vi } from "vitest";
import { adminAllowed, adminConfigured, adminCookie, hasAdminSession, issueAdminSession, sameOrigin, verifyAdminSession } from "./admin-session";
afterEach(() => vi.unstubAllEnvs());
describe("Publisher admin authorization", () => {
  it("fails closed with no configured allowlist and secret", () => {
    vi.stubEnv("PUBLISHER_ADMIN_EMAILS", ""); vi.stubEnv("PUBLISHER_ADMIN_SESSION_SECRET", ""); vi.stubEnv("PUBLISHER_SYNC_SECRET", "");
    expect(adminConfigured()).toBe(false); expect(verifyAdminSession("anything")).toBe(false);
  });
  it("derives a session key only from a sufficiently long non-default sync secret", () => {
    vi.stubEnv("PUBLISHER_ADMIN_EMAILS", "admin@example.com"); vi.stubEnv("PUBLISHER_ADMIN_SESSION_SECRET", "");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "wacrm-publisher-sync-v42-default-key");
    expect(adminConfigured()).toBe(false);
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "a-long-independent-test-secret-1234567890");
    expect(adminConfigured()).toBe(true);
    expect(verifyAdminSession(issueAdminSession("admin@example.com"))).toBe(true);
  });
  it("requires an allowed account and rejects tampering and removed admins", () => {
    vi.stubEnv("PUBLISHER_ADMIN_EMAILS", "admin@example.com"); vi.stubEnv("PUBLISHER_ADMIN_SESSION_SECRET", "a-long-test-secret-not-a-real-secret-123");
    expect(adminAllowed("ADMIN@example.com")).toBe(true);
    const token = issueAdminSession("admin@example.com");
    expect(verifyAdminSession(token)).toBe(true);
    expect(verifyAdminSession(token + "x")).toBe(false);
    expect(hasAdminSession(new Request("https://hq.example.com", { headers: { cookie: adminCookie(token).split(";")[0] } }))).toBe(true);
    vi.stubEnv("PUBLISHER_ADMIN_EMAILS", "other@example.com");
    expect(verifyAdminSession(token)).toBe(false);
  });
  it("rejects cross-origin and missing-origin changes", () => {
    expect(sameOrigin(new Request("https://hq.example.com/api/test", { headers: { origin: "https://hq.example.com" } }))).toBe(true);
    expect(sameOrigin(new Request("https://hq.example.com/api/test", { headers: { origin: "https://evil.example" } }))).toBe(false);
    expect(sameOrigin(new Request("https://hq.example.com/api/test"))).toBe(false);
  });
});
