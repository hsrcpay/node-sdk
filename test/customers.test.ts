import { describe, expect, test } from "bun:test";
import { HsrcpayApiError, HsrcpayClient, HsrcpayResponseError, HsrcpayValidationError } from "../src";
import { allPaymentMethodKinds, cardPaymentMethod, cryptoPaymentMethod, walletPaymentMethod } from "./fixtures.customers";
import { address, customer } from "./fixtures.more";
import { fail, mockFetch, ok, page, queryOf } from "./helpers";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return { client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1 }), calls: mock.calls };
};

const invalid = (run: () => unknown, fragment: string) => {
  try {
    run();
  } catch (e) {
    expect(e).toBeInstanceOf(HsrcpayValidationError);
    expect((e as Error).message).toContain(fragment);
    return;
  }
  throw new Error("expected a validation error");
};

describe("customers.create", () => {
  test("posts the body and moves account_id to the query", async () => {
    const { client, calls } = setup(ok(customer(), 201));
    const result = await client.customers.create({
      account_id: "acc_1",
      name: "Ada",
      email: "ada@example.com",
      external_reference: "crm-7",
      metadata: { plan: "pro" },
      addresses: [{ type: "BILLING", country: "TR", is_default: true }],
    });
    expect(result.id).toBe("cus_1");
    expect(calls[0]?.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/customers");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]?.body).toEqual({
      name: "Ada",
      email: "ada@example.com",
      external_reference: "crm-7",
      metadata: { plan: "pro" },
      addresses: [{ type: "BILLING", country: "TR", is_default: true }],
    });
  });

  test("account_id is optional", async () => {
    const { client, calls } = setup(ok(customer()));
    await client.customers.create({ name: "Ada" });
    expect(new URL(calls[0]!.url).search).toBe("");
  });

  test.each([
    [{}, "name"],
    [{ name: "A", email: "nope" }, "email"],
    [{ name: "A", external_reference: "" }, "external_reference"],
    [{ name: "A", addresses: [{ type: "HOME", country: "TR" }] }, "addresses"],
    [{ name: "A", addresses: [{ type: "BILLING" }] }, "addresses"],
    [{ name: "A", surprise: 1 }, "surprise"],
    [{ name: "A", data: "x" }, "data"],
  ])("rejects %j", (params, fragment) => {
    const { client, calls } = setup(ok(customer()));
    invalid(() => client.customers.create(params as never), fragment);
    expect(calls).toHaveLength(0);
  });
});

describe("customers.retrieve, list, update, delete", () => {
  test("retrieve has no account_id", async () => {
    const { client, calls } = setup(ok(customer()));
    await client.customers.retrieve("cus_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/customers/cus_1");
  });

  test("list sends filters", async () => {
    const { client, calls } = setup(page([customer()], { total: 1 }));
    const result = await client.customers.list({ external_reference: "crm-7", page: 2, limit: 5, account_id: "acc_1" });
    expect(result.total).toBe(1);
    expect(queryOf(calls[0]!.url)).toEqual({ external_reference: "crm-7", page: "2", limit: "5", account_id: "acc_1" });
  });

  test("list sends false filters and a false include_stats", async () => {
    const { client, calls } = setup(page([customer()]));
    await client.customers.list({ guest: "false", has_active_subscription: "true", include_stats: false });
    expect(queryOf(calls[0]!.url)).toEqual({ guest: "false", has_active_subscription: "true", include_stats: "false" });
    invalid(() => client.customers.list({ guest: false } as never), "guest");
    invalid(() => client.customers.list({ include_stats: "true" } as never), "include_stats");
  });

  test("update is a PATCH of the profile", async () => {
    const { client, calls } = setup(ok(customer({ name: "Grace" })));
    const result = await client.customers.update("cus_1", { name: "Grace", metadata: { vip: true } });
    expect(result.name).toBe("Grace");
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.body).toEqual({ name: "Grace", metadata: { vip: true } });
  });

  test("update validates the email", () => {
    const { client } = setup(ok(customer()));
    invalid(() => client.customers.update("cus_1", { email: "x" }), "email");
  });

  test.each([["address", "Main St 1"], ["city", "Istanbul"], ["state", "TR-34"], ["zip", "34000"]])("update refuses the address field %s", (field, value) => {
    const { client, calls } = setup(ok(customer()));
    invalid(() => client.customers.update("cus_1", { country: "TR", [field]: value } as never), field);
    expect(calls).toHaveLength(0);
  });

  test("update sends null to clear name, phone and country, but not email", async () => {
    const { client, calls } = setup(ok(customer({ name: null })));
    await client.customers.update("cus_1", { name: null, phone: null, country: null });
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.body).toEqual({ name: null, phone: null, country: null });
    invalid(() => client.customers.update("cus_1", { email: null } as never), "email");
    expect(calls).toHaveLength(1);
  });

  test("update rejects fields that are not part of the contract", () => {
    const { client, calls } = setup(ok(customer()));
    invalid(() => client.customers.update("cus_1", { line1: "Main St 1" } as never), "line1");
    invalid(() => client.customers.update("cus_1", { addresses: [] } as never), "addresses");
    expect(calls).toHaveLength(0);
  });

  test("delete resolves to undefined", async () => {
    const { client, calls } = setup(new Response(JSON.stringify({ message: "success", success: true }), { status: 200 }));
    await expect(client.customers.delete("cus_1")).resolves.toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
  });

  test("delete surfaces the 409 refusal with its errorCode", async () => {
    const { client } = setup(new Response(JSON.stringify({ code: "customer_has_active_subscriptions" }), { status: 409 }));
    const error = (await client.customers.delete("cus_1").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect(error.status).toBe(409);
    expect(error.errorCode).toBe("customer_has_active_subscriptions");
  });

  test("delete is retried because DELETE is safe to repeat", async () => {
    const { client, calls } = setup(
      new Response(JSON.stringify({ message: "down", success: false, error: { code: 503, message: "down" } }), { status: 503 }),
      new Response(JSON.stringify({ message: "success", success: true }), { status: 200 }),
    );
    await client.customers.delete("cus_1");
    expect(calls).toHaveLength(2);
  });
});

