/** Wire-accurate samples for payment links, billing settings, accounts, webhooks and reports. */

const T = "2026-01-01T00:00:00.000Z";

export const paymentLink = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_link",
  id: "pl_1",
  account_id: "acc_1",
  name: "Pro monthly",
  status: "ACTIVE",
  currency: "USD",
  amount_mode: "FIXED",
  fixed_amount: 1000,
  customer_input_min: null,
  customer_input_max: null,
  customer_input_preset: null,
  collect_address: "NONE",
  collect_phone: false,
  after_completion_type: "HOSTED_PAGE",
  after_completion_url: null,
  after_completion_message: null,
  expires_at: null,
  metadata: {},
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const paymentLinkStats = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_link_stats",
  payment_link_id: "pl_1",
  total_payments: 3,
  successful_payments: 2,
  failed_payments: 1,
  pending_payments: 0,
  success_rate: 0.6667,
  revenue_by_currency: [{ currency: "USD", amount_minor: "2000" }],
  recent_payments: [
    {
      id: "pay_1",
      amount_minor: "1000",
      currency: "USD",
      status: "SUCCEEDED",
      checkout_session_id: "cs_1",
      customer_label: null,
      created_at: T,
    },
  ],
  ...overrides,
});

export const billingSettings = (overrides: Record<string, unknown> = {}) => ({
  collection: { default_behavior: "auto_charge", days_until_due: 7 },
  dunning: {
    retry_schedule_days: [3, 5, 7],
    end_action: "cancel",
    retry_hard_declines: false,
    continue_renewals_while_past_due: false,
  },
  trial: { end_without_payment_method: "create_invoice", reminder_days_before: 3 },
  renewal: { reminder_days_before: 7 },
  proration: { default_behavior: "create_prorations" },
  invoice: { number_prefix: "INV" },
  customer_emails: {
    enabled: true,
    invoice_sent: true,
    payment_failed: true,
    receipt: true,
    trial_ending: true,
    upcoming_renewal: true,
    subscription_canceled: true,
  },
  ...overrides,
});

export const account = (overrides: Record<string, unknown> = {}) => ({
  ...accountUpdateResult(),
  requirements_status: "clear",
  requirements: [],
  partner_suspension: null,
  ...overrides,
});

