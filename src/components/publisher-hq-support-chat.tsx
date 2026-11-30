"use client";

import { useState, type FormEvent } from "react";
import { Bot, Headset, Send, Sparkles, X } from "lucide-react";
import type { AppEditionId } from "@/lib/crm-types";

interface SupportMessage {
  id: string;
  sender: "client" | "ai";
  agentName?: string;
  text: string;
  at: string;
}

interface PublisherHqSupportChatProps {
  open: boolean;
  onClose: () => void;
  email?: string;
  clientName?: string;
  companyName?: string;
  whatsapp?: string;
  editionId?: AppEditionId;
  licenseStatus?: string;
  licenseKey?: string | null;
  expiresAt?: string | null;
}

const CLIENT_QUICK_QUESTIONS = [
  "Cara install Android APK v5.3.5?",
  "Cara isi form produk & profil yang benar?",
  "Kapan tanggal kadaluarsa & hak klien saya?",
  "Cara koneksi Printer Thermal & WhatsApp?",
];

export function PublisherHqSupportChat({
  open,
  onClose,
  email,
  clientName,
  companyName,
  whatsapp,
  editionId,
  licenseStatus,
  licenseKey,
  expiresAt,
}: PublisherHqSupportChatProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [quickReplies, setQuickReplies] = useState<string[]>(CLIENT_QUICK_QUESTIONS);
  const [messages, setMessages] = useState<SupportMessage[]>([
    {
      id: "hq-welcome",
      sender: "ai",
      agentName: "Nadia AI · Publisher HQ 24/7",
      text: `Halo${clientName ? ` Bapak/Ibu ${clientName}` : ""}! Anda terhubung langsung ke **5 Multi-Agent AI Publisher HQ WACRM**. Silakan tanyakan petunjuk instalasi APK/Windows, pengisian formulir yang benar, aktivasi License Key, atau cek tanggal kadaluarsa & hak klien Anda — dijawab otomatis 24/7!`,
      at: new Date().toISOString(),
    },
  ]);

  if (!open) return null;

  async function sendQuestion(rawText: string) {
    const clean = rawText.trim();
    if (!clean || sending) return;
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "client", text: clean, at: new Date().toISOString() },
    ]);
    setSending(true);
    try {
      const res = await fetch("/api/support/publisher-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: clean,
          email,
          clientName,
          companyName,
          whatsapp,
          editionId,
          licenseStatus,
          licenseKey,
          expiresAt,
        }),
      });
      const data = (await res.json()) as {
        aiReply?: {
          agentName?: string;
          reply?: string;
          quickReplies?: string[];
        };
      };
      if (data.aiReply?.quickReplies && data.aiReply.quickReplies.length > 0) {
        setQuickReplies(data.aiReply.quickReplies);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "ai",
          agentName: data.aiReply?.agentName || "Multi-Agent AI · Publisher HQ",
          text:
            data.aiReply?.reply ||
            "Pesan Anda sudah masuk ke Publisher HQ dan sedang ditangani Multi-Agent AI kami.",
          at: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          sender: "ai",
          agentName: "Nadia AI · Mode Siaga",
          text: "Koneksi ke Publisher HQ sedang padat. Silakan coba kirim ulang beberapa detik lagi.",
          at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/45 p-3 backdrop-blur-[1px] sm:p-5">
      <div className="flex h-[82vh] max-h-[640px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#0F172A] via-[#0F2A2E] to-[#007A60] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
              <Headset className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <span>Bantuan Publisher HQ (Multi-Agent AI)</span>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-[10px] text-emerald-200/90">
                Auto-Reply 24/7 · Instalasi, Form &amp; Hak Klien WACRM
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Bantuan Publisher HQ"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50 p-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === "client" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                  m.sender === "client"
                    ? "bg-[#00A885] text-white"
                    : "border border-slate-200 bg-white text-slate-800"
                }`}
              >
                {m.sender === "ai" && (
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold text-[#008C6F]">
                    <Bot className="h-3 w-3" />
                    <span>{m.agentName}</span>
                  </div>
                )}
                <div className="whitespace-pre-line">{m.text}</div>
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#00A885]" />
              Multi-Agent AI Publisher HQ sedang menyiapkan jawaban...
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-white px-3 py-2">
          {quickReplies.slice(0, 4).map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => void sendQuestion(q)}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanya instalasi, cara isi form, atau cek lisensi..."
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#00A885] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center justify-center rounded-xl bg-[#00A885] p-2.5 text-white hover:bg-[#008C6F] disabled:opacity-50"
            aria-label="Kirim pesan ke Publisher HQ"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
