/** Wire-accurate samples for the hosted checkout read and payment link details (catalog-checkout group). */
import { checkoutSession } from "./fixtures.more";

const T = "2026-01-01T00:00:00.000Z";

export const catalogLineItem = (overrides: Record<string, unknown> = {}) => ({
  object: "checkout_session_line_item",
  id: "csli_1",
  checkout_session_id: "cs_1",
  source_type: "PRODUCT_PRICE",
  product_id: "prod_1",
  price_id: "price_1",
  name: "Pro plan",
  description: null,
  unit_amount: 2900,
  currency: "USD",
  quantity: 1,
  subtotal: 2900,
  display_order: 0,
  created_at: T,
  catalog: {
    product: {
      id: "prod_1",
      name: "Pro plan",
      description: "Everything in Pro",
      images: ["https://cdn.example.com/pro.png"],
      marketing_features: ["Unlimited projects", "Priority support"],
      unit_label: "seat",
      url: null,
    },
    price: {
      id: "price_1",
      type: "recurring",
      interval: "MONTH",
      interval_count: 1,
      usage_type: "licensed",
      trial_period_days: 14,
    },
  },
  ...overrides,
});

export const customLineItem = (overrides: Record<string, unknown> = {}) =>
  catalogLineItem({ id: "csli_2", source_type: "CUSTOM", product_id: null, price_id: null, catalog: null, ...overrides });

export const paymentMethodOption = (overrides: Record<string, unknown> = {}) => ({
  method_key: "card:visa",
  kind: "card",
  label: "Visa",
  customer_actions: ["three_ds"],
  customer_countries: null,
  ...overrides,
});

/** What `retrieveByToken` and `updateAmount` return: the session plus the hosted-checkout fields. */
export const hostedCheckoutSession = (overrides: Record<string, unknown> = {}) =>
  checkoutSession({
    currency: "USD",
    amount_mode: "LINE_ITEMS",
    fixed_amount: null,
    final_amount: 2900,
    payment_link_id: "pl_1",
    custom_fields_schema: [
      { key: "company", label: "Company", type: "TEXT", required: true, placeholder: null, display_order: 0 },
      { key: "newsletter", label: "Newsletter", type: "CHECKBOX", required: false },
    ],
    custom_fields_values: { company: "Acme", newsletter: true, seats: 3 },
    line_items: [catalogLineItem(), customLineItem()],
    sandbox_mode: true,
    payment_method_types: ["card", "wallet"],
    payment_methods: [
      paymentMethodOption(),
      paymentMethodOption({
        method_key: "wallet:cash_app_pay",
        kind: "wallet",
        label: "Cash App Pay",
        customer_actions: ["redirect"],
        customer_countries: ["US"],
      }),
    ],
    payment: { id: "pay_1", status: "REQUIRES_ACTION", next_action: { type: "redirect", url: "https://pay.example.com/r/1" }, wallet_id: null, wallet_amount: 0 },
    ...overrides,
  });

export const paymentLinkLineItem = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_link_line_item",
  id: "plli_1",
  payment_link_id: "pl_1",
  product_id: "prod_1",
  price_id: "price_1",
  name: "Pro plan",
  description: null,
  unit_amount: 2900,
  currency: "USD",
  quantity: 1,
  display_order: 0,
  created_at: T,
  ...overrides,
});

export const paymentLinkCustomField = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_link_custom_field",
  id: "plcf_1",
  payment_link_id: "pl_1",
  key: "company",
  label: "Company",
  type: "TEXT",
  required: true,
  placeholder: null,
  display_order: 0,
  ...overrides,
});
