/** Client-side validation: bad input must fail before any request is sent. */
import { describe, expect, test } from "bun:test";
import { HsrcpayClient, HsrcpayValidationError } from "../src";
import { card } from "./fixtures";
import { mockFetch, ok } from "./helpers";

const setup = () => {
  const mock = mockFetch(ok({}));
  return { client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch }), calls: mock.calls };
};

const expectInvalid = (run: (c: HsrcpayClient) => unknown, fragment?: string) => {
  const { client, calls } = setup();
  let thrown: unknown;
  try {
    const result = run(client);
    if (result instanceof Promise) result.catch(() => undefined);
  } catch (e) {
    thrown = e;
  }
  expect(thrown).toBeInstanceOf(HsrcpayValidationError);
  if (fragment) expect((thrown as Error).message).toContain(fragment);
  expect(calls).toHaveLength(0);
};

describe("payments.create params", () => {
  test.each([
    [{ amount: 9 }, "amount"],
    [{ amount: 0 }, "amount"],
    [{ amount: -100 }, "amount"],
    [{ amount: 10.5 }, "amount"],
    [{ amount: "100" }, "amount"],
    [{ amount: Number.NaN }, "amount"],
    [{ currency: "XYZ" }, "currency"],
    [{ currency: "try" }, "currency"],
    [{ installments: 0 }, "installments"],
    [{ installments: 65 }, "installments"],
    [{ installments: 1.5 }, "installments"],
    [{ preferences: { capture: "later" } }, "capture"],
    [{ preferences: { card: { authentication: "maybe" } } }, "authentication"],
    [{ preferences: { methodKinds: [] } }, "methodKinds"],
    [{ preferences: { methodKinds: ["bnpl"] } }, "methodKinds"],
    [{ preferences: { configIds: [] } }, "configIds"],
    [{ preferences: { channel: "tv" } }, "channel"],
    [{ preferences: { config_ids: ["ppc_1"] } }, "config_ids"],
    [{ auto_capture: false }, "auto_capture"],
    [{ secure_mode: "auto" }, "secure_mode"],
    [{ customer_id: 7 }, "customer_id"],
    [{ price_id: 7 }, "price_id"],
    [{ metadata: "x" }, "metadata"],
    [{ amount: 100, surprise: true }, "surprise"],
  ])("rejects %j", (params, fragment) => {
    expectInvalid((c) => c.payments.create(params as never), fragment);
  });

  test("sets no metadata key limit the API does not have", async () => {
    const { client, calls } = setup();
    const metadata = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`k${i}`, i]));
    await client.payments.create({ amount: 100, metadata });
    expect(Object.keys((calls[0]?.body as { metadata: object }).metadata)).toHaveLength(150);
  });

  test("accepts exactly 100 metadata keys", async () => {
    const { client, calls } = setup();
    const metadata = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i]));
    await client.payments.create({ amount: 100, metadata });
    expect(calls).toHaveLength(1);
  });

  test("accepts installments with automatic or unset capture", async () => {
    const { client, calls } = setup();
    await client.payments.create({ amount: 100, installments: 3, preferences: { capture: "automatic" } });
    await client.payments.create({ amount: 100, installments: 3, preferences: { card: {} } });
    await client.payments.create({ amount: 100, installments: 3 });
    expect(calls).toHaveLength(3);
  });

  test("the issues list names the failing path", () => {
    const { client } = setup();
    try {
      client.payments.create({ amount: 1 });
      throw new Error("should have thrown");
    } catch (e) {
      expect((e as HsrcpayValidationError).issues[0]?.path).toEqual(["amount"]);
    }
  });
});

describe("payments.confirm params", () => {
  const valid = { payment_method: { type: "card" as const, data: card } };

  test.each([
    [{ ...valid, payment_method: { type: "card", data: { ...card, pan: 4111111111111111 } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "card", data: { name: "A", pan: "4111111111111111", month: "12" } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "card", data: { ...card, extra: true } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "paypal", data: card } }, "payment_method"],
    [{ ...valid, payment_method: { type: "wallet", data: { brand: "venmo" } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "wallet", data: { brand: "cash_app_pay", cashtag: "x".repeat(22) } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "crypto", data: { asset: "", network: "solana" } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "crypto", data: { asset: "usdc", network: "x".repeat(33) } } }, "payment_method"],
    [{ ...valid, payment_method: { type: "card", hosted: false } }, "payment_method"],
    [{ ...valid, payment_method: { type: "wallet", hosted: true } }, "payment_method"],
    [{ ...valid, payment_method: { id: 5 } }, "payment_method"],
    [{ ...valid, payment_method: { id: "pm_1", type: "card" } }, "payment_method"],
    [{ ...valid, routing_strategy: { provider_identifier: "iyzico" } }, "routing_strategy"],
    [{ ...valid, preferences: { card: { authentication: "sometimes" } } }, "authentication"],
    [{ ...valid, preferences: { configIds: [] } }, "configIds"],
    [{ ...valid, preferences: { capture: "never" } }, "capture"],
    [{ ...valid, payer_identity: { ip_address: 5 } }, "payer_identity"],
    [{ preparation_id: "" }, "preparation_id"],
    [{ preparation_id: "pprep_1", installments: 0 }, "installments"],
    [{ preparation_id: "pprep_1", installments: 65 }, "installments"],
    [{ preparation_id: "pprep_1", installments: 2.5 }, "installments"],
    [{ preparation_id: "pprep_1", drivers: ["paypal"] }, "drivers"],
    [{ preparation_id: "pprep_1", drivers: Array(9).fill("stripe") }, "drivers"],
    [{ ...valid, unknown: 1 }, "unknown"],
  ])("rejects %j", (params, fragment) => {
    expectInvalid((c) => c.payments.confirm("pay_1", params as never), fragment);
  });

  // The contract leaves the PAN format to the API (it strips spaces and dashes), so the SDK sends it as given.
  test.each(["4111111111111111", "4111 1111 1111 1111", "4111-1111-1111-1111", "378282246310005"])("accepts pan %s", async (pan) => {
    const { client, calls } = setup();
    await client.payments.confirm("pay_1", { payment_method: { type: "card", data: { ...card, pan } } });
    expect(calls).toHaveLength(1);
  });

  test.each([
    { type: "card" as const, hosted: true as const },
    { type: "wallet" as const, data: { brand: "papara" as const, handle: "1234567890" }, save: true },
    { type: "crypto" as const, data: { asset: "usdc", network: "solana", payer_address: "So1" } },
  ])("accepts payment method %j", async (payment_method) => {
    const { client, calls } = setup();
    await client.payments.confirm("pay_1", { payment_method, preferences: { capture: "manual", methodKinds: ["crypto"] } });
    expect(calls).toHaveLength(1);
  });
});

