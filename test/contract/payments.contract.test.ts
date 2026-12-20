/**
 * Contract tests of the payments group beyond the core payment calls: charges, refunds, transactions, routing plans,
 * routing policy and available methods. Requests the SDK emits must pass the backend schemas; backend-shaped
 * replies must pass both the backend DTO schemas and the SDK schemas.
 */
import { describe, expect, test } from "bun:test";
import {
  AvailablePaymentMethodsSchema,
  HsrcpayClient,
  PaymentChargeSchema,
  PaymentPreparationSchema,
  PaymentSchema,
  RefundSchema,
  RoutingPlanSchema,
  RoutingPolicyDisableResultSchema,
  RoutingPolicyDraftDiffResultSchema,
  RoutingPolicyDraftDraftSchema,
  RoutingPolicyDraftPublishResultSchema,
  RoutingPolicyDraftSchema,
  RoutingPolicyReplayResultSchema,
  RoutingPolicySchema,
  RoutingPolicySimulateResultSchema,
  RoutingPolicyTestCaseSchema,
  RoutingPolicyVersionSchema,
  RoutingTestCaseSchema,
  TransactionSchema,
} from "../../src";
import { charge, payment, refund } from "../fixtures";
import * as fx from "../fixtures.payments";
import { mockFetch, ok, page, queryOf } from "../helpers";
import {
  ChargeDtoSchema,
  ChargeGetQuerySchema,
  ChargeListQuerySchema,
  PaymentDtoSchema,
  PaymentPreparationDtoSchema,
  RefundDtoSchema,
} from "./backend-schemas";
import {
  AvailableMethodsDataSchema,
  RoutingPlanDtoSchema,
  RoutingPlanGetQuerySchema,
  RoutingPlanListQuerySchema,
  RoutingPolicyAccountQuerySchema,
  RoutingPolicyDiffDtoSchema,
  RoutingPolicyDisableDtoSchema,
  RoutingPolicyDraftDtoSchema,
  RoutingPolicyDraftSaveBodySchema,
  RoutingPolicyDtoSchema,
  RoutingPolicyListQuerySchema,
  RoutingPolicyPublishBodySchema,
  RoutingPolicyPublishDtoSchema,
  RoutingPolicyReplayBodySchema,
  RoutingPolicyReplayDtoSchema,
  RoutingPolicySimulateBodySchema,
  RoutingPolicySimulationDtoSchema,
  RoutingPolicyStateDtoSchema,
  RoutingPolicySummaryDtoSchema,
  RoutingPolicyValidateBodySchema,
  RoutingTestCaseBodySchema,
  RoutingTestCaseDtoSchema,
  RoutingTestRunBodySchema,
  RoutingTestRunDtoSchema,
  StoredExecutionStepSchema,
  TransactionDtoSchema,
} from "./backend-schemas.payments";

const setup = (reply: Response = ok({})) => {
  const mock = mockFetch(reply);
  const client = new HsrcpayClient({ apiKey: "sk_test_x", baseUrl: "http://api.test", fetch: mock.fetch });
  return { client, calls: mock.calls };
};