export const accountRequirement = (overrides: Record<string, unknown> = {}) => ({
  object: "account_requirement",
  id: "req_1",
  account_id: "acc_1",
  kind: "company_documents",
  kyc: true,
  subject: { type: "account", id: "acc_1" },
  asks: ["company_registration"],
  effects: [{ id: "eff_1", stop: "payments.create", when: { card_country: "foreign" }, from: "2026-02-01T00:00:00.000Z", in_force: false }],
  notice: true,
  note: null,
  status: "open",
  decision_note: null,
  next_effect_at: "2026-02-01T00:00:00.000Z",
  submitted_at: null,
  decided_at: null,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const requirementDocument = (overrides: Record<string, unknown> = {}) => ({
  id: "doc_1",
  ask: "company_registration",
  name: "registration.pdf",
  content_type: "application/pdf",
  size_bytes: 48213,
  created_at: T,
  ...overrides,
});

/** What `account.update` answers: the account without its requirement fields. */
export const accountUpdateResult = (overrides: Record<string, unknown> = {}) => ({
  id: "acc_1",
  workspace_id: null,
  name: "Acme",
  country: "TR",
  timezone: "Europe/Istanbul",
  prod_account_id: null,
  deleted: false,
  metadata: {},
  platform_billing_currency: "USD",
  created_at: T,
  updated_at: T,
  object: "account",
  ...overrides,
});

export const accountSetting = (overrides: Record<string, unknown> = {}) => ({
  key: "currencies.default",
  group: "currencies",
  type: "enum",
  label: "Default currency",
  description: "Currency used by payments created without an explicit currency.",
  value: "TRY",
  default: "TRY",
  is_overridden: false,
  schema: { options: ["USD", "TRY", "EUR", "GBP"] },
  ceiling: null,
  sensitive: false,
  updated_at: null,
  updated_by: null,
  ...overrides,
});

export const accountSettings = (overrides: Record<string, unknown> = {}) => ({
  object: "account_settings",
  mode: "sandbox",
  settings: [
    accountSetting(),
    accountSetting({
      key: "card_data.cache_ttl",
      group: "card_data",
      type: "duration",
      label: "Card data cache duration",
      value: 600,
      default: 600,
      schema: { min: 60, max: 900, step: 60, unit: "s" },
      ceiling: 900,
      sensitive: true,
    }),
  ],
  ...overrides,
});

export const settingsAuditEntry = (overrides: Record<string, unknown> = {}) => ({
  object: "account_audit_log",
  id: "aud_1",
  account_id: "acc_1",
  actor_type: "user",
  actor_id: "usr_1",
  action: "settings.updated",
  resource_type: "account_setting",
  resource_id: "currencies.default",
  scope_type: "account",
  scope_id: "acc_1",
  before: "USD",
  after: "TRY",
  request_id: null,
  created_at: T,
  ...overrides,
});

export const activityEvent = (overrides: Record<string, unknown> = {}) => ({
  id: "evt_1",
  occurred_at: T,
  action: "payment_link.create",
  category: "CHANGE",
  outcome: "SUCCESS",
  severity: "INFO",
  description: "Created payment link pl_1",
  actor: { type: "API_KEY", id: "ski_1", label: "Server key" },
  resource: { type: "payment_link", id: "pl_1", label: null },
  target: null,
  permission: "payment:link:create",
  reason: null,
  changes: null,
  request_id: null,
  ...overrides,
});

export const activityPage = (entries: unknown[] = [activityEvent()], nextCursor: string | null = null) => ({
  entries,
  next_cursor: nextCursor,
});

export const webhook = (overrides: Record<string, unknown> = {}) => ({
  object: "webhook",
  id: "wh_1",
  account_id: "acc_1",
  endpoint: "https://merchant.example/hooks",
  enabled_events: ["payment.succeeded"],
  /** Masked on every endpoint reply; only `webhookSecret` carries the raw value. */
  secret: "whsec_***abc123",
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const webhookSecret = (overrides: Record<string, unknown> = {}) => ({
  webhook_id: "wh_1",
  secret: "whsec_test_1",
  ...overrides,
});

export const webhookAttempt = (overrides: Record<string, unknown> = {}) => ({
  object: "webhook_delivery_attempt",
  id: "wda_1",
  delivery_id: "wd_1",
  status: "SUCCEEDED",
  response_code: 200,
  response_body: { text: "ok", json: null },
  response_body_length: 2,
  fail_reason: null,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const webhookDelivery = (overrides: Record<string, unknown> = {}) => ({
  object: "webhook_delivery",
  id: "wd_1",
  webhook_id: "wh_1",
  event_id: "ev_1",
  event_type: "payment.succeeded",
  status: "SUCCEEDED",
  attempts: 1,
  next_retry_at: null,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const reportCurrency = (overrides: Record<string, unknown> = {}) => ({
  currency: "USD",
  gross_volume: 5000,
  payment_count: 4,
  refunded_amount: 1000,
  refund_count: 1,
  disputed_amount: 0,
  dispute_count: 0,
  dispute_lost_amount: 0,
  net_volume: 4000,
  series: [{ date: "2026-01-01", gross_volume: 5000, refunded_amount: 1000, net_volume: 4000, payment_count: 4 }],
  ...overrides,
});

export const paymentsSummary = (overrides: Record<string, unknown> = {}) => ({
  start: "2026-01-01",
  end: "2026-01-01",
  currencies: [reportCurrency()],
  ...overrides,
});

export const reportExport = (overrides: Record<string, unknown> = {}) => ({
  type: "payments",
  filename: "payments-2026-01-01.csv",
  content_type: "text/csv",
  content: "id,amount\npay_1,1000\n",
  row_count: 1,
  ...overrides,
});
