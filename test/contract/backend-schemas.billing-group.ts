/**
 * Backend request and response schemas for billing settings, meters and meter events, copied from the hsrcpay monorepo:
 * packages/core/billing/src/billing-settings/domain/entity.ts, packages/core/billing/src/meters/domain/entity.ts,
 * packages/core/billing/src/meters/infrastructure/in/http/{schemas,dtos} and the use-case contracts they reuse
 * (meter.create, meter.update, meter-usage.summaries, meter-event.ingest). Keep in sync with the backend.
 */
import z from "zod";

export const BILLING_GROUP_ENUMS = {
  collectionBehavior: ["auto_charge", "email", "manual"],
  dunningEndAction: ["cancel", "mark_unpaid", "keep_past_due"],
  trialEndAction: ["cancel", "create_invoice"],
  prorationBehavior: ["none", "create_prorations", "always_invoice"],
  meterAggregation: ["sum", "count", "last", "max"],
  meterStatus: ["active", "inactive"],
  meterValueGroupingWindow: ["hour", "day"],
  meterEventIngestStatus: ["accepted", "duplicate", "invalid"],
} as const;

const iso = z.string();
const accountQuery = z.object({ account_id: z.string().optional() });

/* ---------- billing settings (billing-settings/domain/entity.ts) ---------- */

const BillingCollectionSettingsSchema = z.object({
  default_behavior: z.enum(BILLING_GROUP_ENUMS.collectionBehavior).default("auto_charge"),
  days_until_due: z.number().int().min(0).max(365).default(7),
});
const BillingDunningSettingsSchema = z.object({
  retry_schedule_days: z.array(z.number().int().min(1).max(60)).max(8).default([3, 5, 7]),
  end_action: z.enum(BILLING_GROUP_ENUMS.dunningEndAction).default("cancel"),
  retry_hard_declines: z.boolean().default(false),
  continue_renewals_while_past_due: z.boolean().default(false),
});
const BillingTrialSettingsSchema = z.object({
  end_without_payment_method: z.enum(BILLING_GROUP_ENUMS.trialEndAction).default("create_invoice"),
  reminder_days_before: z.number().int().min(0).max(30).default(3),
});
const BillingRenewalSettingsSchema = z.object({
  reminder_days_before: z.number().int().min(0).max(60).default(7),
});
const BillingProrationSettingsSchema = z.object({
  default_behavior: z.enum(BILLING_GROUP_ENUMS.prorationBehavior).default("create_prorations"),
});
const BillingInvoiceSettingsSchema = z.object({
  number_prefix: z
    .string()
    .regex(/^[A-Z0-9][A-Z0-9-]{0,11}$/)
    .default("INV"),
});
const BillingCustomerEmailSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  invoice_sent: z.boolean().default(true),
  payment_failed: z.boolean().default(true),
  receipt: z.boolean().default(true),
  trial_ending: z.boolean().default(true),
  upcoming_renewal: z.boolean().default(true),
  subscription_canceled: z.boolean().default(true),
});

/** Response DTO (`BillingSettingsDtoSchema = BillingSettingsSchema`). */
export const BillingSettingsDtoSchema = z.object({
  collection: BillingCollectionSettingsSchema.prefault({}),
  dunning: BillingDunningSettingsSchema.prefault({}),
  trial: BillingTrialSettingsSchema.prefault({}),
  renewal: BillingRenewalSettingsSchema.prefault({}),
  proration: BillingProrationSettingsSchema.prefault({}),
  invoice: BillingInvoiceSettingsSchema.prefault({}),
  customer_emails: BillingCustomerEmailSettingsSchema.prefault({}),
});

export const BillingSettingsQuerySchema = accountQuery;

/** PATCH body (`BillingSettingsPatchSchema`). */
export const BillingSettingsPatchBodySchema = z.object({
  collection: BillingCollectionSettingsSchema.partial().optional(),
  dunning: BillingDunningSettingsSchema.partial().optional(),
  trial: BillingTrialSettingsSchema.partial().optional(),
  renewal: BillingRenewalSettingsSchema.partial().optional(),
  proration: BillingProrationSettingsSchema.partial().optional(),
  invoice: BillingInvoiceSettingsSchema.partial().optional(),
  customer_emails: BillingCustomerEmailSettingsSchema.partial().optional(),
});

