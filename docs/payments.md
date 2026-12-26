# Payments, charges and refunds

All amounts are integers in minor units. Currencies: `USD`, `TRY`, `EUR`, `GBP`, `JPY`, `CHF`, `SEK`, `NOK`, `DKK`,
`PLN`, `CAD`, `MXN`, `BRL`, `RUB` (`Currency`).

## Payments

| Method | Request | Notes |
|---|---|---|
| `payments.create(params?, options?)` | `POST /v1/payments` | Creates a payment in `CREATED` state. |
| `payments.retrieve(id, params?, options?)` | `GET /v1/payments/:id` | `include_charges`, `include_routing_plans`, `include_events`, `include_customer` expand relations. |
| `payments.list(params?, options?)` | `GET /v1/payments` | Paginated. Filters: `customer_id`, `product_id`. |
| `payments.confirm(id, params, options?)` | `POST /v1/payments/:id/confirm` | Attaches a method or a preparation and runs the confirmation. |
| `payments.prepare(id, params, options?)` | `POST /v1/payments/:id/prepare` | Takes the card once: card and risk facts, installment counts, a dry run of the route. The payment does not change. |
| `payments.preparations.retrieve(id, preparationId, options?)` | `GET /v1/payments/:id/preparations/:preparation_id` | Reads a preparation. |
| `payments.continue(id, params, options?)` | `POST /v1/payments/:id/continue` | After the browser ran a `client_confirm` next action. |
| `payments.capture(id, options?)` | `POST /v1/payments/:id/capture` | Captures an authorized payment in full. |
| `payments.cancel(id, options?)` | `POST /v1/payments/:id/cancel` | Voids an authorized payment before capture. |
| `payments.refund(id, params?, options?)` | `POST /v1/payments/:id/refund` | Refunds all of a succeeded payment or an `amount` of it, or returns the funds of a payment in `REQUIRES_REVIEW`. |
| `payments.accept(id, options?)` | `POST /v1/payments/:id/accept` | Accepts the crypto funds of a payment in `REQUIRES_REVIEW`. |
| `payments.methods(id, options?)` | `GET /v1/payments/:id/methods` | The methods the payment can be paid with. |
| `payments.timeline(id, params?, options?)` | `GET /v1/payments/:id/timeline` | Routing, attempts, 3D Secure and fallbacks. Cursor with `starting_after`. |
| `payments.lookupCard(params, options?)` | `POST /v1/payments/card_lookup` | Card facts and installment counts for the first 6 to 8 digits (`bin`). Send `payment_id`, or `amount` and `currency`. Never send the full card number. |

### Create

```ts
await hsrcpay.payments.create({
  amount: 2500,              // integer, at least 10; omit when price_id sets it
  currency: "TRY",
  customer_id: "cus_...",
  price_id: "price_...",
  installments: 3,           // 1 to 64; the API refuses it with preferences.capture "manual"
  preferences: {
    capture: "automatic",    // "manual" only authorizes; capture later
    card: { authentication: "automatic" }, // "automatic" | "required" | "off"
    // methodKinds: ["card", "wallet", "crypto"],
    // channel: "web",       // "web" | "mobile_app": picks redirect or QR for wallets
    // reuse: "customer_initiated",
    // configIds: ["ppc_..."], // pin provider configs; skips the routing policy
  },
  metadata: { order_id: "1042" },
});
```

Every `preferences` field is optional and the keys are camelCase. The payment returns them as `payment.preferences`,
with `capture` and `card.authentication` always filled in.

### Confirm

`payment_method` is one of:

- a card: `{ type: "card", data: { name, pan, month, year, cvv? }, save?: true }`. All fields are strings. `month`
  is 1 to 12 (`7` or `07`), `year` has 2 or 4 digits and `cvv`, when given, has 3 or 4 digits: the SDK checks these. The
  API checks `pan`: 12 to 19 digits, spaces and dashes between them allowed;
- a card the provider's own page collects: `{ type: "card", hosted: true }` (never saved);
- a wallet: `{ type: "wallet", data: { brand: "cash_app_pay" | "papara" | "paypal", handle?, cashtag? } }`;
- crypto: `{ type: "crypto", data: { asset: "usdc", network: "solana", payer_address?, refund_address? } }`;
- a saved method: `{ id: "pm_..." }`.

Raw card data needs the account capability `payments.server_card_data` (otherwise `403
server_card_data_not_enabled`). Send exactly one of `payment_method` and `preparation_id` (the API answers 400
otherwise).

`preferences` overrides the payment's preferences for this confirm (same keys as on create; left-out fields keep their
value). `configIds` pins provider configs; without a pin, the [routing policy](routing-policy.md) or autopilot decides.
`payer_identity` passes the payer's IP and user agent.

The result carries the updated `payment` and a `confirmResult` with `ok`, the per-provider `results`, `latest_attempt`
(decline class and codes, `customer_action`, `retryable`) and `paymentNextAction` when the payer must act:

