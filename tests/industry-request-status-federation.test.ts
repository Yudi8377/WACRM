import { describe, expect, it, vi } from "vitest";
const federate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ isDatabaseConfigured: () => false }));
vi.mock("@/lib/auth-federation", () => ({ federateApiRequest: federate }));
import { GET } from "@/app/api/tenant/industry-request-status/route";

describe("industry request status without a local database", () => {
  it("forwards the request with the session cookie to the federated backend", async () => {
    federate.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, used: 0 }), { status: 200 }));
    const res = await GET(new Request("https://edge.example/api/tenant/industry-request-status?email=a@b.co", { headers: { cookie: "wacrm_commercial=x" } }));
    expect(federate).toHaveBeenCalledWith(
      expect.any(Request),
      "/api/tenant/industry-request-status?email=a@b.co",
      expect.objectContaining({ method: "GET", forwardHeaders: expect.arrayContaining(["cookie"]) }),
    );
    expect(res.status).toBe(200);
  });
});
