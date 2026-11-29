"use client";

import {
  buildDefaultAiAgents,
  buildDoubleEntryForOrder,
  buildOrderRecord,
  buildProactiveFollowUpReply,
  computeFinancialReport,
  evaluateFraudRisk,
  orchestrateMultiAgentReply,
  runSystemGuardianAudit,
} from "@/lib/ai-agents";
import { buildInvoiceQrPayload } from "@/lib/qr-generator";
import { scrubDemoWorkspaceState, type CleanUserHint } from "@/lib/demo-data-cleaner";
import { sanitizeImageUrl } from "@/lib/security";
import { buildCourierKnowledgeSummary, loadLocalMasterData, loadProductImages, saveProductImage } from "@/lib/store-profile";
import {
  formatIdr,
  type AccountingEntryRecord,
  type AiAgentRecord,
  type AiKnowledgeItemRecord,
  type AiSecurityIncidentRecord,
  type AuditLogRecord,
  type ChannelRecord,
  type ChannelType,
  type ContactRecord,
  type ConversationNoteRecord,
  type ConversationRecord,
  type ErpProductRecord,
  type ErpStockMovementRecord,
  type ErpSupplierRecord,
  type LifecycleStage,
  type MessageRecord,
  type MessageTemplateRecord,
  type PosOrderRecord,
  type QuickReplyRecord,
  type TeamMemberRecord,
  type WorkspaceAnalytics,
} from "@/lib/crm-types";
import type { WorkspaceAdapter } from "@/lib/workspace-adapter";

const STORAGE_KEY = "wacrm_demo_workspace_v3";

interface DemoState {
  workspaceName: string;
  workspaceSlug: string;
  contacts: ContactRecord[];
  channels: ChannelRecord[];
  conversations: ConversationRecord[];
  messages: Record<string, MessageRecord[]>;
  notes: Record<string, ConversationNoteRecord[]>;
  quickReplies: QuickReplyRecord[];
  templates: MessageTemplateRecord[];
  members: TeamMemberRecord[];
  auditLogs: AuditLogRecord[];
  aiAgents: AiAgentRecord[];
  aiKnowledge: AiKnowledgeItemRecord[];
  aiIncidents: AiSecurityIncidentRecord[];
  products: ErpProductRecord[];
  suppliers: ErpSupplierRecord[];
  stockMovements: ErpStockMovementRecord[];
  orders: PosOrderRecord[];
  accountingEntries: AccountingEntryRecord[];
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildCleanWorkspaceState(workspaceName = "Usaha Saya"): DemoState {
  const aiAgents: AiAgentRecord[] = buildDefaultAiAgents().map((a, i) => ({
    ...a,
    id: `50000000-0000-4000-8000-00000000000${i + 1}`,
  }));

  return {
    workspaceName: workspaceName.trim() || "Usaha Saya",
    workspaceSlug: "usaha-saya",
    contacts: [],
    channels: [],
    conversations: [],
    messages: {},
    notes: {},
    quickReplies: [],
    templates: [],
    members: [],
    auditLogs: [],
    aiAgents,
    aiKnowledge: [],
    aiIncidents: [],
    products: [],
    suppliers: [],
    stockMovements: [],
    orders: [],
    accountingEntries: [],
  };
}

let memoryFallbackState: DemoState | null = null;

function readSessionHintSafe(): CleanUserHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("wacrm_commercial_session_v42");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      businessName?: string;
      displayName?: string;
      email?: string;
      phone?: string;
      city?: string;
    };
    return {
      businessName: parsed.businessName,
      displayName: parsed.displayName,
      email: parsed.email,
      phone: parsed.phone,
      city: parsed.city,
    };
  } catch {
    return null;
  }
}

function loadDemoState(): DemoState {
  const hint = readSessionHintSafe();
  if (typeof window === "undefined") {
    if (!memoryFallbackState) memoryFallbackState = buildCleanWorkspaceState(hint?.businessName);
    return memoryFallbackState;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const clean = memoryFallbackState ?? buildCleanWorkspaceState(hint?.businessName);
      return clean;
    }
    const parsed = JSON.parse(raw) as DemoState;
    // Automatically append any newly released AI agents (e.g. v4.0.0 seo_growth) without losing user data
    if (Array.isArray(parsed.aiAgents)) {
      const defaults = buildDefaultAiAgents();
      const existingKeys = new Set(parsed.aiAgents.map((a) => a.agentKey));
      let nextIdx = parsed.aiAgents.length + 1;
      for (const def of defaults) {
        if (!existingKeys.has(def.agentKey)) {
          parsed.aiAgents.push({
            ...def,
            id: `50000000-0000-4000-8000-0000000000${String(nextIdx).padStart(2, "0")}`,
          });
          nextIdx += 1;
        }
      }
    } else {
      parsed.aiAgents = buildDefaultAiAgents().map((a, i) => ({
        ...a,
        id: `50000000-0000-4000-8000-00000000000${i + 1}`,
      }));
    }

    // Automatically scrub any built-in legacy demo/sample records while preserving 100% of user data
    const scrubbed = scrubDemoWorkspaceState(parsed, hint);
    if (scrubbed.changed) {
      saveDemoState(scrubbed.state);
    }
    return scrubbed.state;
  } catch {
    if (!memoryFallbackState) memoryFallbackState = buildCleanWorkspaceState(hint?.businessName);
    return memoryFallbackState;
  }
}

function saveDemoState(state: DemoState) {
  memoryFallbackState = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // fallback already preserved in memoryFallbackState
  }
}

function computeAnalytics(state: DemoState): WorkspaceAnalytics {
  const byChannelMap = new Map<ChannelType, number>();
  for (const conv of state.conversations) {
    byChannelMap.set(conv.channel, (byChannelMap.get(conv.channel) ?? 0) + 1);
  }
  const byStageMap = new Map<LifecycleStage, number>();
  for (const c of state.contacts) {
    byStageMap.set(c.lifecycleStage, (byStageMap.get(c.lifecycleStage) ?? 0) + 1);
  }
  const allMessages = Object.values(state.messages).flat();
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;

  return {
    totalConversations: state.conversations.length,
    openConversations: state.conversations.filter((c) => c.status === "open").length,
    pendingConversations: state.conversations.filter((c) => c.status === "pending").length,
    resolvedConversations: state.conversations.filter((c) => c.status === "resolved").length,
    totalContacts: state.contacts.length,
    totalMessages: allMessages.length,
    messagesLast24h: allMessages.filter((m) => Date.parse(m.createdAt) >= dayAgo).length,
    connectedChannels: state.channels.filter((ch) => ch.status === "connected").length,
    byChannel: [...byChannelMap.entries()].map(([channel, count]) => ({ channel, count })),
    byStage: [...byStageMap.entries()].map(([stage, count]) => ({ stage, count })),
    recentAuditLogs: state.auditLogs.slice(0, 25),
  };
}

