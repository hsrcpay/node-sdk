/**
 * Contract tests of the payments group beyond the core payment calls: charges, refunds, transactions, routing plans,
 * routing policy and available methods. Requests the SDK emits must pass the backend schemas; backend-shaped
 * replies must pass both the backend DTO schemas and the SDK schemas.
 */
import { describe, expect, test } from "bun:test";
import {
  AvailablePaymentMethodsSchema,
  ChargeSchema,
  DisabledRoutingPolicySchema,
  HsrcpayClient,
  PaymentSchema,
  RefundSchema,
  RoutingExecutionStepSchema,
  RoutingPlanSchema,
  RoutingPolicySchema,
  RoutingPolicyVersionSchema,
  RoutingSimulationSchema,
  SavedRoutingPolicySchema,
  TransactionSchema,
  type RoutingSimulationSample,
  type SaveRoutingPolicyParams,
} from "../../src";
import { charge, payment, refund } from "../fixtures";
import * as fx from "../fixtures.payments";
import { mockFetch, ok, page, queryOf } from "../helpers";
import { ChargeDtoSchema, ChargeGetQuerySchema, ChargeListQuerySchema, PaymentDtoSchema, RefundDtoSchema } from "./backend-schemas";
import {
  AvailableMethodsDataSchema,
  RoutingPlanDtoSchema,
  RoutingPlanGetQuerySchema,
  RoutingPlanListQuerySchema,
  RoutingPolicyAccountQuerySchema,
  RoutingPolicyDisableDtoSchema,
  RoutingPolicyDtoSchema,
  RoutingPolicyListQuerySchema,
  RoutingPolicySaveBodySchema,
  RoutingPolicySaveDtoSchema,
  RoutingPolicySimulateBodySchema,
  RoutingPolicySimulationDtoSchema,
  RoutingPolicySummaryDtoSchema,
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
  test("payments with preferences and every next action", () => {
    for (const next_action of [null, ...Object.values(fx.nextActions)]) both(PaymentDtoSchema, PaymentSchema, payment({ next_action }));
    both(PaymentDtoSchema, PaymentSchema, payment({ status: "REQUIRES_REVIEW", preferences: { capture: "manual", card: { authentication: "off" }, configIds: ["ppc_1"] } }));
  });

  test("charges with attempt details and a crypto quote", () => {
    both(ChargeDtoSchema, ChargeSchema, charge({ attempt_details: fx.attemptDetails() }));
    both(ChargeDtoSchema, ChargeSchema, fx.cryptoCharge());
    for (const status of ["PROCESSING", "UNDERPAID", "OVERPAID"]) both(ChargeDtoSchema, ChargeSchema, charge({ status }));
  });

  test("a charge of the old shape fails on both sides", () => {
    const { provider_identifier: _p, method_key: _m, definition_hash: _d, ...stale } = charge();
    const old = { ...stale, payment_provider_id: "pp_1", payment_provider_method_id: "ppm_1", payment_provider_config_snapshot: null, secure_mode: false };
    expect(ChargeDtoSchema.safeParse(old).success).toBe(false);
    expect(ChargeSchema.safeParse(old).success).toBe(false);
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
    for (const step of fx.routingPlan().candidates) both(StoredExecutionStepSchema, RoutingExecutionStepSchema, step);
  });

  test("routing policy replies", () => {
    both(RoutingPolicyDtoSchema, RoutingPolicySchema, fx.routingPolicy());
    both(RoutingPolicySummaryDtoSchema, RoutingPolicyVersionSchema, fx.routingPolicyVersion());
    both(RoutingPolicySaveDtoSchema, SavedRoutingPolicySchema, fx.savedRoutingPolicy());
    both(RoutingPolicyDisableDtoSchema, DisabledRoutingPolicySchema, fx.disabledRoutingPolicy());
    both(RoutingPolicyDisableDtoSchema, DisabledRoutingPolicySchema, fx.disabledRoutingPolicy({ disabled: false, policy_id: null, version: null }));
    both(RoutingPolicySimulationDtoSchema, RoutingSimulationSchema, fx.routingSimulation());
    for (const step of fx.routingSimulation().steps) expect(StoredExecutionStepSchema.safeParse(step).success).toBe(true);
  });

  test("the uppercase routing origin of a plan is not the lowercase one of a simulation", () => {
    expect(RoutingSimulationSchema.safeParse(fx.routingSimulation({ routing_origin: "POLICY" })).success).toBe(false);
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

  const saves: SaveRoutingPolicyParams[] = [
    { rules: [] },
    { rules: [{ then: { configIds: ["ppc_1"], strategy: "ordered" } }] },
    { rules: [{ when: {}, then: { configIds: ["ppc_1", "ppc_2"], strategy: "cheapest" } }], layout: { nodes: [{ id: "n1" }] } },
    {
      rules: [
        {
          when: {
            methodKinds: ["card"],
            methodKeys: ["card:visa", "card:troy"],
            currencies: ["TRY", "USD"],
            amountMinor: { min: 0, max: "99999999999999999999" },
            cardNetworks: ["visa"],
            cardCountries: ["TR", "US"],
            issuers: ["Garanti"],
            binRanges: [{ from: "400000", to: "499999" }],
            installments: { min: 2, max: 12 },
            metadata: { tier: "gold" },
          },
          then: { configIds: ["ppc_1", "ppc_2"], strategy: "weighted", weights: { ppc_1: 0, ppc_2: 2.5 } },
        },
        { then: { configIds: ["ppc_3"], strategy: "ordered" } },
      ],
      account_id: "acc_1",
    },
  ];

  test.each(saves)("routingPolicy.save body accepted by the backend: %j", async (params) => {
    const { client, calls } = setup(ok(fx.savedRoutingPolicy()));
    await client.routingPolicy.save(params);
    expect(RoutingPolicySaveBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(RoutingPolicyAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
  });

  const samples: RoutingSimulationSample[] = [
    { amount_minor: 100, currency: "USD", method: { kind: "card", brand: "visa" } },
    {
      amount_minor: "15900",
      currency: "TRY",
      method: {
        kind: "card",
        brand: "troy",
        acceptance_networks: ["discover"],
        funding: "debit",
        country: null,
        issuer: null,
        bin: null,
        three_ds: "not_enrolled",
        issuer_requires_three_ds: null,
        token_source: "apple_pay",
        platform_holds_card_data: true,
      },
      customer_country: null,
      installments: 1,
      preferences: {
        method_kinds: ["card"],
        capture: "manual",
        card_authentication: "off",
        reuse: "merchant_initiated",
        channel: "mobile_app",
        config_ids: ["ppc_1"],
      },
      metadata: { a: "b" },
      seed: 4294967295,
    },
    { amount_minor: 0, currency: "EUR", method: { kind: "crypto", asset: "usdc", network: "solana" }, customer_country: "US" },
    { amount_minor: 1, currency: "GBP", method: { kind: "bank_transfer", method_key: "bank_transfer:eft" } },
  ];

  test.each(samples)("routingPolicy.simulate body accepted by the backend: %j", async (sample) => {
    const { client, calls } = setup(ok(fx.routingSimulation()));
    await client.routingPolicy.simulate({ sample, rules: [{ then: { configIds: ["ppc_1"], strategy: "ordered" } }] });
    await client.routingPolicy.simulate({ sample });
    expect(RoutingPolicySimulateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(RoutingPolicySimulateBodySchema.safeParse(calls[1]!.body).success).toBe(true);
  });
});

describe("routes and methods", () => {
  const routes: Array<[string, (c: HsrcpayClient) => Promise<unknown>, string, string]> = [
    ["transactions.retrieve", (c) => c.transactions.retrieve("pay_1"), "GET", "/v1/transactions/pay_1"],
    ["routingPlans.list", (c) => c.routingPlans.list(), "GET", "/v1/routing-plans"],
    ["routingPlans.retrieve", (c) => c.routingPlans.retrieve("rp_1"), "GET", "/v1/routing-plans/rp_1"],
    ["routingPolicy.retrieve", (c) => c.routingPolicy.retrieve(), "GET", "/v1/routing-policy"],
    ["routingPolicy.save", (c) => c.routingPolicy.save({ rules: [] }), "PUT", "/v1/routing-policy"],
    ["routingPolicy.disable", (c) => c.routingPolicy.disable(), "DELETE", "/v1/routing-policy"],
    [
      "routingPolicy.simulate",
      (c) => c.routingPolicy.simulate({ sample: { amount_minor: 1, currency: "USD", method: { kind: "card", brand: "visa" } } }),
      "POST",
      "/v1/routing-policy/simulate",
    ],
    ["routingPolicy.versions.list", (c) => c.routingPolicy.versions.list(), "GET", "/v1/routing-policy/versions"],
    ["routingPolicy.versions.retrieve", (c) => c.routingPolicy.versions.retrieve("rpol_1"), "GET", "/v1/routing-policy/versions/rpol_1"],
  ];

  test.each(routes)("%s", async (_name, call, method, path) => {
    const { client, calls } = setup(ok({}));
    await call(client);
    expect(calls[0]?.method).toBe(method);
    expect(new URL(calls[0]!.url).pathname).toBe(path);
  });
});
