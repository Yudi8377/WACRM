import { NextResponse } from "next/server";
import { z } from "zod";
import { findRegisteredTenantByEmail } from "@/lib/publisher-sync";
import { federateApiRequest } from "@/lib/auth-federation";
import { isDatabaseConfigured } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const chatSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  email: z.string().trim().max(200).optional(),
  clientName: z.string().trim().max(160).optional(),
  companyName: z.string().trim().max(200).optional(),
  whatsapp: z.string().trim().max(40).optional(),
  editionId: z.enum(["starter", "pro", "enterprise", "sovereign"]).optional(),
  licenseStatus: z.string().trim().max(40).optional(),
  licenseKey: z.string().trim().max(120).nullable().optional(),
  expiresAt: z.string().trim().max(60).nullable().optional(),
});

function getPublisherHqBaseUrl(): string {
  return (
    process.env.PUBLISHER_LICENSE_API_URL?.trim() ||
    "https://wacrm-publisher-hq.vercel.app"
  ).replace(/\/$/, "");
}

function buildFallbackWacrmReply(message: string, clientName?: string): {
  agentName: string;
  reply: string;
  quickReplies: string[];
} {
  const q = message.toLowerCase();
  const greet = clientName ? `Halo Bapak/Ibu ${clientName}, ` : "Halo Bapak/Ibu, ";
  if (q.includes("apk") || q.includes("install") || q.includes("android") || q.includes("printer")) {
    return {
      agentName: "Sinta AI · Technical Onboarding Engineer",
      reply: `${greet}untuk instalasi **Android APK v5.3.5**, pastikan Anda membuka halaman \`/android\` menggunakan **Google Chrome** (bukan browser dalam WhatsApp), unduh sampai 100%, aktifkan *Install Unknown Apps*, lalu izinkan **Kamera QR, Mikrofon AI & Bluetooth Printer** saat aplikasi dibuka pertama kali.`,
      quickReplies: ["Panduan isi form yang benar", "Cek masa aktif lisensi saya"],
    };
  }
  if (q.includes("form") || q.includes("formulir") || q.includes("isi data") || q.includes("produk")) {
    return {
      agentName: "Nadia AI · WACRM Form & Support Guide 24/7",
      reply: `${greet}pastikan saat mengisi formulir di WACRM: gunakan email aktif (tanpa spasi), nomor WhatsApp berawalan \`08...\` atau \`628...\`, lengkapi Domisili 5 tingkat, pilih **Bidang Usaha (12 Sektor × 54 Sub-Sektor)**, dan masukkan harga produk dengan angka polos tanpa titik/Rp agar perhitungan POS, FIFO & PSAK akurat otomatis.`,
      quickReplies: ["Cara install Android APK v5.3.5", "Cek hak klien & kadaluarsa"],
    };
  }
  return {
    agentName: "Nadia AI · WACRM Support Concierge 24/7",
    reply: `${greet}pesan Anda telah diterima oleh layanan Bantuan Multi-Agent AI WACRM. Tanyakan petunjuk instalasi APK/Windows, pengisian formulir yang benar, aktivasi License Key, atau cek tanggal kadaluarsa & hak klien Anda — saya siap membantu 24/7!`,
    quickReplies: ["Cara install Android APK v5.3.5", "Panduan isi form yang benar", "Cek tanggal kadaluarsa"],
  };
}

/**
 * POST /api/support/publisher-chat
 * Client-side WACRM bridge to Publisher HQ Multi-Agent AI Auto-Reply (/api/client-chat).
 * Automatically enriches the request with the client's live Neon registration & license record!
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Pesan bantuan tidak boleh kosong." },
      { status: 400 },
    );
  }

  const d = parsed.data;
  let liveTenant = null;
  if (d.email) {
    if (isDatabaseConfigured()) {
      liveTenant = await findRegisteredTenantByEmail(d.email).catch(() => null);
    } else {
      // Edge (Cloudflare Worker) fetches live Neon profile via Vercel federation
      const fed = await federateApiRequest(
        request,
        `/api/tenant/profile-sync?email=${encodeURIComponent(d.email)}`,
      );
      if (fed && fed.ok) {
        const fedJson = (await fed.json().catch(() => null)) as {
          profile?: {
            id?: string;
            fullName?: string;
            businessName?: string;
            email?: string;
            phone?: string;
            editionId?: "starter" | "pro" | "enterprise" | "sovereign";
            licenseStatus?: string;
            licenseKey?: string | null;
            trialEndsAt?: string | null;
          };
        } | null;
        liveTenant = fedJson?.profile ?? null;
      }
    }
  }

  const payload = {
    message: d.message,
    channel: "client_app" as const,
    tenantId: liveTenant?.id,
    clientName: d.clientName || liveTenant?.fullName,
    companyName: d.companyName || liveTenant?.businessName,
    email: d.email || liveTenant?.email,
    whatsapp: d.whatsapp || liveTenant?.phone,
    editionId: d.editionId || liveTenant?.editionId,
    licenseStatus: d.licenseStatus || liveTenant?.licenseStatus,
    licenseKey: d.licenseKey ?? liveTenant?.licenseKey ?? null,
    expiresAt: d.expiresAt ?? liveTenant?.trialEndsAt ?? null,
  };

  try {
    const res = await fetch(`${getPublisherHqBaseUrl()}/api/client-chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        ok: true,
        source: "publisher_hq_multi_agent_ai",
        ...data,
      });
    }
  } catch {
    // Graceful local fallback below
  }

  const fb = buildFallbackWacrmReply(d.message, payload.clientName);
  return NextResponse.json({
    ok: true,
    source: "local_fallback_ai",
    aiReply: {
      agentId: "ai_concierge",
      agentName: fb.agentName,
      intent: "fallback",
      reply: fb.reply,
      quickReplies: fb.quickReplies,
    },
  });
}
