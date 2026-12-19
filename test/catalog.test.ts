import { describe, expect, test } from "bun:test";
import { HsrcpayApiError, HsrcpayClient, HsrcpayValidationError } from "../src";
import { price, product, productUsage } from "./fixtures.more";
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

describe("products", () => {
  test("create sends account_id in the body, not the query", async () => {
    const { client, calls } = setup(ok(product(), 201));
    await client.products.create({ account_id: "acc_1", name: "Pro", type: "service", status: "active" });
    expect(new URL(calls[0]!.url).search).toBe("");
    expect(calls[0]?.body).toEqual({ account_id: "acc_1", name: "Pro", type: "service", status: "active" });
  });

  test("create with a default price in several currencies", async () => {
    const { client, calls } = setup(ok(product()));
    const default_price_data = {
      type: "recurring" as const,
      interval: "month" as const,
      default_currency: "USD" as const,
      currencies: [
        { currency: "USD" as const, amount: 2900 },
        { currency: "TRY" as const, amount: 99900, tax_behavior: "include" as const },
      ],
    };
    await client.products.create({ name: "Pro", default_price_data });
    expect((calls[0]?.body as { default_price_data: unknown }).default_price_data).toEqual(default_price_data);
  });

  test("retrieve, usage and list", async () => {
    const { client, calls } = setup(ok(product()), ok(productUsage()), page([product()]));
    expect((await client.products.retrieve("prod_1")).prices).toHaveLength(1);
    expect((await client.products.usage("prod_1")).deletable).toBe(false);
    await client.products.list({ status: "active", type: "good", category: "books", query: "pro", page: 1, limit: 10, account_id: "acc_1" });
    expect(calls[0]?.url).toBe("http://api.test/v1/products/prod_1");
    expect(calls[1]?.url).toBe("http://api.test/v1/products/prod_1/usage");
    expect(queryOf(calls[2]!.url)).toEqual({
      status: "active",
      type: "good",
      category: "books",
      query: "pro",
      page: "1",
      limit: "10",
      account_id: "acc_1",
    });
  });

  test("update is a PUT, updateStatus a POST to /status", async () => {
    const { client, calls } = setup(ok(product()), ok(product({ status: "archived" })));
    await client.products.update("prod_1", { name: "Pro 2", default_price_id: null });
    await client.products.updateStatus("prod_1", { status: "archived" });
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.body).toEqual({ name: "Pro 2", default_price_id: null });
    expect(calls[1]?.method).toBe("POST");
    expect(new URL(calls[1]!.url).pathname).toBe("/v1/products/prod_1/status");
    expect(calls[1]?.body).toEqual({ status: "archived" });
  });

  test("delete returns the success flag", async () => {
    const { client } = setup(ok({ success: true }));
    expect(await client.products.delete("prod_1")).toEqual({ success: true });
  });

  test.each([
    [{}, "name"],
    [{ name: 7 }, "name"],
    [{ name: "P", status: "archived" }, "status"],
    [{ name: "P", type: "bundle" }, "type"],
    [{ name: "P", images: [1] }, "images"],
    [{ name: "P", marketing_features: [{ title: "f" }] }, "marketing_features"],
    [{ name: "P", default_price_data: { type: "one_time", currencies: [] } }, "default_price_data"],
    [{ name: "P", default_price_data: { type: "one_time", amount: 100, currency: "USD" } }, "default_price_data"],
    [{ name: "P", entitlement_priority: 1.5 }, "entitlement_priority"],
    [{ name: "P", package_dimensions: { height: 1 } }, "package_dimensions"],
    [{ name: "P", metadata: "x" }, "metadata"],
    [{ name: "P", surprise: true }, "surprise"],
  ])("create rejects %j", (params, fragment) => {
    const { client, calls } = setup(ok(product()));
    invalid(() => client.products.create(params as never), fragment);
    expect(calls).toHaveLength(0);
  });

  test.each([
    [{ statement_descriptor: "abcde" }],
    [{ statement_descriptor: "a".repeat(22) }],
    [{ unit_label: "a".repeat(12) }],
    [{ images: Array.from({ length: 8 }, () => "https://x.test/a.png") }],
    [{ metadata: { a: 1, b: "two", c: true, d: null } }],
    [{ package_dimensions: { height: 1, length: 2, weight: 3, width: 4 }, shippable: true, type: "good" }],
  ])("create accepts %j", async (extra) => {
    const { client, calls } = setup(ok(product()));
    await client.products.create({ name: "P", ...(extra as object) });
    expect(calls).toHaveLength(1);
  });

  test("create and update send the name as given; the API trims and checks it", async () => {
    const { client, calls } = setup(ok(product()));
    await client.products.create({ name: "  Pro  " });
    await client.products.update("prod_1", { name: " Pro 2 " });
    expect(calls[0]?.body).toEqual({ name: "  Pro  " });
    expect(calls[1]?.body).toEqual({ name: " Pro 2 " });
  });

  test("update rejects unknown fields before sending", () => {
    const { client, calls } = setup(ok(product()));
    invalid(() => client.products.update("prod_1", { status: "active" } as never), "status");
    invalid(() => client.products.update("prod_1", { entitlement_priority: 0.5 }), "entitlement_priority");
    expect(calls).toHaveLength(0);
  });

  test("updateStatus rejects an unknown status", () => {
    const { client } = setup(ok(product()));
    invalid(() => client.products.updateStatus("prod_1", { status: "deleted" as never }), "status");
    invalid(() => client.products.updateStatus("prod_1", "archived" as never), "products.updateStatus params");
  });
});

