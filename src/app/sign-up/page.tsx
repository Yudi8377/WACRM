"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import {
  detectClientPlatform,
  registerLocalCommercialAccount,
  saveCommercialSession,
  upsertLocalCommercialAccountFromCloud,
} from "@/lib/access-control";
import { authClient } from "@/lib/auth-client";
import type { BusinessModelId, VillageSectorId } from "@/lib/crm-types";
import { inferBusinessModelFromText } from "@/lib/business-context-engine";
import {
  INDUSTRY_PARENT_GROUPS,
  getSubSectorByCode,
  getSubSectorsByModelId,
  inferSubSectorFromText,
} from "@/lib/industry-subsectors";
import { scrubAllClientStorageDemoData } from "@/lib/demo-data-cleaner";
import { saveTenantEdition } from "@/lib/editions";
import { clearLegacyUnscopedLicenseStorage } from "@/lib/license-crypto";
import { evaluatePasswordStrength } from "@/lib/security";
import { loadStoreProfile, saveStoreProfile } from "@/lib/store-profile";
import { CorporateFooter, CorporateNavbar } from "@/components/brand-chrome";

function mapModelToSector(model?: string | null): VillageSectorId {
  switch (model) {
    case "fnb_catering":
      return "olahan_pangan";
    case "agribusiness_coop":
      return "pertanian";
    case "custom_manufacturing":
      return "kerajinan_konveksi";
    case "clinic_service_booking":
    case "rental_hospitality":
    case "education_training":
    case "media_agency":
    case "professional_services":
    case "construction_property":
    case "travel_logistics":
      return "jasa_wisata";
    default:
      return "perdagangan_warung";
  }
}

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [villageName, setVillageName] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [kabupaten, setKabupaten] = useState("");
  const [provinsi, setProvinsi] = useState("");
  const [dusun, setDusun] = useState("");
  const [businessModel, setBusinessModel] = useState<BusinessModelId>("retail_trade");
  const [businessSubSectorCode, setBusinessSubSectorCode] = useState<string>("TPL-RTL-12A");
  const [modelManuallyPicked, setModelManuallyPicked] = useState(false);
  const [editionId, setEditionId] = useState<"starter" | "pro" | "enterprise">("starter");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dbReady, setDbReady] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/system/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { readyForLiveAuth?: boolean } | null) => {
        if (data) setDbReady(Boolean(data.readyForLiveAuth));
      })
      .catch(() => setDbReady(null));

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qEmail = params.get("email")?.trim() || "";
      const qName = params.get("name")?.trim() || "";
      const qBiz = params.get("business")?.trim() || "";
      const qPhone = params.get("phone")?.trim() || "";
      const qCity = params.get("city")?.trim() || "";
      const qEd = params.get("edition")?.trim().toLowerCase() || "";
      const qModel = params.get("model")?.trim() as BusinessModelId | undefined;
      const qSub = params.get("sub")?.trim() || "";
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill from the URL query after mount; avoids an SSR hydration mismatch
      if (qEmail) setEmail(qEmail);
      if (qName) setName(qName);
      if (qBiz) setBusinessName(qBiz);
      if (qPhone) setPhone(qPhone);
      if (qCity) setKabupaten(qCity);
      if (qEd === "starter" || qEd === "pro" || qEd === "enterprise") setEditionId(qEd);
      if (qSub) {
        const subObj = getSubSectorByCode(qSub);
        if (subObj) {
          setBusinessModel(subObj.parentModelId);
          setBusinessSubSectorCode(subObj.code);
          setModelManuallyPicked(true);
        }
      } else if (qModel && INDUSTRY_PARENT_GROUPS.some((g) => g.modelId === qModel)) {
        setBusinessModel(qModel);
        const firstSub = getSubSectorsByModelId(qModel)[0];
        if (firstSub) setBusinessSubSectorCode(firstSub.code);
        setModelManuallyPicked(true);
      }
    }
  }, []);

  const strength = evaluatePasswordStrength(password);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      setBusy(false);
      return;
    }

    if (strength.score < 2) {
      setError("Kata sandi terlalu lemah. Gunakan minimal 8–12 karakter dengan huruf besar, huruf kecil, dan angka.");
      setBusy(false);
      return;
    }

    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = name.trim();
      const cleanBusiness = businessName.trim() || `Usaha ${cleanName}`;
      const cleanPhone = phone.trim();
      const cleanVillage = villageName.trim();
      const cleanKec = kecamatan.trim();
      const cleanKab = kabupaten.trim();
      const cleanProv = provinsi.trim();
      const cleanDusun = dusun.trim();
      const cleanCity = cleanKab || cleanKec || cleanVillage || "Indonesia";
      const composedAddress = [cleanDusun, cleanVillage, cleanKec, cleanKab, cleanProv]
        .filter(Boolean)
        .join(", ");
      const platform = detectClientPlatform();
      const derivedSector = mapModelToSector(businessModel);
      const pickedSub = getSubSectorByCode(businessSubSectorCode);

      if (!cleanKab) {
        setError("Mohon isi Kabupaten / Kota domisili usaha Anda.");
        setBusy(false);
        return;
      }

      // Always register into Neon PostgreSQL (with password + exact 12x54 industry) & auto-sync to Publisher HQ
      let syncedTrialEndsAt: string | undefined;
      let syncedTenantId: string | undefined;
      try {
        const regApiRes = await fetch("/api/auth/register-tenant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: cleanName,
            businessName: cleanBusiness,
            email: cleanEmail,
            phone: cleanPhone,
            city: cleanCity,
            address: composedAddress,
            villageName: cleanVillage,
            dusun: cleanDusun,
            kecamatan: cleanKec,
            kabupaten: cleanKab,
            provinsi: cleanProv,
            businessSector: derivedSector,
            businessModel,
            businessSubSectorCode: pickedSub?.code || businessSubSectorCode,
            businessSubSectorName: pickedSub?.name || "",
            registrationSource: platform === "android" ? "android_apk" : "app_signup",
            editionId,
            password,
            platform,
          }),
        });
        const regData = (await regApiRes.json().catch(() => null)) as {
          ok?: boolean;
          code?: string;
          error?: string;
          trialEndsAt?: string;
          tenant?: { id?: string };
        } | null;
        if (regApiRes.status === 409 || regData?.code === "EMAIL_ALREADY_REGISTERED") {
          setError(
            regData?.error ||
              "Email ini sudah terdaftar di WACRM Cloud. Silakan klik Masuk dengan kata sandi Anda.",
          );
          setBusy(false);
          return;
        }
        if (regApiRes.ok && regData) {
          if (regData.trialEndsAt && editionId !== "starter") {
            syncedTrialEndsAt = regData.trialEndsAt;
          }
          if (regData.tenant?.id) {
            syncedTenantId = regData.tenant.id;
          }
        }
      } catch {
        // non-blocking
      }

      let provider: "cloud_neon" | "workspace_local" = syncedTenantId ? "cloud_neon" : "workspace_local";
      if (dbReady && password.length >= 8) {
        try {
          const result = await authClient.signUp.email({
            name: cleanName,
            email: cleanEmail,
            password,
          });
          if (!result.error) {
            provider = "cloud_neon";
          }
        } catch {
          // Neon commercial tenant registry already persisted
        }
      }

      const localReg = registerLocalCommercialAccount({
        displayName: cleanName,
        email: cleanEmail,
        password,
        businessName: cleanBusiness,
        phone: cleanPhone,
        city: cleanCity,
        address: composedAddress,
        villageName: cleanVillage,
        dusun: cleanDusun,
        kecamatan: cleanKec,
        kabupaten: cleanKab,
        provinsi: cleanProv,
        businessSector: derivedSector,
        platform,
        editionId,
      });
      const acc =
        localReg.ok && localReg.account
          ? localReg.account
          : upsertLocalCommercialAccountFromCloud({
              id: syncedTenantId || `local-${Date.now()}`,
              email: cleanEmail,
              password,
              displayName: cleanName,
              businessName: cleanBusiness,
              phone: cleanPhone,
              city: cleanCity,
              address: composedAddress,
              villageName: cleanVillage,
              dusun: cleanDusun,
              kecamatan: cleanKec,
              kabupaten: cleanKab,
              provinsi: cleanProv,
              businessSector: derivedSector,
              role: "owner",
              editionId,
              hasPaidLicense: false,
              licenseKey: null,
              trialEndsAt: syncedTrialEndsAt,
              platform,
            });
      clearLegacyUnscopedLicenseStorage("demo-workspace");
      saveTenantEdition("demo-workspace", acc.editionId);
      saveCommercialSession({
        userId: syncedTenantId || acc.id,
        email: acc.email,
        displayName: acc.displayName,
        businessName: acc.businessName,
        phone: cleanPhone,
        city: cleanCity,
        address: composedAddress,
        villageName: cleanVillage,
        dusun: cleanDusun,
        kecamatan: cleanKec,
        kabupaten: cleanKab,
        provinsi: cleanProv,
        businessSector: derivedSector,
        role: acc.role,
        editionId: acc.editionId,
        authProvider: provider,
        hasPaidLicense: false,
        licenseKey: null,
        trialEditionId: acc.trialEditionId,
        usedTrialEditions: acc.usedTrialEditions,
        trialStartedAt: acc.trialStartedAt,
        trialEndsAt: syncedTrialEndsAt || acc.trialEndsAt,
        platform,
        signedInAt: new Date().toISOString(),
      });
      scrubAllClientStorageDemoData("demo-workspace", {
        businessName: acc.businessName,
        displayName: acc.displayName,
        email: acc.email,
        phone: cleanPhone,
        city: cleanCity,
        address: composedAddress,
        villageName: cleanVillage,
        dusun: cleanDusun,
        kecamatan: cleanKec,
        kabupaten: cleanKab,
        provinsi: cleanProv,
        businessSector: derivedSector,
      });
      const existingStore = loadStoreProfile("demo-workspace", acc.businessName);
      saveStoreProfile("demo-workspace", {
        ...existingStore,
        businessName: existingStore.businessName?.trim() || acc.businessName,
        email: existingStore.email?.trim() || acc.email,
        phone: existingStore.phone?.trim() || cleanPhone,
        address: existingStore.address?.trim() || composedAddress,
        city: existingStore.city?.trim() || cleanCity,
        villageName: existingStore.villageName?.trim() || cleanVillage,
        dusun: existingStore.dusun?.trim() || cleanDusun,
        kecamatan: existingStore.kecamatan?.trim() || cleanKec,
        kabupaten: existingStore.kabupaten?.trim() || cleanKab,
        provinsi: existingStore.provinsi?.trim() || cleanProv,
        businessSector: existingStore.businessSector || derivedSector,
        businessModel,
        businessSubSectorCode: pickedSub?.code || businessSubSectorCode,
        businessSubSectorName: pickedSub?.name || "",
      });
      router.replace("/");
    } catch {
      setError("Koneksi server gagal. Periksa koneksi jaringan Anda.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#444444]">
      <CorporateNavbar activeHref="/sign-up" />

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <section className="made-fade-in w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <div className="flex items-center justify-between bg-[#222222] px-6 py-4 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded bg-[#00A885] font-heading text-xs font-extrabold text-white">
                W
              </span>
              <span className="font-heading text-sm font-extrabold tracking-tight">
                WACRM<span className="text-[#00A885]">.</span> Daftar Akun
              </span>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#00D4A8]">
              Gratis Selamanya
            </span>
          </div>

          <div className="p-7">
            <h1 className="font-heading text-2xl font-extrabold text-[#222222]">
              Daftar Starter UMKM Gratis Selamanya
            </h1>
            <p className="mt-1.5 text-sm text-[#666666]">
              Gratis tanpa batas trial untuk Starter UMKM, atau aktifkan Trial 14 Hari Growth Pro &amp; Trial 7 Hari Enterprise di dalam aplikasi.
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-xs font-semibold text-[#333333]">
                Nama lengkap
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                  <input
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="made-input !pl-9"
                  />
                </div>
              </label>

              <label className="block text-xs font-semibold text-[#333333]">
                Nama Perusahaan / Usaha / Toko *
                <input
                  required
                  minLength={2}
                  maxLength={140}
                  value={businessName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBusinessName(val);
                    if (!modelManuallyPicked) {
                      const sub = inferSubSectorFromText(val);
                      if (sub) {
                        setBusinessModel(sub.parentModelId);
                        setBusinessSubSectorCode(sub.code);
                      } else {
                        const detected = inferBusinessModelFromText({ businessName: val });
                        setBusinessModel(detected.modelId);
                        const firstSub = getSubSectorsByModelId(detected.modelId)[0];
                        if (firstSub) setBusinessSubSectorCode(firstSub.code);
                      }
                    }
                  }}
                  placeholder="Contoh: Berkah Laundry / Apotek Sehat / PT. Media Info"
                  className="made-input mt-1"
                />
              </label>

              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#007A61]">
                  Spesifikasi Bidang Usaha (Untuk Aktivasi Otomatis Publisher HQ Pasca-Langganan)
                </div>
                <label className="block text-xs font-semibold text-[#333333]">
                  1. Kelompok Sektor Usaha (12 Grup) *
                  <select
                    value={businessModel}
                    onChange={(e) => {
                      const nextModel = e.target.value as BusinessModelId;
                      setBusinessModel(nextModel);
                      setModelManuallyPicked(true);
                      const firstSub = getSubSectorsByModelId(nextModel)[0];
                      setBusinessSubSectorCode(firstSub?.code ?? "");
                    }}
                    className="made-input mt-1"
                  >
                    {INDUSTRY_PARENT_GROUPS.map((grp) => (
                      <option key={grp.templateCode} value={grp.modelId}>
                        {grp.groupLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#333333]">
                  2. Jenis Usaha Spesifik (Sub-Bidang Usaha) *
                  <select
                    value={businessSubSectorCode}
                    onChange={(e) => {
                      setBusinessSubSectorCode(e.target.value);
                      setModelManuallyPicked(true);
                    }}
                    className="made-input mt-1"
                  >
                    {getSubSectorsByModelId(businessModel).map((sub) => (
                      <option key={sub.code} value={sub.code}>
                        [{sub.code}] {sub.name}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-medium text-[#008C6F]">
                    {getSubSectorByCode(businessSubSectorCode)?.description ??
                      "Preferensi ini dicatat otomatis di Publisher HQ agar seluruh fitur Android & Desktop langsung menyesuaikan bidang usaha Anda saat upgrade & pembayaran diverifikasi."}
                  </span>
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#333333]">
                No. WhatsApp (Opsional)
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="made-input mt-1"
                />
              </label>

              <div className="space-y-2 rounded-xl border border-zinc-200 bg-[#F9FBFA] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#007A61]">
                  Domisili Usaha
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#333333]">
                    Kabupaten / Kota *
                    <input
                      required
                      value={kabupaten}
                      onChange={(e) => setKabupaten(e.target.value)}
                      placeholder="Contoh: Kota Surabaya / Kab. Kediri"
                      className="made-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#333333]">
                    Provinsi
                    <input
                      value={provinsi}
                      onChange={(e) => setProvinsi(e.target.value)}
                      placeholder="Contoh: Jawa Timur / DKI Jakarta"
                      className="made-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#333333]">
                    Kecamatan (Opsional)
                    <input
                      value={kecamatan}
                      onChange={(e) => setKecamatan(e.target.value)}
                      placeholder="Contoh: Kec. Wates"
                      className="made-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#333333]">
                    Desa / Kelurahan (Opsional)
                    <input
                      value={villageName}
                      onChange={(e) => setVillageName(e.target.value)}
                      placeholder="Contoh: Desa Sukorejo"
                      className="made-input mt-1"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#333333] sm:col-span-2">
                    Alamat Lengkap / Jalan / Dusun (Opsional)
                    <input
                      value={dusun}
                      onChange={(e) => setDusun(e.target.value)}
                      placeholder="Contoh: Jl. Merdeka No. 12"
                      className="made-input mt-1"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#333333]">
                  Paket Mulai Anda *
                </span>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {(
                    [
                      { id: "starter", title: "Starter UMKM", sub: "Gratis Selamanya" },
                      { id: "pro", title: "Growth Pro", sub: "Trial 14 Hari" },
                      { id: "enterprise", title: "Enterprise AI", sub: "Trial 7 Hari" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditionId(opt.id)}
                      className={`rounded-lg border px-2 py-2 text-left transition ${
                        editionId === opt.id
                          ? "border-[#00A885] bg-[#E6F7F3] text-[#222222]"
                          : "border-zinc-200 bg-[#F5F5F5] text-[#555555] hover:border-zinc-300"
                      }`}
                    >
                      <div className="font-heading font-extrabold">{opt.title}</div>
                      <div className="text-[10px] font-semibold text-[#008C6F]">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-semibold text-[#333333]">
                Email
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@perusahaan.id"
                    className="made-input !pl-9"
                  />
                </div>
              </label>

              <label className="block text-xs font-semibold text-[#333333]">
                Kata sandi (minimal 12 karakter untuk Cloud Auth)
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Kombinasi huruf besar, kecil & angka"
                    className="made-input !pl-9 !pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              {password.length > 0 && (
                <div className="rounded-lg border border-zinc-200 bg-[#F5F5F5] p-2.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#666666]">Kekuatan Kata Sandi:</span>
                    <span className={strength.score >= 3 ? "font-bold text-[#00A885]" : "font-bold text-amber-600"}>
                      {strength.label}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div
                        key={lvl}
                        className={`h-1.5 rounded-full ${
                          strength.score >= lvl
                            ? strength.score >= 3
                              ? "bg-[#00A885]"
                              : "bg-amber-400"
                            : "bg-zinc-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              <label className="block text-xs font-semibold text-[#333333]">
                Konfirmasi kata sandi
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                  <input
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="made-input !pl-9 !pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? "Sembunyikan konfirmasi sandi" : "Lihat konfirmasi sandi"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#797979] hover:bg-zinc-100 hover:text-[#222222]"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </p>
              )}

              <button
                disabled={busy}
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded bg-[#00A885] py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#008C6F] disabled:opacity-50"
              >
                {busy ? "Membuat akun..." : "Daftar dan lanjutkan"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-[#666666]">
              <span>
                Sudah punya akun?{" "}
                <Link href="/sign-in" className="font-bold text-[#00A885] hover:underline">
                  Masuk
                </Link>
              </span>
              <Link href="/" className="font-semibold text-[#444444] hover:text-[#00A885]">
                ← Portal Utama
              </Link>
            </div>
          </div>
        </section>
      </main>

      <CorporateFooter />
    </div>
  );
}
