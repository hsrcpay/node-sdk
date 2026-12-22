/** Catalog-checkout group: requests must satisfy the backend schemas, replies both sides' schemas. */
import { describe, expect, test } from "bun:test";
import {
  CheckoutSessionCustomFieldsSchemaType,
  CheckoutSessionLineItemCatalogPriceInterval,
  CheckoutSessionSchema,
  CreateProductParamsSchema,
  HsrcpayClient,
  HsrcpayPublicClient,
  PaymentLinkOpenResultSchema,
  PaymentLinkSchema,
  PaymentLinkStatsSchema,
  PaymentLinkStatus,
  ProductFeatureSchema,
  ResolvedEntitlementFeatureAggregation,
  ResolvedEntitlementFeatureConfigKind,
  ResolvedEntitlementFeatureSchema,
  ResolvedEntitlementFeatureType,
  RoutingPolicyVersionStatus,
} from "../../src";
import { feature, productFeature } from "../fixtures.entitlements";
import { paymentLink, paymentLinkStats } from "../fixtures.account";
import {
  hostedCheckoutSession,
  paymentLinkCustomField,
  paymentLinkLineItem,
} from "../fixtures.catalog-checkout";
import { checkoutSession } from "../fixtures.more";
import { mockFetch, ok, page, queryOf } from "../helpers";
import {
  CC_ENUMS,
  CheckoutCreateCommandAmountSchema,
  CheckoutCustomerAmountRule,
  CheckoutSessionFullDtoSchema,
  FeatureAccountQuerySchema,
  FeatureCreateBodySchema,
  FeatureDtoSchema,
  FeatureListQuerySchema,
  FeatureUpdateBodySchema,
  PaymentLinkCreateBodySchema,
  PaymentLinkCreateQuerySchema,
  PaymentLinkDtoSchema,
  PaymentLinkListQuerySchema,
  PaymentLinkOpenBodySchema,
  PaymentLinkOpenResultDtoSchema,
  PaymentLinkStatsDtoSchema,
  PaymentLinkUpdateBodySchema,
  ProductFeatureDtoSchema,
  ProductFeatureRemoveQuerySchema,
  ProductFeatureUpsertBodySchema,
  ProductImagesInputSchema,
  ProductStatementDescriptorInputSchema,
  ProductUnitLabelInputSchema,
} from "./backend-schemas.catalog-checkout";
import { CheckoutAmountBodySchema, CheckoutCreateBodySchema } from "./backend-schemas.more";

const secret = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return { client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch }), calls: mock.calls };
};

