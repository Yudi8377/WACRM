import { NextResponse } from "next/server";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TTS_CHARS = 540;
const CHUNK_MAX_CHARS = 180;

interface ProviderAttempt {
  provider: string;
  ok: boolean;
  status?: number;
  contentType?: string;
  bytes?: number;
  error?: string;
}

interface TtsSynthesisResult {
  audio: Uint8Array;
  engine: string;
  contentType: string;
  attempts: ProviderAttempt[];
}

export function sanitizeTtsText(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/g, "tautan di layar")
    .replace(/[*_`~#>[\]()]/g, " ")
    .replace(/\bRp\s*(\d[\d.]*)/gi, (_, num: string) => `rupiah ${num.replace(/\./g, "")}`)
    .replace(/[^\p{L}\p{N}\s.,!?;:%/-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TTS_CHARS);
}

function splitForTtsChunks(text: string, maxLen = CHUNK_MAX_CHARS): string[] {
  if (!text) return [];
  if (text.length <= maxLen) return [text];

  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let buf = "";

  const pushWordSplit = (seg: string) => {
    const words = seg.split(/\s+/);
    let cur = "";
    for (const w of words) {
      if (!w) continue;
      if ((cur ? `${cur} ${w}` : w).length <= maxLen) {
        cur = cur ? `${cur} ${w}` : w;
      } else {
        if (cur) chunks.push(cur);
        cur = w.slice(0, maxLen);
      }
    }
    if (cur) chunks.push(cur);
  };

  for (const s of sentences) {
    const clean = s.trim();
    if (!clean) continue;
    if ((buf ? `${buf} ${clean}` : clean).length <= maxLen) {
      buf = buf ? `${buf} ${clean}` : clean;
    } else {
      if (buf) chunks.push(buf);
      if (clean.length <= maxLen) {
        buf = clean;
      } else {
        buf = "";
        pushWordSplit(clean);
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks.slice(0, 4);
}

/**
 * Strictly validates that upstream bytes are real audio (MP3 ID3/MPEG sync, WAV RIFF, or OGG)
 * and NEVER an HTML CAPTCHA or JSON error response disguised as audio/mpeg.
 */
export function isValidAudioBytes(bytes: Uint8Array, contentType: string | null): boolean {
  if (bytes.byteLength < 128) return false;
  const ct = (contentType ?? "").toLowerCase();
  if (ct.includes("text/html") || ct.includes("application/json") || ct.includes("text/plain")) {
    return false;
  }

  // Reject HTML/XML payloads even if Content-Type header is missing
  if (bytes[0] === 0x3c /* '<' */) return false;

  // MP3 with ID3 tag ("ID3")
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  // MP3 raw MPEG audio frame sync (0xFF followed by 0xE0..0xFF)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  // WAV ("RIFF")
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  // OGG ("OggS")
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;

  // Fallback: scan first 64 bytes for MPEG sync word (some streams start with padding bytes)
  const scanLimit = Math.min(bytes.byteLength - 1, 64);
  for (let i = 0; i < scanLimit; i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) return true;
  }
  return false;
}

function concatUint8Arrays(buffers: Uint8Array[]): Uint8Array {
  let totalLength = 0;
  for (const b of buffers) totalLength += b.byteLength;
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const b of buffers) {
    combined.set(b, offset);
    offset += b.byteLength;
  }
  return combined;
}

async function fetchValidatedAudio(
  url: string,
  init: RequestInit,
  timeoutMs = 5000,
): Promise<{ ok: boolean; bytes?: Uint8Array; status?: number; contentType?: string; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      return { ok: false, status: res.status, contentType, error: `HTTP ${res.status}` };
    }
    const arr = new Uint8Array(await res.arrayBuffer());
    if (!isValidAudioBytes(arr, contentType)) {
      return {
        ok: false,
        status: res.status,
        contentType,
        bytes: arr.byteLength > 0 ? undefined : undefined,
        error: `Invalid audio payload (${arr.byteLength} bytes, ${contentType || "unknown"})`,
      };
    }
    return { ok: true, bytes: arr, status: res.status, contentType: contentType || "audio/mpeg" };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

async function synthesizeWithOpenAi(
  text: string,
  persona: string,
  attempts: ProviderAttempt[],
): Promise<Uint8Array | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const voice =
    persona === "cheerful_host" ? "onyx" : persona === "calm_mentor" ? "shimmer" : "nova";
  const res = await fetchValidatedAudio(
    "https://api.openai.com/v1/audio/speech",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice,
        input: text,
        response_format: "mp3",
      }),
    },
    7000,
  );
  attempts.push({
    provider: "openai-tts",
    ok: res.ok,
    status: res.status,
    contentType: res.contentType,
    bytes: res.bytes?.byteLength,
    error: res.error,
  });
  return res.ok && res.bytes ? res.bytes : null;
}

async function synthesizeChunkedEndpoint(
  providerName: string,
  chunks: string[],
  buildUrl: (chunk: string) => string,
  headers: Record<string, string>,
  attempts: ProviderAttempt[],
): Promise<Uint8Array | null> {
  const buffers: Uint8Array[] = [];
  for (const chunk of chunks) {
    const res = await fetchValidatedAudio(buildUrl(chunk), { headers }, 4500);
    if (!res.ok || !res.bytes) {
      attempts.push({
        provider: providerName,
        ok: false,
        status: res.status,
        contentType: res.contentType,
        error: res.error,
      });
      return null;
    }
    buffers.push(res.bytes);
  }
  const combined = concatUint8Arrays(buffers);
  attempts.push({
    provider: providerName,
    ok: true,
    status: 200,
    contentType: "audio/mpeg",
    bytes: combined.byteLength,
  });
  return combined;
}

async function synthesizeIndonesianWaterfall(
  cleanText: string,
  persona: string,
): Promise<TtsSynthesisResult | null> {
  const attempts: ProviderAttempt[] = [];

  // 1. Optional OpenAI Neural TTS if configured on server
  const openAiAudio = await synthesizeWithOpenAi(cleanText, persona, attempts);
  if (openAiAudio) {
    return {
      audio: openAiAudio,
      engine: "openai-tts",
      contentType: "audio/mpeg",
      attempts,
    };
  }

  const chunks = splitForTtsChunks(cleanText, CHUNK_MAX_CHARS);
  if (chunks.length === 0) return null;

  const browserHeaders = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "audio/mpeg, audio/*;q=0.9",
  };

  // 2. Google Translate GTX API (googleapis.com — most reliable across Vercel & Cloudflare edge IPs)
  const gtxAudio = await synthesizeChunkedEndpoint(
    "google-gtx",
    chunks,
    (chunk) =>
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=id&client=gtx&q=${encodeURIComponent(chunk)}`,
    browserHeaders,
    attempts,
  );
  if (gtxAudio) {
    return { audio: gtxAudio, engine: "google-gtx", contentType: "audio/mpeg", attempts };
  }

  // 3. Google Translate tw-ob endpoint
  const twObAudio = await synthesizeChunkedEndpoint(
    "google-tw-ob",
    chunks,
    (chunk) =>
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=tw-ob&q=${encodeURIComponent(chunk)}`,
    { ...browserHeaders, Referer: "https://translate.google.com/" },
    attempts,
  );
  if (twObAudio) {
    return { audio: twObAudio, engine: "google-tw-ob", contentType: "audio/mpeg", attempts };
  }

  // 4. Google Translate dict-chrome-ex endpoint
  const dictAudio = await synthesizeChunkedEndpoint(
    "google-dict-chrome",
    chunks,
    (chunk) =>
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=dict-chrome-ex&q=${encodeURIComponent(chunk)}`,
    { ...browserHeaders, Referer: "https://translate.google.com/" },
    attempts,
  );
  if (dictAudio) {
    return { audio: dictAudio, engine: "google-dict-chrome", contentType: "audio/mpeg", attempts };
  }

  // 5. StreamElements Indonesian Google Standard/WaveNet fallback
  const seVoice = persona === "cheerful_host" ? "id-ID-Standard-B" : "id-ID-Standard-A";
  const seAudio = await synthesizeChunkedEndpoint(
    "streamelements-id",
    splitForTtsChunks(cleanText, 240),
    (chunk) =>
      `https://api.streamelements.com/kappa/v2/speech?voice=${encodeURIComponent(seVoice)}&text=${encodeURIComponent(chunk)}`,
    browserHeaders,
    attempts,
  );
  if (seAudio) {
    return { audio: seAudio, engine: "streamelements-id", contentType: "audio/mpeg", attempts };
  }

  return null;
}

