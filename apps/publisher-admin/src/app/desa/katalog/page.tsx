"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Landmark,
  MapPin,
  MessageCircle,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
} from "lucide-react";
import {
  buildInitialVillageEconomyState,
  computeVillageAnalytics,
  loadVillageEconomyState,
  mergeLiveVillageOfficials,
  mergeLiveVillageProfiles,
  VILLAGE_SECTOR_LABELS,
  type RemoteLiveVillageProfile,
} from "@/lib/village-economy-engine";
import { sanitizeVillageLogoUrl } from "@/lib/village-print-engine";
import type {
  VillageEconomyStoreState,
  VillageOfficialProfile,
  VillageSectorId,
} from "@/lib/village-economy-types";

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function normalizeWaHref(phone: string, text: string): string | null {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  if (digits.length < 9) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function VillageCatalogClient() {
  const searchParams = useSearchParams();
  const kode = (searchParams.get("kode") || "DESA-KDR-001").trim().toUpperCase();

  const [store, setStore] = useState<VillageEconomyStoreState>(() =>
    buildInitialVillageEconomyState(),
  );
  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState<string>("ALL");

  useEffect(() => {
    const local = loadVillageEconomyState();
    setStore(local);

    // Pull live Neon officials (including uploaded Village Logo) + live UMKM profiles
    void fetch(`/api/village?code=${encodeURIComponent(kode)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            profiles?: RemoteLiveVillageProfile[];
            officials?: Array<Partial<VillageOfficialProfile>>;
          } | null,
        ) => {
          if (!data) return;
          setStore((prev) => {
            let next = prev;
            if (data.officials && data.officials.length > 0) {
              next = mergeLiveVillageOfficials(next, data.officials);
            }
            if (data.profiles && data.profiles.length > 0) {
              next = mergeLiveVillageProfiles(next, data.profiles);
            }
            return next;
          });
        },
      )
      .catch(() => undefined);
  }, [kode]);

  const village = useMemo(() => {
    return store.villages.find((v) => v.villageCode === kode) ?? store.villages[0];
  }, [kode, store.villages]);

  const analytics = useMemo(
    () =>
      computeVillageAnalytics(
        village,
        store.producers,
        store.commodities,
        undefined,
        store.activities,
      ),
    [store.activities, store.commodities, store.producers, village],
  );

  const safeLogo = sanitizeVillageLogoUrl(village.logoDataUrl);

  const filteredProducers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analytics.producers.filter((p) => {
      if (sectorFilter !== "ALL" && p.sector !== sectorFilter) return false;
      if (
        q &&
        !p.businessName.toLowerCase().includes(q) &&
        !p.mainProduct.toLowerCase().includes(q) &&
        !p.dusun.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [analytics.producers, search, sectorFilter]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Official Village Showcase Header */}
      <header className="border-b border-teal-500/30 bg-gradient-to-br from-slate-900 via-teal-950/50 to-emerald-950/35">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {safeLogo ? (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-400/60 bg-white p-1.5 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={safeLogo}
                    alt={`Logo ${village.villageName}`}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 shadow-lg">
                  <Landmark className="h-8 w-8" />
                </div>
              )}
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-[11px] font-extrabold text-emerald-300">
                  <Sparkles className="h-3 w-3" /> Etalase Produk Asli UMKM &amp; {village.bumdesName}
                </div>
                <h1 className="mt-1 text-2xl font-extrabold text-white md:text-3xl">
                  Katalog Produk Unggulan {village.villageName}
                </h1>
                <p className="mt-0.5 text-xs text-slate-300">
                  {village.kecamatan}, {village.kabupaten}, {village.provinsi} ·{" "}
                  {village.villageTagline || `${analytics.kpis.activeUmkmCount} Produsen Aktif Terverifikasi Pemerintah Desa`}
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-teal-500/30 bg-slate-950/80 px-4 py-3 text-right text-xs">
              <div className="font-mono text-[11px] font-extrabold text-teal-300">
                KODE DESA: {village.villageCode}
              </div>
              <div className="mt-0.5 text-slate-300">Balai Desa: {village.phone}</div>
              <div className="text-[10px] text-emerald-300">
                ✓ Mendukung Pembayaran QRIS &amp; Pengiriman Luar Kota
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 md:px-6">
        {/* Top Featured Commodities */}
        <section>
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-extrabold text-white">
              Komoditas Primadona {village.villageName}
            </h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {analytics.commodities.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 transition hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-bold text-teal-200">
                    {VILLAGE_SECTOR_LABELS[c.sector]}
                  </span>
                  <span className="text-[10px] font-extrabold text-amber-300">{c.momentum}</span>
                </div>
                <h3 className="mt-2 text-sm font-extrabold text-white">{c.commodityName}</h3>
                <p className="mt-1 text-[11px] text-slate-400">
                  {c.activeProducersCount} Produsen Aktif · Puncak: {c.seasonalPeak}
                </p>
                <div className="mt-3 flex items-end justify-between border-t border-slate-800 pt-2.5">
                  <div>
                    <div className="text-[10px] text-slate-400">Harga Referensi</div>
                    <div className="text-base font-extrabold text-emerald-300">
                      {fmtRp(c.avgPriceIdr)}
                      <span className="text-[10px] font-normal text-slate-400">/{c.unitLabel}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-cyan-300">
                    Terjual {c.monthlyUnitsSold.toLocaleString("id-ID")}/bln
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Search & Filter Verified Village Producers */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-cyan-400" />
              <h2 className="text-lg font-extrabold text-white">
                Direktori Produsen &amp; UMKM Terverifikasi ({filteredProducers.length})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari produk, usaha, dusun..."
                  className="rounded-xl border border-slate-700 bg-slate-900 py-2 pl-8 pr-3 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                <option value="ALL">Semua Sektor</option>
                {(Object.keys(VILLAGE_SECTOR_LABELS) as VillageSectorId[]).map((sec) => (
                  <option key={sec} value={sec}>
                    {VILLAGE_SECTOR_LABELS[sec]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredProducers.map((p) => {
              const waHref = normalizeWaHref(
                p.phone,
                `Halo ${p.businessName} (${village.villageName}), saya melihat produk "${p.mainProduct}" di Katalog Desa Digital dan ingin memesan / menanyakan harga grosir.`,
              );
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/95 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">{p.businessName}</h3>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                          <MapPin className="h-3 w-3 text-teal-400" /> {p.dusun} · {p.ownerName}
                        </p>
                      </div>
                      {p.hasQris && (
                        <span className="shrink-0 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200">
                          QRIS ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 rounded-xl bg-slate-950/70 p-2.5 text-xs font-semibold text-emerald-200">
                      {p.mainProduct}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {VILLAGE_SECTOR_LABELS[p.sector]}
                      </span>
                      {p.hasNib && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" /> NIB
                        </span>
                      )}
                      {p.hasHalal && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" /> Halal
                        </span>
                      )}
                      {p.hasPirt && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" /> PIRT
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-800">
                    {waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Pesan Langsung via WhatsApp
                      </a>
                    ) : (
                      <div className="text-center text-[11px] text-slate-400">
                        Hubungi {village.bumdesName}: {village.phone}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-400">
        Etalase Resmi Pemerintah {village.villageName} · {village.balaiDesaAddress} · Didukung Sistem WACRM Desa Digital
      </footer>
    </div>
  );
}

export default function VillageCatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs font-bold text-emerald-300">
          Memuat Katalog Produk Unggulan Desa...
        </div>
      }
    >
      <VillageCatalogClient />
    </Suspense>
  );
}
