import { getAndroidBridge } from "@/lib/printer";

export type WarmVoicePersonaId = "warm_friendly" | "calm_mentor" | "cheerful_host";

export interface WarmVoicePersona {
  id: WarmVoicePersonaId;
  name: string;
  tagline: string;
  rate: number;
  pitch: number;
  sampleGreeting: string;
}

export const WARM_VOICE_PERSONAS: WarmVoicePersona[] = [
  {
    id: "warm_friendly",
    name: "Sari · Ramah & Hangat",
    tagline: "Suara alami, akrab & menenangkan seperti rekan bisnis pribadi",
    rate: 0.96,
    pitch: 1.04,
    sampleGreeting:
      "Halo, selamat datang! Saya Sari, asisten pribadi suara Anda. Senang sekali bisa menemani usaha Anda hari ini. Ada yang bisa saya bantu?",
  },
  {
    id: "calm_mentor",
    name: "Nadia · Tenang & Elegan",
    tagline: "Intonasi lembut, jelas & terstruktur untuk analisis keuangan & laporan",
    rate: 0.91,
    pitch: 0.97,
    sampleGreeting:
      "Halo, saya Nadia. Saya siap membantu menganalisis omzet, stok gudang, dan prospek usaha Anda dengan tenang dan akurat.",
  },
  {
    id: "cheerful_host",
    name: "Bima · Ceria & Semangat",
    tagline: "Penuh energi positif untuk menyemangati penjualan harian Anda",
    rate: 1.03,
    pitch: 1.08,
    sampleGreeting:
      "Halo semangat pagi! Saya Bima, siap bantu kejar target penjualan dan follow up prospek hari ini. Yuk kita mulai!",
  },
];

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeWatchdogTimer: ReturnType<typeof setInterval> | null = null;
let activeStallTimer: ReturnType<typeof setTimeout> | null = null;
let activeStartDelayTimer: ReturnType<typeof setTimeout> | null = null;
let activeAndroidEndTimer: ReturnType<typeof setTimeout> | null = null;
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;

// Persistent singleton Web AudioContext (NEVER closed, NEVER collides with HTMLAudioElement!)
let sharedAudioContext: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeFetchAbort: AbortController | null = null;
let audioPlaybackActive = false;
let globalUnlockInstalled = false;
let speechGenerationId = 0;

export const COMPANION_FAB_PREF_KEY = "wacrm_companion_fab_visibility_v5";
export const COMPANION_FAB_EVENT = "wacrm:companion-fab-pref";

/**
 * Determines whether the floating AI Voice Companion launcher should be shown.
 * Default: HIDDEN on Android / mobile viewports (< 768px) to avoid blocking forms/buttons
 * (the top header bar already provides a clean 1-tap Asisten Suara AI icon),
 * and VISIBLE on desktop unless the user hides it.
 */
export function loadCompanionFabVisible(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const saved = window.localStorage.getItem(COMPANION_FAB_PREF_KEY);
    if (saved === "visible") return true;
    if (saved === "hidden") return false;
  } catch {
    // ignore storage restrictions
  }
  const isSmallOrMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobile|WACRM-Android/i.test(navigator.userAgent || "");
  return !isSmallOrMobile;
}

export function saveCompanionFabVisible(visible: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMPANION_FAB_PREF_KEY, visible ? "visible" : "hidden");
    window.dispatchEvent(new CustomEvent(COMPANION_FAB_EVENT, { detail: visible }));
  } catch {
    // ignore
  }
}

export function isWarmSpeechActive(): boolean {
  return Boolean(activeUtteranceRef || activeAndroidEndTimer || audioPlaybackActive);
}

function isMobileSpeechRuntime(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
}

function getAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getSharedAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    try {
      sharedAudioContext = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioContext;
}

function canUseServerAudioPlayer(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof fetch === "function" &&
    typeof window.location?.origin === "string" &&
    /^https?:/i.test(window.location.origin) &&
    (typeof Audio !== "undefined" || getAudioContextCtor() !== null)
  );
}

/**
 * Unlocks the persistent singleton Web AudioContext inside ANY user tap/click/keydown gesture
 * using a 1-sample zero-amplitude Web Audio buffer (ZERO data: URI, ZERO CSP risk, ZERO
 * HTMLAudioElement pause/mute race!). Once unlocked, async /api/voice/tts playback works 100%
 * reliably across Chrome, Edge, Safari, iOS, Android Chrome & Android WebView.
 */
