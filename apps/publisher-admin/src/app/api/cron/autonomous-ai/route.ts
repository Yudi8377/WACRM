import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAutonomousPolicy,
  getLastAutonomousPatrol,
  hydrateAutonomousStateFromNeon,
  persistAutonomousPolicyToNeon,
  runAutonomousMultiAgentPatrol,
  updateAutonomousPolicy,
} from "@/lib/publisher-autonomous-engine";
import {
  getActiveGatewayStatusSummary,
  getNotificationLogStore,
} from "@/lib/publisher-whatsapp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gatewayOverrideSchema = z
  .object({
    provider: z.enum(["auto", "meta_cloud", "evolution", "deeplink_only"]).optional(),
    metaPhoneNumberId: z.string().optional(),
    metaAccessToken: z.string().optional(),
    metaGraphVersion: z.string().optional(),
    evolutionBaseUrl: z.string().optional(),
    evolutionApiKey: z.string().optional(),
    evolutionInstanceName: z.string().optional(),
  })
  .optional();

const postPatrolSchema = z
  .object({
    triggerSource: z
      .enum(["vercel_cron", "dashboard_watchdog", "manual_patrol", "api_trigger"])
      .optional(),
    gatewayOverride: gatewayOverrideSchema,
  })
  .optional();

const patchPolicySchema = z.object({
  enabled: z.boolean().optional(),
  autoExpiryAlerts: z.boolean().optional(),
  autoReplyClientChat: z.boolean().optional(),
  autoDataChangeAlerts: z.boolean().optional(),
  autoLicenseAndBillingAlerts: z.boolean().optional(),
  autoOnboardingAndProvisionAlerts: z.boolean().optional(),
});

/**
 * GET /api/cron/autonomous-ai
 * - With `?mode=status`: returns current Autonomous Multi-Agent AI policy, gateway status, last patrol report & logs.
 * - Default (including Vercel Cron scheduled runs): executes full 24/7 Autonomous Multi-Agent AI Patrol immediately!
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode");

  if (mode === "status") {
    await hydrateAutonomousStateFromNeon();
    return NextResponse.json({
      ok: true,
      policy: getAutonomousPolicy(),
      gateway: getActiveGatewayStatusSummary(),
      lastPatrol: getLastAutonomousPatrol(),
      logs: getNotificationLogStore().slice(0, 100),
    });
  }

  const isVercelCron =
    Boolean(request.headers.get("x-vercel-cron")) ||
    (Boolean(process.env.CRON_SECRET) &&
      request.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`);

  const report = await runAutonomousMultiAgentPatrol({
    triggerSource: isVercelCron ? "vercel_cron" : "api_trigger",
  });

  return NextResponse.json({
    ok: true,
    policy: getAutonomousPolicy(),
    gateway: getActiveGatewayStatusSummary(),
    report,
    logs: getNotificationLogStore().slice(0, 100),
  });
}

/**
 * POST /api/cron/autonomous-ai
 * Triggers an immediate Autonomous Multi-Agent AI Patrol (from Publisher HQ background watchdog
 * or manual "Jalankan Patroli AI Sekarang" button) with optional UI-configured WA gateway credentials.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const parsed = postPatrolSchema.safeParse(body);
  const payload = parsed.success ? parsed.data : {};

  const report = await runAutonomousMultiAgentPatrol({
    triggerSource: payload?.triggerSource ?? "dashboard_watchdog",
    gatewayOverride: payload?.gatewayOverride,
  });

  return NextResponse.json({
    ok: true,
    policy: getAutonomousPolicy(),
    gateway: getActiveGatewayStatusSummary(),
    report,
    logs: getNotificationLogStore().slice(0, 100),
  });
}

/**
 * PATCH /api/cron/autonomous-ai
 * Updates autonomous Multi-Agent AI operational policy flags and persists them to Neon PostgreSQL.
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = patchPolicySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload kebijakan otonom Multi-Agent AI tidak valid." },
      { status: 400 },
    );
  }

  const nextPolicy = updateAutonomousPolicy(parsed.data);
  await persistAutonomousPolicyToNeon(nextPolicy);

  return NextResponse.json({
    ok: true,
    policy: nextPolicy,
    gateway: getActiveGatewayStatusSummary(),
  });
}
