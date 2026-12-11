import { z } from "zod";
import { HsrcpayError, HsrcpayValidationError } from "../../core/errors";
import { Resource } from "../../core/resource";
import type { HttpClient } from "../../core/http";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreateWebhookParamsSchema,
  ListWebhookDeliveriesParamsSchema,
  ListWebhooksParamsSchema,
  UpdateWebhookParamsSchema,
  WebhookDeliverySchema,
  WebhookEventSchema,
  WebhookSchema,
  WebhookSecretSchema,
  type CreateWebhookParams,
  type ListWebhookDeliveriesParams,
  type ListWebhooksParams,
  type UpdateWebhookParams,
  type Webhook,
  type WebhookDelivery,
  type WebhookEvent,
  type WebhookSecret,
} from "./schemas";

export class WebhooksResource extends Resource {
  readonly deliveries = new WebhookDeliveriesResource(this.http);

  /** `account_id` is a query parameter; omit it with an API key. */
  list(params: ListWebhooksParams = {}, options: RequestOptions = {}): Promise<Webhook[]> {
    const query = this.input(ListWebhooksParamsSchema, params, "webhooks.list params");
    return this.http.data({ method: "GET", path: "/v1/webhooks", query, ...options }, z.array(WebhookSchema));
  }

  /** The server generates the signing secret. The reply shows it masked: read it with `secret(id)`. */
  create(params: CreateWebhookParams, options: MutationOptions = {}): Promise<Webhook> {
    const { account_id, ...body } = this.input(CreateWebhookParamsSchema, params, "webhooks.create params");
    return this.http.data({ method: "POST", path: "/v1/webhooks", query: { account_id }, body, ...options }, WebhookSchema);
  }

  retrieve(webhookId: string, options: RequestOptions = {}): Promise<Webhook> {
    return this.http.data(
      { method: "GET", path: `/v1/webhooks/${this.id(webhookId, "webhookId")}`, ...options },
      WebhookSchema,
    );
  }

  /** Changing `endpoint` or `secret` takes effect for the next delivery. */
  update(webhookId: string, params: UpdateWebhookParams, options: MutationOptions = {}): Promise<Webhook> {
    const id = this.id(webhookId, "webhookId");
    const body = this.input(UpdateWebhookParamsSchema, params, "webhooks.update params");
    return this.http.data({ method: "PUT", path: `/v1/webhooks/${id}`, body, ...options }, WebhookSchema);
  }

  /** Soft delete. Pending deliveries may be cancelled. */
  delete(webhookId: string, options: RequestOptions = {}): Promise<void> {
    return this.http.data({ method: "DELETE", path: `/v1/webhooks/${this.id(webhookId, "webhookId")}`, ...options });
  }

  /** Returns the raw signing secret. Store it; do not log it. */
  secret(webhookId: string, options: RequestOptions = {}): Promise<WebhookSecret> {
    return this.http.data(
      { method: "GET", path: `/v1/webhooks/${this.id(webhookId, "webhookId")}/secret`, ...options },
      WebhookSecretSchema,
    );
  }
}

export class WebhookDeliveriesResource extends Resource {
  constructor(http: HttpClient) {
    super(http);
  }

  /** Newest first. Each delivery embeds its attempt history (`delivery_attempts`, newest first) and its `webhook`. */
  list(params: ListWebhookDeliveriesParams = {}, options: RequestOptions = {}): Promise<Page<WebhookDelivery>> {
    const query = this.input(ListWebhookDeliveriesParamsSchema, params, "webhooks.deliveries.list params");
    return this.http.page({ method: "GET", path: "/v1/webhooks/deliveries", query, ...options }, WebhookDeliverySchema);
  }

  retrieve(deliveryId: string, options: RequestOptions = {}): Promise<WebhookDelivery> {
    return this.http.data(
      { method: "GET", path: `/v1/webhooks/deliveries/${this.id(deliveryId, "deliveryId")}`, ...options },
      WebhookDeliverySchema,
    );
  }
}

/** Header that carries the signature of every delivery. */
export const WEBHOOK_SIGNATURE_HEADER = "X-Hsrcpay-Signature";

/** The signature does not match the payload and secret. */
export class WebhookSignatureError extends HsrcpayError {}

const encoder = new TextEncoder();

async function hmacSha256Hex(secret: string, payload: string | Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = typeof payload === "string" ? encoder.encode(payload) : new Uint8Array(payload);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes));
  return Array.from(mac, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Compares every character of the expected value, so timing does not reveal how many leading characters match. */
function constantTimeEqual(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index++) {
    difference |= expected.charCodeAt(index) ^ actual.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * Checks the `X-Hsrcpay-Signature` header of a delivery: `sha256=` followed by the lowercase hex HMAC-SHA256 of the
 * raw request body, keyed with the webhook secret. Pass the body exactly as received (before any JSON parsing).
 * The scheme has no timestamp, so the SDK cannot limit replays: dedupe on the event `id`.
 * Uses Web Crypto only, so it runs on Node 20+ and edge runtimes. Resolves `false` on a mismatch or a missing header.
 */
export async function verifyWebhookSignature(params: {
  payload: string | Uint8Array;
  signature: string | null | undefined;
  secret: string;
}): Promise<boolean> {
  if (params.secret === "") throw new TypeError("secret is required");
  if (typeof params.signature !== "string") return false;
  const expected = `sha256=${await hmacSha256Hex(params.secret, params.payload)}`;
  return constantTimeEqual(expected, params.signature);
}

/**
 * Verifies the signature, then parses the body into a typed event envelope. Throws `WebhookSignatureError` on a bad
 * signature, `HsrcpayError` when the body is not JSON and `HsrcpayValidationError` when it is not an event envelope.
 */
export async function constructWebhookEvent(params: {
  payload: string | Uint8Array;
  signature: string | null | undefined;
  secret: string;
}): Promise<WebhookEvent> {
  if (!(await verifyWebhookSignature(params))) {
    throw new WebhookSignatureError("Webhook signature does not match the payload");
  }
  const text = typeof params.payload === "string" ? params.payload : new TextDecoder().decode(params.payload);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HsrcpayError("Webhook payload is not valid JSON");
  }
  const parsed = WebhookEventSchema.safeParse(json);
  if (!parsed.success) throw new HsrcpayValidationError("webhook event", parsed.error.issues);
  return parsed.data;
}
