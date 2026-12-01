import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublisherSyncSecret, verifyPublisherSyncSecret } from "@/lib/publisher-sync";

describe("production Publisher authentication", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("fails closed without a dedicated secret, even when a cron secret exists", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "");
    vi.stubEnv("CRON_SECRET", "separate-cron-secret");
    expect(getPublisherSyncSecret()).toBe("");
    expect(verifyPublisherSyncSecret(new Request("https://example.test", { headers: { "x-publisher-sync-secret": "wacrm-publisher-sync-v42-default-key" } }))).toBe(false);
  });
  it("rejects the published default even if configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "wacrm-publisher-sync-v42-default-key");
    expect(getPublisherSyncSecret()).toBe("");
  });
  it("accepts only the configured secret", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PUBLISHER_SYNC_SECRET", "a-distinct-production-test-secret");
    expect(verifyPublisherSyncSecret(new Request("https://example.test", { headers: { "x-publisher-sync-secret": "a-distinct-production-test-secret" } }))).toBe(true);
    expect(verifyPublisherSyncSecret(new Request("https://example.test", { headers: { "x-publisher-sync-secret": "wrong" } }))).toBe(false);
  });
});
