import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  scrubDemoFifoBatches,
  scrubDemoHrdState,
  scrubDemoMarketingInitiatives,
  scrubDemoPaymentAccounts,
  scrubDemoShipmentTrackings,
  scrubDemoStoreProfile,
  scrubDemoWorkspaceState,
  type CleanWorkspaceStateShape,
} from "@/lib/demo-data-cleaner";
import { buildCleanWorkspaceState, createDemoWorkspaceAdapter } from "@/lib/demo-store";
import { getDefaultMarketingInitiatives } from "@/lib/enterprise-marketing-strategy";
import { loadFifoBatches } from "@/lib/fifo-inventory";
import { getDefaultHrdState } from "@/lib/hrd-payroll";
import { resetMemoryTenantRegistryForTest, recordTenantRegistration } from "@/lib/publisher-sync";
import { buildCorporateFinancialStatements } from "@/lib/sovereign-corporate";
import { getDefaultMasterData, getDefaultStoreProfile } from "@/lib/store-profile";
import { loadStoredSuperAdminTenants } from "@/lib/super-admin";
import {
  autoSyncTenantDomicileToVillage,
  backfillRegisteredTenantsToVillage,
  deriveVillageCodeFromDomicile,
  listVillageUmkmProfiles,
  recordVillageTransactionSignal,
  resetMemoryVillageProfilesForTest,
} from "@/lib/village-sync";

const REPO_ROOT = process.cwd();

