# Meters

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

A meter turns raw usage events into usage per customer. Features of type `metered` and `credit` point at a meter.

## Meters

| Method | Request |
|---|---|
| `meters.create(params)` | `POST /v1/billing/meters` |
| `meters.list(params?)` | `GET /v1/billing/meters` |
| `meters.retrieve(id, params?)` | `GET /v1/billing/meters/:id` |
| `meters.update(id, params)` | `PATCH /v1/billing/meters/:id` |
| `meters.deactivate(id, params?)` | `POST /v1/billing/meters/:id/deactivate` |
| `meters.reactivate(id, params?)` | `POST /v1/billing/meters/:id/reactivate` |
| `meters.eventSummaries(id, params)` | `GET /v1/billing/meters/:id/event-summaries` |

```ts
const apiCalls = await hsrcpay.meters.create({
  event_name: "api.call",
  display_name: "API calls",
  aggregation: "sum",
  value_key: "value",
  customer_key: "customer_id",
});
```

- `event_name` is unique per account and uses lowercase letters, digits, `_`, `.` or `-`; a taken one answers 409
  `event_name_taken`. `value_key` defaults to `value`, `customer_key` to `customer_id`.
- `update` changes `display_name` or `status`. `event_name`, `aggregation`, `value_key` and `customer_key` are fixed
  after creation: sending the stored value does nothing, a different value answers 400 `immutable_field` with the field
  in `error.param`.
- `aggregation` is `sum`, `count`, `last` or `max`.
- `deactivate` stops the meter from accepting events. Meters are never deleted; `reactivate` lets them accept events again.
- `eventSummaries` returns the usage of one customer per UTC hour or UTC day (`value_grouping_window`, default `day`).
  Windows without data are omitted. Give `start_time` and `end_time` as ISO 8601 with an offset. A range that yields more
  than 1000 windows is refused. Values are decimal strings.

## Meter events

| Method | Request |
|---|---|
| `meterEvents.ingest(data, params?, options?)` | `POST /v1/billing/meter-events` |

```ts
const [item] = await hsrcpay.meterEvents.ingest({
  event_name: "api.call",
  timestamp: new Date().toISOString(),
  identifier: "req_8f2c",
  payload: { customer_id: "cus_1", value: 1 },
});
```

Send several events in one call with `events` (up to 500):

```ts
const items = await hsrcpay.meterEvents.ingest({
  events: [
    { event_name: "api.call", timestamp: "2026-01-01T10:00:00Z", identifier: "req_1", payload: { customer_id: "cus_1", value: 1 } },
    { event_name: "api.call", timestamp: "2026-01-01T10:00:01Z", identifier: "req_2", payload: { customer_id: "cus_1", value: 1 } },
  ],
});
// items: [{ index: 0, id, status: "accepted" }, { index: 1, id, status: "accepted" }]
```

- The payload carries the value under the meter's `value_key` and the customer under its `customer_key`.
- `identifier` is the deduplication key, unique per account. A repeat is answered `duplicate` and is not stored again.
  Set it on every event that a retry could send twice.
- A batch answers per event: `accepted`, `duplicate` or `invalid`, in request order. An invalid event does not fail the
  batch. A single event that is invalid fails the call with an API error (400 with `code` and `message`).
- `data` is one event or `{ events }`; `params` takes `account_id`, which goes to the query string.
- The API checks that `timestamp` is within the last 35 days and
  at most 5 minutes in the future, and that the payload is at most 4096 bytes of JSON. Those failures come back as `invalid`.
- `meterEvents.ingest` accepts `options` like other mutations. Like every POST it is sent with an idempotency key
  (generated when you give none) and retried; the `identifier` is what keeps a repeated event from counting twice.
