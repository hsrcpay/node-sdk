import { describe, expect, test } from "bun:test";
import {
  HsrcpayApiError,
  HsrcpayBadRequestError,
  HsrcpayClient,
  HsrcpayPublicClient,
  HsrcpayResponseError,
  HsrcpayValidationError,
} from "../src";
import { feature } from "./fixtures.entitlements";
import { paymentLink } from "./fixtures.account";
import { hostedCheckoutSession, paymentLinkCustomField, paymentLinkLineItem } from "./fixtures.catalog-checkout";
import { checkoutSession, product } from "./fixtures.more";
import { fail, mockFetch, ok, page } from "./helpers";

const options = (fetch: ReturnType<typeof mockFetch>["fetch"]) => ({ baseUrl: "http://api.test", fetch, validateResponses: true });

const secret = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return { client: new HsrcpayClient({ apiKey: "sk_test_k", ...options(mock.fetch) }), calls: mock.calls };
};
const publicClient = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return { client: new HsrcpayPublicClient({ publishableKey: "pk_test_k", ...options(mock.fetch) }), calls: mock.calls };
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

describe("hosted checkout fields", () => {
  test("retrieveByToken types the methods, the payment, custom fields and the line item catalog", async () => {
    const { client, calls } = publicClient(ok(hostedCheckoutSession()));
    const session = await client.checkoutSessions.retrieveByToken("tok_abc");

    expect(calls[0]).toMatchObject({ method: "GET", url: "http://api.test/v1/checkout-sessions/token/tok_abc" });
    expect(session.payment_method_types).toEqual(["card", "wallet"]);
    expect(session.payment_methods?.[1]).toMatchObject({ method_key: "wallet:cash_app_pay", customer_countries: ["US"] });
    expect(session.payment).toMatchObject({ id: "pay_1", status: "REQUIRES_ACTION", next_action: { type: "redirect", url: "https://pay.example.com/r/1" } });
    expect(session.custom_fields_schema?.[0]).toMatchObject({ key: "company", type: "TEXT", required: true });
    expect(session.custom_fields_values).toEqual({ company: "Acme", newsletter: true, seats: 3 });
    expect(session.line_items?.[0]?.catalog?.price).toMatchObject({ type: "recurring", interval: "MONTH", trial_period_days: 14 });
    expect(session.line_items?.[0]?.catalog?.product?.marketing_features).toEqual(["Unlimited projects", "Priority support"]);
    expect(session.line_items?.[1]?.catalog).toBeNull();
  });

  test("updateAmount returns the hosted fields too", async () => {
    const { client, calls } = publicClient(ok(hostedCheckoutSession({ amount_mode: "CUSTOMER_INPUT", customer_entered_amount: 1500, payment: null })));
    const session = await client.checkoutSessions.updateAmount("tok_abc", { amount: 1500 });
    expect(calls[0]).toMatchObject({ method: "PATCH", url: "http://api.test/v1/checkout-sessions/token/tok_abc/amount", body: { amount: 1500 } });
    expect(session.payment).toBeNull();
    expect(session.payment_methods).toHaveLength(2);
  });

  test("secret-key reads without the hosted fields still parse", async () => {
    const { client } = secret(ok(checkoutSession()));
    const session = await client.checkoutSessions.retrieve("cs_1");
    expect(session.payment_methods).toBeUndefined();
    expect(session.payment).toBeUndefined();
  });

  test("an unknown next action type is a response mismatch", async () => {
    const { client } = publicClient(ok(hostedCheckoutSession({ payment: { id: "pay_1", status: "REQUIRES_ACTION", next_action: { type: "html", body: "<form>" } } })));
    await expect(client.checkoutSessions.retrieveByToken("tok_abc")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });

  test("an unknown custom field type is a response mismatch", async () => {
    const { client } = publicClient(ok(hostedCheckoutSession({ custom_fields_schema: [{ key: "k", label: "K", type: "DATE", required: false }] })));
    await expect(client.checkoutSessions.retrieveByToken("tok_abc")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("checkout amounts", () => {
  test("create accepts an integer amount in minor units", async () => {
    const { client, calls } = secret(ok(checkoutSession(), 201));
    await client.checkoutSessions.create({ amount: 2500, currency: "TRY", url: "https://pay.example.com/c" });
    expect(calls[0]?.body).toEqual({ amount: 2500, currency: "TRY", url: "https://pay.example.com/c" });
  });

  test("create sends a fractional amount as given: the contract types it as a number", async () => {
    const { client, calls } = secret(ok(checkoutSession(), 201));
    await client.checkoutSessions.create({ amount: 25.5, currency: "TRY" });
    expect(calls[0]?.body).toEqual({ amount: 25.5, currency: "TRY" });
  });

  test.each([[0], [-1]])("create rejects amount %p", (amount) => {
    const { client, calls } = secret(ok(checkoutSession()));
    invalid(() => client.checkoutSessions.create({ amount, currency: "TRY", url: "https://pay.example.com/c" }), "amount");
    expect(calls).toHaveLength(0);
  });

  test("updateAmount leaves the amount check to the API, which refuses 0", async () => {
    const { client, calls } = publicClient(fail(400, "Amount must be positive", {}, { code: "validation_failed", param: "amount" }));
    const error = (await client.checkoutSessions.updateAmount("tok", { amount: 0 }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayBadRequestError);
    expect(error.param).toBe("amount");
    expect(calls[0]?.body).toEqual({ amount: 0 });
  });
});

describe("product fields", () => {
  test("images and text fields are sent as given; the API trims them", async () => {
    const { client, calls } = secret(ok(product(), 201));
    const params = {
      name: "Pro",
      images: ["  https://cdn.example.com/a.png  ", "HTTPS://cdn.example.com/b.png"],
      statement_descriptor: `  ${"A".repeat(22)}  `,
      unit_label: " seat ",
    };
    await client.products.create(params);
    expect(calls[0]?.body).toEqual(params);
  });

  test.each([[[1]], ["https://cdn.example.com/a.png"], [[null]]])("images %j is refused: it must be a list of strings", (images) => {
    const { client, calls } = secret(ok(product()));
    invalid(() => client.products.update("prod_1", { images } as never), "images");
    expect(calls).toHaveLength(0);
  });
});

describe("feature metadata", () => {
  test("nested values are sent as given", async () => {
    const metadata = { plan: { tier: "pro" }, seats: 3 };
    const { client, calls } = secret(ok(feature({ metadata })), ok(feature({ metadata })));
    await client.features.create({ lookup_key: "seats", name: "Seats", type: "capacity", unit_label: "seat", metadata });
    await client.features.update("feat_1", { metadata });
    expect((calls[0]?.body as { metadata: object }).metadata).toEqual(metadata);
    expect(calls[1]).toMatchObject({ method: "PATCH", url: "http://api.test/v1/features/feat_1", body: { metadata } });
  });
});

describe("payment link details", () => {
  test("line items and custom fields parse and keep unknown fields", async () => {
    const link = paymentLink({
      amount_mode: "LINE_ITEMS",
      fixed_amount: null,
      line_items: [paymentLinkLineItem({ tax_rate: "18" })],
      custom_fields: [paymentLinkCustomField({ options: ["a", "b"], type: "DROPDOWN" })],
    });
    const { client } = secret(ok(link), page([link]));
    const one = await client.paymentLinks.retrieve("pl_1");
    const list = await client.paymentLinks.list();
    expect(one.line_items?.[0]).toMatchObject({ price_id: "price_1", tax_rate: "18" });
    expect(one.custom_fields?.[0]).toMatchObject({ type: "DROPDOWN", options: ["a", "b"] });
    expect(list.data[0]?.custom_fields).toHaveLength(1);
  });

  test("open returns the session of the link", async () => {
    const { client, calls } = secret(ok({ checkout_session: hostedCheckoutSession(), redirect_url: "https://checkout.example.com/c?token=tok_abc" }));
    const result = await client.paymentLinks.open("pl_1");
    expect(calls[0]).toMatchObject({ method: "POST", url: "http://api.test/v1/payment-links/pl_1/open", body: {} });
    expect(result.checkout_session.payment_link_id).toBe("pl_1");
  });
});
