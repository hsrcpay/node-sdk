/**
 * Contract of subscriptions, invoices, billing settings, meters and meter events against the backend schema copies:
 * the SDK param schemas offer exactly the fields a JSON body can carry, every request the SDK builds parses on the
 * backend, and backend-shaped replies parse in the SDK.
 */
import { describe, expect, test } from "bun:test";
import type { z } from "zod";
import {
  BillingCollectionBehavior,
  BillingDunningEndAction,
  BillingProrationBehavior,
  BillingSettingsSchema,
  BillingTrialEndAction,
  CancelSubscriptionChangeParamsSchema,
  CancelSubscriptionParamsSchema,
  CreateInvoiceLineItemParamsSchema,
  CreateInvoiceParamsSchema,
  CreateMeterParamsSchema,
  CreateSubscriptionParamsSchema,
  HsrcpayClient,
  InvoiceLineItemParamsSchema,
  InvoiceLineItemSchema,
  ListInvoicesParamsSchema,
  ListMetersParamsSchema,
  ListSubscriptionsParamsSchema,
  MeterAggregation,
  MeterEventIngestItemSchema,
  MeterEventIngestStatus,
  MeterEventSummariesParamsSchema,
  MeterEventSummarySchema,
  MeterSchema,
  MeterStatus,
  MeterValueGroupingWindow,
  SubscriptionChangeParamsSchema,
  UpdateBillingSettingsParamsSchema,
  UpdateInvoiceLineItemParamsSchema,
  UpdateInvoiceParamsSchema,
  UpdateMeterParamsSchema,
  UpdateSubscriptionParamsSchema,
} from "../../src";
import { invoice, invoiceLine } from "../fixtures.billing";
import {
  defaultBillingSettings,
  meterEventIngestItemSample,
  meterEventSample,
  meterEventSummarySample,
  meterSample,
} from "../fixtures.billing-group";
import { mockFetch, ok, page, queryOf } from "../helpers";
import {
  InvoiceCreateBodySchema,
  InvoiceDtoSchema,
  InvoiceLineCreateBodySchema,
  InvoiceLineDtoSchema,
  InvoiceLineUpdateBodySchema,
  InvoiceListQuerySchema,
  InvoiceUpdateBodySchema,
  SubscriptionCancelBodySchema,
  SubscriptionChangeBodySchema,
  SubscriptionChangeCancelBodySchema,
  SubscriptionCreateBodySchema,
  SubscriptionListQuerySchema,
  SubscriptionUpdateBodySchema,
} from "./backend-schemas.billing";
import {
  BILLING_GROUP_ENUMS,
  BillingSettingsDtoSchema,
  BillingSettingsPatchBodySchema,
  BillingSettingsQuerySchema,
  MeterAccountQuerySchema,
  MeterCreateBodySchema,
  MeterDtoSchema,
  MeterEventIngestBodySchema,
  MeterEventIngestItemDtoSchema,
  MeterEventItemContract,
  MeterEventSummariesQuerySchema,
  MeterEventSummaryDtoSchema,
  MeterListQuerySchema,
  MeterUpdateBodySchema,
} from "./backend-schemas.billing-group";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return {
    client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1 }),
    calls: mock.calls,
  };
};

type Shaped = { shape: Record<string, unknown> };
const keys = (schema: Shaped, ...drop: string[]) =>
  Object.keys(schema.shape)
    .filter((key) => !drop.includes(key))
    .sort();
const sectionShape = (schema: Shaped, section: string) =>
  (schema.shape[section] as { unwrap: () => { unwrap?: () => Shaped } & Shaped }).unwrap();

/** Fields the backend types as `Date` or `bigint`: a JSON body cannot carry them, so the SDK leaves them out. */
const LINE_NON_JSON = ["quantity_decimal", "period_start", "period_end", "usage_quantity", "usage_period_start", "usage_period_end"];

describe("enum parity with the backend", () => {
  test.each([
    ["BillingCollectionBehavior", BillingCollectionBehavior, BILLING_GROUP_ENUMS.collectionBehavior],
    ["BillingDunningEndAction", BillingDunningEndAction, BILLING_GROUP_ENUMS.dunningEndAction],
    ["BillingTrialEndAction", BillingTrialEndAction, BILLING_GROUP_ENUMS.trialEndAction],
    ["BillingProrationBehavior", BillingProrationBehavior, BILLING_GROUP_ENUMS.prorationBehavior],
    ["MeterAggregation", MeterAggregation, BILLING_GROUP_ENUMS.meterAggregation],
    ["MeterStatus", MeterStatus, BILLING_GROUP_ENUMS.meterStatus],
    ["MeterValueGroupingWindow", MeterValueGroupingWindow, BILLING_GROUP_ENUMS.meterValueGroupingWindow],
    ["MeterEventIngestStatus", MeterEventIngestStatus, BILLING_GROUP_ENUMS.meterEventIngestStatus],
  ] as const)("%s has exactly the backend values", (_name, sdk, backend) => {
    expect(Object.values(sdk).sort()).toEqual([...backend].sort());
  });
});