export function primeMobileSpeechEngine(): void {
  if (typeof window === "undefined") return;
  try {
    // 1. Unlock persistent Web AudioContext (never pauses or mutes active speech!)
    const ctx = getSharedAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      if (!audioPlaybackActive) {
        try {
          const silentBuf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silentBuf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // ignore
        }
      }
    }

    // 2. Warm browser voice registry (never inject empty utterance if speech is active)
    if ("speechSynthesis" in window) {
      loadAvailableVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    }
  } catch {
    // ignore priming failure
  }
}

/**
 * Installs a lightweight passive global unlock listener on the first user interaction anywhere
 * in WACRM so Web Audio is ALREADY unlocked before the user even opens Asisten Suara AI.
 */
export function installGlobalAudioUnlock(): () => void {
  if (typeof window === "undefined" || globalUnlockInstalled) return () => {};
  globalUnlockInstalled = true;
  const handler = () => {
    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    } else if (!ctx) {
      primeMobileSpeechEngine();
    }
    if ("speechSynthesis" in window && cachedVoices.length === 0) {
      loadAvailableVoices();
    }
  };
  const events: Array<keyof WindowEventMap> = ["pointerdown", "touchstart", "click", "keydown"];
  for (const ev of events) {
    window.addEventListener(ev, handler, { capture: true, passive: true });
  }
  return () => {
    globalUnlockInstalled = false;
    for (const ev of events) {
      window.removeEventListener(ev, handler, { capture: true });
    }
  };
}

/**
 * Plays a very soft, warm 2-note chime using the persistent singleton Web AudioContext
 * (never leaks AudioContexts and reinforces user-gesture audio unlock).
 */
export function playWarmActivationChime(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // Soft C5 -> E5 warm interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.001, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.1 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.1 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.24);
    });
    return true;
  } catch {
    return false;
  }
}

export function loadAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) cachedVoices = list;
  return cachedVoices;
}

export function subscribeVoicesChanged(onChange: (voices: SpeechSynthesisVoice[]) => void): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return () => {};
  const handler = () => {
    const list = loadAvailableVoices();
    onChange(list);
  };
  handler();
  window.speechSynthesis.addEventListener?.("voiceschanged", handler);
  const t1 = setTimeout(handler, 350);
  const t2 = setTimeout(handler, 1200);
  return () => {
    clearTimeout(t1);
    clearTimeout(t2);
    window.speechSynthesis.removeEventListener?.("voiceschanged", handler);
  };
}

export function hasIndonesianBrowserVoice(voices: SpeechSynthesisVoice[]): boolean {
  return voices.some((v) => {
    const lang = v.lang.toLowerCase();
    const name = v.name.toLowerCase();
    return (
      lang === "id-id" ||
      lang === "id_id" ||
      lang.startsWith("id-") ||
      lang === "id" ||
      name.includes("indonesia")
    );
  });
}

/**
 * Selects the warmest, most natural Indonesian voice available in the browser.
 */
export function selectWarmIndonesianVoice(
  voices: SpeechSynthesisVoice[],
  preferredVoiceName?: string | null,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (preferredVoiceName) {
    const exact = voices.find((v) => v.name === preferredVoiceName);
    if (exact) return exact;
  }

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();
    let score = 0;

    if (lang === "id-id" || lang === "id_id" || lang.startsWith("id")) score += 100;
    else if (lang.startsWith("ms")) score += 45;

    if (name.includes("natural") || name.includes("online") || name.includes("neural")) score += 40;
    if (name.includes("gadis")) score += 35;
    if (name.includes("google bahasa indonesia")) score += 32;
    if (name.includes("damayanti") || name.includes("siti")) score += 28;
    if (name.includes("ardi")) score += 22;
    if (name.includes("indonesia")) score += 20;
    if (v.default) score += 5;

    return score;
  };

  const ranked = [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  return ranked[0] ?? null;
}

/**
 * Strips markdown, emojis, URLs, and code artifacts so spoken speech sounds genuinely human.
 */
