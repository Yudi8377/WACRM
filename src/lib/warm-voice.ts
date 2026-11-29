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

// Minimal valid 44-byte silent PCM WAV to unlock HTMLAudioElement inside user tap gestures
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeWatchdogTimer: ReturnType<typeof setInterval> | null = null;
let activeStallTimer: ReturnType<typeof setTimeout> | null = null;
let activeStartDelayTimer: ReturnType<typeof setTimeout> | null = null;
let activeAndroidEndTimer: ReturnType<typeof setTimeout> | null = null;
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
let audioElementActive = false;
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
  return Boolean(activeUtteranceRef || activeAndroidEndTimer || audioElementActive);
}

function isMobileSpeechRuntime(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
}

function canUseServerAudioPlayer(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Audio !== "undefined" &&
    typeof window.location?.origin === "string" &&
    /^https?:/i.test(window.location.origin)
  );
}

function getOrCreateSharedAudioElement(): HTMLAudioElement | null {
  if (!canUseServerAudioPlayer()) return null;
  if (!sharedAudioElement) {
    try {
      const el = new Audio();
      el.preload = "auto";
      sharedAudioElement = el;
    } catch {
      return null;
    }
  }
  return sharedAudioElement;
}

/**
 * Unlocks HTMLAudioElement + Web Speech Synthesis inside ANY user tap/click/submit gesture
 * so spoken Indonesian replies ALWAYS play automatically without any user settings!
 */
export function primeMobileSpeechEngine(): void {
  if (typeof window === "undefined") return;
  try {
    // 1. Unlock singleton HTML5 Audio element so async /api/voice/tts playback is never blocked
    const audio = getOrCreateSharedAudioElement();
    if (audio && !audioElementActive) {
      try {
        audio.muted = true;
        audio.src = SILENT_WAV_DATA_URI;
        const p = audio.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            try {
              audio.pause();
              audio.currentTime = 0;
              audio.muted = false;
            } catch {
              // ignore
            }
          }).catch(() => {
            audio.muted = false;
          });
        } else {
          audio.muted = false;
        }
      } catch {
        audio.muted = false;
      }
    }

    // 2. Prime browser SpeechSynthesis engine & cache voices
    if ("speechSynthesis" in window) {
      loadAvailableVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      if (isMobileSpeechRuntime() && !window.speechSynthesis.speaking) {
        const silent = new SpeechSynthesisUtterance("");
        silent.lang = "id-ID";
        silent.volume = 0;
        window.speechSynthesis.speak(silent);
      }
    }
  } catch {
    // ignore priming failure
  }
}

/**
 * Plays a very soft, warm 2-note chime via Web Audio API so browser audio context
 * unlocks immediately inside the user click gesture.
 */
