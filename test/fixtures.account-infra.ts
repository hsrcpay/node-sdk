/**
 * Wire-accurate sample payloads for the payment provider catalog, payment provider configs and search, shaped like
 * the backend DTOs (packages/core/payments/src/payment-providers/infrastructure/adapters/in/http/dtos).
 */

const T = "2026-01-01T00:00:00.000Z";

export const providerField = (overrides: Record<string, unknown> = {}) => ({
  key: "api_key",
  label: "API key",
  secret: true,
  required: true,
  help_text: null,
  placeholder: "sk_live_...",
  order: 1,
  ...overrides,
});

const cardCapability = {
  method: "card:visa",
  charge: { flows: ["pay"], installments: { counts: [2, 3, 6] }, amountMinor: { min: "100", max: "10000000" } },
};

export const paymentProvider = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_provider",
  identifier: "test_psp",
  name: "Test PSP",
  family: "test",
  countries: ["TR"],
  environments: ["production", "sandbox"],
  definition_hash: "sha256:abc",
  credentials_fields: [providerField()],
  options_fields: [providerField({ key: "statement_descriptor", label: "Descriptor", secret: false, required: false, placeholder: null, order: null })],
  credentials_schema: { type: "object", properties: { api_key: { type: "string" } } },
  options_schema: null,
  ingest: { kind: "webhook" },
  method_kinds: ["card"],
  method_keys: ["card:visa"],
  capabilities: [cardCapability],
  suggested_allowed_capabilities: [cardCapability],
  browser: null,
  ...overrides,
});

/** A provider whose card flow runs in the browser (`client_confirm`). */
export const browserPaymentProvider = () =>
  paymentProvider({ identifier: "stripe", browser: { driver: "stripe", public_key_field: "publishable_key", window: "inline" } });

export const feeRule = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_provider_config_fee_rule",
  id: "fr_1",
  payment_provider_config_id: "ppc_1",
  method_key: "card:visa",
  installments: null,
  card_origin: "domestic",
  currency: "TRY",
  percent_bps: 290,
  fixed_minor: "25",
  fixed_currency: "TRY",
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const feeRuleView = (overrides: Record<string, unknown> = {}) => ({
  ...feeRule(),
  method_label: "Visa",
  method_kind: "card",
  installments_label: "Single payment",
  percent: "2.90",
  ...overrides,
});

export const feeRuleOptions = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_provider_config_fee_rule_options",
  methods: [
    {
      method_key: "card:visa",
      label: "Visa",
      kind: "card",
      supports_installments: true,
      installment_counts: [2, 3, 6],
      card_origin_applicable: true,
    },
  ],
  supports_installments: true,
  card_origins: ["domestic", "international"],
  currencies: ["USD", "TRY", "EUR", "GBP"],
  percent_bps: { min: 0, max: 10000 },
  ...overrides,
});

export const providerConfig = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_provider_config",
  id: "ppc_1",
  account_id: "acc_1",
  name: "Main account",
  provider_identifier: "test_psp",
  status: "active",
  webhook_url: "https://api.hsrcpay.com/v1/ingest/ppc_1",
  credentials: { api_key: { secret: true, set: true, hint: "9f2a" } },
  options: { statement_descriptor: "ACME" },
  allowed_capabilities: [cardCapability],
  definition_hash_at_write: "sha256:abc",
  definition_issues: [],
  health: {
    condition: "working",
    restricted_operations: [],
    findings: [],
    webhook: { setup: "api", state: "working", last_notification_at: T },
    provider_account_id: "acct_1",
    account_mode: "test",
    last_checked_at: T,
    last_passed_at: T,
    locked_credential_fields: [],
  },
  metadata: {},
  deleted: false,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const configRouting = (overrides: Record<string, unknown> = {}) => ({
  config_id: "ppc_1",
  policy: { id: "rpol_1", version: 3 },
  referenced: true,
  references: [
    { rule_id: "rule_tr_cards", rule_name: "TR cards", step_id: "step_1", step_position: 1, target_kind: "config" },
    { rule_id: null, rule_name: null, step_id: "default_1", step_position: 1, target_kind: "cheapest" },
  ],
  ...overrides,
});

export const searchHit = (overrides: Record<string, unknown> = {}) => ({
  resource: "customer",
  id: "cus_1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  ...overrides,
});