describe("customers.addresses", () => {
  test("create", async () => {
    const { client, calls } = setup(ok(address()));
    const result = await client.customers.addresses.create("cus_1", { type: "BILLING", is_default: true, country: "TR", city: "Istanbul" });
    expect(result.id).toBe("addr_1");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/customers/cus_1/addresses");
    expect(calls[0]?.body).toEqual({ type: "BILLING", is_default: true, country: "TR", city: "Istanbul" });
  });

  test("update patches an address", async () => {
    const { client, calls } = setup(ok(address({ city: "Ankara" })));
    await client.customers.addresses.update("cus_1", "addr_1", { city: "Ankara" });
    expect(calls[0]?.method).toBe("PATCH");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/customers/cus_1/addresses/addr_1");
  });

  test("markPrimary posts an empty body", async () => {
    const { client, calls } = setup(ok(address()));
    await client.customers.addresses.markPrimary("cus_1", "addr_1");
    expect(calls[0]?.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/customers/cus_1/addresses/addr_1/mark-primary");
    expect(calls[0]?.body).toEqual({});
  });

  test("delete", async () => {
    const { client, calls } = setup(new Response(JSON.stringify({ message: "success", success: true }), { status: 200 }));
    await client.customers.addresses.delete("cus_1", "addr_1");
    expect(calls[0]?.method).toBe("DELETE");
  });

  test.each([
    [{ type: "BILLING", country: "TR" }, "is_default"],
    [{ type: "BILLING", is_default: true }, "country"],
    [{ type: "OFFICE", is_default: true, country: "TR" }, "type"],
    [{ type: "BILLING", is_default: true, country: "TR", zip: 3 }, "zip"],
  ])("create rejects %j", (params, fragment) => {
    const { client } = setup(ok(address()));
    invalid(() => client.customers.addresses.create("cus_1", params as never), fragment);
  });

  test("ids are validated and encoded", () => {
    const { client } = setup(ok(address()));
    invalid(() => client.customers.addresses.update("", "a", {}), "customerId");
    invalid(() => client.customers.addresses.update("c", " ", {}), "addressId");
    invalid(() => client.customers.addresses.markPrimary("c", ""), "addressId");
    invalid(() => client.customers.addresses.delete("", "a"), "customerId");
  });
});

/** Client that parses every reply, so a stale response schema fails the test. */
const strict = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return {
    client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1, validateResponses: true }),
    calls: mock.calls,
  };
};

