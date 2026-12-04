"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from "lucide-react";
import {
  authenticateLocalCommercialAccount,
  resetLocalCommercialPassword,
  saveCommercialSession,
  upsertLocalCommercialAccountFromCloud,
} from "@/lib/access-control";
import { authClient } from "@/lib/auth-client";
import type { BusinessModelId, VillageSectorId } from "@/lib/crm-types";
import { saveTenantEdition } from "@/lib/editions";
import { clearLegacyUnscopedLicenseStorage } from "@/lib/license-crypto";
import { evaluatePasswordStrength } from "@/lib/security";
import { loadStoreProfile, saveStoreProfile } from "@/lib/store-profile";
import { CorporateFooter, CorporateNavbar } from "@/components/brand-chrome";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [dbReady, setDbReady] = useState<boolean | null>(null);

  // Forgot Password inline state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotStep, setForgotStep] = useState<"request" | "confirm">("request");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotCodePreview, setForgotCodePreview] = useState<string | null>(null);
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  useEffect(() => {
    fetch("/api/system/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { readyForLiveAuth?: boolean } | null) => {
        if (data) setDbReady(Boolean(data.readyForLiveAuth));
      })
      .catch(() => setDbReady(null));

    if (typeof window !== "undefined") {
      const qEmail = new URLSearchParams(window.location.search).get("email")?.trim();
      if (qEmail) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time prefill from the URL query after mount; avoids an SSR hydration mismatch
        setEmail(qEmail);
        setForgotEmail(qEmail);
      }
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const normalizedEmail = email.trim().toLowerCase();

    try {
      // 1. Prioritize Neon Commercial Tenant Registry FIRST so paid licenses, upgrades,
      // domicile & 12x54 industry synced from Publisher HQ always override stale localStorage!
      let serverAuthError: string | null = null;
      try {
        const commRes = await fetch("/api/auth/commercial-signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail, password }),
        });
        const commData = (await commRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          tenant?: {
            id: string;
            fullName: string;
            businessName: string;
            email: string;
            phone?: string;
            city?: string;
            address?: string;
            villageName?: string;
            dusun?: string;
            kecamatan?: string;
            kabupaten?: string;
            provinsi?: string;
            businessSector?: VillageSectorId;
            businessModel?: BusinessModelId;
            businessSubSectorCode?: string;
            businessSubSectorName?: string;
            editionId: "starter" | "pro" | "enterprise" | "sovereign";
            licenseStatus: string;
            licenseKey?: string | null;
            trialStartedAt?: string;
            trialEndsAt?: string;
          };
        } | null;
        if (commRes.ok && commData?.ok && commData.tenant) {
          const t = commData.tenant;
          const hasPaid = Boolean(t.licenseKey && t.licenseStatus === "active");
          const hasActiveTrial =
            !hasPaid &&
            (t.editionId === "pro" || t.editionId === "enterprise") &&
            Boolean(t.trialEndsAt && Date.parse(t.trialEndsAt) > Date.now());
          const strictEdition = hasPaid
            ? t.editionId
            : hasActiveTrial
              ? t.editionId
              : "starter";
          if (!hasPaid) {
            clearLegacyUnscopedLicenseStorage("demo-workspace");
          }
          upsertLocalCommercialAccountFromCloud({
            id: t.id,
            email: t.email,
            password,
            displayName: t.fullName,
            businessName: t.businessName,
            phone: t.phone,
            city: t.city,
            address: t.address,
            villageName: t.villageName,
            dusun: t.dusun,
            kecamatan: t.kecamatan,
            kabupaten: t.kabupaten,
            provinsi: t.provinsi,
            businessSector: t.businessSector,
            editionId: strictEdition,
            hasPaidLicense: hasPaid,
            licenseKey: t.licenseKey ?? null,
            trialStartedAt: t.trialStartedAt,
            trialEndsAt: t.trialEndsAt,
          });
          saveTenantEdition("demo-workspace", strictEdition);
          saveCommercialSession({
            userId: t.id,
            email: t.email,
            displayName: t.fullName,
            businessName: t.businessName,
            phone: t.phone,
            city: t.city,
            address: t.address,
            villageName: t.villageName,
            dusun: t.dusun,
            kecamatan: t.kecamatan,
            kabupaten: t.kabupaten,
            provinsi: t.provinsi,
            businessSector: t.businessSector,
            role: "owner",
            editionId: strictEdition,
            authProvider: "cloud_neon",
            hasPaidLicense: hasPaid,
            licenseKey: t.licenseKey ?? null,
            trialStartedAt: t.trialStartedAt,
            trialEndsAt: t.trialEndsAt,
            signedInAt: new Date().toISOString(),
          });
          const store = loadStoreProfile("demo-workspace", t.businessName);
          saveStoreProfile("demo-workspace", {
            ...store,
            businessName: t.businessName || store.businessName,
            email: t.email,
            phone: t.phone || store.phone,
            city: t.kabupaten || t.city || store.city,
            address: t.address || store.address,
            villageName: t.villageName || store.villageName,
            dusun: t.dusun || store.dusun,
            kecamatan: t.kecamatan || store.kecamatan,
            kabupaten: t.kabupaten || store.kabupaten,
            provinsi: t.provinsi || store.provinsi,
            businessSector: t.businessSector || store.businessSector,
            businessModel: t.businessModel || store.businessModel,
            businessSubSectorCode: t.businessSubSectorCode || store.businessSubSectorCode,
            businessSubSectorName: t.businessSubSectorName || store.businessSubSectorName,
          });
          router.replace("/");
          return;
        } else if (commData?.error) {
          serverAuthError = commData.error;
        }
      } catch {
        // Offline fallback below
      }

      // 2. Fallback to offline local commercial account
      const localRes = authenticateLocalCommercialAccount(normalizedEmail, password);
      if (localRes.ok && localRes.account) {
        const acc = localRes.account;
        const hasVerifiedKey = Boolean(acc.hasPaidLicense && acc.licenseKey);
        const hasActiveTrial =
          !hasVerifiedKey &&
          (acc.editionId === "pro" || acc.editionId === "enterprise") &&
          Boolean(acc.trialEndsAt && Date.parse(acc.trialEndsAt) > Date.now());
        const strictEdition = hasVerifiedKey
          ? acc.editionId
          : hasActiveTrial
            ? acc.editionId
            : "starter";
        if (!hasVerifiedKey) {
          clearLegacyUnscopedLicenseStorage("demo-workspace");
        }
        saveTenantEdition("demo-workspace", strictEdition);
        saveCommercialSession({
          userId: acc.id,
          email: acc.email,
          displayName: acc.displayName,
          businessName: acc.businessName,
          phone: acc.phone,
          city: acc.city,
          address: acc.address,
          villageName: acc.villageName,
          dusun: acc.dusun,
          kecamatan: acc.kecamatan,
          kabupaten: acc.kabupaten,
          provinsi: acc.provinsi,
          businessSector: acc.businessSector,
          role: acc.role,
          editionId: strictEdition,
          authProvider: "workspace_local",
          hasPaidLicense: hasVerifiedKey,
          trialStartedAt: acc.trialStartedAt,
          trialEndsAt: acc.trialEndsAt,
          platform: acc.platform,
          licenseKey: hasVerifiedKey ? acc.licenseKey : null,
          signedInAt: new Date().toISOString(),
        });
        router.replace("/");
        return;
      }

      // 3. Fallback to Better Auth (when DATABASE_URL is active)
      if (dbReady) {
        const result = await authClient.signIn.email({ email: normalizedEmail, password });
        if (!result.error) {
          const callback = new URLSearchParams(window.location.search).get("callbackURL");
          router.replace(callback?.startsWith("/") && !callback.startsWith("//") ? callback : "/dashboard");
          router.refresh();
          return;
        }
      }

      setError(
        serverAuthError ||
          "Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.",
      );
    } catch {
      setError("Koneksi server gagal. Periksa koneksi jaringan atau status database Neon.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotRequest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", email: forgotEmail.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        verificationCodePreview?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal meminta kode reset kata sandi.");
        return;
      }
      setForgotCodePreview(data.verificationCodePreview ?? null);
      setNotice(data.message || "Kode verifikasi 6 digit berhasil dibuat.");
      setForgotStep("confirm");
    } catch {
      setError("Tidak dapat menghubungi layanan reset kata sandi.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotConfirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    if (forgotNewPassword !== forgotConfirmPassword) {
      setError("Konfirmasi kata sandi baru tidak cocok.");
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          email: forgotEmail.trim(),
          code: forgotCode.trim(),
          newPassword: forgotNewPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Kode verifikasi tidak valid.");
        return;
      }
      resetLocalCommercialPassword(forgotEmail.trim(), forgotNewPassword);
      setEmail(forgotEmail.trim());
      setPassword("");
      setShowForgot(false);
      setForgotStep("request");
      setForgotCode("");
      setForgotCodePreview(null);
      setForgotNewPassword("");
      setForgotConfirmPassword("");
      setNotice(data.message || "Kata sandi berhasil diperbarui! Silakan masuk kembali.");
    } catch {
      setError("Gagal memperbarui kata sandi.");
    } finally {
      setBusy(false);
    }
  }

  const forgotStrength = evaluatePasswordStrength(forgotNewPassword);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#444444]">
      <CorporateNavbar activeHref="/sign-in" />

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <section className="made-fade-in w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
          <div className="flex items-center justify-between bg-[#222222] px-6 py-4 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded bg-[#00A885] font-heading text-xs font-extrabold text-white">
                W
              </span>
              <span className="font-heading text-sm font-extrabold tracking-tight">
                WACRM<span className="text-[#00A885]">.</span> Sign In
              </span>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#00D4A8]">
              Commercial OS v5.3.2
            </span>
          </div>

          <div className="p-7">
            {!showForgot ? (
              <>
                <h1 className="font-heading text-2xl font-extrabold text-[#222222]">Masuk ke Ruang Kerja</h1>
                <p className="mt-1.5 text-sm text-[#666666]">
                  Kelola percakapan omnichannel AI, Master Data, POS QR &amp; hak akses sesuai Edisi aktif.
                </p>

                {dbReady === false && (
                  <div className="mt-5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                    <p className="flex items-center gap-1.5 font-bold">
                      <Database className="h-4 w-4 text-amber-600" />
                      Mode Portal Komersial Aktif
                    </p>
                    <p className="mt-1 leading-relaxed text-amber-800">
                      Anda dapat masuk langsung menggunakan akun komersial atau menautkan <code className="font-mono">DATABASE_URL</code> Neon/Supabase untuk sinkronisasi cloud multi-perangkat.
                    </p>
                  </div>
                )}

                {notice && (
                  <p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-[#00A885]/35 bg-[#E6F7F3] p-3 text-xs font-medium text-[#006B54]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                    <span>{notice}</span>
                  </p>
                )}

                <form onSubmit={submit} className="mt-6 space-y-4">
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
                        placeholder="owner@wacrm.id"
                        className="made-input !pl-9"
                      />
                    </div>
                  </label>

                  <label className="block text-xs font-semibold text-[#333333]">
                    <div className="flex items-center justify-between">
                      <span>Kata sandi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(email);
                          setShowForgot(true);
                          setError("");
                          setNotice("");
                        }}
                        className="text-xs font-bold text-[#00A885] hover:underline"
                      >
                        Lupa password?
                      </button>
                    </div>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                      <input
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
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
                    {busy ? "Memeriksa..." : "Masuk"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="space-y-4">
                <div>
                  <h1 className="font-heading flex items-center gap-2 text-xl font-extrabold text-[#222222]">
                    <KeyRound className="h-5 w-5 text-[#00A885]" />
                    Lupa Password
                  </h1>
                  <p className="mt-1 text-xs text-[#666666]">
                    {forgotStep === "request"
                      ? "Masukkan email terdaftar Anda untuk menerima kode verifikasi 6 digit (berlaku 15 menit)."
                      : "Masukkan kode verifikasi 6 digit beserta kata sandi baru Anda."}
                  </p>
                </div>

                {notice && (
                  <p role="status" className="flex items-start gap-2 rounded-lg border border-[#00A885]/35 bg-[#E6F7F3] p-3 text-xs text-[#006B54]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                    <span>{notice}</span>
                  </p>
                )}
                {error && (
                  <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </p>
                )}

                <p className="rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700">
                  Tidak menerima kode? Periksa folder Spam, pastikan alamat email benar, lalu coba lagi setelah satu menit.
                  Jika layanan bermasalah, hubungi dukungan resmi WACRM melalui kanal yang sudah Anda kenal untuk verifikasi identitas.
                  Jangan pernah berikan kode OTP atau kata sandi kepada siapa pun, termasuk admin.
                </p>
                {forgotStep === "request" ? (
                  <form onSubmit={handleForgotRequest} className="space-y-4">
                    <label className="block text-xs font-semibold text-[#333333]">
                      Email Terdaftar
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="owner@wacrm.id"
                        className="made-input mt-1"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowForgot(false)}
                        className="rounded border border-zinc-300 px-4 py-2.5 text-xs font-semibold text-[#444444] hover:bg-zinc-50"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded bg-[#00A885] py-2.5 font-heading text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#008C6F] disabled:opacity-50"
                      >
                        {busy ? "Mengirim..." : "Kirim Kode Verifikasi"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleForgotConfirm} className="space-y-3.5">
                    {forgotCodePreview && (
                      <div className="rounded-lg border border-[#00A885]/35 bg-[#E6F7F3] p-3 text-xs text-[#006B54]">
                        <div>Kode Verifikasi (Pratinjau Lokal):</div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="font-mono text-lg font-black tracking-widest text-[#222222]">
                            {forgotCodePreview}
                          </span>
                          <button
                            type="button"
                            onClick={() => setForgotCode(forgotCodePreview)}
                            className="rounded bg-[#00A885] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Isi Otomatis
                          </button>
                        </div>
                      </div>
                    )}

                    <label className="block text-xs font-semibold text-[#333333]">
                      Kode Verifikasi 6 Digit
                      <input
                        required
                        pattern="\d{6}"
                        maxLength={6}
                        value={forgotCode}
                        onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="123456"
                        className="made-input mt-1 font-mono text-base tracking-widest"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-[#333333]">
                      Kata Sandi Baru
                      <div className="relative mt-1">
                        <input
                          type={showForgotPassword ? "text" : "password"}
                          required
                          minLength={8}
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="Minimal 8 karakter kuat"
                          className="made-input !pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPassword((v) => !v)}
                          aria-label={showForgotPassword ? "Sembunyikan sandi" : "Lihat sandi"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#797979] hover:text-[#222222]"
                        >
                          {showForgotPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>

                    {forgotNewPassword.length > 0 && (
                      <p className="text-[11px] text-[#666666]">
                        Kekuatan sandi:{" "}
                        <strong className={forgotStrength.score >= 3 ? "text-[#00A885]" : "text-amber-600"}>
                          {forgotStrength.label}
                        </strong>
                      </p>
                    )}

                    <label className="block text-xs font-semibold text-[#333333]">
                      Konfirmasi Kata Sandi Baru
                      <input
                        type={showForgotPassword ? "text" : "password"}
                        required
                        value={forgotConfirmPassword}
                        onChange={(e) => setForgotConfirmPassword(e.target.value)}
                        className="made-input mt-1"
                      />
                    </label>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setForgotStep("request")}
                        className="rounded border border-zinc-300 px-4 py-2.5 text-xs font-semibold text-[#444444]"
                      >
                        Kembali
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded bg-[#00A885] py-2.5 font-heading text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#008C6F] disabled:opacity-50"
                      >
                        {busy ? "Menyimpan..." : "Simpan Kata Sandi"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-[#666666]">
              <span>
                Belum punya akun?{" "}
                <Link href="/sign-up" className="font-bold text-[#00A885] hover:underline">
                  Daftar
                </Link>
              </span>
              <Link href="/" className="font-semibold text-[#444444] hover:text-[#00A885]">
                ← Portal Utama
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#797979]">
              <Link href="/privacy" className="hover:text-[#00A885]">Kebijakan Privasi (UU PDP)</Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-[#00A885]">Syarat &amp; Ketentuan</Link>
              <span>·</span>
              <Link href="/refund" className="hover:text-[#00A885]">Refund</Link>
            </div>
          </div>
        </section>
      </main>

      <CorporateFooter />
    </div>
  );
}