describe("param schemas offer exactly the JSON fields of the backend", () => {
  test("subscriptions", () => {
    expect(keys(CreateSubscriptionParamsSchema, "account_id")).toEqual(keys(SubscriptionCreateBodySchema, "billing_cycle_anchor"));
    expect(keys(ListSubscriptionsParamsSchema)).toEqual(keys(SubscriptionListQuerySchema));
    expect(keys(UpdateSubscriptionParamsSchema)).toEqual(keys(SubscriptionUpdateBodySchema.shape.subscription));
    expect(keys(CancelSubscriptionParamsSchema)).toEqual(keys(SubscriptionCancelBodySchema.shape.cancel));
    expect(keys(SubscriptionChangeParamsSchema)).toEqual(keys(SubscriptionChangeBodySchema));
    expect(keys(CancelSubscriptionChangeParamsSchema)).toEqual(keys(SubscriptionChangeCancelBodySchema.unwrap()));
  });

  test("invoices", () => {
    const createLine = InvoiceCreateBodySchema.shape.lines.unwrap().element;
    expect(keys(CreateInvoiceParamsSchema, "account_id")).toEqual(keys(InvoiceCreateBodySchema, "due_at"));
    expect(keys(CreateInvoiceLineItemParamsSchema)).toEqual(keys(createLine, ...LINE_NON_JSON));
    expect(keys(InvoiceLineItemParamsSchema)).toEqual(keys(InvoiceLineCreateBodySchema, ...LINE_NON_JSON));
    expect(keys(UpdateInvoiceLineItemParamsSchema)).toEqual(keys(InvoiceLineUpdateBodySchema.shape.line, ...LINE_NON_JSON));
    expect(keys(UpdateInvoiceParamsSchema)).toEqual(keys(InvoiceUpdateBodySchema.shape.invoice, "due_at"));
    expect(keys(ListInvoicesParamsSchema)).toEqual(keys(InvoiceListQuerySchema));
  });

  test("billing settings", () => {
    expect(keys(UpdateBillingSettingsParamsSchema, "account_id")).toEqual(keys(BillingSettingsPatchBodySchema));
    for (const section of Object.keys(BillingSettingsPatchBodySchema.shape)) {
      const sdk = (UpdateBillingSettingsParamsSchema.shape as Record<string, z.ZodType>)[section] as unknown as {
        unwrap: () => Shaped;
      };
      expect(keys(sdk.unwrap())).toEqual(keys(sectionShape(BillingSettingsPatchBodySchema, section) as never));
    }
  });

  test("meters", () => {
    expect(keys(CreateMeterParamsSchema, "account_id")).toEqual(keys(MeterCreateBodySchema));
    expect(keys(UpdateMeterParamsSchema, "account_id")).toEqual(keys(MeterUpdateBodySchema));
    expect(keys(ListMetersParamsSchema)).toEqual(keys(MeterListQuerySchema));
    expect(keys(MeterEventSummariesParamsSchema)).toEqual(keys(MeterEventSummariesQuerySchema));
  });
});

