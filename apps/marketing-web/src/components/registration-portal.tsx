"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Pause,
  Smartphone,
} from "lucide-react";
import {
  COMMERCIAL_EDITIONS,
  PUBLISHER_HQ_BASE_URL,
  type CommercialEditionId,
} from "@/lib/enterprise-catalog";

interface RegistrationPortalProps {
  selectedEdition: CommercialEditionId;
  onChangeEdition: (ed: CommercialEditionId) => void;
}

interface RegistrationSuccessPayload {
  registrationCode: string;
  aiWelcomeMessage: string;
  privateAccessUrl: string;
  androidDownloadUrl: string;
  publisherPortalUrl: string;
  aiTier?: string;
  aiScore?: number;
}

const ENTERPRISE_INDUSTRY_OPTIONS: Array<{
  modelId: string;
  subCode: string;
  label: string;
}> = [
  { modelId: "retail_trade", subCode: "TPL-RTL-12A", label: "Retail, Toko, Butik, Apotek & Online Shop" },
  { modelId: "b2b_distributor", subCode: "TPL-B2B-11A", label: "Distributor, Grosir B2B & Supplier Partai Besar" },
  { modelId: "fnb_catering", subCode: "TPL-FNB-09A", label: "Restoran, Kafe, Katering, Bakery & Cloud Kitchen" },
  { modelId: "clinic_service_booking", subCode: "TPL-KLN-05A", label: "Klinik, Salon, Barbershop, Bengkel & Laundry" },
  { modelId: "rental_hospitality", subCode: "TPL-RNT-06A", label: "Rental Unit, Persewaan Alat, Kost, Villa & Homestay" },
  { modelId: "education_training", subCode: "TPL-EDU-07A", label: "Lembaga Kursus, Bimbel, Sekolah & Pelatihan" },
  { modelId: "custom_manufacturing", subCode: "TPL-GRC-02A", label: "Produksi Custom, GRC, Konveksi & Manufaktur MTO" },
  { modelId: "construction_property", subCode: "TPL-KST-03A", label: "Kontraktor, Konstruksi, Arsitektur, Interior & Properti" },
  { modelId: "travel_logistics", subCode: "TPL-TRV-08A", label: "Biro Travel, Wisata, Umrah & Ekspedisi Cargo" },
  { modelId: "agribusiness_coop", subCode: "TPL-AGR-10A", label: "Agribisnis, Pertanian, Peternakan, BUMDes & Koperasi" },
  { modelId: "media_agency", subCode: "TPL-MED-01A", label: "Media, Cybermedia, Portal Berita & Agensi Digital" },
  { modelId: "professional_services", subCode: "TPL-PRO-04A", label: "Jasa Profesional, Konsultan, Notaris, Hukum & IT" },
];

