/** Account-infra group: requests must satisfy the backend schemas, replies both sides' schemas. */
import { describe, expect, test } from "bun:test";
import {
  AccountSchema,
  AccountActivityEventSchema,
  ActivityActorType,
  ActivityCategory,
  ActivityOutcome,
  ActivitySeverity,
  CreatePaymentProviderConfigFeeRuleParamsSchema,
  FeeRuleCardOrigin,
  HsrcpayClient,
  PaymentProviderConfigFeeRuleOptionsSchema,
  PaymentProviderConfigFeeRuleViewSchema,
  PaymentProviderConfigRoutingSchema,
  PaymentProviderConfigRoutingStrategy,
  PaymentProviderConfigSchema,
  PaymentProviderConfigStatus,
  PaymentProviderEnvironment,
  PaymentProviderMethodKind,
  PaymentProviderSchema,
  PaymentsSummarySchema,
  ReportExportSchema,
  ReportType,
  SearchCategory,
  UpdatePaymentProviderConfigFeeRuleParamsSchema,
  WebhookDeliveryAttemptStatus,
  WebhookDeliverySchema,
  WebhookDeliveryStatus,
  WebhookSchema,
  WebhookSecretSchema,
} from "../../src";
import { account, activityEvent, paymentsSummary, reportExport, webhook, webhookAttempt, webhookDelivery, webhookSecret } from "../fixtures.account";
import { configRouting, feeRule, feeRuleOptions, feeRuleView, paymentProvider, providerConfig } from "../fixtures.account-infra";
import { mockFetch, ok, page, queryOf } from "../helpers";
import {
  ACCOUNT_INFRA_ENUMS,
  AccountPublicDtoSchema,
  AccountUpdateBodySchema,
  ActivityListQuerySchema,
  AuditEventDtoSchema,
  ConfigCreateBodySchema,
  ConfigCreateQuerySchema,
  ConfigListQuerySchema,
  ConfigRoutingQuerySchema,
  ConfigUpdateBodySchema,
  FeeRuleCreateBodySchema,
  FeeRuleCreateHttpBodySchema,
  FeeRuleOptionsDtoSchema,
  FeeRuleReadDtoSchema,
  FeeRuleUpdateBodySchema,
  FeeRuleUpdateHttpBodySchema,
  PaymentProviderConfigPublicDtoSchema,
  PaymentsSummaryDtoSchema,
  ProviderCatalogGetQuerySchema,
  ProviderCatalogItemPublicDtoSchema,
  ProviderCatalogSearchQuerySchema,
  ReportExportBodySchema,
  ReportExportDtoSchema,
  ReportExportQuerySchema,
  ReportPaymentsSummaryQuerySchema,
  RoutingPolicyConfigReferencesDtoSchema,
  SearchPathSchema,
  SearchQuerySchema,
  SettingsAuditQuerySchema,
  SettingsUpdateBodySchema,
  WebhookAccountQuerySchema,
  WebhookCreateBodySchema,
  WebhookDeliveryAttemptPublicDtoSchema,
  WebhookDeliveryListQuerySchema,
  WebhookDeliveryPublicDtoSchema,
  WebhookPublicDtoSchema,
  WebhookSecretDtoSchema,
  WebhookUpdateBodySchema,
} from "./backend-schemas.account-infra";

const secret = (reply: Response = ok({})) => {
  const mock = mockFetch(reply);
  return { client: new HsrcpayClient({ apiKey: "sk_live_k", baseUrl: "http://api.test", fetch: mock.fetch }), calls: mock.calls };
};

const accepts = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe("enum parity with the backend", () => {
  test.each([
    ["PaymentProviderMethodKind", PaymentProviderMethodKind, ACCOUNT_INFRA_ENUMS.methodKind],
    ["PaymentProviderEnvironment", PaymentProviderEnvironment, ACCOUNT_INFRA_ENUMS.providerEnvironment],
    ["PaymentProviderConfigStatus", PaymentProviderConfigStatus, ACCOUNT_INFRA_ENUMS.configStatus],
    ["FeeRuleCardOrigin", FeeRuleCardOrigin, ACCOUNT_INFRA_ENUMS.cardOrigin],
    ["PaymentProviderConfigRoutingStrategy", PaymentProviderConfigRoutingStrategy, ACCOUNT_INFRA_ENUMS.routingStrategy],
    ["SearchCategory", SearchCategory, ACCOUNT_INFRA_ENUMS.searchCategory],
    ["WebhookDeliveryStatus", WebhookDeliveryStatus, ACCOUNT_INFRA_ENUMS.webhookDeliveryStatus],
    ["WebhookDeliveryAttemptStatus", WebhookDeliveryAttemptStatus, ACCOUNT_INFRA_ENUMS.webhookDeliveryAttemptStatus],
    ["ReportType", ReportType, ACCOUNT_INFRA_ENUMS.reportType],
    ["ActivityCategory", ActivityCategory, ACCOUNT_INFRA_ENUMS.activityCategory],
    ["ActivityOutcome", ActivityOutcome, ACCOUNT_INFRA_ENUMS.activityOutcome],
    ["ActivitySeverity", ActivitySeverity, ACCOUNT_INFRA_ENUMS.activitySeverity],
    ["ActivityActorType", ActivityActorType, ACCOUNT_INFRA_ENUMS.activityActorType],
  ] as const)("%s has exactly the backend values", (_name, sdk, backend) => {
    expect(Object.values(sdk).sort()).toEqual([...backend].sort());
  });
});