const both = (backend: { safeParse: (v: unknown) => { success: boolean } }, sdk: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => {
  expect(backend.safeParse(value).success).toBe(true);
  expect(sdk.safeParse(value).success).toBe(true);
};

describe("response fixtures satisfy the backend DTOs and the SDK schemas", () => {
  test("payment preparations in every status and with unknown card facts", () => {
    for (const status of ["open", "used", "expired"]) both(PaymentPreparationDtoSchema, PaymentPreparationSchema, fx.paymentPreparation({ status }));
    both(PaymentPreparationDtoSchema, PaymentPreparationSchema, fx.paymentPreparation({ used_at: "2026-01-01T00:05:00.000Z", status: "used" }));
    both(
      PaymentPreparationDtoSchema,
      PaymentPreparationSchema,
      fx.paymentPreparation({
        source: "fields",
        card: { brand: null, network: null, funding: null, origin: null, issuer: null, issuer_country: null, bin: null, last4: null, exp_month: null, exp_year: null },
        risk: { card_country: null, ip_country: "TR", country_match: null, entry: "server", entry_origin: null },
        route_preview: { drivers: [], popup: true },
      }),
    );
  });

  test("payments with preferences and every next action", () => {
    for (const next_action of [null, ...Object.values(fx.nextActions)]) both(PaymentDtoSchema, PaymentSchema, payment({ next_action }));
    both(PaymentDtoSchema, PaymentSchema, payment({ status: "REQUIRES_REVIEW", preferences: { capture: "manual", card: { authentication: "off" }, configIds: ["ppc_1"] } }));
  });

  test("charges with attempt details and a crypto quote", () => {
    both(ChargeDtoSchema, PaymentChargeSchema, charge({ attempt_details: fx.attemptDetails() }));
    both(ChargeDtoSchema, PaymentChargeSchema, fx.cryptoCharge());
    for (const status of ["PROCESSING", "UNDERPAID", "OVERPAID"]) both(ChargeDtoSchema, PaymentChargeSchema, charge({ status }));
  });

  test("a charge of the old shape fails on both sides", () => {
    const { provider_identifier: _p, method_key: _m, definition_hash: _d, ...stale } = charge();
    const old = { ...stale, payment_provider_id: "pp_1", payment_provider_method_id: "ppm_1", payment_provider_config_snapshot: null, secure_mode: false };
    expect(ChargeDtoSchema.safeParse(old).success).toBe(false);
    expect(PaymentChargeSchema.safeParse(old).success).toBe(false);
  });

  test("refunds, plain and crypto", () => {
    both(RefundDtoSchema, RefundSchema, refund());
    both(
      RefundDtoSchema,
      RefundSchema,
      refund({ destination: { address: "So1", network: "solana", asset: "usdc" }, asset_amount: "5.1", rate: "1.00", provider_quote_id: "q", overpay_return: true }),
    );
  });

  test("available methods, transactions and routing plans", () => {
    both(AvailableMethodsDataSchema, AvailablePaymentMethodsSchema, fx.availableMethods());
    both(TransactionDtoSchema, TransactionSchema, fx.transaction());
    both(RoutingPlanDtoSchema, RoutingPlanSchema, fx.routingPlan({ charges: [charge()], payment: fx.routingPlanPayment() }));
    // The contract leaves the stored steps untyped (`candidates`); the backend still stores execution steps.
    for (const step of fx.routingPlan().candidates) expect(StoredExecutionStepSchema.safeParse(step).success).toBe(true);
  });

  test("routing policy replies", () => {
    both(RoutingPolicyStateDtoSchema, RoutingPolicySchema, fx.routingPolicyState());
    both(RoutingPolicyStateDtoSchema, RoutingPolicySchema, fx.routingPolicyState({ active: null, draft: null, draft_validation: null }));
    both(RoutingPolicyDtoSchema, RoutingPolicyDraftDraftSchema, fx.routingPolicy({ status: "archived" }));
    both(RoutingPolicyDraftDtoSchema, RoutingPolicyDraftSchema, fx.routingPolicyDraft());
    both(RoutingPolicyDiffDtoSchema, RoutingPolicyDraftDiffResultSchema, fx.routingPolicyDiff());
    both(RoutingPolicyPublishDtoSchema, RoutingPolicyDraftPublishResultSchema, fx.routingPolicyPublished());
    both(RoutingPolicySummaryDtoSchema, RoutingPolicyVersionSchema, fx.routingPolicyVersion());
    both(RoutingPolicyDisableDtoSchema, RoutingPolicyDisableResultSchema, fx.disabledRoutingPolicy());
    both(RoutingPolicyDisableDtoSchema, RoutingPolicyDisableResultSchema, fx.disabledRoutingPolicy({ disabled: false, policy_id: null, version: null }));
    both(RoutingPolicySimulationDtoSchema, RoutingPolicySimulateResultSchema, fx.routingSimulation());
    both(RoutingPolicyReplayDtoSchema, RoutingPolicyReplayResultSchema, fx.routingReplay());
    both(RoutingTestCaseDtoSchema, RoutingPolicyTestCaseSchema, fx.routingTestCase());
    both(RoutingTestRunDtoSchema, RoutingTestCaseSchema, fx.routingTestRun());
  });

  test("a policy of the old rules model fails on both sides", () => {
    const { document: _d, document_hash: _h, ...rest } = fx.routingPolicy();
    const old = { ...rest, rules: [{ when: {}, then: { configIds: ["ppc_1"], strategy: "ordered" } }] };
    expect(RoutingPolicyDtoSchema.safeParse(old).success).toBe(false);
    expect(RoutingPolicyDraftDraftSchema.safeParse(old).success).toBe(false);
  });

  test("the uppercase routing origin of a plan is not the lowercase one of a simulation", () => {
    expect(RoutingPolicySimulateResultSchema.safeParse(fx.routingSimulation({ routing_origin: "POLICY" })).success).toBe(false);
    expect(RoutingPlanSchema.safeParse(fx.routingPlan({ routing_origin: "policy" })).success).toBe(false);
  });
});

describe("request contracts", () => {
  test("charges queries", async () => {
    const { client, calls } = setup(page([charge()]));
    await client.charges.list({ account_id: "acc_1", page: 2, limit: 10 });
    await client.charges.retrieve("ch_1", { include_attempt_details: true });
    expect(ChargeListQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(ChargeGetQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
  });

  test("routing plan queries", async () => {
    const { client, calls } = setup(page([fx.routingPlan()]));
    await client.routingPlans.list({ account_id: "acc_1", page: 1, limit: 5, include_attempts: true, include_charges: true, include_payment: true });
    await client.routingPlans.retrieve("rp_1", { include_charges: true, include_payment: false });
    expect(RoutingPlanListQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(RoutingPlanGetQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
  });

  test("routing policy queries", async () => {
    const { client, calls } = setup(ok(null));
    await client.routingPolicy.retrieve({ account_id: "acc_1" });
    await client.routingPolicy.disable();
    await client.routingPolicy.versions.list({ account_id: "acc_1", page: 2, limit: 5 });
    await client.routingPolicy.versions.retrieve("rpol_1", { account_id: "acc_1" });
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
    expect(RoutingPolicyListQuerySchema.safeParse(queryOf(calls[2]!.url)).success).toBe(true);
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[3]!.url)).success).toBe(true);
  });

  const documents = [
    { rules: [], default_route: { kind: "autopilot", continue_on: [] } },
    fx.routingPolicyDocument(),
    { ...fx.routingPolicyDocument(), default_route: { kind: "block", reason: "closed" } },
  ];

  test.each(documents)("draft.save, validate and simulate of a document are accepted by the backend: %j", async (document) => {
    const { client, calls } = setup(ok({}));
    await client.routingPolicy.draft.save({ document, layout: { rule_tr_cards: { x: 1, y: 2 } }, account_id: "acc_1" });
    await client.routingPolicy.draft.save({ document, layout: null });
    await client.routingPolicy.validate({ document });
    await client.routingPolicy.simulate({ sample: fx.routingSample(), source: "document", document, outcomes: ["provider_error", "success"] });
    expect(RoutingPolicyDraftSaveBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(RoutingPolicyDraftSaveBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(RoutingPolicyValidateBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(RoutingPolicySimulateBodySchema.safeParse(calls[3]!.body).success).toBe(true);
  });

  const samples = [
    { amount_minor: 100, currency: "USD", method: { kind: "card", brand: "visa" } },
    fx.routingSample(),
    { amount_minor: 0, currency: "EUR", method: { kind: "crypto", asset: "usdc", network: "solana" }, customer_country: "US" },
    { amount_minor: 1, currency: "GBP", method: { kind: "bank_transfer", method_key: "bank_transfer:eft" } },
  ];

  test.each(samples)("simulate and test cases with sample %j are accepted by the backend", async (sample) => {
    const { client, calls } = setup(ok({}));
    await client.routingPolicy.simulate({ sample, source: "draft" });
    await client.routingPolicy.simulate({ sample, source: "active", outcomes: Array(20).fill("soft_decline") });
    await client.routingPolicy.testCases.create({ name: "case", sample, expect: { blocked: false } });
    await client.routingPolicy.testCases.update("rtc_1", { name: "case", sample, expect: { matched_rule_id: "rule_1", first_config_id: "ppc_1" } });
    expect(RoutingPolicySimulateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(RoutingPolicySimulateBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(RoutingTestCaseBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(RoutingTestCaseBodySchema.safeParse(calls[3]!.body).success).toBe(true);
  });

  test("publish, replay and test runs are accepted by the backend", async () => {
    const { client, calls } = setup(ok({}));
    await client.routingPolicy.draft.publish({ document_hash: "sha256:def" });
    await client.routingPolicy.draft.publish({ document_hash: "sha256:def", acknowledge_failing_tests: true, account_id: "acc_1" });
    await client.routingPolicy.replay();
    await client.routingPolicy.replay({ days: 90 });
    await client.routingPolicy.testCases.run({ source: "active" });
    expect(RoutingPolicyPublishBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(RoutingPolicyPublishBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
    expect(RoutingPolicyReplayBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(RoutingPolicyReplayBodySchema.safeParse(calls[3]!.body).success).toBe(true);
    expect(RoutingTestRunBodySchema.safeParse(calls[4]!.body).success).toBe(true);
  });
});

describe("routes and methods", () => {
  const routes: Array<[string, (c: HsrcpayClient) => Promise<unknown>, string, string]> = [
    ["transactions.retrieve", (c) => c.transactions.retrieve("pay_1"), "GET", "/v1/transactions/pay_1"],
    ["routingPlans.list", (c) => c.routingPlans.list(), "GET", "/v1/routing-plans"],
    ["routingPlans.retrieve", (c) => c.routingPlans.retrieve("rp_1"), "GET", "/v1/routing-plans/rp_1"],
    ["routingPolicy.retrieve", (c) => c.routingPolicy.retrieve(), "GET", "/v1/routing-policy"],
    ["routingPolicy.disable", (c) => c.routingPolicy.disable(), "DELETE", "/v1/routing-policy"],
    ["routingPolicy.validate", (c) => c.routingPolicy.validate({ document: {} }), "POST", "/v1/routing-policy/validate"],
    ["routingPolicy.simulate", (c) => c.routingPolicy.simulate({ sample: {}, source: "active" }), "POST", "/v1/routing-policy/simulate"],
    ["routingPolicy.replay", (c) => c.routingPolicy.replay(), "POST", "/v1/routing-policy/replay"],
    ["routingPolicy.draft.save", (c) => c.routingPolicy.draft.save({ document: {} }), "PUT", "/v1/routing-policy/draft"],
    ["routingPolicy.draft.discard", (c) => c.routingPolicy.draft.discard(), "DELETE", "/v1/routing-policy/draft"],
    ["routingPolicy.draft.diff", (c) => c.routingPolicy.draft.diff(), "GET", "/v1/routing-policy/draft/diff"],
    ["routingPolicy.draft.publish", (c) => c.routingPolicy.draft.publish({ document_hash: "h" }), "POST", "/v1/routing-policy/draft/publish"],
    ["routingPolicy.versions.list", (c) => c.routingPolicy.versions.list(), "GET", "/v1/routing-policy/versions"],
    ["routingPolicy.versions.retrieve", (c) => c.routingPolicy.versions.retrieve("rpol_1"), "GET", "/v1/routing-policy/versions/rpol_1"],
    ["routingPolicy.versions.diff", (c) => c.routingPolicy.versions.diff("rpol_1"), "GET", "/v1/routing-policy/versions/rpol_1/diff"],
    ["routingPolicy.versions.restore", (c) => c.routingPolicy.versions.restore("rpol_1"), "POST", "/v1/routing-policy/versions/rpol_1/restore"],
    ["routingPolicy.testCases.list", (c) => c.routingPolicy.testCases.list(), "GET", "/v1/routing-policy/test-cases"],
    ["routingPolicy.testCases.delete", (c) => c.routingPolicy.testCases.delete("rtc_1"), "DELETE", "/v1/routing-policy/test-cases/rtc_1"],
    ["routingPolicy.testCases.run", (c) => c.routingPolicy.testCases.run({ source: "draft" }), "POST", "/v1/routing-policy/test-cases/run"],
  ];

  test.each(routes)("%s", async (_name, call, method, path) => {
    const { client, calls } = setup(ok({}));
    await call(client);
    expect(calls[0]?.method).toBe(method);
    expect(new URL(calls[0]!.url).pathname).toBe(path);
  });
});
