/** Subscriptions, invoices, billing settings, meters and meter events: request shape, validation and replies. */
import { describe, expect, test } from "bun:test";
import { HsrcpayApiError, HsrcpayClient, HsrcpayValidationError, type UpdateBillingSettingsParams } from "../src";
import { invoice, invoiceLine, subscription, subscriptionChange } from "./fixtures.billing";
import {
  defaultBillingSettings,
  meterEventIngestItemSample,
  meterEventSample,
  meterEventSummarySample,
  meterSample,
} from "./fixtures.billing-group";
import { mockFetch, ok, page, queryOf } from "./helpers";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return {
    client: new HsrcpayClient({
      apiKey: "sk_test_k",
      baseUrl: "http://api.test",
      fetch: mock.fetch,
      retryDelayMs: 1,
      validateResponses: true,
    }),
    calls: mock.calls,
  };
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

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const envelopeError = (status: number, message: string, details: unknown = null) =>
  json(status, { message, success: false, error: { code: status, message, details } });
const manyKeys = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`k${i}`, i]));

describe("subscriptions", () => {
  test("resume sends no body", async () => {
    const { client, calls } = setup(ok(subscription({ cancel_at_period_end: false })));
    await client.subscriptions.resume("sub_1");
    expect(calls[0]!.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/subscriptions/sub_1/resume");
    expect(calls[0]!.body).toBeUndefined();
    expect(calls[0]!.headers["Content-Type"]).toBeUndefined();
  });

  test("metadata has no key limit, like the API", async () => {
    const { client, calls } = setup(ok(subscription(), 201), ok(subscription()));
    await client.subscriptions.create({
      customer_id: "cus_1",
      currency: "TRY",
      items: [{ price_id: "price_1", metadata: manyKeys(150) }],
      metadata: manyKeys(150),
    });
    await client.subscriptions.update("sub_1", { metadata: manyKeys(101) });
    expect(Object.keys((calls[0]!.body as { metadata: object }).metadata)).toHaveLength(150);
    expect(Object.keys((calls[1]!.body as { subscription: { metadata: object } }).subscription.metadata)).toHaveLength(101);
  });

  test("an immediate change waiting for its invoice comes back pending_payment", async () => {
    const { client } = setup(ok(subscriptionChange({ status: "pending_payment", invoice_id: "inv_9", proration_amount: 1500 }), 201));
    const change = await client.subscriptions.changes.schedule("sub_1", { change_type: "replace_item", item_id: "si_1", price_id: "price_2" });
    expect(change.status).toBe("pending_payment");
    expect(change.invoice_id).toBe("inv_9");
  });

  test("changes.cancel surfaces the 409 of a change already paid and applied", async () => {
    const { client } = setup(envelopeError(409, "The change was already paid and applied"));
    const error = await client.subscriptions.changes.cancel("sub_1", "sc_1").catch((e) => e);
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect((error as HsrcpayApiError).status).toBe(409);
  });

  test("an immediate cancel returns the canceled subscription", async () => {
    const { client, calls } = setup(ok(subscription({ status: "canceled", canceled_at: "2026-01-10T00:00:00.000Z" })));
    const result = await client.subscriptions.cancel("sub_1", { prorate: true, canceled_reason: "moved" });
    expect(calls[0]!.body).toEqual({ cancel: { prorate: true, canceled_reason: "moved" } });
    expect(result.status).toBe("canceled");
  });
});

describe("invoices", () => {
  test.each([
    ["finalize", "finalize"],
    ["markPaid", "mark-paid"],
    ["markUncollectible", "mark-uncollectible"],
    ["void", "void"],
  ] as const)("%s posts without a body", async (method, segment) => {
    const { client, calls } = setup(ok(invoice()));
    await client.invoices[method]("inv_1");
    expect(calls[0]!.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe(`/v1/invoices/inv_1/${segment}`);
    expect(calls[0]!.body).toBeUndefined();
  });

  test.each([
    ["markPaid", "uncollectible", "paid"],
    ["void", "uncollectible", "void"],
  ] as const)("%s works on an %s invoice", async (method, _from, to) => {
    const { client } = setup(ok(invoice({ status: to })));
    expect((await client.invoices[method]("inv_1")).status).toBe(to);
  });

  test("create lines accept a null quantity and a meter_id", async () => {
    const { client, calls } = setup(ok(invoice(), 201));
    await client.invoices.create({
      customer_id: "cus_1",
      currency: "TRY",
      lines: [{ type: "custom", description: "Setup", quantity: null, amount: 1000, currency: "TRY", meter_id: null }],
    });
    expect((calls[0]!.body as { lines: unknown[] }).lines[0]).toEqual({
      type: "custom",
      description: "Setup",
      quantity: null,
      amount: 1000,
      currency: "TRY",
      meter_id: null,
    });
  });

  test("lines.add refuses a null quantity and a meter_id, like the API", () => {
    const { client, calls } = setup(ok(invoiceLine(), 201));
    const line = { type: "custom" as const, description: "x", amount: 1, currency: "TRY" as const };
    invalid(() => client.invoices.lines.add("inv_1", { ...line, quantity: null } as never), "invoices.lines.add params");
    invalid(() => client.invoices.lines.add("inv_1", { ...line, meter_id: "mtr_1" } as never), "invoices.lines.add params");
    expect(calls).toHaveLength(0);
  });

  test("lines.update accepts a null quantity and a meter_id", async () => {
    const { client, calls } = setup(ok(invoiceLine({ quantity: null })));
    await client.invoices.lines.update("inv_1", "il_1", { quantity: null, meter_id: "mtr_1" });
    expect(calls[0]!.body).toEqual({ line: { quantity: null, meter_id: "mtr_1" } });
  });

  test("invoice and line metadata have no key limit", async () => {
    const { client, calls } = setup(ok(invoice(), 201));
    await client.invoices.create({
      customer_id: "cus_1",
      currency: "TRY",
      metadata: manyKeys(120),
      lines: [{ type: "tax", description: "VAT", amount: 200, currency: "TRY", metadata: manyKeys(120) }],
    });
    expect(Object.keys((calls[0]!.body as { metadata: object }).metadata)).toHaveLength(120);
  });

  test("delete of a non-draft surfaces the 400", async () => {
    const { client, calls } = setup(envelopeError(400, "Only draft invoices can be deleted"));
    const error = await client.invoices.delete("inv_1").catch((e) => e);
    expect(calls[0]!.method).toBe("DELETE");
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect((error as HsrcpayApiError).status).toBe(400);
    expect((error as HsrcpayApiError).message).toBe("Only draft invoices can be deleted");
  });

  test("create with a platform line type exposes system_line_type_not_allowed from the envelope", async () => {
    const { client } = setup(
      envelopeError(400, "This line type is generated by the platform and cannot be added manually", {
        code: "system_line_type_not_allowed",
      }),
    );
    const error = await client.invoices
      .create({ customer_id: "cus_1", currency: "TRY", lines: [{ type: "usage", description: "x", amount: 1, currency: "TRY" }] })
      .catch((e) => e);
    expect((error as HsrcpayApiError).status).toBe(400);
    expect((error as HsrcpayApiError).errorCode).toBe("system_line_type_not_allowed");
  });

  test("lines.remove of a platform line exposes system_line_not_removable", async () => {
    const { client } = setup(json(409, { code: "system_line_not_removable" }));
    const error = await client.invoices.lines.remove("inv_1", "il_1").catch((e) => e);
    expect((error as HsrcpayApiError).status).toBe(409);
    expect((error as HsrcpayApiError).errorCode).toBe("system_line_not_removable");
  });

  test("a usage line carries the scaled usage_quantity and the exact quantity_decimal", async () => {
    const line = invoiceLine({ type: "usage", quantity: null, quantity_decimal: "1.5", usage_quantity: 1_500_000_000, meter_id: "mtr_1" });
    const { client } = setup(ok(invoice({ lines: [line] })));
    const result = await client.invoices.retrieve("inv_1");
    expect(result.lines[0]!.usage_quantity).toBe(1_500_000_000);
    expect(result.lines[0]!.quantity_decimal).toBe("1.5");
  });
});

describe("billing settings", () => {
  test("retrieve without account_id sends no query", async () => {
    const { client, calls } = setup(ok(defaultBillingSettings()));
    const settings = await client.billingSettings.retrieve();
    expect(calls[0]!.method).toBe("GET");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/billing/settings");
    expect(queryOf(calls[0]!.url)).toEqual({});
    expect(settings.collection.days_until_due).toBe(7);
  });

  test("update sends every section it is given", async () => {
    const { client, calls } = setup(ok(defaultBillingSettings()));
    const patch: UpdateBillingSettingsParams = {
      collection: { default_behavior: "email", days_until_due: 14 },
      dunning: { retry_schedule_days: [1, 2, 3, 4, 5, 6, 7, 8], end_action: "mark_unpaid", retry_hard_declines: true, continue_renewals_while_past_due: true },
      trial: { end_without_payment_method: "cancel", reminder_days_before: 0 },
      renewal: { reminder_days_before: 60 },
      proration: { default_behavior: "always_invoice" },
      invoice: { number_prefix: "ACME-2026" },
      customer_emails: { enabled: false, receipt: false },
    };
    await client.billingSettings.update(patch);
    expect(calls[0]!.method).toBe("PATCH");
    expect(queryOf(calls[0]!.url)).toEqual({});
    expect(calls[0]!.body).toEqual(patch);
  });

  test("update validates the same bounds as the API", () => {
    const { client, calls } = setup(ok(defaultBillingSettings()));
    const s = client.billingSettings;
    invalid(() => s.update({ collection: { days_until_due: 366 } }), "billingSettings.update params");
    invalid(() => s.update({ collection: { default_behavior: "sms" as never } }), "billingSettings.update params");
    invalid(() => s.update({ dunning: { retry_schedule_days: [0] } }), "billingSettings.update params");
    invalid(() => s.update({ dunning: { retry_schedule_days: [61] } }), "billingSettings.update params");
    invalid(() => s.update({ dunning: { end_action: "suspend" as never } }), "billingSettings.update params");
    invalid(() => s.update({ trial: { reminder_days_before: 31 } }), "billingSettings.update params");
    invalid(() => s.update({ renewal: { reminder_days_before: 61 } }), "billingSettings.update params");
    invalid(() => s.update({ invoice: { number_prefix: "ABCDEFGHIJKLM" } }), "billingSettings.update params");
    invalid(() => s.update({ invoice: { number_prefix: "-INV" } }), "billingSettings.update params");
    invalid(() => s.update({ customer_emails: { sms: true } } as never), "billingSettings.update params");
    invalid(() => s.update({ taxes: {} } as never), "billingSettings.update params");
    expect(calls).toHaveLength(0);
  });

  test("unknown fields in a settings section are kept on the reply", async () => {
    const reply = defaultBillingSettings();
    const { client } = setup(ok({ ...reply, collection: { ...reply.collection, grace_days: 2 } }));
    const settings = await client.billingSettings.retrieve();
    expect((settings.collection as Record<string, unknown>).grace_days).toBe(2);
  });
});

describe("meters", () => {
  test("create sends only the given fields and account_id in the query", async () => {
    const { client, calls } = setup(ok(meterSample(), 201));
    await client.meters.create({ account_id: "acc_1", event_name: "api.call", display_name: "API calls", aggregation: "count" });
    expect(calls[0]!.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/billing/meters");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]!.body).toEqual({ event_name: "api.call", display_name: "API calls", aggregation: "count" });
  });

  test("create validates event_name, keys and aggregation", () => {
    const { client, calls } = setup(ok(meterSample(), 201));
    const base = { event_name: "api.call", display_name: "API calls", aggregation: "sum" as const };
    invalid(() => client.meters.create({ ...base, event_name: "" }), "meters.create params");
    invalid(() => client.meters.create({ ...base, event_name: "_api" }), "meters.create params");
    invalid(() => client.meters.create({ ...base, event_name: "a".repeat(129) }), "meters.create params");
    invalid(() => client.meters.create({ ...base, display_name: "" }), "meters.create params");
    invalid(() => client.meters.create({ ...base, aggregation: "avg" as never }), "meters.create params");
    invalid(() => client.meters.create({ ...base, value_key: "k".repeat(129) }), "meters.create params");
    expect(calls).toHaveLength(0);
  });

  test("a taken event_name surfaces event_name_taken", async () => {
    const { client } = setup(envelopeError(409, "Event name is already used by another meter", { code: "event_name_taken" }));
    const error = await client.meters.create({ event_name: "api.call", display_name: "x", aggregation: "sum" }).catch((e) => e);
    expect((error as HsrcpayApiError).status).toBe(409);
    expect((error as HsrcpayApiError).errorCode).toBe("event_name_taken");
  });

  test("list sends status and paging as query", async () => {
    const { client, calls } = setup(page([meterSample()]));
    const result = await client.meters.list({ status: "inactive", page: 2, limit: 5, account_id: "acc_1" });
    expect(queryOf(calls[0]!.url)).toEqual({ status: "inactive", page: "2", limit: "5", account_id: "acc_1" });
    expect(result.data[0]!.id).toBe("mtr_1");
  });

  test.each(["retrieve", "deactivate", "reactivate"] as const)("%s sends account_id in the query", async (method) => {
    const { client, calls } = setup(ok(meterSample()));
    await client.meters[method]("mtr_1", { account_id: "acc_1" });
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]!.body).toBeUndefined();
    invalid(() => client.meters[method]("", {}), "meterId");
  });

  test("update sends the patch flat and account_id in the query", async () => {
    const { client, calls } = setup(ok(meterSample({ status: "inactive" })));
    await client.meters.update("mtr_1", { account_id: "acc_1", status: "inactive", aggregation: "sum" });
    expect(calls[0]!.method).toBe("PATCH");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]!.body).toEqual({ status: "inactive", aggregation: "sum" });
  });

  test("a changed fixed field surfaces immutable_field and the field", async () => {
    const { client } = setup(json(400, { code: "immutable_field", field: "aggregation" }));
    const error = await client.meters.update("mtr_1", { aggregation: "max" }).catch((e) => e);
    expect((error as HsrcpayApiError).status).toBe(400);
    expect((error as HsrcpayApiError).errorCode).toBe("immutable_field");
    expect((error as HsrcpayApiError).details).toEqual({ field: "aggregation" });
  });

  test("eventSummaries sends the range as query and returns decimal strings", async () => {
    const { client, calls } = setup(ok([meterEventSummarySample()]));
    const summaries = await client.meters.eventSummaries("mtr_1", {
      customer_id: "cus_1",
      start_time: "2026-01-01T00:00:00Z",
      end_time: "2026-01-08T00:00:00+03:00",
      value_grouping_window: "hour",
    });
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/billing/meters/mtr_1/event-summaries");
    expect(queryOf(calls[0]!.url)).toEqual({
      customer_id: "cus_1",
      start_time: "2026-01-01T00:00:00Z",
      end_time: "2026-01-08T00:00:00+03:00",
      value_grouping_window: "hour",
    });
    expect(summaries[0]!.value).toBe("12.5");
  });
});

