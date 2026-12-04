import { describe, expect, it } from "vitest";
import { federatedClientIpHeaders } from "@/lib/auth-federation";

describe("federated requests keep the real client address", () => {
  it("prefers the edge-provided client address", () => {
    const req = new Request("https://edge.example/x", {
      headers: { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.2" },
    });
    expect(federatedClientIpHeaders(req)).toEqual({ "x-forwarded-for": "203.0.113.7" });
  });

  it("falls back to x-forwarded-for and never forwards an unknown placeholder", () => {
    expect(federatedClientIpHeaders(new Request("https://e.x/", { headers: { "x-forwarded-for": "198.51.100.2, 10.0.0.1" } })))
      .toEqual({ "x-forwarded-for": "198.51.100.2" });
    expect(federatedClientIpHeaders(new Request("https://e.x/", { headers: { "x-real-ip": "unknown" } }))).toEqual({});
    expect(federatedClientIpHeaders(new Request("https://e.x/"))).toEqual({});
  });
});
