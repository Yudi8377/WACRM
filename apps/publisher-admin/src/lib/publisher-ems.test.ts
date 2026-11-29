import { describe, expect, it } from "vitest";
import {
  buildJournalEntry,
  computeBalanceSheet,
  computeCashFlowStatement,
  computeIncomeStatement,
  computeTaxSummary,
  computeTrialBalance,
} from "./accounting-engine";
import {
  buildPublisherCensusCsv,
  buildPublisherCensusWorkbookSheets,
  buildPublisherEconomicCensusReport,
  renderPublisherEconomicCensusPrintHtml,
} from "./economic-census-publisher";
import { issueSignedLicenseKey, PUBLISHER_EDITIONS, verifySignedLicenseKey } from "./license-engine";
import {
  buildInitialPublisherState,
  computePublisherOverview,
  convertDealToClosedWonInState,
  issueLicenseInState,
  markInvoicePaidInState,
  mutateLicenseInState,
  payVendorPoInState,
  runMonthlyRevenueRecognitionInState,
} from "./publisher-store";

describe("WACRM Publisher HQ — Standalone Super Admin Enterprise Management System", () => {
  it("initializes with 100% balanced PSAK Trial Balance, Balance Sheet, and reconciled Cash Flow", () => {
    const state = buildInitialPublisherState();
    const tb = computeTrialBalance(state.coa, state.journals);
    const bs = computeBalanceSheet(state.coa, state.journals);
    const cf = computeCashFlowStatement(state.journals);
    const pl = computeIncomeStatement(state.coa, state.journals);
    const tax = computeTaxSummary(state.coa, state.journals, state.invoices);

    expect(tb.balanced).toBe(true);
    expect(tb.sumEndingDebit).toBe(tb.sumEndingCredit);
    expect(bs.balanced).toBe(true);
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
    expect(cf.endingCashBalance).toBe(bs.cashAndBankBalance);
    expect(bs.deferredRevenueBalance).toBeGreaterThan(0);
    expect(pl.totalRevenue).toBeGreaterThan(0);
    expect(tax.ppnOutputIdr).toBeGreaterThan(tax.ppnInputIdr);
  });

  it("issues, verifies, renews, upgrades, and rejects tampered cryptographic license keys", () => {
    const key = issueSignedLicenseKey({
      editionId: "sovereign",
      expiryYear: 2028,
      expiryMonth: 11,
      maxSeats: 9999,
    });
    const verified = verifySignedLicenseKey(key, new Date("2026-11-26T00:00:00Z"));
    expect(verified.valid).toBe(true);
    expect(verified.editionId).toBe("sovereign");
    expect(verified.isUnlimitedSeats).toBe(true);

    const tampered = key.replace("SOV", "ENT");
    expect(verifySignedLicenseKey(tampered, new Date("2026-11-26T00:00:00Z")).valid).toBe(false);

    const base = buildInitialPublisherState();
    const issued = issueLicenseInState(base, {
      tenantId: base.tenants[0].id,
      editionId: "enterprise",
      billingCycle: "annual",
      maxSeats: 60,
      expiryYear: 2028,
      expiryMonth: 6,
    });
    expect(issued.license.licenseKey).toMatch(/^WACRM-ENT-2806-0060-[0-9A-F]{8}$/);
    expect(issued.state.licenses.length).toBe(base.licenses.length + 1);

    const upgraded = mutateLicenseInState(
      issued.state,
      issued.license.id,
      "upgrade",
      "sovereign",
    );
    const upLic = upgraded.licenses.find((l) => l.id === issued.license.id)!;
    expect(upLic.editionId).toBe("sovereign");
    expect(verifySignedLicenseKey(upLic.licenseKey, new Date("2026-11-26T00:00:00Z")).valid).toBe(
      true,
    );
  });

  it("executes end-to-end CRM Close Won → New Tenant + Signed License + Invoice + Balanced PSAK Journal", () => {
    const base = buildInitialPublisherState();
    const deal = base.deals[0]; // PT Sinar Logistik Express (Sovereign Annual, Rp 59.9jt + 15% reseller)
    const bsBefore = computeBalanceSheet(base.coa, base.journals);

    const converted = convertDealToClosedWonInState(base, deal.id);
    const next = converted.state;

    expect(converted.invoice.status).toBe("paid");
    expect(converted.invoice.ppnAmountIdr).toBe(Math.round(deal.dealValueIdr * 0.11));
    expect(
      verifySignedLicenseKey(converted.license.licenseKey, new Date("2026-11-26T00:00:00Z")).valid,
    ).toBe(true);

    const bsAfter = computeBalanceSheet(next.coa, next.journals);
    const tbAfter = computeTrialBalance(next.coa, next.journals);
    expect(tbAfter.balanced).toBe(true);
    expect(bsAfter.balanced).toBe(true);
    expect(bsAfter.cashAndBankBalance).toBe(
      bsBefore.cashAndBankBalance + converted.invoice.totalIdr,
    );
    expect(bsAfter.deferredRevenueBalance).toBe(
      bsBefore.deferredRevenueBalance + deal.dealValueIdr,
    );
  });

  it("amortizes Deferred SaaS Revenue (PSAK 72) and pays Hardware Vendor PO with stock update + balanced ledger", () => {
    const base = buildInitialPublisherState();
    const plBefore = computeIncomeStatement(base.coa, base.journals);
    const bsBefore = computeBalanceSheet(base.coa, base.journals);

    // 1. Run Monthly Deferred Revenue Recognition
    const afterRevRec = runMonthlyRevenueRecognitionInState(base, 5_000_000, "Desember 2026");
    const plAfter = computeIncomeStatement(afterRevRec.coa, afterRevRec.journals);
    const bsAfterRevRec = computeBalanceSheet(afterRevRec.coa, afterRevRec.journals);

    expect(plAfter.totalRevenue).toBe(plBefore.totalRevenue + 5_000_000);
    expect(bsAfterRevRec.deferredRevenueBalance).toBe(bsBefore.deferredRevenueBalance - 5_000_000);
    expect(bsAfterRevRec.balanced).toBe(true);

    // 2. Pay Overdue Invoice & Pay Hardware PO
    const overdueInv = afterRevRec.invoices.find((i) => i.status === "overdue")!;
    const afterPayInv = markInvoicePaidInState(afterRevRec, overdueInv.id);

    const hwSkuBefore = afterPayInv.skus.find((s) => s.sku === "HW-PRN-80")!.stockQty;
    const openHwPo = afterPayInv.purchaseOrders.find((p) => p.status === "ordered")!;
    const afterPayPo = payVendorPoInState(afterPayInv, openHwPo.id);
    const hwSkuAfter = afterPayPo.skus.find((s) => s.sku === "HW-PRN-80")!.stockQty;

    expect(hwSkuAfter).toBe(hwSkuBefore + openHwPo.qty);
    const finalOverview = computePublisherOverview(afterPayPo);
    expect(finalOverview.ledgerBalanced).toBe(true);
    expect(finalOverview.balanceSheetBalanced).toBe(true);
  });

  it("rejects unbalanced double-entry journals strictly", () => {
    const base = buildInitialPublisherState();
    expect(() =>
      buildJournalEntry({
        id: "jrn-bad",
        journalNumber: "JRN-BAD",
        date: "2026-11-26",
        reference: "BAD",
        description: "Unbalanced",
        sourceModule: "manual",
        postedBy: "Tester",
        coa: base.coa,
        rawLines: [
          { accountCode: "1101", debit: 1_000_000, credit: 0 },
          { accountCode: "4101", debit: 0, credit: 900_000 },
        ],
      }),
    ).toThrow(/tidak seimbang/i);
  });

  it("aligns v5.3 edition entitlements with Client App (Enterprise Operational Accounting vs Sovereign Full Corporate OS + Marketing Strategy 5-Agent AI)", () => {
    expect(PUBLISHER_EDITIONS.starter.entitlements).toContain("erp_warehouse");
    expect(PUBLISHER_EDITIONS.starter.entitlements).not.toContain("qr_camera_fifo_scanner");
    expect(PUBLISHER_EDITIONS.pro.entitlements).toContain("erp_warehouse");
    expect(PUBLISHER_EDITIONS.pro.entitlements).toContain("qr_camera_fifo_scanner");
    expect(PUBLISHER_EDITIONS.pro.entitlements).not.toContain("ai_product_recommender");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).toContain("ai_product_recommender");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).toContain("double_entry_accounting");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).not.toContain("buyer_interest_forecast");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).not.toContain("hrd_payroll_corporate");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).not.toContain("sovereign_corporate_accounting");
    expect(PUBLISHER_EDITIONS.enterprise.entitlements).not.toContain("enterprise_marketing_strategy");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("buyer_interest_forecast");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("hrd_payroll_corporate");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("sovereign_corporate_accounting");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("sovereign_corporate_erp");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("sovereign_corporate_crm_pos_seo");
    expect(PUBLISHER_EDITIONS.sovereign.entitlements).toContain("enterprise_marketing_strategy");
  });

  it("builds institutional BPS / Dinas Koperasi / Disperindag / Bank Indonesia Census & AI Marketing Strategy Report in Publisher HQ", () => {
    const base = buildInitialPublisherState();
    const census = buildPublisherEconomicCensusReport({
      report: null,
      profile: base.profile,
      emsState: base,
    });

    expect(census.documentNumber).toMatch(/^SE-UMKM-HQ-\d{6}-\d{4}$/);
    expect(census.economicIndicators.estimatedGrossValueAddedIdr).toBeGreaterThan(0);
    expect(census.economicIndicators.digitalPaymentInclusionPct).toBeGreaterThan(50);
    expect(census.ecosystemProfile.digitalMaturityScore).toBeGreaterThanOrEqual(58);
    expect(census.marketingStrategyConclusion.blendedRoasTarget).toBeGreaterThan(
      census.marketingStrategyConclusion.breakEvenRoas,
    );
    expect(census.umkmLearningModules).toHaveLength(5);

    const sheets = buildPublisherCensusWorkbookSheets(census);
    expect(sheets).toHaveLength(6);
    expect(sheets[0].sheetName).toBe("1. Profil & Sensus BPS");

    const html = renderPublisherEconomicCensusPrintHtml(census, base.profile);
    expect(html).toContain("LAPORAN RISET PASAR, SENSUS EKONOMI UMKM &amp; KESIMPULAN STRATEGI PEMASARAN AI");
    expect(html).toContain("BPS Sensus Ekonomi");
    expect(html).toContain("Dinas Koperasi &amp; UKM");
    expect(html).toContain("Disperindag");
    expect(html).toContain("Bank Indonesia (QRIS)");
    expect(html).toContain("WACRM Publisher HQ");

    const csv = buildPublisherCensusCsv(census);
    expect(csv).toContain("1. Profil & Sensus BPS");
    expect(csv).toContain(census.documentNumber);
  });

  it("configures custom trial/paid durations (14/30/60/90 days & exact date) with exact-day YYMMDD signed keys", () => {
    const fixedNow = new Date("2026-11-26T00:00:00.000Z");
    const base = buildInitialPublisherState();
    const targetLic = base.licenses[0]; // Sovereign Corporate

    // 1. Set 30-day Sovereign Corporate trial from today -> 2026-12-26
    const after30 = mutateLicenseInState(base, targetLic.id, "configure_plan", "sovereign", {
      editionId: "sovereign",
      billingCycle: "trial",
      status: "trial",
      durationDays: 30,
      calculationMode: "from_today",
      now: fixedNow,
    });
    const lic30 = after30.licenses.find((l) => l.id === targetLic.id)!;
    expect(lic30.status).toBe("trial");
    expect(lic30.billingCycle).toBe("trial");
    expect(lic30.expiresAt).toBe("2026-12-26");
    expect(lic30.licenseKey).toMatch(/^WACRM-SOV-261226-9999-[0-9A-F]{8}$/);

    const verifiedBefore = verifySignedLicenseKey(lic30.licenseKey, new Date("2026-12-25T12:00:00Z"));
    expect(verifiedBefore.valid).toBe(true);
    expect(verifiedBefore.expiresAt).toBe("2026-12-26");

    const verifiedAfter = verifySignedLicenseKey(lic30.licenseKey, new Date("2026-12-27T00:00:01Z"));
    expect(verifiedAfter.valid).toBe(false);
    expect(verifiedAfter.isExpired).toBe(true);

    // 2. Extend by 60 days from current expiry (2026-12-26 + 60d = 2027-02-24)
    const after90 = mutateLicenseInState(after30, targetLic.id, "configure_plan", "sovereign", {
      editionId: "sovereign",
      billingCycle: "trial",
      status: "trial",
      durationDays: 60,
      calculationMode: "extend_current",
      now: fixedNow,
    });
    const lic90 = after90.licenses.find((l) => l.id === targetLic.id)!;
    expect(lic90.expiresAt).toBe("2027-02-24");
    expect(lic90.licenseKey).toMatch(/^WACRM-SOV-270224-9999-[0-9A-F]{8}$/);
    expect(verifySignedLicenseKey(lic90.licenseKey, new Date("2027-02-24T12:00:00Z")).valid).toBe(true);

    // 3. Explicit custom date (90+ days / any exact date)
    const afterCustomDate = mutateLicenseInState(after90, targetLic.id, "configure_plan", "enterprise", {
      editionId: "enterprise",
      billingCycle: "monthly",
      status: "active",
      expiresAt: "2027-04-15",
      now: fixedNow,
    });
    const licCustom = afterCustomDate.licenses.find((l) => l.id === targetLic.id)!;
    expect(licCustom.editionId).toBe("enterprise");
    expect(licCustom.status).toBe("active");
    expect(licCustom.expiresAt).toBe("2027-04-15");
    expect(licCustom.licenseKey).toMatch(/^WACRM-ENT-270415-9999-[0-9A-F]{8}$/);
    expect(verifySignedLicenseKey(licCustom.licenseKey, new Date("2027-04-14T00:00:00Z")).valid).toBe(true);
  });
});
