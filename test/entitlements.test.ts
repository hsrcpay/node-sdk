import { describe, expect, test } from "bun:test";
import { createHttpClient } from "../src/core/config";
import { HsrcpayApiError, HsrcpayValidationError } from "../src/core/errors";
import { KeyKind } from "../src/core/key";
import { CustomerCreditsResource } from "../src/modules/customer-credits";
import { CustomerEntitlementsResource, EntitlementsResource } from "../src/modules/entitlements";
import { FeaturesResource } from "../src/modules/features";
import { MeterEventsResource, MetersResource } from "../src/modules/meters";
import { ProductFeaturesResource } from "../src/modules/product-features";
import {
  checkAllowed,
  checkDenied,
  creditAdjustment,
  creditLedgerEntry,
  customerCreditBalance,
  customerCreditTransaction,
  feature,
  grant,
  ingestItem,
  meter,
  meterSummary,
  productFeature,
  resolvedEntitlement,
} from "./fixtures.entitlements";
import { fail, mockFetch, ok, page, queryOf } from "./helpers";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  const http = createHttpClient(
    "sk_test_k",
    KeyKind.SECRET,
    { baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1, validateResponses: true },
    "test",
  );
  return { http, calls: mock.calls };
};

/** Resource methods validate synchronously, so the rejection is thrown by the call itself. */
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

describe("features", () => {
  test("create sends account_id in the query and the rest in the body", async () => {
    const { http, calls } = setup(ok(feature(), 201));
    const created = await new FeaturesResource(http).create({
      account_id: "acc_1",
      lookup_key: "seats",
      name: "Seats",
      type: "capacity",
      unit_label: "seat",
    });
    expect(created.lookup_key).toBe("seats");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/features?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ lookup_key: "seats", name: "Seats", type: "capacity", unit_label: "seat" });
  });

  test("create without account_id sends no query", async () => {
    const { http, calls } = setup(ok(feature(), 201));
    await new FeaturesResource(http).create({ lookup_key: "seats", name: "Seats", type: "capacity", unit_label: "seat" });
    expect(calls[0]?.url).toBe("http://api.test/v1/features");
  });

  test("list sends the filters as query parameters", async () => {
    const { http, calls } = setup(page([feature({ status: "archived" })]));
    const result = await new FeaturesResource(http).list({ status: "archived", type: "capacity", page: 2, limit: 5 });
    expect(result.data).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(queryOf(calls[0]!.url)).toEqual({ status: "archived", type: "capacity", page: "2", limit: "5" });
  });

  test("retrieve, update and archive hit the feature path", async () => {
    const { http, calls } = setup(ok(feature()), ok(feature({ name: "Seat count" })), ok(feature({ status: "archived" })));
    await new FeaturesResource(http).retrieve("feat_1", { account_id: "acc_1" });
    await new FeaturesResource(http).update("feat_1", { name: "Seat count", metadata: { team: "core" } });
    const archived = await new FeaturesResource(http).archive("feat_1");

    expect(calls[0]).toMatchObject({ method: "GET", url: "http://api.test/v1/features/feat_1?account_id=acc_1" });
    expect(calls[1]).toMatchObject({ method: "PATCH", url: "http://api.test/v1/features/feat_1" });
    expect(calls[1]?.body).toEqual({ name: "Seat count", metadata: { team: "core" } });
    expect(calls[2]).toMatchObject({ method: "POST", url: "http://api.test/v1/features/feat_1/archive" });
    expect(archived.status).toBe("archived");
  });

  test("rejects an invalid lookup key before any request", () => {
    const { http, calls } = setup(ok(feature()));
    invalid(
      () => new FeaturesResource(http).create({ lookup_key: "Seats", name: "Seats", type: "capacity" }),
      "features.create params",
    );
    expect(calls).toHaveLength(0);
  });
});

