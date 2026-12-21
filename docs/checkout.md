# Hosted checkout

A checkout session is the hosted payment page. Your server creates it with a secret key, the payer's browser then
drives it with a publishable key and the session `token`. See [Publishable keys and browsers](public-client.md).

## Server: secret key

| Method | Request |
|---|---|
| `checkoutSessions.create(params)` | `POST /v1/checkout-sessions` |
| `checkoutSessions.retrieve(id)` | `GET /v1/checkout-sessions/:id` |
| `checkoutSessions.list(params?)` | `GET /v1/checkout-sessions` |
| `checkoutSessions.update(id, params)` | `PUT /v1/checkout-sessions/:id` (`status`, `metadata`) |
| `checkoutSessions.expire(id)` | `POST /v1/checkout-sessions/:id/expire` |
| `checkoutSessions.search({ q, account_id })` | `GET /v1/checkout-sessions/search` |

```ts
// Sell catalog prices
const session = await hsrcpay.checkoutSessions.create({
  currency: "USD",
  line_items: [{ price_id: "price_...", quantity: 2 }],
  success_url: "https://example.com/thanks",
  cancel_url: "https://example.com/cart",
});

// Or a fixed amount
await hsrcpay.checkoutSessions.create({ currency: "TRY", amount: 2500, url: "https://pay.example.com/checkout" });
```

Provide either `line_items`, or both `amount` and `url`. `amount` is a positive integer in minor units (`2500` is 25.00).
A paid recurring price in `line_items` becomes a subscription. `expires_at` is an ISO 8601 string.
Send `session.token` to the payer's page.

## Browser: publishable key

| Method | Request |
|---|---|
| `checkoutSessions.retrieveByToken(token)` | `GET /v1/checkout-sessions/token/:token` |
| `checkoutSessions.updateAmount(token, { amount })` | `PATCH /v1/checkout-sessions/token/:token/amount` |
| `checkoutSessions.useWallet(token, { wallet_id, confirm? })` | `POST /v1/checkout-sessions/token/:token/wallet` |
| `checkoutSessions.prepare(token, { payer? })` | `POST /v1/checkout-sessions/token/:token/prepare` |
| `payments.confirm(paymentId, params)` | `POST /v1/payments/:id/confirm` |
| `payments.retrieve(paymentId)` | `GET /v1/payments/:id` |
| `payments.timeline(paymentId)` | `GET /v1/payments/:id/timeline` |

The flow:

1. `retrieveByToken` to render the page (amount, line items, what to collect).
2. For `amount_mode` `CUSTOMER_INPUT`, `updateAmount` with the payer's amount (within the session bounds).
3. `prepare` stores the payer details and returns the `payment` to confirm.
4. `payments.confirm` with the card or a saved method, then read `confirmResult` and `payment.status`.

`retrieveByToken` and `updateAmount` return extra fields for the hosted page. Secret-key reads do not have them.

| Field | Content |
|---|---|
| `payment_method_types` | Method kinds the account takes for this currency and amount, in the order `card`, `wallet`, `bank_debit`, `bank_transfer`, `crypto`. Absent when the lookup failed. |
| `payment_methods` | Each method once: `method_key`, `kind`, `label`, `customer_actions`, `customer_countries` (null for any country). Absent when the lookup failed. |
| `payment` | The current payment: `id`, `status`, `next_action` (`three_ds_form`, `redirect`, `qr` or `push_transfer`, or null). Null before `prepare`. |
| `wallets` | Attached [wallets](wallets.md) that can pay now: `id`, `name`, `currency`, `available`. Absent when they could not be read. |
| `line_items[].catalog` | Display copy of the catalog `product` (`images`, `marketing_features` as plain strings, ...) and `price` (`type`, `interval` in upper case such as `MONTH`, `trial_period_days`, ...). Null for custom lines. |

`custom_fields_schema` lists the fields to ask for (`key`, `label`, `type` `TEXT`, `NUMBER`, `DROPDOWN` or `CHECKBOX`,
`required`). Send the answers by `key` in `prepare({ payer: { custom_fields_values } })`. `updateAmount` takes a
positive integer within the session bounds.
