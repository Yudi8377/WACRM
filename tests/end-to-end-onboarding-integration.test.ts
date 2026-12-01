import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { federateApiRequest } from "@/lib/auth-federation";
import { mapBusinessModelToVillageSector } from "@/lib/publisher-sync";
import { POST as registerTenantPost } from "@/app/api/auth/register-tenant/route";
import { POST as commercialSignInPost } from "@/app/api/auth/commercial-signin/route";
import { GET as downloadsFallbackGet, HEAD as downloadsFallbackHead } from "@/app/downloads/[...slug]/route";
import { POST as publisherLeadsPost } from "@/app/api/publisher/leads/route";
import { DELETE as publisherTenantsDelete, GET as publisherTenantsGet } from "@/app/api/publisher/tenants/route";

describe("End-to-End Onboarding, Android APK & Publisher HQ Integration", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("maps all 12 business models accurately to valid village sectors", () => {
    expect(mapBusinessModelToVillageSector("construction_property")).toBe("jasa_wisata");
    expect(mapBusinessModelToVillageSector("media_agency")).toBe("jasa_wisata");
    expect(mapBusinessModelToVillageSector("travel_logistics")).toBe("jasa_wisata");
    expect(mapBusinessModelToVillageSector("fnb_catering")).toBe("olahan_pangan");
    expect(mapBusinessModelToVillageSector("agribusiness_coop")).toBe("pertanian");
    expect(mapBusinessModelToVillageSector("custom_manufacturing")).toBe("kerajinan_konveksi");
    expect(mapBusinessModelToVillageSector("retail_trade")).toBe("perdagangan_warung");
    expect(mapBusinessModelToVillageSector("b2b_distributor")).toBe("perdagangan_warung");
    expect(mapBusinessModelToVillageSector(undefined)).toBe("perdagangan_warung");
  });

  it("registers tenant with 12x54 industry and prevents duplicate account claims", async () => {
    const email = `integrasi-${Date.now()}@perusahaan.id`;

    // 1. Register an account with a password
    const leadPreReg = await registerTenantPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/auth/register-tenant", {
        method: "POST",
        headers: { "content-type": "application/json", "x-wacrm-federated": "1" },
        body: JSON.stringify({
          fullName: "Elan Interior",
          businessName: "Forma Elan Studio",
          email,
          phone: "081234567890",
          kabupaten: "Kota Surabaya",
          businessModel: "construction_property",
          businessSubSectorCode: "TPL-CON-03",
          businessSubSectorName: "Studio Arsitektur & Desain Interior",
          registrationSource: "enterprise_website",
          platform: "web",
          editionId: "pro",
          password: "PasswordAman#2026",
        }),
      }),
    );
    expect(leadPreReg.status).toBe(201);
    const leadData = (await leadPreReg.json()) as {
      ok: boolean;
      tenant: {
        businessSector: string;
        businessModel: string;
        businessSubSectorCode: string;
        businessSubSectorName: string;
        registrationSource: string;
      };
    };
    expect(leadData.ok).toBe(true);
    expect(leadData.tenant.businessSector).toBe("jasa_wisata");
    expect(leadData.tenant.businessModel).toBe("construction_property");
    expect(leadData.tenant.businessSubSectorCode).toBe("TPL-CON-03");
    expect(leadData.tenant.businessSubSectorName).toBe("Studio Arsitektur & Desain Interior");
    expect(leadData.tenant.registrationSource).toBe("enterprise_website");

    // 2. Re-registration cannot claim an existing account, even with its old password.
    const bindPassRes = await registerTenantPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/auth/register-tenant", {
        method: "POST",
        headers: { "content-type": "application/json", "x-wacrm-federated": "1" },
        body: JSON.stringify({
          fullName: "Elan Interior",
          businessName: "Forma Elan Studio",
          email,
          phone: "081234567890",
          kabupaten: "Kota Surabaya",
          businessModel: "construction_property",
          businessSubSectorCode: "TPL-CON-03",
          businessSubSectorName: "Studio Arsitektur & Desain Interior",
          registrationSource: "android_apk",
          platform: "android",
          editionId: "pro",
          password: "PasswordAman#2026",
        }),
      }),
    );
    expect(bindPassRes.status).toBe(409);

    // 3. Another person tries to re-register the same email with a DIFFERENT password -> MUST 409!
    const conflictRes = await registerTenantPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/auth/register-tenant", {
        method: "POST",
        headers: { "content-type": "application/json", "x-wacrm-federated": "1" },
        body: JSON.stringify({
          fullName: "Penyerang",
          businessName: "Usaha Palsu",
          email,
          kabupaten: "Jakarta",
          password: "PasswordSalah#999",
          allowExistingSync: true,
          platform: "web",
        }),
      }),
    );
    expect(conflictRes.status).toBe(409);
    const conflictJson = (await conflictRes.json()) as { code?: string };
    expect(conflictJson.code).toBe("EMAIL_ALREADY_REGISTERED");

    // 4. Original password MUST still authenticate cleanly with 12x54 fields intact!
    const signInRes = await commercialSignInPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/auth/commercial-signin", {
        method: "POST",
        headers: { "content-type": "application/json", "x-wacrm-federated": "1" },
        body: JSON.stringify({ email, password: "PasswordAman#2026" }),
      }),
    );
    expect(signInRes.status).toBe(200);
    const signInJson = (await signInRes.json()) as {
      ok: boolean;
      tenant?: { businessSubSectorCode?: string; businessModel?: string };
    };
    expect(signInJson.ok).toBe(true);
    expect(signInJson.tenant?.businessModel).toBe("construction_property");
    expect(signInJson.tenant?.businessSubSectorCode).toBe("TPL-CON-03");
  });

  it("redirects /downloads/*.apk to /api/download/android-apk (never 404 HTML) and 404s unknown non-APK files", async () => {
    const apkReq = new NextRequest("https://wacrm-seven-dusky.vercel.app/downloads/WACRM-v5.3.5-Android.apk");
    const getRes = await downloadsFallbackGet(apkReq, {
      params: Promise.resolve({ slug: ["WACRM-v5.3.5-Android.apk"] }),
    });
    expect(getRes.status).toBe(302);
    expect(getRes.headers.get("location")).toBe(
      "https://wacrm-seven-dusky.vercel.app/api/download/android-apk",
    );

    const headRes = await downloadsFallbackHead(apkReq, {
      params: Promise.resolve({ slug: ["wacrm-android.apk"] }),
    });
    expect(headRes.status).toBe(302);

    const missingReq = new NextRequest("https://wacrm-seven-dusky.vercel.app/downloads/not-real.txt");
    const missingRes = await downloadsFallbackGet(missingReq, {
      params: Promise.resolve({ slug: ["not-real.txt"] }),
    });
    expect(missingRes.status).toBe(404);
  });

  it("normalizes legacy marketing website source strings on /api/publisher/leads", async () => {
    const res = await publisherLeadsPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/publisher/leads", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-publisher-sync-secret": "wacrm-publisher-sync-v42-default-key",
        },
        body: JSON.stringify({
          registrationCode: "WCRM-2026-9999",
          fullName: "Budi Santoso",
          companyName: "PT Nusantara Distribusi",
          email: "budi@nusantara.co.id",
          whatsapp: "08123456789",
          city: "Surabaya",
          industry: "Distributor B2B & Trading Multi-Cabang",
          interestedEdition: "enterprise",
          source: "enterprise_website_made_corporate",
        }),
      }),
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as { ok: boolean; lead?: { source?: string } };
    expect(json.ok).toBe(true);
    expect(json.lead?.source).toBe("enterprise_website");
  });

  it("prevents federation loops via x-wacrm-federated header and same-origin host guard", async () => {
    const loopReq = new Request("https://wacrm-commercial.dwahyudi8377.workers.dev/api/tenant/profile-sync?email=a@b.com", {
      headers: { "x-wacrm-federated": "1" },
    });
    const loopRes = await federateApiRequest(loopReq, "/api/tenant/profile-sync?email=a@b.com");
    expect(loopRes).toBeNull();

    const sameHostReq = new Request("https://wacrm-seven-dusky.vercel.app/api/tenant/profile-sync?email=a@b.com");
    const sameHostRes = await federateApiRequest(sameHostReq, "/api/tenant/profile-sync?email=a@b.com");
    expect(sameHostRes).toBeNull();
  });

  it("permanently deletes a registered tenant via authenticated DELETE /api/publisher/tenants", async () => {
    const email = `hapus-permanen-${Date.now()}@toko.id`;
    const reg = await registerTenantPost(
      new Request("https://wacrm-seven-dusky.vercel.app/api/auth/register-tenant", {
        method: "POST",
        headers: { "content-type": "application/json", "x-wacrm-federated": "1" },
        body: JSON.stringify({
          fullName: "Klien Hapus",
          businessName: "Toko Uji Hapus",
          email,
          kabupaten: "Surabaya",
          platform: "web",
        }),
      }),
    );
    expect(reg.status).toBe(201);

    const del = await publisherTenantsDelete(
      new Request(`https://wacrm-seven-dusky.vercel.app/api/publisher/tenants?email=${encodeURIComponent(email)}`, {
        method: "DELETE",
        headers: { "x-publisher-sync-secret": "wacrm-publisher-sync-v42-default-key" },
      }),
    );
    expect(del.status).toBe(200);
    const delJson = (await del.json()) as { ok: boolean; deleted: boolean };
    expect(delJson.ok).toBe(true);
    expect(delJson.deleted).toBe(true);

    const listRes = await publisherTenantsGet(
      new Request("https://wacrm-seven-dusky.vercel.app/api/publisher/tenants", {
        headers: { "x-publisher-sync-secret": "wacrm-publisher-sync-v42-default-key" },
      }),
    );
    const listJson = (await listRes.json()) as { tenants: Array<{ email: string }> };
    expect(listJson.tenants.some((t) => t.email === email)).toBe(false);
  });
});