export function prepareNaturalSpeechText(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/g, "tautan di layar")
    .replace(/[*_`~#>[\]()]/g, " ")
    .replace(/[🔒🔓🎙️🔊✨🚀🎉👍👎⚠️✅❌💡📊📈📉💬🤖]/g, " ")
    .replace(/\bRp\s*(\d[\d.]*)/gi, (_, num: string) => `rupiah ${num.replace(/\./g, "")}`)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits long text into natural sentence chunks (<= maxLen chars) to keep playback fast
 * and prevent Chrome's silent cut-off on long SpeechSynthesis utterances.
 */
export function splitIntoNaturalSpeechChunks(text: string, maxLen = 165): string[] {
  const clean = prepareNaturalSpeechText(text);
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if ((buffer + " " + sentence).trim().length <= maxLen) {
      buffer = (buffer + " " + sentence).trim();
    } else {
      if (buffer) chunks.push(buffer);
      if (sentence.length <= maxLen) {
        buffer = sentence.trim();
      } else {
        const parts = sentence.split(/,\s*/);
        let sub = "";
        for (const p of parts) {
          if ((sub + ", " + p).length <= maxLen) {
            sub = sub ? `${sub}, ${p}` : p;
          } else {
            if (sub) chunks.push(sub.trim());
            sub = p.trim();
          }
        }
        buffer = sub;
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function clearVoiceTimers(): void {
  if (activeWatchdogTimer) {
    clearInterval(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
  if (activeStallTimer) {
    clearTimeout(activeStallTimer);
    activeStallTimer = null;
  }
  if (activeStartDelayTimer) {
    clearTimeout(activeStartDelayTimer);
    activeStartDelayTimer = null;
  }
  if (activeAndroidEndTimer) {
    clearTimeout(activeAndroidEndTimer);
    activeAndroidEndTimer = null;
  }
}

function stopActiveServerAudio(): void {
  audioPlaybackActive = false;
  if (activeFetchAbort) {
    try {
      activeFetchAbort.abort();
    } catch {
      // ignore
    }
    activeFetchAbort = null;
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // ignore
    }
    activeBufferSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onplay = null;
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.removeAttribute("src");
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // ignore
    }
    activeObjectUrl = null;
  }
}

export function stopWarmSpeech(): void {
  speechGenerationId += 1;
  activeUtteranceRef = null;
  clearVoiceTimers();
  stopActiveServerAudio();
  if (typeof window === "undefined") return;
  try {
    const win = window as unknown as {
      __wacrmOnSpeechStart?: () => void;
      __wacrmOnSpeechEnd?: () => void;
      __wacrmOnSpeechError?: (reason?: string) => void;
    };
    win.__wacrmOnSpeechStart = undefined;
    win.__wacrmOnSpeechEnd = undefined;
    win.__wacrmOnSpeechError = undefined;
    getAndroidBridge()?.stopSpeaking?.();
    if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

async function fetchTtsChunkAudio(
  text: string,
  personaId: WarmVoicePersonaId,
  signal: AbortSignal,
): Promise<ArrayBuffer | null> {
  const url = `/api/voice/tts?text=${encodeURIComponent(text)}&persona=${encodeURIComponent(personaId)}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      signal,
      cache: "force-cache",
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.includes("audio")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 128) return null;
    return buf;
  } catch {
    return null;
  }
}

/**
 * Plays an MP3 ArrayBuffer through the persistent unlocked Web AudioContext first
 * (immune to async HTMLAudioElement autoplay lockouts!), falling back to a fresh Blob HTMLAudioElement.
 */
async function playAudioBufferReliable(params: {
  arrayBuffer: ArrayBuffer;
  genId: number;
  volume: number;
  onStart: () => void;
}): Promise<boolean> {
  if (params.genId !== speechGenerationId) return false;

  // Player A: Persistent unlocked Web AudioContext (best cross-browser async reliability!)
  const ctx = getSharedAudioContext();
  if (ctx) {
    try {
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => undefined);
      }
      if (ctx.state === "running" && params.genId === speechGenerationId) {
        const decoded = await ctx.decodeAudioData(params.arrayBuffer.slice(0));
        if (params.genId !== speechGenerationId) return false;
        return await new Promise<boolean>((resolve) => {
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          gain.gain.value = params.volume;
          source.buffer = decoded;
          source.connect(gain);
          gain.connect(ctx.destination);
          activeBufferSource = source;

          let done = false;
          const finish = (ok: boolean) => {
            if (done) return;
            done = true;
            if (activeBufferSource === source) activeBufferSource = null;
            try {
              source.disconnect();
              gain.disconnect();
            } catch {
              // ignore
            }
            resolve(ok);
          };

          source.onended = () => finish(true);
          try {
            params.onStart();
            source.start(0);
          } catch {
            finish(false);
          }
        });
      }
    } catch {
      // Fall through cleanly to Player B (fresh Blob HTMLAudioElement)
    }
  }

  // Player B: Fresh isolated Blob HTMLAudioElement (never touched by any priming call!)
  if (typeof Audio === "undefined" || typeof URL === "undefined" || typeof Blob === "undefined") {
    return false;
  }
  if (params.genId !== speechGenerationId) return false;

  return await new Promise<boolean>((resolve) => {
    const blob = new Blob([params.arrayBuffer], { type: "audio/mpeg" });
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = params.volume;
    audio.muted = false;
    activeHtmlAudio = audio;
    activeObjectUrl = objectUrl;

    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      if (activeObjectUrl === objectUrl) {
        URL.revokeObjectURL(objectUrl);
        activeObjectUrl = null;
      }
      resolve(ok);
    };

    audio.onplay = () => {
      if (params.genId === speechGenerationId) params.onStart();
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    try {
      audio.src = objectUrl;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => finish(false));
      }
    } catch {
      finish(false);
    }
  });
}