describe("response fixtures agree on both sides", () => {
  test.each([
    ["payment provider", ProviderCatalogItemPublicDtoSchema, PaymentProviderSchema, paymentProvider()],
    ["global payment provider", ProviderCatalogItemPublicDtoSchema, PaymentProviderSchema, paymentProvider({ countries: "global" })],
    ["config", PaymentProviderConfigPublicDtoSchema, PaymentProviderConfigSchema, providerConfig()],
    ["config with fee rules", PaymentProviderConfigPublicDtoSchema, PaymentProviderConfigSchema, providerConfig({ fee_rules: [feeRule()] })],
    [
      "config with definition issues and no webhook URL",
      PaymentProviderConfigPublicDtoSchema,
      PaymentProviderConfigSchema,
      providerConfig({ webhook_url: null, definition_issues: [{ path: "credentials.api_key", code: "required", message: "x" }] }),
    ],
    ["fee rule view", FeeRuleReadDtoSchema, PaymentProviderConfigFeeRuleViewSchema, feeRuleView()],
    [
      "fee rule view matching anything",
      FeeRuleReadDtoSchema,
      PaymentProviderConfigFeeRuleViewSchema,
      feeRuleView({ method_key: null, method_kind: null, card_origin: null, currency: null, method_label: "Any method" }),
    ],
    ["fee rule options", FeeRuleOptionsDtoSchema, PaymentProviderConfigFeeRuleOptionsSchema, feeRuleOptions()],
    ["config routing", RoutingPolicyConfigReferencesDtoSchema, PaymentProviderConfigRoutingSchema, configRouting()],
    [
      "config routing without policy",
      RoutingPolicyConfigReferencesDtoSchema,
      PaymentProviderConfigRoutingSchema,
      configRouting({ policy: null, referenced: false, references: [] }),
    ],
    ["webhook", WebhookPublicDtoSchema, WebhookSchema, webhook()],
    ["webhook secret", WebhookSecretDtoSchema, WebhookSecretSchema, webhookSecret()],
    ["webhook delivery", WebhookDeliveryPublicDtoSchema, WebhookDeliverySchema, webhookDelivery()],
    [
      "webhook delivery with attempts",
      WebhookDeliveryPublicDtoSchema,
      WebhookDeliverySchema,
      webhookDelivery({ delivery_attempts: [webhookAttempt()], webhook: webhook() }),
    ],
    ["payments summary", PaymentsSummaryDtoSchema, PaymentsSummarySchema, paymentsSummary()],
    ["report export", ReportExportDtoSchema, ReportExportSchema, reportExport()],
    ["account", AccountPublicDtoSchema, AccountSchema, account()],
    ["activity event", AuditEventDtoSchema, AccountActivityEventSchema, activityEvent()],
  ] as const)("%s", (_name, backend, sdk, sample) => {
    expect(accepts(backend, sample)).toBe(true);
    expect(accepts(sdk, sample)).toBe(true);
  });

  test.each(ACCOUNT_INFRA_ENUMS.webhookDeliveryStatus)("delivery status %s", (status) => {
    expect(accepts(WebhookDeliverySchema, webhookDelivery({ status }))).toBe(true);
  });

  test.each(ACCOUNT_INFRA_ENUMS.webhookDeliveryAttemptStatus)("attempt status %s", (status) => {
    expect(accepts(WebhookDeliveryAttemptPublicDtoSchema, webhookAttempt({ status }))).toBe(true);
    expect(accepts(WebhookDeliverySchema, webhookDelivery({ delivery_attempts: [webhookAttempt({ status })] }))).toBe(true);
  });

  test("the old provider and config shapes no longer parse", () => {
    expect(accepts(PaymentProviderSchema, { object: "payment_provider", id: "pp_1", name: "n", identifier: "i", schemas: {}, is_global: true })).toBe(false);
    expect(accepts(PaymentProviderConfigSchema, providerConfig({ status: undefined }))).toBe(false);
  });
});

