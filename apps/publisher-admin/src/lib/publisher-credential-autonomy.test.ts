import { describe, expect, it } from "vitest";
import {
  evaluatePublisherCredentialDecision,
  generateWacrmClientMultiAgentReply,
} from "./publisher-client-ai-engine";
import {
  getClientChatStore,
  processInboundClientChat,
  recordServerNotificationLog,
} from "./publisher-whatsapp-server";

describe("Publisher HQ Auto-Reply Chat Klien 24/7 — True Autonomous Inbound+Outbound & Strict Credential Gate", () => {
  it("handles routine technical troubleshooting & operational queries 100% autonomously without human click", () => {
    const routineCases = [
      "Aplikasi error tidak bisa cetak printer thermal bluetooth 58mm",
      "Suara AI Companion tidak keluar di HP Android saya, ada bug?",
      "Bagaimana cara tambah admin kasir baru di WACRM?",
      "Cara install Android APK WACRM v5.3.5 yang benar",
      "Kapan tanggal kadaluarsa lisensi akun saya?",
    ];

    for (const msg of routineCases) {
      const gate = evaluatePublisherCredentialDecision(msg);
      expect(gate.required).toBe(false);

      const reply = generateWacrmClientMultiAgentReply(msg, {
        clientName: "Yudi",
        companyName: "CYBERMEDIA Nusantara",
        editionId: "pro",
        licenseStatus: "active",
      });
      expect(reply.needsHumanEscalation).toBe(false);
      expect(reply.reply.length).toBeGreaterThan(40);
    }
  });

  it("pauses strictly for human Admin authority on important & highly credential matters", () => {
    const credentialCases: Array<[string, string]> = [
      ["Saya minta refund pembayaran Growth Pro karena salah transfer", "refund_billing_dispute"],
      ["Tolong hapus akun dan hapus data database perusahaan saya permanen", "account_data_deletion"],
      ["Tolong reset password owner dan ganti email owner serta kirim API key", "credential_security_ownership"],
      ["Akun saya di suspend, tolong cabut suspend sekarang", "license_suspend_override"],
      ["Kami butuh kontrak khusus MoU dan diskon korporat untuk 50 cabang", "legal_custom_contract"],
      ["Tolong hubungkan ke admin manusia / owner langsung sekarang", "explicit_owner_escalation"],
    ];

    for (const [msg, expectedCategory] of credentialCases) {
      const gate = evaluatePublisherCredentialDecision(msg);
      expect(gate.required).toBe(true);
      expect(gate.category).toBe(expectedCategory);

      const reply = generateWacrmClientMultiAgentReply(msg, {
        clientName: "Yudi",
        companyName: "CYBERMEDIA Nusantara",
        editionId: "enterprise",
        licenseStatus: "active",
      });
      expect(reply.needsHumanEscalation).toBe(true);
      expect(reply.escalationCategory).toBe(expectedCategory);
      expect(reply.escalationReason).toBeTruthy();
    }
  });

  it("unifies BOTH autonomous inbound replies AND autonomous outbound notifications in ClientChatThread", async () => {
    getClientChatStore().clear();

    // 1. Autonomous Inbound chat -> auto-reply immediately
    const inbound = await processInboundClientChat({
      message: "Bagaimana cara install Android APK v5.3.5?",
      channel: "whatsapp",
      clientName: "Budi Santoso",
      companyName: "PT CyberMedia Jaya",
      email: "budi@cybermedia.id",
      whatsapp: "081234567890",
      editionId: "pro",
      sendReplyToWhatsapp: false,
    });
    expect(inbound.thread.status).toBe("ai_handled");
    expect(inbound.thread.autonomousInboundCount).toBe(1);
    expect(inbound.aiReply?.needsHumanEscalation).toBe(false);

    // 2. Autonomous Outbound dispatch (e.g. expiry warning / rights alert) -> automatically mirrored into same thread!
    recordServerNotificationLog({
      tenantId: "tenant-cm-1",
      clientName: "Budi Santoso",
      companyName: "PT CyberMedia Jaya",
      email: "budi@cybermedia.id",
      whatsapp: "081234567890",
      type: "license_expiry_warning",
      title: "Peringatan Kadaluarsa H-7",
      message: "Halo Bapak Budi Santoso, masa aktif paket Growth Pro tersisa 7 hari.",
      agentId: "ai_retention",
      agentName: "Damar AI · Client Rights & Renewal Guardian",
      result: {
        deliveryMode: "whatsapp_deeplink",
        deliveryStatus: "queued_deeplink",
        externalMessageId: null,
        whatsappUrl: "https://wa.me/6281234567890",
        errorDetail: null,
      },
    });

    const unifiedThread = getClientChatStore().get("budi@cybermedia.id");
    expect(unifiedThread).toBeDefined();
    expect(unifiedThread!.status).toBe("ai_handled");
    expect(unifiedThread!.autonomousInboundCount).toBe(1);
    expect(unifiedThread!.autonomousOutboundCount).toBe(1);
    expect(unifiedThread!.messages).toHaveLength(3); // 1 inbound + 1 auto-reply + 1 autonomous outbound
    expect(unifiedThread!.messages[2].direction).toBe("outbound_autonomous");
  });
});
