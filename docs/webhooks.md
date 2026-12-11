# Webhooks

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

## Endpoints

| Method | Request |
|---|---|
| `webhooks.list(params?)` | `GET /v1/webhooks` |
| `webhooks.create(params)` | `POST /v1/webhooks` (`account_id` in the query) |
| `webhooks.retrieve(id)` | `GET /v1/webhooks/:id` |
| `webhooks.update(id, params)` | `PUT /v1/webhooks/:id` |
| `webhooks.delete(id)` | `DELETE /v1/webhooks/:id` |
| `webhooks.secret(id)` | `GET /v1/webhooks/:id/secret` |

```ts
const hook = await hsrcpay.webhooks.create({
  endpoint: "https://merchant.example/hooks/hsrcpay",
  enabled_events: ["payment.succeeded"],
});
const { secret } = await hsrcpay.webhooks.secret(hook.id);
```

- The server generates the signing secret. Every endpoint reply (`create`, `list`, `retrieve`, `update`) shows it
  **masked** (`whsec_***abc123`), which cannot verify anything. `secret(id)` returns the raw secret: store it server side.
- `update` takes `endpoint`, `enabled_events` and `secret`, all optional. Setting `secret` rotates the signing secret;
  deliveries after the change are signed with the new one.
- `delete` is a soft delete; pending deliveries may be cancelled.

## Deliveries

| Method | Request |
|---|---|
| `webhooks.deliveries.list(params?)` | `GET /v1/webhooks/deliveries` |
| `webhooks.deliveries.retrieve(id)` | `GET /v1/webhooks/deliveries/:id` |

- `list` is paginated (`page`, `limit`) and filters by `webhook_id`. Both `list` and `retrieve` embed the attempt history
  (`delivery_attempts`, newest first) and the endpoint (`webhook`).
- An attempt's `response_body` is stored as `{ text, json }`: `text` is the receiver's raw reply (`null` when empty),
  `json` is currently always `null`.
- A delivery `status` is one of `WebhookDeliveryStatus` (`PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`), an attempt
  `status` one of `WebhookDeliveryAttemptStatus` (`PENDING`, `SUCCEEDED`, `FAILED`). Both are typed as strings, so a new
  value does not break parsing.

## Verifying signatures

Every delivery carries `X-Hsrcpay-Signature: sha256=<hex>`, the HMAC-SHA256 of the raw request body keyed with the
endpoint's raw secret (from `webhooks.secret(id)`). Verify it before trusting the payload.

```ts
import { constructWebhookEvent } from "@hsrcpay/sdk";

const event = await constructWebhookEvent({
  payload: rawBody, // the body exactly as received, as a string or Uint8Array
  signature: request.headers.get("x-hsrcpay-signature"),
  secret: process.env.HSRCPAY_WEBHOOK_SECRET!,
});
```

- `verifyWebhookSignature({ payload, signature, secret })` returns `true` or `false` only.
- `constructWebhookEvent` throws `WebhookSignatureError` on a mismatch and returns the parsed envelope otherwise.
- The helpers use Web Crypto only and run on Node 20+ and edge runtimes. Comparison is constant time.
- The scheme has no timestamp, so the SDK cannot reject old deliveries. Deliveries are retried, so dedupe on `event.id`.

## Acknowledging a delivery

A delivery counts as successful only when your endpoint answers with a **2xx status and the body `ok`** (compared
case-insensitively, so `OK` works too). Any other body, even with a 2xx status, marks the attempt `FAILED` with
`fail_reason: "body is not ok"`, and the delivery is retried.

```ts
return new Response("ok", { status: 200 });
```