const both = (backend: { safeParse: (v: unknown) => { success: boolean } }, sdk: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => {
  expect(backend.safeParse(value).success).toBe(true);
  expect(sdk.safeParse(value).success).toBe(true);
};

describe("enum parity with the backend", () => {
  test.each([
    ["CheckoutSessionCustomFieldsSchemaType", CheckoutSessionCustomFieldsSchemaType, CC_ENUMS.customFieldType],
    ["CheckoutSessionLineItemCatalogPriceInterval", CheckoutSessionLineItemCatalogPriceInterval, CC_ENUMS.billingPeriodInterval],
    ["CheckoutSessionCustomFieldsSchemaType", CheckoutSessionCustomFieldsSchemaType, CC_ENUMS.customFieldType],
    ["PaymentLinkStatus", PaymentLinkStatus, CC_ENUMS.paymentLinkStatus],
    ["ResolvedEntitlementFeatureType", ResolvedEntitlementFeatureType, CC_ENUMS.featureType],
    ["RoutingPolicyVersionStatus", RoutingPolicyVersionStatus, CC_ENUMS.featureStatus],
    ["ResolvedEntitlementFeatureConfigKind", ResolvedEntitlementFeatureConfigKind, CC_ENUMS.featureConfigKind],
    ["ResolvedEntitlementFeatureAggregation", ResolvedEntitlementFeatureAggregation, CC_ENUMS.featureAggregation],
  ] as const)("%s has exactly the backend values", (_name, sdk, backend) => {
    expect(Object.values(sdk).sort()).toEqual([...backend].sort());
  });
});

describe("checkout sessions", () => {
  test("the hosted checkout read parses on both sides", () => {
    both(CheckoutSessionFullDtoSchema, CheckoutSessionSchema, hostedCheckoutSession());
    both(CheckoutSessionFullDtoSchema, CheckoutSessionSchema, checkoutSession());
  });

  test.each([
    null,
    { type: "three_ds_form", url: "https://acs.example.com/1" },
    { type: "redirect", url: "https://pay.example.com/r" },
    { type: "qr", data: "000201...", expires_at: "2026-01-01T00:10:00.000Z" },
    { type: "qr", data: "000201..." },
    { type: "push_transfer", address: "0xabc", asset: "USDC", network: "base", amount: "29.00", expires_at: "2026-01-01T00:30:00.000Z", memo: "m" },
  ])("payment next action %j", (next_action) => {
    both(CheckoutSessionFullDtoSchema, CheckoutSessionSchema, hostedCheckoutSession({ payment: { id: "pay_1", status: "REQUIRES_ACTION", next_action, wallet_id: "wal_1", wallet_amount: 500 } }));
  });

  test.each(["CREATED", "REQUIRES_PAYMENT_METHOD", "REQUIRES_ACTION", "PROCESSING", "SUCCEEDED", "AUTHORIZED", "CANCELED", "REFUNDED", "EXPIRED"])(
    "payment status %s",
    (status) => {
      both(CheckoutSessionFullDtoSchema, CheckoutSessionSchema, hostedCheckoutSession({ payment: { id: "pay_1", status, next_action: null, wallet_id: null, wallet_amount: 0 } }));
    },
  );

  test("payment null before prepare, method lookup failed, catalog-less line items", () => {
    const sample = hostedCheckoutSession({
      payment: null,
      payment_methods: undefined,
      payment_method_types: undefined,
      custom_fields_schema: null,
      custom_fields_values: null,
    });
    both(CheckoutSessionFullDtoSchema, CheckoutSessionSchema, sample);
  });

  test("catalog intervals are upper case and marketing features plain strings", () => {
    const lower: Record<string, unknown> = hostedCheckoutSession();
    (lower.line_items as { catalog: { price: { interval: string } } }[])[0]!.catalog.price.interval = "month";
    expect(CheckoutSessionFullDtoSchema.safeParse(lower).success).toBe(false);
    expect(CheckoutSessionSchema.safeParse(lower).success).toBe(false);

    const objects: Record<string, unknown> = hostedCheckoutSession();
    (objects.line_items as { catalog: { product: { marketing_features: unknown } } }[])[0]!.catalog.product.marketing_features = [{ name: "x" }];
    expect(CheckoutSessionFullDtoSchema.safeParse(objects).success).toBe(false);
    expect(CheckoutSessionSchema.safeParse(objects).success).toBe(false);
  });

  test("custom field values are scalars only", () => {
    const nested = hostedCheckoutSession({ custom_fields_values: { a: { b: 1 } } });
    expect(CheckoutSessionFullDtoSchema.safeParse(nested).success).toBe(false);
    expect(CheckoutSessionSchema.safeParse(nested).success).toBe(false);
  });

  test("create sends an integer amount the HTTP schema and the use case both accept", async () => {
    const { client, calls } = secret(ok(checkoutSession(), 201));
    await client.checkoutSessions.create({ amount: 2500, currency: "TRY", url: "https://pay.example.com/c" });
    const body = calls[0]!.body as { amount: number };
    expect(CheckoutCreateBodySchema.safeParse(body).success).toBe(true);
    expect(CheckoutCreateCommandAmountSchema.safeParse(body.amount).success).toBe(true);
  });

  test("a fractional amount passes the contract and is refused by the use case", async () => {
    expect(CheckoutCreateCommandAmountSchema.safeParse(25.5).success).toBe(false);
    const { client, calls } = secret(ok(checkoutSession()));
    await client.checkoutSessions.create({ amount: 25.5, currency: "TRY", url: "https://pay.example.com/c" });
    expect(CheckoutCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
  });

  test("updateAmount: positive integers pass; 0 is refused by the use case", async () => {
    const mock = mockFetch(ok(hostedCheckoutSession()));
    const client = new HsrcpayPublicClient({ publishableKey: "pk_test_k", baseUrl: "http://api.test", fetch: mock.fetch });
    await client.checkoutSessions.updateAmount("tok", { amount: 1 });
    expect(CheckoutAmountBodySchema.safeParse(mock.calls[0]!.body).success).toBe(true);
    expect(CheckoutCustomerAmountRule.safeParse(1n).success).toBe(true);

    // 0 passes the body schema; the customer amount rule of the use case refuses it, so the SDK leaves it to the API.
    expect(CheckoutCustomerAmountRule.safeParse(0n).success).toBe(false);
    await client.checkoutSessions.updateAmount("tok", { amount: 0 });
    expect(CheckoutAmountBodySchema.safeParse(mock.calls[1]!.body).success).toBe(true);
  });
});

describe("product field rules are never stricter than the backend", () => {
  const productWith = (fields: Record<string, unknown>) => CreateProductParamsSchema.safeParse({ name: "P", ...fields }).success;

  test.each([
    "https://cdn.example.com/a.png",
    "  https://cdn.example.com/padded.png  ",
    "HTTPS://cdn.example.com/upper.png",
    "http://cdn.example.com/a.png",
    "https://user:pw@cdn.example.com/a.png",
    "/relative.png",
    "javascript:alert(1)",
    `https://cdn.example.com/${"a".repeat(2050)}`,
  ])("image %s", (url) => {
    if (ProductImagesInputSchema.safeParse([url]).success) expect(productWith({ images: [url] })).toBe(true);
  });

  test.each(["ACME", "ACME INC", "  ACME INC  ", ` ${"A".repeat(22)} `, "A".repeat(23)])("statement descriptor %j", (value) => {
    if (ProductStatementDescriptorInputSchema.safeParse(value).success) expect(productWith({ statement_descriptor: value })).toBe(true);
  });

  test.each(["seat", ` ${"a".repeat(12)} `, "a".repeat(13)])("unit label %j", (value) => {
    if (ProductUnitLabelInputSchema.safeParse(value).success) expect(productWith({ unit_label: value })).toBe(true);
  });
});

describe("features", () => {
  test("every request satisfies the backend schemas", async () => {
    const many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i]));
    const { client, calls } = secret(ok(feature()), page([feature()]), ok(feature()), ok(feature()), ok(feature()));
    await client.features.create({
      account_id: "acc_1",
      lookup_key: "api.calls",
      name: "API calls",
      description: null,
      type: "metered",
      aggregation: "sum",
      config_kind: null,
      allowed_values: null,
      unit_label: "call",
      meter_id: "mtr_1",
      metadata: many,
    });
    await client.features.list({ account_id: "acc_1", lookup_key: "seats", type: "capacity", status: "active", page: 1, limit: 5 });
    await client.features.retrieve("feat_1", { account_id: "acc_1" });
    await client.features.update("feat_1", { account_id: "acc_1", name: "Seats", description: null, aggregation: "max", metadata: many, type: "capacity", meter_id: null });
    await client.features.archive("feat_1", { account_id: "acc_1" });

    expect(FeatureCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(FeatureAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(FeatureListQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
    expect(FeatureAccountQuerySchema.safeParse(queryOf(calls[2]!.url)).success).toBe(true);
    expect(FeatureUpdateBodySchema.safeParse(calls[3]!.body).success).toBe(true);
    expect(FeatureAccountQuerySchema.safeParse(queryOf(calls[3]!.url)).success).toBe(true);
    expect(FeatureAccountQuerySchema.safeParse(queryOf(calls[4]!.url)).success).toBe(true);
    expect(calls[4]!.body).toBeUndefined();
  });

  test("feature replies parse on both sides", () => {
    both(FeatureDtoSchema, ResolvedEntitlementFeatureSchema, feature());
    both(FeatureDtoSchema, ResolvedEntitlementFeatureSchema, feature({ type: "config", aggregation: "priority", config_kind: "string_list", allowed_values: ["a", 1, true], unit_label: null }));
  });

  test.each([
    { type: "boolean" },
    { type: "config", value: ["a", "b"] },
    { type: "capacity", limit: "unlimited", per_unit: true },
    { type: "metered", limit: "1000.5", period: "month", on_exceed: "bill", overage_price_id: "price_1", per_unit: false },
    { type: "rate", limit: 10, window: "second", burst: 5 },
    { type: "credit", amount: "100", grant: "per_period", period: "month", rollover: { enabled: true, max: "200" }, expires_after_days: 30 },
  ])("product feature value %j", async (value) => {
    const { client, calls } = secret(ok(productFeature({ value })));
    const row = await client.products.features.set("prod_1", "feat_1", { price_id: null, value: value as never });
    expect(ProductFeatureUpsertBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    both(ProductFeatureDtoSchema, ProductFeatureSchema, row);
  });

  test("product feature list and remove queries", async () => {
    const { client, calls } = secret(ok([productFeature()]), ok(undefined));
    await client.products.features.list("prod_1", { account_id: "acc_1" });
    await client.products.features.remove("prod_1", "feat_1", { account_id: "acc_1", price_id: "price_1" });
    expect(FeatureAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(ProductFeatureRemoveQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
  });
});

describe("payment links", () => {
  test("every request satisfies the backend schemas", async () => {
    const { client, calls } = secret(
      ok(paymentLink()),
      ok(paymentLink()),
      page([paymentLink()]),
      ok(paymentLink()),
      ok(paymentLink({ status: "ARCHIVED" })),
      ok({ checkout_session: checkoutSession(), redirect_url: "https://checkout.example.com/c?token=tok" }),
      ok({ checkout_session: checkoutSession(), redirect_url: "https://checkout.example.com/c?token=tok" }),
      ok(paymentLinkStats()),
    );
    await client.paymentLinks.create({
      account_id: "acc_1",
      name: "Donation",
      currency: "TRY",
      amount_mode: "CUSTOMER_INPUT",
      customer_input_min: "0",
      customer_input_max: "50000",
      customer_input_preset: "5000",
      collect_address: "BOTH",
      collect_phone: true,
      after_completion_type: "REDIRECT",
      after_completion_url: "https://example.com/thanks",
      expires_at: "2099-01-01T00:00:00.000Z",
      metadata: { a: 1 },
    });
    await client.paymentLinks.retrieve("pl_1");
    await client.paymentLinks.list({ account_id: "acc_1", page: 1, limit: 10 });
    await client.paymentLinks.update("pl_1", {
      name: "Pro",
      status: "INACTIVE",
      currency: "USD",
      amount_mode: "FIXED",
      fixed_amount: "2900",
      after_completion_url: null,
      expires_at: null,
      collect_phone: false,
    });
    await client.paymentLinks.archive("pl_1");
    await client.paymentLinks.open("pl_1", { checkout_base_url: "https://checkout.example.com" });
    await client.paymentLinks.open("pl_1");
    await client.paymentLinks.stats("pl_1");

    expect(PaymentLinkCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(PaymentLinkCreateQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(PaymentLinkListQuerySchema.safeParse(queryOf(calls[2]!.url)).success).toBe(true);
    expect(PaymentLinkUpdateBodySchema.safeParse(calls[3]!.body).success).toBe(true);
    expect(calls[4]!.body).toBeUndefined();
    expect(PaymentLinkOpenBodySchema.safeParse(calls[5]!.body).success).toBe(true);
    expect(PaymentLinkOpenBodySchema.safeParse(calls[6]!.body).success).toBe(true);
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      "POST /v1/payment-links",
      "GET /v1/payment-links/pl_1",
      "GET /v1/payment-links",
      "PATCH /v1/payment-links/pl_1",
      "POST /v1/payment-links/pl_1/archive",
      "POST /v1/payment-links/pl_1/open",
      "POST /v1/payment-links/pl_1/open",
      "GET /v1/payment-links/pl_1/stats",
    ]);
  });

  test("payment link replies parse on both sides", () => {
    both(PaymentLinkDtoSchema, PaymentLinkSchema, paymentLink());
    both(
      PaymentLinkDtoSchema,
      PaymentLinkSchema,
      paymentLink({ line_items: [paymentLinkLineItem()], custom_fields: [paymentLinkCustomField(), paymentLinkCustomField({ type: "DROPDOWN", extra: 1 })] }),
    );
    both(PaymentLinkStatsDtoSchema, PaymentLinkStatsSchema, paymentLinkStats());
    both(
      PaymentLinkOpenResultDtoSchema,
      PaymentLinkOpenResultSchema,
      { checkout_session: hostedCheckoutSession(), redirect_url: "https://checkout.example.com/c?token=tok" },
    );
  });

  test("unknown fields on line items and custom fields are kept", () => {
    const parsed = PaymentLinkSchema.parse(paymentLink({ line_items: [paymentLinkLineItem({ new_field: 1 })], custom_fields: [paymentLinkCustomField({ options: ["a"] })] }));
    expect(parsed.line_items?.[0]).toMatchObject({ new_field: 1 });
    expect(parsed.custom_fields?.[0]).toMatchObject({ options: ["a"] });
  });
});
