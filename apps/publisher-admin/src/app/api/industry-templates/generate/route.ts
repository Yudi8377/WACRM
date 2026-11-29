import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildImpactSummary,
  synthesizeIndustryTemplateDeterministically,
  type AiTemplateGenerateResult,
} from "@/lib/ai-template-generator";
import type { PublisherIndustryTemplate } from "@/lib/industry-templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GenerateRequestSchema = z.object({
  prompt: z.string().min(4, "Jelaskan bidang usaha minimal 4 karakter.").max(800),
  targetEdition: z.enum(["pro", "enterprise", "sovereign"]).default("sovereign"),
  preferredModelId: z
    .enum([
      "auto",
      "media_agency",
      "custom_manufacturing",
      "construction_property",
      "professional_services",
      "clinic_service_booking",
      "rental_hospitality",
      "education_training",
      "travel_logistics",
      "fnb_catering",
      "agribusiness_coop",
      "b2b_distributor",
      "retail_trade",
    ])
    .default("auto"),
  companyExample: z.string().max(160).optional(),
});

const LlmPatchSchema = z.object({
  name: z.string().min(3).max(160).optional(),
  shortLabel: z.string().min(2).max(40).optional(),
  tagline: z.string().min(5).max(260).optional(),
  targetBusinesses: z.string().min(3).max(200).optional(),
  proTools: z.array(z.string().min(3).max(160)).min(2).max(8).optional(),
  enterpriseTools: z.array(z.string().min(3).max(160)).min(2).max(8).optional(),
  sovereignFullTools: z.array(z.string().min(3).max(160)).min(2).max(8).optional(),
  documentTemplates: z.array(z.string().min(3).max(160)).min(2).max(8).optional(),
  categories: z
    .array(
      z.object({
        name: z.string().min(2).max(80),
        groupCode: z.string().min(2).max(5),
        description: z.string().max(180).default(""),
        defaultUnit: z.string().max(20).default("paket"),
      }),
    )
    .min(3)
    .max(8)
    .optional(),
  units: z
    .array(
      z.object({
        code: z.string().min(1).max(16),
        name: z.string().min(2).max(60),
      }),
    )
    .min(3)
    .max(8)
    .optional(),
  incomeCategories: z.array(z.string().min(3).max(100)).min(2).max(6).optional(),
  expenseCategories: z.array(z.string().min(3).max(100)).min(3).max(7).optional(),
  coaAccounts: z
    .array(
      z.object({
        code: z.string().min(3).max(10),
        name: z.string().min(3).max(100),
        type: z.enum(["asset", "liability", "equity", "revenue", "cogs", "expense"]),
      }),
    )
    .min(4)
    .max(10)
    .optional(),
  workflowStages: z.array(z.string().min(2).max(60)).min(3).max(7).optional(),
  voiceQuickPrompts: z
    .array(
      z.object({
        label: z.string().min(2).max(40),
        prompt: z.string().min(5).max(160),
      }),
    )
    .min(2)
    .max(5)
    .optional(),
  aiPromptContext: z.string().min(10).max(800).optional(),
  seoHeadline: z.string().min(5).max(140).optional(),
});

