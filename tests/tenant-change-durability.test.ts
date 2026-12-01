import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => false, getDbPool: () => { throw new Error("offline"); } }));
import { listTenantChangeLogs, recordTenantChangeLog, resetMemoryTenantChangeLogsForTest, updateTenantChangeReview } from "@/lib/tenant-change-log";
afterEach(() => { vi.unstubAllEnvs(); resetMemoryTenantChangeLogsForTest(); });
describe("durable industry change logs", () => {
  it("does not claim persistence, return stale logs, or mark them reviewed when storage is unavailable in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(recordTenantChangeLog({ tenantId: "t", tenantEmail: "a@example.com", businessName: "A", changeType: "profile_updated", source: "client_settings", summary: "request", changedFields: [], requireDurable: true })).rejects.toThrow();
    await expect(listTenantChangeLogs({ email: "a@example.com" })).rejects.toThrow();
    await expect(updateTenantChangeReview({ id: "test-id", reviewStatus: "synced_to_crm" })).rejects.toThrow();
    await expect(updateTenantChangeReview({ markAllRead: true, reviewStatus: "acknowledged" })).rejects.toThrow();
  });
});