describe("prices", () => {
  test("account-wide list sends lookup_keys as repeated query values", async () => {
    const { client, calls } = setup(page([price()]));
    await client.prices.list({ lookup_keys: ["a", "b"], product_id: "prod_1", status: "active", type: "recurring", currency: "USD", page: 1, limit: 5 });
    const url = new URL(calls[0]!.url);
    expect(url.searchParams.getAll("lookup_keys")).toEqual(["a", "b"]);
    expect(queryOf(calls[0]!.url)).toEqual({
      lookup_keys: "b",
      product_id: "prod_1",
      status: "active",
      type: "recurring",
      currency: "USD",
      page: "1",
      limit: "5",
    });
  });

  test("a single lookup key is sent as one value", async () => {
    const { client, calls } = setup(page([price()]));
    await client.prices.list({ lookup_keys: "pro-monthly" });
    expect(queryOf(calls[0]!.url)).toEqual({ lookup_keys: "pro-monthly" });
  });

  test("lookup_keys must be strings and the status a known one", () => {
    const { client } = setup(page([]));
    invalid(() => client.prices.list({ lookup_keys: [1] as never }), "lookup_keys");
    invalid(() => client.prices.list({ status: "deleted" as never }), "status");
  });

  test("retrieve by price id", async () => {
    const { client, calls } = setup(ok(price()));
    const result = await client.prices.retrieve("price_1");
    expect(result.default_currency).toBe("USD");
    expect(result.currencies.map((c) => [c.currency, c.amount])).toEqual([
      ["USD", 2900],
      ["TRY", 99900],
    ]);
    expect(calls[0]?.url).toBe("http://api.test/v1/prices/price_1");
  });
});

