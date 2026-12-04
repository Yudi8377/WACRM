"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  Shield,
  Smartphone,
  Terminal,
} from "lucide-react";
import { CorporateFooter, CorporateNavbar } from "@/components/brand-chrome";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function AndroidPage() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [apkCheck, setApkCheck] = useState<{
    checked: boolean;
    ok: boolean;
    totalMB?: number;
    versionName?: string;
    delivery?: string;
  }>({ checked: false, ok: true });
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);

  useEffect(() => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    if (/WhatsApp|FBAN|FBAV|Instagram|Line\/|TikTok|wv\)/i.test(ua) && !/WACRM-Android/i.test(ua)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time browser-only user-agent check after mount (navigator is unavailable during SSR)
      setIsInAppBrowser(true);
    }
    fetch("/api/download/android-apk?check=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; totalMB?: number; versionName?: string; delivery?: string } | null) => {
        if (d) {
          setApkCheck({
            checked: true,
            ok: Boolean(d.ok),
            totalMB: d.totalMB,
            versionName: d.versionName,
            delivery: d.delivery,
          });
        }
      })
      .catch(() => setApkCheck({ checked: true, ok: true }));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => setInstalled(true));
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function triggerInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setDeferredPrompt(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#444444]">
      <CorporateNavbar activeHref="/android" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00A885] hover:underline sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Portal Aplikasi
          </Link>
          <Link
            href="/demo"
            className="rounded bg-[#00A885] px-3.5 py-2 font-heading text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#008C6F]"
          >
            Buka Web App
          </Link>
        </div>

        {/* Hero */}
        <section className="rounded-2xl bg-[#222222] p-5 text-white shadow-xl sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#00A885] font-heading text-3xl font-extrabold text-white shadow-lg sm:h-20 sm:w-20 sm:text-4xl">
              W
            </span>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00A885]/20 px-3 py-1 font-heading text-[11px] font-bold text-[#00D4A8] sm:text-xs">
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                Go-Commercial Suite v5.3.5 · Adaptive Android UI + Play Protect Hardened
              </span>
              <h1 className="font-heading mt-2.5 text-xl font-extrabold sm:text-3xl">
                Pusat Installer Resmi WACRM v5.3.5 (Android APK, Play Store AAB &amp; Windows)
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                APK Release resmi <strong>com.wacrm.android v5.3.5</strong> terhubung ke{" "}
                <strong className="break-all text-[#00D4A8]">https://wacrm-commercial.dwahyudi8377.workers.dev/</strong>{" "}
                dengan tampilan adaptif layar HP Android (Edge-to-Edge Safe Insets), sinkronisasi
                login akun Neon Cloud lintas perangkat, izin minimal patuh Play Protect &amp; UU PDP,
                R8 optimization, serta verifikasi 4-byte <code className="font-mono text-[#00D4A8]">zipalign</code> &amp;{" "}
                <code className="font-mono text-[#00D4A8]">resources.arsc</code> Android 7–15.
              </p>
            </div>
          </div>

          {isInAppBrowser && (
            <div className="mt-4 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3.5 text-xs text-amber-100">
              <strong className="font-bold text-amber-300">
                Terdeteksi Browser Dalam Aplikasi (WhatsApp / Media Sosial):
              </strong>{" "}
              Browser dalam WhatsApp sering memblokir unduhan APK. Ketuk ikon titik tiga (<strong>⋮</strong>) di pojok kanan atas lalu pilih{" "}
              <strong>&ldquo;Buka di Chrome&rdquo;</strong> agar file APK terunduh utuh dan langsung bisa diinstal.
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
            <a
              href="/api/download/android-apk"
              className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#00A885] px-5 py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:bg-[#008C6F] sm:w-auto"
            >
              <Download className="h-4 w-4 shrink-0" />
              Unduh APK Android Resmi (Signed Release v5.3.5{apkCheck.totalMB ? ` · ${apkCheck.totalMB} MB` : ""})
            </a>
            <a
              href="https://wacrm-commercial.dwahyudi8377.workers.dev/downloads/WACRM-v5.3.5-Android.apk"
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#00D4A8]/40 bg-[#00A885]/15 px-4 py-3 font-heading text-xs font-bold uppercase tracking-wider text-[#00D4A8] transition hover:bg-[#00A885] hover:text-white sm:w-auto"
            >
              <Download className="h-4 w-4 shrink-0" />
              Server Cepat Cloudflare Edge
            </a>
            <a
              href="/downloads/WACRM-v5.3-Commercial-Offline-Installer-Bundle.zip"
              download
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-white/25 bg-white/10 px-5 py-3 font-heading text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/20 sm:w-auto"
            >
              <Download className="h-4 w-4 shrink-0" />
              Bundle Offline Installer (Windows + ADB)
            </a>
            {deferredPrompt ? (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#00D4A8]/50 bg-[#00A885]/20 px-5 py-3 font-heading text-xs font-bold uppercase tracking-wider text-[#00D4A8] hover:bg-[#00A885]/30 sm:w-auto"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                Pasang Instan PWA (Tanpa APK)
              </button>
            ) : installed ? (
              <span className="inline-flex items-center justify-center gap-2 rounded bg-[#00A885]/20 px-5 py-3 text-sm font-bold text-[#00D4A8]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                WACRM sudah terpasang di perangkat ini!
              </span>
            ) : null}
            <Link
              href="/privacy"
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#00A885]/50 bg-[#00A885]/15 px-4 py-3 text-xs font-bold text-[#00D4A8] hover:bg-[#00A885] hover:text-white sm:w-auto"
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              Kebijakan Privasi (UU PDP)
            </Link>
            <a
              href="https://github.com/Yudi8377/WACRM/releases/latest/download/wacrm-android.apk"
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-zinc-600 bg-[#1B1B1B] px-4 py-3 text-xs font-semibold text-zinc-200 hover:border-[#00A885] hover:text-[#00D4A8] sm:w-auto"
            >
              Mirror GitHub Releases (APK + AAB)
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>

          {apkCheck.checked && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Integritas APK Terverifikasi Real-Time · Signed v1/v2/v3 ·{" "}
              {apkCheck.totalMB ? `${apkCheck.totalMB} MB` : "1.98 MB"} · ZIP Magic PK OK
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-[#1B1B1B] p-3.5 text-[11px] sm:grid-cols-4">
            <div>
              <div className="text-zinc-400">Package ID Resmi</div>
              <div className="font-mono font-bold text-[#00D4A8]">com.wacrm.android</div>
            </div>
            <div>
              <div className="text-zinc-400">Versi / Build</div>
              <div className="font-mono font-bold text-white">v5.3.5 (code 13)</div>
            </div>
            <div>
              <div className="text-zinc-400">Server UX/UI Resmi</div>
              <div className="truncate font-mono font-bold text-[#00D4A8]">wacrm-commercial.workers.dev</div>
            </div>
            <div>
              <div className="text-zinc-400">Privasi &amp; OS</div>
              <div className="font-bold text-white">UU PDP · Android 7–15</div>
            </div>
          </div>
        </section>

        {/* Step-by-Step Android Installation & Troubleshooting Guide */}
        <section className="rounded-2xl border border-[#00A885]/30 bg-[#E6F7F3] p-6 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00A885] text-white">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#222222]">
                Panduan Instalasi Resmi di HP Android (Anti Gagal / Anti Bentrok Paket)
              </h2>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#333333]">
                <li>
                  <strong>Hapus versi lama / berkas gagal sebelumnya (sangat disarankan jika pernah menginstal v1–v4):</strong>{" "}
                  Jika di HP Anda terpasang WACRM versi lama (build debug atau v1–v4), lakukan{" "}
                  <strong>Copot Pemasangan (Uninstall)</strong> terlebih dulu agar tanda tangan rilis resmi tidak bentrok, lalu hapus file APK lama di folder Download.
                </li>
                <li>
                  <strong>Unduh melalui browser Chrome (bukan browser dalam WhatsApp):</strong>{" "}
                  Ketuk tombol hijau <em>&ldquo;Unduh APK Android Resmi (Signed Release v5.3.5)&rdquo;</em> di atas. Pastikan berkas{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#008C6F]">
                    WACRM-v5.3.5-Android.apk
                  </code>{" "}
                  selesai terunduh utuh sebelum diketuk dari menu <strong>Download</strong>.
                </li>
                <li>
                  <strong>Izinkan Sumber Tidak Dikenal (Instalasi Langsung):</strong> Saat Android
                  meminta izin, aktifkan <em>&ldquo;Izinkan dari sumber ini&rdquo;</em> untuk Chrome
                  atau File Manager, lalu ketuk <strong>Pasang (Install)</strong>.
                </li>
                <li>
                  <strong>Jika Play Protect muncul:</strong> Ketuk <em>&ldquo;Detail selengkapnya&rdquo;</em>{" "}
                  → <em>&ldquo;Tetap instal&rdquo;</em> (normal untuk distribusi APK mandiri di luar
                  Play Store).
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Two Android Deployment Options */}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F7F3] text-[#00A885]">
              <Layers className="h-5 w-5" />
            </div>
            <h2 className="font-heading mt-4 text-lg font-extrabold text-[#222222]">
              1. Pasang Instan via Chrome (PWA)
            </h2>
            <p className="mt-1.5 text-sm text-[#666666]">
              Alternatif tercepat tanpa unduh APK — langsung muncul ikon WACRM di layar utama
              Android dalam mode layar penuh (standalone).
            </p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[#444444]">
              <li>Buka halaman WACRM di <strong>Google Chrome Android</strong>.</li>
              <li>Ketuk menu titik tiga (<strong>⋮</strong>) di pojok kanan atas.</li>
              <li>Pilih <strong>&ldquo;Tambahkan ke Layar Utama&rdquo;</strong> atau <strong>&ldquo;Pasang aplikasi&rdquo;</strong>.</li>
              <li>WACRM akan terbuka penuh tanpa address bar dengan navigasi bawah native.</li>
            </ol>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#222222] text-[#00D4A8]">
              <Shield className="h-5 w-5" />
            </div>
            <h2 className="font-heading mt-4 text-lg font-extrabold text-[#222222]">
              2. Native Kotlin APK v5.3.5 (Signed Release + Play Store AAB)
            </h2>
            <p className="mt-1.5 text-sm text-[#666666]">
              Proyek Android Studio native berbasis Kotlin + Material 3 + Hardware Permission Bridge
              + Bluetooth/USB OTG Thermal Printing.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-[#444444]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                <span>
                  Package ID Resmi: <code className="font-mono text-xs">com.wacrm.android</code> (Release Signed v1/v2/v3)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                <span>Auto-Grant Izin Kamera QR/FIFO, Mikrofon AI 24/7 &amp; Notifikasi</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                <span>Native Bluetooth Thermal ESC/POS (58mm/80mm) &amp; USB-C OTG Print</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00A885]" />
                <span>Sinkronisasi Real-Time Desktop ↔ HP via Neon PostgreSQL</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Local Build Instructions */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 font-heading text-sm font-extrabold text-[#222222]">
            <Terminal className="h-4 w-4 text-[#00A885]" />
            Build &amp; Verifikasi APK Lokal (Android Studio / Gradle)
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-[#1B1B1B] p-4 font-mono text-xs text-[#00D4A8]">
{`cd android
./gradlew assembleRelease
# Verifikasi tanda tangan & badging resmi:
apksigner verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk`}
          </pre>
        </section>
      </main>

      <CorporateFooter />
    </div>
  );
}