describe("meter events", () => {
  test("a batch answers per item with 202", async () => {
    const items = [meterEventIngestItemSample(), meterEventIngestItemSample({ index: 1, status: "duplicate" })];
    const { client, calls } = setup(ok(items, 202));
    const result = await client.meterEvents.ingest({ events: [meterEventSample(), meterEventSample()] });
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/billing/meter-events");
    expect(queryOf(calls[0]!.url)).toEqual({});
    expect(result.map((item) => item.status)).toEqual(["accepted", "duplicate"]);
  });

  test("an invalid item of a batch keeps its error", async () => {
    const item = meterEventIngestItemSample({ id: null, status: "invalid", error: { code: "timestamp_out_of_range", message: "too old" } });
    const { client } = setup(ok([item], 202));
    const [result] = await client.meterEvents.ingest({ events: [meterEventSample()] });
    expect(result!.error).toEqual({ code: "timestamp_out_of_range", message: "too old" });
  });

  test("a single invalid event is an API error with code and message", async () => {
    const { client } = setup(json(400, { code: "payload_too_large", message: "payload exceeds 4096 bytes" }));
    const error = await client.meterEvents.ingest(meterEventSample()).catch((e) => e);
    expect((error as HsrcpayApiError).status).toBe(400);
    expect((error as HsrcpayApiError).errorCode).toBe("payload_too_large");
    expect((error as HsrcpayApiError).message).toBe("payload exceeds 4096 bytes");
  });

  test("events are checked before sending", () => {
    const { client, calls } = setup(ok([]));
    invalid(() => client.meterEvents.ingest({ events: [] }), "meterEvents.ingest params");
    invalid(() => client.meterEvents.ingest(meterEventSample({ timestamp: "2026-01-01 10:00" }) as never), "meterEvents.ingest params");
    invalid(() => client.meterEvents.ingest(meterEventSample({ identifier: "" }) as never), "meterEvents.ingest params");
    invalid(() => client.meterEvents.ingest(meterEventSample({ identifier: "x".repeat(256) }) as never), "meterEvents.ingest params");
    invalid(() => client.meterEvents.ingest(meterEventSample({ event_name: "e".repeat(129) }) as never), "meterEvents.ingest params");
    expect(calls).toHaveLength(0);
  });

  test("a null identifier is accepted", async () => {
    const { client, calls } = setup(ok([meterEventIngestItemSample()], 202));
    await client.meterEvents.ingest(meterEventSample({ identifier: null }) as never);
    expect((calls[0]!.body as { identifier: unknown }).identifier).toBeNull();
  });

  test("a POST without an idempotency key is not retried on 503", async () => {
    const { client, calls } = setup(json(503, { message: "busy" }), ok([meterEventIngestItemSample()], 202));
    await expect(client.meterEvents.ingest(meterEventSample() as never)).rejects.toBeInstanceOf(HsrcpayApiError);
    expect(calls).toHaveLength(1);
  });
});
