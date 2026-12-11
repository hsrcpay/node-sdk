import { describe, expect, test } from "bun:test";
import { HsrcpayClient, HsrcpayPublicClient, HsrcpayResponseError, HsrcpayValidationError, RoutingExecutionStepSchema, RoutingPlanMetadataSchema } from "../src";
import { attempt, card, charge, confirmData, payment, refund, timelineEntry } from "./fixtures";
import * as fx from "./fixtures.payments";
import { fail, mockFetch, ok, page, queryOf, type Reply } from "./helpers";

/** Every reply is parsed with the SDK schemas, so these tests also check response parsing. */
const setup = (...replies: Reply[]) => {
  const mock = mockFetch(...replies);
  const client = new HsrcpayClient({
    apiKey: "sk_test_k",
    baseUrl: "http://api.test",
    fetch: mock.fetch,
    retryDelayMs: 1,
    validateResponses: true,
  });
  return { client, calls: mock.calls };
};

const pathOf = (url: string) => new URL(url).pathname;

const invalid = (run: () => unknown, fragment: string) => {
  let thrown: unknown;
  try {
    const result = run();
    if (result instanceof Promise) result.catch(() => undefined);
  } catch (e) {
    thrown = e;
  }
  expect(thrown).toBeInstanceOf(HsrcpayValidationError);
  expect((thrown as Error).message).toContain(fragment);
};

describe("payments.create", () => {
  test("posts the body and moves account_id to the query", async () => {
    const { client, calls } = setup(ok(payment(), 201));
    const result = await client.payments.create({ amount: 2500, currency: "TRY", account_id: "acc_1", metadata: { order: "1" } });
    expect(result.id).toBe("pay_1");
    expect(result.preferences.capture).toBe("automatic");
    expect(result.next_action).toBeNull();
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ amount: 2500, currency: "TRY", metadata: { order: "1" } });
  });

  test("works without parameters", async () => {
    const { client, calls } = setup(ok(payment()));
    await client.payments.create();
    expect(calls[0]?.url).toBe("http://api.test/v1/payments");
    expect(calls[0]?.body).toEqual({});
  });

  test("sends preferences with camelCase keys", async () => {
    const preferences = {
      capture: "manual" as const,
      card: { authentication: "required" as const },
      methodKinds: ["card" as const, "crypto" as const],
      reuse: "customer_initiated" as const,
      channel: "mobile_app" as const,
      configIds: ["ppc_1", "ppc_2"],
    };
    const { client, calls } = setup(ok(payment({ preferences })));
    const result = await client.payments.create({ amount: 2500, preferences });
    expect(calls[0]?.body).toEqual({ amount: 2500, preferences });
    expect(result.preferences.configIds).toEqual(["ppc_1", "ppc_2"]);
  });

  test("manual capture with installments is refused before any request", () => {
    const { client, calls } = setup(ok(payment()));
    invalid(() => client.payments.create({ installments: 3, preferences: { capture: "manual" } }), "capture");
    expect(calls).toHaveLength(0);
  });

  test("the removed auto_capture and secure_mode are refused", () => {
    const { client } = setup(ok(payment()));
    invalid(() => client.payments.create({ auto_capture: false } as never), "auto_capture");
    invalid(() => client.payments.create({ secure_mode: "auto" } as never), "secure_mode");
  });
});

