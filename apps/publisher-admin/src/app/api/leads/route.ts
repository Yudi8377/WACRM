import { NextResponse } from "next/server";
import { z } from "zod";
import {
  qualifyWebsiteLead,
  type PublisherWebsiteLead,
} from "@/lib/publisher-ai-agents";
import { WACRM_APP_URL, PUBLISHER_HQ_URL } from "../../../lib/public-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
};

const globalLeads = globalThis as unknown as {
  __pubWebsiteLeads?: Map<string, PublisherWebsiteLead>;
};

function getLeadCache(): Map<string, PublisherWebsiteLead> {
  if (!globalLeads.__pubWebsiteLeads) {
    globalLeads.__pubWebsiteLeads = new Map();
  }
  return globalLeads.__pubWebsiteLeads;
}

function getSyncSecret(): string {
  const configured = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  const insecureDefault = "wacrm-publisher-sync-v42-default-key";
  if (process.env.NODE_ENV === "production") return configured && configured !== insecureDefault ? configured : "";
  return configured || insecureDefault;
}

function getClientApiBaseUrl(): string {
  return (process.env.WACRM_CLIENT_API_URL?.trim() || WACRM_APP_URL).replace(/\/$/, "");
}

const LEAD_SOURCES = [
  "enterprise_website",
  "website_ai_chat",
  "whatsapp_inbound",
  "manual_ems",
] as const;

type NormalizedLeadSource = (typeof LEAD_SOURCES)[number];

function normalizeLeadSource(raw?: string | null): NormalizedLeadSource {
  const s = (raw || "").trim().toLowerCase();
  if (s === "website_ai_chat") return "website_ai_chat";
  if (s === "whatsapp_inbound") return "whatsapp_inbound";
  if (s === "manual_ems") return "manual_ems";
  return "enterprise_website";
}

function getAiTierLabel(score: number): string {
  if (score >= 85) return "HOT ENTERPRISE";
  if (score >= 70) return "QUALIFIED PRO";
  return "WARM PROSPECT";
}

const createLeadSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  companyName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(160),
  whatsapp: z.string().trim().min(6).max(40),
  city: z.string().trim().max(80).default("Indonesia"),
  industry: z.string().trim().max(160).default("UMKM & Retail"),
  businessModel: z.string().trim().max(60).optional(),
  businessSubSectorCode: z.string().trim().max(40).optional(),
  businessSubSectorName: z.string().trim().max(160).optional(),
  teamSize: z.string().trim().max(40).default("1-10 orang"),
  interestedEdition: z.enum(["starter", "pro", "enterprise", "sovereign"]).default("pro"),
  source: z
    .string()
    .trim()
    .max(80)
    .default("enterprise_website")
    .transform((v) => normalizeLeadSource(v)),
  notes: z.string().trim().max(2000).default(""),
});

