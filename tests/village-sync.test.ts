import { beforeEach, describe, expect, it } from "vitest";
import { POST as postVillageProfile } from "@/app/api/village/profile/route";
import {
  GET as getPublisherVillage,
  POST as postPublisherVillage,
  PUT as putPublisherVillage,
} from "@/app/api/publisher/village/route";
import { getPublisherSyncSecret } from "@/lib/publisher-sync";
import {
  listVillageUmkmProfiles,
  recordVillageTransactionSignal,
  resetMemoryVillageProfilesForTest,
  upsertVillageUmkmProfile,
} from "@/lib/village-sync";

describe("WACRM Village UMKM Profile Sync & Neon API Endpoints", () => {
  beforeEach(() => {
    resetMemoryVillageProfilesForTest();
  });

  it("persists village UMKM profile via /api/village/profile and increments live POS GMV telemetry", async () => {
    const req = new Request("http://localhost/api/village/profile", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.10.20.1" },
      body: JSON.stringify({
        email: "keripiknanas@sumberagung.id",
        businessName: "UD Nanas Madu Sumberagung",
        ownerName: "Bu Sri",
        phone: "085730009911",
        villageCode: "desa-kdr-001",
        villageName: "Desa Sumberagung",
        dusun: "Dusun Sumberjo",
        kecamatan: "Kec. Plosoklaten",
        kabupaten: "Kab. Kediri",
        sector: "olahan_pangan",
        mainProduct: "Keripik Nanas Vacuum",
        permanentWorkers: 5,
        seasonalWorkers: 4,
        femaleWorkers: 7,
        monthlyPayrollIdr: 12_500_000,
        monthlyCapacityUnits: 2400,
        hasNib: true,
        hasPirt: true,
        hasHalal: true,
        hasQris: true,
        needsKurFinancing: true,
        monthlyGmvIdr: 25_000_000,
        monthlyOrders: 150,
        qrisSharePct: 60,
        editionId: "pro",
      }),
    });

    const res = await postVillageProfile(req);
    expect(res.status).toBe(201);
    const data = (await res.json()) as { ok: boolean; profile: { villageCode: string; permanentWorkers: number } };
    expect(data.ok).toBe(true);
    expect(data.profile.villageCode).toBe("DESA-KDR-001");
    expect(data.profile.permanentWorkers).toBe(5);

    await recordVillageTransactionSignal({
      tenantEmail: "keripiknanas@sumberagung.id",
      orderValueIdr: 750_000,
      isQris: true,
    });

    const list = await listVillageUmkmProfiles("DESA-KDR-001");
    expect(list).toHaveLength(1);
    expect(list[0].monthlyGmvIdr).toBe(25_750_000);
    expect(list[0].monthlyOrders).toBe(151);
  });

  it("protects /api/publisher/village with X-Publisher-Sync-Secret and filters by village code", async () => {
    await upsertVillageUmkmProfile({
      email: "a@desa1.id",
      businessName: "Usaha A",
      villageCode: "DESA-KDR-001",
      villageName: "Desa Sumberagung",
      dusun: "Dusun Krajan",
    });
    await upsertVillageUmkmProfile({
      email: "b@desa2.id",
      businessName: "Usaha B",
      villageCode: "DESA-MJK-002",
      villageName: "Desa Ketapanrame",
      dusun: "Dusun Slepi",
    });

    // Rejects unauthorized request
    const unauthRes = await getPublisherVillage(
      new Request("http://localhost/api/publisher/village?code=DESA-KDR-001"),
    );
    expect(unauthRes.status).toBe(401);

    // Accepts authorized request and filters strictly to DESA-KDR-001
    const authRes = await getPublisherVillage(
      new Request("http://localhost/api/publisher/village?code=DESA-KDR-001", {
        headers: { "x-publisher-sync-secret": getPublisherSyncSecret() },
      }),
    );
    expect(authRes.status).toBe(200);
    const payload = (await authRes.json()) as { ok: boolean; count: number; profiles: Array<{ email: string }> };
    expect(payload.ok).toBe(true);
    expect(payload.count).toBe(1);
    expect(payload.profiles[0].email).toBe("a@desa1.id");

    // Allows authorized POST from Publisher HQ
    const postRes = await postPublisherVillage(
      new Request("http://localhost/api/publisher/village", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": getPublisherSyncSecret(),
        },
        body: JSON.stringify({
          email: "c@desa1.id",
          businessName: "Usaha C",
          villageCode: "DESA-KDR-001",
          villageName: "Desa Sumberagung",
          dusun: "Dusun Wonorejo",
          permanentWorkers: 4,
          seasonalWorkers: 2,
          femaleWorkers: 3,
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const updatedList = await listVillageUmkmProfiles("DESA-KDR-001");
    expect(updatedList).toHaveLength(2);
  });

  it("persists and returns village_official_profiles including uploaded logoDataUrl via PUT/GET /api/publisher/village", async () => {
    const sampleLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const putRes = await putPublisherVillage(
      new Request("http://localhost/api/publisher/village", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": getPublisherSyncSecret(),
        },
        body: JSON.stringify({
          villageCode: "DESA-KDR-001",
          villageName: "Desa Sumberagung",
          kepalaDesaName: "H. Sutrisno, S.Sos.",
          logoDataUrl: sampleLogo,
        }),
      }),
    );
    expect(putRes.status).toBe(200);

    // Rejects malicious javascript: logo URL
    const badLogoRes = await putPublisherVillage(
      new Request("http://localhost/api/publisher/village", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": getPublisherSyncSecret(),
        },
        body: JSON.stringify({
          villageCode: "DESA-KDR-001",
          logoDataUrl: "javascript:alert(1)",
        }),
      }),
    );
    expect(badLogoRes.status).toBe(400);

    const getRes = await getPublisherVillage(
      new Request("http://localhost/api/publisher/village?code=DESA-KDR-001", {
        headers: { "x-publisher-sync-secret": getPublisherSyncSecret() },
      }),
    );
    expect(getRes.status).toBe(200);
    const data = (await getRes.json()) as {
      ok: boolean;
      officials: Array<{ villageCode: string; logoDataUrl?: string }>;
    };
    expect(data.ok).toBe(true);
    expect(data.officials).toHaveLength(1);
    expect(data.officials[0].logoDataUrl).toBe(sampleLogo);
  });
});
