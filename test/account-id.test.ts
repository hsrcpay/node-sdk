/**
 * Where `account_id` travels, per endpoint, mirroring the backend handlers:
 * - "query": `query.account_id || actor account`
 * - "body": `body.account_id || actor account` (products.create, paymentMethods.create)
 * - "none": the resource id identifies the account, the parameter does not exist
 */
import { describe, expect, test } from "bun:test";
import { HsrcpayClient } from "../src";
import { card } from "./fixtures";
import { mockFetch, ok, queryOf } from "./helpers";

type Call = (c: HsrcpayClient, accountId: string) => Promise<unknown>;

const sample = { amount_minor: 100, currency: "USD", method: { kind: "card", brand: "visa" } };
const usd = [{ currency: "USD" as const, amount: 100 }];

const cases: Array<[string, "query" | "body" | "none", Call]> = [
  // Payments
  ["payments.create", "query", (c, a) => c.payments.create({ amount: 100, account_id: a })],
  ["payments.list", "query", (c, a) => c.payments.list({ account_id: a })],
  ["payments.retrieve", "query", (c, a) => c.payments.retrieve("pay_1", { account_id: a })],
  ["payments.confirm", "none", (c) => c.payments.confirm("pay_1", { payment_method: { type: "card", data: card } })],
  ["payments.capture", "none", (c) => c.payments.capture("pay_1")],
  ["payments.cancel", "none", (c) => c.payments.cancel("pay_1")],
  ["payments.refund", "none", (c) => c.payments.refund("pay_1")],
  ["payments.timeline", "none", (c) => c.payments.timeline("pay_1")],
  ["payments.accept", "none", (c) => c.payments.accept("pay_1")],
  ["payments.methods", "none", (c) => c.payments.methods("pay_1")],
  ["payments.lookupCard", "query", (c, a) => c.payments.lookupCard({ bin: "42424242", amount: 2500, currency: "TRY", account_id: a })],
  ["charges.list", "query", (c, a) => c.charges.list({ account_id: a })],
  ["charges.retrieve", "none", (c) => c.charges.retrieve("ch_1")],
  ["refunds.list", "query", (c, a) => c.refunds.list({ account_id: a })],
  ["refunds.retrieve", "none", (c) => c.refunds.retrieve("ref_1")],
  ["disputes.list", "query", (c, a) => c.disputes.list({ account_id: a })],
  ["disputes.retrieve", "query", (c, a) => c.disputes.retrieve("dp_1", { account_id: a })],
  ["disputes.update", "query", (c, a) => c.disputes.update("dp_1", { account_id: a, submit: false })],
  ["disputes.accept", "query", (c, a) => c.disputes.accept("dp_1", { account_id: a })],
  ["disputes.createTest", "query", (c, a) => c.disputes.createTest({ payment_id: "pay_1", account_id: a })],
  ["disputes.closeTest", "query", (c, a) => c.disputes.closeTest("dp_1", { outcome: "won", account_id: a })],
  ["transactions.retrieve", "none", (c) => c.transactions.retrieve("pay_1")],
  ["routingPlans.list", "query", (c, a) => c.routingPlans.list({ account_id: a })],
  ["routingPlans.retrieve", "none", (c) => c.routingPlans.retrieve("rp_1")],
  ["routingPolicy.retrieve", "query", (c, a) => c.routingPolicy.retrieve({ account_id: a })],
  ["routingPolicy.disable", "query", (c, a) => c.routingPolicy.disable({ account_id: a })],
  ["routingPolicy.validate", "query", (c, a) => c.routingPolicy.validate({ document: { rules: [] }, account_id: a })],
  ["routingPolicy.simulate", "query", (c, a) => c.routingPolicy.simulate({ sample, source: "draft", account_id: a })],
  ["routingPolicy.replay", "query", (c, a) => c.routingPolicy.replay({ days: 7, account_id: a })],
  ["routingPolicy.draft.save", "query", (c, a) => c.routingPolicy.draft.save({ document: { rules: [] }, account_id: a })],
  ["routingPolicy.draft.discard", "query", (c, a) => c.routingPolicy.draft.discard({ account_id: a })],
  ["routingPolicy.draft.diff", "query", (c, a) => c.routingPolicy.draft.diff({ account_id: a })],
  ["routingPolicy.draft.publish", "query", (c, a) => c.routingPolicy.draft.publish({ document_hash: "h", account_id: a })],
  ["routingPolicy.versions.list", "query", (c, a) => c.routingPolicy.versions.list({ account_id: a })],
  ["routingPolicy.versions.retrieve", "query", (c, a) => c.routingPolicy.versions.retrieve("rpol_1", { account_id: a })],
  ["routingPolicy.versions.diff", "query", (c, a) => c.routingPolicy.versions.diff("rpol_1", { account_id: a })],
  ["routingPolicy.versions.restore", "query", (c, a) => c.routingPolicy.versions.restore("rpol_1", { account_id: a })],
  ["routingPolicy.testCases.list", "query", (c, a) => c.routingPolicy.testCases.list({ account_id: a })],
  ["routingPolicy.testCases.create", "query", (c, a) => c.routingPolicy.testCases.create({ name: "t", sample, expect: { blocked: false }, account_id: a })],
  ["routingPolicy.testCases.update", "query", (c, a) => c.routingPolicy.testCases.update("rtc_1", { name: "t", sample, expect: {}, account_id: a })],
  ["routingPolicy.testCases.delete", "query", (c, a) => c.routingPolicy.testCases.delete("rtc_1", { account_id: a })],
  ["routingPolicy.testCases.run", "query", (c, a) => c.routingPolicy.testCases.run({ source: "draft", account_id: a })],
  ["paymentMethods.list", "query", (c, a) => c.paymentMethods.list({ account_id: a })],
  ["paymentMethods.create", "body", (c, a) => c.paymentMethods.create({ kind: "crypto", asset: "usdc", network: "solana", account_id: a })],
  ["paymentMethods.attach", "none", (c) => c.paymentMethods.attach("pm_1", { customer_id: "cus_1" })],
  ["paymentProviders.list", "query", (c, a) => c.paymentProviders.list({ account_id: a })],
  ["paymentProviders.retrieve", "query", (c, a) => c.paymentProviders.retrieve("pp_1", { account_id: a })],
  ["paymentProviderConfigs.list", "query", (c, a) => c.paymentProviderConfigs.list({ account_id: a })],
  [
    "paymentProviderConfigs.create",
    "query",
    (c, a) => c.paymentProviderConfigs.create({ account_id: a, provider_identifier: "iyzico", credentials: {}, allowed_capabilities: [] }),
  ],
  ["paymentProviderConfigs.update", "none", (c) => c.paymentProviderConfigs.update("ppc_1", { name: "n" })],
  ["paymentProviderConfigs.routing", "query", (c, a) => c.paymentProviderConfigs.routing("ppc_1", { account_id: a })],
  // Customers and catalog
  ["customers.create", "query", (c, a) => c.customers.create({ name: "A", account_id: a })],
  ["customers.list", "query", (c, a) => c.customers.list({ account_id: a })],
  ["customers.retrieve", "none", (c) => c.customers.retrieve("cus_1")],
  ["customers.update", "none", (c) => c.customers.update("cus_1", { name: "B" })],
  ["customers.delete", "none", (c) => c.customers.delete("cus_1")],
  ["customers.addresses.create", "none", (c) => c.customers.addresses.create("cus_1", { type: "BILLING", is_default: true, country: "TR" })],
  ["customers.credits.issue", "none", (c) => c.customers.credits.issue("cus_1", { currency: "TRY", amount: 100, reason: "MANUAL" })],
  ["customers.entitlements.active", "query", (c, a) => c.customers.entitlements.active("cus_1", { account_id: a })],
  ["customers.entitlements.grants.list", "query", (c, a) => c.customers.entitlements.grants.list("cus_1", { account_id: a })],
  [
    "customers.entitlements.grants.create",
    "query",
    (c, a) => c.customers.entitlements.grants.create("cus_1", { feature_id: "feat_1", value: { type: "boolean" }, account_id: a }),
  ],
  ["customers.entitlements.grants.revoke", "query", (c, a) => c.customers.entitlements.grants.revoke("cus_1", "eg_1", { account_id: a })],
  ["customers.entitlements.creditLedger.list", "query", (c, a) => c.customers.entitlements.creditLedger.list("cus_1", { account_id: a })],
  [
    "customers.entitlements.creditLedger.adjust",
    "query",
    (c, a) => c.customers.entitlements.creditLedger.adjust("cus_1", { feature: "f", amount: "5", reason: "support credit", idempotency_key: "k", account_id: a }),
  ],
  ["products.create", "body", (c, a) => c.products.create({ name: "P", account_id: a })],
  ["products.list", "query", (c, a) => c.products.list({ account_id: a })],
  ["products.retrieve", "none", (c) => c.products.retrieve("prod_1")],
  ["products.usage", "none", (c) => c.products.usage("prod_1")],
  ["products.update", "none", (c) => c.products.update("prod_1", { name: "N" })],
  ["products.updateStatus", "none", (c) => c.products.updateStatus("prod_1", { status: "inactive" })],
  ["products.delete", "none", (c) => c.products.delete("prod_1")],
  ["products.prices.list", "none", (c) => c.products.prices.list("prod_1")],
  ["products.prices.create", "none", (c) => c.products.prices.create("prod_1", { type: "one_time", currencies: usd })],
  ["products.prices.retrieve", "none", (c) => c.products.prices.retrieve("prod_1", "price_1")],
  ["products.prices.update", "none", (c) => c.products.prices.update("prod_1", "price_1", { name: "N" })],
  ["products.prices.updateStatus", "none", (c) => c.products.prices.updateStatus("prod_1", "price_1", { status: "inactive" })],
  ["products.prices.delete", "none", (c) => c.products.prices.delete("prod_1", "price_1")],
  ["products.features.list", "query", (c, a) => c.products.features.list("prod_1", { account_id: a })],
  ["products.features.set", "query", (c, a) => c.products.features.set("prod_1", "feat_1", { value: { type: "boolean" }, account_id: a })],
  ["products.features.remove", "query", (c, a) => c.products.features.remove("prod_1", "feat_1", { account_id: a })],
  ["prices.list", "query", (c, a) => c.prices.list({ account_id: a })],
  ["prices.retrieve", "none", (c) => c.prices.retrieve("price_1")],
  ["checkoutSessions.create", "query", (c, a) => c.checkoutSessions.create({ currency: "TRY", line_items: [{ price_id: "p" }], account_id: a })],
  ["checkoutSessions.list", "query", (c, a) => c.checkoutSessions.list({ account_id: a })],
  ["checkoutSessions.search", "query", (c, a) => c.checkoutSessions.search({ q: "x", account_id: a })],
  ["checkoutSessions.retrieve", "none", (c) => c.checkoutSessions.retrieve("cs_1")],
  ["checkoutSessions.update", "none", (c) => c.checkoutSessions.update("cs_1", { metadata: {} })],
  ["checkoutSessions.expire", "none", (c) => c.checkoutSessions.expire("cs_1")],
  ["paymentLinks.create", "query", (c, a) => c.paymentLinks.create({ name: "L", currency: "TRY", amount_mode: "FIXED", fixed_amount: "100", account_id: a })],
  ["paymentLinks.list", "query", (c, a) => c.paymentLinks.list({ account_id: a })],
  ["paymentLinks.update", "none", (c) => c.paymentLinks.update("pl_1", { name: "N" })],
  // Billing
  ["subscriptions.create", "query", (c, a) => c.subscriptions.create({ customer_id: "cus_1", currency: "TRY", items: [{ price_id: "p" }], account_id: a })],
  ["subscriptions.list", "query", (c, a) => c.subscriptions.list({ account_id: a })],
  ["subscriptions.retrieve", "none", (c) => c.subscriptions.retrieve("sub_1")],
  ["subscriptions.update", "none", (c) => c.subscriptions.update("sub_1", { subscription: { metadata: {} } })],
  ["subscriptions.cancel", "none", (c) => c.subscriptions.cancel("sub_1", { cancel: {} })],
  ["subscriptions.resume", "none", (c) => c.subscriptions.resume("sub_1")],
  ["subscriptions.extendTrial", "query", (c, a) => c.subscriptions.extendTrial("sub_1", { trial_end_at: "2026-02-01T00:00:00.000Z", account_id: a })],
  ["subscriptions.retryPayment", "query", (c, a) => c.subscriptions.retryPayment("sub_1", { account_id: a })],
  ["subscriptions.sendReminder", "query", (c, a) => c.subscriptions.sendReminder("sub_1", { account_id: a })],
  ["subscriptions.stats", "query", (c, a) => c.subscriptions.stats({ account_id: a })],
  ["subscriptions.changes.list", "none", (c) => c.subscriptions.changes.list("sub_1")],
  ["subscriptions.changes.schedule", "none", (c) => c.subscriptions.changes.schedule("sub_1", { change_type: "add_item", price_id: "p" })],
  ["subscriptions.changes.preview", "none", (c) => c.subscriptions.changes.preview("sub_1", { change_type: "add_item", price_id: "p" })],
  ["subscriptions.changes.cancel", "none", (c) => c.subscriptions.changes.cancel("sub_1", "sc_1")],
  ["invoices.create", "query", (c, a) => c.invoices.create({ customer_id: "cus_1", currency: "TRY", account_id: a })],
  ["invoices.list", "query", (c, a) => c.invoices.list({ account_id: a })],
  ["invoices.summary", "query", (c, a) => c.invoices.summary({ account_id: a })],
  ["invoices.retrieve", "none", (c) => c.invoices.retrieve("inv_1")],
  ["invoices.update", "none", (c) => c.invoices.update("inv_1", { invoice: { description: "d" } })],
  ["invoices.delete", "none", (c) => c.invoices.delete("inv_1")],
  ["invoices.finalize", "none", (c) => c.invoices.finalize("inv_1")],
  ["invoices.markPaid", "none", (c) => c.invoices.markPaid("inv_1")],
  ["invoices.markUncollectible", "none", (c) => c.invoices.markUncollectible("inv_1")],
  ["invoices.void", "none", (c) => c.invoices.void("inv_1")],
  ["invoices.pay", "query", (c, a) => c.invoices.pay("inv_1", { account_id: a })],
  ["invoices.lines.add", "none", (c) => c.invoices.lines.add("inv_1", { type: "custom", description: "x", amount: 1, currency: "TRY" })],
  ["invoices.lines.update", "none", (c) => c.invoices.lines.update("inv_1", "il_1", { line: { amount: 2 } })],
  ["invoices.lines.remove", "none", (c) => c.invoices.lines.remove("inv_1", "il_1")],
  ["billingSettings.retrieve", "query", (c, a) => c.billingSettings.retrieve({ account_id: a })],
  ["billingSettings.update", "query", (c, a) => c.billingSettings.update({ account_id: a })],
  ["features.create", "query", (c, a) => c.features.create({ lookup_key: "seats", name: "Seats", type: "capacity", account_id: a })],
  ["features.list", "query", (c, a) => c.features.list({ account_id: a })],
  ["features.retrieve", "query", (c, a) => c.features.retrieve("feat_1", { account_id: a })],
  ["features.update", "query", (c, a) => c.features.update("feat_1", { name: "N", account_id: a })],
  ["features.archive", "query", (c, a) => c.features.archive("feat_1", { account_id: a })],
  ["entitlements.check", "query", (c, a) => c.entitlements.check({ customer_id: "cus_1", lookup_key: "seats", account_id: a })],
  ["meters.create", "query", (c, a) => c.meters.create({ event_name: "api_call", display_name: "API calls", aggregation: "sum", account_id: a })],
  ["meters.list", "query", (c, a) => c.meters.list({ account_id: a })],
  ["meters.retrieve", "query", (c, a) => c.meters.retrieve("mtr_1", { account_id: a })],
  ["meters.update", "query", (c, a) => c.meters.update("mtr_1", { display_name: "N", account_id: a })],
  ["meters.deactivate", "query", (c, a) => c.meters.deactivate("mtr_1", { account_id: a })],
  ["meters.reactivate", "query", (c, a) => c.meters.reactivate("mtr_1", { account_id: a })],
  [
    "meters.eventSummaries",
    "query",
    (c, a) => c.meters.eventSummaries("mtr_1", { customer_id: "cus_1", start_time: "2026-01-01T00:00:00Z", end_time: "2026-02-01T00:00:00Z", account_id: a }),
  ],
  // Account
  ["account.retrieve", "none", (c) => c.account.retrieve("acc_1")],
  ["account.update", "none", (c) => c.account.update("acc_1", { name: "N" })],
  ["account.settings.retrieve", "none", (c) => c.account.settings.retrieve("acc_1")],
  ["account.activity.list", "none", (c) => c.account.activity.list("acc_1")],
  ["account.requirements.list", "none", (c) => c.account.requirements.list("acc_1")],
  ["account.requirements.retrieve", "none", (c) => c.account.requirements.retrieve("acc_1", "req_1")],
  ["account.requirements.submit", "none", (c) => c.account.requirements.submit("acc_1", "req_1")],
  ["webhooks.list", "query", (c, a) => c.webhooks.list({ account_id: a })],
  ["webhooks.create", "query", (c, a) => c.webhooks.create({ endpoint: "https://example.com/hook", enabled_events: ["payment.succeeded"], account_id: a })],
  ["webhooks.update", "none", (c) => c.webhooks.update("wh_1", { enabled_events: ["payment.failed"] })],
  ["webhooks.deliveries.list", "query", (c, a) => c.webhooks.deliveries.list({ account_id: a })],
  ["reports.paymentsSummary", "query", (c, a) => c.reports.paymentsSummary({ account_id: a })],
  ["reports.today", "query", (c, a) => c.reports.today({ account_id: a })],
  ["reports.export", "query", (c, a) => c.reports.export({ type: "payments", account_id: a })],
  ["search.query", "query", (c, a) => c.search.query("ada", { account_id: a })],
];

