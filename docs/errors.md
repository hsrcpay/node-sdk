# Errors

Every error thrown by the SDK extends `HsrcpayError`.

| Class | When | Useful fields |
|---|---|---|
| `HsrcpayValidationError` | Arguments violate the API contract. Thrown **before** any request. | `issues` (path and message) |
| `HsrcpayApiError` | The API answered with a non-2xx status. | `status`, `type`, `errorCode`, `param`, `details`, `body`, `requestId`, `retryAfter`, `headers` |
| `HsrcpayBadRequestError`, `HsrcpayAuthenticationError`, `HsrcpayPermissionDeniedError`, `HsrcpayNotFoundError`, `HsrcpayConflictError`, `HsrcpayUnprocessableEntityError`, `HsrcpayRateLimitError`, `HsrcpayInternalServerError` | Subclasses of `HsrcpayApiError` for 400, 401, 403, 404, 409, 422, 429 and 5xx. | as above |
| `HsrcpayConnectionError` | No usable HTTP response (network failure, invalid JSON body). | `cause`, `idempotencyKey` |
| `HsrcpayTimeoutError` | The attempt exceeded `timeoutMs`. Extends `HsrcpayConnectionError`. | `idempotencyKey` |
| `HsrcpayOutcomeUnknownError` | An earlier attempt with the same key is still running after the last retry. Repeat the call with that key. | `idempotencyKey`, `cause` |
| `HsrcpayAbortError` | The caller aborted through `signal`. | |
| `HsrcpayResponseError` | `validateResponses` is on and the reply does not match the schema. | `issues` |

```ts
import { HsrcpayApiError, HsrcpayValidationError } from "@hsrcpay/sdk";

try {
  await hsrcpay.payments.capture(id);
} catch (error) {
  if (error instanceof HsrcpayApiError) {
    console.error(error.status, error.message, error.details);
  } else if (error instanceof HsrcpayValidationError) {
    console.error(error.issues);
  } else {
    throw error;
  }
}
```

## Classifying errors

`classifyError(error)` maps anything the SDK throws to a stable category and a retry hint, so you do not have to match
status codes yourself. It never throws.

```ts
import { classifyError, ErrorKind } from "@hsrcpay/sdk";

try {
  await hsrcpay.customers.delete(id);
} catch (error) {
  const { kind, retryable, status, errorCode } = classifyError(error);
  if (kind === ErrorKind.CONFLICT && errorCode === "customer_has_active_subscriptions") {
    // cancel the subscriptions first
  } else if (retryable) {
    // try again later (pass the same idempotencyKey to repeat a POST safely)
  } else {
    throw error;
  }
}
```

| `kind` | Meaning | `retryable` |
|---|---|---|
| `validation` | Arguments rejected on the client, nothing was sent | no |
| `invalid_request` | The API rejected the request (400, 422, other 4xx) | no |
| `authentication` | Missing, invalid or expired API key (401) | no |
| `permission` | The key may not do this (403), for example a publishable key on a secret-key route | no |
| `not_found` | 404 | no |
| `conflict` | The state forbids it (409) | no |
| `rate_limited` | 429 | yes |
| `server` | 5xx | 502, 503, 504 only |
| `network` | No usable response | yes |
| `timeout` | The attempt exceeded `timeoutMs` | yes |
| `outcome_unknown` | A request with the same idempotency key is still running | only with the same key |
| `aborted` | You aborted through `signal` | no |
| `response_mismatch` | `validateResponses` caught a schema mismatch | no |
| `unknown` | Anything else | no |

`isRetryableError(error)` and `isErrorKind(error, kind)` are shortcuts.

`error.requestId` is the `x-request-id` of the failed request; include it when you contact support.
`error.retryAfter` is the `Retry-After` header in seconds, sent with `429` and with `503` during planned maintenance.

## Refusal codes

`error.errorCode` is the machine-readable reason when the API sent one. It is read from `error.code` of the standard
envelope, and also from the older `error.details.code` or a bare `{ "code": "..." }` body. `error.param` names the
request field the error is about (`error.param`, or the older `details.field` / `field`):

| `errorCode` | Status | Where |
|---|---|---|
| `customer_has_active_subscriptions` | 409 | `customers.delete` |
| `immutable_field` (field in `error.param`) | 400 | `products.prices.update` |
| `invoice_not_draft`, `system_line_not_removable` | 409 | `invoices.lines.add/update/remove` |
| `system_line_type_not_allowed` | 400 | `invoices.create`, `invoices.lines.add` (platform-generated line types) |
| `event_name_taken` | 409 | `meters.create` |
| `immutable_field` (field in `error.param`) | 400 | `meters.update` |

Other refusals use the standard error envelope too, and their code is `errorCode`.
For example `payments.confirm` answers 409 with `payment_outcome_pending` while the previous attempt's outcome is still
unknown: confirming again could charge the card twice, so wait and retrieve the payment instead. Dispute refusals work
the same way: `dispute_test_mode_only` (403, live key on a test-only call), `dispute_already_open` (409),
`dispute_evidence_window_closed` and `dispute_not_awaiting_response` (409), `dispute_evidence_missing` (400).

## API errors

The API returns `{ success: false, message, error: { type, code, message, param, request_id } }`. The SDK maps that to
`HsrcpayApiError` (or the subclass for its status); `error.request_id` becomes `requestId`, falling back to the
`x-request-id` header. When `error` is a plain string, it becomes the message. When a body is not JSON, `message` is the first 200 characters of the body or the status text.

A declined card is **not** an error: `confirm` resolves and `confirmResult.ok` is `false`. Inspect
`confirmResult.latest_attempt` (`decline_class`, `decline_code`, `retryable`) to decide what to do next.
