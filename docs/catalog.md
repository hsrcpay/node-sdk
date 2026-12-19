# Products and prices

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

## Products

| Method | Request |
|---|---|
| `products.create(params)` | `POST /v1/products` (`account_id` in the body) |
| `products.retrieve(id)` | `GET /v1/products/:id` (includes prices) |
| `products.usage(id)` | `GET /v1/products/:id/usage` |
| `products.list(params?)` | `GET /v1/products` |
| `products.update(id, params)` | `PUT /v1/products/:id` |
| `products.updateStatus(id, { status })` | `POST /v1/products/:id/status` |
| `products.delete(id)` | `DELETE /v1/products/:id` |

```ts
const product = await hsrcpay.products.create({
  name: "Pro plan",
  type: "service",
  default_price_data: { type: "recurring", interval: "month", currencies: [{ currency: "USD", amount: 2900 }] },
});
```

- `type` (`service` or `good`) cannot change after creation. Status changes go through `updateStatus`
  (`active`, `inactive`, `archived`; archiving is final). Creating takes only `active` or `inactive`.
- The API checks the limits (up to 8 `images` as absolute https URLs, 15 `marketing_features`, a
  `statement_descriptor` of 5 to 22 characters, `unit_label` up to 12, `metadata` up to 50 keys) and answers 400; the
  SDK only checks the types and required fields from the contract.
- `delete` only works for a product without prices that nothing references (`usage(id).deletable`). Archive otherwise.

## Prices

| Method | Request |
|---|---|
| `products.prices.create(productId, params)` | `POST /v1/products/:id/prices` |
| `products.prices.list(productId, params?)` | `GET /v1/products/:id/prices` |
| `products.prices.retrieve(productId, priceId)` | `GET /v1/products/:id/prices/:price_id` |
| `products.prices.update(productId, priceId, params)` | `PUT /v1/products/:id/prices/:price_id` |
| `products.prices.updateStatus(productId, priceId, { status })` | `POST /v1/products/:id/prices/:price_id/status` |
| `products.prices.delete(productId, priceId)` | `DELETE /v1/products/:id/prices/:price_id` |
| `prices.list(params?)` | `GET /v1/prices` (account-wide) |
| `prices.retrieve(priceId)` | `GET /v1/prices/:id` |

```ts
const prices = await hsrcpay.prices.list({ lookup_keys: ["pro-monthly", "pro-yearly"], status: "active" });
```

- A price holds one entry per currency in `currencies` (`{ currency, amount, tax_behavior, tiers, custom_unit_amount }`)
  and a `default_currency`, which may be omitted when only one currency is given. Amounts are integers in minor units.
  A price is one-time or recurring, per-unit or tiered (`graduated` or `volume`), optionally metered (needs `meter_id`),
  with `transform_quantity`. The API enforces the structural rules and answers 400 when they are broken.
- **Financial fields are immutable.** `update` accepts `lookup_key`, `name`, `description`, `default_currency`,
  `currencies` (the full list: new currencies are added, existing ones keep their amounts, a tax behavior can be set
  once), `meter_id` and `metadata`. Trying to change something fixed answers 400 with `errorCode: "immutable_field"`.
- `lookup_keys` takes up to 10 keys.
- `products.prices.delete` is for the platform only (system actor), and only for an unreferenced, non-default price;
  a secret key gets an error. Archive the price instead.
