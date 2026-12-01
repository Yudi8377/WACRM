import { z } from "zod";

export const ProvisionPayloadSchema = z.object({
  id: z.string().min(3).max(120),
  tenantId: z.string().min(1).max(120),
  tenantEmail: z.string().email().optional(),
  companyName: z.string().max(180).optional(),
  templateId: z.string().min(2).max(120),
  templateCode: z.string().min(2).max(60),
  templateName: z.string().min(2).max(180),
  subSectorCode: z.string().max(40).optional(),
  subSectorName: z.string().max(180).optional(),
  reportDocumentNumber: z.string().max(80).optional(),
  blueprintVersion: z.number().int().min(1).max(999).optional(),
  modelId: z.enum([
    "retail_trade",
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
  ]),
  editionId: z.enum(["pro", "enterprise", "sovereign"]),
  paymentStatus: z.enum(["verified_paid", "trial_authorized"]).default("verified_paid"),
  paymentRef: z.string().max(120).optional(),
  licenseKey: z.string().max(120).optional(),
  includedTools: z.array(z.string().max(160)).default([]),
  documentTemplates: z.array(z.string().max(160)).default([]),
  customCategories: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        groupCode: z.string().optional(),
        defaultRack: z.string().optional(),
        defaultUnit: z.string().optional(),
        defaultShelfLifeDays: z.number().optional(),
        requiresExpiry: z.boolean().optional(),
        badgeColorHex: z.string().optional(),
      }),
    )
    .optional(),
  customUnits: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
      }),
    )
    .optional(),
  customCouriers: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        serviceType: z.string(),
        baseRate: z.number(),
        estimatedDays: z.string(),
        isActive: z.boolean(),
        codSupported: z.boolean().optional(),
      }),
    )
    .optional(),
  aiPromptContext: z.string().max(2500).optional(),
  systemBlueprint: z
    .object({
      blueprintVersion: z.number().int().min(1).default(1),
      generatedByAi: z.boolean().optional(),
      aiSummary: z.string().max(600).optional(),
      shortLabel: z.string().max(60).optional(),
      fullLabel: z.string().max(180).optional(),
      tagline: z.string().max(300).optional(),
      nav: z
        .object({
          hiddenTabs: z.array(z.string()).optional(),
          priorityCoreOrder: z.array(z.string()).optional(),
          labelOverrides: z
            .record(
              z.string(),
              z.object({
                label: z.string().max(80),
                shortLabel: z.string().max(40),
              }),
            )
            .optional(),
        })
        .optional(),
      masterData: z
        .object({
          heading: z.string().max(160).optional(),
          subtitle: z.string().max(300).optional(),
          productsTabLabel: z.string().max(80).optional(),
          suppliersTabLabel: z.string().max(80).optional(),
          customersTabLabel: z.string().max(80).optional(),
          categoriesTabLabel: z.string().max(80).optional(),
          couriersTabLabel: z.string().max(80).optional(),
          showCouriersTab: z.boolean().optional(),
          showQrArrivalButton: z.boolean().optional(),
          emptyProductsHint: z.string().max(250).optional(),
        })
        .optional(),
      accounting: z
        .object({
          incomeCategories: z.array(z.string().max(120)).min(1),
          expenseCategories: z.array(z.string().max(120)).min(1),
          capitalCategories: z.array(z.string().max(120)).min(1),
          coaAccounts: z
            .array(
              z.object({
                code: z.string().max(20),
                name: z.string().max(140),
                type: z.enum(["asset", "liability", "equity", "revenue", "cogs", "expense"]),
              }),
            )
            .min(1),
          taxProfile: z.object({
            defaultPpnRate: z.number().min(0).max(0.5),
            defaultPphLabel: z.string().max(160),
            defaultPphRate: z.number().min(0).max(0.5),
            notes: z.string().max(400),
          }),
        })
        .optional(),
      operations: z
        .object({
          kpiLabels: z.tuple([z.string(), z.string(), z.string(), z.string()]),
          workflowStages: z.array(z.string().max(100)).min(1),
          defaultOrderLabel: z.string().max(100),
        })
        .optional(),
      voiceQuickPrompts: z
        .array(
          z.object({
            label: z.string().max(80),
            prompt: z.string().max(240),
          }),
        )
        .optional(),
      seoHeadline: z.string().max(180).optional(),
      seoPrimaryKeyword: z.string().max(180).optional(),
      seoKeywords: z.array(z.string().max(80)).optional(),
    })
    .optional(),
  provisionedBy: z.string().max(120).default("Publisher HQ"),
  provisionedAt: z.string().optional(),
});
