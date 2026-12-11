import { z } from "zod";
import { IdSchema, InstantSchema, PageParamsSchema } from "../../core/schemas";

/** Status of a delivery. `FAILED` is final: the retries are used up. */
export const WebhookDeliveryStatus = {
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED",
} as const;
export const WebhookDeliveryStatusSchema = z.enum(WebhookDeliveryStatus);
export type WebhookDeliveryStatus = z.infer<typeof WebhookDeliveryStatusSchema>;

/** Status of one delivery attempt. */
export const WebhookDeliveryAttemptStatus = { PENDING: "PENDING", SUCCEEDED: "SUCCEEDED", FAILED: "FAILED" } as const;
export const WebhookDeliveryAttemptStatusSchema = z.enum(WebhookDeliveryAttemptStatus);
export type WebhookDeliveryAttemptStatus = z.infer<typeof WebhookDeliveryAttemptStatusSchema>;

/* ---------- endpoints ---------- */

export const WebhookSchema = z.looseObject({
  object: z.literal("webhook"),
  id: z.string(),
  account_id: z.string(),
  endpoint: z.string(),
  enabled_events: z.array(z.string()),
  /**
   * The signing secret, MASKED (first and last characters only). It cannot verify signatures: read the raw secret
   * with `webhooks.secret(id)`.
   */
  secret: z.string(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type Webhook = z.infer<typeof WebhookSchema>;

export const WebhookSecretSchema = z.looseObject({
  webhook_id: z.string(),
  secret: z.string(),
});
export type WebhookSecret = z.infer<typeof WebhookSecretSchema>;

/* ---------- deliveries ---------- */

export const WebhookDeliveryAttemptSchema = z.looseObject({
  object: z.literal("webhook_delivery_attempt"),
  id: z.string(),
  delivery_id: z.string(),
  /** A `WebhookDeliveryAttemptStatus` value. Typed as a string so a new status does not break parsing. */
  status: z.string(),
  response_code: z.number().nullable(),
  /**
   * The receiver's reply as stored: `{ text, json }`, where `text` is the raw body (null when empty) and `json` is
   * currently always null. May be null. Typed loosely so a new stored shape does not break parsing.
   */
  response_body: z.unknown(),
  response_body_length: z.number().nullable(),
  fail_reason: z.string().nullable(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type WebhookDeliveryAttempt = z.infer<typeof WebhookDeliveryAttemptSchema>;

/**
 * `delivery_attempts` (newest first) and `webhook` are embedded by both `deliveries.list` and `deliveries.retrieve`.
 * They stay optional because the API omits them when the relation is not loaded.
 */
export const WebhookDeliverySchema = z.looseObject({
  object: z.literal("webhook_delivery"),
  id: z.string(),
  webhook_id: z.string(),
  event_id: z.string().nullable(),
  event_type: z.string(),
  /** A `WebhookDeliveryStatus` value. Typed as a string so a new status does not break parsing. */
  status: z.string(),
  attempts: z.number(),
  next_retry_at: InstantSchema.nullable(),
  created_at: InstantSchema,
  updated_at: InstantSchema,
  delivery_attempts: z.array(WebhookDeliveryAttemptSchema).optional(),
  webhook: WebhookSchema.optional(),
});
export type WebhookDelivery = z.infer<typeof WebhookDeliverySchema>;

/* ---------- request parameters ---------- */

export const ListWebhooksParamsSchema = z.strictObject({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type ListWebhooksParams = z.input<typeof ListWebhooksParamsSchema>;

export const CreateWebhookParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
  endpoint: z.url(),
  /** Event type names to deliver. An empty list delivers nothing until you set events. */
  enabled_events: z.array(z.string()),
});
export type CreateWebhookParams = z.input<typeof CreateWebhookParamsSchema>;

/** Partial update. Setting `secret` rotates the signing secret; deliveries after the change use the new one. */
export const UpdateWebhookParamsSchema = z.strictObject({
  endpoint: z.url().optional(),
  enabled_events: z.array(z.string()).optional(),
  secret: z.string().optional(),
});
export type UpdateWebhookParams = z.input<typeof UpdateWebhookParamsSchema>;

export const ListWebhookDeliveriesParamsSchema = PageParamsSchema.extend({
  account_id: IdSchema.optional(),
  webhook_id: IdSchema.optional(),
});
export type ListWebhookDeliveriesParams = z.input<typeof ListWebhookDeliveriesParamsSchema>;

/* ---------- signed event envelope (what the endpoint receives) ---------- */

/** Envelope of a delivered event. `data.object` is the resource; its shape depends on `event`. */
export const WebhookEventSchema = z.looseObject({
  /** Stable per event: use it to ignore duplicates, since deliveries are retried. */
  id: z.string(),
  event: z.string(),
  metadata: z.looseObject({
    accountId: z.string(),
    subjectId: z.string(),
    subjectType: z.string(),
  }),
  createdAt: z.string(),
  sandboxMode: z.boolean(),
  data: z.looseObject({
    object: z.looseObject({ object: z.string() }),
  }),
});
export type WebhookEvent = z.infer<typeof WebhookEventSchema>;