/**
 * Streams server-rendered Indonesian MP3 speech via /api/voice/tts chunk-by-chunk with
 * pre-fetching and persistent Web AudioContext playback. Requires ZERO OS voice packs!
 */
function playServerTtsAudio(params: {
  text: string;
  personaId: WarmVoicePersonaId;
  genId: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onFallbackNeeded: (reason: string) => void;
}): boolean {
  if (!canUseServerAudioPlayer()) return false;

  const chunks = splitIntoNaturalSpeechChunks(params.text, 340).slice(0, 3);
  if (chunks.length === 0) {
    params.onEnd?.();
    return true;
  }

  const abortCtrl = new AbortController();
  activeFetchAbort = abortCtrl;
  audioPlaybackActive = true;
  const volume = Math.min(1, Math.max(0.2, params.volume ?? 1));
  let startedNotified = false;

  const notifyStartOnce = () => {
    if (!startedNotified && params.genId === speechGenerationId) {
      startedNotified = true;
      params.onStart?.();
    }
  };

  void (async () => {
    try {
      // Pre-fetch chunk 0 immediately
      let nextPromise: Promise<ArrayBuffer | null> | null = fetchTtsChunkAudio(
        chunks[0],
        params.personaId,
        abortCtrl.signal,
      );

      for (let i = 0; i < chunks.length; i += 1) {
        if (params.genId !== speechGenerationId) return;
        const buf = await nextPromise;
        if (params.genId !== speechGenerationId) return;

        // Pre-fetch chunk i+1 while chunk i plays so transitions are seamless
        if (i + 1 < chunks.length) {
          nextPromise = fetchTtsChunkAudio(chunks[i + 1], params.personaId, abortCtrl.signal);
        } else {
          nextPromise = null;
        }

        if (!buf) {
          audioPlaybackActive = false;
          if (!startedNotified) {
            params.onFallbackNeeded("Layanan suara server belum merespons, beralih ke suara perangkat.");
          } else {
            params.onEnd?.();
          }
          return;
        }

        const played = await playAudioBufferReliable({
          arrayBuffer: buf,
          genId: params.genId,
          volume,
          onStart: notifyStartOnce,
        });

        if (params.genId !== speechGenerationId) return;
        if (!played) {
          audioPlaybackActive = false;
          if (!startedNotified) {
            params.onFallbackNeeded("Browser menunda audio otomatis. Ketuk Putar Ulang Suara.");
          } else {
            params.onEnd?.();
          }
          return;
        }
      }

      if (params.genId === speechGenerationId) {
        audioPlaybackActive = false;
        params.onEnd?.();
      }
    } catch {
      if (params.genId !== speechGenerationId) return;
      audioPlaybackActive = false;
      if (!startedNotified) {
        params.onFallbackNeeded("Audio server gagal diputar, mencoba suara perangkat.");
      } else {
        params.onEnd?.();
      }
    }
  })();

  return true;
}