export function playWarmActivationChime(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // Soft C5 -> E5 warm interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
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
 * Splits long text into natural sentence chunks (<= 165 chars) to prevent Chrome's
 * infamous silent cut-off on long SpeechSynthesis utterances.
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

export function stopWarmSpeech(): void {
  speechGenerationId += 1;
  activeUtteranceRef = null;
  audioElementActive = false;
  clearVoiceTimers();
  if (typeof window === "undefined") return;
  try {
    (window as unknown as { __wacrmOnSpeechEnd?: () => void }).__wacrmOnSpeechEnd = undefined;
    getAndroidBridge()?.stopSpeaking?.();
    if (sharedAudioElement) {
      sharedAudioElement.onplay = null;
      sharedAudioElement.onended = null;
      sharedAudioElement.onerror = null;
      sharedAudioElement.pause();
      sharedAudioElement.removeAttribute("src");
    }
    if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

/**
 * Plays crisp server-rendered Indonesian MP3 speech via /api/voice/tts using the pre-unlocked
 * singleton HTMLAudioElement. Requires ZERO browser voice packs and ZERO user configuration!
 */
function playServerTtsAudio(params: {
  text: string;
  personaId: WarmVoicePersonaId;
  genId: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onFallbackNeeded: () => void;
}): boolean {
  const audio = getOrCreateSharedAudioElement();
  if (!audio) return false;

  // Keep server clip concise & instant (< 460 chars)
  const clip = params.text.slice(0, 460);
  const url = `/api/voice/tts?text=${encodeURIComponent(clip)}&persona=${encodeURIComponent(params.personaId)}`;

  audioElementActive = true;
  audio.muted = false;
  audio.volume = Math.min(1, Math.max(0.2, params.volume ?? 1));

  let settled = false;
  const cleanupHandlers = () => {
    audio.onplay = null;
    audio.onended = null;
    audio.onerror = null;
  };

  audio.onplay = () => {
    if (params.genId !== speechGenerationId) return;
    params.onStart?.();
  };

  audio.onended = () => {
    if (settled || params.genId !== speechGenerationId) return;
    settled = true;
    audioElementActive = false;
    cleanupHandlers();
    params.onEnd?.();
  };

  audio.onerror = () => {
    if (settled || params.genId !== speechGenerationId) return;
    settled = true;
    audioElementActive = false;
    cleanupHandlers();
    params.onFallbackNeeded();
  };

  try {
    audio.src = url;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (settled || params.genId !== speechGenerationId) return;
        settled = true;
        audioElementActive = false;
        cleanupHandlers();
        params.onFallbackNeeded();
      });
    }
    return true;
  } catch {
    audioElementActive = false;
    cleanupHandlers();
    return false;
  }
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

  // 1. WACRM Android Native APK Bridge (highest reliability on native Android app)
  const android = getAndroidBridge();
  if (android?.speakText) {
    stopWarmSpeech();
    const genId = ++speechGenerationId;
    try {
      // CRITICAL: WacrmJsBridge.kt expects 2 args: speakText(text, lang).
      android.speakText(naturalText, "id-ID");
      params.onStart?.();

      let finished = false;
      const finishOnce = () => {
        if (finished || genId !== speechGenerationId) return;
        finished = true;
        if (activeAndroidEndTimer) {
          clearTimeout(activeAndroidEndTimer);
          activeAndroidEndTimer = null;
        }
        (window as unknown as { __wacrmOnSpeechEnd?: () => void }).__wacrmOnSpeechEnd = undefined;
        params.onEnd?.();
      };

      (window as unknown as { __wacrmOnSpeechEnd?: () => void }).__wacrmOnSpeechEnd = finishOnce;
      const approxMs = Math.min(24000, Math.max(2400, naturalText.length * 72));
      activeAndroidEndTimer = setTimeout(finishOnce, approxMs);
      return { engine: "android", voiceName: "Suara Asisten WACRM (Indonesia)" };
    } catch {
      // Fall through cleanly to Dual Web/Server Audio Engine
    }
  }

  const hasWebSpeech = "speechSynthesis" in window;
  const voices = hasWebSpeech ? loadAvailableVoices() : [];
  const hasRealIdVoice = hasIndonesianBrowserVoice(voices);
  const canServerAudio = canUseServerAudioPlayer();

  // Helper: speak via browser Web Speech Synthesis (with Chromium cancel race fix + stall failover)
  const runWebSpeech = (genId: number, allowServerFailover: boolean) => {
    if (!hasWebSpeech) {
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
        onFallbackNeeded: () => {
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

      // Detect silent Chromium/Safari hang: if onstart never fires in 950ms, failover to /api/voice/tts MP3!
      if (idx === 0 && allowServerFailover && canServerAudio) {
        if (activeStallTimer) clearTimeout(activeStallTimer);
        activeStallTimer = setTimeout(() => {
          if (!startedNotified && genId === speechGenerationId) {
            triggerServerFailover();
          }
        }, 950);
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
        params.onEnd?.();
      };

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        if (!triggerServerFailover()) {
          activeUtteranceRef = null;
          clearVoiceTimers();
          params.onEnd?.();
        }
      }
    };

    speakNext(false);
  };

  // Stop any previously active speech cleanly (check if Web Speech was busy to avoid Chromium cancel-race)
  const wasWebSpeechBusy =
    hasWebSpeech && Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
  stopWarmSpeech();
  const genId = ++speechGenerationId;

  // 2. Zero-Config Guaranteed Server Audio FIRST when browser lacks an Indonesian voice pack
  //    (fixes silent/robotic English speech on Linux, Windows, Android & Safari without user setup!)
  if (canServerAudio && (!hasWebSpeech || !hasRealIdVoice)) {
    const started = playServerTtsAudio({
      text: naturalText,
      personaId,
      genId,
      volume: params.volume,
      onStart: params.onStart,
      onEnd: params.onEnd,
      onFallbackNeeded: () => {
        if (genId !== speechGenerationId) return;
        if (hasWebSpeech) {
          runWebSpeech(genId, false);
        } else {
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

  // 3. Native Indonesian Browser Speech Synthesis (instant local voice + automatic server failover)
  if (!hasWebSpeech) {
    params.onError?.("Perangkat belum mendukung pemutaran suara.");
    return { engine: "unavailable", voiceName: null };
  }

  // Avoid Chromium cancel-then-immediate-speak silent swallow race condition ONLY when cancelling active speech
  if (wasWebSpeechBusy) {
    activeStartDelayTimer = setTimeout(() => {
      if (genId === speechGenerationId) {
        runWebSpeech(genId, true);
      }
    }, 65);
  } else {
    runWebSpeech(genId, true);
  }

  const chosenVoice = selectWarmIndonesianVoice(voices, params.preferredVoiceName);
  return {
    engine: "web_speech",
    voiceName: chosenVoice?.name ?? "Suara AI Bahasa Indonesia",
  };
}