export function RegistrationPortal({
  selectedEdition,
  onChangeEdition,
}: RegistrationPortalProps) {
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [city, setCity] = useState("Jakarta");
  const [selectedIndustryKey, setSelectedIndustryKey] = useState(
    ENTERPRISE_INDUSTRY_OPTIONS[1].subCode,
  );
  const [teamSize, setTeamSize] = useState("10-50 Staf");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState<RegistrationSuccessPayload | null>(null);
  const [countdown, setCountdown] = useState(12);
  const [autoRedirectPaused, setAutoRedirectPaused] = useState(false);

  // Auto-open the client's pre-filled WACRM workspace (never the Publisher admin lock screen)
  useEffect(() => {
    if (!success || autoRedirectPaused || !success.privateAccessUrl) return;
    if (countdown <= 0) {
      window.location.assign(success.privateAccessUrl);
      return;
    }
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [success, countdown, autoRedirectPaused]);

  const selectedIndustry =
    ENTERPRISE_INDUSTRY_OPTIONS.find((opt) => opt.subCode === selectedIndustryKey) ??
    ENTERPRISE_INDUSTRY_OPTIONS[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${PUBLISHER_HQ_BASE_URL}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          companyName: companyName.trim(),
          email: email.trim(),
          whatsapp: whatsapp.trim(),
          city: city.trim() || "Indonesia",
          industry: selectedIndustry.label,
          businessModel: selectedIndustry.modelId,
          businessSubSectorCode: selectedIndustry.subCode,
          businessSubSectorName: selectedIndustry.label,
          teamSize,
          interestedEdition: selectedEdition,
          source: "enterprise_website",
          notes: notes.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        registrationCode?: string;
        aiWelcomeMessage?: string;
        aiWelcomeReply?: string;
        aiTier?: string;
        aiScore?: number;
        privateAccessUrl?: string;
        androidDownloadUrl?: string;
        publisherPortalUrl?: string;
        lead?: { aiTier?: string; aiScore?: number };
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal memproses pendaftaran ke Publisher HQ.");
      }

      setSuccess({
        registrationCode: data.registrationCode || `WCRM-${Date.now().toString().slice(-6)}`,
        aiWelcomeMessage:
          data.aiWelcomeMessage ||
          data.aiWelcomeReply ||
          "Pendaftaran Anda telah diterima, tercatat langsung di Neon Cloud & Publisher HQ, dan langsung diproses oleh 5 Agen AI WACRM.",
        privateAccessUrl: data.privateAccessUrl || "",
        androidDownloadUrl: data.androidDownloadUrl || "",
        publisherPortalUrl: data.publisherPortalUrl || PUBLISHER_HQ_BASE_URL,
        aiTier: data.aiTier || data.lead?.aiTier,
        aiScore: data.aiScore ?? data.lead?.aiScore,
      });
      setCountdown(12);
      setAutoRedirectPaused(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kendala koneksi ke server pendaftaran. Silakan coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="made-fade-in space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3.5">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00A885]">
            <CheckCircle2 className="h-4 w-4" /> Terdaftar di Publisher HQ · {success.registrationCode}
          </span>
          {success.aiTier && (
            <span className="rounded bg-[#E6F7F3] px-2.5 py-1 text-[11px] font-semibold text-[#008C6F]">
              AI BANT: {success.aiTier} ({success.aiScore ?? 80}/100)
            </span>
          )}
        </div>

        <div className="rounded-lg border-l-4 border-[#00A885] bg-[#F5F5F5] p-4 text-xs leading-relaxed text-[#333333]">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00A885]">
            <Bot className="h-4 w-4" /> Respon Otomatis Nadia AI · Publisher HQ 24/7
          </div>
          <p className="whitespace-pre-line">{success.aiWelcomeMessage}</p>
        </div>

        {success.privateAccessUrl && (
          <div className="rounded-lg border border-[#00A885]/40 bg-[#E6F7F3]/70 p-4 text-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#008C6F]">
              <KeyRound className="h-4 w-4" /> Akses Ruang Kerja Klien Siap Diaktifkan
            </div>
            <p className="mt-1.5 text-[#444444]">
              Data usaha &amp; sektor industri Anda sudah tersinkron otomatis ke sistem WACRM. Klik
              tombol di bawah untuk mengatur kata sandi &amp; langsung masuk ke workspace Web atau
              unduh APK Android resmi:
            </p>
            <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <a
                href={success.privateAccessUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded bg-[#00A885] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#008C6F]"
              >
                <ExternalLink className="h-4 w-4" /> Aktifkan Workspace Klien Sekarang
              </a>
              {success.androidDownloadUrl && (
                <a
                  href={success.androidDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded bg-[#222222] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#00A885]"
                >
                  <Smartphone className="h-4 w-4" /> Unduh APK Android v5.3.5
                </a>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded bg-white/90 px-3 py-2 text-[11px] text-[#555555]">
              <span>
                Kode Registrasi Resmi:{" "}
                <strong className="font-mono text-[#222222]">{success.registrationCode}</strong> ·{" "}
                {autoRedirectPaused
                  ? "Pengalihan otomatis dijeda."
                  : `Membuka workspace klien otomatis dalam ${countdown} detik…`}
              </span>
              <button
                type="button"
                onClick={() => setAutoRedirectPaused((p) => !p)}
                className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#333333] hover:border-[#222222]"
              >
                <Pause className="h-3 w-3" /> {autoRedirectPaused ? "Lanjutkan" : "Jeda"}
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="text-xs font-semibold text-[#008C6F] hover:underline"
          >
            Daftarkan perusahaan / cabang lain →
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="made-fade-in space-y-4 text-sm">
      {errorMsg && (
        <div className="rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Nama Lengkap PIC *
          </span>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Budi Santoso"
            className="made-input"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Perusahaan / Usaha *
          </span>
          <input
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="PT Nusantara Distribusi"
            className="made-input"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Email Bisnis *
          </span>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@perusahaan.co.id"
            className="made-input"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            No. WhatsApp Aktif *
          </span>
          <input
            required
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="0812xxxxxxxx"
            className="made-input"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Kota / Kabupaten *
          </span>
          <input
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Surabaya / Jakarta"
            className="made-input"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Bidang Usaha (12 Sektor) *
          </span>
          <select
            value={selectedIndustryKey}
            onChange={(e) => setSelectedIndustryKey(e.target.value)}
            className="made-input"
          >
            {ENTERPRISE_INDUSTRY_OPTIONS.map((opt) => (
              <option key={opt.subCode} value={opt.subCode}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
            Skala Tim
          </span>
          <select
            value={teamSize}
            onChange={(e) => setTeamSize(e.target.value)}
            className="made-input"
          >
            <option value="1-5 Staf">1–5 Staf (UMKM)</option>
            <option value="6-15 Staf">6–15 Staf (UKM)</option>
            <option value="10-50 Staf">15–50 Staf</option>
            <option value="50+ Staf / Multi-Cabang">50+ Staf / Holding</option>
          </select>
        </label>
      </div>

      <div>
        <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
          Pilih Edisi Lisensi *
        </span>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {COMMERCIAL_EDITIONS.map((ed) => {
            const active = selectedEdition === ed.id;
            return (
              <button
                key={ed.id}
                type="button"
                onClick={() => onChangeEdition(ed.id)}
                className={`rounded-md border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-[#00A885] bg-[#00A885] text-white shadow-sm"
                    : "border-zinc-200 bg-[#FAFAFA] text-[#222222] hover:border-[#00A885]"
                }`}
              >
                <div className="text-xs font-bold leading-snug">{ed.name}</div>
                <div className={`mt-0.5 text-[11px] ${active ? "text-white/90" : "text-[#666666]"}`}>
                  {ed.monthlyPriceLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#555555]">
          Catatan Kebutuhan (Opsional)
        </span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Contoh: 5 cabang, kasir QR barcode & laporan PSAK 72."
          className="made-input resize-none"
        />
      </label>

      <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-[#797979] sm:max-w-sm">
          Data Anda otomatis terintegrasi ke Publisher HQ &amp; tautan aktivasi workspace Web + APK
          Android langsung terbuka setelah pendaftaran.
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#00A885] px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-md shadow-[#00A885]/25 transition hover:bg-[#008C6F] disabled:opacity-50 sm:w-auto"
        >
          {submitting ? "Menyinkronkan ke Publisher HQ…" : "Daftar & Buka Akses"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
