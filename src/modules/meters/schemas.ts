import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

/* ---------- enums ---------- */

export const MeterAggregation = { SUM: "sum", COUNT: "count", LAST: "last", MAX: "max" } as const;
export const MeterAggregationSchema = z.enum(MeterAggregation);
export type MeterAggregation = z.infer<typeof MeterAggregationSchema>;

export const MeterStatus = { ACTIVE: "active", INACTIVE: "inactive" } as const;
export const MeterStatusSchema = z.enum(MeterStatus);
export type MeterStatus = z.infer<typeof MeterStatusSchema>;

export const MeterValueGroupingWindow = { HOUR: "hour", DAY: "day" } as const;
export const MeterValueGroupingWindowSchema = z.enum(MeterValueGroupingWindow);
export type MeterValueGroupingWindow = z.infer<typeof MeterValueGroupingWindowSchema>;

export const MeterEventIngestStatus = { ACCEPTED: "accepted", DUPLICATE: "duplicate", INVALID: "invalid" } as const;
export const MeterEventIngestStatusSchema = z.enum(MeterEventIngestStatus);
export type MeterEventIngestStatus = z.infer<typeof MeterEventIngestStatusSchema>;

/** Events per batch request. */
export const METER_EVENT_MAX_BATCH_SIZE = 500;

/* ---------- responses ---------- */

export const MeterSchema = z.looseObject({
  id: z.string(),
  account_id: z.string(),
  event_name: z.string().min(1),
  display_name: z.string(),
  aggregation: MeterAggregationSchema,
  value_key: z.string().min(1),
  customer_key: z.string().min(1),
  status: MeterStatusSchema,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type Meter = z.infer<typeof MeterSchema>;

export const MeterEventSummarySchema = z.looseObject({
  window_start: InstantSchema,
  window_end: InstantSchema,
  /** Decimal text in the meter's aggregation, never a JS float. */
  value: z.string(),
});
export type MeterEventSummary = z.infer<typeof MeterEventSummarySchema>;

/** Per-event result. `duplicate` means the same `identifier` is already stored for the account. */
export const MeterEventIngestItemSchema = z.looseObject({
  index: z.number().int().nonnegative(),
  id: z.string().nullable(),
  status: MeterEventIngestStatusSchema,
  error: z.looseObject({ code: z.string(), message: z.string() }).optional(),
});
export type MeterEventIngestItem = z.infer<typeof MeterEventIngestItemSchema>;

/* ---------- meter parameters ---------- */

/** Same rule as the API: lowercase letters, digits, `_`, `.` or `-`, starting with a letter or digit. */
const EventNameSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9][a-z0-9_.-]*$/, "uses lowercase letters, digits, '_', '.' or '-'");

export const MeterScopeParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
});
export type MeterScopeParams = z.input<typeof MeterScopeParamsSchema>;

export const CreateMeterParamsSchema = z.strictObject({
  /** Sent as a query parameter. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  /** Unique per account. Fixed after creation. */
  event_name: EventNameSchema,
  display_name: z.string().min(1),
  /** Fixed after creation. */
  aggregation: MeterAggregationSchema,
  /** Payload key holding the value. Defaults to `value`. Fixed after creation. */
  value_key: z.string().min(1).max(128).optional(),
  /** Payload key holding the customer. Defaults to `customer_id`. Fixed after creation. */
  customer_key: z.string().min(1).max(128).optional(),
});
export type CreateMeterParams = z.input<typeof CreateMeterParamsSchema>;

export const ListMetersParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  status: MeterStatusSchema.optional(),
});
export type ListMetersParams = z.input<typeof ListMetersParamsSchema>;

/**
 * `event_name`, `aggregation`, `value_key` and `customer_key` are fixed after creation. They are accepted only with the
 * stored value; a different value is refused by the API with 400 `immutable_field`.
 */
export const UpdateMeterParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
  display_name: z.string().min(1).optional(),
  status: MeterStatusSchema.optional(),
  event_name: z.string().min(1).max(128).optional(),
  aggregation: MeterAggregationSchema.optional(),
  value_key: z.string().min(1).max(128).optional(),
  customer_key: z.string().min(1).max(128).optional(),
});
export type UpdateMeterParams = z.input<typeof UpdateMeterParamsSchema>;

export const MeterEventSummariesParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
  customer_id: IdSchema,
  /** ISO 8601 with offset. Floored to the window. */
  start_time: z.iso.datetime({ offset: true }),
  /** ISO 8601 with offset. Exclusive. */
  end_time: z.iso.datetime({ offset: true }),
  /** Defaults to `day`. */
  value_grouping_window: MeterValueGroupingWindowSchema.optional(),
});
export type MeterEventSummariesParams = z.input<typeof MeterEventSummariesParamsSchema>;

/* ---------- meter event parameters ---------- */

/**
 * One usage event. `payload` carries the value under the meter's `value_key` and the customer under its `customer_key`.
 * Events are not deduplicated unless they carry an `identifier`.
 */
const meterEventShape = {
  event_name: z.string().min(1).max(128),
  payload: z.record(z.string(), z.unknown()),
  /** Dedup key, unique per account. A repeat is answered `duplicate` and not stored again. */
  identifier: z.string().min(1).max(255).nullish(),
  /** ISO 8601 with offset. Must be within the last 35 days and at most 5 minutes in the future (checked by the API). */
  timestamp: z.iso.datetime({ offset: true }),
};

export const MeterEventSchema = z.object(meterEventShape);
export type MeterEvent = z.infer<typeof MeterEventSchema>;

/**
 * One event (sent as the body itself) or a batch under `events`. Each event is checked here before the request, so a
 * malformed event fails the call without a request. Age and payload size are checked by the API and come back as `invalid`.
 */
export const IngestMeterEventsParamsSchema = z.union([
  z.strictObject({
    account_id: IdSchema.optional(),
    events: z.array(MeterEventSchema).min(1).max(METER_EVENT_MAX_BATCH_SIZE),
  }),
  z.strictObject({ account_id: IdSchema.optional(), ...meterEventShape }),
]);
export type IngestMeterEventsParams = z.input<typeof IngestMeterEventsParamsSchema>;