export function speakWarmIndonesian(params: {
  text: string;
  personaId?: WarmVoicePersonaId;
  preferredVoiceName?: string | null;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): { engine: "android" | "server_audio" | "web_speech" | "unavailable"; voiceName: string | null } {
  if (typeof window === "undefined") {
    return { engine: "unavailable", voiceName: null };
  }

  const naturalText = prepareNaturalSpeechText(params.text);
  if (!naturalText) {
    params.onEnd?.();
    return { engine: "unavailable", voiceName: null };
  }

  const personaId = params.personaId ?? "warm_friendly";
  const hasWebSpeech = "speechSynthesis" in window;
  const voices = hasWebSpeech ? loadAvailableVoices() : [];
  const canServerAudio = canUseServerAudioPlayer();

  // Helper: speak via browser Web Speech Synthesis (with default-voice retry & safe error handling)
  const runWebSpeech = (genId: number, allowServerFailover: boolean) => {
    if (!hasWebSpeech) {
      params.onError?.("Audio browser belum aktif. Ketuk tombol Putar Ulang Suara.");
      params.onEnd?.();
      return;
    }

    const isMobile = isMobileSpeechRuntime();
    const persona =
      WARM_VOICE_PERSONAS.find((p) => p.id === personaId) ?? WARM_VOICE_PERSONAS[0];
    const chosenVoice = selectWarmIndonesianVoice(loadAvailableVoices(), params.preferredVoiceName);
    const chunks = splitIntoNaturalSpeechChunks(naturalText, isMobile ? 220 : 175);

    if (chunks.length === 0) {
      params.onEnd?.();
      return;
    }

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }

    // Desktop Chrome keep-alive watchdog ONLY (never call pause() on mobile)
    if (!isMobile) {
      activeWatchdogTimer = setInterval(() => {
        if (genId !== speechGenerationId) {
          if (activeWatchdogTimer) clearInterval(activeWatchdogTimer);
          return;
        }
        try {
          if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          }
        } catch {
          // ignore
        }
      }, 10_000);
    }

    let idx = 0;
    let startedNotified = false;
    let retriedDefaultVoice = false;

    const triggerServerFailover = () => {
      if (!allowServerFailover || !canServerAudio || genId !== speechGenerationId) return false;
      activeUtteranceRef = null;
      clearVoiceTimers();
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      return playServerTtsAudio({
        text: naturalText,
        personaId,
        genId,
        volume: params.volume,
        onStart: () => {
          if (!startedNotified) {
            startedNotified = true;
            params.onStart?.();
          }
        },
        onEnd: params.onEnd,
        onFallbackNeeded: (reason) => {
          params.onError?.(reason);
          params.onEnd?.();
        },
      });
    };

    const speakNext = (forceSystemDefaultVoice = false) => {
      if (genId !== speechGenerationId) return;
      if (idx >= chunks.length) {
        activeUtteranceRef = null;
        clearVoiceTimers();
        params.onEnd?.();
        return;
      }

      const utter = new SpeechSynthesisUtterance(chunks[idx]);
      activeUtteranceRef = utter;
      utter.lang = !forceSystemDefaultVoice && chosenVoice?.lang ? chosenVoice.lang : "id-ID";
      if (!forceSystemDefaultVoice && chosenVoice) {
        utter.voice = chosenVoice;
      }
      utter.rate = persona.rate;
      utter.pitch = persona.pitch;
      utter.volume = Math.min(1, Math.max(0.2, params.volume ?? 1));

      // Safe 3.5s stall watchdog ONLY when server failover is permitted (never kill cloud voices early!)
      if (idx === 0 && allowServerFailover && canServerAudio) {
        if (activeStallTimer) clearTimeout(activeStallTimer);
        activeStallTimer = setTimeout(() => {
          if (!startedNotified && genId === speechGenerationId) {
            triggerServerFailover();
          }
        }, 3500);
      }

      utter.onstart = () => {
        if (activeStallTimer) {
          clearTimeout(activeStallTimer);
          activeStallTimer = null;
        }
        if (!startedNotified) {
          startedNotified = true;
          params.onStart?.();
        }
      };
      utter.onend = () => {
        if (genId !== speechGenerationId) return;
        idx += 1;
        retriedDefaultVoice = false;
        speakNext(forceSystemDefaultVoice);
      };
      utter.onerror = (ev) => {
        if (genId !== speechGenerationId) return;
        const errCode = (ev as { error?: string }).error || "unknown";
        if (errCode === "canceled" || errCode === "interrupted") return;
        if (!retriedDefaultVoice && chosenVoice && !forceSystemDefaultVoice) {
          retriedDefaultVoice = true;
          speakNext(true);
          return;
        }
        if (triggerServerFailover()) return;
        activeUtteranceRef = null;
        clearVoiceTimers();
        params.onError?.("Suara perangkat tidak tersedia. Ketuk tombol Putar Ulang Suara.");
        params.onEnd?.();
      };

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        if (!triggerServerFailover()) {
          activeUtteranceRef = null;
          clearVoiceTimers();
          params.onError?.("Gagal memutar suara di perangkat ini.");
          params.onEnd?.();
        }
      }
    };

    speakNext(false);
  };

  // 1. WACRM Android Native APK Bridge (with automatic WebView MP3 failover if device TTS fails!)
  const android = getAndroidBridge();
  if (android?.speakText) {
    stopWarmSpeech();
    const genId = ++speechGenerationId;
    try {
      // CRITICAL: WacrmJsBridge.kt expects 2 args: speakText(text, lang).
      android.speakText(naturalText, "id-ID");
      params.onStart?.();

      let finished = false;
      const win = window as unknown as {
        __wacrmOnSpeechStart?: () => void;
        __wacrmOnSpeechEnd?: () => void;
        __wacrmOnSpeechError?: (reason?: string) => void;
      };

      const finishOnce = () => {
        if (finished || genId !== speechGenerationId) return;
        finished = true;
        if (activeAndroidEndTimer) {
          clearTimeout(activeAndroidEndTimer);
          activeAndroidEndTimer = null;
        }
        win.__wacrmOnSpeechStart = undefined;
        win.__wacrmOnSpeechEnd = undefined;
        win.__wacrmOnSpeechError = undefined;
        params.onEnd?.();
      };

      win.__wacrmOnSpeechStart = () => {
        // Android native TTS confirmed audible start
      };
      win.__wacrmOnSpeechEnd = finishOnce;
      win.__wacrmOnSpeechError = () => {
        if (finished || genId !== speechGenerationId) return;
        finished = true;
        if (activeAndroidEndTimer) {
          clearTimeout(activeAndroidEndTimer);
          activeAndroidEndTimer = null;
        }
        win.__wacrmOnSpeechStart = undefined;
        win.__wacrmOnSpeechEnd = undefined;
        win.__wacrmOnSpeechError = undefined;
        if (canServerAudio) {
          playServerTtsAudio({
            text: naturalText,
            personaId,
            genId,
            volume: params.volume,
            onEnd: params.onEnd,
            onFallbackNeeded: (reason) => {
              params.onError?.(reason);
              params.onEnd?.();
            },
          });
        } else {
          params.onEnd?.();
        }
      };

      const approxMs = Math.min(26000, Math.max(2800, naturalText.length * 75));
      activeAndroidEndTimer = setTimeout(finishOnce, approxMs);
      return { engine: "android", voiceName: "Suara Asisten WACRM (Indonesia)" };
    } catch {
      // Fall through cleanly to Server MP3 / Web Speech Engine
    }
  }

  // Stop any previously active speech cleanly
  const wasWebSpeechBusy =
    hasWebSpeech && Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
  stopWarmSpeech();
  const genId = ++speechGenerationId;

  // 2. Guaranteed Zero-Config Server MP3 TTS FIRST on all HTTP(S) browsers!
  //    Produces crisp, natural Indonesian speech on Windows, macOS, Linux, Android & iOS
  //    without depending on broken Chrome speechSynthesis or OS Indonesian voice packs.
  //    Automatically fails over to Browser Web Speech if server TTS is offline/unreachable.
  if (canServerAudio) {
    const started = playServerTtsAudio({
      text: naturalText,
      personaId,
      genId,
      volume: params.volume,
      onStart: params.onStart,
      onEnd: params.onEnd,
      onFallbackNeeded: (reason) => {
        if (genId !== speechGenerationId) return;
        if (hasWebSpeech) {
          runWebSpeech(genId, false);
        } else {
          params.onError?.(reason);
          params.onEnd?.();
        }
      },
    });
    if (started) {
      return {
        engine: "server_audio",
        voiceName: "Suara AI Bahasa Indonesia (Otomatis)",
      };
    }
  }

  // 3. Browser Speech Synthesis (offline / local / non-HTTP fallback)
  if (!hasWebSpeech) {
    params.onError?.("Perangkat belum mendukung pemutaran suara.");
    return { engine: "unavailable", voiceName: null };
  }

  if (wasWebSpeechBusy) {
    activeStartDelayTimer = setTimeout(() => {
      if (genId === speechGenerationId) {
        runWebSpeech(genId, false);
      }
    }, 65);
  } else {
    runWebSpeech(genId, false);
  }

  const chosenVoice = selectWarmIndonesianVoice(voices, params.preferredVoiceName);
  return {
    engine: "web_speech",
    voiceName: chosenVoice?.name ?? "Suara AI Bahasa Indonesia",
  };
}