describe("requests the SDK builds parse on the backend", () => {
  test("invoice lines with a null quantity and a meter_id", async () => {
    const { client, calls } = setup(ok(invoice(), 201), ok(invoiceLine()));
    await client.invoices.create({
      customer_id: "cus_1",
      currency: "USD",
      lines: [{ type: "custom", description: "Setup", quantity: null, amount: 1000, currency: "USD", meter_id: null }],
    });
    await client.invoices.lines.update("inv_1", "il_1", { quantity: null, meter_id: "mtr_1", unit_amount: null });
    expect(InvoiceCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(InvoiceLineUpdateBodySchema.safeParse(calls[1]!.body).success).toBe(true);
  });

  test("subscription and invoice metadata with more than 100 keys", async () => {
    const metadata = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, i]));
    const { client, calls } = setup(ok(invoice(), 201));
    await client.invoices.create({ customer_id: "c", currency: "TRY", metadata });
    await client.subscriptions.create({ customer_id: "c", currency: "TRY", items: [{ price_id: "p", metadata }], metadata });
    await client.invoices.update("inv_1", { metadata });
    await client.subscriptions.update("sub_1", { metadata });
    expect(InvoiceCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(SubscriptionCreateBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(InvoiceUpdateBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(SubscriptionUpdateBodySchema.safeParse(calls[3]!.body).success).toBe(true);
  });

  test("billing settings retrieve and update", async () => {
    const { client, calls } = setup(ok(defaultBillingSettings()));
    await client.billingSettings.retrieve({ account_id: "acc_1" });
    await client.billingSettings.update({
      account_id: "acc_1",
      collection: { default_behavior: "manual", days_until_due: 0 },
      dunning: { retry_schedule_days: [], end_action: "keep_past_due" },
      trial: { end_without_payment_method: "cancel" },
      renewal: { reminder_days_before: 0 },
      proration: { default_behavior: "none" },
      invoice: { number_prefix: "A" },
      customer_emails: { trial_ending: false },
    });
    for (const call of calls) expect(BillingSettingsQuerySchema.safeParse(queryOf(call.url)).success).toBe(true);
    expect(calls[0]!.body).toBeUndefined();
    expect(BillingSettingsPatchBodySchema.safeParse(calls[1]!.body).success).toBe(true);
  });

  test("meters", async () => {
    const { client, calls } = setup(ok(meterSample(), 201), page([meterSample()]), ok(meterSample()), ok([meterEventSummarySample()]));
    await client.meters.create({ event_name: "api.call", display_name: "API", aggregation: "last", value_key: "v", customer_key: "c" });
    await client.meters.list({ status: "active", page: 1, limit: 100 });
    await client.meters.update("mtr_1", { display_name: "Calls", event_name: "api.call", value_key: "v", customer_key: "c" });
    await client.meters.eventSummaries("mtr_1", { customer_id: "cus_1", start_time: "2026-01-01T00:00:00Z", end_time: "2026-01-02T00:00:00Z" });
    expect(MeterAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(MeterCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(MeterListQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
    expect(MeterUpdateBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(MeterEventSummariesQuerySchema.safeParse(queryOf(calls[3]!.url)).success).toBe(true);
  });

  test("meter events, single and batch", async () => {
    const { client, calls } = setup(ok([meterEventIngestItemSample()], 202));
    await client.meterEvents.ingest(meterEventSample() as never);
    await client.meterEvents.ingest({ events: [meterEventSample(), meterEventSample({ identifier: null })] });
    for (const call of calls) expect(MeterEventIngestBodySchema.safeParse(call.body).success).toBe(true);
    expect(MeterEventItemContract.safeParse(calls[0]!.body).success).toBe(true);
    for (const event of (calls[1]!.body as { events: unknown[] }).events) {
      expect(MeterEventItemContract.safeParse(event).success).toBe(true);
    }
  });
});

describe("backend replies parse in the SDK", () => {
  test("billing settings defaults", () => {
    const reply = BillingSettingsDtoSchema.parse({});
    expect(reply).toEqual(defaultBillingSettings() as never);
    expect(BillingSettingsSchema.safeParse(reply).success).toBe(true);
  });

  test.each(BILLING_GROUP_ENUMS.meterAggregation)("meter with aggregation %s", (aggregation) => {
    for (const status of BILLING_GROUP_ENUMS.meterStatus) {
      const sample = meterSample({ aggregation, status });
      expect(MeterDtoSchema.safeParse(sample).success).toBe(true);
      expect(MeterSchema.safeParse(sample).success).toBe(true);
    }
  });

  test("meter event summary and ingest items", () => {
    expect(MeterEventSummaryDtoSchema.safeParse(meterEventSummarySample()).success).toBe(true);
    expect(MeterEventSummarySchema.safeParse(meterEventSummarySample()).success).toBe(true);
    for (const status of BILLING_GROUP_ENUMS.meterEventIngestStatus) {
      const item =
        status === "invalid"
          ? meterEventIngestItemSample({ id: null, status, error: { code: "invalid_event", message: "x" } })
          : meterEventIngestItemSample({ status });
      expect(MeterEventIngestItemDtoSchema.safeParse(item).success).toBe(true);
      expect(MeterEventIngestItemSchema.safeParse(item).success).toBe(true);
    }
  });

  test("a usage line with a scaled usage_quantity", () => {
    const line = invoiceLine({ type: "overage", quantity: null, quantity_decimal: "2.5", usage_quantity: 2_500_000_000, meter_id: "mtr_1" });
    expect(InvoiceLineDtoSchema.safeParse(line).success).toBe(true);
    expect(InvoiceLineItemSchema.safeParse(line).success).toBe(true);
    expect(InvoiceDtoSchema.safeParse(invoice({ lines: [line] })).success).toBe(true);
  });
});
