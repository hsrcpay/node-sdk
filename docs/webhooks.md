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
```

- `update` takes `endpoint`, `enabled_events` and `secret`. Setting `secret` rotates the signing secret; deliveries after the
  change are signed with the new one. Send at least one field.
- `delete` is a soft delete; pending deliveries may be cancelled.
- `secret` returns the raw signing secret. Store it server side.

## Deliveries

| Method | Request |
|---|---|
| `webhooks.deliveries.list(params?)` | `GET /v1/webhooks/deliveries` |
| `webhooks.deliveries.retrieve(id)` | `GET /v1/webhooks/deliveries/:id` |

- `list` is paginated (`page`, `limit`) and filters by `webhook_id`. `retrieve` adds the attempt history (`delivery_attempts`)
  and the endpoint (`webhook`).

## Verifying signatures

Every delivery carries `X-Hsrcpay-Signature: sha256=<hex>`, the HMAC-SHA256 of the raw request body keyed with the
endpoint's `secret`. Verify it before trusting the payload.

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
