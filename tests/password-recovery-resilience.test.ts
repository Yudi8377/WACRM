import { afterEach, describe, expect, it, vi } from "vitest";
import { sendTransactionalEmail } from "@/lib/transactional-email";

const config = {
  resendApiKey: "resend-test", brevoApiKey: "brevo-test", emailWebhookUrl: "",
  emailWebhookSecret: "", emailFromAddress: "security@example.com", emailFromName: "WACRM",
};
const message = { to: "client@example.com", subject: "Test", html: "hello", text: "hello", configOverride: config };

afterEach(() => vi.unstubAllGlobals());

describe("transactional email recovery", () => {
  it("uses the backup provider when the primary explicitly rejects the request", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('{"message":"unavailable"}', { status: 503 }))
      .mockResolvedValueOnce(new Response('{"messageId":"ok"}', { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendTransactionalEmail(message);
    expect(result).toMatchObject({ ok: true, provider: "brevo" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not risk duplicate emails after an ambiguous network failure", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network failure"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await sendTransactionalEmail(message);
    expect(result).toMatchObject({ ok: false, error: "EMAIL_OUTCOME_UNKNOWN" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports missing providers without sending", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const result = await sendTransactionalEmail({ ...message, configOverride: { ...config, resendApiKey: "", brevoApiKey: "" } });
    expect(result).toMatchObject({ ok: false, provider: "none" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