/* ---------- meters ---------- */

/** `MeterDtoSchema = MeterSchema.extend({ created_at, updated_at })` with JSON instants. */
export const MeterDtoSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  event_name: z.string().min(1),
  display_name: z.string(),
  aggregation: z.enum(BILLING_GROUP_ENUMS.meterAggregation),
  value_key: z.string().min(1),
  customer_key: z.string().min(1),
  status: z.enum(BILLING_GROUP_ENUMS.meterStatus),
  created_at: iso,
  updated_at: iso,
});

export const MeterEventSummaryDtoSchema = z.object({
  window_start: iso,
  window_end: iso,
  value: z.string(),
});

export const MeterEventIngestItemDtoSchema = z.object({
  index: z.number().int().nonnegative(),
  id: z.string().nullable(),
  status: z.enum(BILLING_GROUP_ENUMS.meterEventIngestStatus),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
});

export const MeterAccountQuerySchema = accountQuery;

export const MeterListQuerySchema = z.object({
  account_id: z.string().optional(),
  status: z.enum(BILLING_GROUP_ENUMS.meterStatus).optional(),
  page: z.coerce.number().positive().optional(),
  limit: z.coerce.number().positive().optional(),
});

/** `CreateMeterCommandContract.omit({ account_id: true })`. */
export const MeterCreateBodySchema = z.object({
  event_name: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9][a-z0-9_.-]*$/, "event_name uses lowercase letters, digits, '_', '.' or '-'"),
  display_name: z.string().min(1),
  aggregation: z.enum(BILLING_GROUP_ENUMS.meterAggregation),
  value_key: z.string().min(1).max(128).default("value"),
  customer_key: z.string().min(1).max(128).default("customer_id"),
});

/** `UpdateMeterCommandContract.shape.patch`. */
export const MeterUpdateBodySchema = z.object({
  display_name: z.string().min(1).optional(),
  status: z.enum(BILLING_GROUP_ENUMS.meterStatus).optional(),
  event_name: z.string().min(1).max(128).optional(),
  aggregation: z.enum(BILLING_GROUP_ENUMS.meterAggregation).optional(),
  value_key: z.string().min(1).max(128).optional(),
  customer_key: z.string().min(1).max(128).optional(),
});

/** Route query, then the `MeterSummariesCommandContract` rules applied by the use case. */
export const MeterEventSummariesQuerySchema = z.object({
  account_id: z.string().optional(),
  customer_id: z.string().min(1),
  start_time: z.iso.datetime({ offset: true }),
  end_time: z.iso.datetime({ offset: true }),
  value_grouping_window: z.enum(BILLING_GROUP_ENUMS.meterValueGroupingWindow).default("day"),
});

/* ---------- meter events ---------- */

/** `MeterEventIngestBodySchema`: one event as the body, or a batch under `events`. */
export const MeterEventIngestBodySchema = z.union([
  z.object({ events: z.array(z.unknown()).min(1).max(500) }),
  z.record(z.string(), z.unknown()).refine((body) => !("events" in body), "use the events array for batches"),
]);

/** `MeterEventItemContract`: the per-event rules applied by the ingest use case. */
export const MeterEventItemContract = z.object({
  event_name: z.string().min(1).max(128),
  payload: z.record(z.string(), z.unknown()),
  identifier: z.string().min(1).max(255).nullish(),
  timestamp: z.iso.datetime({ offset: true }),
});

/** 400 body of the meter update route when a fixed field changes: exactly `{ code, field }`. */
export const ImmutableFieldBodySchema = z.object({ code: z.literal("immutable_field"), field: z.string() });

/** 400 body when the request carried exactly one event and it was invalid: `{ code, message }`. */
export const SingleInvalidEventBodySchema = z.object({ code: z.string(), message: z.string() });
