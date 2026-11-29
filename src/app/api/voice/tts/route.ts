import { NextResponse } from "next/server";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TTS_CHARS = 480;
const CHUNK_MAX_CHARS = 180;

function sanitizeTtsText(raw: string): string {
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

async function synthesizeWithOpenAi(text: string, persona: string): Promise<ArrayBuffer | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const voice =
    persona === "cheerful_host" ? "onyx" : persona === "calm_mentor" ? "shimmer" : "nova";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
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
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function synthesizeWithIndonesianTts(text: string): Promise<Uint8Array | null> {
  const chunks = splitForTtsChunks(text);
  if (chunks.length === 0) return null;

  const buffers: Uint8Array[] = [];
  let totalLength = 0;

  for (const chunk of chunks) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=tw-ob&q=${encodeURIComponent(chunk)}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
          Accept: "audio/mpeg, audio/*;q=0.9",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const arr = new Uint8Array(await res.arrayBuffer());
      if (arr.byteLength < 100) return null;
      buffers.push(arr);
      totalLength += arr.byteLength;
    } catch {
      clearTimeout(timer);
      return null;
    }
  }

  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const b of buffers) {
    combined.set(b, offset);
    offset += b.byteLength;
  }
  return combined;
}

async function handleTtsRequest(request: Request, rawText: string, persona: string) {
  const ip = getClientIpFromRequest(request);
  const rate = checkRateLimit(`voice_tts:${ip}`, 60, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan suara dalam 1 menit." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cleanText = sanitizeTtsText(rawText);
  if (!cleanText) {
    return NextResponse.json({ error: "Teks suara kosong." }, { status: 400 });
  }

  // 1. Optional OpenAI Neural TTS if configured on server
  const openAiAudio = await synthesizeWithOpenAi(cleanText, persona);
  if (openAiAudio && openAiAudio.byteLength > 100) {
    return new NextResponse(openAiAudio, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-Voice-Engine": "openai-tts",
      },
    });
  }

  // 2. Built-in Zero-Config Indonesian TTS stream (no API key or user settings required!)
  const idAudio = await synthesizeWithIndonesianTts(cleanText);
  if (idAudio && idAudio.byteLength > 100) {
    return new NextResponse(Buffer.from(idAudio), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-Voice-Engine": "wacrm-id-tts",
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
  return handleTtsRequest(request, text, persona);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    text?: string;
    personaId?: string;
  } | null;
  return handleTtsRequest(request, body?.text ?? "", body?.personaId ?? "warm_friendly");
}