const patchLeadSchema = z.object({
  id: z.string().min(3).max(120),
  status: z.enum(["new", "ai_engaged", "qualified", "follow_up", "converted", "archived"]).optional(),
  followUpStage: z.enum(["H+0", "H+1", "H+3", "H+7", "closed"]).optional(),
  lastFollowUpAt: z.string().nullable().optional(),
  notes: z.string().max(2000).optional(),
  interestedEdition: z.enum(["starter", "pro", "enterprise", "sovereign"]).optional(),
  companyName: z.string().min(1).max(160).optional(),
  fullName: z.string().min(1).max(160).optional(),
  whatsapp: z.string().max(40).optional(),
  city: z.string().max(80).optional(),
  messages: z
    .array(
      z.object({
        id: z.string(),
        sender: z.enum(["prospect", "ai_agent", "publisher_admin"]),
        agentId: z.string().optional(),
        agentName: z.string().optional(),
        text: z.string(),
        timestamp: z.string(),
      }),
    )
    .optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const merged = new Map<string, PublisherWebsiteLead>();
  let remoteSynced = false;

  try {
    const res = await fetch(`${getClientApiBaseUrl()}/api/publisher/leads`, {
      method: "GET",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        leads?: Array<
          Omit<PublisherWebsiteLead, "messages"> & { chatTranscriptJson?: string }
        >;
      };
      if (Array.isArray(data.leads)) {
        remoteSynced = true;
        for (const row of data.leads) {
          let msgs: PublisherWebsiteLead["messages"] = [];
          try {
            const parsed = JSON.parse(row.chatTranscriptJson || "[]");
            if (Array.isArray(parsed)) msgs = parsed;
          } catch {
            msgs = [];
          }
          const hydrated: PublisherWebsiteLead = {
            ...row,
            messages: msgs,
          };
          merged.set(hydrated.id, hydrated);
          getLeadCache().set(hydrated.id, hydrated);
        }
      }
    }
  } catch {
    // Use local cache if remote temporarily unreachable
  }

  for (const [id, item] of getLeadCache().entries()) {
    if (!merged.has(id)) merged.set(id, item);
  }

  const leads = Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json(
    { ok: true, remoteSynced, total: leads.length, leads },
    { headers: CORS_HEADERS },
  );
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Data pendaftaran belum lengkap atau format email/WA tidak valid." },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  const id = `lead-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const registrationCode = `WCRM-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const qualified = qualifyWebsiteLead({
    fullName: d.fullName,
    companyName: d.companyName,
    interestedEdition: d.interestedEdition,
    teamSize: d.teamSize,
    industry: d.industry,
    city: d.city,
    notes: d.notes,
  });

  const initialMessages: PublisherWebsiteLead["messages"] = [
    {
      id: `msg-${Date.now()}-1`,
      sender: "prospect",
      text:
        d.notes ||
        `Pendaftaran resmi untuk ${d.companyName} (${d.industry}, tim ${d.teamSize}) — minat edisi ${d.interestedEdition.toUpperCase()}.`,
      timestamp: now,
    },
    {
      id: `msg-${Date.now()}-2`,
      sender: "ai_agent",
      agentId: "ai_concierge",
      agentName: "Nadia AI · Sales Concierge 24/7",
      text: qualified.aiWelcomeReply,
      timestamp: now,
    },
  ];

  const lead: PublisherWebsiteLead = {
    id,
    registrationCode,
    fullName: d.fullName,
    companyName: d.companyName,
    email: d.email,
    whatsapp: d.whatsapp,
    city: d.city,
    industry: d.industry,
    teamSize: d.teamSize,
    interestedEdition: d.interestedEdition,
    source: d.source,
    notes: d.notes,
    status: "ai_engaged",
    aiScore: qualified.aiScore,
    aiRecommendedEdition: qualified.aiRecommendedEdition,
    aiWelcomeReply: qualified.aiWelcomeReply,
    followUpStage: "H+0",
    lastFollowUpAt: now,
    messages: initialMessages,
    createdAt: now,
    updatedAt: now,
  };

  getLeadCache().set(lead.id, lead);

  const clientAppBase = getClientApiBaseUrl();
  let persistedToNeon = false;
  let registeredTenantSynced = false;

  // 1. Persist lead durably in Neon PostgreSQL via main backend sync channel
  try {
    const leadRes = await fetch(`${clientAppBase}/api/publisher/leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({
        ...lead,
        chatTranscriptJson: JSON.stringify(lead.messages),
      }),
      signal: AbortSignal.timeout(7000),
    });
    persistedToNeon = leadRes.ok;
  } catch {
    // Non-fatal — cached locally
  }

  // 2. Also pre-register the company directly into Neon `publisher_tenant_registrations`
  // (passwordless so client can bind their password cleanly on first workspace activation,
  // and immediately visible in Publisher HQ Pelanggan & Lisensi + Industry Provisioning!)
  try {
    const tenantSyncRes = await fetch(`${clientAppBase}/api/auth/register-tenant`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({
        fullName: d.fullName,
        businessName: d.companyName,
        email: d.email,
        phone: d.whatsapp,
        city: d.city || "Indonesia",
        kabupaten: d.city || "Indonesia",
        businessModel: d.businessModel || undefined,
        businessSubSectorCode: d.businessSubSectorCode || undefined,
        businessSubSectorName: d.businessSubSectorName || d.industry || undefined,
        registrationSource: "enterprise_website",
        editionId: d.interestedEdition === "sovereign" ? "enterprise" : d.interestedEdition,
        platform: "web",
      }),
      signal: AbortSignal.timeout(7000),
    });
    registeredTenantSynced = tenantSyncRes.ok;
  } catch {
    // Non-fatal
  }

  const signUpParams = new URLSearchParams({
    mode: "signup",
    email: d.email,
    name: d.fullName,
    business: d.companyName,
    phone: d.whatsapp,
    city: d.city || "Indonesia",
    edition:
      qualified.aiRecommendedEdition === "sovereign"
        ? "enterprise"
        : qualified.aiRecommendedEdition,
    ref: registrationCode,
  });
  if (d.businessModel) signUpParams.set("model", d.businessModel);
  if (d.businessSubSectorCode) signUpParams.set("sub", d.businessSubSectorCode);

  const privateAccessUrl = `${clientAppBase}/sign-up?${signUpParams.toString()}`;
  const androidDownloadUrl = `${clientAppBase}/android`;
  const aiTier = getAiTierLabel(qualified.aiScore);

  return NextResponse.json(
    {
      ok: true,
      lead: { ...lead, aiTier },
      registrationCode,
      aiScore: qualified.aiScore,
      aiTier,
      aiRecommendedEdition: qualified.aiRecommendedEdition,
      aiWelcomeReply: qualified.aiWelcomeReply,
      aiWelcomeMessage: qualified.aiWelcomeReply,
      persistedToNeon,
      registeredTenantSynced,
      publisherPortalUrl: PUBLISHER_HQ_URL,
      privateAccessUrl,
      androidDownloadUrl,
    },
    { status: 201, headers: CORS_HEADERS },
  );
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = patchLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload pembaruan lead tidak valid." },
      { status: 400, headers: CORS_HEADERS },
    );
  }
  const { id, messages, ...rest } = parsed.data;
  const cached = getLeadCache().get(id);
  if (cached) {
    getLeadCache().set(id, {
      ...cached,
      ...rest,
      ...(messages ? { messages: messages as PublisherWebsiteLead["messages"] } : {}),
      updatedAt: new Date().toISOString(),
    });
  }

  try {
    await fetch(`${getClientApiBaseUrl()}/api/publisher/leads`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-publisher-sync-secret": getSyncSecret(),
      },
      body: JSON.stringify({
        id,
        ...rest,
        ...(messages ? { chatTranscriptJson: JSON.stringify(messages) } : {}),
      }),
      signal: AbortSignal.timeout(7000),
    });
  } catch {
    // Non-fatal
  }

  return NextResponse.json({ ok: true, id }, { headers: CORS_HEADERS });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400, headers: CORS_HEADERS });
  }
  getLeadCache().delete(id);
  try {
    await fetch(`${getClientApiBaseUrl()}/api/publisher/leads?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-publisher-sync-secret": getSyncSecret() },
      signal: AbortSignal.timeout(7000),
    });
  } catch {
    // Non-fatal
  }
  return NextResponse.json({ ok: true, deletedId: id }, { headers: CORS_HEADERS });
}
