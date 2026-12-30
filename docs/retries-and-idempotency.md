# Retries and idempotency

## What is retried

An attempt is retried when it ends in a network failure, a timeout, or one of the statuses `429`, `502`, `503`, `504`.
Other statuses (including every other `4xx` and `500`) are never retried, with one exception: a `409` with
`idempotency_key_in_use` means that an earlier attempt with the same key is still running, so the SDK waits and repeats
the call with that key. If it is still running after the last retry, the call throws `HsrcpayOutcomeUnknownError`.

| Method | Retried? |
|---|---|
| `GET`, `PUT`, `DELETE` | Yes, up to `maxRetries` (default 2). Except `routingPolicy.draft.save`: it is sent once. |
| `POST` | Yes. Every `POST` carries an `Idempotency-Key`, so a retried call is applied once. |
| `PATCH` | No, it is sent once. |

Between attempts the SDK waits `retryDelayMs * 2^attempt` plus jitter, capped at 8 seconds. A `Retry-After` header
(seconds or an HTTP date) on the reply is honored instead. When it asks for more than 8 seconds, as a `503` during
planned maintenance does, the SDK does not wait: it throws at once and the wait is on `error.retryAfter`.

A call aborted through `signal` is never retried.

## Idempotency keys

```ts
await hsrcpay.payments.confirm(id, params, { idempotencyKey: `order-${orderId}-confirm` });
```

The key is sent as the `Idempotency-Key` header. When you give none, the SDK creates one for every `POST`
(`hsrc_` followed by a random UUID) and reuses it on every retry of that call. Two separate calls get two keys, so they
are two operations. Pass your own key to make a repeat of the same logical operation (for example after a crash)
return the first result instead of running again; reuse it only for that operation.

`HsrcpayOutcomeUnknownError`, `HsrcpayTimeoutError` and `HsrcpayConnectionError` carry the key of the call in
`idempotencyKey`. The API may have applied such a call. Repeat it with that key; a new key can charge twice.

## Tuning

```ts
new HsrcpayClient({ apiKey, maxRetries: 4, timeoutMs: 10_000 });
await hsrcpay.payments.retrieve(id, {}, { maxRetries: 0 }); // no retries for this call
```