async function tryEnrichWithOpenAi(
  prompt: string,
  base: PublisherIndustryTemplate,
): Promise<z.infer<typeof LlmPatchSchema> | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Anda adalah Arsitek Sistem ERP/CRM/Akuntansi PSAK Indonesia untuk WACRM Publisher HQ. Hasilkan JSON ringkas & akurat dalam Bahasa Indonesia untuk merancang template bidang usaha lengkap (Master Data kategori & satuan, Akuntansi COA PSAK + kategori pendapatan/beban, workflow operasi, dokumen, piranti bertingkat Pro/Enterprise/Sovereign, dan prompt AI). Field JSON: name, shortLabel, tagline, targetBusinesses, proTools[], enterpriseTools[], sovereignFullTools[], documentTemplates[], categories[{name,groupCode,description,defaultUnit}], units[{code,name}], incomeCategories[], expenseCategories[], coaAccounts[{code,name,type}], workflowStages[], voiceQuickPrompts[{label,prompt}], aiPromptContext, seoHeadline.",
          },
          {
            role: "user",
            content: `Rancang template bidang usaha lengkap untuk: "${prompt}". Basis model: ${base.modelId}.`,
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return null;
    const parsed = LlmPatchSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = GenerateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message || "Deskripsi bidang usaha tidak valid.",
      },
      { status: 400 },
    );
  }

  const baseResult = synthesizeIndustryTemplateDeterministically(parsed.data);
  let finalTemplate = baseResult.template;
  let engine: AiTemplateGenerateResult["engine"] = baseResult.engine;

  // Optionally enrich with live OpenAI LLM when OPENAI_API_KEY is configured in production
  const llmPatch = await tryEnrichWithOpenAi(parsed.data.prompt, baseResult.template);
  if (llmPatch) {
    const stamp = Date.now();
    const palette = ["#10b981", "#0ea5e9", "#f59e0b", "#6366f1", "#ec4899", "#8b5cf6"];
    finalTemplate = {
      ...finalTemplate,
      name: llmPatch.name ?? finalTemplate.name,
      shortLabel: llmPatch.shortLabel ?? finalTemplate.shortLabel,
      tagline: llmPatch.tagline ?? finalTemplate.tagline,
      targetBusinesses: llmPatch.targetBusinesses ?? finalTemplate.targetBusinesses,
      proTools: llmPatch.proTools ?? finalTemplate.proTools,
      enterpriseTools: llmPatch.enterpriseTools ?? finalTemplate.enterpriseTools,
      sovereignFullTools: llmPatch.sovereignFullTools ?? finalTemplate.sovereignFullTools,
      documentTemplates: llmPatch.documentTemplates ?? finalTemplate.documentTemplates,
      defaultCategories: llmPatch.categories
        ? llmPatch.categories.map((c, idx) => ({
            id: `ai-cat-${stamp}-${idx + 1}`,
            name: c.name,
            groupCode: c.groupCode.toUpperCase().slice(0, 4),
            description: c.description || `Kategori ${c.name}`,
            defaultUnit: c.defaultUnit || "paket",
            badgeColorHex: palette[idx % palette.length],
          }))
        : finalTemplate.defaultCategories,
      defaultUnits: llmPatch.units
        ? llmPatch.units.map((u, idx) => ({
            id: `ai-u-${stamp}-${idx + 1}`,
            code: u.code.toLowerCase(),
            name: u.name,
          }))
        : finalTemplate.defaultUnits,
      aiPromptContext: llmPatch.aiPromptContext ?? finalTemplate.aiPromptContext,
      systemBlueprint: {
        ...(finalTemplate.systemBlueprint ?? { blueprintVersion: 1 }),
        blueprintVersion: 1,
        generatedByAi: true,
        shortLabel: llmPatch.shortLabel ?? finalTemplate.systemBlueprint?.shortLabel,
        fullLabel: llmPatch.name ?? finalTemplate.systemBlueprint?.fullLabel,
        tagline: llmPatch.tagline ?? finalTemplate.systemBlueprint?.tagline,
        accounting: finalTemplate.systemBlueprint?.accounting
          ? {
              ...finalTemplate.systemBlueprint.accounting,
              incomeCategories:
                llmPatch.incomeCategories ??
                finalTemplate.systemBlueprint.accounting.incomeCategories,
              expenseCategories:
                llmPatch.expenseCategories ??
                finalTemplate.systemBlueprint.accounting.expenseCategories,
              coaAccounts:
                llmPatch.coaAccounts ?? finalTemplate.systemBlueprint.accounting.coaAccounts,
            }
          : undefined,
        operations: finalTemplate.systemBlueprint?.operations
          ? {
              ...finalTemplate.systemBlueprint.operations,
              workflowStages:
                llmPatch.workflowStages ??
                finalTemplate.systemBlueprint.operations.workflowStages,
            }
          : undefined,
        voiceQuickPrompts:
          llmPatch.voiceQuickPrompts ?? finalTemplate.systemBlueprint?.voiceQuickPrompts,
        seoHeadline: llmPatch.seoHeadline ?? finalTemplate.systemBlueprint?.seoHeadline,
      },
    };
    engine = "openai_gpt";
  }

  return NextResponse.json({
    ok: true,
    engine,
    template: finalTemplate,
    impactSummary: buildImpactSummary(finalTemplate),
  });
}