describe("products.prices", () => {
  const usd = [{ currency: "USD", amount: 100 }];

  test("list, create, retrieve", async () => {
    const { client, calls } = setup(page([price()]), ok(price(), 201), ok(price()));
    await client.products.prices.list("prod_1", { status: "active", page: 1 });
    await client.products.prices.create("prod_1", { type: "one_time", currencies: [{ currency: "EUR", amount: 500 }], set_as_default: true });
    await client.products.prices.retrieve("prod_1", "price_1");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/products/prod_1/prices");
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.body).toEqual({ type: "one_time", currencies: [{ currency: "EUR", amount: 500 }], set_as_default: true });
    expect(calls[2]?.url).toBe("http://api.test/v1/products/prod_1/prices/price_1");
  });

  test("update is a PUT and updateStatus a POST to /status", async () => {
    const { client, calls } = setup(ok(price()), ok(price({ status: "inactive" })));
    await client.products.prices.update("prod_1", "price_1", { name: "New", metadata: { a: 1 } });
    await client.products.prices.updateStatus("prod_1", "price_1", { status: "inactive" });
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[1]?.method).toBe("POST");
    expect(new URL(calls[1]!.url).pathname).toBe("/v1/products/prod_1/prices/price_1/status");
    expect(calls[1]?.body).toEqual({ status: "inactive" });
  });

  test("an immutable field refusal keeps its code and field", async () => {
    const { client } = setup(fail(400, "currencies.0.amount cannot change", {}, { code: "immutable_field", param: "currencies.0.amount" }));
    const error = (await client.products.prices.update("prod_1", "price_1", { name: "x" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.status).toBe(400);
    expect(error.errorCode).toBe("immutable_field");
    expect(error.param).toBe("currencies.0.amount");
  });

  test("update can change the currency amounts and the default currency", async () => {
    const { client, calls } = setup(ok(price()));
    await client.products.prices.update("prod_1", "price_1", { default_currency: "TRY", currencies: [{ currency: "TRY", amount: 89900 }] });
    expect(calls[0]?.body).toEqual({ default_currency: "TRY", currencies: [{ currency: "TRY", amount: 89900 }] });
  });

  test("delete removes a price that was never used", async () => {
    const { client, calls } = setup(ok({ success: true }));
    expect(await client.products.prices.delete("prod_1", "price_1")).toEqual({ success: true });
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/products/prod_1/prices/price_1");
  });

  test("fields that cannot change are refused client-side", () => {
    const { client } = setup(ok(price()));
    invalid(() => client.products.prices.update("prod_1", "price_1", { type: "one_time" } as never), "type");
    invalid(() => client.products.prices.update("prod_1", "price_1", { interval: "year" } as never), "interval");
  });

  test.each([
    [{ currencies: usd }, "type"],
    [{ type: "one_time" }, "currencies"],
    [{ type: "one_time", currencies: [] }, "currencies"],
    [{ type: "one_time", amount: 100, currency: "USD" }, "amount"],
    [{ type: "monthly", currencies: usd }, "type"],
    [{ type: "one_time", currencies: [{ currency: "USD", amount: 1.5 }] }, "currencies"],
    [{ type: "one_time", currencies: [{ currency: "XYZ", amount: 100 }] }, "currencies"],
    [{ type: "one_time", currencies: [{ amount: 100 }] }, "currencies"],
    [{ type: "recurring", interval: "decade", currencies: usd }, "interval"],
    [{ type: "recurring", interval: "month", interval_count: 0.5, currencies: usd }, "interval_count"],
    [{ type: "one_time", currencies: [{ currency: "USD", tax_behavior: "maybe" }] }, "currencies"],
    [{ type: "one_time", currencies: [{ currency: "USD", tiers: [{ up_to: 1.5 }] }] }, "currencies"],
    [{ type: "one_time", currencies: usd, transform_quantity: { divide_by: 2, round: "sideways" } }, "transform_quantity"],
    [{ type: "one_time", currencies: usd, meter_id: "" }, "meter_id"],
    [{ type: "one_time", currencies: usd, status: "archived" }, "status"],
    [{ type: "one_time", currencies: usd, surprise: 1 }, "surprise"],
  ])("create rejects %j", (params, fragment) => {
    const { client, calls } = setup(ok(price()));
    invalid(() => client.products.prices.create("prod_1", params as never), fragment);
    expect(calls).toHaveLength(0);
  });

  test("create accepts a tiered metered price", async () => {
    const { client, calls } = setup(ok(price()));
    await client.products.prices.create("prod_1", {
      type: "recurring",
      interval: "month",
      billing_scheme: "tiered",
      usage_type: "metered",
      meter_id: "meter_1",
      tiers_mode: "graduated",
      currencies: [
        {
          currency: "USD",
          tiers: [
            { up_to: 100, unit_amount: 10 },
            { up_to: null, unit_amount: 5, flat_amount: null },
          ],
        },
      ],
    });
    expect(calls).toHaveLength(1);
  });

  test("ids are validated", () => {
    const { client } = setup(ok(price()));
    invalid(() => client.products.prices.list("", {}), "productId");
    invalid(() => client.products.prices.retrieve("p", ""), "priceId");
  });
});