describe("payment provider requests", () => {
  test.each([
    [{}],
    [{ sandbox_mode: false }],
    [{ sandbox_mode: true, query: "stripe", method_kind: "wallet", method_key: "wallet:apple_pay", country: "US", page: 2, limit: 50 }],
    [{ account_id: "acc_test_1", method_kind: "card" }],
  ] as const)("list %j", async (params) => {
    const { client, calls } = secret(page([]));
    await client.paymentProviders.list(params);
    expect(accepts(ProviderCatalogSearchQuerySchema, queryOf(calls[0]!.url))).toBe(true);
  });

  test.each([[{}], [{ sandbox_mode: false }], [{ account_id: "acc_1" }]] as const)("retrieve %j", async (params) => {
    const { client, calls } = secret(ok(paymentProvider()));
    await client.paymentProviders.retrieve("stripe", params);
    expect(accepts(ProviderCatalogGetQuerySchema, queryOf(calls[0]!.url))).toBe(true);
  });
});

describe("payment provider config requests", () => {
  test.each([
    [{ account_id: "acc_1", provider_identifier: "stripe", credentials: { api_key: "k" }, allowed_capabilities: [] }],
    [
      {
        account_id: "acc_1",
        name: "Main",
        provider_identifier: "stripe",
        status: "disabled",
        credentials: { api_key: "k" },
        options: { descriptor: "ACME" },
        allowed_capabilities: [{ method: "card:visa" }],
        metadata: { a: 1 },
      },
    ],
  ] as const)("create %j", async (params) => {
    const { client, calls } = secret(ok(providerConfig()));
    await client.paymentProviderConfigs.create(params as never);
    expect(accepts(ConfigCreateBodySchema.strict(), calls[0]!.body)).toBe(true);
    expect(accepts(ConfigCreateQuerySchema, queryOf(calls[0]!.url))).toBe(true);
  });

  test.each([
    [{}],
    [{ name: "n", status: "active", credentials: { a: "b" }, options: {}, allowed_capabilities: [{ method: "card:visa" }], metadata: {} }],
  ] as const)("update %j", async (params) => {
    const { client, calls } = secret(ok(providerConfig()));
    await client.paymentProviderConfigs.update("ppc_1", params as never);
    expect(accepts(ConfigUpdateBodySchema.strict(), calls[0]!.body)).toBe(true);
  });

  test("list and routing", async () => {
    const { client, calls } = secret(ok([]));
    await client.paymentProviderConfigs.list({ account_id: "a", page: 1, limit: 2 });
    await client.paymentProviderConfigs.routing("ppc_1", { account_id: "a" });
    expect(accepts(ConfigListQuerySchema, queryOf(calls[0]!.url))).toBe(true);
    expect(accepts(ConfigRoutingQuerySchema, queryOf(calls[1]!.url))).toBe(true);
  });
});

describe("fee rule requests", () => {
  const creates = [
    { percent_bps: 290, fixed_minor: "25", fixed_currency: "TRY" },
    { percent_bps: 0, fixed_minor: 0, fixed_currency: "USD", method_key: null, installments: null, card_origin: null, currency: null },
    { percent_bps: 10_000, fixed_minor: 9007199254740991, fixed_currency: "EUR", method_key: "card:visa", installments: 6, card_origin: "international", currency: "GBP" },
  ] as const;

  test.each(creates)("create %j passes both backend layers", async (params) => {
    const { client, calls } = secret(ok(feeRuleView()));
    await client.paymentProviderConfigs.feeRules.create("ppc_1", params);
    expect(accepts(FeeRuleCreateHttpBodySchema.strict(), calls[0]!.body)).toBe(true);
    expect(accepts(FeeRuleCreateBodySchema, calls[0]!.body)).toBe(true);
  });

  test.each([[{}], [{ method_key: null, installments: null }], [{ percent_bps: 1, fixed_minor: "0", fixed_currency: "TRY", currency: "USD" }]] as const)(
    "update %j passes both backend layers",
    async (params) => {
      const { client, calls } = secret(ok(feeRuleView()));
      await client.paymentProviderConfigs.feeRules.update("ppc_1", "fr_1", params);
      expect(accepts(FeeRuleUpdateHttpBodySchema.strict(), calls[0]!.body)).toBe(true);
      expect(accepts(FeeRuleUpdateBodySchema, calls[0]!.body)).toBe(true);
    },
  );

  const base = { percent_bps: 100, fixed_minor: 0, fixed_currency: "USD" };
  test.each([
    [base],
    [{ ...base, installments: 1 }],
    [{ ...base, installments: 2.5 }],
    [{ ...base, percent_bps: -1 }],
    [{ ...base, percent_bps: 10_001 }],
    [{ ...base, percent_bps: 1.5 }],
    [{ ...base, fixed_minor: -1 }],
    [{ ...base, fixed_minor: "01" }],
    [{ ...base, fixed_minor: "-1" }],
    [{ ...base, fixed_minor: "1e3" }],
    [{ ...base, fixed_currency: "JPY" }],
    [{ ...base, currency: "JPY" }],
    [{ ...base, method_key: "" }],
    [{ ...base, card_origin: "local" }],
    [{ ...base, extra: true }],
    [{ percent_bps: 100, fixed_minor: 0 }],
  ])("the SDK accepts %j exactly when the backend does", (body) => {
    expect(accepts(CreatePaymentProviderConfigFeeRuleParamsSchema, body)).toBe(accepts(FeeRuleCreateBodySchema, body));
    const partial = { ...body } as Record<string, unknown>;
    delete partial.fixed_currency;
    expect(accepts(UpdatePaymentProviderConfigFeeRuleParamsSchema, partial)).toBe(accepts(FeeRuleUpdateBodySchema, partial));
  });
});