describe("paymentMethods responses", () => {
  test.each(allPaymentMethodKinds().map((method) => [method.kind, method.method_key, method] as const))(
    "%s method %s parses",
    async (_kind, _key, method) => {
      const { client } = strict(ok(method));
      const result = await client.paymentMethods.retrieve("pm_1");
      expect(result.method_key).toBe(method.method_key);
      expect(result.details).toEqual(method.details as never);
    },
  );

  test("list parses every kind", async () => {
    const { client } = strict(page(allPaymentMethodKinds()));
    const result = await client.paymentMethods.list();
    expect(result.data.map((method) => method.kind)).toEqual(["card", "card", "wallet", "crypto", "bank_debit", "bank_transfer"]);
  });

  test("a card brand outside the networks is drift", async () => {
    const { client } = strict(ok(cardPaymentMethod({ details: { ...cardPaymentMethod().details, brand: "VISA", acceptance_networks: ["VISA"] } })));
    await expect(client.paymentMethods.retrieve("pm_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });

  test("an unknown kind is drift", async () => {
    const { client } = strict(ok(cardPaymentMethod({ kind: "bnpl" })));
    await expect(client.paymentMethods.retrieve("pm_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });

  test("attach and detach parse the new shape", async () => {
    const { client } = strict(ok(walletPaymentMethod({ customer_id: "cus_2" })), ok(walletPaymentMethod({ customer_id: null })));
    expect((await client.paymentMethods.attach("pm_wallet", { customer_id: "cus_2" })).customer_id).toBe("cus_2");
    expect((await client.paymentMethods.detach("pm_wallet")).customer_id).toBeNull();
  });
});

describe("paymentMethods.create", () => {
  test("a wallet keeps account_id in the body", async () => {
    const { client, calls } = strict(ok(walletPaymentMethod()));
    const result = await client.paymentMethods.create({
      kind: "wallet",
      brand: "cash_app_pay",
      cashtag: "$ada",
      account_id: "acc_1",
      customer_id: "cus_1",
      metadata: { source: "app" },
    });
    expect(result.kind).toBe("wallet");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods");
    expect(calls[0]?.body).toEqual({
      kind: "wallet",
      brand: "cash_app_pay",
      cashtag: "$ada",
      account_id: "acc_1",
      customer_id: "cus_1",
      metadata: { source: "app" },
    });
  });

  test("a crypto method with addresses", async () => {
    const { client, calls } = strict(ok(cryptoPaymentMethod()));
    const result = await client.paymentMethods.create({ kind: "crypto", asset: "usdc", network: "solana", payer_address: "7dHb", refund_address: "9xQe" });
    expect(result.method_key).toBe("crypto:usdc@solana");
    expect(calls[0]?.body).toEqual({ kind: "crypto", asset: "usdc", network: "solana", payer_address: "7dHb", refund_address: "9xQe" });
  });

  test("accepts the longest values the API takes", async () => {
    const { client, calls } = strict(ok(walletPaymentMethod()), ok(cryptoPaymentMethod()));
    await client.paymentMethods.create({ kind: "wallet", brand: "papara", handle: "h".repeat(254), cashtag: "c".repeat(21) });
    await client.paymentMethods.create({ kind: "crypto", asset: "a".repeat(32), network: "n".repeat(32), payer_address: "p".repeat(128) });
    expect(calls).toHaveLength(2);
  });

  test.each([
    [{ kind: "card", brand: "visa" }, "kind"],
    [{ brand: "papara" }, "kind"],
    [{ kind: "wallet", brand: "venmo" }, "brand"],
    [{ kind: "wallet", brand: "papara", handle: "h".repeat(255) }, "handle"],
    [{ kind: "wallet", brand: "cash_app_pay", cashtag: "c".repeat(22) }, "cashtag"],
    [{ kind: "wallet", brand: "papara", asset: "usdc" }, "asset"],
    [{ kind: "crypto", asset: "", network: "solana" }, "asset"],
    [{ kind: "crypto", asset: "usdc", network: "n".repeat(33) }, "network"],
    [{ kind: "crypto", asset: "usdc", network: "solana", refund_address: "r".repeat(129) }, "refund_address"],
    [{ kind: "crypto", asset: "usdc" }, "network"],
  ])("rejects %j", (params, fragment) => {
    const { client, calls } = strict(ok(walletPaymentMethod()));
    invalid(() => client.paymentMethods.create(params as never), fragment);
    expect(calls).toHaveLength(0);
  });
});

describe("customers.credits amounts", () => {
  test.each([
    ["issue", { currency: "USD", amount: 7, reason: "MANUAL" }],
    ["issue", { currency: "USD", amount: 1, reason: "MANUAL" }],
    ["apply", { invoice_id: "inv_1", max_amount: 1 }],
    ["apply", { invoice_id: "inv_1", max_amount: Number.MAX_SAFE_INTEGER }],
    ["adjust", { currency: "USD", amount: -1 }],
    ["adjust", { currency: "USD", amount: 5 }],
  ] as const)("%s accepts %j", async (method, params) => {
    const { client, calls } = setup(ok({}));
    await (client.customers.credits[method] as (id: string, p: unknown) => Promise<unknown>)("cus_1", params);
    expect(calls[0]?.body).toEqual(params);
  });

  test("integer amounts are sent as given; the API checks their sign", async () => {
    const { client, calls } = setup(fail(400, "amount must be a positive integer", {}, { code: "validation_failed", param: "amount" }));
    const error = (await client.customers.credits.issue("cus_1", { currency: "USD", amount: 0, reason: "MANUAL" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.param).toBe("amount");
    expect(calls[0]?.body).toEqual({ currency: "USD", amount: 0, reason: "MANUAL" });
  });

  test.each([
    ["issue", { currency: "USD", amount: 1, reason: "GIFT" }],
    ["issue", { currency: "XYZ", amount: 1, reason: "MANUAL" }],
    ["issue", { currency: "USD", amount: 1 }],
    ["apply", { max_amount: 1 }],
    ["adjust", { currency: "USD", amount: 1, reason: "GIFT" }],
    ["adjust", { amount: 1 }],
    ["issue", { currency: "USD", amount: "007", reason: "MANUAL" }],
    ["issue", { currency: "USD", amount: 1.5, reason: "MANUAL" }],
    ["apply", { invoice_id: "inv_1", max_amount: "12345678901234567890" }],
    ["adjust", { currency: "USD", amount: "-1" }],
  ] as const)("%s rejects %j", (method, params) => {
    const { client, calls } = setup(ok({}));
    invalid(
      () => (client.customers.credits[method] as (id: string, p: unknown) => Promise<unknown>)("cus_1", params),
      `customers.credits.${method} params`,
    );
    expect(calls).toHaveLength(0);
  });
});
