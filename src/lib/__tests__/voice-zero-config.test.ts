import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/voice/tts/route";
import {
  hasIndonesianBrowserVoice,
  prepareNaturalSpeechText,
  speakWarmIndonesian,
  splitIntoNaturalSpeechChunks,
} from "@/lib/warm-voice";

describe("Zero-Config AI Voice Assistant Engine & Server TTS API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cleans markdown, symbols, and currency cleanly for natural Indonesian speech", () => {
    const cleaned = prepareNaturalSpeechText(
      "**Halo Kak!** Total omzet hari ini Rp 1.500.000 (naik 12%) ✅ -> https://wacrm.id",
    );
    expect(cleaned).not.toContain("**");
    expect(cleaned).not.toContain("https://");
    expect(cleaned.toLowerCase()).toContain("rupiah");
  });

  it("splits long Indonesian replies at natural sentence boundaries", () => {
    const longReply =
      "Halo Kak, laporan bisnis hari ini sangat positif. Penjualan meningkat signifikan dibanding minggu lalu. Stok barang utama masih aman di gudang utama. Apakah Kakak ingin saya bacakan rincian piutang pelanggan juga?";
    const chunks = splitIntoNaturalSpeechChunks(longReply, 100);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.length <= 120)).toBe(true);
  });

  it("detects whether an Indonesian OS voice is installed (returns false when missing to trigger server MP3 TTS)", () => {
    expect(hasIndonesianBrowserVoice([])).toBe(false);
    expect(
      hasIndonesianBrowserVoice([
        { lang: "en-US", name: "Google US English" } as SpeechSynthesisVoice,
      ]),
    ).toBe(false);
    expect(
      hasIndonesianBrowserVoice([
        { lang: "id-ID", name: "Google Bahasa Indonesia" } as SpeechSynthesisVoice,
      ]),
    ).toBe(true);
  });

  it("validates empty text with HTTP 400 on /api/voice/tts", async () => {
    const res = await GET(new Request("http://localhost:3000/api/voice/tts?text="));
    expect(res.status).toBe(400);

    const postRes = await POST(
      new Request("http://localhost:3000/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "   " }),
      }),
    );
    expect(postRes.status).toBe(400);
  });

  it("returns audio/mpeg bytes from /api/voice/tts when upstream TTS responds", async () => {
    const fakeMp3 = new Uint8Array(256);
    fakeMp3.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x10]);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(fakeMp3, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      }),
    );

    const res = await POST(
      new Request("http://localhost:3000/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Halo Kak, semua laporan bisnis siap dibacakan." }),
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    const buf = new Uint8Array(await res.arrayBuffer());
    expect(buf.byteLength).toBe(256);
  });

  it("returns unavailable engine gracefully when called outside browser without speechSynthesis", () => {
    const res = speakWarmIndonesian({ text: "Halo test" });
    expect(res.engine).toBe("unavailable");
  });
});