describe("product features", () => {
  test("list returns the array of the envelope", async () => {
    const { http, calls } = setup(ok([productFeature(), productFeature({ id: "pf_2", price_id: "price_1" })]));
    const rows = await new ProductFeaturesResource(http).list("prod_1");
    expect(rows.map((row) => row.price_id)).toEqual([null, "price_1"]);
    expect(calls[0]?.url).toBe("http://api.test/v1/products/prod_1/features");
  });

  test("set uses PUT with the price in the body and the account in the query", async () => {
    const { http, calls } = setup(ok(productFeature({ price_id: "price_1", value: { type: "config", value: "gold" } })));
    const row = await new ProductFeaturesResource(http).set("prod_1", "feat_1", {
      account_id: "acc_1",
      price_id: "price_1",
      value: { type: "config", value: "gold" },
    });
    expect(row.value).toEqual({ type: "config", value: "gold" });
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/products/prod_1/features/feat_1?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ price_id: "price_1", value: { type: "config", value: "gold" } });
  });

  test("remove uses DELETE, passes price_id as a query and returns nothing", async () => {
    const { http, calls } = setup(ok(undefined));
    const result = await new ProductFeaturesResource(http).remove("prod_1", "feat_1", { price_id: "price_1" });
    expect(result).toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/products/prod_1/features/feat_1?price_id=price_1");
  });

  test("rejects a value with an unknown key", () => {
    const { http, calls } = setup(ok(productFeature()));
    invalid(
      () => new ProductFeaturesResource(http).set("prod_1", "feat_1", { value: { type: "boolean", limit: 1 } as never }),
      "products.features.set params",
    );
    expect(calls).toHaveLength(0);
  });
});

