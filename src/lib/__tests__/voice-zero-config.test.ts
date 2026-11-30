import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST, isValidAudioBytes } from "@/app/api/voice/tts/route";
import {
  hasIndonesianBrowserVoice,
  prepareNaturalSpeechText,
  primeMobileSpeechEngine,
  speakWarmIndonesian,
  splitIntoNaturalSpeechChunks,
  stopWarmSpeech,
} from "@/lib/warm-voice";

describe("Zero-Config AI Voice Assistant Engine & Server TTS API", () => {
  afterEach(() => {
    stopWarmSpeech();
    vi.restoreAllMocks();
    // Clean up any mocked globals
    if ("window" in globalThis) {
      delete (globalThis as { window?: unknown }).window;
    }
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

  it("detects whether an Indonesian OS voice is installed", () => {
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

  it("strictly rejects HTML/CAPTCHA responses disguised as audio and accepts valid MP3 bytes", () => {
    const htmlBytes = new TextEncoder().encode("<!DOCTYPE html><html><body>Sorry CAPTCHA</body></html>".repeat(5));
    expect(isValidAudioBytes(htmlBytes, "audio/mpeg")).toBe(false);
    expect(isValidAudioBytes(htmlBytes, "text/html")).toBe(false);

    const mp3Id3 = new Uint8Array(256);
    mp3Id3.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
    expect(isValidAudioBytes(mp3Id3, "audio/mpeg")).toBe(true);

    const mp3Sync = new Uint8Array(256);
    mp3Sync.set([0xff, 0xfb, 0x90, 0x64]);
    expect(isValidAudioBytes(mp3Sync, "audio/mpeg")).toBe(true);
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

  it("fails over across TTS providers when provider 1 returns CAPTCHA/429 and returns valid MP3", async () => {
    const fakeMp3 = new Uint8Array(256);
    fakeMp3.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x10]);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response("<html><body>Rate Limited</body></html>", {
          status: 429,
          headers: { "Content-Type": "text/html" },
        }),
      )
      .mockResolvedValueOnce(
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
    expect(res.headers.get("x-voice-engine")).toBe("google-tw-ob");
    const buf = new Uint8Array(await res.arrayBuffer());
    expect(buf.byteLength).toBe(256);
  });

  it("returns structured JSON diagnostic on /api/voice/tts?probe=1", async () => {
    const fakeMp3 = new Uint8Array(320);
    fakeMp3.set([0xff, 0xfb, 0x90, 0x64]);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(fakeMp3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }),
    );

    const res = await GET(new Request("http://localhost:3000/api/voice/tts?probe=1"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      engine: string;
      bytes: number;
      validAudioHeader: boolean;
    };
    expect(json.ok).toBe(true);
    expect(json.engine).toBe("google-gtx");
    expect(json.bytes).toBe(320);
    expect(json.validAudioHeader).toBe(true);
  });

  it("plays server MP3 via persistent Web AudioContext right after primeMobileSpeechEngine() without mute/pause race", async () => {
    const startedSources: number[] = [];
    const fakeMp3 = new Uint8Array(256);
    fakeMp3.set([0x49, 0x44, 0x33, 0x03, 0x00]);

    class FakeAudioContext {
      state: "running" | "suspended" | "closed" = "running";
      currentTime = 0;
      destination = {};
      resume = vi.fn(async () => {
        this.state = "running";
      });
      createBuffer = vi.fn(() => ({ duration: 0.01 }));
      createGain = vi.fn(() => ({
        gain: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      }));
      createBufferSource = vi.fn(() => {
        const src: {
          buffer: unknown;
          onended: (() => void) | null;
          connect: ReturnType<typeof vi.fn>;
          disconnect: ReturnType<typeof vi.fn>;
          start: ReturnType<typeof vi.fn>;
          stop: ReturnType<typeof vi.fn>;
        } = {
          buffer: null,
          onended: null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(() => {
            startedSources.push(Date.now());
            setTimeout(() => src.onended?.(), 5);
          }),
          stop: vi.fn(),
        };
        return src;
      });
      decodeAudioData = vi.fn(async () => ({ duration: 1.2 }));
    }

    const fakeWin = {
      location: { origin: "https://wacrm-seven-dusky.vercel.app" },
      AudioContext: FakeAudioContext,
    };
    Object.defineProperty(globalThis, "window", {
      value: fakeWin,
      configurable: true,
      writable: true,
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(fakeMp3, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      }),
    );

    const onStart = vi.fn();
    const onEnd = vi.fn();

    // Calling primeMobileSpeechEngine immediately before speakWarmIndonesian MUST NOT cancel speech!
    primeMobileSpeechEngine();
    const result = speakWarmIndonesian({
      text: "Halo Kak, suara Asisten AI aktif sempurna!",
      onStart,
      onEnd,
    });

    expect(result.engine).toBe("server_audio");

    await new Promise((r) => setTimeout(r, 40));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    // 1 silent prime buffer + 1 real TTS MP3 buffer played cleanly
    expect(startedSources.length).toBeGreaterThanOrEqual(2);
  });

  it("permits data: and blob: audio sources in next.config.ts CSP media-src", () => {
    const cfg = fs.readFileSync(path.resolve(__dirname, "../../../next.config.ts"), "utf8");
    expect(cfg).toContain("media-src 'self' data: blob:");
  });

  it("returns unavailable engine gracefully when called outside browser without speechSynthesis", () => {
    const res = speakWarmIndonesian({ text: "Halo test" });
    expect(res.engine).toBe("unavailable");
  });
});
