/** Wire-accurate samples for billing settings, meters and meter events. */

const T = "2026-01-01T00:00:00.000Z";

/** The backend defaults (`BillingSettingsSchema.parse({})`). */
export const defaultBillingSettings = () => ({
  collection: { default_behavior: "auto_charge", days_until_due: 7 },
  dunning: { retry_schedule_days: [3, 5, 7], end_action: "cancel", retry_hard_declines: false, continue_renewals_while_past_due: false },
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
});

export const meterSample = (overrides: Record<string, unknown> = {}) => ({
  id: "mtr_1",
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

export const meterEventSummarySample = (overrides: Record<string, unknown> = {}) => ({
  window_start: T,
  window_end: "2026-01-02T00:00:00.000Z",
  value: "12.5",
  ...overrides,
});

export const meterEventIngestItemSample = (overrides: Record<string, unknown> = {}) => ({
  index: 0,
  id: "mev_1",
  status: "accepted",
  ...overrides,
});

export const meterEventSample = (overrides: Record<string, unknown> = {}) => ({
  event_name: "api.call",
  timestamp: "2026-01-01T10:00:00Z",
  identifier: "req_1",
  payload: { customer_id: "cus_1", value: 1 },
  ...overrides,
});
