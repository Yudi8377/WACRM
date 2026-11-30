"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Bot,
  Mic,
  MicOff,
  Play,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  processCompanionTurn,
  type CompanionPendingAction,
} from "@/lib/ai-companion-engine";
import {
  resolveBusinessContext,
  type ProvisionedIndustryPack,
} from "@/lib/business-context-engine";
import { formatIdr, type AppEditionId, type StoreBusinessProfile } from "@/lib/crm-types";
import { editionHasFeature } from "@/lib/editions";
import { getAndroidBridge } from "@/lib/printer";
import {
  COMPANION_FAB_EVENT,
  installGlobalAudioUnlock,
  loadCompanionFabVisible,
  playWarmActivationChime,
  primeMobileSpeechEngine,
  saveCompanionFabVisible,
  speakWarmIndonesian,
  stopWarmSpeech,
  subscribeVoicesChanged,
} from "@/lib/warm-voice";
import type { WorkspaceAdapter, WorkspaceSnapshot } from "@/lib/workspace-adapter";

interface CompanionMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  speechText?: string;
  at: string;
}

interface AiCompanionProps {
  adapter: WorkspaceAdapter;
  editionId?: AppEditionId;
  provisionedPack?: ProvisionedIndustryPack | null;
  userName?: string;
  snapshot: WorkspaceSnapshot;
  storeProfile: StoreBusinessProfile;
  activeTab: string;
  externalPrompt?: { id: number; prompt: string; speakImmediately?: boolean } | null;
  externalOpenSignal?: number;
  onNavigateTab: (tab: string) => void;
  onUpgradeRequest?: () => void;
  onStartEnterpriseTrial?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: "success" | "error") => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STORAGE_KEY = "wacrm_companion_memory_v5";

function getWarmWelcomeGreeting(storeName: string, userName?: string): string {
  const hour = new Date().getHours();
  const salam =
    hour >= 4 && hour < 11
      ? "Selamat pagi"
      : hour >= 11 && hour < 15
        ? "Selamat siang"
        : hour >= 15 && hour < 18
          ? "Selamat sore"
          : "Selamat malam";
  const caller = userName?.trim() ? `Kak ${userName.trim().split(/\s+/)[0]}` : "Kak";
  return `${salam}, ${caller}! Saya Sari, Asisten Suara AI untuk ${storeName}. Langsung tekan tombol mikrofon atau tanyakan apa saja, saya langsung menjawab dengan suara.`;
}

function getShortSpokenGreeting(storeName: string, userName?: string): string {
  const caller = userName?.trim() ? `Kak ${userName.trim().split(/\s+/)[0]}` : "Kak";
  return `Halo ${caller}! Saya Asisten Suara ${storeName}. Silakan langsung tanya apa saja, saya siap menjawab dengan suara.`;
}

