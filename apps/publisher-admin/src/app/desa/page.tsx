"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, Landmark, ShieldCheck } from "lucide-react";
import { VillageEconomyView } from "@/components/village-economy-view";
import { buildInitialPublisherState, loadPublisherState } from "@/lib/publisher-store";
import {
  buildInitialVillageEconomyState,
  loadVillageEconomyState,
  mergeLiveVillageOfficials,
} from "@/lib/village-economy-engine";
import { sanitizeVillageLogoUrl } from "@/lib/village-print-engine";
import type { VillageOfficialProfile } from "@/lib/village-economy-types";

function VillagePortalClient() {
  const searchParams = useSearchParams();
  const initialKode = (searchParams.get("kode") || "").trim().toUpperCase();

  const [villages, setVillages] = useState<VillageOfficialProfile[]>(
    () => buildInitialVillageEconomyState().villages,
  );
  const [profile, setProfile] = useState(() => buildInitialPublisherState().profile);
  const [kodeInput, setKodeInput] = useState(initialKode || "DESA-KDR-001");
  const [pinInput, setPinInput] = useState("");
  const [authenticatedCode, setAuthenticatedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  const showToast = useCallback((text: string, tone: "success" | "error" = "success") => {
    setToast({ text, tone });
    setTimeout(() => setToast((c) => (c?.text === text ? null : c)), 4500);
  }, []);

  useEffect(() => {
    const loadedV = loadVillageEconomyState();
    setVillages(loadedV.villages);
    const loadedPub = loadPublisherState();
    setProfile(loadedPub.profile);
    if (initialKode) {
      setKodeInput(initialKode);
    }

    // Hydrate synced Village Official Profiles (including uploaded Village Logos & updated PINs) from Neon
    void fetch("/api/village", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { officials?: Array<Partial<VillageOfficialProfile>> } | null) => {
        if (data?.officials && data.officials.length > 0) {
          const merged = mergeLiveVillageOfficials(loadedV, data.officials);
          setVillages(merged.villages);
        }
      })
      .catch(() => undefined);
  }, [initialKode]);

  function handleUnlock(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanCode = kodeInput.trim().toUpperCase();
    const matched = villages.find((v) => v.villageCode === cleanCode);
    if (!matched) {
      setError(`Kode Desa "${cleanCode}" tidak terdaftar dalam Program Desa Digital.`);
      return;
    }
    if (pinInput.trim() !== matched.accessPin) {
      setError("PIN Akses Perangkat Desa tidak cocok. Periksa kembali PIN dari Publisher HQ.");
      return;
    }
    setAuthenticatedCode(matched.villageCode);
    showToast(`Selamat datang di Command Center Ekonomi ${matched.villageName}!`);
  }

  if (authenticatedCode) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl ${
              toast.tone === "error"
                ? "border-rose-500/50 bg-rose-950 text-rose-100"
                : "border-emerald-500/50 bg-emerald-950 text-emerald-100"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        )}
        <div className="mx-auto max-w-7xl">
          <VillageEconomyView
            profile={profile}
            mode="village_portal"
            lockedVillageCode={authenticatedCode}
            onToast={showToast}
            onLogoutPortal={() => {
              setAuthenticatedCode(null);
              setPinInput("");
            }}
          />
        </div>
      </div>
    );
  }

  const previewVillage = villages.find((v) => v.villageCode === kodeInput.trim().toUpperCase());
  const previewLogo = sanitizeVillageLogoUrl(previewVillage?.logoDataUrl);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-teal-950/35 to-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-lg rounded-3xl border border-teal-500/35 bg-slate-900/95 p-6 shadow-2xl md:p-8">
        <div className="flex items-center gap-3">
          {previewLogo ? (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-400/50 bg-white p-1 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewLogo}
                alt={`Logo ${previewVillage?.villageName ?? "Desa"}`}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 shadow-lg">
              <Landmark className="h-6 w-6" />
            </div>
          )}
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
              Portal Terisolasi Pemerintah Desa &amp; BUMDes
            </div>
            <h1 className="text-xl font-extrabold text-white">
              {previewVillage ? previewVillage.villageName : "WACRM Command Center Ekonomi Desa"}
            </h1>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">
          Masukkan <strong>Kode Desa</strong> dan <strong>PIN Akses Perangkat Desa</strong> untuk
          memantau produk terlaris, produsen UMKM aktif, penyerapan tenaga kerja, proyeksi ekonomi
          1–5 tahun (RPJMDes/RKPDes), dan mencetak laporan resmi berkop Pemerintah Desa secara real-time.
        </p>

        <form onSubmit={handleUnlock} className="mt-5 space-y-3.5 text-xs">
          <label className="block font-bold text-slate-200">
            Kode Program Desa
            <input
              required
              value={kodeInput}
              onChange={(e) => setKodeInput(e.target.value.toUpperCase())}
              placeholder="Contoh: DESA-KDR-001"
              className="mt-1.5 w-full rounded-xl border border-teal-500/40 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold uppercase text-white focus:border-emerald-400 focus:outline-none"
            />
          </label>
          <label className="block font-bold text-slate-200">
            PIN Akses Kepala Desa / Sekdes / BUMDes
            <input
              required
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Masukkan 6 digit PIN Desa"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm tracking-[0.25em] text-white focus:border-emerald-400 focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-300"
          >
            <KeyRound className="h-4 w-4" /> Buka Command Center Ekonomi Desa
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Quick Demo Access Helper for Presentations to Kepala Desa / Camat */}
        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Akses Cepat Presentasi / Pilot Desa Terdaftar
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {villages.slice(0, 4).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setKodeInput(v.villageCode);
                  setPinInput(v.accessPin);
                  setError(null);
                }}
                className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-left transition hover:border-teal-500/50"
              >
                <div className="font-mono text-[11px] font-extrabold text-teal-300">
                  {v.villageCode} · PIN: {v.accessPin}
                </div>
                <div className="mt-0.5 text-xs font-bold text-white">{v.villageName}</div>
                <div className="text-[10px] text-slate-400">
                  {v.kecamatan}, {v.kabupaten}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VillagePortalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs font-bold text-emerald-300">
          Memuat Portal Command Center Ekonomi Desa...
        </div>
      }
    >
      <VillagePortalClient />
    </Suspense>
  );
}
