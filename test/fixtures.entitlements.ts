/* Response payloads shaped exactly like the backend DTOs (packages/core/billing). */

const T = "2026-01-01T00:00:00.000Z";

export const feature = (overrides: Record<string, unknown> = {}) => ({
  id: "feat_1",
  account_id: "acc_1",
  lookup_key: "seats",
  name: "Seats",
  description: null,
  type: "capacity",
  aggregation: "max",
  config_kind: null,
  allowed_values: null,
  unit_label: "seat",
  meter_id: null,
  status: "active",
  metadata: {},
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const productFeature = (overrides: Record<string, unknown> = {}) => ({
  id: "pf_1",
  account_id: "acc_1",
  product_id: "prod_1",
  price_id: null,
  feature_id: "feat_1",
  value: { type: "capacity", limit: 5 },
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const grant = (overrides: Record<string, unknown> = {}) => ({
  id: "grant_1",
  account_id: "acc_1",
  customer_id: "cus_1",
  feature_id: "feat_1",
  value: { type: "boolean" },
  mode: "add",
  reason: "trial",
  starts_at: T,
  expires_at: null,
  created_by: null,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const checkAllowed = (overrides: Record<string, unknown> = {}) => ({
  allowed: true,
  effective: { type: "capacity", limit: 5 },
  usage: 2,
  ...overrides,
});

export const checkDenied = () => ({ allowed: false, code: "not_entitled", effective: null, usage: null });

export const resolvedEntitlement = () => ({
  feature: feature({ id: "feat_1", type: "boolean", aggregation: "any", unit_label: null }),
  effective: { type: "boolean" },
  sources: [{ type: "grant", id: "grant_1", value: { type: "boolean" } }],
});

export const creditLedgerEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "cle_1",
  account_id: "acc_1",
  customer_id: "cus_1",
  feature_id: "feat_credit",
  type: "GRANT",
  amount: "100",
  period_start: null,
  expires_at: null,
  source_type: "grant",
  source_id: "grant_2",
  idempotency_key: "grant_2",
  created_at: T,
  ...overrides,
});

export const creditAdjustment = (overrides: Record<string, unknown> = {}) => ({
  entries: [{ id: "cle_2", amount: "-5", source_id: null, idempotency_key: "adj-1", created_at: T }],
  balance: "95",
  replayed: false,
  ...overrides,
});

export const meter = (overrides: Record<string, unknown> = {}) => ({
  id: "met_1",
  account_id: "acc_1",
  event_name: "api.call",
  display_name: "API calls",
  aggregation: "sum",
  value_key: "value",
  customer_key: "customer_id",
  status: "active",
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const meterSummary = (overrides: Record<string, unknown> = {}) => ({
  window_start: T,
  window_end: "2026-01-02T00:00:00.000Z",
  value: "12.5",
  ...overrides,
});

export const ingestItem = (overrides: Record<string, unknown> = {}) => ({
  index: 0,
  id: "mev_1",
  status: "accepted",
  ...overrides,
});

export const customerCreditBalance = (overrides: Record<string, unknown> = {}) => ({
  id: "ccb_1",
  customer_id: "cus_1",
  currency: "USD",
  amount: "1500",
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const customerCreditTransaction = (overrides: Record<string, unknown> = {}) => ({
  id: "cct_1",
  customer_id: "cus_1",
  credit_balance_id: "ccb_1",
  currency: "USD",
  amount: "500",
  type: "ISSUE",
  reason: "MANUAL",
  subscription_change_id: null,
  invoice_id: null,
  invoice_line_item_id: null,
  metadata: {},
  created_at: T,
  ...overrides,
});