describe("search requests", () => {
  test.each(ACCOUNT_INFRA_ENUMS.searchCategory)("category %s", async (category) => {
    const { client, calls } = secret(ok([]));
    await client.search.query({ query: "ada lovelace", account_id: "acc_1", category });
    const url = new URL(calls[0]!.url);
    const text = decodeURIComponent(url.pathname.replace("/v1/search/", ""));
    expect(text).toBe("ada lovelace");
    expect(accepts(SearchPathSchema, { query: text })).toBe(true);
    expect(accepts(SearchQuerySchema, queryOf(calls[0]!.url))).toBe(true);
  });
});

describe("webhook, report and account requests", () => {
  test("webhooks", async () => {
    const { client, calls } = secret(ok([]));
    await client.webhooks.list({ account_id: "a" });
    await client.webhooks.create({ account_id: "a", endpoint: "https://x.test/h", enabled_events: ["payment.succeeded"] });
    await client.webhooks.update("wh_1", {});
    await client.webhooks.update("wh_1", { endpoint: "https://x.test/h2", enabled_events: [], secret: "whsec_new" });
    await client.webhooks.deliveries.list({ account_id: "a", webhook_id: "wh_1", page: 1, limit: 5 });
    expect(accepts(WebhookAccountQuerySchema, queryOf(calls[0]!.url))).toBe(true);
    expect(accepts(WebhookCreateBodySchema.strict(), calls[1]!.body)).toBe(true);
    expect(accepts(WebhookAccountQuerySchema, queryOf(calls[1]!.url))).toBe(true);
    expect(accepts(WebhookUpdateBodySchema.strict(), calls[2]!.body)).toBe(true);
    expect(accepts(WebhookUpdateBodySchema.strict(), calls[3]!.body)).toBe(true);
    expect(accepts(WebhookDeliveryListQuerySchema, queryOf(calls[4]!.url))).toBe(true);
  });

  test("reports", async () => {
    const { client, calls } = secret(ok({}));
    await client.reports.paymentsSummary({ account_id: "a", from: "2026-01-01", to: "2026-01-31", currency: "EUR" });
    await client.reports.export({ account_id: "a", type: "disputes", from: "2026-01-01", to: "2026-01-02", currency: "GBP" });
    expect(accepts(ReportPaymentsSummaryQuerySchema, queryOf(calls[0]!.url))).toBe(true);
    expect(accepts(ReportExportQuerySchema, queryOf(calls[1]!.url))).toBe(true);
    expect(accepts(ReportExportBodySchema.strict(), calls[1]!.body)).toBe(true);
  });

  test("account, settings and activity", async () => {
    const { client, calls } = secret(ok({}));
    await client.account.update("acc_1", { name: "n", country: "US", currency: "USD", timezone: "UTC", metadata: { a: 1 } });
    await client.account.settings.update("acc_1", { changes: { "currencies.default": "USD" }, expected: { "currencies.default": null } });
    await client.account.settings.audit("acc_1", { key: "currencies.default", limit: 100, starting_after: "aud_1" });
    await client.account.activity.list("acc_1", {
      action: "x.y",
      resource_type: "payment",
      resource_id: "pay_1",
      from: "2026-01-01T00:00:00Z",
      to: "2026-01-02T00:00:00+03:00",
      starting_after: "12",
      limit: 1,
      actor_type: ["API_KEY", "PUBLISHABLE_KEY"],
      actor_id: "ski_1",
    });
    expect(accepts(AccountUpdateBodySchema.strict(), calls[0]!.body)).toBe(true);
    expect(accepts(SettingsUpdateBodySchema, calls[1]!.body)).toBe(true);
    expect(accepts(SettingsAuditQuerySchema, queryOf(calls[2]!.url))).toBe(true);
    expect(accepts(ActivityListQuerySchema, queryOf(calls[3]!.url))).toBe(true);
  });
});