```ts
const next = confirmResult.paymentNextAction;
if (next?.type === "three_ds_form" || next?.type === "redirect") redirect(next.url);
else if (next?.type === "qr") showQr(next.data);
else if (next?.type === "push_transfer") showDeposit(next.address, next.asset, next.network, next.amount, next.expires_at);
else if (next?.type === "client_confirm") runDriver(next.driver, next.public_key, next.params, next.charge_id);
```

The same shape is on `payment.next_action` while the payment is `REQUIRES_ACTION` (null otherwise). Like every `POST`,
`confirm` is sent with an `idempotencyKey` (generated when you give none) and retried with it; pass your own to make a
repeat of the same confirm safe, see [retries](retries-and-idempotency.md).

### Prepare, then confirm

`payments.prepare` takes the card once, before confirm, and answers a `PaymentPreparation`: card facts (`brand`,
`funding`, `origin`, `issuer_country`, `bin`, `last4`), risk facts (`card_country`, `ip_country`, `country_match`,
`entry` (how the card entered: `elements`, `checkout`, `dashboard`, `merchant_form`, `mobile_app`, `server`) and
`entry_origin`),
`options.installments` (the counts the route can pay) and `route_preview` (`drivers` the route may need, `popup`).
Confirm with its id before `expires_at`; a preparation is used once.

```ts
const preparation = await hsrcpay.payments.prepare(payment.id, { payment_method: { type: "card", data: card } });
await hsrcpay.payments.confirm(payment.id, { preparation_id: preparation.id, installments: 3 });
```

`drivers` (`stripe`, `razorpay`, `felix`) lists the provider scripts the caller can run in a browser; a server sends
none, so the route skips steps that need one.

### Browser steps (`client_confirm`)

Some providers confirm the card in the browser with their own script. Confirm then answers a `client_confirm` next
action with `charge_id`, `driver`, `public_key` and `params`. Run the driver, then call
`payments.continue(id, { charge_id })` (with `provider_return` when the provider hands the page a signed result). A
success settles the payment; a decline moves on to the next route step. `drivers: []` skips the remaining browser
steps. The publishable-key client has `continue` too.

Server-sent event streams (`GET /v1/payments/:id/events`, `GET /v1/checkout-sessions/token/:token/events`) are not in
the SDK; subscribe with `EventSource`.

### Refund

```ts
await hsrcpay.payments.refund("pay_...", { reason: "CUSTOMER_REQUEST" });
```

Reasons: `DEFAULT`, `CUSTOMER_REQUEST`, `RESTOCK`, `FRAUD`, `OTHER` (use `reason_other` with `OTHER`). A crypto refund
also takes `destination` (`{ address, network, asset?, memo? }`, required when the provider refunds to an address) and
`overpay_return: true` to send back only the overpaid part.

`amount` refunds a part, where the provider takes partial refunds; repeat the call for the rest. `payment.refunded_amount`
is the sum of completed refunds. `refund_to: "wallet"` gives the money back as [wallet](wallets.md) balance.

### Review

A crypto payment whose funds arrive outside the quote tolerance goes to `REQUIRES_REVIEW`. Accept what arrived with
`payments.accept(id)` (the payment succeeds), or return it with `payments.refund(id, { destination })`.

### Available methods

`payments.methods(id)` returns `{ methods: [{ method_key, kind, label, customer_actions, customer_countries }] }`,
one entry per method key. The publishable-key client has it too.

### Include flags

`include_charges` embeds `charges` (and `latest_attempt`), `include_routing_plans` embeds `routing_plans`,
`include_customer` embeds `customer` and `include_events` embeds the timeline `events`. `false` is sent as `false` and
means the same as leaving the flag out.
`include_payment_provider_details` is reserved by the API and has no effect.

## Charges

`charges.retrieve(id, { include_attempt_details })` and `charges.list({ page, limit })`. A charge is one provider
attempt: `attempt_no`, `attempt_reason`, `routing_origin`, `decline_class`, `provider_identifier`,
`payment_provider_config_id`, `method_key` (for example `card:visa`), `operation`, `capture_mode`, `customer_action`,
an `execution` snapshot of the routing step it ran, and a crypto `quote` (null for other methods).
`include_attempt_details` adds `attempt_details` (authorizations, captures and 3D Secure challenges).

## Refunds

`refunds.retrieve(id)` and `refunds.list({ payment_id, charge_id, page, limit })`. Crypto refunds also carry
`destination`, `asset_amount`, `rate`, `provider_quote_id` and `overpay_return`.

## Pagination

List methods return `{ data, total, page, limit, pages }`. Request the next page with `page`.

## Statuses

Payment: `CREATED`, `REQUIRES_PAYMENT_METHOD`, `REQUIRES_ACTION`, `PROCESSING`, `REQUIRES_REVIEW`, `SUCCEEDED`,
`AUTHORIZED`, `CANCELED`, `REFUNDED`, `EXPIRED`. Charge statuses add `PROCESSING`, `UNDERPAID` and `OVERPAID` for
crypto and async methods. The enum objects (`PaymentStatus`, `PaymentChargeStatus`, `RefundPaymentParamsReason`,
`PaymentRoutingOrigin`, `Currency`, ...) are exported.