describe("payments.retrieve and list", () => {
  test("retrieve sends include flags and encodes the id", async () => {
    const { client, calls } = setup(ok(payment()));
    await client.payments.retrieve("pay/1", { include_charges: true });
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay%2F1?include_charges=true");
  });

  test("a false flag is omitted: the API would read the string \"false\" as true", async () => {
    const { client, calls } = setup(ok(payment()));
    await client.payments.retrieve("pay_1", { include_charges: false, include_customer: true, include_payment_provider_details: false });
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1?include_customer=true");
  });

  test("parses expanded charges, routing plans and the next action", async () => {
    const sample = payment({
      status: "REQUIRES_ACTION",
      routing_origin: "PINNED",
      next_action: fx.nextActions.threeDsForm,
      charges: [charge({ attempt_details: fx.attemptDetails() }), fx.cryptoCharge({ id: "ch_2" })],
      latest_attempt: attempt({ customer_action: "three_ds", decline_class: "authentication_required", retryable: true }),
      routing_plans: [fx.routingPlan()],
    });
    const { client } = setup(ok(sample));
    const result = await client.payments.retrieve("pay_1", { include_charges: true, include_routing_plans: true });
    expect(result.next_action).toEqual(fx.nextActions.threeDsForm);
    expect(result.charges?.[1]?.quote?.received_amount).toBe("20.000000");
    expect(result.charges?.[0]?.attempt_details?.authorizations[0]?.status).toBe("AUTHORIZED");
    expect(result.routing_plans?.[0]?.routing_origin).toBe("POLICY");
  });

  test.each(Object.values(fx.nextActions))("parses next action %j", async (next_action) => {
    const { client } = setup(ok(payment({ status: "REQUIRES_ACTION", next_action })));
    expect((await client.payments.retrieve("pay_1")).next_action).toEqual(next_action);
  });

  test("rejects an empty id before any request", () => {
    const { client, calls } = setup(ok(payment()));
    expect(() => client.payments.retrieve("")).toThrow("paymentId");
    expect(calls).toHaveLength(0);
  });

  test("list returns the pagination envelope and skips undefined filters", async () => {
    const { client, calls } = setup(page([payment({ status: "REQUIRES_REVIEW" })], { total: 41, pages: 5 }));
    const result = await client.payments.list({ customer_id: "cus_1", limit: 10, product_id: undefined });
    expect(result).toMatchObject({ total: 41, page: 1, limit: 10, pages: 5 });
    expect(result.data.map((p) => p.status)).toEqual(["REQUIRES_REVIEW"]);
    expect(pathOf(calls[0]!.url)).toBe("/v1/payments");
    expect(queryOf(calls[0]!.url)).toEqual({ customer_id: "cus_1", limit: "10" });
  });
});