export function createDemoWorkspaceAdapter(): WorkspaceAdapter {
  let state = loadDemoState();

  const pushAudit = (action: string, resourceType: string, resourceId: string | null, details: Record<string, unknown> = {}) => {
    const hint = readSessionHintSafe();
    state.auditLogs.unshift({
      id: String(Date.now()),
      actorUserId: state.members[0]?.userId ?? null,
      actorName: state.members[0]?.displayName ?? hint?.displayName ?? "Pemilik Usaha",
      action,
      resourceType,
      resourceId,
      details,
      createdAt: new Date().toISOString(),
    });
    state.auditLogs = state.auditLogs.slice(0, 40);
  };

  const commit = () => saveDemoState(state);

  return {
    mode: "demo",
    tenantId: "demo-workspace",
    async loadAll() {
      state = loadDemoState();
      const savedImages = loadProductImages("demo-workspace");
      return {
        workspaceName: state.workspaceName,
        workspaceSlug: state.workspaceSlug,
        currentRole: "owner",
        conversations: [...state.conversations].sort(
          (a, b) => Date.parse(b.lastMessageAt || b.updatedAt) - Date.parse(a.lastMessageAt || a.updatedAt),
        ),
        contacts: [...state.contacts].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
        channels: [...state.channels],
        quickReplies: [...state.quickReplies],
        templates: [...state.templates],
        members: [...state.members],
        analytics: computeAnalytics(state),
        aiAgents: [...state.aiAgents],
        aiKnowledge: [...state.aiKnowledge],
        aiIncidents: [...state.aiIncidents],
        products: state.products.map((p) => ({
          ...p,
          imageUrl: p.imageUrl ?? savedImages[p.id] ?? savedImages[p.sku] ?? null,
        })),
        suppliers: [...state.suppliers],
        stockMovements: [...state.stockMovements],
        orders: [...state.orders],
        accountingEntries: [...state.accountingEntries],
        financialReport: computeFinancialReport(state.accountingEntries, state.products),
        syncedAt: new Date().toISOString(),
      };
    },
    async loadConversationDetail(conversationId) {
      state = loadDemoState();
      const conversation = state.conversations.find((c) => c.id === conversationId);
      if (!conversation) throw new Error("Percakapan tidak ditemukan.");
      return {
        conversation,
        messages: [...(state.messages[conversationId] ?? [])],
        notes: [...(state.notes[conversationId] ?? [])],
      };
    },
    async createContact(input) {
      const now = new Date().toISOString();
      const phone = input.phoneE164 ? (input.phoneE164.startsWith("+") ? input.phoneE164 : `+${input.phoneE164}`) : null;
      const contact: ContactRecord = {
        id: makeUuid(),
        displayName: input.displayName.trim(),
        phoneE164: phone,
        email: input.email?.trim() || null,
        company: input.company?.trim() || null,
        notes: input.notes?.trim() || null,
        tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
        lifecycleStage: input.lifecycleStage ?? "lead",
        channels: phone ? ["whatsapp"] : [],
        createdAt: now,
        updatedAt: now,
      };
      state.contacts.unshift(contact);
      pushAudit("contact.created", "contact", contact.id, { lifecycleStage: contact.lifecycleStage });
      commit();
      return contact;
    },
    async updateContact(contactId, input) {
      const idx = state.contacts.findIndex((c) => c.id === contactId);
      if (idx === -1) throw new Error("Kontak tidak ditemukan.");
      const updated: ContactRecord = {
        ...state.contacts[idx],
        ...input,
        updatedAt: new Date().toISOString(),
      };
      state.contacts[idx] = updated;
      state.conversations = state.conversations.map((conv) =>
        conv.contactId === contactId
          ? {
              ...conv,
              contactName: updated.displayName,
              contactPhone: updated.phoneE164,
              contactEmail: updated.email,
              contactCompany: updated.company,
              contactStage: updated.lifecycleStage,
            }
          : conv,
      );
      pushAudit("contact.updated", "contact", contactId);
      commit();
      return updated;
    },
    async deleteContact(contactId) {
      state.contacts = state.contacts.filter((c) => c.id !== contactId);
      const removedConvs = state.conversations.filter((c) => c.contactId === contactId).map((c) => c.id);
      state.conversations = state.conversations.filter((c) => c.contactId !== contactId);
      for (const id of removedConvs) {
        delete state.messages[id];
        delete state.notes[id];
      }
      pushAudit("contact.deleted", "contact", contactId);
      commit();
    },
    async createConversation(input) {
      const contact = state.contacts.find((c) => c.id === input.contactId);
      if (!contact) throw new Error("Kontak tidak ditemukan.");
      const channelConn =
        state.channels.find((ch) => ch.id === input.connectionId) ??
        state.channels.find((ch) => ch.channel === input.channel) ??
        state.channels[0];
      const now = new Date().toISOString();
      const id = makeUuid();
      const conv: ConversationRecord = {
        id,
        connectionId: channelConn?.id ?? makeUuid(),
        contactId: contact.id,
        contactName: contact.displayName,
        contactPhone: contact.phoneE164,
        contactEmail: contact.email,
        contactCompany: contact.company,
        contactStage: contact.lifecycleStage,
        channel: input.channel,
        channelDisplayName: channelConn?.displayName ?? `Kanal ${input.channel}`,
        externalConversationId: contact.phoneE164?.replace(/^\+/, "") || id.slice(0, 8),
        status: "open",
        priority: input.priority ?? "normal",
        subject: input.subject?.trim() || null,
        tags: input.tags ?? [],
        unreadCount: input.initialDirection === "inbound" && input.initialMessage ? 1 : 0,
        assignedUserId: state.members[0]?.userId ?? null,
        assignedUserName: state.members[0]?.displayName ?? null,
        lastMessageAt: now,
        lastMessageText: input.initialMessage?.trim() || null,
        lastInboundAt: now,
        withinServiceWindow: true,
        createdAt: now,
        updatedAt: now,
      };
      state.conversations.unshift(conv);
      state.messages[id] = input.initialMessage?.trim()
        ? [
            {
              id: makeUuid(),
              conversationId: id,
              channel: input.channel,
              externalMessageId: null,
              direction: input.initialDirection ?? "inbound",
              messageType: "text",
              bodyText: input.initialMessage.trim(),
              deliveryStatus: input.initialDirection === "outbound" ? "sent" : "received",
              providerTimestamp: now,
              createdAt: now,
            },
          ]
        : [];
      state.notes[id] = [];
      pushAudit("conversation.created", "conversation", id, { channel: input.channel });
      commit();
      return { id };
    },
    async updateConversation(conversationId, input) {
      const idx = state.conversations.findIndex((c) => c.id === conversationId);
      if (idx === -1) throw new Error("Percakapan tidak ditemukan.");
      const curr = state.conversations[idx];
      const assignedMember =
        input.assignedUserId === undefined
          ? curr.assignedUserName
          : state.members.find((m) => m.userId === input.assignedUserId)?.displayName ?? null;
      state.conversations[idx] = {
        ...curr,
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.subject !== undefined ? { subject: input.subject } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.assignedUserId !== undefined ? { assignedUserId: input.assignedUserId, assignedUserName: assignedMember } : {}),
        ...(input.markRead ? { unreadCount: 0 } : {}),
        updatedAt: new Date().toISOString(),
      };
      pushAudit("conversation.updated", "conversation", conversationId, input);
      commit();
    },
    async deleteConversation(conversationId) {
      state.conversations = state.conversations.filter((c) => c.id !== conversationId);
      delete state.messages[conversationId];
      delete state.notes[conversationId];
      pushAudit("conversation.deleted", "conversation", conversationId);
      commit();
    },
    async sendMessage(conversationId, text) {
      const idx = state.conversations.findIndex((c) => c.id === conversationId);
      if (idx === -1) throw new Error("Percakapan tidak ditemukan.");
      const now = new Date().toISOString();
      const msg: MessageRecord = {
        id: makeUuid(),
        conversationId,
        channel: state.conversations[idx].channel,
        externalMessageId: `demo.${Date.now()}`,
        direction: "outbound",
        messageType: "text",
        bodyText: text.trim(),
        deliveryStatus: "delivered",
        providerTimestamp: now,
        createdAt: now,
      };
      state.messages[conversationId] = [...(state.messages[conversationId] ?? []), msg];
      state.conversations[idx] = {
        ...state.conversations[idx],
        lastMessageAt: now,
        lastMessageText: msg.bodyText,
        unreadCount: 0,
        updatedAt: now,
      };
      commit();
      return { messageId: msg.id, status: "delivered" };
    },
    async addNote(conversationId, bodyText) {
      const hint = readSessionHintSafe();
      const note: ConversationNoteRecord = {
        id: makeUuid(),
        conversationId,
        authorUserId: state.members[0]?.userId ?? null,
        authorName: state.members[0]?.displayName ?? hint?.displayName ?? "Pemilik Usaha",
        bodyText: bodyText.trim(),
        createdAt: new Date().toISOString(),
      };
      state.notes[conversationId] = [note, ...(state.notes[conversationId] ?? [])];
      commit();
      return note;
    },
    async deleteNote(conversationId, noteId) {
      state.notes[conversationId] = (state.notes[conversationId] ?? []).filter((n) => n.id !== noteId);
      commit();
    },
    async createChannel(input) {
      const now = new Date().toISOString();
      const chan: ChannelRecord = {
        id: makeUuid(),
        channel: input.channel,
        displayName: input.displayName.trim(),
        externalAccountId: input.externalAccountId.trim(),
        externalBusinessId: input.externalBusinessId?.trim() || null,
        status: input.status ?? (input.accessToken ? "connected" : "pending"),
        scopes: input.channel === "whatsapp" ? ["whatsapp_business_management", "whatsapp_business_messaging"] : [],
        tokenExpiresAt: null,
        metadata: {
          provider: input.provider ?? "meta_cloud",
          ...(input.baseUrl ? { base_url: input.baseUrl } : {}),
          ...(input.instanceName ? { instance_name: input.instanceName } : {}),
        },
        createdAt: now,
        updatedAt: now,
      };
      state.channels.unshift(chan);
      pushAudit("channel.saved", "channel_connection", chan.id, { channel: chan.channel, status: chan.status });
      commit();
      return chan;
    },
    async connectMetaWhatsApp(input) {
      const now = new Date().toISOString();
      const chan: ChannelRecord = {
        id: makeUuid(),
        channel: "whatsapp",
        displayName: `WhatsApp ${input.phoneNumberId}`,
        externalAccountId: input.phoneNumberId,
        externalBusinessId: input.wabaId,
        status: "connected",
        scopes: ["whatsapp_business_management", "whatsapp_business_messaging"],
        tokenExpiresAt: null,
        metadata: { provider: "meta_cloud", waba_id: input.wabaId },
        createdAt: now,
        updatedAt: now,
      };
      state.channels.unshift(chan);
      pushAudit("channel.whatsapp.connected", "channel_connection", chan.id);
      commit();
      return { displayName: chan.displayName };
    },
    async updateChannel(channelId, input) {
      state.channels = state.channels.map((ch) =>
        ch.id === channelId ? { ...ch, ...input, updatedAt: new Date().toISOString() } : ch,
      );
      pushAudit("channel.updated", "channel_connection", channelId, input);
      commit();
    },
    async deleteChannel(channelId) {
      state.channels = state.channels.filter((ch) => ch.id !== channelId);
      pushAudit("channel.deleted", "channel_connection", channelId);
      commit();
    },
    async createQuickReply(input) {
      const now = new Date().toISOString();
      const qr: QuickReplyRecord = {
        id: makeUuid(),
        shortcut: input.shortcut.trim().toLowerCase(),
        title: input.title.trim(),
        bodyText: input.bodyText.trim(),
        category: input.category.trim() || "umum",
        createdAt: now,
        updatedAt: now,
      };
      state.quickReplies = [qr, ...state.quickReplies.filter((item) => item.shortcut !== qr.shortcut)];
      commit();
      return qr;
    },
    async updateQuickReply(replyId, input) {
      const idx = state.quickReplies.findIndex((r) => r.id === replyId);
      if (idx === -1) throw new Error("Balasan cepat tidak ditemukan.");
      const updated = { ...state.quickReplies[idx], ...input, updatedAt: new Date().toISOString() };
      state.quickReplies[idx] = updated;
      commit();
      return updated;
    },
    async deleteQuickReply(replyId) {
      state.quickReplies = state.quickReplies.filter((r) => r.id !== replyId);
      commit();
    },
    async createTemplate(input) {
      const now = new Date().toISOString();
      const tpl: MessageTemplateRecord = {
        id: makeUuid(),
        ...input,
        name: input.name.trim().toLowerCase(),
        createdAt: now,
        updatedAt: now,
      };
      state.templates = [tpl, ...state.templates.filter((t) => !(t.channel === tpl.channel && t.name === tpl.name))];
      commit();
      return tpl;
    },
    async updateTemplate(templateId, input) {
      const idx = state.templates.findIndex((t) => t.id === templateId);
      if (idx === -1) throw new Error("Template tidak ditemukan.");
      const updated = { ...state.templates[idx], ...input, updatedAt: new Date().toISOString() };
      state.templates[idx] = updated;
      commit();
      return updated;
    },
    async deleteTemplate(templateId) {
      state.templates = state.templates.filter((t) => t.id !== templateId);
      commit();
    },
    async createMember(input) {
      const cleanName = input.displayName.trim();
      if (cleanName.length < 2) {
        throw new Error("Nama anggota tim minimal 2 karakter.");
      }
      const member: TeamMemberRecord = {
        id: makeUuid(),
        userId: makeUuid(),
        displayName: cleanName,
        role: input.role,
        status: input.status ?? "active",
        createdAt: new Date().toISOString(),
      };
      state.members = [...state.members, member];
      pushAudit("member.added", "organization_member", member.id, {
        displayName: member.displayName,
        role: member.role,
      });
      commit();
      return member;
    },
    async updateMember(memberId, input) {
      state.members = state.members.map((m) => (m.id === memberId ? { ...m, ...input } : m));
      pushAudit("member.updated", "organization_member", memberId, input);
      commit();
    },
    async deleteMember(memberId) {
      state.members = state.members.filter((m) => m.id !== memberId);
      pushAudit("member.removed", "organization_member", memberId);
      commit();
    },
    async updateWorkspace(name) {
      state.workspaceName = name.trim();
      pushAudit("workspace.updated", "organization", "demo-workspace", { name });
      commit();
    },
    async deleteWorkspace() {
      state = buildCleanWorkspaceState(readSessionHintSafe()?.businessName);
      commit();
    },
    async resetDemo() {
      state = buildCleanWorkspaceState(readSessionHintSafe()?.businessName);
      commit();
    },
    async scrubDemoDataOnly() {
      const res = scrubDemoWorkspaceState(state, readSessionHintSafe());
      state = res.state;
      if (res.changed) commit();
      return { removedCount: res.removedCount };
    },

    // =========================================================================
    // Multi-Agent AI Swarm, POS + Invoice + QR, ERP & Double-Entry Accounting
    // =========================================================================
    async runAiAutoReply(conversationId, simulatedInboundText) {
      state = loadDemoState();
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) throw new Error("Percakapan tidak ditemukan.");
      const now = new Date().toISOString();

      let incoming = simulatedInboundText?.trim() ?? "";
      if (incoming) {
        const inboundMsg: MessageRecord = {
          id: makeUuid(),
          conversationId,
          channel: conv.channel,
          externalMessageId: null,
          direction: "inbound",
          messageType: "text",
          bodyText: incoming,
          deliveryStatus: "received",
          providerTimestamp: now,
          createdAt: now,
        };
        state.messages[conversationId] = [...(state.messages[conversationId] ?? []), inboundMsg];
      } else {
        const msgs = state.messages[conversationId] ?? [];
        const lastInbound = [...msgs].reverse().find((m) => m.direction === "inbound");
        incoming = lastInbound?.bodyText ?? "Halo, minta info katalog produk & stok terbaru.";
      }

      const couriers = loadLocalMasterData("demo-workspace").couriers;
      const existingConversationOrder =
        state.orders.find(
          (o) =>
            o.conversationId === conversationId &&
            o.orderStatus !== "cancelled" &&
            o.orderStatus !== "completed",
        ) ?? null;

      const plan = orchestrateMultiAgentReply({
        incomingMessage: incoming,
        customerName: conv.contactName,
        customerPhone: conv.contactPhone,
        workspaceName: state.workspaceName,
        products: state.products,
        knowledgeItems: state.aiKnowledge,
        agents: state.aiAgents,
        couriers,
        existingConversationOrder,
        recentMessages: state.messages[conversationId] ?? [],
      });

      let createdOrder: PosOrderRecord | null = null;
      let updatedOrder: PosOrderRecord | null = null;

      if (plan.extractedOrder && !plan.fraud.blocked) {
        const draft = plan.extractedOrder;
        createdOrder = buildOrderRecord({
          id: makeUuid(),
          workspaceName: state.workspaceName,
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          shippingAddress: draft.shippingAddress,
          shippingCourier: draft.shippingCourier,
          shippingService: draft.shippingService,
          shippingCost: draft.shippingCost,
          shippingWeightKg: draft.shippingWeightKg,
          channel: conv.channel,
          paymentMethod: draft.paymentMethod,
          paymentStatus: "unpaid",
          items: draft.items.map((i) => ({
            id: makeUuid(),
            productId: i.product.id,
            sku: i.product.sku,
            productName: i.product.name,
            quantity: i.quantity,
            unitPrice: i.product.unitPrice,
            costPrice: i.product.costPrice,
          })),
          aiGenerated: true,
          fraudRiskScore: plan.fraud.riskScore,
          conversationId,
          contactId: conv.contactId,
          notes: "Dibuat otomatis oleh Multi-Agent AI dari chat pelanggan",
        });

        state.orders = [createdOrder, ...state.orders];

        // Deduct ERP stock & log movements
        for (const item of draft.items) {
          state.products = state.products.map((p) =>
            p.id === item.product.id
              ? { ...p, stockQty: Math.max(0, p.stockQty - item.quantity), updatedAt: now }
              : p,
          );
          state.stockMovements.unshift({
            id: makeUuid(),
            productId: item.product.id,
            productName: item.product.name,
            sku: item.product.sku,
            movementType: "out",
            quantity: -item.quantity,
            referenceType: "pos_order",
            referenceId: createdOrder.id,
            notes: `Order AI ${createdOrder.invoiceNumber}`,
            createdAt: now,
          });
        }

        // Post balanced double-entry journal lines
        const journal = buildDoubleEntryForOrder(createdOrder).map((l) => ({
          ...l,
          id: makeUuid(),
          createdAt: now,
        }));
        state.accountingEntries = [...journal, ...state.accountingEntries];
      } else if (plan.shippingUpdate && existingConversationOrder && !plan.fraud.blocked) {
        const upd = plan.shippingUpdate;
        const nextCustomerName = upd.customerName ?? existingConversationOrder.customerName;
        const nextCustomerPhone = upd.customerPhone ?? existingConversationOrder.customerPhone;
        const nextPaymentMethod = upd.paymentMethod ?? existingConversationOrder.paymentMethod;
        const nextTotal =
          Math.max(0, existingConversationOrder.subtotal - existingConversationOrder.discountAmount) +
          existingConversationOrder.taxAmount +
          upd.shippingCost;
        const nextQr = buildInvoiceQrPayload({
          invoiceNumber: existingConversationOrder.invoiceNumber,
          customerName: nextCustomerName,
          shippingAddress: upd.shippingAddress,
          totalAmount: nextTotal,
          paymentMethod: nextPaymentMethod,
          workspaceName: state.workspaceName,
        });

        updatedOrder = {
          ...existingConversationOrder,
          customerName: nextCustomerName,
          customerPhone: nextCustomerPhone,
          shippingAddress: upd.shippingAddress,
          shippingCourier: upd.shippingCourier,
          shippingService: upd.shippingService,
          shippingCost: upd.shippingCost,
          paymentMethod: nextPaymentMethod,
          totalAmount: nextTotal,
          qrPayload: nextQr,
          notes: "Alamat & ekspedisi diperbarui otomatis oleh Multi-Agent AI dari chat pelanggan",
          updatedAt: now,
        };
        state.orders = state.orders.map((o) => (o.id === existingConversationOrder.id ? updatedOrder! : o));

        // Keep double-entry journal balanced if shipping cost was added
        const prevShip = existingConversationOrder.shippingCost ?? 0;
        const shipDiff = upd.shippingCost - prevShip;
        if (shipDiff > 0) {
          const jeNum = `JE-SHP-${existingConversationOrder.invoiceNumber.replace(/^INV-/, "")}`;
          state.accountingEntries = [
            {
              id: makeUuid(),
              entryNumber: jeNum,
              entryDate: now.slice(0, 10),
              accountCode: existingConversationOrder.paymentStatus === "paid" ? "1100" : "1120",
              accountName:
                existingConversationOrder.paymentStatus === "paid"
                  ? "Kas & Bank / QRIS"
                  : "Piutang Usaha (AR)",
              accountType: "asset",
              debit: shipDiff,
              credit: 0,
              referenceType: "pos_order",
              referenceId: existingConversationOrder.id,
              description: `Penambahan Ongkir ${upd.shippingService || upd.shippingCourier} — ${existingConversationOrder.invoiceNumber}`,
              aiVerified: true,
              createdAt: now,
            },
            {
              id: makeUuid(),
              entryNumber: jeNum,
              entryDate: now.slice(0, 10),
              accountCode: "4200",
              accountName: "Pendapatan Pengiriman / Ongkir",
              accountType: "revenue",
              debit: 0,
              credit: shipDiff,
              referenceType: "pos_order",
              referenceId: existingConversationOrder.id,
              description: `Ongkir ${upd.shippingService || upd.shippingCourier} — ${existingConversationOrder.invoiceNumber}`,
              aiVerified: true,
              createdAt: now,
            },
            ...state.accountingEntries,
          ];
        }
      }

      const activeOrder = createdOrder ?? updatedOrder;
      const replyBody = activeOrder
        ? `${plan.replyText}\n\nNo. Invoice: ${activeOrder.invoiceNumber}\nKode Verifikasi QR: ${activeOrder.qrPayload.slice(-12)}`
        : plan.replyText;

      const replyMessage: MessageRecord = {
        id: makeUuid(),
        conversationId,
        channel: conv.channel,
        externalMessageId: null,
        direction: "outbound",
        messageType: "text",
        bodyText: replyBody,
        deliveryStatus: "delivered",
        providerTimestamp: now,
        createdAt: now,
      };
      state.messages[conversationId] = [...(state.messages[conversationId] ?? []), replyMessage];
      state.conversations = state.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, lastMessageAt: now, lastMessageText: replyBody.slice(0, 140), unreadCount: 0, updatedAt: now }
          : c,
      );

      let learnedKnowledge: AiKnowledgeItemRecord | null = null;
      if (plan.learnedKnowledgeCandidate) {
        learnedKnowledge = {
          id: makeUuid(),
          sourceType: "autonomous_learning",
          sourceId: conversationId,
          title: plan.learnedKnowledgeCandidate.title,
          content: plan.learnedKnowledgeCandidate.content,
          tags: plan.learnedKnowledgeCandidate.tags,
          confidence: 0.91,
          usageCount: 1,
          autoGenerated: true,
          createdAt: now,
          updatedAt: now,
        };
        state.aiKnowledge = [learnedKnowledge, ...state.aiKnowledge];
      }

      let securityIncident: AiSecurityIncidentRecord | null = null;
      if (plan.fraud.riskScore >= 45) {
        securityIncident = {
          id: makeUuid(),
          agentKey: "fraud_sentinel",
          category: "fraud_order",
          severity: plan.fraud.severity,
          riskScore: plan.fraud.riskScore,
          title: plan.fraud.blocked
            ? "Transaksi Mencurigakan Diblokir Otomatis oleh AI"
            : "Peringatan Risiko Fraud pada Chat",
          description: plan.fraud.reasons.join(" "),
          selfHealed: true,
          healingAction: plan.fraud.blocked
            ? "Order ditahan otomatis & respons proteksi dikirim ke pelanggan."
            : "Ditandai untuk pemantauan supervisor.",
          status: plan.fraud.blocked ? "mitigated" : "open",
          relatedEntityType: "conversation",
          relatedEntityId: conversationId,
          createdAt: now,
          resolvedAt: null,
        };
        state.aiIncidents = [securityIncident, ...state.aiIncidents];
      }

      state.aiAgents = state.aiAgents.map((a) =>
        a.agentKey === "cs_sales" ||
        a.agentKey === "fraud_sentinel" ||
        a.agentKey === "knowledge_learner" ||
        (createdOrder && a.agentKey === "order_pos")
          ? { ...a, actionsExecuted: a.actionsExecuted + 1, lastRunAt: now }
          : a,
      );
      pushAudit("ai.auto_reply.executed", "conversation", conversationId, {
        createdInvoice: createdOrder?.invoiceNumber ?? null,
        fraudRiskScore: plan.fraud.riskScore,
      });

      if (plan.escalationRequired) {
        state.conversations = state.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                priority: "urgent",
                tags: [...new Set([...c.tags, "perlu-admin"])],
                updatedAt: now,
              }
            : c,
        );
        state.notes[conversationId] = [
          {
            id: makeUuid(),
            conversationId,
            authorUserId: null,
            authorName: "AI Escalation Guard",
            bodyText: `[ESKALASI ADMIN] ${plan.escalationReason ?? "Membutuhkan klarifikasi atau keputusan manusia."}`,
            createdAt: now,
          },
          ...(state.notes[conversationId] ?? []),
        ];
      }
      commit();

      return {
        replyMessage,
        agentTrace: plan.agentTrace,
        confidence: plan.confidence,
        fraudRiskScore: plan.fraud.riskScore,
        detectedIntent: plan.detectedIntent,
        escalationRequired: plan.escalationRequired,
        escalationReason: plan.escalationReason,
        followUpStage: plan.followUpStage,
        suggestedProducts: plan.suggestedProducts,
        createdOrder,
        updatedOrder,
        learnedKnowledge,
        securityIncident,
      };
    },

    async runAiProactiveFollowUp(conversationId, attemptNumber) {
      state = loadDemoState();
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!conv) throw new Error("Percakapan tidak ditemukan.");
      const now = new Date().toISOString();
      const msgs = state.messages[conversationId] ?? [];
      const couriers = loadLocalMasterData("demo-workspace").couriers;

      const lastInboundTopic =
        [...msgs].reverse().find((m) => m.direction === "inbound")?.bodyText ?? null;
      const plan = buildProactiveFollowUpReply({
        customerName: conv.contactName,
        workspaceName: state.workspaceName,
        attemptNumber,
        lastTopic: lastInboundTopic,
        products: state.products,
        couriers,
      });

      const replyMessage: MessageRecord = {
        id: makeUuid(),
        conversationId,
        channel: conv.channel,
        externalMessageId: null,
        direction: "outbound",
        messageType: "text",
        bodyText: plan.replyText,
        deliveryStatus: "delivered",
        providerTimestamp: now,
        createdAt: now,
      };

      const nextTag = attemptNumber === 1 ? "ai-followup-1" : "ai-cross-sell";
      state.messages[conversationId] = [...msgs, replyMessage];
      state.conversations = state.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              lastMessageAt: now,
              lastMessageText: plan.replyText.slice(0, 140),
              tags: [...new Set([...c.tags, nextTag])],
              updatedAt: now,
            }
          : c,
      );
      state.aiAgents = state.aiAgents.map((a) =>
        a.agentKey === "cs_sales"
          ? { ...a, actionsExecuted: a.actionsExecuted + 1, lastRunAt: now }
          : a,
      );
      pushAudit("ai.proactive_followup.sent", "conversation", conversationId, {
        attemptNumber,
        stage: plan.stage,
        suggestedCount: plan.suggestedProducts.length,
      });
      commit();

      return {
        replyMessage,
        agentTrace: plan.agentTrace,
        confidence: 0.94,
        fraudRiskScore: 0,
        detectedIntent: plan.stage === "abandon_cross_sell" ? "checkout_abandon_cross_sell" : "proactive_followup",
        escalationRequired: false,
        escalationReason: null,
        followUpStage: plan.stage,
        suggestedProducts: plan.suggestedProducts,
        createdOrder: null,
        updatedOrder: null,
        learnedKnowledge: null,
        securityIncident: null,
      };
    },

    async updateAiAgent(agentKey, patch) {
      state = loadDemoState();
      const idx = state.aiAgents.findIndex((a) => a.agentKey === agentKey);
      if (idx === -1) throw new Error("Agen AI tidak ditemukan.");
      const updated = { ...state.aiAgents[idx], ...patch };
      state.aiAgents[idx] = updated;
      pushAudit("ai.agent.updated", "ai_agent", agentKey, patch);
      commit();
      return updated;
    },

    async runAiKnowledgeSync() {
      state = loadDemoState();
      const now = new Date().toISOString();
      const nonProduct = state.aiKnowledge.filter((k) => k.sourceType !== "product");
      const productItems: AiKnowledgeItemRecord[] = state.products
        .filter((p) => p.isActive)
        .map((p) => ({
          id: makeUuid(),
          sourceType: "product",
          sourceId: p.id,
          title: `Produk ${p.name} (${p.sku})`,
          content: `${p.name} [${p.sku}] kategori ${p.category}. Harga ${formatIdr(p.unitPrice)}/${p.unit}. Stok gudang ERP: ${p.stockQty} ${p.unit}. ${p.description}`,
          tags: ["produk", p.sku.toLowerCase(), p.category.toLowerCase()],
          confidence: 0.97,
          usageCount: 1,
          autoGenerated: true,
          createdAt: now,
          updatedAt: now,
        }));
      const totalRev = state.orders.reduce((s, o) => s + o.totalAmount, 0);
      const activeCouriers = loadLocalMasterData("demo-workspace").couriers.filter((c) => c.isActive);
      const courierKnowledgeItems: AiKnowledgeItemRecord[] =
        activeCouriers.length > 0
          ? [
              {
                id: makeUuid(),
                sourceType: "sop",
                sourceId: "master_couriers",
                title: `Kebijakan & Tarif Kurir Ekspedisi (${activeCouriers.length} Kurir Aktif)`,
                content: buildCourierKnowledgeSummary(activeCouriers),
                tags: ["kurir", "ekspedisi", "ongkir", "cod", "pengiriman", "asuransi"],
                confidence: 0.98,
                usageCount: 1,
                autoGenerated: true,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : [];
      const synthesis: AiKnowledgeItemRecord = {
        id: makeUuid(),
        sourceType: "autonomous_learning",
        sourceId: null,
        title: `Sintesis Otonom Bisnis (${new Date().toLocaleTimeString("id-ID")})`,
        content: `AI berhasil mengonsolidasi ${state.products.length} produk ERP, ${activeCouriers.length} ekspedisi pengiriman aktif, ${state.conversations.length} percakapan aktif, dan ${state.orders.length} transaksi POS dengan omzet ${formatIdr(totalRev)}.`,
        tags: ["autonomous_learning", "sinkronisasi", "erp", "kurir"],
        confidence: 0.95,
        usageCount: 1,
        autoGenerated: true,
        createdAt: now,
        updatedAt: now,
      };
      const cleanedNonProduct = nonProduct.filter((k) => k.sourceId !== "master_couriers");
      state.aiKnowledge = [synthesis, ...courierKnowledgeItems, ...productItems, ...cleanedNonProduct];
      state.aiAgents = state.aiAgents.map((a) =>
        a.agentKey === "knowledge_learner" ? { ...a, actionsExecuted: a.actionsExecuted + 1, lastRunAt: now } : a,
      );
      pushAudit("ai.knowledge.synced", "ai_knowledge", null, { count: productItems.length + 1 });
      commit();
      return { syncedCount: productItems.length + 1 };
    },

    async addAiKnowledge(input) {
      state = loadDemoState();
      const now = new Date().toISOString();
      const item: AiKnowledgeItemRecord = {
        id: makeUuid(),
        sourceType: input.sourceType ?? "sop",
        sourceId: null,
        title: input.title.trim(),
        content: input.content.trim(),
        tags: input.tags ?? [],
        confidence: 0.95,
        usageCount: 0,
        autoGenerated: false,
        createdAt: now,
        updatedAt: now,
      };
      state.aiKnowledge = [item, ...state.aiKnowledge];
      commit();
      return item;
    },

    async deleteAiKnowledge(knowledgeId) {
      state = loadDemoState();
      state.aiKnowledge = state.aiKnowledge.filter((k) => k.id !== knowledgeId);
      commit();
    },

    async runAiGuardianScan() {
      state = loadDemoState();
      const now = new Date().toISOString();
      const audit = runSystemGuardianAudit({
        products: state.products,
        orders: state.orders,
        entries: state.accountingEntries,
      });
      if (audit.autoBalancedEntry) {
        state.accountingEntries = [
          { ...audit.autoBalancedEntry, id: makeUuid(), createdAt: now },
          ...state.accountingEntries,
        ];
      }
      const created: AiSecurityIncidentRecord[] = audit.incidents.map((inc) => ({
        ...inc,
        id: makeUuid(),
        createdAt: now,
      }));
      state.aiIncidents = [...created, ...state.aiIncidents].slice(0, 60);
      state.aiAgents = state.aiAgents.map((a) =>
        a.agentKey === "fraud_sentinel" || a.agentKey === "system_guardian"
          ? { ...a, actionsExecuted: a.actionsExecuted + 1, lastRunAt: now }
          : a,
      );
      pushAudit("ai.guardian.scanned", "system", null, { healthScore: audit.healthScore, count: created.length });
      commit();
      return { healthScore: audit.healthScore, incidents: created };
    },

    async resolveIncident(incidentId) {
      state = loadDemoState();
      const now = new Date().toISOString();
      state.aiIncidents = state.aiIncidents.map((i) =>
        i.id === incidentId ? { ...i, status: "resolved", resolvedAt: now } : i,
      );
      commit();
    },

    async createProduct(input) {
      state = loadDemoState();
      const now = new Date().toISOString();
      const safeImg = sanitizeImageUrl(input.imageUrl);
      const prod: ErpProductRecord = {
        id: makeUuid(),
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        category: input.category.trim() || "Umum",
        description: input.description?.trim() ?? "",
        unit: input.unit?.trim() || "pcs",
        unitPrice: input.unitPrice,
        costPrice: input.costPrice ?? 0,
        stockQty: input.stockQty,
        minStock: input.minStock ?? 5,
        isActive: true,
        imageUrl: safeImg,
        weightGrams: input.weightGrams ?? 500,
        createdAt: now,
        updatedAt: now,
      };
      if (safeImg) {
        saveProductImage("demo-workspace", prod.id, safeImg);
      }
      state.products = [prod, ...state.products];
      if (prod.stockQty > 0) {
        state.stockMovements.unshift({
          id: makeUuid(),
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: "in",
          quantity: prod.stockQty,
          referenceType: "initial_stock",
          referenceId: null,
          notes: "Stok awal produk baru",
          createdAt: now,
        });
      }
      // Auto-sync into AI Knowledge Base
      state.aiKnowledge.unshift({
        id: makeUuid(),
        sourceType: "product",
        sourceId: prod.id,
        title: `Produk ${prod.name} (${prod.sku})`,
        content: `${prod.name} [${prod.sku}] kategori ${prod.category}. Harga ${formatIdr(prod.unitPrice)}/${prod.unit}. Stok gudang ERP: ${prod.stockQty} ${prod.unit}. ${prod.description}`,
        tags: ["produk", prod.sku.toLowerCase(), prod.category.toLowerCase()],
        confidence: 0.97,
        usageCount: 0,
        autoGenerated: true,
        createdAt: now,
        updatedAt: now,
      });
      pushAudit("erp.product.created", "erp_product", prod.id, { sku: prod.sku });
      commit();
      return prod;
    },

    async updateProduct(productId, input) {
      state = loadDemoState();
      const idx = state.products.findIndex((p) => p.id === productId);
      if (idx === -1) throw new Error("Produk tidak ditemukan.");
      const curr = state.products[idx];
      const now = new Date().toISOString();
      const nextStock =
        typeof input.stockDelta === "number"
          ? Math.max(0, curr.stockQty + input.stockDelta)
          : (input.stockQty ?? curr.stockQty);
      const updated: ErpProductRecord = {
        ...curr,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.unitPrice !== undefined ? { unitPrice: input.unitPrice } : {}),
        ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}),
        ...(input.minStock !== undefined ? { minStock: input.minStock } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: sanitizeImageUrl(input.imageUrl) } : {}),
        ...(input.weightGrams !== undefined ? { weightGrams: input.weightGrams } : {}),
        stockQty: nextStock,
        updatedAt: now,
      };
      if (input.imageUrl !== undefined) {
        saveProductImage("demo-workspace", updated.id, updated.imageUrl ?? null);
      }
      state.products[idx] = updated;
      const delta = nextStock - curr.stockQty;
      if (delta !== 0) {
        state.stockMovements.unshift({
          id: makeUuid(),
          productId: updated.id,
          productName: updated.name,
          sku: updated.sku,
          movementType: delta > 0 ? "in" : "adjustment",
          quantity: delta,
          referenceType: "manual_update",
          referenceId: null,
          notes: input.stockReason ?? "Pembaruan stok ERP",
          createdAt: now,
        });
      }
      // Keep AI Knowledge Base updated
      state.aiKnowledge = [
        {
          id: makeUuid(),
          sourceType: "product",
          sourceId: updated.id,
          title: `Produk ${updated.name} (${updated.sku})`,
          content: `${updated.name} [${updated.sku}] kategori ${updated.category}. Harga ${formatIdr(updated.unitPrice)}/${updated.unit}. Stok gudang ERP: ${updated.stockQty} ${updated.unit}. ${updated.description}`,
          tags: ["produk", updated.sku.toLowerCase(), updated.category.toLowerCase()],
          confidence: 0.97,
          usageCount: 0,
          autoGenerated: true,
          createdAt: now,
          updatedAt: now,
        },
        ...state.aiKnowledge.filter((k) => !(k.sourceType === "product" && k.sourceId === updated.id)),
      ];
      commit();
      return updated;
    },

    async deleteProduct(productId) {
      state = loadDemoState();
      state.products = state.products.filter((p) => p.id !== productId);
      state.aiKnowledge = state.aiKnowledge.filter((k) => !(k.sourceType === "product" && k.sourceId === productId));
      commit();
    },

    async createSupplier(input) {
      state = loadDemoState();
      const sup: ErpSupplierRecord = {
        id: makeUuid(),
        name: input.name.trim(),
        contactPerson: input.contactPerson?.trim() || null,
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        address: input.address?.trim() || null,
        paymentTerms: input.paymentTerms?.trim() || "NET 14",
        status: "active",
        createdAt: new Date().toISOString(),
      };
      state.suppliers = [sup, ...state.suppliers];
      commit();
      return sup;
    },

    async updateSupplier(supplierId, input) {
      state = loadDemoState();
      const idx = state.suppliers.findIndex((s) => s.id === supplierId);
      if (idx === -1) throw new Error("Supplier tidak ditemukan.");
      const updated: ErpSupplierRecord = {
        ...state.suppliers[idx],
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson.trim() || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
        ...(input.email !== undefined ? { email: input.email.trim() || null } : {}),
        ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
        ...(input.paymentTerms !== undefined ? { paymentTerms: input.paymentTerms.trim() || "NET 14" } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      };
      state.suppliers[idx] = updated;
      pushAudit("erp.supplier.updated", "erp_supplier", supplierId, input);
      commit();
      return updated;
    },

    async deleteSupplier(supplierId) {
      state = loadDemoState();
      state.suppliers = state.suppliers.filter((s) => s.id !== supplierId);
      pushAudit("erp.supplier.deleted", "erp_supplier", supplierId, {});
      commit();
    },

    async createPosOrder(input) {
      state = loadDemoState();
      const now = new Date().toISOString();
      const fraud = evaluateFraudRisk({
        message: `${input.customerName} ${input.notes ?? ""}`,
        extractedOrder: null,
        discountAmount: input.discountAmount,
      });

      const order = buildOrderRecord({
        id: makeUuid(),
        workspaceName: state.workspaceName,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone ?? null,
        shippingAddress: input.shippingAddress.trim(),
        shippingCourier: input.shippingCourier ?? "JNE Express",
        shippingService: input.shippingService ?? null,
        shippingCost: input.shippingCost ?? 0,
        shippingWeightKg: input.shippingWeightKg,
        channel: input.channel ?? "whatsapp",
        paymentMethod: input.paymentMethod,
        paymentStatus: fraud.blocked ? "flagged" : input.paymentStatus,
        discountAmount: input.discountAmount ?? 0,
        taxRate: input.taxRate ?? 0.11,
        items: input.items.map((i) => ({
          id: makeUuid(),
          productId: i.productId ?? null,
          sku: i.sku,
          productName: i.productName,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          costPrice: i.costPrice ?? 0,
        })),
        aiGenerated: Boolean(input.aiGenerated),
        fraudRiskScore: fraud.riskScore,
        conversationId: input.conversationId ?? null,
        contactId: input.contactId ?? null,
        notes: input.notes ?? null,
      });

      state.orders = [order, ...state.orders];
      for (const item of order.items) {
        if (item.productId) {
          state.products = state.products.map((p) =>
            p.id === item.productId
              ? { ...p, stockQty: Math.max(0, p.stockQty - item.quantity), updatedAt: now }
              : p,
          );
          state.stockMovements.unshift({
            id: makeUuid(),
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            movementType: "out",
            quantity: -item.quantity,
            referenceType: "pos_order",
            referenceId: order.id,
            notes: `Penjualan ${order.invoiceNumber}`,
            createdAt: now,
          });
        }
      }

      const journal = buildDoubleEntryForOrder(order).map((l) => ({
        ...l,
        id: makeUuid(),
        createdAt: now,
      }));
      state.accountingEntries = [...journal, ...state.accountingEntries];
      pushAudit("pos.order.created", "pos_order", order.id, {
        invoiceNumber: order.invoiceNumber,
        totalAmount: order.totalAmount,
      });
      commit();
      return order;
    },

    async updatePosOrder(orderId, input) {
      state = loadDemoState();
      const now = new Date().toISOString();
      const prev = state.orders.find((o) => o.id === orderId);
      const justPaid = prev && prev.paymentStatus !== "paid" && input.paymentStatus === "paid";

      state.orders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        const nextCustomerName = input.customerName ?? o.customerName;
        const nextShippingAddress = input.shippingAddress ?? o.shippingAddress;
        const nextShippingCost = input.shippingCost !== undefined ? Math.max(0, input.shippingCost) : (o.shippingCost ?? 0);
        const nextTotal =
          Math.max(0, o.subtotal - o.discountAmount) + o.taxAmount + nextShippingCost;
        const needsQrRefresh =
          input.customerName !== undefined ||
          input.shippingAddress !== undefined ||
          input.shippingCost !== undefined;
        const nextQr = needsQrRefresh
          ? buildInvoiceQrPayload({
              invoiceNumber: o.invoiceNumber,
              customerName: nextCustomerName,
              shippingAddress: nextShippingAddress,
              totalAmount: nextTotal,
              paymentMethod: o.paymentMethod,
              workspaceName: state.workspaceName,
            })
          : o.qrPayload;
        return {
          ...o,
          ...input,
          customerName: nextCustomerName,
          shippingAddress: nextShippingAddress,
          shippingCost: nextShippingCost,
          totalAmount: nextTotal,
          qrPayload: nextQr,
          ...(justPaid ? { paidAt: now, orderStatus: o.orderStatus === "draft" ? "confirmed" : o.orderStatus } : {}),
          updatedAt: now,
        };
      });

      // Automatically settle Accounts Receivable -> Cash/Bank in Double-Entry Accounting when customer pays!
      if (justPaid && prev) {
        const entryDate = now.slice(0, 10);
        const jeNum = `JE-PAY-${prev.invoiceNumber.replace(/^INV-/, "")}`;
        state.accountingEntries = [
          {
            id: makeUuid(),
            entryNumber: jeNum,
            entryDate,
            accountCode: "1100",
            accountName: "Kas & Bank / QRIS",
            accountType: "asset",
            debit: prev.totalAmount,
            credit: 0,
            referenceType: "pos_payment",
            referenceId: prev.id,
            description: `Pelunasan otomatis Invoice ${prev.invoiceNumber} (${prev.customerName})`,
            aiVerified: true,
            createdAt: now,
          },
          {
            id: makeUuid(),
            entryNumber: jeNum,
            entryDate,
            accountCode: "1200",
            accountName: "Piutang Usaha",
            accountType: "asset",
            debit: 0,
            credit: prev.totalAmount,
            referenceType: "pos_payment",
            referenceId: prev.id,
            description: `Pelunasan piutang Invoice ${prev.invoiceNumber}`,
            aiVerified: true,
            createdAt: now,
          },
          ...state.accountingEntries,
        ];
        pushAudit("pos.order.paid", "pos_order", prev.id, {
          invoiceNumber: prev.invoiceNumber,
          amount: prev.totalAmount,
        });
      }
      commit();
    },

    async deletePosOrder(orderId) {
      state = loadDemoState();
      state.orders = state.orders.filter((o) => o.id !== orderId);
      commit();
    },

    async createAccountingEntry(input) {
      state = loadDemoState();
      const now = new Date().toISOString();
      const entryDate = input.entryDate ?? now.slice(0, 10);
      const entryNumber = `JE-MAN-${Date.now().toString().slice(-6)}`;
      const pairs: Array<Omit<AccountingEntryRecord, "id" | "createdAt">> =
        input.kind === "expense"
          ? [
              {
                entryNumber,
                entryDate,
                accountCode: "6100",
                accountName: `Beban ${input.categoryName}`,
                accountType: "expense",
                debit: input.amount,
                credit: 0,
                referenceType: "manual",
                referenceId: null,
                description: input.description,
                aiVerified: true,
              },
              {
                entryNumber,
                entryDate,
                accountCode: "1100",
                accountName: "Kas & Bank / QRIS",
                accountType: "asset",
                debit: 0,
                credit: input.amount,
                referenceType: "manual",
                referenceId: null,
                description: input.description,
                aiVerified: true,
              },
            ]
          : input.kind === "income"
            ? [
                {
                  entryNumber,
                  entryDate,
                  accountCode: "1100",
                  accountName: "Kas & Bank / QRIS",
                  accountType: "asset",
                  debit: input.amount,
                  credit: 0,
                  referenceType: "manual",
                  referenceId: null,
                  description: input.description,
                  aiVerified: true,
                },
                {
                  entryNumber,
                  entryDate,
                  accountCode: "4200",
                  accountName: `Pendapatan ${input.categoryName}`,
                  accountType: "revenue",
                  debit: 0,
                  credit: input.amount,
                  referenceType: "manual",
                  referenceId: null,
                  description: input.description,
                  aiVerified: true,
                },
              ]
            : [
                {
                  entryNumber,
                  entryDate,
                  accountCode: "1100",
                  accountName: "Kas & Bank / QRIS",
                  accountType: "asset",
                  debit: input.amount,
                  credit: 0,
                  referenceType: "manual",
                  referenceId: null,
                  description: input.description,
                  aiVerified: true,
                },
                {
                  entryNumber,
                  entryDate,
                  accountCode: "3100",
                  accountName: `Modal ${input.categoryName}`,
                  accountType: "equity",
                  debit: 0,
                  credit: input.amount,
                  referenceType: "manual",
                  referenceId: null,
                  description: input.description,
                  aiVerified: true,
                },
              ];

      state.accountingEntries = [
        ...pairs.map((p) => ({ ...p, id: makeUuid(), createdAt: now })),
        ...state.accountingEntries,
      ];
      pushAudit("accounting.entry.created", "accounting_entry", entryNumber, { kind: input.kind, amount: input.amount });
      commit();
      return { entryNumber };
    },

    async deleteAccountingEntry(entryNumber) {
      state = loadDemoState();
      state.accountingEntries = state.accountingEntries.filter((e) => e.entryNumber !== entryNumber);
      commit();
    },
  };
}