async function handleTtsRequest(request: Request, rawText: string, persona: string, probe = false) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`voice_tts:${ip}`, 90, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan suara dalam 1 menit." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cleanText = sanitizeTtsText(probe && !rawText.trim() ? "Halo, suara Asisten AI WACRM aktif." : rawText);
  if (!cleanText) {
    return NextResponse.json({ error: "Teks suara kosong." }, { status: 400 });
  }

  const result = await synthesizeIndonesianWaterfall(cleanText, persona);

  if (probe) {
    if (!result) {
      return NextResponse.json({
        ok: false,
        engine: null,
        bytes: 0,
        message: "Semua provider TTS server gagal dihubungi; klien akan memakai suara perangkat.",
      });
    }
    return NextResponse.json({
      ok: true,
      engine: result.engine,
      contentType: result.contentType,
      bytes: result.audio.byteLength,
      validAudioHeader: isValidAudioBytes(result.audio, result.contentType),
      attempts: result.attempts,
    });
  }

  if (result && result.audio.byteLength >= 128) {
    // Copy to a clean ArrayBuffer slice so both Node.js (Vercel) and Cloudflare Workers (workerd)
    // stream exact binary MP3 bytes without Buffer/SharedArrayBuffer incompatibilities.
    const bodyBuffer = result.audio.buffer.slice(
      result.audio.byteOffset,
      result.audio.byteOffset + result.audio.byteLength,
    ) as ArrayBuffer;

    return new NextResponse(bodyBuffer, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Length": String(result.audio.byteLength),
        "Cache-Control": "public, max-age=86400",
        "X-Voice-Engine": result.engine,
      },
    });
  }

  return NextResponse.json(
    { error: "Layanan suara server sedang sibuk, beralih ke suara perangkat." },
    { status: 503 },
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = searchParams.get("text") ?? "";
  const persona = searchParams.get("persona") ?? "warm_friendly";
  const probe = searchParams.get("probe") === "1";
  return handleTtsRequest(request, text, persona, probe);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    text?: string;
    personaId?: string;
    probe?: boolean;
  } | null;
  return handleTtsRequest(
    request,
    body?.text ?? "",
    body?.personaId ?? "warm_friendly",
    Boolean(body?.probe),
  );
}