describe("payments.confirm", () => {
  test("posts the method and the preference override and forwards the idempotency key", async () => {
    const { client, calls } = setup(ok(confirmData()));
    const result = await client.payments.confirm(
      "pay_1",
      { payment_method: { type: "card", data: card }, preferences: { configIds: ["ppc_1"], card: { authentication: "off" } } },
      { idempotencyKey: "order-1" },
    );
    expect(result.payment.status).toBe("SUCCEEDED");
    expect(result.confirmResult.ok).toBe(true);
    expect(result.confirmResult.latest_attempt?.customer_action).toBe("none");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/confirm");
    expect(calls[0]?.headers["Idempotency-Key"]).toBe("order-1");
    expect(calls[0]?.body).toEqual({
      payment_method: { type: "card", data: card },
      preferences: { configIds: ["ppc_1"], card: { authentication: "off" } },
    });
  });

  test.each([
    { id: "pm_1" },
    { type: "card" as const, hosted: true as const },
    { type: "wallet" as const, data: { brand: "cash_app_pay" as const, cashtag: "$ada" } },
    { type: "crypto" as const, data: { asset: "usdc", network: "solana", refund_address: "So1" }, save: true },
  ])("sends payment method %j as given", async (payment_method) => {
    const { client, calls } = setup(ok(confirmData()));
    await client.payments.confirm("pay_1", { payment_method });
    expect(calls[0]?.body).toEqual({ payment_method });
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test.each([
    { ...card, cvv: undefined },
    { ...card, cvv: "" },
    { ...card, cvv: "1234" },
    { ...card, pan: "4111 1111-1111 1111", month: "7", year: "30" },
    { ...card, pan: "411111111111", month: "09" },
  ])("accepts card data %j", async (data) => {
    const { client, calls } = setup(ok(confirmData()));
    await client.payments.confirm("pay_1", { payment_method: { type: "card", data } });
    expect(calls).toHaveLength(1);
  });

  test.each([
    ["pan", ""],
    ["pan", "4111"],
    ["pan", "4111abcd11111111"],
    ["pan", "4".repeat(20)],
    ["month", "0"],
    ["month", "13"],
    ["year", "abc"],
    ["year", "203"],
    ["cvv", "12"],
    ["cvv", "12a"],
    ["cvv", "12345"],
  ])("rejects card %s = %p before sending", (field, value) => {
    const { client, calls } = setup(ok(confirmData()));
    invalid(() => client.payments.confirm("pay_1", { payment_method: { type: "card", data: { ...card, [field]: value } } }), "payment_method");
    expect(calls).toHaveLength(0);
  });

  test("parses the typed next action", async () => {
    const { client } = setup(ok(confirmData({ ok: false, paymentNextAction: fx.nextActions.pushTransfer })));
    const result = await client.payments.confirm("pay_1", { payment_method: { type: "crypto", data: { asset: "usdc", network: "solana" } } });
    const next = result.confirmResult.paymentNextAction;
    expect(next?.type).toBe("push_transfer");
    if (next?.type === "push_transfer") expect(next.amount).toBe("25.000000");
  });

  test("the removed routing_strategy is refused, a hosted card cannot be saved", () => {
    const { client, calls } = setup(ok(confirmData()));
    invalid(() => client.payments.confirm("pay_1", { payment_method: { id: "pm_1" }, routing_strategy: {} } as never), "routing_strategy");
    invalid(() => client.payments.confirm("pay_1", { payment_method: { type: "card", hosted: true, save: true } } as never), "payment_method");
    expect(calls).toHaveLength(0);
  });
});

describe("payments capture, cancel, refund, accept, methods, timeline", () => {
  test("capture posts without a body", async () => {
    const { client, calls } = setup(ok(payment({ status: "SUCCEEDED" })));
    await client.payments.capture("pay_1");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/capture");
    expect(calls[0]?.body).toBeUndefined();
  });

  test("cancel posts to the cancel route", async () => {
    const { client, calls } = setup(ok(payment({ status: "CANCELED" })));
    const result = await client.payments.cancel("pay_1");
    expect(result.status).toBe("CANCELED");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/cancel");
  });

  test("refund sends the reason, defaulting to an empty body", async () => {
    const { client, calls } = setup(ok(payment({ status: "REFUNDED" })));
    await client.payments.refund("pay_1", { reason: "CUSTOMER_REQUEST", reason_other: "late" });
    await client.payments.refund("pay_1");
    expect(calls[0]?.body).toEqual({ reason: "CUSTOMER_REQUEST", reason_other: "late" });
    expect(calls[1]?.body).toEqual({});
  });

  test("a crypto refund sends the destination and overpay_return", async () => {
    const { client, calls } = setup(ok(payment({ status: "SUCCEEDED" })));
    const destination = { address: "So1", network: "solana", asset: "usdc", memo: "7" };
    await client.payments.refund("pay_1", { destination, overpay_return: true });
    expect(calls[0]?.body).toEqual({ destination, overpay_return: true });
  });

  test("accept posts without a body and returns the payment", async () => {
    const { client, calls } = setup(ok(payment({ status: "SUCCEEDED" })));
    const result = await client.payments.accept("pay_1");
    expect(result.status).toBe("SUCCEEDED");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/accept");
    expect(calls[0]?.body).toBeUndefined();
  });

  test("accept is not retried on 503", async () => {
    const { client, calls } = setup(fail(503, "down"), ok(payment()));
    await expect(client.payments.accept("pay_1", { idempotencyKey: "k" })).rejects.toThrow("down");
    expect(calls).toHaveLength(1);
  });

  test("methods lists the available methods", async () => {
    const { client, calls } = setup(ok(fx.availableMethods()));
    const result = await client.payments.methods("pay_1");
    expect(result.methods.map((m) => m.method_key)).toEqual(["card:visa", "wallet:cash_app_pay"]);
    expect(result.methods[1]?.customer_countries).toEqual(["US"]);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/methods");
  });

  test("timeline passes the cursor", async () => {
    const { client, calls } = setup(ok({ entries: [timelineEntry()], has_more: false }));
    const timeline = await client.payments.timeline("pay_1", { limit: 20, starting_after: "evt_1" });
    expect(timeline.entries[0]?.id).toBe("evt_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/timeline?limit=20&starting_after=evt_1");
  });

  test.each([
    ["accept", (c: HsrcpayClient, id: string) => c.payments.accept(id)],
    ["methods", (c: HsrcpayClient, id: string) => c.payments.methods(id)],
  ])("%s rejects an empty id", (_name, run) => {
    const { client, calls } = setup(ok(payment()));
    expect(() => run(client, " ")).toThrow("paymentId");
    expect(calls).toHaveLength(0);
  });
});

describe("public payments", () => {
  const publicSetup = (...replies: Reply[]) => {
    const mock = mockFetch(...replies);
    const client = new HsrcpayPublicClient({ publishableKey: "pk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, validateResponses: true });
    return { client, calls: mock.calls };
  };

  test("methods is open to a publishable key", async () => {
    const { client, calls } = publicSetup(ok(fx.availableMethods()));
    const result = await client.payments.methods("pay_1");
    expect(result.methods).toHaveLength(2);
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/methods");
    expect(calls[0]?.headers.Authorization).toBe("Bearer pk_test_k");
  });

  test("confirm sends a hosted card and retries only with a key", async () => {
    const { client, calls } = publicSetup(fail(503, "down"), ok(confirmData()));
    await client.payments.confirm("pay_1", { payment_method: { type: "card", hosted: true } }, { idempotencyKey: "k1" });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.body).toEqual({ payment_method: { type: "card", hosted: true } });
  });

  test("retrieve and timeline", async () => {
    const { client, calls } = publicSetup(ok(payment()), ok({ entries: [], has_more: false }));
    expect((await client.payments.retrieve("pay_1")).id).toBe("pay_1");
    await client.payments.timeline("pay_1", { limit: 5 });
    expect(calls.map((c) => c.url)).toEqual(["http://api.test/v1/payments/pay_1", "http://api.test/v1/payments/pay_1/timeline?limit=5"]);
  });
});

describe("charges", () => {
  test("retrieve sends include_attempt_details and parses the attempt records", async () => {
    const { client, calls } = setup(ok(charge({ attempt_details: fx.attemptDetails() })));
    const result = await client.charges.retrieve("ch_1", { include_attempt_details: true });
    expect(result.method_key).toBe("card:visa");
    expect(result.attempt_details?.captures[0]?.authorization_id).toBe("auth_1");
    expect(result.attempt_details?.three_ds_challenges[0]?.status).toBe("AUTHENTICATED");
    expect(calls[0]?.url).toBe("http://api.test/v1/charges/ch_1?include_attempt_details=true");
  });

  test("list sends the account and the page", async () => {
    const { client, calls } = setup(page([charge(), fx.cryptoCharge({ id: "ch_2" })]));
    const result = await client.charges.list({ account_id: "acc_1", page: 2, limit: 5 });
    expect(result.data[1]?.status).toBe("UNDERPAID");
    expect(pathOf(calls[0]!.url)).toBe("/v1/charges");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "2", limit: "5" });
  });

  test("a charge without the current fields is a drift", async () => {
    const { method_key: _m, ...stale } = charge();
    const { client } = setup(ok(stale));
    await expect(client.charges.retrieve("ch_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("refunds", () => {
  test("retrieve parses the crypto fields", async () => {
    const crypto = refund({ destination: { address: "So1", network: "solana" }, asset_amount: "5.0", rate: "1.00", provider_quote_id: "q_1", overpay_return: true });
    const { client, calls } = setup(ok(crypto));
    const result = await client.refunds.retrieve("ref_1");
    expect(result.destination?.network).toBe("solana");
    expect(result.overpay_return).toBe(true);
    expect(calls[0]?.url).toBe("http://api.test/v1/refunds/ref_1");
  });

  test("list filters by payment and charge", async () => {
    const { client, calls } = setup(page([refund()]));
    await client.refunds.list({ account_id: "acc_1", payment_id: "pay_1", charge_id: "ch_1", page: 1, limit: 5 });
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", payment_id: "pay_1", charge_id: "ch_1", page: "1", limit: "5" });
  });
});

describe("transactions", () => {
  test("retrieve gets the payment context by payment id", async () => {
    const { client, calls } = setup(ok(fx.transaction()));
    const result = await client.transactions.retrieve("pay_1");
    expect(result.payment.preferences.capture).toBe("automatic");
    expect(result.payment_methods[0]?.method_key).toBe("card:visa");
    expect(result.payment_provider_configs[0]?.provider_identifier).toBe("iyzico");
    expect(result.payment_providers[0]?.identifier).toBe("iyzico");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/transactions/pay_1");
  });

  test("rejects an empty payment id before sending", () => {
    const { client, calls } = setup(ok(fx.transaction()));
    invalid(() => client.transactions.retrieve(""), "paymentId");
    expect(calls).toHaveLength(0);
  });

  test("rejects a drifted transaction response", async () => {
    const { client } = setup(ok(fx.transaction({ payment: payment({ status: "BOGUS" }) })));
    await expect(client.transactions.retrieve("pay_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("routing plans", () => {
  test("list passes the include flags and the account", async () => {
    const { client, calls } = setup(page([fx.routingPlan({ charges: [charge()], payment: fx.routingPlanPayment() })], { total: 1 }));
    const result = await client.routingPlans.list({
      account_id: "acc_1",
      page: 1,
      limit: 20,
      include_attempts: true,
      include_charges: true,
      include_payment: true,
    });
    expect(result.data[0]?.charges?.[0]?.id).toBe("ch_1");
    expect(result.data[0]?.payment?.routing_origin).toBe("POLICY");
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/routing-plans");
    expect(queryOf(calls[0]!.url)).toEqual({
      account_id: "acc_1",
      page: "1",
      limit: "20",
      include_attempts: "true",
      include_charges: "true",
      include_payment: "true",
    });
  });

  test("retrieve gets one plan; the steps and metadata parse with the exported schemas", async () => {
    const { client, calls } = setup(ok(fx.routingPlan({ routing_origin: "PINNED" })));
    const plan = await client.routingPlans.retrieve("rp_1", { include_payment: true });
    expect(plan.routing_origin).toBe("PINNED");
    const steps = RoutingExecutionStepSchema.array().parse(plan.candidates);
    expect(steps[1]?.preconditions).toEqual(["after_three_ds_unavailable"]);
    expect(RoutingPlanMetadataSchema.parse(plan.metadata).rejected[0]?.reason).toBe("currency_unsupported");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-plans/rp_1?include_payment=true");
  });

  test("rejects a non-boolean flag and unknown keys", () => {
    const { client, calls } = setup(ok(fx.routingPlan()));
    invalid(() => client.routingPlans.list({ include_charges: "yes" } as never), "include_charges");
    invalid(() => client.routingPlans.retrieve("rp_1", { page: 1 } as never), "page");
    invalid(() => client.routingPlans.retrieve("rp_1", { account_id: "acc_1" } as never), "account_id");
    expect(calls).toHaveLength(0);
  });

  test("an old routing origin is a drift", async () => {
    const { client } = setup(ok(fx.routingPlan({ routing_origin: "MERCHANT_DIRECT" })));
    await expect(client.routingPlans.retrieve("rp_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("routing policy", () => {
  const rules = [
    {
      when: { methodKinds: ["card" as const], currencies: ["TRY" as const], amountMinor: { min: 1000, max: "500000" }, cardCountries: ["TR" as const] },
      then: { configIds: ["ppc_1", "ppc_2"], strategy: "weighted" as const, weights: { ppc_1: 70, ppc_2: 30 } },
    },
    { then: { configIds: ["ppc_3"], strategy: "ordered" as const } },
  ];

  test("retrieve returns the active policy", async () => {
    const { client, calls } = setup(ok(fx.routingPolicy()));
    const policy = await client.routingPolicy.retrieve({ account_id: "acc_1" });
    expect(policy?.rules[0]?.then.strategy).toBe("weighted");
    expect(policy?.rules[0]?.when.amountMinor?.min).toBe("1000");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy?account_id=acc_1");
  });

  test("retrieve returns null on autopilot", async () => {
    const { client } = setup(ok(null));
    expect(await client.routingPolicy.retrieve()).toBeNull();
  });

  test("save puts the rules and the layout, account_id in the query", async () => {
    const { client, calls } = setup(ok(fx.savedRoutingPolicy()));
    const result = await client.routingPolicy.save({ rules, layout: { nodes: [] }, account_id: "acc_1" });
    expect(result.policy.version).toBe(3);
    expect(result.warnings[0]?.code).toBe("catch_all_not_last");
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ rules, layout: { nodes: [] } });
  });

  test("save is sent once by default: every PUT writes a new version", async () => {
    const { client, calls } = setup(fail(503, "down"), ok(fx.savedRoutingPolicy()));
    await expect(client.routingPolicy.save({ rules })).rejects.toThrow("down");
    expect(calls).toHaveLength(1);
  });

  test("save retries when the caller asks for it", async () => {
    const { client, calls } = setup(fail(503, "down"), ok(fx.savedRoutingPolicy()));
    await client.routingPolicy.save({ rules }, { maxRetries: 1 });
    expect(calls).toHaveLength(2);
  });

  test("save refuses rules the API would reject", () => {
    const { client, calls } = setup(ok(fx.savedRoutingPolicy()));
    invalid(() => client.routingPolicy.save({ rules: [{ then: { configIds: [], strategy: "ordered" } }] }), "configIds");
    invalid(() => client.routingPolicy.save({ rules: [{ then: { configIds: ["a"], strategy: "random" as never } }] }), "strategy");
    invalid(() => client.routingPolicy.save({ rules: [{ when: { amountMinor: { min: -1 } }, then: { configIds: ["a"], strategy: "ordered" } }] }), "amountMinor");
    invalid(() => client.routingPolicy.save({ rules: [{ when: { method_kinds: ["card"] } as never, then: { configIds: ["a"], strategy: "ordered" } }] }), "method_kinds");
    invalid(() => client.routingPolicy.save({ rules: [{ then: { configIds: ["a"], strategy: "weighted", weights: { a: -1 } } }] }), "weights");
    expect(calls).toHaveLength(0);
  });

  test("disable deletes and reports what was archived", async () => {
    const { client, calls } = setup(ok(fx.disabledRoutingPolicy()), ok(fx.disabledRoutingPolicy({ disabled: false, policy_id: null, version: null })));
    expect((await client.routingPolicy.disable()).policy_id).toBe("rpol_1");
    expect((await client.routingPolicy.disable({ account_id: "acc_1" })).version).toBeNull();
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["DELETE", "http://api.test/v1/routing-policy"],
      ["DELETE", "http://api.test/v1/routing-policy?account_id=acc_1"],
    ]);
  });

  test("simulate posts the sample and candidate rules", async () => {
    const { client, calls } = setup(ok(fx.routingSimulation()));
    const sample = {
      amount_minor: "15900",
      currency: "TRY" as const,
      method: { kind: "card" as const, brand: "troy" as const, acceptance_networks: ["discover" as const], country: "TR" as const, bin: "979200", three_ds: "enrolled" as const },
      customer_country: "TR" as const,
      installments: 3,
      preferences: { card_authentication: "automatic" as const, config_ids: ["ppc_1"] },
      metadata: { channel: "web" },
      seed: 42,
    };
    const result = await client.routingPolicy.simulate({ sample, rules, account_id: "acc_1" });
    expect(result.routing_origin).toBe("policy");
    expect(result.steps[0]?.configId).toBe("ppc_1");
    expect(result.rejected[0]?.configId).toBe("ppc_3");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/simulate?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ sample, rules });
  });

  test("simulate takes crypto and method-key samples", async () => {
    const { client, calls } = setup(ok(fx.routingSimulation({ policy_source: "active", routing_origin: "autopilot" })));
    await client.routingPolicy.simulate({ sample: { amount_minor: 100, currency: "USD", method: { kind: "crypto", asset: "usdc", network: "solana" } } });
    await client.routingPolicy.simulate({ sample: { amount_minor: 100, currency: "USD", method: { kind: "wallet", method_key: "wallet:cash_app_pay" } } });
    expect(calls[1]?.body).toEqual({ sample: { amount_minor: 100, currency: "USD", method: { kind: "wallet", method_key: "wallet:cash_app_pay" } } });
  });

  test("simulate refuses a bad sample", () => {
    const { client, calls } = setup(ok(fx.routingSimulation()));
    const base = { amount_minor: 100, currency: "USD" as const };
    invalid(() => client.routingPolicy.simulate({ sample: { ...base, method: { kind: "card", brand: "visa", bin: "41x" } } }), "bin");
    invalid(() => client.routingPolicy.simulate({ sample: { ...base, method: { kind: "crypto", asset: "USDC", network: "solana" } } }), "asset");
    invalid(() => client.routingPolicy.simulate({ sample: { ...base, method: { kind: "card", brand: "visa" }, seed: 2 ** 32 } }), "seed");
    invalid(() => client.routingPolicy.simulate({ sample: { ...base, method: { kind: "card", brand: "visa" }, amountMinor: 1 } as never }), "amountMinor");
    expect(calls).toHaveLength(0);
  });

  test("versions.list pages the history", async () => {
    const { client, calls } = setup(page([fx.routingPolicyVersion(), fx.routingPolicyVersion({ id: "rpol_0", version: 2, status: "archived" })]));
    const result = await client.routingPolicy.versions.list({ account_id: "acc_1", page: 1, limit: 10 });
    expect(result.data.map((v) => v.status)).toEqual(["active", "archived"]);
    expect(pathOf(calls[0]!.url)).toBe("/v1/routing-policy/versions");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "1", limit: "10" });
  });

  test("versions.retrieve gets one version with its rules", async () => {
    const { client, calls } = setup(ok(fx.routingPolicy({ status: "archived" })));
    const result = await client.routingPolicy.versions.retrieve("rpol/0", { account_id: "acc_1" });
    expect(result.status).toBe("archived");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/versions/rpol%2F0?account_id=acc_1");
    invalid(() => client.routingPolicy.versions.retrieve(""), "versionId");
  });
});