describe("account_id placement", () => {
  test.each(cases)("%s -> %s", async (_name, where, call) => {
    const mock = mockFetch(ok({ entries: [], has_more: false }));
    const client = new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch });
    await call(client, "acc_7");
    const sent = mock.calls[0]!;
    const inQuery = queryOf(sent.url).account_id;
    const inBody = (sent.body as { account_id?: string } | undefined)?.account_id;
    expect(inQuery).toBe(where === "query" ? "acc_7" : undefined);
    expect(inBody).toBe(where === "body" ? "acc_7" : undefined);
  });

  test("with an API key account_id can always be omitted", async () => {
    const calls: Array<() => Promise<unknown>> = [];
    const mock = mockFetch(ok({}));
    const c = new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch });
    calls.push(
      () => c.payments.create({ amount: 100 }),
      () => c.payments.list(),
      () => c.charges.list(),
      () => c.refunds.list(),
      () => c.routingPlans.list(),
      () => c.routingPolicy.retrieve(),
      () => c.routingPolicy.versions.list(),
      () => c.customers.create({ name: "A" }),
      () => c.customers.list(),
      () => c.products.create({ name: "P" }),
      () => c.products.list(),
      () => c.prices.list(),
      () => c.checkoutSessions.create({ currency: "TRY", line_items: [{ price_id: "p" }] }),
      () => c.checkoutSessions.list(),
    );
    for (const call of calls) await call();
    for (const sent of mock.calls) {
      expect(queryOf(sent.url).account_id).toBeUndefined();
      expect((sent.body as { account_id?: string } | undefined)?.account_id).toBeUndefined();
    }
  });

  test("checkoutSessions.search is the one list-like call that requires account_id", () => {
    const c = new HsrcpayClient({ apiKey: "sk_test_k", fetch: mockFetch(ok([])).fetch });
    expect(() => c.checkoutSessions.search({ q: "x" } as never)).toThrow("account_id");
  });
});