describe("Zero-Demo Clean Install, Non-Destructive Scrubbing, Empty Team & Auto Domicile Sync", () => {
  it("1. Fresh install initializes every client store cleanly with zero sample/demo data and empty team", async () => {
    const adapter = createDemoWorkspaceAdapter();
    await adapter.resetDemo?.();
    const snap = await adapter.loadAll();

    // 9 AI agents remain ready; every business/team/demo dataset starts empty
    expect(snap.aiAgents).toHaveLength(9);
    expect(snap.members).toHaveLength(0);
    expect(snap.contacts).toHaveLength(0);
    expect(snap.conversations).toHaveLength(0);
    expect(snap.channels).toHaveLength(0);
    expect(snap.products).toHaveLength(0);
    expect(snap.suppliers).toHaveLength(0);
    expect(snap.orders).toHaveLength(0);
    expect(snap.accountingEntries).toHaveLength(0);
    expect(snap.quickReplies).toHaveLength(0);
    expect(snap.templates).toHaveLength(0);
    expect(snap.aiKnowledge).toHaveLength(0);
    expect(snap.aiIncidents).toHaveLength(0);
    expect(snap.financialReport.isBalanced).toBe(true);

    // Store profile & master data contain ZERO "Toko Berkah Nusantara" placeholders
    const profile = getDefaultStoreProfile();
    expect(profile.businessName).toBe("");
    expect(profile.email).toBe("");
    expect(profile.address).toBe("");
    expect(JSON.stringify(profile).toLowerCase()).not.toContain("toko berkah nusantara");

    const master = getDefaultMasterData();
    expect(master.paymentAccounts.some((a) => a.accountHolder.includes("Toko Berkah"))).toBe(false);
    expect(master.paymentAccounts).toHaveLength(1);
    expect(master.paymentAccounts[0].method).toBe("cash");

    // HRD, FIFO, Marketing, Super Admin start cleanly empty
    const hrd = getDefaultHrdState();
    expect(hrd.employees).toHaveLength(0);
    expect(hrd.attendance).toHaveLength(0);
    expect(hrd.leaveRequests).toHaveLength(0);
    expect(hrd.adjustments).toHaveLength(0);
    expect(hrd.kpiEvaluations).toHaveLength(0);

    expect(loadFifoBatches("fresh-tenant", [])).toHaveLength(0);
    expect(getDefaultMarketingInitiatives()).toHaveLength(0);
    expect(loadStoredSuperAdminTenants()).toHaveLength(0);

    // Corporate financial statements start at Rp 0 (no fabricated Rp 15M/Rp 25M defaults) and stay balanced
    const corp = buildCorporateFinancialStatements({
      summary: snap.financialReport,
      orders: [],
      products: [],
      entries: [],
    });
    expect(corp.balanceSheet.totalAssetsIdr).toBe(0);
    expect(corp.balanceSheet.totalLiabilitiesIdr).toBe(0);
    expect(corp.balanceSheet.totalEquityIdr).toBe(0);
    expect(corp.balanceSheet.isBalanced).toBe(true);
  });

  it("2. Surgical non-destructive scrubber removes 100% of built-in demo data while preserving 100% of user-entered data", () => {
    const base = buildCleanWorkspaceState("Toko Berkah Nusantara");
    const mixed: CleanWorkspaceStateShape = {
      ...base,
      contacts: [
        // Legacy demo contact (MUST be removed)
        {
          id: "10000000-0000-4000-8000-000000000001",
          displayName: "Siti Rahmawati",
          phoneE164: "+6281234560001",
          email: "siti.rahma@tokoberkah.id",
          company: "Toko Berkah Jaya",
          lifecycleStage: "vip",
          tags: ["vip"],
          notes: "",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
        // Real user-created contact (MUST be preserved)
        {
          id: "user-contact-001",
          displayName: "Pak Haryono (Pelanggan Asli)",
          phoneE164: "+6285200011223",
          email: "haryono@warungsumber.id",
          company: "Warung Sumber Rejeki",
          lifecycleStage: "customer",
          tags: ["grosir"],
          notes: "Langganan tetap",
          createdAt: "2026-06-01T00:00:00Z",
          updatedAt: "2026-06-01T00:00:00Z",
        },
      ],
      members: [
        // Built-in demo members (MUST be removed)
        {
          id: "mem-demo-1",
          userId: "40000000-0000-4000-8000-000000000001",
          displayName: "Yudi (Owner)",
          role: "owner",
          status: "active",
          createdAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "mem-demo-2",
          userId: "40000000-0000-4000-8000-000000000002",
          displayName: "Rina CS",
          role: "admin",
          status: "active",
          createdAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "mem-demo-3",
          userId: "40000000-0000-4000-8000-000000000003",
          displayName: "Dika Sales",
          role: "agent",
          status: "active",
          createdAt: "2026-01-01T00:00:00Z",
        },
        // Real user-added member (MUST be preserved)
        {
          id: "mem-real-1",
          userId: "real-user-uuid-99",
          displayName: "Mbak Ani (Kasir Toko)",
          role: "agent",
          status: "active",
          createdAt: "2026-07-01T00:00:00Z",
        },
      ],
      products: [
        // Legacy demo product (MUST be removed)
        {
          id: "60000000-0000-4000-8000-000000000002",
          sku: "KOPI-GAYO",
          name: "Kopi Arabika Gayo 1Kg",
          category: "Minuman",
          description: "",
          unit: "kg",
          unitPrice: 185000,
          costPrice: 115000,
          stockQty: 50,
          minStock: 10,
          isActive: true,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
        // Real user-added product (MUST be preserved)
        {
          id: "user-prod-001",
          sku: "BERAS-5KG",
          name: "Beras Pandan Wangi 5Kg",
          category: "Sembako",
          description: "Produk asli toko",
          unit: "karung",
          unitPrice: 78000,
          costPrice: 68000,
          stockQty: 120,
          minStock: 20,
          isActive: true,
          createdAt: "2026-06-01T00:00:00Z",
          updatedAt: "2026-06-01T00:00:00Z",
        },
      ],
      orders: [
        {
          id: "80000000-0000-4000-8000-000000000001",
          invoiceNumber: "INV-20261126-1001",
          conversationId: null,
          contactId: null,
          customerName: "Siti Rahmawati",
          customerPhone: "+6281234560001",
          shippingAddress: "Jl. Sudirman",
          channel: "whatsapp",
          paymentMethod: "qris",
          paymentStatus: "paid",
          orderStatus: "completed",
          subtotal: 285000,
          discountAmount: 0,
          taxAmount: 0,
          shippingCost: 0,
          totalAmount: 285000,
          qrPayload: "QR",
          trackingCode: null,
          shippingCourier: "JNE",
          shippingService: "REG",
          aiGenerated: false,
          fraudRiskScore: 0,
          notes: "",
          paidAt: "2026-01-01T00:00:00Z",
          items: [],
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "user-order-001",
          invoiceNumber: "INV-REAL-2026-009",
          conversationId: null,
          contactId: "user-contact-001",
          customerName: "Pak Haryono (Pelanggan Asli)",
          customerPhone: "+6285200011223",
          shippingAddress: "Jl. Pasar Baru No. 5",
          channel: "whatsapp",
          paymentMethod: "cash",
          paymentStatus: "paid",
          orderStatus: "completed",
          subtotal: 156000,
          discountAmount: 0,
          taxAmount: 0,
          shippingCost: 0,
          totalAmount: 156000,
          qrPayload: "QR-REAL",
          trackingCode: null,
          shippingCourier: "Ambil Sendiri",
          shippingService: "Toko",
          aiGenerated: false,
          fraudRiskScore: 0,
          notes: "",
          paidAt: "2026-06-02T00:00:00Z",
          items: [],
          createdAt: "2026-06-02T00:00:00Z",
          updatedAt: "2026-06-02T00:00:00Z",
        },
      ],
    };

    const first = scrubDemoWorkspaceState(mixed, { businessName: "Toko Sumber Rejeki" });
    expect(first.changed).toBe(true);
    expect(first.removedCount).toBe(6); // 1 contact + 3 members + 1 product + 1 order
    expect(first.state.workspaceName).toBe("Toko Sumber Rejeki");

    // 100% of user data preserved!
    expect(first.state.contacts).toHaveLength(1);
    expect(first.state.contacts[0].id).toBe("user-contact-001");
    expect(first.state.members).toHaveLength(1);
    expect(first.state.members[0].displayName).toBe("Mbak Ani (Kasir Toko)");
    expect(first.state.products).toHaveLength(1);
    expect(first.state.products[0].sku).toBe("BERAS-5KG");
    expect(first.state.orders).toHaveLength(1);
    expect(first.state.orders[0].invoiceNumber).toBe("INV-REAL-2026-009");

    // Idempotent second run changes nothing
    const second = scrubDemoWorkspaceState(first.state, { businessName: "Toko Sumber Rejeki" });
    expect(second.changed).toBe(false);
    expect(second.removedCount).toBe(0);

    // Store profile scrubber strips untouched demo placeholders while keeping custom user values
    const profRes = scrubDemoStoreProfile(
      {
        businessName: "Toko Berkah Nusantara",
        businessTagline: "Grosir & Retail Produk Pilihan",
        phone: "+62 812-3456-7890",
        email: "cs@tokoberkahnusantara.id",
        address: "Jl. Raya Bojonegoro No. 55", // user-edited address MUST stay!
        city: "Bojonegoro",
        taxId: "99.111.222.3-444.000",
        invoiceFooter: "Terima kasih!",
        defaultCourier: "JNE Reguler",
      },
      { businessName: "UD Makmur Bojonegoro", email: "owner@udmakmur.id" },
    );
    expect(profRes.changed).toBe(true);
    expect(profRes.profile.businessName).toBe("UD Makmur Bojonegoro");
    expect(profRes.profile.email).toBe("owner@udmakmur.id");
    expect(profRes.profile.address).toBe("Jl. Raya Bojonegoro No. 55"); // preserved!
    expect(profRes.profile.taxId).toBe("99.111.222.3-444.000"); // preserved!

    // Payment accounts scrubber strips fake Toko Berkah accounts, keeps user's real BRI
    const payRes = scrubDemoPaymentAccounts([
      { id: "pay-1", method: "qris", providerName: "QRIS", accountNumber: "ID1020260008899", accountHolder: "Toko Berkah Nusantara", isActive: true },
      { id: "pay-user-bri", method: "bank_transfer", providerName: "Bank BRI", accountNumber: "0011-01-002233-50-1", accountHolder: "UD Makmur Bojonegoro", isActive: true },
    ]);
    expect(payRes.removedCount).toBe(1);
    expect(payRes.accounts).toHaveLength(1);
    expect(payRes.accounts[0].accountHolder).toBe("UD Makmur Bojonegoro");

    // HRD, FIFO, COD, Marketing scrubbers strip only demo records & keep user records
    const hrdRes = scrubDemoHrdState({
      employees: [
        { id: "emp-1", fullName: "Andi Pratama, S.E." },
        { id: "emp-real-1", fullName: "Slamet Riyadi" },
      ],
      attendance: [
        { id: "att-1", employeeId: "emp-1" },
        { id: "att-real-1", employeeId: "emp-real-1" },
      ],
      leaveRequests: [{ id: "lv-1", employeeId: "emp-2" }],
      bonusByEmployeeId: { "emp-1": 500000, "emp-real-1": 300000 },
      adjustments: [{ id: "adj-1", employeeId: "emp-2" }],
      kpiEvaluations: [{ id: "kpi-1", employeeId: "emp-1" }],
      lastPostedPeriod: null,
    });
    expect(hrdRes.state.employees).toHaveLength(1);
    expect(hrdRes.state.employees[0].fullName).toBe("Slamet Riyadi");
    expect(hrdRes.state.attendance).toHaveLength(1);
    expect(hrdRes.state.bonusByEmployeeId["emp-real-1"]).toBe(300000);

    const fifoRes = scrubDemoFifoBatches([
      { id: "fifo-seed-123", productId: "60000000-0000-4000-8000-000000000001" },
      { id: "batch-real-1", productId: "user-prod-001" },
    ]);
    expect(fifoRes.batches).toHaveLength(1);
    expect(fifoRes.batches[0].id).toBe("batch-real-1");

    const codRes = scrubDemoShipmentTrackings({
      "80000000-0000-4000-8000-000000000001": { orderId: "80000000-0000-4000-8000-000000000001", invoiceNumber: "INV-20261126-1001" },
      "user-order-001": { orderId: "user-order-001", invoiceNumber: "INV-REAL-2026-009" },
    });
    expect(Object.keys(codRes.map)).toEqual(["user-order-001"]);

    const mktRes = scrubDemoMarketingInitiatives([
      { id: "cmp-1", ownerPic: "Tim CRM & CS AI" },
      { id: "cmp-real-1", ownerPic: "Owner Sendiri" },
    ]);
    expect(mktRes.items).toHaveLength(1);
    expect(mktRes.items[0].id).toBe("cmp-real-1");
  });

  it("3. Team management starts empty and allows adding, updating, and removing all members cleanly", async () => {
    const adapter = createDemoWorkspaceAdapter();
    await adapter.resetDemo?.();
    const initial = await adapter.loadAll();
    expect(initial.members).toHaveLength(0);

    const added = await adapter.createMember!({
      displayName: "Dewi Kasir",
      role: "agent",
    });
    expect(added.displayName).toBe("Dewi Kasir");

    await adapter.updateMember(added.id, { role: "supervisor" });
    const afterUpdate = await adapter.loadAll();
    expect(afterUpdate.members).toHaveLength(1);
    expect(afterUpdate.members[0].role).toBe("supervisor");

    // Can delete even the last member so list returns cleanly to empty
    await adapter.deleteMember(added.id);
    const afterDelete = await adapter.loadAll();
    expect(afterDelete.members).toHaveLength(0);
  });

  it("4. Automatic domicile-to-Publisher HQ village & census routing works without manual Program Desa UI", async () => {
    resetMemoryTenantRegistryForTest();
    resetMemoryVillageProfilesForTest();

    // Matches pilot village automatically
    const pilotMatch = deriveVillageCodeFromDomicile({
      villageName: "Desa Sumberagung",
      kecamatan: "Kec. Wates",
      kabupaten: "Kabupaten Kediri",
      provinsi: "Jawa Timur",
    });
    expect(pilotMatch.villageCode).toBe("DESA-KDR-001");

    // Deterministically derives code for any other Indonesian village/kelurahan
    const bjn1 = deriveVillageCodeFromDomicile({
      villageName: "Desa Sukorejo",
      kecamatan: "Kec. Bojonegoro",
      kabupaten: "Kab. Bojonegoro",
      provinsi: "Jawa Timur",
    });
    const bjn2 = deriveVillageCodeFromDomicile({
      villageName: "Sukorejo",
      kecamatan: "Bojonegoro",
      kabupaten: "Bojonegoro",
      provinsi: "Jawa Timur",
    });
    expect(bjn1.villageCode).toBe(bjn2.villageCode);
    expect(bjn1.villageCode).toMatch(/^DESA-BOJ-SUK-[0-9A-F]{2}$/);

    // Registering a tenant + autoSyncTenantDomicileToVillage populates village_umkm_profiles
    const reg = await recordTenantRegistration({
      fullName: "Ibu Rahma",
      businessName: "Batik Jonegoro Asli",
      email: "rahma@batikjonegoro.id",
      phone: "081299001122",
      villageName: "Desa Sukorejo",
      dusun: "Dusun Krajan RT 02",
      kecamatan: "Kec. Bojonegoro",
      kabupaten: "Kab. Bojonegoro",
      provinsi: "Jawa Timur",
      businessSector: "kerajinan_konveksi",
      platform: "android",
      editionId: "starter",
    });
    expect(reg.villageName).toBe("Desa Sukorejo");
    expect(reg.kabupaten).toBe("Kab. Bojonegoro");

    await autoSyncTenantDomicileToVillage({
      email: reg.email,
      businessName: reg.businessName,
      ownerName: reg.fullName,
      phone: reg.phone,
      villageName: reg.villageName,
      dusun: reg.dusun,
      kecamatan: reg.kecamatan,
      kabupaten: reg.kabupaten,
      provinsi: reg.provinsi,
      businessSector: reg.businessSector,
      editionId: reg.editionId,
    });

    // Live transaction telemetry increments GMV & orders automatically
    await recordVillageTransactionSignal({
      tenantEmail: reg.email,
      orderValueIdr: 450_000,
      isQris: true,
    });

    const synced = await listVillageUmkmProfiles(bjn1.villageCode);
    expect(synced).toHaveLength(1);
    expect(synced[0].businessName).toBe("Batik Jonegoro Asli");
    expect(synced[0].provinsi).toBe("Jawa Timur");
    expect(synced[0].sector).toBe("kerajinan_konveksi");
    expect(synced[0].monthlyGmvIdr).toBe(450_000);
    expect(synced[0].monthlyOrders).toBe(1);
    expect(synced[0].qrisSharePct).toBe(100);

    // Backfill catches any tenant that registered without prior village_umkm_profiles row
    await recordTenantRegistration({
      fullName: "Pak Joko",
      businessName: "Kopi Merapi Sleman",
      email: "joko@kopimerapi.id",
      villageName: "Desa Umbulharjo",
      kecamatan: "Kec. Cangkringan",
      kabupaten: "Kab. Sleman",
      provinsi: "DI Yogyakarta",
      businessSector: "pertanian",
      platform: "web",
      editionId: "pro",
    });
    const backfilledCount = await backfillRegisteredTenantsToVillage();
    expect(backfilledCount).toBe(1);
    const allProfiles = await listVillageUmkmProfiles();
    expect(allProfiles.some((p) => p.email === "joko@kopimerapi.id" && p.provinsi === "DI Yogyakarta")).toBe(true);
  });

  it("5. UI regression guard: Program Desa Digital hidden in WACRM Settings, Domisili Usaha present in registration, zero demo catalog fallback", () => {
    const settingsSrc = fs.readFileSync(
      path.join(REPO_ROOT, "src/components/crm/settings-view.tsx"),
      "utf8",
    );
    expect(settingsSrc).not.toContain("Program Desa Digital");
    expect(settingsSrc).not.toContain("Kode Program Desa");
    expect(settingsSrc).not.toContain("handleSaveVillageProfile");
    expect(settingsSrc).not.toContain("Simpan & Sinkronkan ke Program Desa");
    expect(settingsSrc).toContain("Domisili Usaha");
    expect(settingsSrc).toContain("Tambah Anggota");
    expect(settingsSrc).toContain("Bersihkan Data Contoh");

    const authGateSrc = fs.readFileSync(
      path.join(REPO_ROOT, "src/components/auth/commercial-auth-gate.tsx"),
      "utf8",
    );
    expect(authGateSrc).toContain("Domisili Usaha");
    expect(authGateSrc).toContain("Desa / Kelurahan");
    expect(authGateSrc).toContain("Kecamatan");
    expect(authGateSrc).toContain("Kabupaten / Kota");
    expect(authGateSrc).toContain("scrubAllClientStorageDemoData");

    const signUpSrc = fs.readFileSync(
      path.join(REPO_ROOT, "src/app/sign-up/page.tsx"),
      "utf8",
    );
    expect(signUpSrc).toContain("Domisili Usaha");
    expect(signUpSrc).toContain("Desa / Kelurahan");

    const katalogSrc = fs.readFileSync(
      path.join(REPO_ROOT, "src/app/katalog/page.tsx"),
      "utf8",
    );
    expect(katalogSrc).not.toContain("FALLBACK_CATALOG");
    expect(katalogSrc).not.toContain("Toko Berkah Nusantara");
  });
});
