import { describe, expect, test } from "bun:test";
import {
  HsrcpayApiError,
  HsrcpayBadRequestError,
  HsrcpayClient,
  HsrcpayPublicClient,
  HsrcpayResponseError,
  HsrcpayUnprocessableEntityError,
  HsrcpayValidationError,
  type Payment,
} from "../src";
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

  test("manual capture with installments is checked by the API, which names the parameter", async () => {
    const { client, calls } = setup(fail(400, "Installments need automatic capture", {}, { code: "validation_failed", param: "installments" }));
    const error = (await client.payments.create({ installments: 3, preferences: { capture: "manual" } }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayBadRequestError);
    expect(error.param).toBe("installments");
    expect(calls[0]?.body).toEqual({ installments: 3, preferences: { capture: "manual" } });
  });

  test("sends an automatic idempotency key", async () => {
    const { client, calls } = setup(ok(payment()));
    await client.payments.create({ amount: 2500 });
    expect(calls[0]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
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

  test("a false flag is sent as false; only an absent flag is left out", async () => {
    const { client, calls } = setup(ok(payment()));
    await client.payments.retrieve("pay_1", { include_charges: false, include_customer: true, include_events: undefined });
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1?include_charges=false&include_customer=true");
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
    expect(calls[0]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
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
    ["name", undefined],
    ["pan", undefined],
    ["month", undefined],
    ["year", undefined],
    ["pan", 4111111111111111],
    ["month", 12],
    ["cvv", 123],
    ["brand", "visa"],
  ])("rejects card %s = %p before sending", (field, value) => {
    const { client, calls } = setup(ok(confirmData()));
    invalid(() => client.payments.confirm("pay_1", { payment_method: { type: "card", data: { ...card, [field]: value } } }), "payment_method");
    expect(calls).toHaveLength(0);
  });

  test("parses the typed next action", async () => {
    const { client } = setup(ok(confirmData({ ok: false, paymentNextAction: fx.nextActions.pushTransfer })));
    const result = await client.payments.confirm("pay_1", { payment_method: { type: "crypto", data: { asset: "usdc", network: "solana" } } });
    const next = result.confirmResult.paymentNextAction as Payment["next_action"];
    expect(next?.type).toBe("push_transfer");
    if (next?.type === "push_transfer") expect(next.amount).toBe("25.000000");
  });

  test("the removed routing_strategy is refused, a hosted card cannot be saved", () => {
    const { client, calls } = setup(ok(confirmData()));
    invalid(() => client.payments.confirm("pay_1", { payment_method: { id: "pm_1" }, routing_strategy: {} } as never), "routing_strategy");
    invalid(() => client.payments.confirm("pay_1", { payment_method: { type: "card", hosted: true, save: true } } as never), "payment_method");
    expect(calls).toHaveLength(0);
  });

  test("confirms with a preparation, the picked installments and the drivers", async () => {
    const { client, calls } = setup(ok(confirmData({ ok: false, paymentNextAction: fx.nextActions.clientConfirm })));
    const result = await client.payments.confirm("pay_1", { preparation_id: "pprep_1", installments: 3, drivers: ["stripe"] });
    expect(calls[0]?.body).toEqual({ preparation_id: "pprep_1", installments: 3, drivers: ["stripe"] });
    const next = result.confirmResult.paymentNextAction as Payment["next_action"];
    if (next?.type !== "client_confirm") throw new Error("expected a client_confirm next action");
    expect(next).toMatchObject({ charge_id: "chg_1", driver: "stripe", public_key: "pk_test_stripe" });
  });

  // Exactly one of payment_method and preparation_id is the API's rule (400); the SDK sends what it is given.
  test("confirm without a method or a preparation is left to the API", async () => {
    const { client, calls } = setup(fail(400, "Send exactly one of payment_method and preparation_id"));
    await expect(client.payments.confirm("pay_1")).rejects.toBeInstanceOf(HsrcpayBadRequestError);
    expect(calls[0]?.body).toEqual({});
  });
});

describe("payments.prepare, preparations and continue", () => {
  test("prepare posts the card and the drivers with an idempotency key and parses the preparation", async () => {
    const { client, calls } = setup(ok(fx.paymentPreparation()));
    const preparation = await client.payments.prepare("pay_1", { payment_method: { type: "card", data: card }, drivers: ["stripe"] });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/prepare");
    expect(calls[0]?.body).toEqual({ payment_method: { type: "card", data: card }, drivers: ["stripe"] });
    expect(calls[0]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
    expect(preparation).toMatchObject({ id: "pprep_1", status: "open", options: { installments: [1, 3, 6] }, route_preview: { drivers: ["stripe"] } });
  });

  test("prepare takes a card only", () => {
    const { client, calls } = setup(ok(fx.paymentPreparation()));
    invalid(() => client.payments.prepare("pay_1", { payment_method: { id: "pm_1" } } as never), "payment_method");
    invalid(() => client.payments.prepare("pay_1", { payment_method: { type: "card", data: card }, drivers: ["paypal"] } as never), "drivers");
    expect(calls).toHaveLength(0);
  });

  test("preparations.retrieve reads one preparation", async () => {
    const { client, calls } = setup(ok(fx.paymentPreparation({ status: "expired" })));
    expect((await client.payments.preparations.retrieve("pay_1", "pprep_1")).status).toBe("expired");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/preparations/pprep_1");
    expect(() => client.payments.preparations.retrieve("pay_1", "")).toThrow("preparationId");
  });

  test("continue posts the charge and the provider return", async () => {
    const { client, calls } = setup(ok(confirmData()));
    const provider_return = { razorpay_payment_id: "pay_x", razorpay_order_id: "order_x", razorpay_signature: "sig" };
    await client.payments.continue("pay_1", { charge_id: "chg_1", provider_return });
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/continue");
    expect(calls[0]?.body).toEqual({ charge_id: "chg_1", provider_return });
    invalid(() => client.payments.continue("pay_1", {} as never), "charge_id");
  });
});

describe("payments.lookupCard", () => {
  test("posts the BIN, moves account_id to the query and parses the card facts", async () => {
    const { client, calls } = setup(ok(fx.cardLookup()));
    const lookup = await client.payments.lookupCard({ bin: "42424242", amount: 2500, currency: "TRY", drivers: ["stripe"], account_id: "acc_1" });
    expect(lookup).toMatchObject({ bin: "424242", card: { network: "visa", origin: "domestic" }, options: { installments: [2, 3] }, payable: true });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/card_lookup?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ bin: "42424242", amount: 2500, currency: "TRY", drivers: ["stripe"] });
    expect(calls[0]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
  });

  test("needs a BIN and an integer amount", () => {
    const { client, calls } = setup(ok(fx.cardLookup()));
    invalid(() => client.payments.lookupCard({ amount: 2500, currency: "TRY" } as never), "bin");
    invalid(() => client.payments.lookupCard({ bin: "424242", amount: "2500", currency: "TRY" } as never), "amount");
    expect(calls).toHaveLength(0);
  });

  test.each(["4111111111111111", "4111 1111 1111 1111", "41111"])("refuses %s as a BIN and keeps it out of the error", (bin) => {
    const { client, calls } = setup(ok(fx.cardLookup()));
    let thrown: unknown;
    try {
      client.payments.lookupCard({ bin, amount: 2500, currency: "TRY" });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(HsrcpayValidationError);
    const error = thrown as HsrcpayValidationError;
    expect(error.message).toContain("bin");
    for (const text of [error.message, String(error.stack), JSON.stringify(error), Bun.inspect(error)]) expect(text).not.toContain(bin);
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

  test("accept is retried on 503 with the same idempotency key", async () => {
    const { client, calls } = setup(fail(503, "down"), ok(payment({ status: "SUCCEEDED" })));
    expect((await client.payments.accept("pay_1", { idempotencyKey: "k" })).status).toBe("SUCCEEDED");
    expect(calls.map((c) => c.headers["Idempotency-Key"])).toEqual(["k", "k"]);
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

  test("confirm sends a hosted card and retries with the same key", async () => {
    const { client, calls } = publicSetup(fail(503, "down"), ok(confirmData()));
    await client.payments.confirm("pay_1", { payment_method: { type: "card", hosted: true } }, { idempotencyKey: "k1" });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.body).toEqual({ payment_method: { type: "card", hosted: true } });
    expect(calls[1]?.headers["Idempotency-Key"]).toBe("k1");
  });

  test("the public client does not expose the secret-key operations", () => {
    const { client } = publicSetup(ok(payment()));
    const surface = client.payments as unknown as Record<string, unknown>;
    for (const name of ["create", "list", "capture", "cancel", "refund", "accept", "preparations"]) expect(surface[name]).toBeUndefined();
  });

  test("prepare is open to a publishable key (merchant form mode)", async () => {
    const { client, calls } = publicSetup(ok(fx.paymentPreparation()));
    const preparation = await client.payments.prepare("pay_1", { payment_method: { type: "card", data: { pan: "4111111111111111", month: "12", year: "2030", cvv: "123", name: "Ada" } }, drivers: ["felix"] }, { idempotencyKey: "k1" });
    expect(preparation.risk.entry).toBe("checkout");
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/prepare");
    expect(calls[0]?.headers.Authorization).toBe("Bearer pk_test_k");
    expect(calls[0]?.headers["Idempotency-Key"]).toBe("k1");
  });

  test("continue is open to a publishable key", async () => {
    const { client, calls } = publicSetup(ok(confirmData()));
    await client.payments.continue("pay_1", { charge_id: "chg_1", drivers: [] });
    expect(calls[0]?.url).toBe("http://api.test/v1/payments/pay_1/continue");
    expect(calls[0]?.body).toEqual({ charge_id: "chg_1", drivers: [] });
    expect(calls[0]?.headers.Authorization).toBe("Bearer pk_test_k");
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
    expect(result.payment.routing_origin).toBe("AUTOPILOT");
    expect(result.payment.charges).toHaveLength(1);
    expect(result.payment_methods[0]?.method_key).toBe("card:visa");
    expect(result.payment_provider_configs[0]?.provider_identifier).toBe("iyzico");
    expect(result.payment_providers[0]?.identifier).toBe("iyzico");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/transactions/pay_1");
  });

  test("rejects an empty payment id before sending", () => {
    const { client, calls } = setup(ok(fx.transaction()));
    invalid(() => client.transactions.retrieve(""), "transactionId");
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

  test("retrieve gets one plan with its stored steps and metadata as sent", async () => {
    const fixture = fx.routingPlan({ routing_origin: "PINNED" });
    const { client, calls } = setup(ok(fixture));
    const plan = await client.routingPlans.retrieve("rp_1", { include_payment: true });
    expect(plan.routing_origin).toBe("PINNED");
    expect(plan.candidates).toEqual(fixture.candidates);
    expect(plan.metadata).toEqual(fixture.metadata);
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
  const document = fx.routingPolicyDocument();

  test("retrieve returns the active policy, the draft and its findings", async () => {
    const { client, calls } = setup(ok(fx.routingPolicyState()));
    const state = await client.routingPolicy.retrieve({ account_id: "acc_1" });
    expect(state.active?.version).toBe(3);
    expect(state.active?.document).toEqual(document);
    expect(state.draft?.version).toBeNull();
    expect(state.draft_validation?.warnings[0]?.code).toBe("catch_all_not_last");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy?account_id=acc_1");
  });

  test("retrieve on autopilot has no active policy", async () => {
    const { client } = setup(ok(fx.routingPolicyState({ active: null, draft: null, draft_validation: null })));
    const state = await client.routingPolicy.retrieve();
    expect(state.active).toBeNull();
    expect(state.draft).toBeNull();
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

  test("validate posts the document and returns the findings without storing anything", async () => {
    const { client, calls } = setup(ok({ errors: [fx.routingPolicyFinding({ code: "unknown_config", path: "rules[0].route.steps[1]" })], warnings: [] }));
    const result = await client.routingPolicy.validate({ document, account_id: "acc_1" });
    expect(result.errors[0]?.code).toBe("unknown_config");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/validate?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ document });
  });

  test("simulate posts the sample, the source and the outcomes", async () => {
    const { client, calls } = setup(ok(fx.routingSimulation()));
    const sample = fx.routingSample();
    const result = await client.routingPolicy.simulate({ sample, source: "draft", outcomes: ["soft_decline", "success"], account_id: "acc_1" });
    expect(result.matched_rule_id).toBe("rule_tr_cards");
    expect(result.steps[0]?.config_id).toBe("ppc_1");
    expect(result.rejected[0]?.config_id).toBe("ppc_3");
    expect(result.cascade.map((c) => c.decision)).toEqual(["next", "stop"]);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/simulate?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ sample, source: "draft", outcomes: ["soft_decline", "success"] });
  });

  test("simulate a document that is not stored, and a blocked route", async () => {
    const blocked = fx.routingSimulation({ policy_source: "document", route_kind: "block", blocked: { reason: "not offered" }, steps: [], cascade: [] });
    const { client, calls } = setup(ok(blocked));
    const sample = { amount_minor: 100, currency: "USD", method: { kind: "crypto", asset: "usdc", network: "solana" } };
    const result = await client.routingPolicy.simulate({ sample, source: "document", document });
    expect(result.blocked?.reason).toBe("not offered");
    expect(calls[0]?.body).toEqual({ sample, source: "document", document });
  });

  test("simulate refuses a missing source, an unknown outcome and more than 20 outcomes", () => {
    const { client, calls } = setup(ok(fx.routingSimulation()));
    const sample = fx.routingSample();
    invalid(() => client.routingPolicy.simulate({ sample } as never), "source");
    invalid(() => client.routingPolicy.simulate({ sample, source: "candidate" as never }), "source");
    invalid(() => client.routingPolicy.simulate({ sample, source: "draft", outcomes: ["timeout" as never] }), "outcomes");
    invalid(() => client.routingPolicy.simulate({ sample, source: "draft", outcomes: Array(21).fill("success") }), "outcomes");
    invalid(() => client.routingPolicy.simulate({ sample, source: "draft", rules: [] } as never), "rules");
    expect(calls).toHaveLength(0);
  });

  test("replay compares the rule hits of the active policy and the draft", async () => {
    const { client, calls } = setup(ok(fx.routingReplay()));
    const result = await client.routingPolicy.replay({ days: 7 });
    expect(result.changed).toBe(4);
    expect(result.draft_rule_hits.rule_new).toBe(4);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/replay");
    expect(calls[0]?.body).toEqual({ days: 7 });
    invalid(() => client.routingPolicy.replay({ days: 91 }), "days");
  });

  test("draft.save puts the document and the layout, account_id in the query", async () => {
    const { client, calls } = setup(ok(fx.routingPolicyDraft()));
    const layout = { rule_tr_cards: { x: 120, y: 40 } };
    const result = await client.routingPolicy.draft.save({ document, layout, account_id: "acc_1" });
    expect(result.draft.status).toBe("draft");
    expect(result.validation.warnings[0]?.code).toBe("catch_all_not_last");
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/draft?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ document, layout });
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test("draft.save can clear the layout", async () => {
    const { client, calls } = setup(ok(fx.routingPolicyDraft()));
    await client.routingPolicy.draft.save({ document, layout: null });
    expect(calls[0]?.body).toEqual({ document, layout: null });
  });

  test("draft.save is sent once by default", async () => {
    const { client, calls } = setup(fail(503, "down"), ok(fx.routingPolicyDraft()));
    await expect(client.routingPolicy.draft.save({ document })).rejects.toThrow("down");
    expect(calls).toHaveLength(1);
  });

  test("draft.save refuses a document that is not an object and a bad layout", () => {
    const { client, calls } = setup(ok(fx.routingPolicyDraft()));
    invalid(() => client.routingPolicy.draft.save({ document: [] as never }), "document");
    invalid(() => client.routingPolicy.draft.save({ document, layout: { a: { x: 1 } } as never }), "layout");
    invalid(() => client.routingPolicy.draft.save({ rules: [] } as never), "document");
    expect(calls).toHaveLength(0);
  });

  test("draft.discard, draft.diff and draft.publish", async () => {
    const { client, calls } = setup(ok(null), ok(fx.routingPolicyDiff()), ok(fx.routingPolicyPublished()));
    await client.routingPolicy.draft.discard({ account_id: "acc_1" });
    const diff = await client.routingPolicy.draft.diff();
    expect(diff.changed[0]?.fields).toEqual(["when", "route"]);
    const published = await client.routingPolicy.draft.publish({ document_hash: "sha256:def", acknowledge_failing_tests: true });
    expect(published.policy.version).toBe(4);
    expect(published.diff.added[0]?.id).toBe("rule_new");
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["DELETE", "http://api.test/v1/routing-policy/draft?account_id=acc_1"],
      ["GET", "http://api.test/v1/routing-policy/draft/diff"],
      ["POST", "http://api.test/v1/routing-policy/draft/publish"],
    ]);
    expect(calls[2]?.body).toEqual({ document_hash: "sha256:def", acknowledge_failing_tests: true });
    expect(calls[2]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
  });

  test("draft.publish requires the document hash", () => {
    const { client, calls } = setup(ok(fx.routingPolicyPublished()));
    invalid(() => client.routingPolicy.draft.publish({ document_hash: "" }), "document_hash");
    invalid(() => client.routingPolicy.draft.publish({} as never), "document_hash");
    expect(calls).toHaveLength(0);
  });

  test("a publish refused for failing tests surfaces the 422 code", async () => {
    const { client } = setup(fail(422, "Routing tests failed", {}, { code: "routing_policy_tests_failed" }));
    const error = (await client.routingPolicy.draft.publish({ document_hash: "h" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayUnprocessableEntityError);
    expect(error.errorCode).toBe("routing_policy_tests_failed");
  });

  test("versions.list pages the history", async () => {
    const { client, calls } = setup(page([fx.routingPolicyVersion(), fx.routingPolicyVersion({ id: "rpol_0", version: 2, status: "archived" })]));
    const result = await client.routingPolicy.versions.list({ account_id: "acc_1", page: 1, limit: 10 });
    expect(result.data.map((v) => v.status)).toEqual(["active", "archived"]);
    expect(pathOf(calls[0]!.url)).toBe("/v1/routing-policy/versions");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "1", limit: "10" });
  });

  test("versions.retrieve gets one version with its document", async () => {
    const { client, calls } = setup(ok(fx.routingPolicy({ status: "archived" })));
    const result = await client.routingPolicy.versions.retrieve("rpol/0", { account_id: "acc_1" });
    expect(result.status).toBe("archived");
    expect(result.document).toEqual(document);
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-policy/versions/rpol%2F0?account_id=acc_1");
    invalid(() => client.routingPolicy.versions.retrieve(""), "versionId");
  });

  test("versions.diff and versions.restore", async () => {
    const { client, calls } = setup(ok(fx.routingPolicyDiff({ base_version: 2 })), ok(fx.routingPolicyDraft()));
    expect((await client.routingPolicy.versions.diff("rpol_1")).base_version).toBe(2);
    expect((await client.routingPolicy.versions.restore("rpol_1", { account_id: "acc_1" })).draft.status).toBe("draft");
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["GET", "http://api.test/v1/routing-policy/versions/rpol_1/diff"],
      ["POST", "http://api.test/v1/routing-policy/versions/rpol_1/restore?account_id=acc_1"],
    ]);
    expect(calls[1]?.body).toBeUndefined();
  });

  test("testCases: list, create, update, delete and run", async () => {
    const { client, calls } = setup(ok([fx.routingTestCase()]), ok(fx.routingTestCase()), ok(fx.routingTestCase({ name: "renamed" })), ok(null), ok(fx.routingTestRun()));
    const sample = fx.routingSample();
    const expectation = { matched_rule_id: "rule_tr_cards", first_config_id: "ppc_1" };
    expect((await client.routingPolicy.testCases.list())[0]?.expect.first_config_id).toBe("ppc_1");
    await client.routingPolicy.testCases.create({ name: "TR card goes to iyzico", sample, expect: expectation, account_id: "acc_1" });
    expect((await client.routingPolicy.testCases.update("rtc_1", { name: "renamed", sample, expect: { blocked: false } })).name).toBe("renamed");
    await client.routingPolicy.testCases.delete("rtc_1");
    const run = await client.routingPolicy.testCases.run({ source: "draft" });
    expect(run.failed).toBe(1);
    expect(run.results[1]?.mismatches).toEqual(["matched_rule_id", "blocked"]);
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["GET", "http://api.test/v1/routing-policy/test-cases"],
      ["POST", "http://api.test/v1/routing-policy/test-cases?account_id=acc_1"],
      ["PUT", "http://api.test/v1/routing-policy/test-cases/rtc_1"],
      ["DELETE", "http://api.test/v1/routing-policy/test-cases/rtc_1"],
      ["POST", "http://api.test/v1/routing-policy/test-cases/run"],
    ]);
    expect(calls[1]?.body).toEqual({ name: "TR card goes to iyzico", sample, expect: expectation });
    expect(calls[4]?.body).toEqual({ source: "draft" });
  });

  test("testCases refuse a name over 80 characters and an unknown expectation key", () => {
    const { client, calls } = setup(ok(fx.routingTestCase()));
    const sample = fx.routingSample();
    invalid(() => client.routingPolicy.testCases.create({ name: "x".repeat(81), sample, expect: {} }), "name");
    invalid(() => client.routingPolicy.testCases.create({ name: "", sample, expect: {} }), "name");
    invalid(() => client.routingPolicy.testCases.create({ name: "a", sample, expect: { route_kind: "steps" } as never }), "expect");
    invalid(() => client.routingPolicy.testCases.run({ source: "document" as never }), "source");
    expect(calls).toHaveLength(0);
  });
});
