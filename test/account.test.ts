import { describe, expect, test } from "bun:test";
import { createHttpClient } from "../src/core/config";
import { HsrcpayApiError, HsrcpayValidationError } from "../src/core/errors";
import { KeyKind } from "../src/core/key";
import { AccountResource } from "../src/modules/account";
import { BillingSettingsResource } from "../src/modules/billing-settings";
import { PaymentLinksResource } from "../src/modules/payment-links";
import { ReportsResource } from "../src/modules/reports";
import { WebhooksResource } from "../src/modules/webhooks";
import { checkoutSession } from "./fixtures.more";
import {
  account,
  accountRequirement,
  accountSettings,
  accountUpdateResult,
  activityEvent,
  activityPage,
  billingSettings,
  paymentLink,
  paymentLinkStats,
  paymentsSummary,
  reportExport,
  requirementDocument,
  settingsAuditEntry,
  webhook,
  webhookAttempt,
  webhookDelivery,
  webhookSecret,
} from "./fixtures.account";
import { fail, mockFetch, ok, page, queryOf } from "./helpers";

/** Resources built on the HTTP client directly: the public client is not wired yet. */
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

const invalidAsync = async (run: () => Promise<unknown>, fragment: string) => {
  let error: unknown;
  try {
    await run();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(HsrcpayValidationError);
  expect((error as Error).message).toContain(fragment);
};

describe("payment links", () => {
  test("create sends account_id as a query parameter and the amounts as the decimal strings the API reads", async () => {
    const { http, calls } = setup(ok(paymentLink(), 201));
    const links = new PaymentLinksResource(http);
    await links.create({ account_id: "acc_1", name: "Pro monthly", currency: "USD", amount_mode: "FIXED", fixed_amount: "1000" });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links?account_id=acc_1");
    expect(calls[0]?.body).toEqual({
      name: "Pro monthly",
      currency: "USD",
      amount_mode: "FIXED",
      fixed_amount: "1000",
    });
  });

  test("create sends the customer input bounds and the completion settings", async () => {
    const { http, calls } = setup(ok(paymentLink({ amount_mode: "CUSTOMER_INPUT" }), 201));
    await new PaymentLinksResource(http).create({
      name: "Donation",
      currency: "TRY",
      amount_mode: "CUSTOMER_INPUT",
      customer_input_min: "0",
      customer_input_max: "50000",
      customer_input_preset: "5000",
      collect_address: "BILLING",
      collect_phone: true,
      after_completion_type: "MESSAGE",
      after_completion_message: "Thank you",
      expires_at: "2030-01-01T00:00:00.000Z",
      metadata: { campaign: "spring" },
    });
    expect(new URL(calls[0]!.url).search).toBe("");
    expect(calls[0]?.body).toEqual({
      name: "Donation",
      currency: "TRY",
      amount_mode: "CUSTOMER_INPUT",
      customer_input_min: "0",
      customer_input_max: "50000",
      customer_input_preset: "5000",
      collect_address: "BILLING",
      collect_phone: true,
      after_completion_type: "MESSAGE",
      after_completion_message: "Thank you",
      expires_at: "2030-01-01T00:00:00.000Z",
      metadata: { campaign: "spring" },
    });
  });

  test("a FIXED link without fixed_amount is checked by the API", async () => {
    const { http, calls } = setup(fail(400, "fixed_amount is required when amount_mode is FIXED", {}, { code: "validation_failed", param: "fixed_amount" }));
    const error = (await new PaymentLinksResource(http).create({ name: "Pro", currency: "USD", amount_mode: "FIXED" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.status).toBe(400);
    expect(error.param).toBe("fixed_amount");
    expect(calls[0]?.body).toEqual({ name: "Pro", currency: "USD", amount_mode: "FIXED" });
  });

  test("create rejects an empty or over-long name, an unknown amount mode, a number as an amount and an unknown currency", async () => {
    const { http, calls } = setup(ok(paymentLink(), 201));
    const links = new PaymentLinksResource(http);
    invalid(() => links.create({ name: "", currency: "USD", amount_mode: "LINE_ITEMS" }), "name");
    invalid(() => links.create({ name: "n".repeat(256), currency: "USD", amount_mode: "LINE_ITEMS" }), "name");
    invalid(() => links.create({ name: "Pro", currency: "USD", amount_mode: "FREE" as never }), "amount_mode");
    invalid(() => links.create({ name: "Pro", currency: "USD", amount_mode: "FIXED", fixed_amount: 1000 as never }), "fixed_amount");
    invalid(() => links.create({ name: "Pro", currency: "USD", amount_mode: "FIXED", fixed_amount: "10.00" }), "fixed_amount");
    invalid(() => links.create({ name: "Pro", currency: "XYZ" as "USD", amount_mode: "LINE_ITEMS" }), "currency");
    invalid(() => links.create({ name: "Pro", currency: "USD", amount_mode: "LINE_ITEMS", after_completion_type: "CLOSE" as never }), "after_completion_type");
    expect(calls).toHaveLength(0);
  });

  test("retrieve gets one link by id", async () => {
    const { http, calls } = setup(ok(paymentLink()));
    const link = await new PaymentLinksResource(http).retrieve("pl_1");
    expect(link.id).toBe("pl_1");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links/pl_1");
  });

  test("list sends paging and account_id, and returns the page", async () => {
    const { http, calls } = setup(page([paymentLink(), paymentLink({ id: "pl_2", line_items: [] })]));
    const result = await new PaymentLinksResource(http).list({ account_id: "acc_1", page: 2, limit: 10 });
    expect(calls[0]?.url.split("?")[0]).toBe("http://api.test/v1/payment-links");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "2", limit: "10" });
    expect(result.data.map((link) => link.id)).toEqual(["pl_1", "pl_2"]);
    expect(result.total).toBe(2);
  });

  test("update patches only the given fields", async () => {
    const { http, calls } = setup(ok(paymentLink({ status: "INACTIVE" })));
    const link = await new PaymentLinksResource(http).update("pl_1", { status: "INACTIVE", after_completion_url: null });
    expect(link.status).toBe("INACTIVE");
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links/pl_1");
    expect(calls[0]?.body).toEqual({ status: "INACTIVE", after_completion_url: null });
  });

  test("update sends null to remove a customer input limit, without a name", async () => {
    const { http, calls } = setup(ok(paymentLink({ amount_mode: "CUSTOMER_INPUT" })));
    const links = new PaymentLinksResource(http);
    await links.update("pl_1", { customer_input_min: "100", customer_input_max: null });
    expect(calls[0]?.body).toEqual({ customer_input_min: "100", customer_input_max: null });
    invalid(() => links.update("pl_1", { fixed_amount: null } as never), "fixed_amount");
    expect(calls).toHaveLength(1);
  });

  test("update rejects the EXPIRED status and unknown fields", async () => {
    const { http, calls } = setup(ok(paymentLink()));
    const links = new PaymentLinksResource(http);
    invalid(() => links.update("pl_1", { status: "EXPIRED" as "ACTIVE" }), "status");
    invalid(() => links.update("pl_1", { line_items: [] } as never), "line_items");
    expect(calls).toHaveLength(0);
  });

  test("an empty update is sent as is; the API decides", async () => {
    const { http, calls } = setup(ok(paymentLink()));
    await new PaymentLinksResource(http).update("pl_1", {});
    expect(calls[0]?.body).toEqual({});
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test("archive posts to the archive action without a body", async () => {
    const { http, calls } = setup(ok(paymentLink({ status: "ARCHIVED" })));
    const link = await new PaymentLinksResource(http).archive("pl_1");
    expect(link.status).toBe("ARCHIVED");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links/pl_1/archive");
    expect(calls[0]?.body).toBeUndefined();
  });

  test("open posts the optional checkout base URL and returns the checkout session", async () => {
    const { http, calls } = setup(ok({ checkout_session: checkoutSession(), redirect_url: "https://checkout.example/c/tok_1" }));
    const opened = await new PaymentLinksResource(http).open("pl_1", { checkout_base_url: "https://checkout.example" });
    expect(opened.redirect_url).toBe("https://checkout.example/c/tok_1");
    expect(opened.checkout_session.object).toBe("checkout_session");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links/pl_1/open");
    expect(calls[0]?.body).toEqual({ checkout_base_url: "https://checkout.example" });
  });

  test("open rejects a checkout base URL that is not a URL", async () => {
    const { http, calls } = setup(ok({ checkout_session: checkoutSession(), redirect_url: "https://x" }));
    invalid(() => new PaymentLinksResource(http).open("pl_1", { checkout_base_url: "checkout" }), "checkout_base_url");
    expect(calls).toHaveLength(0);
  });

  test("stats reads the counters and revenue", async () => {
    const { http, calls } = setup(ok(paymentLinkStats()));
    const stats = await new PaymentLinksResource(http).stats("pl_1");
    expect(stats.successful_payments).toBe(2);
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-links/pl_1/stats");
  });

  test("an empty id is rejected before any request", async () => {
    const { http, calls } = setup(ok(paymentLink()));
    await invalidAsync(() => new PaymentLinksResource(http).retrieve("   "), "paymentLinkId");
    expect(calls).toHaveLength(0);
  });

  test("an API error is surfaced with its status", async () => {
    const { http } = setup(fail(422, "Payment link is not active (status: INACTIVE)."));
    let error: unknown;
    try {
      await new PaymentLinksResource(http).open("pl_1");
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect((error as HsrcpayApiError).status).toBe(422);
  });
});

describe("billing settings", () => {
  test("retrieve reads the settings with account_id in the query", async () => {
    const { http, calls } = setup(ok(billingSettings()));
    const settings = await new BillingSettingsResource(http).retrieve({ account_id: "acc_1" });
    expect(settings.dunning.retry_schedule_days).toEqual([3, 5, 7]);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/billing/settings?account_id=acc_1");
  });

  test("update sends only the given sections and fields", async () => {
    const { http, calls } = setup(ok(billingSettings({ invoice: { number_prefix: "ACME" } })));
    const settings = await new BillingSettingsResource(http).update({
      account_id: "acc_1",
      invoice: { number_prefix: "ACME" },
      collection: { days_until_due: 14 },
    });
    expect(settings.invoice.number_prefix).toBe("ACME");
    expect(calls[0]?.method).toBe("PATCH");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]?.body).toEqual({ invoice: { number_prefix: "ACME" }, collection: { days_until_due: 14 } });
  });

  test("update rejects a retry schedule longer than 8 and an unknown section", async () => {
    const { http, calls } = setup(ok(billingSettings()));
    const service = new BillingSettingsResource(http);
    invalid(() => service.update({ invoice: { prefix: "INV" } } as never), "invoice");
    invalid(() => service.update({ dunning: { retry_schedule_days: [1, 2, 3, 4, 5, 6, 7, 8, 9] } }), "retry_schedule_days");
    expect(calls).toHaveLength(0);
  });
});

describe("account", () => {
  test("retrieve reads one account by id", async () => {
    const { http, calls } = setup(ok(account({ requirements_status: "attention_required", requirements: [accountRequirement()] })));
    const result = await new AccountResource(http).retrieve("acc_1");
    expect(result.country).toBe("TR");
    expect(result.platform_billing_currency).toBe("USD");
    expect(result.requirements_status).toBe("attention_required");
    expect(result.requirements[0]?.effects[0]?.stop).toBe("payments.create");
    expect(result.partner_suspension).toBeNull();
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1");
  });

  test("requirements list reads the open requirements", async () => {
    const { http, calls } = setup(ok([accountRequirement({ can_submit: false })]));
    const requirements = await new AccountResource(http).requirements.list("acc_1");
    expect(requirements.map((r) => [r.id, r.can_submit])).toEqual([["req_1", false]]);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/requirements");
  });

  test("requirements retrieve reads the uploaded documents", async () => {
    const { http, calls } = setup(ok(accountRequirement({ can_submit: true, documents: [requirementDocument()] })));
    const requirement = await new AccountResource(http).requirements.retrieve("acc_1", "req_1");
    expect(requirement.can_submit).toBe(true);
    expect(requirement.documents[0]?.size_bytes).toBe(48213);
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/requirements/req_1");
  });

  test("requirements submit posts without a body and rejects an empty id", async () => {
    const { http, calls } = setup(ok(accountRequirement({ status: "pending_review", submitted_at: "2026-01-02T00:00:00.000Z" })));
    const requirements = new AccountResource(http).requirements;
    expect((await requirements.submit("acc_1", "req_1")).status).toBe("pending_review");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/requirements/req_1/submit");
    expect(calls[0]?.body).toBeUndefined();
    expect(calls[0]?.headers["Idempotency-Key"]).toMatch(/^hsrc_/);
    invalid(() => requirements.submit("acc_1", " "), "requirementId");
    expect(calls).toHaveLength(1);
  });

  test("update sends PUT with the given fields", async () => {
    const { http, calls } = setup(ok(accountUpdateResult({ name: "Acme Ltd", timezone: "UTC" })));
    const result = await new AccountResource(http).update("acc_1", { name: "Acme Ltd", timezone: "UTC", metadata: { tier: "gold" } });
    expect(result.name).toBe("Acme Ltd");
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1");
    expect(calls[0]?.body).toEqual({ name: "Acme Ltd", timezone: "UTC", metadata: { tier: "gold" } });
  });

  test("update rejects a timezone outside the list before sending", async () => {
    const { http, calls } = setup(ok(account()));
    invalid(() => new AccountResource(http).update("acc_1", { timezone: "Mars/Olympus" as "UTC" }), "timezone");
    expect(calls).toHaveLength(0);
  });

  test("delete sends DELETE and resolves to undefined", async () => {
    const { http, calls } = setup(ok(undefined));
    await expect(new AccountResource(http).delete("acc_test_1")).resolves.toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_test_1");
  });

  test("delete surfaces the 403 refusal for a live account", async () => {
    const { http } = setup(fail(403, "Live accounts cannot be deleted"));
    const error = await new AccountResource(http).delete("acc_1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect((error as HsrcpayApiError).status).toBe(403);
  });

  test("delete rejects an empty id before sending", async () => {
    const { http, calls } = setup(ok(undefined));
    invalid(() => new AccountResource(http).delete(""), "accountId");
    expect(calls).toHaveLength(0);
  });

  test("settings retrieve lists every setting", async () => {
    const { http, calls } = setup(ok(accountSettings()));
    const result = await new AccountResource(http).settings.retrieve("acc_1");
    expect(result.settings).toHaveLength(2);
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/settings");
  });

  test("settings update sends changes and the expected versions", async () => {
    const { http, calls } = setup(ok(accountSettings()));
    await new AccountResource(http).settings.update("acc_1", {
      changes: { "currencies.default": "USD", "ingest.inbox_retention": null },
      expected: { "currencies.default": "TRY" },
    });
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/settings");
    expect(calls[0]?.body).toEqual({
      changes: { "currencies.default": "USD", "ingest.inbox_retention": null },
      expected: { "currencies.default": "TRY" },
    });
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test("a sensitive setting is refused by the API with step_up_required", async () => {
    const { http, calls } = setup(fail(403, "Changing this setting needs a step-up", {}, { code: "step_up_required", param: "changes.card_data.cache_ttl" }));
    const error = (await new AccountResource(http).settings.update("acc_1", { changes: { "card_data.cache_ttl": 300 } }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.status).toBe(403);
    expect(error.errorCode).toBe("step_up_required");
    expect(calls[0]?.body).toEqual({ changes: { "card_data.cache_ttl": 300 } });
  });

  test("settings update requires changes", async () => {
    const { http, calls } = setup(ok(accountSettings()));
    invalid(() => new AccountResource(http).settings.update("acc_1", {} as never), "changes");
    expect(calls).toHaveLength(0);
  });

  test("settings audit lists entries with the filters in the query", async () => {
    const { http, calls } = setup(ok([settingsAuditEntry()]));
    const entries = await new AccountResource(http).settings.audit("acc_1", {
      key: "currencies.default",
      limit: 20,
      starting_after: "aud_0",
    });
    expect(entries[0]?.action).toBe("settings.updated");
    expect(calls[0]?.url.split("?")[0]).toBe("http://api.test/v1/accounts/acc_1/settings/audit");
    expect(queryOf(calls[0]!.url)).toEqual({ key: "currencies.default", limit: "20", starting_after: "aud_0" });
  });

  test("settings audit rejects a limit above 100", async () => {
    const { http, calls } = setup(ok([]));
    invalid(() => new AccountResource(http).settings.audit("acc_1", { limit: 101 }), "limit");
    expect(calls).toHaveLength(0);
  });

  test("activity list sends actor types as repeated values, the cursor and returns the page", async () => {
    const { http, calls } = setup(ok(activityPage([activityEvent()], "2001")));
    const result = await new AccountResource(http).activity.list("acc_1", {
      action: "payment_link.create",
      from: "2026-01-01T00:00:00Z",
      to: "2026-02-01T00:00:00+03:00",
      starting_after: "2002",
      limit: 25,
      actor_type: ["API_KEY", "USER"],
      actor_id: "ski_1",
    });
    expect(result.next_cursor).toBe("2001");
    expect((result.entries[0]?.actor as { type: string }).type).toBe("API_KEY");
    expect(calls[0]?.url.split("?")[0]).toBe("http://api.test/v1/accounts/acc_1/activity");
    expect(new URL(calls[0]!.url).searchParams.getAll("actor_type")).toEqual(["API_KEY", "USER"]);
    expect(queryOf(calls[0]!.url)).toEqual({
      action: "payment_link.create",
      from: "2026-01-01T00:00:00Z",
      to: "2026-02-01T00:00:00+03:00",
      starting_after: "2002",
      limit: "25",
      actor_type: "USER",
      actor_id: "ski_1",
    });
  });

  test("activity list rejects an unknown actor type, more than 9 actor types and a limit above 100", async () => {
    const { http, calls } = setup(ok(activityPage()));
    const activity = new AccountResource(http).activity;
    invalid(() => activity.list("acc_1", { actor_type: ["ROBOT" as never] }), "actor_type");
    invalid(() => activity.list("acc_1", { actor_type: Array(10).fill("USER") }), "actor_type");
    invalid(() => activity.list("acc_1", { limit: 101 }), "limit");
    expect(calls).toHaveLength(0);
  });

  test("activity retrieve reads one event", async () => {
    const { http, calls } = setup(ok(activityEvent()));
    const event = await new AccountResource(http).activity.retrieve("acc_1", "evt_1");
    expect(event.description).toBe("Created payment link pl_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/accounts/acc_1/activity/evt_1");
  });
});

describe("webhooks", () => {
  test("list returns the endpoints and scopes them by account_id", async () => {
    const { http, calls } = setup(ok([webhook()]));
    const hooks = await new WebhooksResource(http).list({ account_id: "acc_1" });
    expect(hooks[0]?.secret).toBe("whsec_***abc123");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks?account_id=acc_1");
  });

  test("create sends account_id in the query and the endpoint in the body", async () => {
    const { http, calls } = setup(ok(webhook(), 201));
    await new WebhooksResource(http).create({
      account_id: "acc_1",
      endpoint: "https://merchant.example/hooks",
      enabled_events: ["payment.succeeded"],
    });
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ endpoint: "https://merchant.example/hooks", enabled_events: ["payment.succeeded"] });
  });

  test("create rejects an endpoint that is not a URL", async () => {
    const { http, calls } = setup(ok(webhook(), 201));
    invalid(() => new WebhooksResource(http).create({ endpoint: "merchant", enabled_events: [] }), "endpoint");
    expect(calls).toHaveLength(0);
  });

  test("retrieve reads one endpoint", async () => {
    const { http, calls } = setup(ok(webhook()));
    expect((await new WebhooksResource(http).retrieve("wh_1")).id).toBe("wh_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks/wh_1");
  });

  test("update sends PUT with the given fields, including a secret rotation", async () => {
    const { http, calls } = setup(ok(webhook({ enabled_events: [] })));
    await new WebhooksResource(http).update("wh_1", { enabled_events: [], secret: "whsec_new" });
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks/wh_1");
    expect(calls[0]?.body).toEqual({ enabled_events: [], secret: "whsec_new" });
  });

  test("update sends an empty patch as is, like the API accepts it", async () => {
    const { http, calls } = setup(ok(webhook()));
    await new WebhooksResource(http).update("wh_1", {});
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.body).toEqual({});
  });

  test("delete resolves to nothing", async () => {
    const { http, calls } = setup(ok(undefined));
    expect(await new WebhooksResource(http).delete("wh_1")).toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks/wh_1");
  });

  test("secret reads the raw signing secret", async () => {
    const { http, calls } = setup(ok(webhookSecret()));
    const result = await new WebhooksResource(http).secret("wh_1");
    expect(result.secret).toBe("whsec_test_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks/wh_1/secret");
  });

  test("deliveries list pages with the endpoint filter and keeps the embedded attempts and webhook", async () => {
    const { http, calls } = setup(page([webhookDelivery({ delivery_attempts: [webhookAttempt()], webhook: webhook() })]));
    const result = await new WebhooksResource(http).deliveries.list({ account_id: "acc_1", webhook_id: "wh_1", page: 1, limit: 20 });
    expect(result.data[0]?.event_type).toBe("payment.succeeded");
    expect(result.data[0]?.delivery_attempts?.[0]?.response_body).toEqual({ text: "ok", json: null });
    expect(result.data[0]?.webhook?.id).toBe("wh_1");
    expect(calls[0]?.url.split("?")[0]).toBe("http://api.test/v1/webhooks/deliveries");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", webhook_id: "wh_1", page: "1", limit: "20" });
  });

  test("deliveries retrieve reads one delivery with its attempts", async () => {
    const { http, calls } = setup(
      ok(
        webhookDelivery({ delivery_attempts: [webhookAttempt()], webhook: webhook() }),
      ),
    );
    const delivery = await new WebhooksResource(http).deliveries.retrieve("wd_1");
    expect(delivery.delivery_attempts?.[0]?.response_code).toBe(200);
    expect(calls[0]?.url).toBe("http://api.test/v1/webhooks/deliveries/wd_1");
  });
});

describe("reports", () => {
  test("payments summary sends the range and currency in the query", async () => {
    const { http, calls } = setup(ok(paymentsSummary()));
    const summary = await new ReportsResource(http).paymentsSummary({
      account_id: "acc_1",
      from: "2026-01-01",
      to: "2026-01-31",
      currency: "USD",
    });
    expect(summary.currencies[0]?.net_volume).toBe(4000);
    expect(calls[0]?.url.split("?")[0]).toBe("http://api.test/v1/reports/payments-summary");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", from: "2026-01-01", to: "2026-01-31", currency: "USD" });
  });

  test("payments summary leaves the range checks to the API", async () => {
    const { http, calls } = setup(fail(400, "The range must not exceed 366 days", {}, { code: "validation_failed", param: "to" }));
    const error = (await new ReportsResource(http).paymentsSummary({ from: "2026-01-01", to: "2027-01-02" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.param).toBe("to");
    expect(queryOf(calls[0]!.url)).toEqual({ from: "2026-01-01", to: "2027-01-02" });
  });

  test("payments summary rejects an unknown currency and unknown keys", async () => {
    const { http, calls } = setup(ok(paymentsSummary()));
    const reports = new ReportsResource(http);
    invalid(() => reports.paymentsSummary({ currency: "XYZ" as never }), "currency");
    invalid(() => reports.paymentsSummary({ range: "30d" } as never), "range");
    expect(calls).toHaveLength(0);
  });

  test("export posts the dataset with account_id in the query", async () => {
    const { http, calls } = setup(ok(reportExport()));
    const report = await new ReportsResource(http).export({ account_id: "acc_1", type: "payments", from: "2026-01-01", currency: "USD" });
    expect(report.content_type).toBe("text/csv");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/reports/export?account_id=acc_1");
    expect(calls[0]?.body).toEqual({ type: "payments", from: "2026-01-01", currency: "USD" });
  });

  test("export rejects an unknown dataset", async () => {
    const { http, calls } = setup(ok(reportExport()));
    invalid(() => new ReportsResource(http).export({ type: "invoices" as "payments" }), "type");
    expect(calls).toHaveLength(0);
  });
});