export function AiCompanion({
  adapter,
  editionId = "starter",
  provisionedPack = null,
  userName,
  snapshot,
  storeProfile,
  activeTab,
  externalPrompt,
  externalOpenSignal = 0,
  onNavigateTab,
  onRefresh,
  onToast,
}: AiCompanionProps) {
  const autonomousActionsUnlocked = editionHasFeature(editionId, "voice_companion_24_7");
  const businessContext = useMemo(
    () =>
      resolveBusinessContext(storeProfile, snapshot.workspaceName, {
        editionId,
        provisionedPack,
      }),
    [storeProfile, snapshot.workspaceName, editionId, provisionedPack],
  );
  const [open, setOpen] = useState(false);
  const showFloatingFab = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener(COMPANION_FAB_EVENT, onStoreChange);
      return () => window.removeEventListener(COMPANION_FAB_EVENT, onStoreChange);
    },
    () => loadCompanionFabVisible(),
    () => false,
  );
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [continuousMode, setContinuousMode] = useState(false);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [pendingAction, setPendingAction] = useState<CompanionPendingAction | null>(null);
  const [messages, setMessages] = useState<CompanionMessage[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CompanionMessage[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(-30);
        }
      } catch {
        // ignore
      }
    }
    const welcome = getWarmWelcomeGreeting(storeProfile.businessName, userName);
    return [
      {
        id: "welcome-1",
        role: "assistant",
        text: welcome,
        speechText: getShortSpokenGreeting(storeProfile.businessName, userName),
        at: new Date().toISOString(),
      },
    ];
  });

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const continuousRef = useRef(false);
  const voiceEnabledRef = useRef(true);
  const hasGreetedRef = useRef(false);
  const lastSpokenTextRef = useRef<string>("");
  const endRef = useRef<HTMLDivElement>(null);
  const lastExternalIdRef = useRef<number>(0);
  const lastOpenSignalRef = useRef<number>(externalOpenSignal);
  const handleUserUtteranceRef = useRef<
    ((rawText: string, fromVoice: boolean) => Promise<void>) | null
  >(null);

  useEffect(() => {
    continuousRef.current = continuousMode;
  }, [continuousMode]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  // Silently warm up browser voice registry & global Web Audio unlock on first interaction
  useEffect(() => {
    const offUnlock = installGlobalAudioUnlock();
    const offVoices = subscribeVoicesChanged(() => {
      // voices cached automatically inside warm-voice engine
    });
    return () => {
      offUnlock();
      offVoices();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const startListeningOnce = useCallback(() => {
    if (typeof window === "undefined") return;
    stopWarmSpeech();
    setSpeaking(false);

    const android = getAndroidBridge();
    if (android?.startVoiceInput) {
      try {
        setListening(true);
        android.startVoiceInput("id-ID");
        return;
      } catch {
        setListening(false);
      }
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setListening(false);
      setContinuousMode(false);
      onToast(
        "Browser ini belum mendukung mikrofon. Ketik pertanyaan Anda di bawah — saya tetap langsung menjawab dengan suara!",
        "error",
      );
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.lang = "id-ID";
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      setListening(false);
      if (transcript) {
        void handleUserUtteranceRef.current?.(transcript, true);
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setContinuousMode(false);
        const bridge = getAndroidBridge() as
          | { requestCameraAndMicPermissions?: () => void }
          | null;
        if (bridge?.requestCameraAndMicPermissions) {
          bridge.requestCameraAndMicPermissions();
        }
        onToast(
          "Izinkan mikrofon pada browser, atau ketik pertanyaan di bawah — jawaban tetap langsung bersuara.",
          "error",
        );
      } else if (ev.error === "no-speech") {
        setContinuousMode(false);
        onToast("Suara belum terdengar. Tekan tombol mikrofon lalu bicara jelas.", "error");
      } else if (ev.error !== "aborted") {
        setContinuousMode(false);
      }
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setContinuousMode(false);
    }
  }, [onToast]);

  const speakResponse = useCallback(
    (text: string, autoRearmListening: boolean) => {
      if (!voiceEnabledRef.current || typeof window === "undefined") {
        if (autoRearmListening && continuousRef.current) {
          setTimeout(() => startListeningOnce(), 450);
        }
        return;
      }

      lastSpokenTextRef.current = text;
      setAudioNotice(null);

      speakWarmIndonesian({
        text,
        personaId: "warm_friendly",
        onStart: () => {
          setAudioNotice(null);
          setSpeaking(true);
        },
        onEnd: () => {
          setSpeaking(false);
          if (autoRearmListening && continuousRef.current) {
            setTimeout(() => {
              if (continuousRef.current) startListeningOnce();
            }, 400);
          }
        },
        onError: (reason) => {
          setSpeaking(false);
          setAudioNotice(reason || "Audio browser tertahan. Ketuk tombol di bawah untuk memutar suara.");
        },
      });
    },
    [startListeningOnce],
  );

  // Open from Top Header Bar -> immediately unlock & speak brief greeting once without any settings step
  useEffect(() => {
    if (externalOpenSignal > lastOpenSignalRef.current) {
      lastOpenSignalRef.current = externalOpenSignal;
      const timer = window.setTimeout(() => {
        setOpen(true);
        setVoiceEnabled(true);
        if (!hasGreetedRef.current) {
          hasGreetedRef.current = true;
          speakResponse(getShortSpokenGreeting(storeProfile.businessName, userName), false);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [externalOpenSignal, speakResponse, storeProfile.businessName, userName]);

  const executeCompanionAction = useCallback(
    async (action: CompanionPendingAction) => {
      if (!autonomousActionsUnlocked) {
        onToast(
          "Eksekusi aksi massal otomatis aktif di Enterprise AI Suite / Sovereign Corporate.",
          "error",
        );
        return;
      }

      if (action.type === "followup_prospects") {
        let sentCount = 0;
        for (const t of action.targets) {
          const followUpText = `Halo Kak ${t.name}! Kami dari ${storeProfile.businessName} ingin menindaklanjuti minat Kakak sebelumnya. Apakah ada informasi atau layanan yang bisa kami bantu hari ini?`;
          if (t.conversationId) {
            await adapter.sendMessage(t.conversationId, followUpText);
          } else {
            await adapter.createConversation({
              contactId: t.contactId,
              channel: "whatsapp",
              priority: "normal",
              subject: `Follow-up Prospek ${t.name}`,
              initialMessage: followUpText,
              initialDirection: "outbound",
            });
          }
          sentCount += 1;
        }
        await onRefresh();
        onToast(`Asisten AI berhasil mengirim follow-up ke ${sentCount} prospek!`);
        return;
      }

      if (action.type === "remind_unpaid_invoices") {
        let count = 0;
        for (const ord of action.orders) {
          if (ord.conversationId) {
            await adapter.sendMessage(
              ord.conversationId,
              `Halo Kak ${ord.customerName}, pengingat ramah dari ${storeProfile.businessName}: Invoice ${ord.invoiceNumber} sebesar ${formatIdr(ord.totalAmount)} masih menunggu pembayaran.`,
            );
            count += 1;
          }
        }
        await onRefresh();
        onToast(`Pengingat pembayaran dikirim untuk ${count || action.orders.length} tagihan.`);
        return;
      }

      if (action.type === "restock_low_products") {
        for (const p of action.products) {
          await adapter.updateProduct(p.productId, {
            stockDelta: 20,
            stockReason: "Restok otomatis atas perintah Asisten AI Companion",
          });
        }
        await onRefresh();
        onToast(`Restok +20 unit dicatat untuk ${action.products.length} item menipis.`);
        return;
      }

      if (action.type === "run_guardian_audit") {
        const res = await adapter.runAiGuardianScan();
        await onRefresh();
        onToast(`Audit Keamanan selesai — Skor Kesehatan ${res.healthScore}/100.`);
      }
    },
    [adapter, autonomousActionsUnlocked, onRefresh, onToast, storeProfile.businessName],
  );

  const handleUserUtterance = useCallback(
    async (text: string, fromVoice: boolean) => {
      const clean = text.trim();
      if (!clean || busy) return;
      setBusy(true);

      const userMsg: CompanionMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: clean,
        at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);

      try {
        const turn = processCompanionTurn({
          userText: clean,
          activeTab,
          editionId,
          userName,
          snapshot,
          storeProfile,
          pendingAction,
        });

        setPendingAction(autonomousActionsUnlocked ? turn.nextPendingAction : null);
        if (turn.navigateToTab) {
          onNavigateTab(turn.navigateToTab);
        }

        const aiMsg: CompanionMessage = {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          text: turn.replyText,
          speechText: turn.speechText,
          at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, aiMsg]);

        if (turn.shouldEndSession) {
          setContinuousMode(false);
          setListening(false);
          try {
            recognitionRef.current?.stop();
          } catch {
            // ignore
          }
        }

        // SPEAK IMMEDIATELY (before any async CRM write) so browser gesture audio unlock never expires!
        speakResponse(turn.speechText, fromVoice && !turn.shouldEndSession);

        if (turn.executeAction && autonomousActionsUnlocked) {
          await executeCompanionAction(turn.executeAction);
        }
      } catch (err) {
        const errText = err instanceof Error ? err.message : "Terjadi kendala saat memproses pertanyaan.";
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", text: `Maaf, ${errText}`, at: new Date().toISOString() },
        ]);
        speakResponse(`Maaf, ${errText}`, false);
      } finally {
        setBusy(false);
      }
    },
    [
      activeTab,
      autonomousActionsUnlocked,
      busy,
      editionId,
      executeCompanionAction,
      onNavigateTab,
      pendingAction,
      snapshot,
      speakResponse,
      storeProfile,
      userName,
    ],
  );

  useEffect(() => {
    handleUserUtteranceRef.current = handleUserUtterance;
  }, [handleUserUtterance]);

  // Register global Android Native Voice callbacks
  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      __wacrmOnVoiceResult?: (transcript: string) => void;
      __wacrmOnVoiceError?: (reason?: string) => void;
    };
    win.__wacrmOnVoiceResult = (transcript: string) => {
      setListening(false);
      if (transcript?.trim()) {
        void handleUserUtteranceRef.current?.(transcript.trim(), true);
      }
    };
    win.__wacrmOnVoiceError = (reason?: string) => {
      setListening(false);
      setContinuousMode(false);
      if (reason && reason !== "cancelled") {
        onToast(reason, "error");
      }
    };
    return () => {
      delete win.__wacrmOnVoiceResult;
      delete win.__wacrmOnVoiceError;
    };
  }, [onToast]);

  // Contextual external triggers (e.g. "Panduan Suara AI" button inside Meta WhatsApp Cloud modal)
  useEffect(() => {
    if (!externalPrompt || externalPrompt.id === lastExternalIdRef.current) return;
    lastExternalIdRef.current = externalPrompt.id;
    const timer = window.setTimeout(() => {
      setOpen(true);
      setVoiceEnabled(true);
      void handleUserUtteranceRef.current?.(
        externalPrompt.prompt,
        Boolean(externalPrompt.speakImmediately),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [externalPrompt]);

  function toggleVoiceSession() {
    if (listening || continuousMode) {
      setContinuousMode(false);
      setListening(false);
      try {
        recognitionRef.current?.stop();
        stopWarmSpeech();
        setSpeaking(false);
      } catch {
        // ignore
      }
      return;
    }
    // Unlock audio engine immediately inside tap gesture — ZERO setup needed!
    primeMobileSpeechEngine();
    playWarmActivationChime();
    setVoiceEnabled(true);
    setContinuousMode(true);
    startListeningOnce();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const text = draft;
    setDraft("");
    // Unlock audio immediately inside submit gesture so spoken reply ALWAYS plays!
    primeMobileSpeechEngine();
    setVoiceEnabled(true);
    await handleUserUtterance(text, false);
  }

  const quickPrompts = useMemo(() => {
    // Dynamic AI custom template voice prompts take top priority when subscribed!
    if (
      !businessContext.adaptationLocked &&
      businessContext.voiceQuickPrompts &&
      businessContext.voiceQuickPrompts.length > 0
    ) {
      return [
        "Selamat pagi, apa kabar?",
        ...businessContext.voiceQuickPrompts.map((p) => p.prompt),
      ];
    }
    if (businessContext.modelId === "media_agency" && !businessContext.adaptationLocked) {
      return [
        "Selamat pagi, apa kabar?",
        "Ringkasan omzet & laba hari ini",
        "Apakah hari ini ada prospek yang belum kita follow up?",
        "Cek tagihan klien yang belum lunas",
        "Panduan hubungkan WhatsApp Cloud API Meta",
      ];
    }
    if (businessContext.modelId === "custom_manufacturing" && !businessContext.adaptationLocked) {
      return [
        "Selamat pagi, apa kabar?",
        "Ringkasan omzet & laba hari ini",
        "Cek tagihan proyek yang belum lunas",
        "Cek stok bahan menipis",
        "Apakah hari ini ada prospek yang belum kita follow up?",
      ];
    }
    return [
      "Selamat pagi, apa kabar?",
      "Ringkasan omzet & laba hari ini",
      "Apakah hari ini ada prospek yang belum kita follow up?",
      "Cek stok menipis",
      "Kasih ide promo hari ini",
      "Panduan hubungkan WhatsApp Cloud API Meta",
    ];
  }, [
    businessContext.modelId,
    businessContext.adaptationLocked,
    businessContext.voiceQuickPrompts,
  ]);

  return (
    <>
      {/* Clean Hideable Launcher (Hidden on mobile; always accessible from Top Header Bar) */}
      {!open && showFloatingFab && (
        <div className="fixed right-3 bottom-20 z-30 flex items-center gap-1 md:right-5 md:bottom-5">
          <button
            type="button"
            onClick={() => {
              primeMobileSpeechEngine();
              playWarmActivationChime();
              setOpen(true);
              setVoiceEnabled(true);
              if (!hasGreetedRef.current) {
                hasGreetedRef.current = true;
                speakResponse(getShortSpokenGreeting(storeProfile.businessName, userName), false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/95 px-3.5 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-emerald-300/40 transition hover:brightness-110"
            title="Tanya Asisten Suara AI (Langsung Dijawab dengan Suara)"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Asisten Suara AI</span>
            <Volume2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              saveCompanionFabVisible(false);
              onToast("Tombol mengambang disembunyikan. Buka kapan saja lewat bar atas.");
            }}
            aria-label="Sembunyikan tombol mengambang Asisten AI"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-700/70 bg-slate-900/85 text-slate-300 shadow hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Zero-Config Instant-Voice AI Companion Drawer */}
      {open && (
        <div className="fixed inset-x-2 bottom-16 z-50 flex max-h-[75dvh] flex-col overflow-hidden rounded-3xl border border-emerald-500/40 bg-slate-950 text-slate-100 shadow-2xl md:inset-x-auto md:right-5 md:bottom-5 md:h-[540px] md:max-h-[82vh] md:w-[395px]">
          {/* Header — Ultra Simple, Zero Settings Clutter */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-emerald-950 via-teal-950/90 to-slate-900 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-2xl ring-1 transition ${
                  speaking
                    ? "animate-pulse bg-emerald-500 text-slate-950 ring-emerald-300"
                    : listening
                      ? "animate-pulse bg-rose-500 text-white ring-rose-300"
                      : "bg-emerald-500/20 text-emerald-300 ring-emerald-500/40"
                }`}
              >
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-extrabold text-white">Asisten Suara AI</h3>
                  <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    Siap Jawab Otomatis
                  </span>
                </div>
                <p className="text-[11px] text-emerald-300">
                  {speaking
                    ? "Sedang menjawab dengan suara..."
                    : listening
                      ? "Mendengarkan pertanyaan Anda..."
                      : "Tekan mikrofon atau tanya langsung — otomatis bersuara"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {speaking ? (
                <button
                  type="button"
                  onClick={() => {
                    stopWarmSpeech();
                    setSpeaking(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30"
                  title="Hentikan suara sekarang"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    primeMobileSpeechEngine();
                    setVoiceEnabled(true);
                    setAudioNotice(null);
                    const sample =
                      lastSpokenTextRef.current ||
                      getShortSpokenGreeting(storeProfile.businessName, userName);
                    speakResponse(sample, false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                  title="Tes pemutaran suara Asisten AI sekarang"
                >
                  <Play className="h-2.5 w-2.5" /> Tes Suara
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next) {
                    stopWarmSpeech();
                    setSpeaking(false);
                  }
                }}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
                title={voiceEnabled ? "Bisukan suara balasan" : "Nyalakan suara balasan"}
              >
                {voiceEnabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setContinuousMode(false);
                  setListening(false);
                  setSpeaking(false);
                  try {
                    recognitionRef.current?.stop();
                    stopWarmSpeech();
                  } catch {
                    // ignore
                  }
                  setOpen(false);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Tutup Asisten Suara AI"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick Question Chips — Single Tap Instantly Answers Out Loud! */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-800 bg-slate-900/70 px-3 py-2">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={busy}
                onClick={() => {
                  primeMobileSpeechEngine();
                  setVoiceEnabled(true);
                  void handleUserUtterance(q, false);
                }}
                className="shrink-0 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition hover:border-emerald-500/50 hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Conversation History with 1-Tap Voice Replay */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm bg-emerald-600 text-white"
                      : "rounded-bl-sm border border-slate-800 bg-slate-900 text-slate-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.role === "assistant" && (
                    <div className="mt-1.5 flex items-center justify-end border-t border-slate-800/80 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          primeMobileSpeechEngine();
                          setVoiceEnabled(true);
                          speakResponse(m.speechText || m.text, false);
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/15"
                      >
                        <Play className="h-2.5 w-2.5" /> Putar Ulang Suara
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {pendingAction && autonomousActionsUnlocked && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    primeMobileSpeechEngine();
                    void handleUserUtterance("Ya, lanjutkan sekarang", false);
                  }}
                  className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Ya, Lanjutkan Sekarang
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    primeMobileSpeechEngine();
                    void handleUserUtterance("Tidak, nanti saja", false);
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Nanti Saja
                </button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {audioNotice && (
            <div className="flex items-center justify-between gap-2 border-t border-amber-500/30 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-200">
              <span className="truncate">{audioNotice}</span>
              <button
                type="button"
                onClick={() => {
                  primeMobileSpeechEngine();
                  setVoiceEnabled(true);
                  setAudioNotice(null);
                  const replay =
                    lastSpokenTextRef.current ||
                    getShortSpokenGreeting(storeProfile.businessName, userName);
                  speakResponse(replay, false);
                }}
                className="shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Putar Suara
              </button>
            </div>
          )}

          {/* Direct Voice + Text Input Bar — Ready to Use Immediately */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-800 bg-slate-900 p-3"
          >
            <button
              type="button"
              onClick={toggleVoiceSession}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                listening || continuousMode
                  ? "animate-pulse bg-rose-500 text-white shadow-lg shadow-rose-500/30"
                  : "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
              }`}
              title={
                listening || continuousMode
                  ? "Hentikan mendengarkan"
                  : "Tekan lalu bicara — AI langsung menjawab dengan suara"
              }
            >
              {listening || continuousMode ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tanya apa saja, langsung dijawab suara..."
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
              aria-label="Kirim pertanyaan ke Asisten Suara AI"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