describe("other params", () => {
  test.each([
    [(c: HsrcpayClient) => c.payments.refund("pay_1", { reason: "BECAUSE" as never }), "reason"],
    [(c: HsrcpayClient) => c.payments.refund("pay_1", { reason_other: 5 as never }), "reason_other"],
    [(c: HsrcpayClient) => c.payments.refund("pay_1", { destination: { address: "a" } as never }), "network"],
    [(c: HsrcpayClient) => c.payments.refund("pay_1", { overpay_return: "yes" as never }), "overpay_return"],
    [(c: HsrcpayClient) => c.payments.timeline("pay_1", { limit: 0 }), "limit"],
    [(c: HsrcpayClient) => c.payments.timeline("pay_1", { limit: 101 }), "limit"],
    [(c: HsrcpayClient) => c.payments.timeline("pay_1", { starting_after: 3 as never }), "starting_after"],
    [(c: HsrcpayClient) => c.payments.list({ page: 0 }), "page"],
    [(c: HsrcpayClient) => c.payments.list({ limit: -1 }), "limit"],
    [(c: HsrcpayClient) => c.payments.list({ page: 1.5 }), "page"],
    [(c: HsrcpayClient) => c.payments.list({ include_charges: "yes" as never }), "include_charges"],
    [(c: HsrcpayClient) => c.payments.list({ unknown: 1 } as never), "unknown"],
    [(c: HsrcpayClient) => c.charges.list({ page: 0 }), "page"],
    [(c: HsrcpayClient) => c.charges.retrieve("ch_1", { include_attempt_details: "yes" as never }), "include_attempt_details"],
    [(c: HsrcpayClient) => c.refunds.list({ search: "x".repeat(201) }), "search"],
    [(c: HsrcpayClient) => c.refunds.list({ order_by: "status" as never }), "order_by"],
    [(c: HsrcpayClient) => c.refunds.list({ limit: 0 }), "limit"],
  ])("rejects bad params (%#)", (run, fragment) => {
    expectInvalid(run, fragment);
  });
});

describe("resource ids", () => {
  test.each([
    ["payments.retrieve", (c: HsrcpayClient, id: string) => c.payments.retrieve(id)],
    ["payments.confirm", (c: HsrcpayClient, id: string) => c.payments.confirm(id, { payment_method: { id: "pm" } })],
    ["payments.capture", (c: HsrcpayClient, id: string) => c.payments.capture(id)],
    ["payments.cancel", (c: HsrcpayClient, id: string) => c.payments.cancel(id)],
    ["payments.refund", (c: HsrcpayClient, id: string) => c.payments.refund(id)],
    ["payments.timeline", (c: HsrcpayClient, id: string) => c.payments.timeline(id)],
    ["payments.accept", (c: HsrcpayClient, id: string) => c.payments.accept(id)],
    ["payments.methods", (c: HsrcpayClient, id: string) => c.payments.methods(id)],
    ["transactions.retrieve", (c: HsrcpayClient, id: string) => c.transactions.retrieve(id)],
    ["routingPlans.retrieve", (c: HsrcpayClient, id: string) => c.routingPlans.retrieve(id)],
    ["routingPolicy.versions.retrieve", (c: HsrcpayClient, id: string) => c.routingPolicy.versions.retrieve(id)],
    ["charges.retrieve", (c: HsrcpayClient, id: string) => c.charges.retrieve(id)],
    ["refunds.retrieve", (c: HsrcpayClient, id: string) => c.refunds.retrieve(id)],
  ])("%s rejects an empty or blank id", (_name, run) => {
    for (const bad of ["", "   "]) expectInvalid((c) => run(c, bad));
    expectInvalid((c) => run(c, undefined as never));
    expectInvalid((c) => run(c, 42 as never));
  });

  test.each([
    ["pay/1", "pay%2F1"],
    ["../admin", "..%2Fadmin"],
    ["a?b=1", "a%3Fb%3D1"],
    ["a#frag", "a%23frag"],
    ["a b", "a%20b"],
    ["çay", "%C3%A7ay"],
    [" pay_1 ", "pay_1"],
  ])("encodes %j as a single path segment", async (id, encoded) => {
    const { client, calls } = setup();
    await client.payments.retrieve(id);
    expect(new URL(calls[0]!.url).pathname).toBe(`/v1/payments/${encoded}`);
  });
});
