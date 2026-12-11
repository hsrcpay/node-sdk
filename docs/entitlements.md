# Entitlements

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

A **feature** is a unit of access (a boolean switch, a config value, a seat limit, a metered quota, a rate limit or a
credit balance). Products carry feature values, customers receive grants, and `entitlements.check` answers whether a
customer may use a feature now.

## Features

| Method | Request |
|---|---|
| `features.create(params)` | `POST /v1/features` |
| `features.list(params?)` | `GET /v1/features` |
| `features.retrieve(id, params?)` | `GET /v1/features/:id` |
| `features.update(id, params)` | `PATCH /v1/features/:id` |
| `features.archive(id, params?)` | `POST /v1/features/:id/archive` |

```ts
const seats = await hsrcpay.features.create({
  lookup_key: "seats",
  name: "Seats",
  type: "capacity",
  unit_label: "seat",
});
```

- `type` (`boolean`, `config`, `capacity`, `metered`, `rate` or `credit`) and `meter_id` are fixed after creation. A
  `config` feature needs `config_kind`. `capacity` and `credit` need `unit_label`. `metered` and `credit` need the `meter_id`
  of an active meter (see [meters](meters.md)).
- `aggregation` defaults to the first merge allowed for the type. It decides how several sources combine.
- `archive` retires a feature: it produces no entitlements from then on. Features are never deleted.
- `list` returns active features; pass `status: "archived"` to list the archived ones.

## Product features

| Method | Request |
|---|---|
| `products.features.list(productId, params?)` | `GET /v1/products/:id/features` |
| `products.features.set(productId, featureId, params)` | `PUT /v1/products/:id/features/:feature_id` |
| `products.features.remove(productId, featureId, params?)` | `DELETE /v1/products/:id/features/:feature_id` |

```ts
await hsrcpay.products.features.set(product.id, seats.id, {
  value: { type: "capacity", limit: 5 },
});
```

- The value's `type` must match the feature's type. A `config` value must match the feature's `config_kind` and
  `allowed_values`.
- Pass `price_id` to set an override for one price. Without it the value applies to every price of the product.
- `remove` detaches the feature from the product (or from one price, with `price_id`).

## Value shapes

| `type` | Fields |
|---|---|
| `boolean` | none |
| `config` | `value`: string, number, boolean or string array |
| `capacity` | `limit`: whole number or `"unlimited"`, `per_unit?` |
| `metered` | `limit` (decimal string or `"unlimited"`), `period` (`day`, `week`, `month`), `on_exceed` (`block`, `bill`, `notify`), `warn_at?`, `overage_price_id?`, `per_unit?` |
| `rate` | `limit` (positive whole number), `window` (`second`, `minute`, `hour`, `day`), `burst?` |
| `credit` | `amount` (decimal string), `grant` (`once` or `per_period`), `period?`, `rollover?`, `expires_after_days?`, `per_unit?` |

Credit amounts, metered limits and thresholds are decimal strings with at most 9 fractional digits. They are never JS numbers.

## Check

| Method | Request |
|---|---|
| `entitlements.check(params)` | `POST /v1/entitlements/check` |

```ts
const result = await hsrcpay.entitlements.check({
  customer_id: "cus_1",
  lookup_key: "seats",
  current_usage: 3,
});
if (!result.allowed) console.log(result.code); // not_entitled, limit_reached, rate_limited, insufficient_credits
```

- Pass exactly one of `customer_id` or `customer_external_reference`.
- `quantity` defaults to 1 and must be positive.
- `current_usage` applies to `capacity` features only. Metered checks read the platform's own usage for the current
  period and refuse `current_usage`.
- `consume: true` records the credit consumption when the check passes. It requires an `idempotency_key`: repeating the
  key replays the first result and debits once.
- `usage` is the capacity usage, the metered period usage or the credit balance, as a decimal string where applicable.

## Customer entitlements

| Method | Request |
|---|---|
| `customers.entitlements.active(customerId, params?)` | `GET /v1/customers/:id/active-entitlements` |
| `customers.entitlements.grants.list(customerId, params?)` | `GET /v1/customers/:id/entitlement-grants` |
| `customers.entitlements.grants.create(customerId, params)` | `POST /v1/customers/:id/entitlement-grants` |
| `customers.entitlements.grants.revoke(customerId, grantId, params?)` | `DELETE /v1/customers/:id/entitlement-grants/:grant_id` |
| `customers.entitlements.creditLedger.list(customerId, params?)` | `GET /v1/customers/:id/credit-ledger` |
| `customers.entitlements.creditLedger.adjust(customerId, params)` | `POST /v1/customers/:id/credit-ledger/adjustments` |

```ts
await hsrcpay.customers.entitlements.grants.create("cus_1", {
  feature_id: seats.id,
  value: { type: "capacity", limit: 10 },
  mode: "replace",
  reason: "Enterprise deal",
  expires_at: new Date("2027-01-01T00:00:00Z"),
});
```

- `active` returns the effective entitlement per feature, resolved from subscriptions, product features and grants.
  Usage is not included.
- A grant has `mode: "add"` (combined with subscription entitlements, the default) or `mode: "replace"` (overrides them).
  `starts_at` defaults to now and `expires_at` to open-ended. Dates are ISO strings or `Date` objects.
- `grants.revoke` ends a grant now. The row is kept with `expires_at` set, and revoking twice is a no-op.
- `creditLedger.list` takes `feature` (a credit feature's lookup key) and returns newest first, up to 100 per page.
- `creditLedger.adjust` posts a signed decimal `amount` for one feature. The amount must not be zero (the API answers 400
  `invalid_adjust_amount`; the SDK rejects it before sending). A negative amount draws on the spendable lots and
  is refused with `insufficient_credit` when they hold less. `idempotency_key` (letters, digits, `_` or `-`, up to 64) makes
  retries safe; the result carries `replayed: true` on a repeat.

## Credit ledger and customer credit balance

Two different credit concepts exist. Do not mix them.

| | Entitlement credit ledger | Customer credit balance |
|---|---|---|
| Methods | `customers.entitlements.creditLedger` | `customers.credits` ([guide](customer-credits.md)) |
| Scope | One credit feature (`feature`, lookup key) | One currency (`USD`, `TRY`, `EUR`, `GBP`) |
| Unit | Feature units, decimal strings | Minor units of the currency, integer strings |
| Source | Credit grants, consumed by `entitlements.check` with `consume` | Issued by proration or manually, applied to invoices |
| Lifetime | Lots with expiry, periods and rollover | One balance per currency |

## Limits checked on the client

- `lookup_key`: 1 to 128 characters, lowercase letters, digits, `_`, `.` or `-`, starting with a letter or digit.
- `expires_at` must be after `starts_at`.
- A check takes exactly one customer reference and `consume` needs an `idempotency_key`.
- Ledger `reason`: 3 to 500 characters after trimming. `idempotency_key`: 1 to 64 characters.

The API checks the rest, such as feature and value type matches, the existence of the referenced meter, and the state of
the balance.
