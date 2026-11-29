import { describe, expect, it } from "vitest";
import { computeBalanceSheet, computeCashFlowStatement, computeTrialBalance } from "./accounting-engine";
import { buildInitialPublisherState } from "./publisher-store";
import {
  addResellerToState,
  assignTenantToResellerInState,
  buildResellerReferralUrl,
  changeResellerTierInState,
  computeResellerMetrics,
  evaluateRecommendedResellerTier,
  recordResellerPayoutInState,
  RESELLER_TIER_RULES,
  simulateResellerCommission,
} from "./reseller-program";

describe("Publisher HQ — Reseller & Partner Program (5 Levels, Referral, Tenant Assignment & PSAK Payout)", () => {
  it("defines 5 progressive reseller tiers with increasing commission and recurring rates", () => {
    expect(RESELLER_TIER_RULES.map((r) => r.id)).toEqual([
      "affiliate",
      "silver",
      "gold",
      "platinum",
      "master_distributor",
    ]);
    for (let i = 1; i < RESELLER_TIER_RULES.length; i += 1) {
      expect(RESELLER_TIER_RULES[i].defaultCommissionRate).toBeGreaterThan(
        RESELLER_TIER_RULES[i - 1].defaultCommissionRate,
      );
      expect(RESELLER_TIER_RULES[i].minActiveTenants).toBeGreaterThan(
        RESELLER_TIER_RULES[i - 1].minActiveTenants,
      );
    }
    expect(evaluateRecommendedResellerTier(0)).toBe("affiliate");
    expect(evaluateRecommendedResellerTier(3)).toBe("silver");
    expect(evaluateRecommendedResellerTier(10)).toBe("gold");
    expect(evaluateRecommendedResellerTier(25)).toBe("platinum");
    expect(evaluateRecommendedResellerTier(50)).toBe("master_distributor");
  });

  it("registers a new reseller partner with auto code/referral link, upgrades tier, assigns tenants & simulates commission", () => {
    const base = buildInitialPublisherState();
    const added = addResellerToState(base, {
      name: "CV Mitra Digital Bojonegoro",
      tier: "affiliate",
      picName: "Hendra Wijaya",
      email: "hendra@mitradigitalbjn.id",
      phone: "081233445566",
      city: "Bojonegoro",
      territory: "Bojonegoro, Tuban & Lamongan",
      bankName: "Bank Jatim",
      bankAccountNumber: "0082-1199-88",
    });

    expect(added.reseller.code).toBe("PTR-004");
    expect(added.reseller.referralCode).toMatch(/^REF-/);
    expect(buildResellerReferralUrl(added.reseller.referralCode!)).toContain(
      `?ref=${added.reseller.referralCode}`,
    );
    expect(added.reseller.commissionRate).toBe(0.08);
    expect(added.reseller.recurringCommissionRate).toBe(0.05);

    // Assign a tenant to the new reseller
    const targetTenant = added.state.tenants[0];
    const assigned = assignTenantToResellerInState(
      added.state,
      targetTenant.id,
      added.reseller.id,
    );
    const updatedReseller = assigned.resellers.find((r) => r.id === added.reseller.id)!;
    const metrics = computeResellerMetrics(assigned, updatedReseller);
    expect(metrics.linkedTenants.some((t) => t.id === targetTenant.id)).toBe(true);
    expect(metrics.activeTenantsCount).toBe(1);

    // Upgrade tier to Gold and confirm auto-sync of rates
    const upgraded = changeResellerTierInState(assigned, added.reseller.id, "gold", true);
    const goldReseller = upgraded.resellers.find((r) => r.id === added.reseller.id)!;
    expect(goldReseller.tier).toBe("gold");
    expect(goldReseller.commissionRate).toBe(0.12);
    expect(goldReseller.recurringCommissionRate).toBe(0.1);

    // Commission simulator accuracy
    const sim = simulateResellerCommission({
      tier: "platinum",
      unitPriceIdr: 699_000,
      clientCount: 4,
      isAnnual: true,
    });
    expect(sim.grossSalesIdr).toBe(27_960_000);
    expect(sim.firstCycleCommissionIdr).toBe(Math.round(27_960_000 * 0.15));
    expect(sim.publisherNetRevenueIdr).toBe(sim.grossSalesIdr - sim.firstCycleCommissionIdr);
  });

  it("records reseller commission payout and posts balanced PSAK double-entry journal (Dr 2102 / Cr 1101)", () => {
    const base = buildInitialPublisherState();
    const bsBefore = computeBalanceSheet(base.coa, base.journals);
    const rsl1 = base.resellers[0]; // PT Sinergi Cloud Indonesia (earned 8.985.000)

    const metricsBefore = computeResellerMetrics(base, rsl1);
    expect(metricsBefore.pendingPayableIdr).toBe(8_985_000);

    const paid = recordResellerPayoutInState(base, {
      resellerId: rsl1.id,
      amountIdr: 5_000_000,
      transferRef: "BCA-TRF-20261129-01",
      notes: "Pencairan tahap 1 komisi Q4",
    });

    expect(paid.payout.payoutNumber).toBe("PAY-RSL-0001");
    expect(paid.state.resellerPayouts).toHaveLength(1);

    const updatedRsl1 = paid.state.resellers.find((r) => r.id === rsl1.id)!;
    const metricsAfter = computeResellerMetrics(paid.state, updatedRsl1);
    expect(metricsAfter.totalPaidIdr).toBe(5_000_000);
    expect(metricsAfter.pendingPayableIdr).toBe(3_985_000);

    // Accounting must remain 100% balanced & cash reconciled
    const tb = computeTrialBalance(paid.state.coa, paid.state.journals);
    const bs = computeBalanceSheet(paid.state.coa, paid.state.journals);
    const cf = computeCashFlowStatement(paid.state.journals);
    expect(tb.balanced).toBe(true);
    expect(bs.balanced).toBe(true);
    expect(bs.cashAndBankBalance).toBe(bsBefore.cashAndBankBalance - 5_000_000);
    expect(cf.endingCashBalance).toBe(bs.cashAndBankBalance);
  });
});
