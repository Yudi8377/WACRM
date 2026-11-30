import { afterEach, describe, expect, it, vi } from "vitest";
import {
  composeClientRightsWhatsappMessage,
  generateWacrmClientMultiAgentReply,
  scanClientExpiryAlerts,
} from "@/lib/publisher-client-ai-engine";
import { buildInitialPublisherState } from "@/lib/publisher-store";
import { GET as clientChatGet, PATCH as clientChatPatch, POST as clientChatPost } from "@/app/api/client-chat/route";
import { GET as waWebhookGet, POST as waWebhookPost } from "@/app/api/whatsapp/webhook/route";
import { POST as waDispatchPost } from "@/app/api/whatsapp/dispatch/route";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Publisher HQ Multi-Agent AI Client Auto-Reply & WhatsApp Rights Notifier", () => {
  it("routes installation, form-filling, expiry/rights, printer, and billing client questions to the right specialized AI agent", () => {
    const apkReply = generateWacrmClientMultiAgentReply(
      "Bagaimana cara install Android APK WACRM v5.3.5 di HP saya?",
      { clientName: "Nofan", companyName: "Formaelan Interior" },
    );
    expect(apkReply.agentId).toBe("ai_onboarding");
    expect(apkReply.reply).toContain("Google Chrome");
    expect(apkReply.reply).toContain("5.3.5");

    const formReply = generateWacrmClientMultiAgentReply(
      "Tolong pandu cara pengisian formulir pendaftaran & bidang usaha 12 sektor yang benar",
      { clientName: "Aris", companyName: "MMURIA ARCH" },
    );
    expect(formReply.agentId).toBe("ai_concierge");
    expect(formReply.reply).toContain("12 Sektor");
    expect(formReply.reply).toContain("Domisili");

    const productFormReply = generateWacrmClientMultiAgentReply(
      "Bagaimana cara isi form tambah produk SKU dan stok agar tidak salah?",
      { clientName: "Aris", companyName: "MMURIA ARCH" },
    );
    expect(productFormReply.agentId).toBe("ai_concierge");
    expect(productFormReply.intent).toBe("form_guide_product");
    expect(productFormReply.reply).toContain("HPP");

    const expiryReply = generateWacrmClientMultiAgentReply(
      "Kapan tanggal kadaluarsa lisensi akun saya dan apa saja hak klien saya?",
      {
        clientName: "Nofan Andi",
        companyName: "Formaelan Interior Design",
        editionId: "sovereign",
        licenseStatus: "active",
        licenseKey: "WACRM-SOV-261230-9999-6EF937A7",
        expiresAt: "2026-12-30",
        maxSeats: 9999,
      },
    );
    expect(expiryReply.agentId).toBe("ai_retention");
    expect(expiryReply.reply).toContain("Formaelan Interior Design");
    expect(expiryReply.reply).toContain("WACRM-SOV-261230-9999-6EF937A7");
    expect(expiryReply.reply).toContain("Hak Resmi Klien");

    const billingReply = generateWacrmClientMultiAgentReply(
      "Bagaimana cara bayar invoice tagihan perpanjangan via QRIS?",
      { clientName: "Joko", companyName: "PT MBC" },
    );
    expect(billingReply.agentId).toBe("ai_followup");
    expect(billingReply.reply).toContain("QRIS");
  });

  it("composes personalized WhatsApp client-rights notifications for expiry, license change, and profile change", () => {
    const exp = composeClientRightsWhatsappMessage({
      type: "license_expiry_warning",
      clientName: "Joko Tri Cahyono",
      companyName: "PT MBC Bojonegoro",
      editionId: "sovereign",
      licenseKey: "WACRM-SOV-271129-9999-6694F619",
      expiresAt: "2026-12-03",
      daysRemaining: 3,
    });
    expect(exp.agentId).toBe("ai_retention");
    expect(exp.message).toContain("H-3");
    expect(exp.message).toContain("WACRM-SOV-271129-9999-6694F619");
    expect(exp.message).toContain("PERPANJANG");

    const prof = composeClientRightsWhatsappMessage({
      type: "profile_data_change",
      clientName: "Dwi Wahyudi",
      companyName: "AkVisio",
      changedFieldsSummary: '• Alamat: "Kediri" → "Jl. Merdeka No. 10, Kediri"',
    });
    expect(prof.message).toContain("PERUBAHAN DATA PROFIL KLIEN");
    expect(prof.message).toContain("Jl. Merdeka No. 10, Kediri");
    expect(prof.message).toContain("TIDAK KENAL");
  });

  it("scans expiring client licenses accurately and deduplicates alerts already sent today", () => {
    const state = buildInitialPublisherState();
    const nowMs = Date.parse("2026-11-30T00:00:00Z");
    // Override ten-001 license to expire in 3 days and ten-002 to expire in 60 days
    const customLicenses = state.licenses.map((l, idx) =>
      idx === 0
        ? { ...l, status: "active" as const, expiresAt: "2026-12-03" }
        : idx === 1
          ? { ...l, status: "active" as const, expiresAt: "2027-02-01" }
          : { ...l, status: "active" as const, expiresAt: "2027-05-01" },
    );
    const alerts = scanClientExpiryAlerts(state.tenants, customLicenses, [], nowMs);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].licenseId).toBe(customLicenses[0].id);
    expect(alerts[0].urgency).toBe("urgent_3d");
    expect(alerts[0].daysRemaining).toBe(3);

    // Passing existing log with the same dedupeKey skips duplicate spam
    const afterDedup = scanClientExpiryAlerts(
      state.tenants,
      customLicenses,
      [
        {
          id: "log-1",
          tenantId: alerts[0].tenantId,
          clientName: alerts[0].clientName,
          companyName: alerts[0].companyName,
          email: alerts[0].email,
          whatsapp: alerts[0].whatsapp,
          type: "license_expiry_warning",
          title: "Sent",
          message: "Sent",
          agentId: "ai_retention",
          agentName: "Damar AI",
          deliveryMode: "whatsapp_deeplink",
          deliveryStatus: "queued_deeplink",
          whatsappUrl: "https://wa.me/628123",
          dedupeKey: alerts[0].dedupeKey,
          createdAt: "2026-11-30T01:00:00Z",
        },
      ],
      nowMs,
    );
    expect(afterDedup).toHaveLength(0);
  });

  it("handles POST/GET/PATCH /api/client-chat end-to-end with instant Multi-Agent AI auto-reply", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, tenants: [] }), { status: 200 }),
    ) as unknown as typeof fetch;

    const postRes = await clientChatPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/client-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: "Bagaimana cara isi form pendaftaran & pilih 12 bidang usaha?",
          channel: "client_app",
          clientName: "Nofan",
          companyName: "Formaelan Interior",
          email: "formaelan-test@gmail.com",
          whatsapp: "087770176553",
          editionId: "sovereign",
          expiresAt: "2026-12-30",
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const postJson = (await postRes.json()) as {
      ok: boolean;
      thread: { id: string; messages: Array<{ sender: string }> };
      aiReply: { agentId: string; reply: string };
    };
    expect(postJson.ok).toBe(true);
    expect(postJson.aiReply.agentId).toBe("ai_concierge");
    expect(postJson.thread.messages.length).toBeGreaterThanOrEqual(2);

    const getRes = await clientChatGet(
      new Request("https://wacrm-publisher-hq.vercel.app/api/client-chat?email=formaelan-test@gmail.com"),
    );
    const getJson = (await getRes.json()) as { ok: boolean; threads: Array<{ id: string }> };
    expect(getJson.ok).toBe(true);
    expect(getJson.threads.some((t) => t.id === postJson.thread.id)).toBe(true);

    const patchRes = await clientChatPatch(
      new Request("https://wacrm-publisher-hq.vercel.app/api/client-chat", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "admin_reply",
          threadId: postJson.thread.id,
          message: "Halo Pak Nofan, admin HQ ikut membantu ya!",
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
  });

  it("verifies Meta Cloud API webhook GET challenge and auto-replies to inbound Meta & Evolution WA messages", async () => {
    const verifyRes = await waWebhookGet(
      new Request(
        "https://wacrm-publisher-hq.vercel.app/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wacrm-publisher-hq-wa-verify-2026&hub.challenge=CHALLENGE_999",
      ),
    );
    expect(verifyRes.status).toBe(200);
    expect(await verifyRes.text()).toBe("CHALLENGE_999");

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, tenants: [] }), { status: 200 }),
    ) as unknown as typeof fetch;

    const metaPostRes = await waWebhookPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/whatsapp/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entry: [
            {
              changes: [
                {
                  value: {
                    contacts: [{ wa_id: "6285194593179", profile: { name: "Aris Suwanto" } }],
                    messages: [
                      {
                        from: "6285194593179",
                        type: "text",
                        text: { body: "Cara install Android APK v5.3.5 gimana ya?" },
                      },
                    ],
                  },
                },
              ],
            },
          ],
        }),
      }),
    );
    const metaJson = (await metaPostRes.json()) as {
      ok: boolean;
      processed: number;
      results: Array<{ intent: string; agentName: string }>;
    };
    expect(metaJson.ok).toBe(true);
    expect(metaJson.processed).toBe(1);
    expect(metaJson.results[0].intent).toBe("install_android_apk");

    const evoPostRes = await waWebhookPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/whatsapp/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          event: "messages.upsert",
          data: {
            key: { remoteJid: "6285235356666@s.whatsapp.net", fromMe: false },
            pushName: "Joko Tri",
            message: { conversation: "Kapan tanggal kadaluarsa lisensi akun saya?" },
          },
        }),
      }),
    );
    const evoJson = (await evoPostRes.json()) as {
      ok: boolean;
      processed: number;
      results: Array<{ intent: string }>;
    };
    expect(evoJson.ok).toBe(true);
    expect(evoJson.processed).toBe(1);
    expect(evoJson.results[0].intent).toBe("client_rights_and_expiry");
  });

  it("dispatches WhatsApp notifications via Meta Cloud API when configured and falls back cleanly to wa.me deep-link in Rp 0 mode", async () => {
    // 1. Rp 0 fallback mode
    const resZero = await waDispatchPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/whatsapp/dispatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              tenantId: "ten-live-1",
              clientName: "Nofan",
              companyName: "Formaelan Interior",
              email: "formaelan@gmail.com",
              whatsapp: "087770176553",
              type: "license_expiry_warning",
              editionId: "sovereign",
              expiresAt: "2026-12-30",
              daysRemaining: 3,
            },
          ],
          gatewayOverride: { provider: "deeplink_only" },
        }),
      }),
    );
    expect(resZero.status).toBe(200);
    const zeroJson = (await resZero.json()) as {
      ok: boolean;
      queuedDeeplinkCount: number;
      logs: Array<{ whatsappUrl: string; deliveryMode: string }>;
    };
    expect(zeroJson.ok).toBe(true);
    expect(zeroJson.queuedDeeplinkCount).toBe(1);
    expect(zeroJson.logs[0].whatsappUrl).toContain("https://wa.me/6287770176553?text=");

    // 2. Meta Cloud API auto-send mode
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ messages: [{ id: "wamid.HBgLNTI..." }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const resMeta = await waDispatchPost(
      new Request("https://wacrm-publisher-hq.vercel.app/api/whatsapp/dispatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              tenantId: "ten-live-1",
              clientName: "Nofan",
              companyName: "Formaelan Interior",
              email: "formaelan@gmail.com",
              whatsapp: "087770176553",
              type: "license_status_change",
              editionId: "sovereign",
              licenseStatus: "active",
              licenseKey: "WACRM-SOV-261230-9999-6EF937A7",
              expiresAt: "2026-12-30",
            },
          ],
          gatewayOverride: {
            provider: "meta_cloud",
            metaPhoneNumberId: "109876543210987",
            metaAccessToken: "EAAG_TEST_META_ACCESS_TOKEN_12345",
            metaGraphVersion: "v21.0",
          },
        }),
      }),
    );
    const metaJson = (await resMeta.json()) as {
      ok: boolean;
      sentApiCount: number;
      logs: Array<{ externalMessageId: string; deliveryStatus: string }>;
    };
    expect(metaJson.ok).toBe(true);
    expect(metaJson.sentApiCount).toBe(1);
    expect(metaJson.logs[0].deliveryStatus).toBe("sent_api");
    expect(metaJson.logs[0].externalMessageId).toBe("wamid.HBgLNTI...");
  });
});
