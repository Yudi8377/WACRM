import { describe, expect, it } from "vitest";
import { naturalizeIndonesianSpeechText } from "@/lib/speech-naturalizer";
import { prepareNaturalSpeechText } from "@/lib/warm-voice";
import { sanitizeTtsText } from "@/app/api/voice/tts/route";

describe("Indonesian Speech Naturalizer & Pronunciation Engine", () => {
  it("reads CYBERMEDIA and compound brand names smoothly as words, never letter-by-letter", () => {
    const out1 = naturalizeIndonesianSpeechText("Halo Kak! Selamat datang di CYBERMEDIA DIGITAL NUSANTARA.");
    expect(out1).toContain("Saiber Media");
    expect(out1).toContain("Digital");
    expect(out1).toContain("Nusantara");
    expect(out1).not.toContain("CYBERMEDIA");
    expect(out1).not.toContain("NUSANTARA");

    expect(naturalizeIndonesianSpeechText("PT CYBERMEDIA ABADI")).toContain("P T Saiber Media Abadi");
    expect(naturalizeIndonesianSpeechText("PT. MBC BOJONEGORO INFO CYBERMEDIA")).toBe(
      "P T M B C Bojonegoro Info Saiber Media",
    );
    expect(naturalizeIndonesianSpeechText("CyberMedia Studio")).toContain("Saiber Media Studio");
    expect(naturalizeIndonesianSpeechText("CYBERTECH INDONESIA")).toContain("Saiber Tek Indonesia");
  });

  it("handles genuine Indonesian letter acronyms vs syllabic acronyms cleanly", () => {
    const out = naturalizeIndonesianSpeechText(
      "WACRM membantu UMKM cek SKU, HPP, NPWP, PPN, PPh, BPJS, PSAK, MOU, QRIS, BUMDES, FIFO, SWOT & WhatsApp Cloud API.",
    );
    // Genuine letter acronyms spaced for crystal-clear Indonesian reading
    expect(out).toContain("W A C R M");
    expect(out).toContain("U M K M");
    expect(out).toContain("S K U");
    expect(out).toContain("H P P");
    expect(out).toContain("N P W P");
    expect(out).toContain("P P N");
    expect(out).toContain("P P H");
    expect(out).toContain("B P J S");
    expect(out).toContain("P S A K");
    expect(out).toContain("M O U");
    expect(out).toContain("A P I");

    // Syllabic acronyms & brands read as smooth spoken words
    expect(out).toContain("Kuris");
    expect(out).toContain("Bumdes");
    expect(out).toContain("Fifo");
    expect(out).toContain("Swot");
    expect(out).toContain("Wotsap Klaud A P I");
  });

  it("naturalizes currency, percentages, versions, countdowns, units & English tech words", () => {
    const out = naturalizeIndonesianSpeechText(
      "Omzet hari ini Rp 1.500.000 naik 12% (SLA 99.95%) di Dashboard WACRM v5.3.5! Auto-Reply 24/7 aktif, Trial berakhir H-3 s/d 30 Nov, cetak Invoice Bluetooth Thermal 58mm & WiFi.",
    );
    expect(out).toContain("1.500.000 rupiah");
    expect(out).toContain("12 persen");
    expect(out).toContain("99 koma 95 persen");
    expect(out).toContain("dasbor");
    expect(out).toContain("versi 5 titik 3 titik 5");
    expect(out).toContain("balas otomatis dua puluh empat jam non stop");
    expect(out).toContain("masa coba");
    expect(out).toContain("H minus 3");
    expect(out).toContain("sampai dengan");
    expect(out).toContain("faktur");
    expect(out).toContain("Blutut");
    expect(out).toContain("termal 58 milimeter");
    expect(out).toContain("Waifai");
  });

  it("keeps client warm-voice.ts and server /api/voice/tts completely aligned", () => {
    const sample = "CYBERMEDIA · Total Rp 249.000 untuk UMKM dengan QRIS & Auto-Reply 24/7!";
    expect(prepareNaturalSpeechText(sample)).toBe(sanitizeTtsText(sample));
    expect(sanitizeTtsText(sample)).toContain("Saiber Media");
    expect(sanitizeTtsText(sample)).toContain("249.000 rupiah");
  });
});
