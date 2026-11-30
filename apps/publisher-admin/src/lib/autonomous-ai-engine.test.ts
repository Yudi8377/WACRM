import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAutonomousPolicy,
  handleAutonomousCustomerDataChanged,
  handleAutonomousIndustryProvisioned,
  handleAutonomousLicenseChanged,
  handleAutonomousTenantRegistered,
  resetAutonomousMemoryForTests,
  runAutonomousMultiAgentPatrol,
  updateAutonomousPolicy,
  type AutonomousTenantSnapshot,
} from "./publisher-autonomous-engine";
import { getClientChatStore, getNotificationLogStore } from "./publisher-whatsapp-server";
import type { CustomerChangeLogRecord } from "./tenant-change-engine";
import type { TenantIndustryProvisionRecord } from "./industry-templates";

describe("Publisher HQ — Autonomous Multi-Agent AI 24/7 Operations Engine", () => {
  beforeEach(() => {
    resetAutonomousMemoryForTests();
    getNotificationLogStore().length = 0;
    getClientChatStore().clear();
  });

  it("enables ALL 5 autonomous Multi-Agent AI operational pillars by default", () => {
    const policy = getAutonomousPolicy();
    expect(policy.enabled).toBe(true);
    expect(policy.autoExpiryAlerts).toBe(true);
    expect(policy.autoReplyClientChat).toBe(true);
    expect(policy.autoDataChangeAlerts).toBe(true);
    expect(policy.autoLicenseAndBillingAlerts).toBe(true);
    expect(policy.autoOnboardingAndProvisionAlerts).toBe(true);
  });

  it("autonomously dispatches welcome message to new WACRM registrant WA and deduplicates repeats", async () => {
    const tenant: AutonomousTenantSnapshot = {
      id: "ten-new-01",
      fullName: "Budi Santoso",
      businessName: "Toko Maju Jaya",
      email: "budi@majujaya.id",
      phone: "081234567890",
      editionId: "pro",
      licenseStatus: "trial",
      trialEndsAt: "2026-12-10T00:00:00.000Z",
      createdAt: "2026-11-26T02:00:00.000Z",
    };

    const first = await handleAutonomousTenantRegistered(tenant, { skipNeonSync: true });
    expect(first.dispatched).toBe(true);
    expect(first.log?.whatsapp).toBe("6281234567890");
    expect(first.log?.type).toBe("client_rights_welcome");

    const duplicate = await handleAutonomousTenantRegistered(tenant, { skipNeonSync: true });
    expect(duplicate.dispatched).toBe(false);
    expect(duplicate.skippedReason).toBe("already_dispatched");
  });

  it("autonomously dispatches license update directly via Meta Cloud API when configured", async () => {
    const mockFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ messages: [{ id: "wamid.AUTO_LICENSE_001" }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const outcome = await handleAutonomousLicenseChanged(
      {
        tenantId: "ten-lic-02",
        email: "owner@kliniksehat.id",
        clientName: "dr. Rina",
        companyName: "Klinik Sehat Mandiri",
        whatsapp: "085611223344",
        editionId: "enterprise",
        licenseStatus: "active",
        licenseKey: "WACRM-ENT-2026-AAAA-BBBB",
        expiresAt: "2027-11-26",
      },
      {
        gatewayOverride: {
          provider: "meta_cloud",
          metaPhoneNumberId: "1234567890123",
          metaAccessToken: "EAAG_MOCK_TOKEN_VALID_LONG",
        },
        fetcher: mockFetch,
        skipNeonSync: true,
      },
    );

    expect(outcome.dispatched).toBe(true);
    expect(outcome.log?.deliveryMode).toBe("meta_cloud_api");
    expect(outcome.log?.deliveryStatus).toBe("sent_api");
    expect(outcome.log?.externalMessageId).toBe("wamid.AUTO_LICENSE_001");
    expect(outcome.log?.message).toContain("WACRM-ENT-2026-AAAA-BBBB");
  });

  it("autonomously dispatches customer data change summary & industry template activation to client WA", async () => {
    const change: CustomerChangeLogRecord = {
      id: "chg-001",
      tenantId: "ten-chg-03",
      tenantEmail: "admin@berkah.id",
      businessName: "CV Berkah Abadi",
      changeType: "profile_updated",
      source: "client_settings",
      summary: "Perubahan domisili & NPWP",
      changedFields: [
        { field: "city", label: "Kota", before: "Surabaya", after: "Kediri" },
        { field: "businessName", label: "Nama Usaha", before: "Toko Berkah", after: "CV Berkah Abadi" },
      ],
      reviewStatus: "unread",
      reviewedBy: null,
      reviewedAt: null,
      reviewerNote: null,
      createdAt: "2026-11-26T04:00:00.000Z",
    };

    const chgRes = await handleAutonomousCustomerDataChanged(change, {
      whatsapp: "081399887766",
      clientName: "Hendra",
      skipNeonSync: true,
    });
    expect(chgRes.dispatched).toBe(true);
    expect(chgRes.log?.type).toBe("profile_data_change");
    expect(chgRes.log?.message).toContain("Surabaya");
    expect(chgRes.log?.message).toContain("Kediri");

    const provision: TenantIndustryProvisionRecord = {
      id: "prov-001",
      tenantId: "ten-chg-03",
      tenantEmail: "admin@berkah.id",
      companyName: "CV Berkah Abadi",
      templateId: "tpl-fnb",
      templateCode: "TPL-FNB-09A",
      templateName: "F&B & Katering",
      subSectorCode: "TPL-FNB-09A",
      subSectorName: "Restoran & Kafe",
      blueprintVersion: 1,
      modelId: "fnb_catering",
      editionId: "enterprise",
      paymentStatus: "verified_paid",
      paymentRef: "INV-2026-009",
      licenseKey: "WACRM-ENT-9999",
      includedTools: ["POS Meja & Dapur", "HPP Resep & Bahan Baku"],
      documentTemplates: ["Struk Dapur 58mm"],
      customCategories: [],
      customUnits: [],
      aiPromptContext: "F&B",
      provisionedBy: "Publisher HQ",
      provisionedAt: "2026-11-26T04:10:00.000Z",
      syncStatus: "synced_to_wacrm",
    };

    const provRes = await handleAutonomousIndustryProvisioned(provision, {
      whatsapp: "081399887766",
      clientName: "Hendra",
      skipNeonSync: true,
    });
    expect(provRes.dispatched).toBe(true);
    expect(provRes.log?.type).toBe("industry_pack_provisioned");
    expect(provRes.log?.message).toContain("Restoran & Kafe");
  });

  it("runs full 24/7 autonomous patrol across expiry, changes, welcomes & unanswered chats with zero duplicate sends", async () => {
    const nowIso = "2026-11-26T08:00:00.000Z";
    const tenants: AutonomousTenantSnapshot[] = [
      {
        id: "ten-exp-3d",
        fullName: "Sari Dewi",
        businessName: "Butik Sari",
        email: "sari@butiksari.id",
        phone: "081122334455",
        editionId: "pro",
        licenseStatus: "active",
        licenseKey: "WACRM-PRO-001",
        trialEndsAt: "2026-11-29T08:00:00.000Z", // H-3!
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "ten-free-umkm",
        fullName: "Warung Pak Eko",
        businessName: "Warung Eko",
        email: "eko@warung.id",
        phone: "081299001122",
        editionId: "starter",
        licenseStatus: "free_umkm",
        licenseKey: null,
        trialEndsAt: "2026-11-27T08:00:00.000Z", // Free UMKM should NOT get expiry warning
        createdAt: "2026-11-25T18:00:00.000Z", // Registered < 48h -> SHOULD get welcome!
      },
    ];

    const unreadChanges: CustomerChangeLogRecord[] = [
      {
        id: "chg-patrol-77",
        tenantId: "ten-exp-3d",
        tenantEmail: "sari@butiksari.id",
        businessName: "Butik Sari",
        changeType: "village_profile_updated",
        source: "client_village_census",
        summary: "Update kecamatan",
        changedFields: [{ field: "kecamatan", label: "Kecamatan", before: "Lama", after: "Pare" }],
        reviewStatus: "unread",
        reviewedBy: null,
        reviewedAt: null,
        reviewerNote: null,
        createdAt: "2026-11-26T06:00:00.000Z",
      },
    ];

    // Seed an unanswered inbound client chat thread
    getClientChatStore().set("sari@butiksari.id", {
      id: "cthread-sari",
      tenantId: "ten-exp-3d",
      clientName: "Sari Dewi",
      companyName: "Butik Sari",
      email: "sari@butiksari.id",
      whatsapp: "081122334455",
      editionId: "pro",
      licenseStatus: "active",
      licenseKey: "WACRM-PRO-001",
      expiresAt: "2026-11-29T08:00:00.000Z",
      channel: "whatsapp",
      autoReplyEnabled: true,
      status: "needs_human",
      unreadCount: 1,
      lastAgentName: "Menunggu",
      messages: [
        {
          id: "m-unanswered-1",
          sender: "client",
          text: "Bagaimana cara perpanjang lisensi Growth Pro sebelum kadaluarsa?",
          timestamp: "2026-11-26T07:30:00.000Z",
        },
      ],
      createdAt: "2026-11-26T07:30:00.000Z",
      updatedAt: "2026-11-26T07:30:00.000Z",
    });

    const firstRun = await runAutonomousMultiAgentPatrol({
      triggerSource: "vercel_cron",
      nowIso,
      tenantsOverride: tenants,
      changesOverride: unreadChanges,
      skipNeonSync: true,
    });

    expect(firstRun.expiryAlertsDispatched).toBe(1);
    expect(firstRun.changeAlertsDispatched).toBe(1);
    expect(firstRun.welcomeDispatched).toBe(1);
    expect(firstRun.chatRepliesDispatched).toBe(1);
    expect(firstRun.totalDispatched).toBe(4);

    // Second patrol on the same day must NOT duplicate any WA notifications!
    const secondRun = await runAutonomousMultiAgentPatrol({
      triggerSource: "dashboard_watchdog",
      nowIso,
      tenantsOverride: tenants,
      changesOverride: unreadChanges,
      skipNeonSync: true,
    });

    expect(secondRun.expiryAlertsDispatched).toBe(0);
    expect(secondRun.changeAlertsDispatched).toBe(0);
    expect(secondRun.welcomeDispatched).toBe(0);
    expect(secondRun.chatRepliesDispatched).toBe(0);
    expect(secondRun.skippedAlreadySent).toBe(3);

    // Policy toggle test: disabling autoExpiryAlerts prevents expiry dispatch cleanly
    resetAutonomousMemoryForTests();
    updateAutonomousPolicy({ autoExpiryAlerts: false });
    const policyRun = await runAutonomousMultiAgentPatrol({
      triggerSource: "manual_patrol",
      nowIso,
      tenantsOverride: tenants,
      changesOverride: [],
      skipNeonSync: true,
    });
    expect(policyRun.expiryAlertsDispatched).toBe(0);
  });
});