describe("entitlements check", () => {
  test("posts the check with account_id in the query and no defaults in the body", async () => {
    const { http, calls } = setup(ok(checkAllowed()));
    const result = await new EntitlementsResource(http).check({
      account_id: "acc_1",
      customer_id: "cus_1",
      lookup_key: "seats",
      current_usage: 2,
    });
    expect(result).toMatchObject({ allowed: true, usage: 2 });
    expect(calls[0]?.url).toBe("http://api.test/v1/entitlements/check?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ customer_id: "cus_1", lookup_key: "seats", current_usage: 2 });
  });

  test("consume with an idempotency key, and a denial", async () => {
    const { http, calls } = setup(ok(checkDenied()));
    const result = await new EntitlementsResource(http).check({
      customer_external_reference: "ext_9",
      lookup_key: "credits",
      quantity: 3,
      consume: true,
      idempotency_key: "run-42",
    });
    expect(result).toMatchObject({ allowed: false, code: "not_entitled" });
    expect(calls[0]?.url).toBe("http://api.test/v1/entitlements/check");
    expect(calls[0]?.body).toEqual({
      customer_external_reference: "ext_9",
      lookup_key: "credits",
      quantity: 3,
      consume: true,
      idempotency_key: "run-42",
    });
  });

  test("rejects a call with two customer references", () => {
    const { http, calls } = setup(ok(checkAllowed()));
    invalid(
      () => new EntitlementsResource(http).check({ customer_id: "cus_1", customer_external_reference: "ext", lookup_key: "seats" }),
      "entitlements.check params",
    );
    expect(calls).toHaveLength(0);
  });

  test("rejects consume without an idempotency key", () => {
    const { http } = setup(ok(checkAllowed()));
    invalid(
      () => new EntitlementsResource(http).check({ customer_id: "cus_1", lookup_key: "credits", consume: true }),
      "idempotency_key is required",
    );
  });
});

describe("customer entitlements", () => {
  test("active lists the resolved entitlements of a customer", async () => {
    const { http, calls } = setup(ok([resolvedEntitlement()]));
    const entries = await new CustomerEntitlementsResource(http).active("cus_1", { account_id: "acc_1" });
    expect(entries[0]?.sources[0]?.type).toBe("grant");
    expect(calls[0]?.url).toBe("http://api.test/v1/customers/cus_1/active-entitlements?account_id=acc_1");
  });

  test("grants list is paginated and newest first from the API", async () => {
    const { http, calls } = setup(page([grant()]));
    const result = await new CustomerEntitlementsResource(http).grants.list("cus_1", { page: 1, limit: 10 });
    expect(result.data[0]?.mode).toBe("add");
    expect(calls[0]?.url).toBe("http://api.test/v1/customers/cus_1/entitlement-grants?page=1&limit=10");
  });

  test("grants create serializes Date values as ISO strings", async () => {
    const { http, calls } = setup(ok(grant({ mode: "replace", reason: "deal" }), 201));
    await new CustomerEntitlementsResource(http).grants.create("cus_1", {
      feature_id: "feat_1",
      value: { type: "boolean" },
      mode: "replace",
      reason: "deal",
      starts_at: new Date("2026-02-01T00:00:00.000Z"),
      expires_at: "2026-03-01T00:00:00.000Z",
    });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/customers/cus_1/entitlement-grants");
    expect(calls[0]?.body).toEqual({
      feature_id: "feat_1",
      value: { type: "boolean" },
      mode: "replace",
      reason: "deal",
      starts_at: "2026-02-01T00:00:00.000Z",
      expires_at: "2026-03-01T00:00:00.000Z",
    });
  });

  test("grants create rejects an expiry before the start", () => {
    const { http, calls } = setup(ok(grant(), 201));
    invalid(
      () =>
        new CustomerEntitlementsResource(http).grants.create("cus_1", {
          feature_id: "feat_1",
          value: { type: "boolean" },
          starts_at: "2026-02-01T00:00:00.000Z",
          expires_at: "2026-01-01T00:00:00.000Z",
        }),
      "expires_at must be after starts_at",
    );
    expect(calls).toHaveLength(0);
  });

  test("grants revoke uses DELETE on the grant", async () => {
    const { http, calls } = setup(ok(grant({ expires_at: "2026-01-05T00:00:00.000Z" })));
    const revoked = await new CustomerEntitlementsResource(http).grants.revoke("cus_1", "grant_1");
    expect(revoked.expires_at).toBe("2026-01-05T00:00:00.000Z");
    expect(calls[0]).toMatchObject({ method: "DELETE", url: "http://api.test/v1/customers/cus_1/entitlement-grants/grant_1" });
  });

  test("credit ledger list filters by feature lookup key", async () => {
    const { http, calls } = setup(page([creditLedgerEntry()]));
    const result = await new CustomerEntitlementsResource(http).creditLedger.list("cus_1", { feature: "ai_tokens", limit: 100 });
    expect(result.data[0]?.type).toBe("GRANT");
    expect(queryOf(calls[0]!.url)).toEqual({ feature: "ai_tokens", limit: "100" });
  });

  test("credit ledger list rejects a limit above 100", () => {
    const { http, calls } = setup(page([]));
    invalid(() => new CustomerEntitlementsResource(http).creditLedger.list("cus_1", { limit: 101 }), "customers.entitlements.creditLedger.list params");
    expect(calls).toHaveLength(0);
  });

  test("credit ledger adjust posts a signed decimal with an idempotency key", async () => {
    const { http, calls } = setup(ok(creditAdjustment(), 201));
    const result = await new CustomerEntitlementsResource(http).creditLedger.adjust("cus_1", {
      feature: "ai_tokens",
      amount: "-5",
      reason: "support credit",
      idempotency_key: "adj-1",
    });
    expect(result).toMatchObject({ balance: "95", replayed: false });
    expect(calls[0]?.url).toBe("http://api.test/v1/customers/cus_1/credit-ledger/adjustments");
    expect(calls[0]?.body).toEqual({ feature: "ai_tokens", amount: "-5", reason: "support credit", idempotency_key: "adj-1" });
  });

  test.each(["0", "-0", "0.000", "-0.000000000", "00"])("credit ledger adjust rejects the zero amount %p before sending", (amount) => {
    const { http, calls } = setup(ok(creditAdjustment(), 201));
    invalid(
      () =>
        new CustomerEntitlementsResource(http).creditLedger.adjust("cus_1", {
          feature: "ai_tokens",
          amount,
          reason: "support credit",
          idempotency_key: "adj-1",
        }),
      "must be non-zero",
    );
    expect(calls).toHaveLength(0);
  });

  test.each(["0.5", "-0.000000001", "10"])("credit ledger adjust accepts the non-zero amount %p", async (amount) => {
    const { http, calls } = setup(ok(creditAdjustment(), 201));
    await new CustomerEntitlementsResource(http).creditLedger.adjust("cus_1", {
      feature: "ai_tokens",
      amount,
      reason: "support credit",
      idempotency_key: "adj-1",
    });
    expect(calls).toHaveLength(1);
  });

  test("credit ledger adjust rejects a number where a decimal string is required", () => {
    const { http, calls } = setup(ok(creditAdjustment(), 201));
    invalid(
      () =>
        new CustomerEntitlementsResource(http).creditLedger.adjust("cus_1", {
          feature: "ai_tokens",
          amount: -5 as unknown as string,
          reason: "support credit",
          idempotency_key: "adj-1",
        }),
      "customers.entitlements.creditLedger.adjust params",
    );
    expect(calls).toHaveLength(0);
  });
});

describe("meters", () => {
  test("create posts the meter and sends account_id as a query", async () => {
    const { http, calls } = setup(ok(meter(), 201));
    const created = await new MetersResource(http).create({
      account_id: "acc_1",
      event_name: "api.call",
      display_name: "API calls",
      aggregation: "sum",
    });
    expect(created.event_name).toBe("api.call");
    expect(calls[0]?.url).toBe("http://api.test/v1/billing/meters?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ event_name: "api.call", display_name: "API calls", aggregation: "sum" });
  });

  test("rejects an event name with capitals", () => {
    const { http, calls } = setup(ok(meter(), 201));
    invalid(
      () => new MetersResource(http).create({ event_name: "API.Call", display_name: "x", aggregation: "sum" }),
      "meters.create params",
    );
    expect(calls).toHaveLength(0);
  });

  test("list filters by status", async () => {
    const { http, calls } = setup(page([meter()]));
    await new MetersResource(http).list({ status: "active" });
    expect(calls[0]).toMatchObject({ method: "GET", url: "http://api.test/v1/billing/meters?status=active" });
  });

  test("retrieve and update", async () => {
    const { http, calls } = setup(ok(meter()), ok(meter({ display_name: "Calls" })));
    await new MetersResource(http).retrieve("met_1");
    const updated = await new MetersResource(http).update("met_1", { display_name: "Calls", account_id: "acc_1" });
    expect(updated.display_name).toBe("Calls");
    expect(calls[0]).toMatchObject({ method: "GET", url: "http://api.test/v1/billing/meters/met_1" });
    expect(calls[1]).toMatchObject({ method: "PATCH", url: "http://api.test/v1/billing/meters/met_1?account_id=acc_1" });
    expect(calls[1]?.body).toEqual({ display_name: "Calls" });
  });

  test("deactivate and reactivate are POST actions", async () => {
    const { http, calls } = setup(ok(meter({ status: "inactive" })), ok(meter()));
    expect((await new MetersResource(http).deactivate("met_1")).status).toBe("inactive");
    expect((await new MetersResource(http).reactivate("met_1")).status).toBe("active");
    expect(calls[0]).toMatchObject({ method: "POST", url: "http://api.test/v1/billing/meters/met_1/deactivate" });
    expect(calls[1]).toMatchObject({ method: "POST", url: "http://api.test/v1/billing/meters/met_1/reactivate" });
  });

  test("event summaries pass the customer and the window", async () => {
    const { http, calls } = setup(ok([meterSummary()]));
    const summaries = await new MetersResource(http).eventSummaries("met_1", {
      customer_id: "cus_1",
      start_time: "2026-01-01T00:00:00+03:00",
      end_time: "2026-01-02T00:00:00+03:00",
      value_grouping_window: "hour",
    });
    expect(summaries[0]?.value).toBe("12.5");
    expect(queryOf(calls[0]!.url)).toEqual({
      customer_id: "cus_1",
      start_time: "2026-01-01T00:00:00+03:00",
      end_time: "2026-01-02T00:00:00+03:00",
      value_grouping_window: "hour",
    });
  });

  test("event summaries reject a time without offset", () => {
    const { http, calls } = setup(ok([meterSummary()]));
    invalid(
      () =>
        new MetersResource(http).eventSummaries("met_1", {
          customer_id: "cus_1",
          start_time: "2026-01-01T00:00:00",
          end_time: "2026-01-02T00:00:00Z",
        }),
      "meters.eventSummaries params",
    );
    expect(calls).toHaveLength(0);
  });
});

describe("meter events", () => {
  const event = {
    event_name: "api.call",
    timestamp: "2026-01-01T10:00:00.000Z",
    identifier: "req_1",
    payload: { customer_id: "cus_1", value: 1 },
  };

  test("a batch posts the events and returns one result per event", async () => {
    const { http, calls } = setup(
      ok([ingestItem(), ingestItem({ index: 1, id: null, status: "duplicate" }), ingestItem({ index: 2, id: null, status: "invalid", error: { code: "timestamp_out_of_range", message: "old" } })], 202),
    );
    const items = await new MeterEventsResource(http).ingest({ account_id: "acc_1", events: [event, event, event] });
    expect(items.map((item) => item.status)).toEqual(["accepted", "duplicate", "invalid"]);
    expect(calls[0]?.url).toBe("http://api.test/v1/billing/meter-events?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ events: [event, event, event] });
  });

  test("a single event is the body itself, without account_id", async () => {
    const { http, calls } = setup(ok([ingestItem()], 202));
    await new MeterEventsResource(http).ingest({ account_id: "acc_1", ...event });
    expect(calls[0]?.url).toBe("http://api.test/v1/billing/meter-events?account_id=acc_1");
    expect(calls[0]?.body).toEqual(event);
  });

  test("a single invalid event fails with the API error", async () => {
    const { http } = setup(fail(400, "invalid event"));
    let thrown: unknown;
    try {
      await new MeterEventsResource(http).ingest(event);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(HsrcpayApiError);
  });

  test("a batch above 500 events is rejected before any request", () => {
    const { http, calls } = setup(ok([], 202));
    const events = Array.from({ length: 501 }, () => event);
    invalid(() => new MeterEventsResource(http).ingest({ events }), "meterEvents.ingest params");
    expect(calls).toHaveLength(0);
  });
});

describe("customer credits", () => {
  test("balance lists the currency balances", async () => {
    const { http, calls } = setup(ok([customerCreditBalance()]));
    const balances = await new CustomerCreditsResource(http).balance("cus_1", { currency: "USD" });
    expect(balances[0]?.amount).toBe("1500");
    expect(calls[0]).toMatchObject({ method: "GET", url: "http://api.test/v1/customers/cus_1/credits/balance?currency=USD" });
  });

  test("transactions are paginated and filtered by type", async () => {
    const { http, calls } = setup(page([customerCreditTransaction()]));
    const result = await new CustomerCreditsResource(http).transactions("cus_1", { type: "ISSUE", page: 1, limit: 20 });
    expect(result.data[0]?.type).toBe("ISSUE");
    expect(queryOf(calls[0]!.url)).toEqual({ type: "ISSUE", page: "1", limit: "20" });
  });

  test("issue posts a positive amount in minor units", async () => {
    const { http, calls } = setup(ok(customerCreditTransaction(), 200));
    const tx = await new CustomerCreditsResource(http).issue("cus_1", {
      currency: "USD",
      amount: 500,
      reason: "MANUAL",
      metadata: { ticket: "T-1" },
    });
    expect(tx.amount).toBe("500");
    expect(calls[0]).toMatchObject({ method: "POST", url: "http://api.test/v1/customers/cus_1/credits/issue" });
    expect(calls[0]?.body).toEqual({ currency: "USD", amount: 500, reason: "MANUAL", metadata: { ticket: "T-1" } });
  });

  test("issue rejects a zero amount", () => {
    const { http, calls } = setup(ok(customerCreditTransaction()));
    invalid(
      () => new CustomerCreditsResource(http).issue("cus_1", { currency: "USD", amount: 0, reason: "MANUAL" }),
      "customers.credits.issue params",
    );
    expect(calls).toHaveLength(0);
  });

  test("apply posts the invoice and the cap", async () => {
    const { http, calls } = setup(ok(customerCreditTransaction({ type: "APPLY", amount: "-200", invoice_id: "inv_1" })));
    const tx = await new CustomerCreditsResource(http).apply("cus_1", { invoice_id: "inv_1", max_amount: "200" });
    expect(tx.type).toBe("APPLY");
    expect(calls[0]).toMatchObject({ method: "POST", url: "http://api.test/v1/customers/cus_1/credits/apply" });
    expect(calls[0]?.body).toEqual({ invoice_id: "inv_1", max_amount: "200" });
  });

  test("adjust posts a signed non-zero amount", async () => {
    const { http, calls } = setup(ok(customerCreditTransaction({ type: "ADJUST", amount: "-100", reason: "MANUAL" })));
    const tx = await new CustomerCreditsResource(http).adjust("cus_1", { currency: "USD", amount: "-100" });
    expect(tx.type).toBe("ADJUST");
    expect(calls[0]).toMatchObject({ method: "POST", url: "http://api.test/v1/customers/cus_1/credits/adjust" });
    expect(calls[0]?.body).toEqual({ currency: "USD", amount: "-100" });
  });

  test("adjust rejects a zero amount", () => {
    const { http, calls } = setup(ok(customerCreditTransaction({ type: "ADJUST" })));
    invalid(() => new CustomerCreditsResource(http).adjust("cus_1", { currency: "USD", amount: 0 }), "customers.credits.adjust params");
    expect(calls).toHaveLength(0);
  });
});
